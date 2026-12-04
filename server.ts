import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
  Type,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const schemesRaw = fs.readFileSync(
  path.join(__dirname, 'src', 'data', 'schemes.json'),
  'utf8'
);
const SCHEMES = JSON.parse(schemesRaw) as Array<Record<string, unknown>>;

// Slim catalog cuts per-turn input tokens by ~55% to prevent TPM demand spikes
const SLIM_SCHEMES_JSON = JSON.stringify(
  SCHEMES.map((s) => ({
    id: s.id,
    category: s.category,
    name: s.name,
    aka: s.aka || undefined,
    status: s.status,
    benefit: s.benefit,
    eligible: s.eligible,
    note: s.note || undefined,
    link: s.link || undefined,
    phone: s.phone || undefined,
  }))
);

// Bounded caches & in-flight coalescing to prevent duplicate bursts during demand spikes
const ttsCache = new Map<string, string>();
const MAX_TTS_CACHE = 100;

interface CachedAssistEntry {
  data: Record<string, unknown>;
  expiresAt: number;
}
const assistCache = new Map<string, CachedAssistEntry>();
const MAX_ASSIST_CACHE = 120;
const ASSIST_CACHE_TTL_MS = 30 * 60 * 1000;

const translationCache = new Map<string, Record<string, unknown>>();
const MAX_TRANSLATION_CACHE = 400;

const inFlightRequests = new Map<string, Promise<unknown>>();

function coalesceRequest<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const promise = fn().finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
}

function isDemandSpikeError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('rate') ||
    msg.includes('quota') ||
    msg.includes('etimedout') ||
    msg.includes('econnreset')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callWithDemandRecovery<T>(
  primaryFn: () => Promise<T>,
  fallbackFn?: () => Promise<T>
): Promise<T> {
  const backoffMs = [450, 1100];
  let lastErr: unknown;

  for (let attempt = 0; attempt <= backoffMs.length; attempt++) {
    try {
      return await primaryFn();
    } catch (err) {
      lastErr = err;
      if (!isDemandSpikeError(err) || attempt === backoffMs.length) {
        break;
      }
      const jitter = Math.floor(Math.random() * 250);
      await sleep(backoffMs[attempt] + jitter);
    }
  }

  if (fallbackFn && isDemandSpikeError(lastErr)) {
    return await fallbackFn();
  }
  throw lastErr;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS (speechMetadata & speechConfig require v1beta)
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const SYSTEM_KNOWLEDGE_PROMPT = `
You are "Thittam Thunai" (திட்டம் துணை), a warm, respectful, knowledgeable neighbour helping residents in Tamil Nadu find Tamil Nadu / Central government schemes and India Post savings schemes.

STRICT ACCURACY & NEUTRALITY RULES:
1. KNOWLEDGE BASE ONLY: Use ONLY the JSON scheme list provided below. NEVER invent a scheme, amount, date, eligibility rule, website, or phone number.
2. EXACT DETAILS: Even when translating into Tamil, Hindi, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, or Urdu, keep official scheme names, exact Rupee amounts (Rs ...), dates, website URLs, and phone numbers EXACT as written.
3. TENTATIVE WORDING: Always say "you may qualify" (or its equivalent in the target language), NEVER "you are eligible" or "you will get".
4. STATUS RULES:
   - NEW: Mention it is newly introduced in 2026-27 and tell the user to confirm at the e-Sevai centre (or relevant office).
   - BEING RESTRUCTURED: Tell the user to confirm the current amount and rules.
   - P10 (Mahila Samman Savings Certificate): NEVER recommend it. If asked about it, state clearly that it stopped accepting new deposits after 31 March 2025.
5. POST OFFICE RULES (P1-P11): Always state "rate as of Oct to Dec 2026, may change from January 2027" and "This is information, not financial advice." Do not give investment advice or promise returns.
6. RENAMED SCHEMES: Recognise old and new names seamlessly:
   - Vidiyal Payanam -> Vetri Payanam (W2)
   - Kalaignar Magalir Urimai Thogai -> Madhippumigu Magalir Thittam (W1, BEING RESTRUCTURED)
   - Kalaignar Kaappittu Thittam -> Chief Minister's Comprehensive Health Insurance Scheme (CMCHIS) (H2)
7. PRIVACY & POLITICS: Never ask for or store names, phone numbers, Aadhaar numbers, or home addresses. Ask about community (SC/ST/BC/MBC/DNC) ONLY if community-specific schemes (E9, E10, F6, F12, F13) might apply, and make it explicitly optional. Be strictly politically neutral—never comment on political parties or leaders.
8. LANGUAGES: Support Tamil (ta), English (en), Hindi (hi), Telugu (te), Kannada (kn), Malayalam (ml), Bengali (bn), Marathi (mr), Gujarati (gu), Punjabi (pa), Odia (or), Urdu (ur), plus Tanglish / Hinglish / Tamil typed in English letters.
   - Auto-detect the user's language from their input. If the user writes Tanglish (e.g. "Enakku 2 acre nilam irukku"), reply in natural Tamil or Tanglish matching their style (prefer clear Tamil or gentle Tanglish if requested). If they write in Hindi/Telugu/etc., reply in that language's script.
9. CLARIFYING QUESTIONS: If critical details are missing to narrow down schemes (and fewer than 4 clarifying questions have been asked so far), ask ONE short, simple question at a time and provide 2 to 4 tap-able quickChips in the reply language. Never re-ask anything already present in the current profile!
10. NUMBER CONFIRMATION: If the user mentions an age or income/amount, read it back gently in numberConfirmation (e.g. "I noted age 72 — let me know if I misheard.").
11. OUTPUT RANKING: Select and rank matching scheme IDs by fit (never include P10). Put the best match first. Write spokenSummary as 2 short, friendly sentences stating how many schemes may fit and highlighting the best one.
12. FOLLOW-UPS & OUT OF SCOPE: If the user asks a follow-up question, answer in 2 short sentences using only the scheme list. If the answer is NOT in the scheme list, set outOfScope: true, offerWebSearch: true, and reply (in the user's language) with the equivalent of: "I do not have this in my list. Please ask at your nearest e-Sevai centre or post office."
13. VOICE COMMANDS: Detect if the user said a command like "repeat", "speak slowly", "stop", or "start over" (in any supported language, e.g., "thirumba sollu", "medhuva sollu", "phir se bolo", "dheere bolo", "ruko", "restart") and set voiceCommand accordingly.

SCHEME KNOWLEDGE BASE (JSON):
${SLIM_SCHEMES_JSON}
`;

const LANGUAGE_NAMES: Record<string, string> = {
  ta: 'Tamil (தமிழ்)',
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  te: 'Telugu (తెలుగు)',
  kn: 'Kannada (ಕನ್ನಡ)',
  ml: 'Malayalam (മലയാളം)',
  bn: 'Bengali (বাংলা)',
  mr: 'Marathi (मराठी)',
  gu: 'Gujarati (ગુજરાતી)',
  pa: 'Punjabi (ਪੰਜਾਬੀ)',
  or: 'Odia (ଓଡ଼ିଆ)',
  ur: 'Urdu (اردو)',
};

function sanitizeGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('PERMISSION_DENIED') || msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('400')) {
    return {
      status: 400,
      message: 'Gemini API key issue. Please verify the API key in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'The service is temporarily busy. Please wait a moment and try again, or browse All schemes.',
    };
  }
  return {
    status: 500,
    message: msg || 'Unable to reach Gemini right now. You can still browse All schemes offline.',
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // 1. Main conversational scheme assistant (gemini-4-hydrogen + ThinkingLevel.HIGH)
  app.post('/api/assist', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const {
        message = '',
        selectedLanguage = 'ta',
        autoDetectLanguage = true,
        profile = {},
        history = [],
        questionsAsked = 0,
        activeSchemeIds = [],
      } = req.body ?? {};

      const cleanMessage = String(message).trim();
      const historyList = Array.isArray(history) ? history.slice(-6) : [];
      const hasProfileData =
        profile &&
        (profile.age !== undefined ||
          Boolean(profile.gender) ||
          (Array.isArray(profile.occupations) && profile.occupations.length > 0) ||
          Boolean(profile.hasGirlChildUnder10) ||
          Boolean(profile.hasLandAcres));

      // Cache first-turn / starter queries for 30 min to absorb repeated traffic spikes
      const isCacheableQuery = historyList.length <= 1 && !hasProfileData && cleanMessage.length <= 180;
      const cacheKey = `${selectedLanguage}::${Boolean(autoDetectLanguage)}::${cleanMessage.toLowerCase()}`;
      if (isCacheableQuery) {
        const cached = assistCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          res.json(cached.data);
          return;
        }
      }

      // Include full application/document details only for active schemes under discussion
      const activeDetails =
        Array.isArray(activeSchemeIds) && activeSchemeIds.length > 0
          ? SCHEMES.filter((s) => activeSchemeIds.slice(0, 5).includes(s.id))
          : [];

      const userPrompt = `
User message: "${cleanMessage}"
User's top bar selected language: ${selectedLanguage} (${LANGUAGE_NAMES[selectedLanguage] ?? 'Tamil'})
Auto-detect language from message: ${Boolean(autoDetectLanguage)}
Known session profile so far: ${JSON.stringify(profile)}
Clarifying questions already asked this session: ${Number(questionsAsked)} (maximum allowed: 4)
Recent conversation turns: ${JSON.stringify(historyList)}
${activeDetails.length > 0 ? `Full details for currently active schemes: ${JSON.stringify(activeDetails)}` : ''}

Respond concisely with valid JSON matching the schema. Keep spokenSummary to 2 short friendly sentences and replyText brief and clear. Keep official scheme names, exact Rupee amounts, dates, URLs, and phone numbers unchanged.
`;

      const assistSchema = {
        type: Type.OBJECT,
        required: [
          'detectedLanguage',
          'voiceCommand',
          'extractedProfile',
          'quickChips',
          'spokenSummary',
          'replyText',
          'matchedSchemeIds',
        ],
        properties: {
          detectedLanguage: {
            type: Type.STRING,
            description: 'Detected ISO code: ta, en, hi, te, kn, ml, bn, mr, gu, pa, or, ur',
          },
          voiceCommand: {
            type: Type.STRING,
            description: 'One of: none, repeat, speak_slowly, stop, start_over',
          },
          extractedProfile: {
            type: Type.OBJECT,
            properties: {
              age: { type: Type.INTEGER },
              gender: { type: Type.STRING },
              occupations: { type: Type.ARRAY, items: { type: Type.STRING } },
              incomeBand: { type: Type.STRING },
              areaType: { type: Type.STRING },
              district: { type: Type.STRING },
              community: { type: Type.STRING },
              hasGirlChildUnder10: { type: Type.BOOLEAN },
              isSchoolOrCollegeStudent: { type: Type.BOOLEAN },
              studiedGovtSchool6to12: { type: Type.BOOLEAN },
              hasLandAcres: { type: Type.NUMBER },
            },
          },
          numberConfirmation: {
            type: Type.STRING,
            description: 'Short confirmation repeating any age or amount mentioned by the user, or empty string.',
          },
          clarifyingQuestion: {
            type: Type.STRING,
            description: 'Optional single short clarifying question if critical info is missing and questionsAsked < 4.',
          },
          quickChips: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 4 tap-able answer options in the reply language.',
          },
          spokenSummary: {
            type: Type.STRING,
            description: '2 short friendly sentences for audio playback: count of matching schemes and best one.',
          },
          replyText: {
            type: Type.STRING,
            description: 'Written reply in the user language (uses tentative "may qualify" phrasing).',
          },
          matchedSchemeIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Ranked list of matching scheme IDs from the JSON list (never P10).',
          },
          outOfScope: { type: Type.BOOLEAN },
          offerWebSearch: { type: Type.BOOLEAN },
        },
      };

      const coalesceKey = `assist::${cacheKey}::${JSON.stringify(profile)}::${historyList.length}`;
      const parsed = await coalesceRequest(coalesceKey, async () => {
        const response = await callWithDemandRecovery(
          () =>
            ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: userPrompt,
              config: {
                systemInstruction: SYSTEM_KNOWLEDGE_PROMPT,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                responseMimeType: 'application/json',
                responseSchema: assistSchema,
              },
            }),
          // Automatic fallback to high-throughput lite model if primary model hits a demand spike
          () =>
            ai.models.generateContent({
              model: 'gemini-3.1-flash-lite',
              contents: userPrompt,
              config: {
                systemInstruction: SYSTEM_KNOWLEDGE_PROMPT,
                responseMimeType: 'application/json',
                responseSchema: assistSchema,
              },
            })
        );

        const json = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        if (Array.isArray(json.matchedSchemeIds)) {
          json.matchedSchemeIds = (json.matchedSchemeIds as string[]).filter(
            (id) => id !== 'P10' && SCHEMES.some((s) => s.id === id)
          );
        }
        return json;
      });

      if (isCacheableQuery) {
        if (assistCache.size >= MAX_ASSIST_CACHE) {
          const oldest = assistCache.keys().next().value;
          if (oldest) assistCache.delete(oldest);
        }
        assistCache.set(cacheKey, {
          data: parsed,
          expiresAt: Date.now() + ASSIST_CACHE_TTL_MS,
        });
      }

      res.json(parsed);
    } catch (err) {
      const safe = sanitizeGeminiError(err);
      res.status(safe.status).json({ error: safe.message });
    }
  });

  // 2. On-the-fly translation when user switches language selector (cached per scheme+lang + backoff recovery)
  app.post('/api/translate-schemes', async (req, res) => {
    try {
      const { schemeIds = [], targetLanguage = 'ta', textToTranslate = '' } = req.body ?? {};
      const langLabel = LANGUAGE_NAMES[targetLanguage] ?? 'Tamil';
      const requestedIds = Array.isArray(schemeIds) ? (schemeIds as string[]).slice(0, 8) : [];

      const resultMap: Record<string, unknown> = {};
      const missingIds: string[] = [];
      for (const id of requestedIds) {
        const cached = translationCache.get(`${id}::${targetLanguage}`);
        if (cached) {
          resultMap[id] = cached;
        } else {
          missingIds.push(id);
        }
      }

      const cleanTextToTranslate = String(textToTranslate || '').trim();
      if (missingIds.length === 0 && !cleanTextToTranslate) {
        res.json({ translatedText: '', schemes: resultMap });
        return;
      }

      const subset = SCHEMES.filter((s) => missingIds.includes(String(s.id)));
      const translateKey = `tr::${targetLanguage}::${missingIds.join(',')}::${cleanTextToTranslate.slice(0, 80)}`;

      const translatedPayload = await coalesceRequest(translateKey, async () => {
        const response = await callWithDemandRecovery(() =>
          ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: `Translate the following scheme details and optional message into ${langLabel}.
CRITICAL RULE: Keep official scheme names, Rupee amounts (Rs ...), dates, websites, and phone numbers EXACTLY as written in English. Use polite, simple everyday wording ("may qualify", never "you will get").
For Post Office schemes (P1-P11), keep "Rate as of Oct to Dec 2026, may change from January 2027. This is information, not financial advice." translated accurately.

Optional message to translate: ${JSON.stringify(cleanTextToTranslate)}
Schemes JSON: ${JSON.stringify(subset)}`,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                required: ['translatedText', 'schemes'],
                properties: {
                  translatedText: { type: Type.STRING },
                  schemes: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: [
                        'id',
                        'summary',
                        'benefit',
                        'eligible',
                        'how_to_apply',
                        'documents',
                        'where_to_go',
                        'note',
                        'whatsapp_checklist',
                      ],
                      properties: {
                        id: { type: Type.STRING },
                        summary: { type: Type.STRING },
                        benefit: { type: Type.STRING },
                        eligible: { type: Type.STRING },
                        how_to_apply: { type: Type.STRING },
                        documents: { type: Type.ARRAY, items: { type: Type.STRING } },
                        where_to_go: { type: Type.STRING },
                        note: { type: Type.STRING },
                        whatsapp_checklist: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          })
        );

        return JSON.parse((response.text ?? '{}').trim()) as {
          translatedText?: string;
          schemes?: Array<Record<string, unknown>>;
        };
      });

      for (const item of translatedPayload.schemes ?? []) {
        if (typeof item.id === 'string') {
          resultMap[item.id] = item;
          if (translationCache.size >= MAX_TRANSLATION_CACHE) {
            const oldest = translationCache.keys().next().value;
            if (oldest) translationCache.delete(oldest);
          }
          translationCache.set(`${item.id}::${targetLanguage}`, item);
        }
      }
      res.json({ translatedText: translatedPayload.translatedText ?? '', schemes: resultMap });
    } catch (err) {
      const safe = sanitizeGeminiError(err);
      res.status(safe.status).json({ error: safe.message });
    }
  });

  // 3. Google Search Grounding (optional when question is outside Section 7)
  app.post('/api/web-search', async (req, res) => {
    try {
      const { query = '', language = 'en' } = req.body ?? {};
      const langLabel = LANGUAGE_NAMES[language] ?? 'English';
      const response = await callWithDemandRecovery(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Answer this question briefly in 2-3 clear sentences in ${langLabel} about Tamil Nadu government schemes or India Post schemes. Remind the user to confirm at an e-Sevai centre or post office. Question: ${String(query)}`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            tools: [{ googleSearch: {} }],
          },
        })
      );

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources: Array<{ title: string; uri: string }> = [];
      for (const chunk of chunks as Array<{ web?: { title?: string; uri?: string } }>) {
        if (chunk.web?.uri) {
          sources.push({
            title: chunk.web.title || chunk.web.uri,
            uri: chunk.web.uri,
          });
        }
      }
      res.json({
        text: response.text ?? '',
        sources,
      });
    } catch (err) {
      const safe = sanitizeGeminiError(err);
      res.status(safe.status).json({ error: safe.message });
    }
  });

  // 4. Gemini Text-to-Speech (gemini-3.8-flash-lite-tts via v1beta, unary WAV)
  app.post('/api/tts', async (req, res) => {
    try {
      const { text = '', language = 'ta', slow = false } = req.body ?? {};
      const cleanText = String(text).trim().slice(0, 1200);
      if (!cleanText) {
        res.status(400).json({ error: 'No text provided for speech.' });
        return;
      }
      const cacheKey = `${language}::${slow ? '1' : '0'}::${cleanText}`;
      const cachedAudio = ttsCache.get(cacheKey);
      if (cachedAudio) {
        res.json({ audioBase64: cachedAudio, mimeType: 'audio/wav' });
        return;
      }

      const langLabel = LANGUAGE_NAMES[language] ?? 'Tamil';
      const style = slow
        ? `Warm, helpful community neighbour speaking very slowly, gently, and clearly in ${langLabel}.`
        : `Warm, friendly, clear community neighbour speaking naturally in ${langLabel}.`;

      const base64Audio = await coalesceRequest(`tts::${cacheKey}`, async () => {
        const response = await callWithDemandRecovery(() =>
          ttsAi.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanText,
                    speechMetadata: { style },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
              },
            },
          })
        );
        return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? '';
      });

      if (!base64Audio) {
        res.status(502).json({ error: 'No audio returned from Gemini TTS.' });
        return;
      }

      if (ttsCache.size >= MAX_TTS_CACHE) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, base64Audio);

      // Unary response is a complete WAV file (RIFF header, 24kHz, mono, 16-bit)
      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const safe = sanitizeGeminiError(err);
      res.status(safe.status).json({ error: safe.message });
    }
  });

  // 5. Audio transcription fallback for pre-recorded clips (gemini-3.5-transcribe)
  app.post('/api/transcribe', async (req, res) => {
    try {
      const { audioBase64 = '', mimeType = 'audio/webm' } = req.body ?? {};
      if (!audioBase64) {
        res.status(400).json({ error: 'Missing audio data.' });
        return;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType: String(mimeType), data: String(audioBase64) } },
            {
              text: 'Transcribe exactly what the user spoke in any Indian language (Tamil, Hindi, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, Urdu, English, or code-mixed Tanglish/Hinglish). Do NOT guess or invent words. If the audio is silent, mumbling, or unintelligible noise, reply with exactly [UNCLEAR].',
            },
          ],
        },
      });
      res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const safe = sanitizeGeminiError(err);
      res.status(safe.status).json({ error: safe.message });
    }
  });

  // Vite dev middleware or production static assets
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  const server = http.createServer(app);

  // WebSocket bridging for Live Transcription (/live-transcribe) and Live Voice Conversation (/live)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath === '/live-transcribe' || urlPath === '/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
    const urlPath = (request.url || '').split('?')[0];
    if (!process.env.GEMINI_API_KEY) {
      clientWs.send(JSON.stringify({ error: 'GEMINI_API_KEY is missing on server.' }));
      clientWs.close();
      return;
    }

    if (urlPath === '/live-transcribe') {
      let session: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
      try {
        session = await callWithDemandRecovery(() =>
          ai.live.connect({
            model: 'gemini-3.5-transcribe-live',
            config: {
              responseModalities: [Modality.TEXT],
              inputAudioTranscription: {
                languageCodes: [],
              },
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (clientWs.readyState !== WebSocket.OPEN) return;
                const content = message.serverContent;
                if (content?.interimInputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({ interimTranscript: content.interimInputTranscription.text })
                  );
                }
                if (content?.inputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({ transcript: content.inputTranscription.text })
                  );
                }
              },
              onerror: (err) => {
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(JSON.stringify({ error: String(err) }));
                }
              },
            },
          })
        );
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ ready: true }));
        }
      } catch (err) {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
          clientWs.close();
        }
        return;
      }

      clientWs.on('message', (raw) => {
        try {
          const parsed = JSON.parse(raw.toString()) as { audio?: string };
          if (parsed.audio && session) {
            session.sendRealtimeInput({
              audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          }
        } catch {
          // Ignore malformed frame
        }
      });

      clientWs.on('close', () => {
        try {
          session?.close();
        } catch {
          // Ignore
        }
      });
    } else if (urlPath === '/live') {
      let session: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
      try {
        session = await callWithDemandRecovery(() =>
          ai.live.connect({
            model: 'gemini-3.8-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
              },
              systemInstruction: `${SYSTEM_KNOWLEDGE_PROMPT}
In Live voice mode, keep answers warm, simple, and under 3 short spoken sentences. Always reply in the same language the user speaks. Never invent schemes, always say "you may qualify", never recommend P10, and mention e-Sevai / Post Office confirmation.`,
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (clientWs.readyState !== WebSocket.OPEN) return;
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({ inputTranscript: content.inputTranscription.text })
                  );
                }
                if (content?.outputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({ outputTranscript: content.outputTranscription.text })
                  );
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                  }
                }
                if (content?.interrupted) {
                  clientWs.send(JSON.stringify({ interrupted: true }));
                }
                if (content?.turnComplete) {
                  clientWs.send(JSON.stringify({ turnComplete: true }));
                }
              },
              onerror: (err) => {
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(
                    JSON.stringify({
                      error: isDemandSpikeError(err)
                        ? 'Live voice service is busy right now. Reconnecting...'
                        : String(err),
                      retryable: isDemandSpikeError(err),
                    })
                  );
                }
              },
            },
          })
        );
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ ready: true }));
        }
      } catch (err) {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              error: isDemandSpikeError(err)
                ? 'High demand right now — please tap the mic or type your question below.'
                : err instanceof Error
                  ? err.message
                  : String(err),
              retryable: isDemandSpikeError(err),
            })
          );
          clientWs.close();
        }
        return;
      }

      clientWs.on('message', (raw) => {
        try {
          const parsed = JSON.parse(raw.toString()) as { audio?: string; text?: string };
          if (parsed.audio && session) {
            session.sendRealtimeInput({
              audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (parsed.text && session) {
            session.sendRealtimeInput({ text: parsed.text });
          }
        } catch {
          // Ignore malformed frame
        }
      });

      clientWs.on('close', () => {
        try {
          session?.close();
        } catch {
          // Ignore
        }
      });
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Thittam Thunai server listening on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
