// Voice recognition using Chrome's Web Speech API (streams words in real-time)

function createVoiceRecognition (onResult) {
  var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
  var listening = false
  var onErrorCb = null

  if (!SpeechRecognition) {
    return {
      start: function () {},
      stop: function () {},
      isListening: function () { return false },
      onError: function (cb) { onErrorCb = cb },
      supported: false
    }
  }

  var recognition = new SpeechRecognition()
  recognition.continuous = true
  recognition.interimResults = true
  recognition.lang = "en-US"
  recognition.maxAlternatives = 1

  var lastProcessed = ""

  recognition.onresult = function (event) {
    var last = event.results[event.results.length - 1]
    var transcript = last[0].transcript.trim().toLowerCase()

    if (last.isFinal) {
      console.log("[voice] final:", transcript)
      lastProcessed = ""
      onResult(transcript)
    } else if (transcript !== lastProcessed) {
      console.log("[voice] interim:", transcript)
      lastProcessed = transcript
      onResult(transcript)
    }
  }

  recognition.onstart = function () {
    console.log("[voice] started")
  }

  recognition.onend = function () {
    if (listening) {
      try { recognition.start() } catch (e) {}
    }
  }

  recognition.onerror = function (event) {
    console.log("[voice] error:", event.error)
    listening = false
    if (onErrorCb) onErrorCb(event.error)
  }

  return {
    start: function () {
      listening = true
      lastProcessed = ""
      try { recognition.start() } catch (e) {}
    },
    stop: function () {
      listening = false
      try { recognition.stop() } catch (e) {}
    },
    isListening: function () { return listening },
    onError: function (cb) { onErrorCb = cb },
    supported: true
  }
}
