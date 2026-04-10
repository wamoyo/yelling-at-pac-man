// LLM module for interpreting voice commands via tool calling
// Uses Gemma 4 E2B running locally via llama.cpp server

var LLAMA_SERVER = "http://127.0.0.1:8844"

var TOOL_SCHEMA = [
  {
    type: "function",
    function: {
      name: "move",
      description: "Move Pac-Man in a direction",
      parameters: {
        type: "object",
        properties: {
          direction: {
            type: "string",
            enum: ["up", "down", "left", "right"]
          }
        },
        required: ["direction"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "start_game",
      description: "Start a new Pac-Man game",
      parameters: { type: "object", properties: {} }
    }
  }
]

var SYSTEM_PROMPT = [
  "You control Pac-Man in a video game.",
  "The player speaks commands. Call the appropriate tool.",
  "Direction mapping: up/north/top = up, down/south/bottom = down, left/west = left, right/east = right.",
  "To start a new game, call start_game.",
  "Always call exactly one tool."
].join(" ")


// Pure: extracts a tool call from the LLM response
// Takes an OpenAI-compatible response object, returns {tool, args} or null
function parseResponse (data) {
  if (!data || !data.choices || !data.choices[0]) return null

  var msg = data.choices[0].message

  // Formal tool calls
  if (msg.tool_calls && msg.tool_calls.length > 0) {
    var tc = msg.tool_calls[0]
    var args = typeof tc.function.arguments === "string"
      ? JSON.parse(tc.function.arguments)
      : tc.function.arguments
    console.log("[llm] tool call:", tc.function.name, args)
    return { tool: tc.function.name, args: args }
  }

  // Fallback: parse JSON from content
  if (msg.content) {
    try {
      var parsed = JSON.parse(msg.content)
      if (parsed.tool) return { tool: parsed.tool, args: parsed.args || parsed }
    } catch (e) { /* not JSON */ }
  }

  return null
}


// Pure: keyword-based fallback when LLM isn't available
// Takes a transcript string, returns {tool, args} or null
function keywordFallback (text) {
  var t = text.toLowerCase().trim()

  if (/\b(start|begin|new game|play game)\b/.test(t)) {
    return { tool: "start_game", args: {} }
  }

  if (/\b(up|north|top|above|forward)\b/.test(t)) return { tool: "move", args: { direction: "up" } }
  if (/\b(down|south|bottom|below|back)\b/.test(t)) return { tool: "move", args: { direction: "down" } }
  if (/\b(left|west)\b/.test(t)) return { tool: "move", args: { direction: "left" } }
  if (/\b(right|east)\b/.test(t)) return { tool: "move", args: { direction: "right" } }

  return null
}


// Side effect: creates LLM controller that calls local llama.cpp server
// Returns {interpret, getStatus, isReady, init}
function createLLMController (onStatusChange) {

  var status = "idle"
  var ready = false

  function setStatus (s) {
    status = s
    if (onStatusChange) onStatusChange(s)
  }

  // Side effect: checks if llama.cpp server is running
  async function init () {
    setStatus("Connecting to Gemma 4...")

    try {
      var res = await fetch(LLAMA_SERVER + "/health")
      var health = await res.json()

      if (health.status === "ok") {
        ready = true
        setStatus("Gemma 4 E2B ready")
        console.log("[llm] llama.cpp server connected")
      } else {
        setStatus("LLM loading... (" + health.status + ")")
        // Retry in a few seconds
        setTimeout(init, 3000)
      }
    } catch (err) {
      console.log("[llm] server not reachable:", err.message)
      setStatus("LLM unavailable - keyword mode")
    }
  }

  // Side effect: calls llama.cpp server for inference
  // Takes transcript string, returns {tool, args} or null
  async function interpret (transcript) {
    var quick = keywordFallback(transcript)
    console.log("[llm] interpreting:", transcript, "| keyword:", JSON.stringify(quick), "| ready:", ready)

    // Fast path: keywords matched, return immediately
    if (quick) return quick

    if (!ready) return null

    try {
      var res = await fetch(LLAMA_SERVER + "/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: transcript }
          ],
          tools: TOOL_SCHEMA,
          tool_choice: "required",
          max_tokens: 50,
          temperature: 0
        })
      })

      var data = await res.json()
      console.log("[llm] raw response:", JSON.stringify(data))

      var parsed = parseResponse(data)
      return parsed || quick
    } catch (err) {
      console.log("[llm] inference error:", err)
      return quick
    }
  }

  return {
    init: init,
    interpret: interpret,
    getStatus: function () { return status },
    isReady: function () { return ready }
  }
}
