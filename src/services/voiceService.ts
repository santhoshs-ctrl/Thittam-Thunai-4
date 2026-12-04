import { SUPPORTED_LANGUAGES } from '../constants.ts';
import { LanguageCode } from '../types.ts';

function floatTo16BitPCMBase64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface VoiceCaptureCallbacks {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onSilenceReminder: () => void;
  onNoSpeechOrNoise: () => void;
  onError: (message: string) => void;
  onEnded: () => void;
}

export interface LiveSessionCallbacks {
  onReady: () => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onTurnComplete: () => void;
  onError: (message: string) => void;
  onClosed: () => void;
}

export class VoiceService {
  private currentAudio: HTMLAudioElement | null = null;
  private currentAudioUrl: string | null = null;
  private ttsAbortController: AbortController | null = null;
  private ttsAudioCache = new Map<string, string>();

  // Capture state
  private ws: WebSocket | null = null;
  private micStream: MediaStream | null = null;
  private inputAudioCtx: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silenceTimer: number | null = null;
  private hardStopTimer: number | null = null;
  private speechRecognition: SpeechRecognition | null = null;
  private capturedText = '';
  private captureCallbacks: VoiceCaptureCallbacks | null = null;
  private isCapturing = false;
  private silenceReminded = false;
  private maxEnergySeen = 0;

  // Live conversation state
  private liveWs: WebSocket | null = null;
  private liveStream: MediaStream | null = null;
  private liveInputCtx: AudioContext | null = null;
  private liveOutputCtx: AudioContext | null = null;
  private liveProcessor: ScriptProcessorNode | null = null;
  private liveInactivityTimer: number | null = null;
  private liveRetryAttempted = false;
  private liveUserStopped = false;
  private nextStartTime = 0;
  private activeSources: AudioBufferSourceNode[] = [];

  public isSpeechSupported(): boolean {
    return Boolean(
      (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') ||
        window.SpeechRecognition ||
        window.webkitSpeechRecognition
    );
  }

  public stopSpeaking(): void {
    this.ttsAbortController?.abort();
    this.ttsAbortController = null;
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
    if (this.currentAudioUrl) {
      URL.revokeObjectURL(this.currentAudioUrl);
      this.currentAudioUrl = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public async speak(
    text: string,
    language: LanguageCode,
    slow: boolean,
    hooks?: {
      onStart?: () => void;
      onEnd?: () => void;
      onVoiceUnavailable?: () => void;
    }
  ): Promise<void> {
    const clean = text.trim();
    if (!clean) {
      hooks?.onEnd?.();
      return;
    }

    this.stopSpeaking();
    hooks?.onStart?.();

    // 1. Check client-side cache first, then try Gemini TTS (/api/tts) with 10s timeout
    const cacheKey = `${language}::${slow ? '1' : '0'}::${clean}`;
    let timedOut = false;
    try {
      let audioBase64 = this.ttsAudioCache.get(cacheKey);
      if (!audioBase64) {
        const controller = new AbortController();
        this.ttsAbortController = controller;
        const timeoutId = window.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, 10000);
        try {
          const resp = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: clean, language, slow }),
            signal: controller.signal,
          });
          if (resp.ok) {
            const data = (await resp.json()) as { audioBase64?: string };
            if (data.audioBase64) {
              audioBase64 = data.audioBase64;
              if (this.ttsAudioCache.size >= 30) {
                const oldest = this.ttsAudioCache.keys().next().value;
                if (oldest) this.ttsAudioCache.delete(oldest);
              }
              this.ttsAudioCache.set(cacheKey, audioBase64);
            }
          }
        } finally {
          window.clearTimeout(timeoutId);
          if (this.ttsAbortController === controller) {
            this.ttsAbortController = null;
          }
        }
      }

      if (audioBase64) {
        const wavBytes = base64ToUint8Array(audioBase64);
        const blob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        this.currentAudioUrl = url;
        const audio = new Audio(url);
        audio.playbackRate = slow ? 0.78 : 1.0;
        this.currentAudio = audio;

        await new Promise<void>((resolve, reject) => {
          audio.onended = () => resolve();
          audio.onerror = () => reject(new Error('Audio playback failed'));
          void audio.play().catch(reject);
        });
        this.stopSpeaking();
        hooks?.onEnd?.();
        return;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' && !timedOut) {
        hooks?.onEnd?.();
        return;
      }
      // Fall through to browser speechSynthesis
    }

    // 2. Fallback to browser SpeechSynthesis in matching language
    const spoken = await this.speakWithBrowserSynthesis(clean, language, slow);
    if (!spoken) {
      hooks?.onVoiceUnavailable?.();
    }
    hooks?.onEnd?.();
  }

  private speakWithBrowserSynthesis(
    text: string,
    language: LanguageCode,
    slow: boolean
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) {
        resolve(false);
        return;
      }

      const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === language);
      const bcp47 = langMeta?.bcp47 ?? 'en-IN';
      const prefix = bcp47.split('-')[0].toLowerCase();

      const attemptSpeak = () => {
        const voices = window.speechSynthesis.getVoices();
        const matchingVoice =
          voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(prefix));

        if (!matchingVoice) {
          resolve(false);
          return;
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.voice = matchingVoice;
        utterance.lang = matchingVoice.lang;
        utterance.rate = slow ? 0.72 : 0.96;
        utterance.onend = () => resolve(true);
        utterance.onerror = () => resolve(false);
        window.speechSynthesis.speak(utterance);
      };

      const existingVoices = window.speechSynthesis.getVoices();
      if (existingVoices.length > 0) {
        attemptSpeak();
      } else {
        let handled = false;
        window.speechSynthesis.onvoiceschanged = () => {
          if (handled) return;
          handled = true;
          attemptSpeak();
        };
        setTimeout(() => {
          if (handled) return;
          handled = true;
          attemptSpeak();
        }, 350);
      }
    });
  }

  public async startSingleTurnListen(
    language: LanguageCode,
    callbacks: VoiceCaptureCallbacks
  ): Promise<void> {
    if (this.isCapturing) {
      this.stopSingleTurnListen();
      return;
    }

    this.captureCallbacks = callbacks;
    this.capturedText = '';
    this.silenceReminded = false;
    this.maxEnergySeen = 0;
    this.isCapturing = true;

    const resetSilenceWatchdog = () => {
      if (this.silenceTimer) window.clearTimeout(this.silenceTimer);
      if (this.hardStopTimer) window.clearTimeout(this.hardStopTimer);

      this.silenceTimer = window.setTimeout(() => {
        if (!this.isCapturing || this.capturedText.trim()) return;
        if (!this.silenceReminded) {
          this.silenceReminded = true;
          callbacks.onSilenceReminder();
          this.hardStopTimer = window.setTimeout(() => {
            if (this.isCapturing && !this.capturedText.trim()) {
              this.finishCapture(true);
            }
          }, 6000);
        }
      }, 6000);
    };

    resetSilenceWatchdog();

    // Try Gemini Live Transcription (/live-transcribe) via 16kHz PCM WebSocket
    if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
      try {
        this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${protocol}//${location.host}/live-transcribe`);
        this.ws = ws;

        const audioCtx = new AudioContext({ sampleRate: 16000 });
        this.inputAudioCtx = audioCtx;
        const source = audioCtx.createMediaStreamSource(this.micStream);
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        this.processor = processor;
        source.connect(processor);
        processor.connect(audioCtx.destination);

        const pendingFrames: string[] = [];
        let wsReadyForAudio = false;

        ws.onopen = () => {
          wsReadyForAudio = true;
          while (pendingFrames.length > 0 && ws.readyState === WebSocket.OPEN) {
            const frame = pendingFrames.shift();
            if (frame) ws.send(JSON.stringify({ audio: frame }));
          }
        };

        processor.onaudioprocess = (event) => {
          if (!this.isCapturing) return;
          const samples = event.inputBuffer.getChannelData(0);
          let energy = 0;
          for (let i = 0; i < samples.length; i++) {
            energy += Math.abs(samples[i]);
          }
          const avgEnergy = energy / samples.length;
          if (avgEnergy > this.maxEnergySeen) this.maxEnergySeen = avgEnergy;

          const base64 = floatTo16BitPCMBase64(samples);
          if (wsReadyForAudio && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ audio: base64 }));
          } else if (ws.readyState === WebSocket.CONNECTING && pendingFrames.length < 16) {
            pendingFrames.push(base64);
          }
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data as string) as {
              interimTranscript?: string;
              transcript?: string;
              error?: string;
            };
            if (msg.error) {
              // Fall back to SpeechRecognition if WebSocket transcription unavailable
              this.cleanupCaptureSockets();
              this.startBrowserSpeechRecognitionFallback(language, callbacks);
              return;
            }
            if (msg.interimTranscript) {
              const combined = `${this.capturedText} ${msg.interimTranscript}`.trim();
              callbacks.onInterim(combined);
              resetSilenceWatchdog();
            }
            if (msg.transcript) {
              this.capturedText = `${this.capturedText} ${msg.transcript}`.trim();
              callbacks.onInterim(this.capturedText);
              resetSilenceWatchdog();
            }
          } catch {
            // Ignore malformed WS message
          }
        };

        ws.onerror = () => {
          if (!this.isCapturing) return;
          this.cleanupCaptureSockets();
          this.startBrowserSpeechRecognitionFallback(language, callbacks);
        };

        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')) {
          this.cleanupCaptureAll();
          callbacks.onError(
            'Microphone access was blocked. Allow the microphone in your browser settings, or type your question below.'
          );
          callbacks.onEnded();
          return;
        }
        // Try browser SpeechRecognition fallback
      }
    }

    this.startBrowserSpeechRecognitionFallback(language, callbacks);
  }

  private startBrowserSpeechRecognitionFallback(
    language: LanguageCode,
    callbacks: VoiceCaptureCallbacks
  ): void {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      this.cleanupCaptureAll();
      callbacks.onError(
        'Voice input is not supported in this browser. Open in Chrome or type your question below.'
      );
      callbacks.onEnded();
      return;
    }

    const rec = new SpeechRec();
    this.speechRecognition = rec;
    const meta = SUPPORTED_LANGUAGES.find((l) => l.code === language);
    rec.lang = meta?.bcp47 ?? 'ta-IN';
    rec.interimResults = true;
    rec.continuous = true;

    rec.onresult = (event: SpeechRecognitionEvent) => {
      let full = '';
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const alt = result[0];
        if (result.isFinal && typeof alt.confidence === 'number' && alt.confidence > 0 && alt.confidence < 0.35) {
          continue;
        }
        full += `${alt.transcript} `;
      }
      this.capturedText = full.trim();
      if (this.capturedText) {
        callbacks.onInterim(this.capturedText);
      }
    };

    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        callbacks.onError(
          'Microphone permission is off. Allow microphone access in Chrome, or type below.'
        );
      } else if (event.error === 'no-speech') {
        callbacks.onNoSpeechOrNoise();
      }
      this.cleanupCaptureAll();
      callbacks.onEnded();
    };

    rec.onend = () => {
      if (this.isCapturing) {
        this.finishCapture(false);
      }
    };

    try {
      rec.start();
    } catch {
      this.cleanupCaptureAll();
      callbacks.onError('Could not start microphone. Please try typing your question.');
      callbacks.onEnded();
    }
  }

  public stopSingleTurnListen(): void {
    if (!this.isCapturing) return;
    this.finishCapture(false);
  }

  private finishCapture(silentTimeout: boolean): void {
    const text = this.capturedText.trim();
    const callbacks = this.captureCallbacks;
    const hadAudioEnergy = this.maxEnergySeen > 0.008;
    this.cleanupCaptureAll();

    if (!callbacks) return;
    if (text && text !== '[UNCLEAR]') {
      callbacks.onFinal(text);
    } else if (!silentTimeout || hadAudioEnergy) {
      callbacks.onNoSpeechOrNoise();
    }
    callbacks.onEnded();
  }

  private cleanupCaptureSockets(): void {
    if (this.processor) {
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.inputAudioCtx) {
      void this.inputAudioCtx.close().catch(() => {});
      this.inputAudioCtx = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }

  private cleanupCaptureAll(): void {
    this.isCapturing = false;
    if (this.silenceTimer) {
      window.clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.hardStopTimer) {
      window.clearTimeout(this.hardStopTimer);
      this.hardStopTimer = null;
    }
    if (this.speechRecognition) {
      try {
        this.speechRecognition.stop();
      } catch {
        // Ignore
      }
      this.speechRecognition = null;
    }
    this.cleanupCaptureSockets();
  }

  // Real-time Gemini Live Conversation (gemini-3.8-live via /live WebSocket)
  public async startLiveConversation(callbacks: LiveSessionCallbacks): Promise<void> {
    this.liveUserStopped = false;
    this.liveRetryAttempted = false;
    await this.connectLiveSession(callbacks);
  }

  private async connectLiveSession(callbacks: LiveSessionCallbacks): Promise<void> {
    this.cleanupLiveSessionResources();
    this.stopSpeaking();

    try {
      this.liveStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${location.host}/live`);
      this.liveWs = ws;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      this.liveInputCtx = inputCtx;
      this.liveOutputCtx = outputCtx;
      this.nextStartTime = outputCtx.currentTime;

      const source = inputCtx.createMediaStreamSource(this.liveStream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      this.liveProcessor = processor;
      source.connect(processor);
      processor.connect(inputCtx.destination);

      let liveSessionReady = false;
      const pendingLiveFrames: string[] = [];

      const bumpInactivityTimer = () => {
        if (this.liveInactivityTimer) window.clearTimeout(this.liveInactivityTimer);
        this.liveInactivityTimer = window.setTimeout(() => {
          this.stopLiveConversation();
          callbacks.onClosed();
        }, 90000);
      };
      bumpInactivityTimer();

      processor.onaudioprocess = (event) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const samples = event.inputBuffer.getChannelData(0);
        let energy = 0;
        for (let i = 0; i < samples.length; i++) energy += Math.abs(samples[i]);
        if (energy / samples.length > 0.004) bumpInactivityTimer();

        const base64 = floatTo16BitPCMBase64(samples);
        if (liveSessionReady) {
          ws.send(JSON.stringify({ audio: base64 }));
        } else if (pendingLiveFrames.length < 12) {
          pendingLiveFrames.push(base64);
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            turnComplete?: boolean;
            error?: string;
            retryable?: boolean;
          };
          if (msg.ready) {
            liveSessionReady = true;
            while (pendingLiveFrames.length > 0 && ws.readyState === WebSocket.OPEN) {
              const frame = pendingLiveFrames.shift();
              if (frame) ws.send(JSON.stringify({ audio: frame }));
            }
            callbacks.onReady();
          }
          if (msg.error) {
            if (msg.retryable && !this.liveRetryAttempted && !this.liveUserStopped) {
              this.liveRetryAttempted = true;
              window.setTimeout(() => {
                if (!this.liveUserStopped) void this.connectLiveSession(callbacks);
              }, 1500);
              return;
            }
            callbacks.onError(msg.error);
          }
          if (msg.inputTranscript) {
            bumpInactivityTimer();
            callbacks.onInputTranscript(msg.inputTranscript);
          }
          if (msg.outputTranscript) {
            bumpInactivityTimer();
            callbacks.onOutputTranscript(msg.outputTranscript);
          }
          if (msg.turnComplete) callbacks.onTurnComplete();
          if (msg.interrupted) {
            for (const src of this.activeSources) {
              try {
                src.stop();
              } catch {
                // Ignore
              }
            }
            this.activeSources = [];
            if (this.liveOutputCtx) {
              this.nextStartTime = this.liveOutputCtx.currentTime;
            }
          }
          if (msg.audio && this.liveOutputCtx) {
            this.playLivePcmChunk(this.liveOutputCtx, msg.audio);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onerror = () => {
        if (!this.liveRetryAttempted && !this.liveUserStopped) {
          this.liveRetryAttempted = true;
          window.setTimeout(() => {
            if (!this.liveUserStopped) void this.connectLiveSession(callbacks);
          }, 1500);
          return;
        }
        callbacks.onError('Live voice connection interrupted.');
      };

      ws.onclose = () => {
        if (!this.liveUserStopped) {
          this.cleanupLiveSessionResources();
          callbacks.onClosed();
        }
      };
    } catch (err) {
      this.stopLiveConversation();
      callbacks.onError(
        err instanceof Error
          ? err.message
          : 'Could not start microphone for Live conversation.'
      );
    }
  }

  private playLivePcmChunk(ctx: AudioContext, base64Pcm: string): void {
    const bytes = base64ToUint8Array(base64Pcm);
    const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const startTime = Math.max(ctx.currentTime, this.nextStartTime);
    source.start(startTime);
    this.nextStartTime = startTime + audioBuffer.duration;
    this.activeSources.push(source);
    source.onended = () => {
      this.activeSources = this.activeSources.filter((s) => s !== source);
    };
  }

  public stopLiveConversation(): void {
    this.liveUserStopped = true;
    this.cleanupLiveSessionResources();
  }

  private cleanupLiveSessionResources(): void {
    if (this.liveInactivityTimer) {
      window.clearTimeout(this.liveInactivityTimer);
      this.liveInactivityTimer = null;
    }
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    }
    this.activeSources = [];
    if (this.liveProcessor) {
      this.liveProcessor.disconnect();
      this.liveProcessor = null;
    }
    if (this.liveInputCtx) {
      void this.liveInputCtx.close().catch(() => {});
      this.liveInputCtx = null;
    }
    if (this.liveOutputCtx) {
      void this.liveOutputCtx.close().catch(() => {});
      this.liveOutputCtx = null;
    }
    if (this.liveStream) {
      this.liveStream.getTracks().forEach((t) => t.stop());
      this.liveStream = null;
    }
    if (this.liveWs) {
      try {
        this.liveWs.close();
      } catch {
        // Ignore
      }
      this.liveWs = null;
    }
  }
}

export const voiceService = new VoiceService();
