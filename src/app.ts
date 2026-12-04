import { User } from 'firebase/auth';
import { renderTempleSunsetBannerSVG } from './components/BannerArtwork.ts';
import {
  ALL_CATEGORIES,
  CATEGORY_COLOR_MAP,
  getUIStrings,
  SUPPORTED_LANGUAGES,
} from './constants.ts';
import {
  buildWhatsAppShareUrl,
  queryAssistant,
  searchWebUnverified,
  translateSchemes,
} from './services/apiService.ts';
import {
  loadSavedSchemeIds,
  loadUserPreferences,
  removeSchemeBookmark,
  saveSchemeBookmark,
  saveUserPreferences,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
} from './services/firebaseService.ts';
import { schemeStore } from './services/schemeCache.ts';
import { voiceService } from './services/voiceService.ts';
import {
  ChatMessage,
  LanguageCode,
  Scheme,
  SchemeCategory,
  SchemeStatus,
  UserProfile,
  VoiceState,
} from './types.ts';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getStatusBadgeMarkup(status: string): string {
  if (status === SchemeStatus.NEW) {
    return `<span class="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 whitespace-nowrap shrink-0">
      <svg class="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2l2.2 5.4 5.8.5-4.4 3.8 1.3 5.7L10 14.3 5.1 17.4l1.3-5.7L2 7.9l5.8-.5L10 2z"/></svg>
      NEW · Confirm at e-Sevai
    </span>`;
  }
  if (status === SchemeStatus.BEING_RESTRUCTURED) {
    return `<span class="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md bg-orange-500/15 text-orange-900 dark:text-orange-300 border border-orange-500/35 whitespace-nowrap shrink-0">
      <svg class="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 6a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 6zm0 9a1 1 0 100-2 1 1 0 000 2z" clip-rule="evenodd"/></svg>
      BEING RESTRUCTURED · Confirm amount
    </span>`;
  }
  if (status === SchemeStatus.CLOSED) {
    return `<span class="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md bg-red-500/15 text-red-900 dark:text-red-300 border border-red-500/30 whitespace-nowrap shrink-0">
      CLOSED · After 31 Mar 2025
    </span>`;
  }
  return `<span class="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md bg-[#14573A]/10 dark:bg-emerald-400/15 text-[#14573A] dark:text-emerald-300 border border-[#14573A]/25 dark:border-emerald-400/30 whitespace-nowrap shrink-0">
    <svg class="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clip-rule="evenodd"/></svg>
    CHECKED · Nov 2026
  </span>`;
}

export class ThittamThunaiApp {
  private rootEl: HTMLElement;
  private language: LanguageCode = LanguageCode.TA;
  private autoDetectLanguage = true;
  private speakSlowly = false;
  private theme: 'light' | 'dark' = 'light';
  private activeView: 'helper' | 'all' = 'helper';

  // Voice & live state
  private voiceState: VoiceState = VoiceState.READY;
  private liveInterimText = '';
  private failedVoiceAttempts = 0;
  private voiceErrorNotice = '';
  private voiceUnavailableNotice = '';
  private voiceHelpOpen = false;
  private isLiveTalkActive = false;
  private liveTranscriptLines: string[] = [];

  // Conversation & session-only profile (zero PII)
  private profile: UserProfile = { occupations: [] };
  private questionsAsked = 0;
  private messages: ChatMessage[] = [];
  private matchedSchemeIds: string[] = [];
  private showAllMatched = false;
  private expandedSchemeIds = new Set<string>();
  private lastSpokenText = '';
  private copiedMessageId: string | null = null;
  private translatingCards = false;
  private isSubmitting = false;
  private translateAbortController: AbortController | null = null;
  private webSearchPendingIds = new Set<string>();

  // All Schemes state
  private allSchemesQuery = '';
  private allSchemesCategory = 'All';
  private forMeOnly = false;
  private isOnline = navigator.onLine;

  // Firebase Auth & Bookmarks (non-PII)
  private currentUser: User | null = null;
  private savedSchemeIds = new Set<string>();
  private authBusy = false;

  constructor(rootEl: HTMLElement) {
    this.rootEl = rootEl;
    this.restoreSessionState();
    this.bindGlobalEvents();
    this.render();
  }

  private restoreSessionState(): void {
    try {
      const savedLang = sessionStorage.getItem('tt_lang') as LanguageCode | null;
      if (savedLang && SUPPORTED_LANGUAGES.some((l) => l.code === savedLang)) {
        this.language = savedLang;
      }
      const savedTheme = localStorage.getItem('tt_theme');
      if (savedTheme === 'dark' || savedTheme === 'light') {
        this.theme = savedTheme;
      }
      const savedSlow = localStorage.getItem('tt_slow');
      if (savedSlow === 'true') this.speakSlowly = true;

      const localBookmarks = localStorage.getItem('tt_bookmarks');
      if (localBookmarks) {
        const arr = JSON.parse(localBookmarks) as string[];
        arr.forEach((id) => this.savedSchemeIds.add(id));
      }
    } catch {
      // Ignore storage failures
    }
    this.applyThemeClass();
  }

  private applyThemeClass(): void {
    if (this.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  private bindGlobalEvents(): void {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.render();
    });
    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.render();
    });

    subscribeAuth(async (user) => {
      this.currentUser = user;
      if (user) {
        try {
          const prefs = await loadUserPreferences(user.uid);
          if (prefs) {
            this.language = prefs.language;
            this.speakSlowly = prefs.speakSlowly;
            this.theme = prefs.theme;
            this.applyThemeClass();
          }
          const ids = await loadSavedSchemeIds(user.uid);
          ids.forEach((id) => this.savedSchemeIds.add(id));
        } catch (err) {
          console.warn('Could not sync preferences/bookmarks from Firestore:', err);
        }
      }
      this.render();
    });
  }

  private async persistPreferences(): Promise<void> {
    try {
      sessionStorage.setItem('tt_lang', this.language);
      localStorage.setItem('tt_theme', this.theme);
      localStorage.setItem('tt_slow', String(this.speakSlowly));
    } catch {
      // Ignore
    }
    if (this.currentUser) {
      try {
        await saveUserPreferences(this.currentUser.uid, {
          language: this.language,
          speakSlowly: this.speakSlowly,
          theme: this.theme,
        });
      } catch (err) {
        console.warn('Failed to persist preferences:', err);
      }
    }
  }

  private async handleLanguageChange(newLang: LanguageCode): Promise<void> {
    this.language = newLang;
    this.autoDetectLanguage = false;
    this.voiceUnavailableNotice = '';
    void this.persistPreferences();

    const visibleIds =
      this.activeView === 'helper'
        ? this.matchedSchemeIds.slice(0, this.showAllMatched ? 15 : 5)
        : schemeStore
            .searchAndFilter({
              query: this.allSchemesQuery,
              category: this.allSchemesCategory,
              forMeOnly: this.forMeOnly,
              profile: this.profile,
              lang: newLang,
            })
            .slice(0, 6)
            .map((s) => s.id);

    const lastAssistantMsg = [...this.messages].reverse().find((m) => m.role === 'assistant');

    if (this.isOnline && (visibleIds.length > 0 || lastAssistantMsg)) {
      this.translateAbortController?.abort();
      const controller = new AbortController();
      this.translateAbortController = controller;
      this.translatingCards = true;
      this.render();
      try {
        const res = await translateSchemes(
          {
            schemeIds: visibleIds,
            targetLanguage: newLang,
            textToTranslate: lastAssistantMsg?.text ?? '',
          },
          controller.signal
        );
        schemeStore.saveTranslations(newLang, res.schemes);
        if (lastAssistantMsg && res.translatedText) {
          lastAssistantMsg.text = res.translatedText;
          lastAssistantMsg.language = newLang;
        }
      } catch {
        // Keep cached or English copy silently if translation unavailable or aborted
      } finally {
        if (this.translateAbortController === controller) {
          this.translateAbortController = null;
          this.translatingCards = false;
        }
      }
    }

    this.render();
  }

  private handleStartOver(): void {
    voiceService.stopSpeaking();
    voiceService.stopSingleTurnListen();
    voiceService.stopLiveConversation();
    this.isLiveTalkActive = false;
    this.liveTranscriptLines = [];
    this.voiceState = VoiceState.READY;
    this.profile = { occupations: [] };
    this.questionsAsked = 0;
    this.messages = [];
    this.matchedSchemeIds = [];
    this.showAllMatched = false;
    this.expandedSchemeIds.clear();
    this.liveInterimText = '';
    this.failedVoiceAttempts = 0;
    this.voiceErrorNotice = '';
    this.voiceUnavailableNotice = '';
    this.lastSpokenText = '';
    this.forMeOnly = false;
    this.render();
  }

  private async handleUserSubmission(rawText: string): Promise<void> {
    const text = rawText.trim();
    if (!text || this.isSubmitting) return;

    this.voiceErrorNotice = '';
    this.voiceUnavailableNotice = '';
    this.liveInterimText = '';

    // Check immediate deterministic voice commands
    const lower = text.toLowerCase();
    if (/^(start over|restart|reset|மீண்டும் தொடங்கு|புதிதாக)$/i.test(lower)) {
      this.handleStartOver();
      return;
    }
    if (/^(stop|நிறுத்து|रुको|ஆపు)$/i.test(lower)) {
      voiceService.stopSpeaking();
      this.voiceState = VoiceState.READY;
      this.render();
      return;
    }
    if (/^(repeat|மீண்டும் சொல்|फिर से बोलो)$/i.test(lower) && this.lastSpokenText) {
      await this.speakMessage(this.lastSpokenText, this.language);
      return;
    }
    if (/^(speak slowly|slowly|மெதுவாக|धीरे बोलो)$/i.test(lower)) {
      this.speakSlowly = true;
      void this.persistPreferences();
      if (this.lastSpokenText) {
        await this.speakMessage(this.lastSpokenText, this.language);
      } else {
        this.render();
      }
      return;
    }

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      language: this.language,
      timestamp: Date.now(),
    };
    this.messages.push(userMsg);
    this.voiceState = VoiceState.THINKING;
    this.render();
    this.scrollToLatestMessage();

    if (!this.isOnline) {
      this.applyOfflineFallback(text);
      return;
    }

    this.isSubmitting = true;
    try {
      const historyPayload = this.messages.slice(-6).map((m) => ({
        role: m.role,
        text: m.text,
      }));
      const res = await queryAssistant({
        message: text,
        selectedLanguage: this.language,
        autoDetectLanguage: this.autoDetectLanguage,
        profile: this.profile,
        history: historyPayload,
        questionsAsked: this.questionsAsked,
        activeSchemeIds: this.matchedSchemeIds.slice(0, 5),
      });

      if (res.voiceCommand === 'start_over') {
        this.handleStartOver();
        return;
      }
      if (res.voiceCommand === 'stop') {
        voiceService.stopSpeaking();
        this.voiceState = VoiceState.READY;
        this.render();
        return;
      }
      if (res.voiceCommand === 'speak_slowly') {
        this.speakSlowly = true;
        void this.persistPreferences();
      }
      if (res.voiceCommand === 'repeat' && this.lastSpokenText) {
        await this.speakMessage(this.lastSpokenText, this.language);
        return;
      }

      if (
        this.autoDetectLanguage &&
        res.detectedLanguage &&
        SUPPORTED_LANGUAGES.some((l) => l.code === res.detectedLanguage)
      ) {
        this.language = res.detectedLanguage;
        try {
          sessionStorage.setItem('tt_lang', this.language);
        } catch {
          // Ignore
        }
      }

      // Merge extracted session-only profile
      if (res.extractedProfile) {
        const mergedOccupations = Array.from(
          new Set([
            ...(this.profile.occupations || []),
            ...(res.extractedProfile.occupations || []),
          ])
        );
        this.profile = {
          ...this.profile,
          ...res.extractedProfile,
          occupations: mergedOccupations,
        };
      }

      if (res.clarifyingQuestion) {
        this.questionsAsked = Math.min(4, this.questionsAsked + 1);
      }

      if (res.localizedSchemes) {
        schemeStore.saveTranslations(this.language, res.localizedSchemes);
      }

      if (Array.isArray(res.matchedSchemeIds) && res.matchedSchemeIds.length > 0) {
        this.matchedSchemeIds = res.matchedSchemeIds;
        this.showAllMatched = false;
      }

      const fullReplyParts: string[] = [];
      if (res.numberConfirmation) fullReplyParts.push(res.numberConfirmation);
      if (res.replyText) fullReplyParts.push(res.replyText);
      if (res.clarifyingQuestion) fullReplyParts.push(res.clarifyingQuestion);

      const combinedText = fullReplyParts.join('\n\n').trim() || res.spokenSummary;
      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: combinedText,
        language: this.language,
        timestamp: Date.now(),
        schemeIds: res.matchedSchemeIds,
        quickChips: res.quickChips,
        offerWebSearch: Boolean(res.offerWebSearch || res.outOfScope),
        webSearchQuery: text,
      };
      this.messages.push(assistantMsg);
      this.failedVoiceAttempts = 0;
      this.render();
      this.scrollToLatestMessage();

      // Translate uncached top matched scheme cards asynchronously so UI & voice start immediately
      if (this.language !== LanguageCode.EN && this.matchedSchemeIds.length > 0) {
        void this.localizeTopMatchedSchemes(this.language, this.matchedSchemeIds.slice(0, 5));
      }

      const spokenToRead = [res.numberConfirmation, res.spokenSummary, res.clarifyingQuestion]
        .filter(Boolean)
        .join(' ')
        .trim();
      this.isSubmitting = false;
      void this.speakMessage(spokenToRead || combinedText, this.language);
    } catch (err) {
      // If Gemini API hits an extended demand spike or network drops, recover locally
      const errMsg = err instanceof Error ? err.message : String(err);
      this.applyOfflineFallback(text, errMsg);
    } finally {
      this.isSubmitting = false;
    }
  }

  private async localizeTopMatchedSchemes(lang: LanguageCode, ids: string[]): Promise<void> {
    if (!this.isOnline || lang === LanguageCode.EN) return;
    const uncachedIds = ids.filter((id) => !schemeStore.getTranslation(id, lang));
    if (uncachedIds.length === 0) return;

    this.translateAbortController?.abort();
    const controller = new AbortController();
    this.translateAbortController = controller;
    this.translatingCards = true;
    const statusEl = document.getElementById('translating-status');
    if (statusEl) statusEl.classList.remove('hidden');

    try {
      const res = await translateSchemes(
        {
          schemeIds: uncachedIds,
          targetLanguage: lang,
        },
        controller.signal
      );
      schemeStore.saveTranslations(lang, res.schemes);
    } catch {
      // Keep English fallback gracefully
    } finally {
      if (this.translateAbortController === controller) {
        this.translateAbortController = null;
        this.translatingCards = false;
        if (this.activeView === 'helper') {
          this.render();
        }
      }
    }
  }

  private applyOfflineFallback(text: string, apiErr?: string): void {
    const strings = getUIStrings(this.language);
    const matches = schemeStore.smartLocalMatch(text, this.profile);
    const ids = matches.slice(0, 10).map((s) => s.id);
    if (ids.length > 0) {
      this.matchedSchemeIds = ids;
    }

    const prefix = apiErr
      ? `${apiErr} Showing local matches from our verified scheme list.`
      : strings.offlineNotice;
    const reply =
      ids.length > 0
        ? `${prefix} Found ${ids.length} schemes that may qualify (${matches[0].name} looks closest).`
        : prefix;

    this.messages.push({
      id: `a_${Date.now()}`,
      role: 'assistant',
      text: reply,
      language: this.language,
      timestamp: Date.now(),
      schemeIds: ids,
    });
    this.voiceState = VoiceState.READY;
    this.render();
    this.scrollToLatestMessage();
  }

  private async speakMessage(text: string, lang: LanguageCode): Promise<void> {
    this.lastSpokenText = text;
    this.voiceUnavailableNotice = '';
    await voiceService.speak(text, lang, this.speakSlowly, {
      onStart: () => {
        this.voiceState = VoiceState.SPEAKING;
        this.render();
      },
      onEnd: () => {
        if (this.voiceState === VoiceState.SPEAKING) {
          this.voiceState = VoiceState.READY;
          this.render();
        }
      },
      onVoiceUnavailable: () => {
        this.voiceUnavailableNotice = getUIStrings(lang).voiceNotAvailable;
        this.render();
      },
    });
  }

  private async handleMicClick(): Promise<void> {
    if (this.voiceState === VoiceState.SPEAKING) {
      voiceService.stopSpeaking();
      this.voiceState = VoiceState.READY;
      this.render();
      return;
    }

    if (this.voiceState === VoiceState.LISTENING) {
      voiceService.stopSingleTurnListen();
      return;
    }

    this.voiceErrorNotice = '';
    this.voiceUnavailableNotice = '';
    this.liveInterimText = '';
    this.voiceState = VoiceState.LISTENING;
    this.render();

    await voiceService.startSingleTurnListen(this.language, {
      onInterim: (interim) => {
        this.liveInterimText = interim;
        const liveLine = document.getElementById('live-you-said');
        if (liveLine) {
          liveLine.textContent = `${getUIStrings(this.language).youSaidPrefix} ${interim}`;
        } else {
          this.render();
        }
      },
      onFinal: (finalText) => {
        this.liveInterimText = '';
        void this.handleUserSubmission(finalText);
      },
      onSilenceReminder: () => {
        this.voiceErrorNotice = getUIStrings(this.language).didNotCatch;
        this.render();
      },
      onNoSpeechOrNoise: () => {
        this.failedVoiceAttempts += 1;
        this.voiceErrorNotice = getUIStrings(this.language).didNotCatch;
        this.voiceState = VoiceState.READY;
        this.render();
        void this.speakMessage(getUIStrings(this.language).didNotCatch, this.language);
      },
      onError: (msg) => {
        this.failedVoiceAttempts += 1;
        this.voiceErrorNotice = msg;
        this.voiceState = VoiceState.READY;
        this.render();
      },
      onEnded: () => {
        if (this.voiceState === VoiceState.LISTENING) {
          this.voiceState = VoiceState.READY;
          this.render();
        }
      },
    });
  }

  private async toggleLiveTalk(): Promise<void> {
    if (this.isLiveTalkActive) {
      voiceService.stopLiveConversation();
      this.isLiveTalkActive = false;
      this.voiceState = VoiceState.READY;
      this.render();
      return;
    }

    this.voiceErrorNotice = '';
    this.isLiveTalkActive = true;
    this.liveTranscriptLines = ['Connecting live voice helper...'];
    this.voiceState = VoiceState.LISTENING;
    this.render();

    let currentIn = '';
    let currentOut = '';

    await voiceService.startLiveConversation({
      onReady: () => {
        this.liveTranscriptLines = ['Connected — speak naturally in your language.'];
        this.render();
      },
      onInputTranscript: (txt) => {
        currentIn += txt;
        this.liveInterimText = currentIn;
        const liveLine = document.getElementById('live-you-said');
        if (liveLine) {
          liveLine.textContent = `${getUIStrings(this.language).youSaidPrefix} ${currentIn}`;
        }
      },
      onOutputTranscript: (txt) => {
        currentOut += txt;
        this.voiceState = VoiceState.SPEAKING;
        const liveBox = document.getElementById('live-talk-box');
        if (liveBox) {
          const lines = [...this.liveTranscriptLines.slice(-3), `Thittam Thunai: ${currentOut.trim()}`];
          liveBox.innerHTML = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
        }
      },
      onTurnComplete: () => {
        if (currentIn.trim()) this.liveTranscriptLines.push(`You: ${currentIn.trim()}`);
        if (currentOut.trim()) this.liveTranscriptLines.push(`Thittam Thunai: ${currentOut.trim()}`);
        currentIn = '';
        currentOut = '';
        this.liveInterimText = '';
        this.voiceState = VoiceState.LISTENING;
        this.render();
      },
      onError: (msg) => {
        this.voiceErrorNotice = msg;
        this.isLiveTalkActive = false;
        this.voiceState = VoiceState.READY;
        this.render();
      },
      onClosed: () => {
        this.isLiveTalkActive = false;
        this.voiceState = VoiceState.READY;
        this.render();
      },
    });
  }

  private async toggleBookmark(scheme: Scheme): Promise<void> {
    const isSaved = this.savedSchemeIds.has(scheme.id);
    if (isSaved) {
      this.savedSchemeIds.delete(scheme.id);
    } else {
      this.savedSchemeIds.add(scheme.id);
    }
    try {
      localStorage.setItem('tt_bookmarks', JSON.stringify(Array.from(this.savedSchemeIds)));
    } catch {
      // Ignore
    }
    this.render();

    if (this.currentUser) {
      try {
        if (isSaved) {
          await removeSchemeBookmark(this.currentUser.uid, scheme.id);
        } else {
          await saveSchemeBookmark(this.currentUser.uid, scheme.id, scheme.category);
        }
      } catch (err) {
        console.warn('Firestore bookmark sync error:', err);
      }
    }
  }

  private async handleWebSearch(messageId: string, query: string): Promise<void> {
    const msg = this.messages.find((m) => m.id === messageId);
    if (!msg || this.webSearchPendingIds.has(messageId)) return;
    this.webSearchPendingIds.add(messageId);
    this.render();

    try {
      const result = await searchWebUnverified(query, this.language);
      msg.webSearchResult = result;
    } catch (err) {
      msg.webSearchResult = {
        text: err instanceof Error ? err.message : 'Unable to search the web right now.',
        sources: [],
      };
    } finally {
      this.webSearchPendingIds.delete(messageId);
      this.render();
    }
  }

  private scrollToLatestMessage(): void {
    requestAnimationFrame(() => {
      const container = document.getElementById('chat-thread');
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    });
  }

  private renderSchemeCard(scheme: Scheme): string {
    const strings = getUIStrings(this.language);
    const localized = schemeStore.getTranslation(scheme.id, this.language);
    const summary = localized?.summary || scheme.summary;
    const benefit = localized?.benefit || scheme.benefit;
    const eligible = localized?.eligible || scheme.eligible;
    const howToApply = localized?.how_to_apply || scheme.how_to_apply;
    const docs = localized?.documents?.length ? localized.documents : scheme.documents;
    const whereToGo = localized?.where_to_go || 'Nearest e-Sevai centre / relevant office';
    const note = localized?.note || scheme.note;
    const isExpanded = this.expandedSchemeIds.has(scheme.id);
    const isSaved = this.savedSchemeIds.has(scheme.id);
    const catColors = CATEGORY_COLOR_MAP[scheme.category] ?? CATEGORY_COLOR_MAP[SchemeCategory.CITIZEN_SERVICES];
    const waUrl = buildWhatsAppShareUrl(scheme, this.language, localized);
    const isPostOffice = scheme.category === SchemeCategory.POST_OFFICE_SAVINGS;
    const dir = SUPPORTED_LANGUAGES.find((l) => l.code === this.language)?.dir ?? 'ltr';

    return `
      <article dir="${dir}" class="rounded-2xl bg-white dark:bg-[#13221A] border border-[#14573A]/15 dark:border-emerald-200/15 shadow-sm p-5 transition-colors">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <span class="text-xs font-semibold px-2.5 py-1 rounded-md border ${catColors.bg} ${catColors.text} ${catColors.border}">
            ${escapeHtml(scheme.category)}
          </span>
          ${getStatusBadgeMarkup(scheme.status)}
        </div>

        <h3 class="text-xl font-bold text-[#11241A] dark:text-[#F4F8F5] leading-snug">
          ${escapeHtml(scheme.name)}
        </h3>
        ${
          scheme.aka
            ? `<p class="text-sm text-[#4B6356] dark:text-[#9BB5A6] mt-0.5">Also known as: ${escapeHtml(scheme.aka)}</p>`
            : ''
        }

        <p class="mt-2.5 text-[18px] text-[#22372C] dark:text-[#DCE8E1] leading-relaxed">
          ${escapeHtml(summary)}
        </p>

        <div class="mt-3.5 rounded-xl bg-[#FDF6E7] dark:bg-[#2A220F] border border-[#E8A317]/35 px-4 py-3">
          <div class="text-xs font-bold uppercase tracking-wide text-[#8A5A00] dark:text-[#F5C04C]">
            ${escapeHtml(strings.whatYouGet)}
          </div>
          <p class="mt-1 text-[18px] font-semibold text-[#1E2E24] dark:text-[#FFF8E6] leading-snug">
            ${escapeHtml(benefit)}
          </p>
        </div>

        ${
          isPostOffice
            ? `<p class="mt-2.5 text-sm text-[#1E3A6D] dark:text-indigo-200 bg-indigo-50/80 dark:bg-indigo-950/40 rounded-lg px-3 py-2 border border-indigo-200 dark:border-indigo-700/40">
                ${escapeHtml(strings.postOfficeDisclaimer)}
              </p>`
            : ''
        }

        <div class="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            data-action="listen-scheme"
            data-scheme-id="${escapeHtml(scheme.id)}"
            class="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#14573A] hover:bg-[#0F432C] text-white font-semibold text-base inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
            <span>${escapeHtml(strings.listen)}</span>
          </button>

          <a
            href="${escapeHtml(waUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            class="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#1E7A48] hover:bg-[#176139] text-white font-semibold text-base inline-flex items-center gap-2 transition-colors whitespace-nowrap no-underline"
          >
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2a10 10 0 0 0-8.57 15.16L2 22l4.98-1.43A10 10 0 1 0 12.04 2zm5.82 14.18c-.25.7-1.44 1.34-2 1.42-.52.08-1.18.11-1.91-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.38-5.15-4.58-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.05-2.52.27-.3.6-.37.8-.37h.58c.19 0 .44-.07.69.53.25.6.86 2.1.94 2.25.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.17-.32.39-.45.52-.15.15-.3.31-.13.61.18.3.78 1.29 1.67 2.09 1.15 1.02 2.12 1.34 2.42 1.49.3.15.48.13.66-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.58.35.07.12.07.72-.18 1.42z"/></svg>
            <span>${escapeHtml(strings.shareWhatsApp)}</span>
          </a>

          ${
            scheme.link
              ? `<a
                  href="${escapeHtml(scheme.link)}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#14573A]/30 dark:border-emerald-300/30 text-[#14573A] dark:text-emerald-200 hover:bg-[#14573A]/8 font-semibold text-base inline-flex items-center gap-2 transition-colors whitespace-nowrap no-underline"
                >
                  <span>${escapeHtml(strings.officialSite)}</span>
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                </a>`
              : ''
          }

          ${
            scheme.phone
              ? `<a
                  href="tel:${escapeHtml(scheme.phone.replace(/\s+/g, ''))}"
                  class="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#14573A]/30 dark:border-emerald-300/30 text-[#14573A] dark:text-emerald-200 hover:bg-[#14573A]/8 font-semibold text-base inline-flex items-center gap-2 transition-colors whitespace-nowrap no-underline"
                >
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                  <span>${escapeHtml(strings.callHelpline)} ${escapeHtml(scheme.phone)}</span>
                </a>`
              : ''
          }

          <button
            type="button"
            data-action="toggle-bookmark"
            data-scheme-id="${escapeHtml(scheme.id)}"
            class="min-h-[48px] px-3.5 py-2.5 rounded-xl border border-[#14573A]/25 dark:border-emerald-300/25 ${
              isSaved
                ? 'bg-[#E8A317]/20 text-[#7A5000] dark:text-amber-300 border-[#E8A317]'
                : 'text-[#2C4739] dark:text-[#C5D8CD]'
            } font-semibold text-base inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
            <span>${escapeHtml(isSaved ? strings.savedBookmark : strings.saveBookmark)}</span>
          </button>

          <button
            type="button"
            data-action="toggle-details"
            data-scheme-id="${escapeHtml(scheme.id)}"
            aria-expanded="${isExpanded}"
            class="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#EDF3EE] dark:bg-[#1D3227] hover:bg-[#DFECE2] dark:hover:bg-[#254032] text-[#14573A] dark:text-emerald-200 font-semibold text-base inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ml-auto"
          >
            <span>${escapeHtml(isExpanded ? strings.hideDetails : strings.fullDetails)}</span>
            <svg class="w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
        </div>

        ${
          isExpanded
            ? `<div class="mt-4 pt-4 border-t border-[#14573A]/15 dark:border-emerald-200/15 space-y-3 text-[17px] text-[#23382C] dark:text-[#D9E6DF]">
                <div>
                  <div class="text-sm font-bold text-[#14573A] dark:text-emerald-300">${escapeHtml(strings.whoMayQualify)}</div>
                  <p class="mt-0.5">${escapeHtml(eligible)}</p>
                </div>
                <div>
                  <div class="text-sm font-bold text-[#14573A] dark:text-emerald-300">${escapeHtml(strings.howToApply)}</div>
                  <p class="mt-0.5">${escapeHtml(howToApply)}</p>
                </div>
                ${
                  docs.length > 0
                    ? `<div>
                        <div class="text-sm font-bold text-[#14573A] dark:text-emerald-300">${escapeHtml(strings.documentsToCarry)}</div>
                        <ul class="mt-1 list-disc list-inside space-y-0.5">
                          ${docs.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}
                        </ul>
                      </div>`
                    : ''
                }
                <div>
                  <div class="text-sm font-bold text-[#14573A] dark:text-emerald-300">${escapeHtml(strings.whereToGo)}</div>
                  <p class="mt-0.5">${escapeHtml(whereToGo)}</p>
                </div>
                ${
                  note
                    ? `<div class="rounded-lg bg-[#F4F7F4] dark:bg-[#0D1A13] p-3 text-base">
                        <span class="font-bold">${escapeHtml(strings.importantNote)}: </span>${escapeHtml(note)}
                      </div>`
                    : ''
                }
              </div>`
            : ''
        }
      </article>
    `;
  }

  private renderChatBubble(msg: ChatMessage): string {
    const strings = getUIStrings(this.language);
    const dir = SUPPORTED_LANGUAGES.find((l) => l.code === msg.language)?.dir ?? 'ltr';

    if (msg.role === 'user') {
      return `
        <div class="flex justify-end">
          <div dir="${dir}" class="max-w-[88%] rounded-2xl rounded-br-sm bg-[#14573A] text-white px-4 py-3 text-[18px] leading-relaxed shadow-sm">
            ${escapeHtml(msg.text)}
          </div>
        </div>
      `;
    }

    const isPendingSearch = this.webSearchPendingIds.has(msg.id);
    const isCopied = this.copiedMessageId === msg.id;

    return `
      <div class="flex justify-start">
        <div dir="${dir}" class="max-w-[94%] rounded-2xl rounded-bl-sm bg-white dark:bg-[#13221A] border border-[#14573A]/15 dark:border-emerald-200/15 px-4 py-3.5 text-[18px] leading-relaxed shadow-sm space-y-3">
          <div class="whitespace-pre-line text-[#17261E] dark:text-[#ECF3EE]">${escapeHtml(msg.text)}</div>

          <div class="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              data-action="speak-message"
              data-msg-id="${escapeHtml(msg.id)}"
              class="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-[#EDF3EE] dark:bg-[#1D3227] hover:bg-[#DFECE2] text-[#14573A] dark:text-emerald-200 text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
              <span>${escapeHtml(strings.listen)}</span>
            </button>

            <button
              type="button"
              data-action="copy-message"
              data-msg-id="${escapeHtml(msg.id)}"
              class="min-h-[44px] px-3.5 py-1.5 rounded-lg border border-[#14573A]/20 dark:border-emerald-200/20 text-[#2B4637] dark:text-[#C5D8CD] text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <span>${escapeHtml(isCopied ? strings.copied : strings.copy)}</span>
            </button>

            ${
              msg.offerWebSearch && !msg.webSearchResult
                ? `<button
                    type="button"
                    data-action="web-search"
                    data-msg-id="${escapeHtml(msg.id)}"
                    ${isPendingSearch ? 'disabled' : ''}
                    class="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-[#FDF6E7] dark:bg-[#2A220F] border border-[#E8A317]/40 text-[#8A5A00] dark:text-amber-300 text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>${escapeHtml(isPendingSearch ? 'Searching...' : strings.searchWebBtn)}</span>
                  </button>`
                : ''
            }
          </div>

          ${
            msg.quickChips && msg.quickChips.length > 0
              ? `<div class="flex flex-wrap gap-2 pt-1">
                  ${msg.quickChips
                    .map(
                      (chip) => `
                        <button
                          type="button"
                          data-action="quick-chip"
                          data-chip="${escapeHtml(chip)}"
                          class="min-h-[48px] px-4 py-2 rounded-xl bg-[#FDF6E7] dark:bg-[#262011] border border-[#E8A317] text-[#6B4400] dark:text-amber-200 font-semibold text-base hover:bg-[#F9EAC4] dark:hover:bg-[#352C16] transition-colors"
                        >
                          ${escapeHtml(chip)}
                        </button>
                      `
                    )
                    .join('')}
                </div>`
              : ''
          }

          ${
            msg.webSearchResult
              ? `<div class="mt-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-400/50 p-3.5 space-y-2">
                  <div class="text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-300">
                    ${escapeHtml(strings.webWarningBanner)}
                  </div>
                  <p class="text-base text-[#1E2A23] dark:text-amber-100 whitespace-pre-line">${escapeHtml(msg.webSearchResult.text)}</p>
                  ${
                    msg.webSearchResult.sources.length > 0
                      ? `<div class="flex flex-wrap gap-2 pt-1">
                          ${msg.webSearchResult.sources
                            .slice(0, 3)
                            .map(
                              (src) => `
                                <a href="${escapeHtml(src.uri)}" target="_blank" rel="noopener noreferrer" class="text-xs underline text-[#14573A] dark:text-emerald-300">
                                  ${escapeHtml(src.title)}
                                </a>
                              `
                            )
                            .join('')}
                        </div>`
                      : ''
                  }
                </div>`
              : ''
          }
        </div>
      </div>
    `;
  }

  private renderHelperView(): string {
    const strings = getUIStrings(this.language);
    const dir = SUPPORTED_LANGUAGES.find((l) => l.code === this.language)?.dir ?? 'ltr';
    const isListening = this.voiceState === VoiceState.LISTENING;
    const isThinking = this.voiceState === VoiceState.THINKING;
    const isSpeaking = this.voiceState === VoiceState.SPEAKING;

    const stateLabel =
      this.voiceState === VoiceState.LISTENING
        ? strings.stateListening
        : this.voiceState === VoiceState.THINKING
          ? strings.stateThinking
          : this.voiceState === VoiceState.SPEAKING
            ? strings.stateSpeaking
            : strings.stateReady;

    const matchedSchemes = this.matchedSchemeIds
      .map((id) => schemeStore.getSchemeById(id))
      .filter((s): s is Scheme => Boolean(s));

    const visibleMatched = this.showAllMatched ? matchedSchemes : matchedSchemes.slice(0, 5);
    const hasMoreMatched = matchedSchemes.length > 5 && !this.showAllMatched;

    return `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Left / Primary Voice & Conversation Column -->
        <section class="lg:col-span-6 space-y-5" dir="${dir}">
          <div class="rounded-2xl bg-white dark:bg-[#13221A] border border-[#14573A]/15 dark:border-emerald-200/15 shadow-sm p-5 sm:p-6">
            <h2 class="text-2xl font-bold text-[#14573A] dark:text-emerald-200 leading-snug">
              ${escapeHtml(strings.greeting)}
            </h2>
            <p class="mt-1.5 text-[18px] text-[#354E40] dark:text-[#C5D8CD]">
              ${escapeHtml(strings.subtitle)}
            </p>

            <!-- Big Marigold Microphone Centerpiece -->
            <div class="mt-6 flex flex-col items-center text-center">
              <div class="relative inline-flex items-center justify-center">
                ${
                  isListening
                    ? `<span class="mic-listening-ring absolute inset-0 rounded-full bg-[#E8A317]" aria-hidden="true"></span>`
                    : ''
                }
                <button
                  type="button"
                  id="main-mic-btn"
                  aria-label="${escapeHtml(isListening ? strings.micTapToStop : strings.micTapToSpeak)}"
                  class="relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-full ${
                    isListening
                      ? 'bg-[#C94A29] text-white'
                      : isSpeaking
                        ? 'bg-[#14573A] text-white'
                        : 'bg-[#E8A317] hover:bg-[#D49210] text-[#17261E]'
                  } shadow-lg flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-4 focus-visible:outline-[#14573A]"
                >
                  ${
                    isListening
                      ? `<svg class="w-11 h-11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`
                      : isSpeaking
                        ? `<svg class="w-11 h-11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`
                        : `<svg class="w-11 h-11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="8" y1="22" x2="16" y2="22"/></svg>`
                  }
                </button>
              </div>

              <div class="mt-3 text-base font-bold text-[#14573A] dark:text-amber-300">
                ${escapeHtml(stateLabel)}
                <span class="font-normal text-[#4B6356] dark:text-[#9BB5A6]">· ${escapeHtml(isListening ? strings.micTapToStop : strings.micTapToSpeak)}</span>
              </div>

              <p id="live-you-said" class="mt-2 min-h-[28px] text-base font-medium text-[#1F3A2B] dark:text-emerald-100">
                ${
                  this.liveInterimText
                    ? `${escapeHtml(strings.youSaidPrefix)} ${escapeHtml(this.liveInterimText)}`
                    : ''
                }
              </p>

              <!-- Speech controls row -->
              <div class="mt-3 flex flex-wrap items-center justify-center gap-3">
                <label class="min-h-[48px] px-3.5 py-2 rounded-xl border border-[#14573A]/20 dark:border-emerald-200/20 inline-flex items-center gap-2 cursor-pointer text-base font-medium">
                  <input id="slow-toggle" type="checkbox" ${this.speakSlowly ? 'checked' : ''} class="w-5 h-5 accent-[#14573A]" />
                  <span>${escapeHtml(strings.speakSlowly)}</span>
                </label>

                <button
                  type="button"
                  id="live-talk-btn"
                  class="min-h-[48px] px-4 py-2 rounded-xl border font-semibold text-base inline-flex items-center gap-2 transition-colors ${
                    this.isLiveTalkActive
                      ? 'bg-[#C94A29] text-white border-[#C94A29]'
                      : 'border-[#14573A]/30 dark:border-emerald-300/30 text-[#14573A] dark:text-emerald-200 hover:bg-[#14573A]/8'
                  }"
                >
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/></svg>
                  <span>${escapeHtml(this.isLiveTalkActive ? 'End live talk' : strings.liveVoiceMode)}</span>
                </button>
              </div>
            </div>

            ${
              this.isLiveTalkActive
                ? `<div id="live-talk-box" class="mt-4 rounded-xl bg-[#EDF3EE] dark:bg-[#0D1A13] p-3.5 text-base space-y-1">
                    ${this.liveTranscriptLines.slice(-4).map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
                  </div>`
                : ''
            }

            ${
              this.voiceErrorNotice
                ? `<div class="mt-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-500/40 p-3.5 text-base text-amber-950 dark:text-amber-100">
                    ${escapeHtml(this.voiceErrorNotice)}
                  </div>`
                : ''
            }

            ${
              this.voiceUnavailableNotice
                ? `<div class="mt-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-300 dark:border-slate-700 p-3 text-base text-slate-800 dark:text-slate-100">
                    ${escapeHtml(this.voiceUnavailableNotice)}
                  </div>`
                : ''
            }

            ${
              this.failedVoiceAttempts >= 2
                ? `<div class="mt-4 pt-3 border-t border-[#14573A]/15 dark:border-emerald-200/15">
                    <div class="text-sm font-bold text-[#14573A] dark:text-emerald-300 mb-2">Tap a topic instead:</div>
                    <div class="flex flex-wrap gap-2">
                      ${strings.quickTopicChips
                        .map(
                          (chip) => `
                            <button type="button" data-action="quick-chip" data-chip="${escapeHtml(chip)}" class="min-h-[48px] px-3.5 py-2 rounded-xl bg-[#FDF6E7] dark:bg-[#262011] border border-[#E8A317] text-[#6B4400] dark:text-amber-200 text-base font-semibold">
                              ${escapeHtml(chip)}
                            </button>
                          `
                        )
                        .join('')}
                    </div>
                  </div>`
                : ''
            }

            <!-- Text input ("or type here") -->
            <form id="helper-text-form" class="mt-5 flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                id="helper-text-input"
                placeholder="${escapeHtml(strings.typePlaceholder)}"
                autocomplete="off"
                class="flex-1 min-h-[52px] px-4 py-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1A13] border border-[#14573A]/25 dark:border-emerald-200/25 text-[18px] text-[#17261E] dark:text-[#ECF3EE] placeholder:text-[#5B7265] dark:placeholder:text-[#86A191]"
              />
              <button
                type="submit"
                ${isThinking ? 'disabled' : ''}
                class="min-h-[52px] px-6 py-3 rounded-xl bg-[#14573A] hover:bg-[#0E402A] disabled:opacity-60 text-white font-bold text-[18px] whitespace-nowrap"
              >
                ${escapeHtml(isThinking ? strings.stateThinking : strings.send)}
              </button>
            </form>

            ${
              this.messages.length === 0
                ? `<div class="mt-4">
                    <div class="flex flex-wrap gap-2">
                      ${strings.examplePrompts
                        .map(
                          (prompt) => `
                            <button
                              type="button"
                              data-action="quick-chip"
                              data-chip="${escapeHtml(prompt)}"
                              class="min-h-[48px] text-left px-3.5 py-2 rounded-xl bg-[#F4F7F4] dark:bg-[#192D22] hover:bg-[#E6EFE8] dark:hover:bg-[#213B2D] border border-[#14573A]/15 text-base text-[#1C3829] dark:text-emerald-100 transition-colors"
                            >
                              “${escapeHtml(prompt)}”
                            </button>
                          `
                        )
                        .join('')}
                    </div>
                  </div>`
                : ''
            }

            <!-- Collapsible "Voice not working?" 3-step panel -->
            <div class="mt-4 pt-3 border-t border-[#14573A]/10 dark:border-emerald-200/10">
              <button
                type="button"
                id="voice-help-toggle"
                aria-expanded="${this.voiceHelpOpen}"
                class="min-h-[44px] text-base font-semibold text-[#14573A] dark:text-emerald-300 inline-flex items-center gap-1.5"
              >
                <span>${escapeHtml(strings.voiceNotWorkingTitle)}</span>
                <svg class="w-4 h-4 transition-transform ${this.voiceHelpOpen ? 'rotate-180' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
              </button>
              ${
                this.voiceHelpOpen
                  ? `<ol class="mt-2 space-y-1.5 text-base text-[#2E4639] dark:text-[#C5D8CD] bg-[#F4F7F4] dark:bg-[#0D1A13] rounded-xl p-3.5">
                      <li>${escapeHtml(strings.voiceStep1)}</li>
                      <li>${escapeHtml(strings.voiceStep2)}</li>
                      <li>${escapeHtml(strings.voiceStep3)}</li>
                    </ol>`
                  : ''
              }
            </div>
          </div>

          <!-- Conversation History -->
          ${
            this.messages.length > 0
              ? `<div id="chat-thread" class="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                  ${this.messages.map((m) => this.renderChatBubble(m)).join('')}
                </div>`
              : ''
          }
        </section>

        <!-- Right / Matched Schemes Column -->
        <section class="lg:col-span-6 space-y-4">
          ${
            !this.isOnline
              ? `<div class="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-500/40 p-4 text-base text-amber-950 dark:text-amber-100">
                  ${escapeHtml(strings.offlineNotice)}
                </div>`
              : ''
          }

          <div id="translating-status" class="${this.translatingCards ? '' : 'hidden'} text-base font-medium text-[#14573A] dark:text-emerald-300">Translating cards...</div>

          ${
            visibleMatched.length > 0
              ? `<div class="flex items-center justify-between gap-3">
                  <h2 class="text-xl font-bold text-[#14573A] dark:text-emerald-200">
                    Schemes that may fit (${matchedSchemes.length})
                  </h2>
                  <button
                    type="button"
                    data-action="open-all-schemes"
                    class="min-h-[44px] text-base font-semibold text-[#14573A] dark:text-emerald-300 underline"
                  >
                    ${escapeHtml(strings.allSchemes)}
                  </button>
                </div>
                <div class="space-y-4">
                  ${visibleMatched.map((s) => this.renderSchemeCard(s)).join('')}
                </div>
                ${
                  hasMoreMatched
                    ? `<button
                        type="button"
                        id="show-more-btn"
                        class="w-full min-h-[52px] rounded-xl bg-white dark:bg-[#13221A] border-2 border-[#14573A] dark:border-emerald-400 text-[#14573A] dark:text-emerald-200 font-bold text-lg hover:bg-[#EDF3EE] dark:hover:bg-[#1A3125] transition-colors"
                      >
                        ${escapeHtml(strings.showMore)} (${matchedSchemes.length - 5})
                      </button>`
                    : ''
                }`
              : `<div class="rounded-2xl bg-white dark:bg-[#13221A] border border-[#14573A]/15 dark:border-emerald-200/15 p-6 space-y-3">
                  <h2 class="text-xl font-bold text-[#14573A] dark:text-emerald-200">
                    ${escapeHtml(strings.allSchemes)} (${schemeStore.getAllSchemes().length})
                  </h2>
                  <p class="text-[18px] text-[#354E40] dark:text-[#C5D8CD]">
                    Speak or type your situation on the left, or browse all Tamil Nadu and India Post schemes directly.
                  </p>
                  <button
                    type="button"
                    data-action="open-all-schemes"
                    class="min-h-[52px] px-5 py-3 rounded-xl bg-[#14573A] hover:bg-[#0F432C] text-white font-bold text-base inline-flex items-center gap-2"
                  >
                    <span>${escapeHtml(strings.allSchemes)}</span>
                  </button>
                </div>`
          }
        </section>
      </div>
    `;
  }

  private renderAllSchemesView(): string {
    const strings = getUIStrings(this.language);
    const filtered = schemeStore.searchAndFilter({
      query: this.allSchemesQuery,
      category: this.allSchemesCategory,
      forMeOnly: this.forMeOnly,
      profile: this.profile,
      lang: this.language,
    });

    const hasProfileInfo =
      this.profile.age !== undefined ||
      Boolean(this.profile.gender) ||
      this.profile.occupations.length > 0 ||
      Boolean(this.profile.hasGirlChildUnder10);

    return `
      <section class="space-y-5">
        <div class="rounded-2xl bg-[#FDF6E7] dark:bg-[#262011] border border-[#E8A317]/40 p-4 text-base text-[#5C3B00] dark:text-amber-100">
          ${escapeHtml(strings.allSchemesDisclaimer)}
        </div>

        <div class="rounded-2xl bg-white dark:bg-[#13221A] border border-[#14573A]/15 dark:border-emerald-200/15 p-4 sm:p-5 space-y-4">
          <div class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              type="search"
              id="all-schemes-search"
              value="${escapeHtml(this.allSchemesQuery)}"
              placeholder="${escapeHtml(strings.searchSchemesPlaceholder)}"
              class="flex-1 min-h-[52px] px-4 py-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1A13] border border-[#14573A]/25 dark:border-emerald-200/25 text-[18px] text-[#17261E] dark:text-[#ECF3EE]"
            />

            <label class="min-h-[52px] px-4 py-2.5 rounded-xl border border-[#14573A]/30 dark:border-emerald-300/30 inline-flex items-center gap-2.5 cursor-pointer font-semibold text-base whitespace-nowrap ${
              this.forMeOnly
                ? 'bg-[#14573A] text-white'
                : 'bg-[#F4F7F4] dark:bg-[#0D1A13] text-[#14573A] dark:text-emerald-200'
            }">
              <input id="for-me-toggle" type="checkbox" ${this.forMeOnly ? 'checked' : ''} class="w-5 h-5 accent-[#E8A317]" />
              <span>${escapeHtml(strings.forMeToggle)}</span>
            </label>
          </div>

          ${
            this.forMeOnly && !hasProfileInfo
              ? `<p class="text-sm text-[#4B6356] dark:text-[#9BB5A6]">
                  Tell the helper about yourself first (on the Ask helper tab) so "For me" can narrow down matching schemes.
                </p>`
              : ''
          }

          <!-- Category Filter Buttons -->
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              data-action="filter-category"
              data-category="All"
              class="min-h-[48px] px-4 py-2 rounded-xl font-semibold text-base transition-colors whitespace-nowrap ${
                this.allSchemesCategory === 'All'
                  ? 'bg-[#14573A] text-white'
                  : 'bg-[#EDF3EE] dark:bg-[#1B3025] text-[#1C3829] dark:text-emerald-100'
              }"
            >
              ${escapeHtml(strings.allCategories)} (${schemeStore.getAllSchemes().length})
            </button>
            ${ALL_CATEGORIES.map((cat) => {
              const active = this.allSchemesCategory === cat;
              return `
                <button
                  type="button"
                  data-action="filter-category"
                  data-category="${escapeHtml(cat)}"
                  class="min-h-[48px] px-4 py-2 rounded-xl font-semibold text-base transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#14573A] text-white'
                      : 'bg-[#EDF3EE] dark:bg-[#1B3025] text-[#1C3829] dark:text-emerald-100'
                  }"
                >
                  ${escapeHtml(cat)}
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div id="all-schemes-grid" class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          ${this.renderAllSchemesCardsMarkup(filtered)}
        </div>
      </section>
    `;
  }

  private renderAllSchemesCardsMarkup(filtered: Scheme[]): string {
    return filtered.length > 0
      ? filtered.map((s) => this.renderSchemeCard(s)).join('')
      : `<div class="col-span-full rounded-2xl bg-white dark:bg-[#13221A] p-6 text-center text-lg">
          No matching schemes found for this filter. Try clearing the search or choosing "All".
        </div>`;
  }

  private updateAllSchemesGridOnly(): void {
    const grid = document.getElementById('all-schemes-grid');
    if (!grid) {
      this.render();
      return;
    }
    const filtered = schemeStore.searchAndFilter({
      query: this.allSchemesQuery,
      category: this.allSchemesCategory,
      forMeOnly: this.forMeOnly,
      profile: this.profile,
      lang: this.language,
    });
    grid.innerHTML = this.renderAllSchemesCardsMarkup(filtered);
    this.bindDelegatedActions(grid);
  }

  public render(): void {
    const strings = getUIStrings(this.language);

    this.rootEl.innerHTML = `
      <div class="min-h-screen kolam-bg flex flex-col">
        <!-- Warm Tamil Nadu Header Banner -->
        <header class="bg-[#14573A] text-white shadow-sm">
          <div class="w-full overflow-hidden">
            ${renderTempleSunsetBannerSVG()}
          </div>
          <div class="kolam-border-strip"></div>

          <div class="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <div>
                <h1 class="text-2xl font-bold tracking-tight text-white whitespace-nowrap">
                  ${escapeHtml(strings.appTitle)}
                </h1>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <label class="sr-only" for="lang-selector">Language</label>
              <select
                id="lang-selector"
                class="min-h-[48px] px-3 py-2 rounded-xl bg-[#0D3D28] text-white border border-white/25 font-semibold text-base"
              >
                ${SUPPORTED_LANGUAGES.map(
                  (l) => `
                    <option value="${l.code}" ${l.code === this.language ? 'selected' : ''}>
                      ${escapeHtml(l.nativeName)} (${escapeHtml(l.englishName)})
                    </option>
                  `
                ).join('')}
              </select>

              <button
                type="button"
                id="nav-toggle-btn"
                class="min-h-[48px] px-4 py-2 rounded-xl bg-[#E8A317] hover:bg-[#D49210] text-[#17261E] font-bold text-base whitespace-nowrap"
              >
                ${escapeHtml(this.activeView === 'helper' ? strings.allSchemes : strings.backToHelper)}
              </button>

              <button
                type="button"
                id="start-over-btn"
                class="min-h-[48px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-base whitespace-nowrap"
              >
                ${escapeHtml(strings.startOver)}
              </button>

              <button
                type="button"
                id="theme-toggle-btn"
                aria-label="Toggle light or dark mode"
                class="min-h-[48px] min-w-[48px] px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center"
              >
                ${
                  this.theme === 'dark'
                    ? `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`
                    : `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
                }
              </button>

              <button
                type="button"
                id="auth-btn"
                ${this.authBusy ? 'disabled' : ''}
                class="min-h-[48px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-base whitespace-nowrap"
              >
                ${escapeHtml(this.currentUser ? strings.signOut : strings.signInGoogle)}
              </button>
            </div>
          </div>
        </header>

        <!-- Main Content -->
        <main class="flex-1 w-full max-w-6xl mx-auto px-4 py-6">
          ${this.activeView === 'helper' ? this.renderHelperView() : this.renderAllSchemesView()}
        </main>

        <!-- Quiet Footer -->
        <footer class="max-w-6xl w-full mx-auto px-4 py-6 text-sm text-[#4B6356] dark:text-[#9BB5A6] border-t border-[#14573A]/10 dark:border-emerald-200/10">
          ${escapeHtml(strings.allSchemesDisclaimer)}
        </footer>
      </div>
    `;

    this.attachEventListeners();
  }

  private attachEventListeners(): void {
    const langSelect = document.getElementById('lang-selector') as HTMLSelectElement | null;
    langSelect?.addEventListener('change', () => {
      void this.handleLanguageChange(langSelect.value as LanguageCode);
    });

    document.getElementById('nav-toggle-btn')?.addEventListener('click', () => {
      this.activeView = this.activeView === 'helper' ? 'all' : 'helper';
      this.render();
    });

    document.getElementById('start-over-btn')?.addEventListener('click', () => {
      this.handleStartOver();
    });

    document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
      this.applyThemeClass();
      void this.persistPreferences();
      this.render();
    });

    document.getElementById('auth-btn')?.addEventListener('click', async () => {
      this.authBusy = true;
      this.render();
      try {
        if (this.currentUser) {
          await signOutUser();
        } else {
          await signInWithGoogle();
        }
      } catch (err) {
        console.warn('Auth action note:', err);
      } finally {
        this.authBusy = false;
        this.render();
      }
    });

    document.getElementById('main-mic-btn')?.addEventListener('click', () => {
      void this.handleMicClick();
    });

    document.getElementById('live-talk-btn')?.addEventListener('click', () => {
      void this.toggleLiveTalk();
    });

    const slowToggle = document.getElementById('slow-toggle') as HTMLInputElement | null;
    slowToggle?.addEventListener('change', () => {
      this.speakSlowly = Boolean(slowToggle.checked);
      void this.persistPreferences();
    });

    document.getElementById('voice-help-toggle')?.addEventListener('click', () => {
      this.voiceHelpOpen = !this.voiceHelpOpen;
      this.render();
    });

    document.getElementById('helper-text-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('helper-text-input') as HTMLInputElement | null;
      const val = input?.value ?? '';
      if (val.trim()) {
        if (input) input.value = '';
        void this.handleUserSubmission(val);
      }
    });

    document.getElementById('show-more-btn')?.addEventListener('click', () => {
      this.showAllMatched = true;
      this.render();
    });

    const allSearch = document.getElementById('all-schemes-search') as HTMLInputElement | null;
    allSearch?.addEventListener('input', () => {
      this.allSchemesQuery = allSearch.value;
      this.updateAllSchemesGridOnly();
    });

    const forMeToggle = document.getElementById('for-me-toggle') as HTMLInputElement | null;
    forMeToggle?.addEventListener('change', () => {
      this.forMeOnly = Boolean(forMeToggle.checked);
      this.render();
    });

    this.bindDelegatedActions(this.rootEl);
  }

  private bindDelegatedActions(container: HTMLElement): void {
    container.querySelectorAll<HTMLElement>('[data-action]').forEach((el) => {
      el.addEventListener('click', () => {
        const action = el.dataset.action;
        const schemeId = el.dataset.schemeId;
        const msgId = el.dataset.msgId;
        const chip = el.dataset.chip;
        const category = el.dataset.category;

        if (action === 'open-all-schemes') {
          this.activeView = 'all';
          this.render();
        } else if (action === 'filter-category' && category) {
          this.allSchemesCategory = category;
          this.render();
        } else if (action === 'quick-chip' && chip) {
          void this.handleUserSubmission(chip);
        } else if (action === 'toggle-details' && schemeId) {
          if (this.expandedSchemeIds.has(schemeId)) {
            this.expandedSchemeIds.delete(schemeId);
          } else {
            this.expandedSchemeIds.add(schemeId);
          }
          this.render();
        } else if (action === 'toggle-bookmark' && schemeId) {
          const scheme = schemeStore.getSchemeById(schemeId);
          if (scheme) void this.toggleBookmark(scheme);
        } else if (action === 'listen-scheme' && schemeId) {
          const scheme = schemeStore.getSchemeById(schemeId);
          if (scheme) {
            const tr = schemeStore.getTranslation(scheme.id, this.language);
            const speech = `${scheme.name}. ${tr?.summary || scheme.summary} ${tr?.benefit || scheme.benefit} ${tr?.how_to_apply || scheme.how_to_apply}`;
            void this.speakMessage(speech, this.language);
          }
        } else if (action === 'speak-message' && msgId) {
          const msg = this.messages.find((m) => m.id === msgId);
          if (msg) void this.speakMessage(msg.text, this.language);
        } else if (action === 'copy-message' && msgId) {
          const msg = this.messages.find((m) => m.id === msgId);
          if (msg && navigator.clipboard) {
            void navigator.clipboard.writeText(msg.text).then(() => {
              this.copiedMessageId = msgId;
              this.render();
              setTimeout(() => {
                if (this.copiedMessageId === msgId) {
                  this.copiedMessageId = null;
                  this.render();
                }
              }, 1600);
            });
          }
        } else if (action === 'web-search' && msgId) {
          const msg = this.messages.find((m) => m.id === msgId);
          if (msg?.webSearchQuery) {
            void this.handleWebSearch(msgId, msg.webSearchQuery);
          }
        }
      });
    });
  }
}
