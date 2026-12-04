export enum SchemeStatus {
  CHECKED = 'CHECKED',
  NEW = 'NEW',
  BEING_RESTRUCTURED = 'BEING RESTRUCTURED',
  CLOSED = 'CLOSED',
}

export enum SchemeCategory {
  WOMEN_AND_FAMILIES = 'Women and families',
  PENSIONS_AND_DISABILITY = 'Pensions and disability',
  HEALTH = 'Health',
  STUDENTS_AND_YOUTH = 'Students and youth',
  FARMERS_FISHERS_RURAL = 'Farmers fishers and rural',
  HOUSING_AND_ENERGY = 'Housing and energy',
  CITIZEN_SERVICES = 'Citizen services',
  POST_OFFICE_SAVINGS = 'Post Office savings',
}

export enum LanguageCode {
  TA = 'ta',
  EN = 'en',
  HI = 'hi',
  TE = 'te',
  KN = 'kn',
  ML = 'ml',
  BN = 'bn',
  MR = 'mr',
  GU = 'gu',
  PA = 'pa',
  OR = 'or',
  UR = 'ur',
}

export enum VoiceState {
  READY = 'Ready',
  LISTENING = 'Listening',
  THINKING = 'Thinking',
  SPEAKING = 'Speaking',
}

export interface Scheme {
  id: string;
  category: SchemeCategory | string;
  tags: string[];
  name: string;
  aka: string;
  status: SchemeStatus | string;
  summary: string;
  benefit: string;
  eligible: string;
  how_to_apply: string;
  documents: string[];
  link: string;
  phone: string;
  note: string;
}

export interface UserProfile {
  age?: number;
  gender?: 'female' | 'male' | 'transgender' | 'other';
  occupations: string[];
  incomeBand?: 'low' | 'middle' | 'high' | 'unknown';
  areaType?: 'rural' | 'urban';
  district?: string;
  community?: string;
  hasGirlChildUnder10?: boolean;
  isSchoolOrCollegeStudent?: boolean;
  studiedGovtSchool6to12?: boolean;
  hasLandAcres?: number;
}

export interface LocalizedSchemeContent {
  summary: string;
  benefit: string;
  eligible: string;
  how_to_apply: string;
  documents: string[];
  where_to_go: string;
  note: string;
  whatsapp_checklist: string;
}

export interface WebSearchResult {
  text: string;
  sources: Array<{ title: string; uri: string }>;
}

export interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  language: LanguageCode;
  timestamp: number;
  schemeIds?: string[];
  quickChips?: string[];
  offerWebSearch?: boolean;
  webSearchQuery?: string;
  webSearchResult?: WebSearchResult;
}

export interface AssistResponse {
  detectedLanguage: LanguageCode;
  voiceCommand?: 'none' | 'repeat' | 'speak_slowly' | 'stop' | 'start_over';
  extractedProfile: Partial<UserProfile>;
  numberConfirmation?: string;
  clarifyingQuestion?: string;
  quickChips: string[];
  spokenSummary: string;
  replyText: string;
  matchedSchemeIds: string[];
  outOfScope?: boolean;
  offerWebSearch?: boolean;
  localizedSchemes?: Record<string, LocalizedSchemeContent>;
}
