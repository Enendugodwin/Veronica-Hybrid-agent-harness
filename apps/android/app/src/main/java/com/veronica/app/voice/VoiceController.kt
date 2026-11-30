package com.veronica.app.voice

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.Locale

/**
 * One place for the two halves of a spoken conversation on Android.
 *
 * - [speak] reads an assistant reply through the platform TextToSpeech engine.
 * - [startListening] turns a spoken phrase into text through [SpeechRecognizer].
 *
 * Both are feature-detected: a device without a TTS engine or a recognition
 * service still gets the text chat, and the UI hides the controls it cannot back.
 */
class VoiceController(private val context: Context) {

    private val _speaking = MutableStateFlow(false)
    val speaking: StateFlow<Boolean> = _speaking.asStateFlow()

    private val _listening = MutableStateFlow(false)
    val listening: StateFlow<Boolean> = _listening.asStateFlow()

    private val _partial = MutableStateFlow("")
    val partial: StateFlow<String> = _partial.asStateFlow()

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var pendingSpeech: String? = null
    private var onFinal: ((String) -> Unit)? = null

    private val recognizer: SpeechRecognizer? =
        if (SpeechRecognizer.isRecognitionAvailable(context)) {
            SpeechRecognizer.createSpeechRecognizer(context)
        } else {
            null
        }

    val canSpeak: Boolean get() = tts != null
    val canListen: Boolean get() = recognizer != null

    init {
        tts = TextToSpeech(context) { status ->
            if (status != TextToSpeech.SUCCESS) {
                tts = null
                return@TextToSpeech
            }
            val engine = tts ?: return@TextToSpeech
            runCatching { engine.language = Locale.getDefault() }
            engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    _speaking.value = true
                }

                override fun onDone(utteranceId: String?) {
                    _speaking.value = false
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    _speaking.value = false
                }

                override fun onError(utteranceId: String?, errorCode: Int) {
                    _speaking.value = false
                }
            })
            ttsReady = true
            pendingSpeech?.let { queued ->
                pendingSpeech = null
                speak(queued)
            }
        }

        recognizer?.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {
                _listening.value = true
                _error.value = null
            }

            override fun onBeginningOfSpeech() {
                _listening.value = true
            }

            override fun onRmsChanged(rmsdB: Float) = Unit

            override fun onBufferReceived(buffer: ByteArray?) = Unit

            override fun onEndOfSpeech() {
                _listening.value = false
            }

            override fun onError(error: Int) {
                _listening.value = false
                _partial.value = ""
                _error.value = describe(error)
            }

            override fun onResults(results: Bundle?) {
                _listening.value = false
                val text = results
                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()
                    ?.trim()
                    .orEmpty()
                _partial.value = ""
                if (text.isNotEmpty()) onFinal?.invoke(text)
            }

            override fun onPartialResults(partialResults: Bundle?) {
                val text = partialResults
                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()
                    .orEmpty()
                if (text.isNotBlank()) _partial.value = text
            }

            override fun onEvent(eventType: Int, params: Bundle?) = Unit
        })
    }

    /** Read a reply aloud. Markdown emphasis is stripped so the voice sounds natural. */
    fun speak(text: String) {
        val plain = plainText(text)
        if (plain.isBlank()) return
        val engine = tts
        if (engine == null || !ttsReady) {
            pendingSpeech = plain.take(4000)
            return
        }
        engine.stop()
        _speaking.value = true
        engine.speak(plain.take(4000), TextToSpeech.QUEUE_FLUSH, null, "veronica-reply")
    }

    fun stopSpeaking() {
        pendingSpeech = null
        tts?.stop()
        _speaking.value = false
    }

    fun startListening(handler: (String) -> Unit) {
        val engine = recognizer
        if (engine == null) {
            _error.value = "Speech recognition is not available on this device."
            return
        }
        onFinal = handler
        _partial.value = ""
        _error.value = null
        engine.cancel()
        engine.startListening(
            Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            },
        )
    }

    fun stopListening() {
        recognizer?.cancel()
        _listening.value = false
        _partial.value = ""
    }

    fun clearError() {
        _error.value = null
    }

    fun shutdown() {
        onFinal = null
        recognizer?.destroy()
        tts?.stop()
        tts?.shutdown()
        tts = null
        ttsReady = false
    }

    private fun describe(code: Int): String = when (code) {
        SpeechRecognizer.ERROR_AUDIO -> "The microphone could not be opened."
        SpeechRecognizer.ERROR_CLIENT -> "Listening was cancelled."
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is needed to talk to Veronica."
        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
            "Speech recognition needs a connection right now."
        SpeechRecognizer.ERROR_NO_MATCH -> "I did not catch that. Try again."
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "The microphone is busy."
        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "I did not hear anything."
        else -> "Speech recognition hit an error ($code)."
    }

    private fun plainText(text: String): String = text
        .replace(Regex("```[\\s\\S]*?```"), " code block ")
        .replace(Regex("`([^`]*)`"), "$1")
        .replace(Regex("[*_#]{1,3}"), "")
        .replace(Regex("\\[(.*?)]\\((.*?)\\)"), "$1")
        .replace(Regex("^\\s*[-•]\\s*", RegexOption.MULTILINE), "")
        .trim()
}
