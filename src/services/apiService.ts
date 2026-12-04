import { getUIStrings } from '../constants.ts';
import {
  AssistResponse,
  LanguageCode,
  LocalizedSchemeContent,
  Scheme,
  SchemeCategory,
  SchemeStatus,
  UserProfile,
  WebSearchResult,
} from '../types.ts';

export async function queryAssistant(params: {
  message: string;
  selectedLanguage: LanguageCode;
  autoDetectLanguage: boolean;
  profile: UserProfile;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  questionsAsked: number;
  activeSchemeIds?: string[];
}): Promise<AssistResponse> {
  const response = await fetch('/api/assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json()) as AssistResponse & { error?: string };
  if (!response.ok || data.error) {
    throw new Error(data.error || 'Could not reach the assistant right now.');
  }
  return data;
}

export async function translateSchemes(
  params: {
    schemeIds: string[];
    targetLanguage: LanguageCode;
    textToTranslate?: string;
  },
  signal?: AbortSignal
): Promise<{ translatedText: string; schemes: Record<string, LocalizedSchemeContent> }> {
  const response = await fetch('/api/translate-schemes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });
  const data = (await response.json()) as {
    translatedText: string;
    schemes: Record<string, LocalizedSchemeContent>;
    error?: string;
  };
  if (!response.ok || data.error) {
    throw new Error(data.error || 'Translation failed.');
  }
  return data;
}

export async function searchWebUnverified(
  query: string,
  language: LanguageCode
): Promise<WebSearchResult> {
  const response = await fetch('/api/web-search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, language }),
  });
  const data = (await response.json()) as WebSearchResult & { error?: string };
  if (!response.ok || data.error) {
    throw new Error(data.error || 'Web search failed.');
  }
  return data;
}

export function buildWhatsAppShareUrl(
  scheme: Scheme,
  lang: LanguageCode,
  localized?: LocalizedSchemeContent
): string {
  const strings = getUIStrings(lang);
  const summary = localized?.summary || scheme.summary;
  const benefit = localized?.benefit || scheme.benefit;
  const howTo = localized?.how_to_apply || scheme.how_to_apply;
  const docs = (localized?.documents?.length ? localized.documents : scheme.documents)
    .map((d) => `• ${d}`)
    .join('\n');
  const note = localized?.note || scheme.note;

  const lines: string[] = [
    `*${scheme.name}*${scheme.aka ? ` (${scheme.aka})` : ''}`,
    `${scheme.status}`,
    '',
    summary,
    '',
    `*${strings.whatYouGet}:* ${benefit}`,
    `*${strings.howToApply}:* ${howTo}`,
  ];

  if (docs) {
    lines.push('', `*${strings.documentsToCarry}:*\n${docs}`);
  }
  if (scheme.link) {
    lines.push(`${strings.officialSite}: ${scheme.link}`);
  }
  if (scheme.phone) {
    lines.push(`${strings.callHelpline}: ${scheme.phone}`);
  }
  if (scheme.category === SchemeCategory.POST_OFFICE_SAVINGS) {
    lines.push('', strings.postOfficeDisclaimer);
  } else if (scheme.status === SchemeStatus.NEW) {
    lines.push('', note || 'NEW (2026-27): Please confirm rules at your e-Sevai centre.');
  } else if (scheme.status === SchemeStatus.BEING_RESTRUCTURED) {
    lines.push('', note || 'Please confirm the current amount and rules.');
  } else if (note) {
    lines.push('', `${strings.importantNote}: ${note}`);
  }

  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}
