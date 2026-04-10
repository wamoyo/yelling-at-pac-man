// Side effect: orchestrates voice -> LLM -> game
// Wires up the voice recognition, LLM controller, and Pac-Man game

;(function () {

  var transcriptEl = document.getElementById("transcript")
  var statusEl = document.getElementById("status")
  var llmStatusEl = document.getElementById("llm-status")
  var micBtn = document.getElementById("mic-btn")

  // Side effect: executes a tool call against the game
  function executeToolCall (result) {
    if (!result) {
      console.log("[app] no tool call result")
      return
    }

    console.log("[app] executing tool call:", result.tool, result.args)

    if (result.tool === "move" && result.args && result.args.direction) {
      var dir = result.args.direction
      if (typeof PACMAN[dir] === "function") {
        PACMAN[dir]()
        statusEl.textContent = dir.toUpperCase()
      }
    }

    if (result.tool === "start_game") {
      PACMAN.start()
      statusEl.textContent = "GAME STARTED"
    }
  }

  // Set up LLM controller
  var llm = createLLMController(function (status) {
    llmStatusEl.textContent = status
  })

  // Set up voice recognition
  var voice = createVoiceRecognition(function (transcript) {
    console.log("[app] voice transcript received:", transcript)
    transcriptEl.textContent = '"' + transcript + '"'

    llm.interpret(transcript).then(function (result) {
      console.log("[app] LLM interpret result:", JSON.stringify(result))
      executeToolCall(result)
    }).catch(function (err) {
      console.log("[app] interpret error:", err)
    })
  })

  // Handle voice errors (e.g. no HTTPS, no mic permission)
  voice.onError(function (error) {
    micBtn.classList.remove("listening")
    if (error === "network") {
      statusEl.textContent = "Requires HTTPS for voice"
    } else if (error === "not-allowed") {
      statusEl.textContent = "Mic permission denied"
    } else {
      statusEl.textContent = "Voice error: " + error
    }
  })

  // Mic button toggle
  micBtn.addEventListener("click", function () {
    if (!voice.supported) {
      statusEl.textContent = "Voice not supported in this browser"
      return
    }

    if (voice.isListening()) {
      voice.stop()
      micBtn.classList.remove("listening")
      statusEl.textContent = "Tap mic to start"
    } else {
      voice.start()
      micBtn.classList.add("listening")
      statusEl.textContent = "Listening..."
    }
  })

  // Text input - same pipeline as voice
  var textForm = document.getElementById("text-form")
  var textInput = document.getElementById("text-input")

  textForm.addEventListener("submit", function (e) {
    e.preventDefault()
    var text = textInput.value.trim()
    if (!text) return

    console.log("[app] text input:", text)
    transcriptEl.textContent = '"' + text + '"'
    textInput.value = ""

    llm.interpret(text).then(function (result) {
      console.log("[app] LLM interpret result:", JSON.stringify(result))
      executeToolCall(result)
    })
  })

  // Prevent game from capturing keystrokes while typing
  // The game listens on document with useCapture=true, so we need to intercept at the same level
  document.addEventListener("keydown", function (e) {
    if (document.activeElement === textInput) {
      e.stopImmediatePropagation()
    }
  }, true)

  // Start button
  document.getElementById("start-btn").addEventListener("click", function () {
    PACMAN.start()
    statusEl.textContent = "GAME STARTED"
  })

  // Initialize game
  var el = document.getElementById("pacman")
  PACMAN.init(el, "./")

  // Start loading LLM in background
  llm.init()

})()
