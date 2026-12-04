import bundledSchemes from '../data/schemes.json';
import {
  LanguageCode,
  LocalizedSchemeContent,
  Scheme,
  SchemeCategory,
  SchemeStatus,
  UserProfile,
} from '../types.ts';

const SCHEMES_CACHE_KEY = 'thittam_thunai_schemes_v1';
const TRANSLATIONS_CACHE_KEY = 'thittam_thunai_translations_v1';

export class SchemeStore {
  private schemes: Scheme[] = [];
  private translations: Map<string, LocalizedSchemeContent> = new Map();

  constructor() {
    this.initCache();
  }

  private initCache(): void {
    const fresh = bundledSchemes as Scheme[];
    this.schemes = fresh;
    try {
      localStorage.setItem(
        SCHEMES_CACHE_KEY,
        JSON.stringify({
          checkedUpTo: '2026-11',
          cachedAt: Date.now(),
          schemes: fresh,
        })
      );
    } catch {
      // Ignore storage quota errors in private browsing
    }

    try {
      const saved = localStorage.getItem(TRANSLATIONS_CACHE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, LocalizedSchemeContent>;
        for (const [key, value] of Object.entries(parsed)) {
          this.translations.set(key, value);
        }
      }
    } catch {
      // Ignore malformed cache
    }
  }

  public getAllSchemes(): Scheme[] {
    if (this.schemes.length > 0) return this.schemes;
    try {
      const raw = localStorage.getItem(SCHEMES_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { schemes?: Scheme[] };
        if (Array.isArray(parsed.schemes)) {
          this.schemes = parsed.schemes;
          return this.schemes;
        }
      }
    } catch {
      // Ignore
    }
    return bundledSchemes as Scheme[];
  }

  public getSchemeById(id: string): Scheme | undefined {
    return this.getAllSchemes().find((s) => s.id === id);
  }

  public getTranslation(schemeId: string, lang: LanguageCode): LocalizedSchemeContent | undefined {
    return this.translations.get(`${schemeId}::${lang}`);
  }

  public saveTranslations(lang: LanguageCode, items: Record<string, LocalizedSchemeContent>): void {
    for (const [schemeId, content] of Object.entries(items)) {
      this.translations.set(`${schemeId}::${lang}`, content);
    }
    try {
      const serialized: Record<string, LocalizedSchemeContent> = {};
      for (const [k, v] of this.translations.entries()) {
        serialized[k] = v;
      }
      localStorage.setItem(TRANSLATIONS_CACHE_KEY, JSON.stringify(serialized));
    } catch {
      // Ignore quota limits
    }
  }

  public searchAndFilter(options: {
    query?: string;
    category?: string;
    forMeOnly?: boolean;
    profile?: UserProfile;
    lang?: LanguageCode;
  }): Scheme[] {
    const { query = '', category = 'All', forMeOnly = false, profile, lang } = options;
    const q = query.trim().toLowerCase();

    let list = this.getAllSchemes();
    if (category && category !== 'All') {
      list = list.filter((s) => s.category === category);
    }

    if (forMeOnly && profile) {
      const matchedIds = new Set(this.matchSchemesDeterministic(profile).map((s) => s.id));
      list = list.filter((s) => matchedIds.has(s.id));
    }

    if (q) {
      list = list.filter((s) => {
        const tr = lang ? this.getTranslation(s.id, lang) : undefined;
        const haystack = [
          s.id,
          s.name,
          s.aka,
          s.category,
          s.summary,
          s.benefit,
          s.eligible,
          ...s.tags,
          tr?.summary ?? '',
          tr?.benefit ?? '',
          tr?.eligible ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
    }

    return list;
  }

  /**
   * Keyword + profile matcher used for local fallback when Gemini hits a demand spike or offline.
   * Understands English, Tamil, and common Tanglish/Hinglish terms. Never recommends P10.
   */
  public smartLocalMatch(queryText: string, profile?: UserProfile): Scheme[] {
    const q = queryText.toLowerCase();
    const inferredProfile: UserProfile = {
      ...profile,
      occupations: [...(profile?.occupations ?? [])],
    };

    if (/\b(farm|farmer|acre|land|crop|paddy|vivasay|nilam|kisan)\b|விவசாய|நிலம்|ஏக்கர்/.test(q)) {
      inferredProfile.occupations.push('farmer');
    }
    if (/\b(fish|fisher|boat|sea|meen)\b|மீனவ/.test(q)) {
      inferredProfile.occupations.push('fisher');
    }
    if (/\b(widow|vidhavai)\b|விதவை/.test(q)) {
      inferredProfile.occupations.push('widow');
    }
    if (/\b(disab|handicap|blind|maatru)\b|மாற்றுத்திறனாளி/.test(q)) {
      inferredProfile.occupations.push('disability');
    }
    if (/\b(student|college|school|study|scholarship|manav)\b|மாணவ|கல்லூரி/.test(q)) {
      inferredProfile.occupations.push('student');
      inferredProfile.isSchoolOrCollegeStudent = true;
    }
    if (/\b(pregnan|deliver|mother|baby|maternity)\b|கர்ப்பிணி|தாய்/.test(q)) {
      inferredProfile.occupations.push('pregnant');
    }
    if (/\b(senior|old|pension|mudiyavar|elder)\b|முதியோர்|ஓய்வூதியம்/.test(q)) {
      inferredProfile.age = inferredProfile.age ?? 65;
    }
    if (/\b(daughter|girl|sukanya|save|saving|post office|deposit|rd|fd|ppf)\b|மகள்|சேமிப்பு|அஞ்சலக/.test(q)) {
      inferredProfile.occupations.push('saver');
      if (/\b(daughter|girl|penn)\b|மகள்/.test(q)) {
        inferredProfile.hasGirlChildUnder10 = true;
      }
    }
    if (/\b(woman|women|lady|mother|wife|sister|mahalir|magalir|pengal)\b|பெண்|மகளிர்/.test(q)) {
      inferredProfile.gender = inferredProfile.gender ?? 'female';
    }
    const ageMatch = q.match(/\b(6[0-9]|7[0-9]|8[0-9]|9[0-9])\b/);
    if (ageMatch && inferredProfile.age === undefined) {
      inferredProfile.age = Number(ageMatch[1]);
    }

    const tokens = q
      .split(/[\s,.;!?]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3);

    const profileMatches = this.matchSchemesDeterministic(inferredProfile);
    const scoreMap = new Map<string, { scheme: Scheme; score: number }>();
    profileMatches.forEach((s, idx) => {
      scoreMap.set(s.id, { scheme: s, score: Math.max(10 - idx, 2) });
    });

    for (const s of this.getAllSchemes()) {
      if (s.status === SchemeStatus.CLOSED || s.id === 'P10') continue;
      const hay = `${s.name} ${s.aka} ${s.category} ${s.summary} ${s.benefit} ${s.eligible} ${s.tags.join(' ')}`.toLowerCase();
      let kwScore = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) kwScore += 2;
      }
      if (kwScore > 0) {
        const existing = scoreMap.get(s.id);
        scoreMap.set(s.id, { scheme: s, score: (existing?.score ?? 0) + kwScore });
      }
    }

    return Array.from(scoreMap.values())
      .sort((a, b) => b.score - a.score)
      .map((x) => x.scheme);
  }

  /**
   * Deterministic offline/local matcher used for "For me" toggle and offline fallback.
   * Never recommends P10 (closed after 31 March 2025).
   */
  public matchSchemesDeterministic(profile: UserProfile): Scheme[] {
    const scored: Array<{ scheme: Scheme; score: number }> = [];
    const occs = profile.occupations.map((o) => o.toLowerCase());

    for (const scheme of this.getAllSchemes()) {
      if (scheme.status === SchemeStatus.CLOSED || scheme.id === 'P10') continue;

      let score = 0;
      const tags = new Set(scheme.tags.map((t) => t.toLowerCase()));

      if (profile.age !== undefined) {
        if (profile.age >= 70 && (scheme.id === 'H3' || scheme.id === 'S1' || scheme.id === 'P5' || scheme.id === 'H1')) {
          score += 5;
        } else if (profile.age >= 60 && (tags.has('senior') || tags.has('60+'))) {
          score += 4;
        } else if (profile.age >= 45 && scheme.id === 'H1') {
          score += 2;
        }
        if (profile.age >= 18 && profile.age <= 35 && scheme.id === 'E3') {
          score += 2;
        }
      }

      if (profile.gender === 'female') {
        if (tags.has('women') || tags.has('girl')) score += 3;
      } else if (profile.gender === 'transgender') {
        if (tags.has('transgender')) score += 6;
      }

      for (const occ of occs) {
        if (occ.includes('farm') || (profile.hasLandAcres ?? 0) > 0) {
          if (scheme.category === SchemeCategory.FARMERS_FISHERS_RURAL && !tags.has('fisher')) score += 4;
          if (scheme.id === 'F1' || scheme.id === 'F2') score += 4;
        }
        if (occ.includes('fish')) {
          if (scheme.id === 'F9') score += 8;
        }
        if (occ.includes('widow')) {
          if (scheme.id === 'S2' || scheme.id === 'W6') score += 7;
        }
        if (occ.includes('disab')) {
          if (scheme.id === 'S3' || scheme.id === 'S4' || scheme.id === 'W6' || scheme.id === 'G3') score += 6;
        }
        if (occ.includes('student') || profile.isSchoolOrCollegeStudent) {
          if (scheme.category === SchemeCategory.STUDENTS_AND_YOUTH) score += 4;
          if (profile.gender === 'female' && scheme.id === 'E1') score += 5;
          if (profile.gender === 'male' && scheme.id === 'E2') score += 5;
        }
        if (occ.includes('pregnan') || occ.includes('mother')) {
          if (scheme.id === 'W4' || scheme.id === 'W5') score += 7;
        }
        if (occ.includes('shg')) {
          if (scheme.id === 'W8') score += 7;
        }
        if (occ.includes('entrepreneur') || occ.includes('business')) {
          if (scheme.id === 'W9' || scheme.id === 'F13') score += 6;
        }
        if (occ.includes('labour')) {
          if (scheme.id === 'F11' || scheme.id === 'F12') score += 6;
        }
        if (occ.includes('gov')) {
          if (scheme.id === 'H5') score += 8;
        }
        if (occ.includes('sav')) {
          if (scheme.category === SchemeCategory.POST_OFFICE_SAVINGS) score += 4;
        }
      }

      if (profile.hasGirlChildUnder10 && scheme.id === 'P9') {
        score += 9;
      }

      if (profile.incomeBand === 'low') {
        if (scheme.id === 'W1' || scheme.id === 'H2' || scheme.id === 'S1' || scheme.id === 'S2') score += 3;
      }

      if (profile.areaType === 'rural' && tags.has('rural')) {
        score += 2;
      }

      if (profile.district?.toLowerCase().includes('chennai') && scheme.id === 'G4' && (profile.age ?? 0) >= 60) {
        score += 5;
      }

      if (score > 0) {
        scored.push({ scheme, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.map((entry) => entry.scheme);
  }
}

export const schemeStore = new SchemeStore();
