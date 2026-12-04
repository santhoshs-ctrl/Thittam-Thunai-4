import { LanguageCode, SchemeCategory } from './types.ts';

export interface LanguageOption {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  bcp47: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: LanguageCode.TA, nativeName: 'தமிழ்', englishName: 'Tamil', bcp47: 'ta-IN', dir: 'ltr' },
  { code: LanguageCode.EN, nativeName: 'English', englishName: 'English', bcp47: 'en-IN', dir: 'ltr' },
  { code: LanguageCode.HI, nativeName: 'हिन्दी', englishName: 'Hindi', bcp47: 'hi-IN', dir: 'ltr' },
  { code: LanguageCode.TE, nativeName: 'తెలుగు', englishName: 'Telugu', bcp47: 'te-IN', dir: 'ltr' },
  { code: LanguageCode.KN, nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', bcp47: 'kn-IN', dir: 'ltr' },
  { code: LanguageCode.ML, nativeName: 'മലയാളം', englishName: 'Malayalam', bcp47: 'ml-IN', dir: 'ltr' },
  { code: LanguageCode.BN, nativeName: 'বাংলা', englishName: 'Bengali', bcp47: 'bn-IN', dir: 'ltr' },
  { code: LanguageCode.MR, nativeName: 'मराठी', englishName: 'Marathi', bcp47: 'mr-IN', dir: 'ltr' },
  { code: LanguageCode.GU, nativeName: 'ગુજરાતી', englishName: 'Gujarati', bcp47: 'gu-IN', dir: 'ltr' },
  { code: LanguageCode.PA, nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', bcp47: 'pa-IN', dir: 'ltr' },
  { code: LanguageCode.OR, nativeName: 'ଓଡ଼ିଆ', englishName: 'Odia', bcp47: 'or-IN', dir: 'ltr' },
  { code: LanguageCode.UR, nativeName: 'اردو', englishName: 'Urdu', bcp47: 'ur-IN', dir: 'rtl' },
];

export const ALL_CATEGORIES: SchemeCategory[] = [
  SchemeCategory.WOMEN_AND_FAMILIES,
  SchemeCategory.PENSIONS_AND_DISABILITY,
  SchemeCategory.HEALTH,
  SchemeCategory.STUDENTS_AND_YOUTH,
  SchemeCategory.FARMERS_FISHERS_RURAL,
  SchemeCategory.HOUSING_AND_ENERGY,
  SchemeCategory.CITIZEN_SERVICES,
  SchemeCategory.POST_OFFICE_SAVINGS,
];

export const CATEGORY_COLOR_MAP: Record<string, { bg: string; text: string; border: string }> = {
  [SchemeCategory.FARMERS_FISHERS_RURAL]: {
    bg: 'bg-emerald-900/10 dark:bg-emerald-400/15',
    text: 'text-[#14573A] dark:text-emerald-300',
    border: 'border-[#14573A]/25 dark:border-emerald-400/30',
  },
  [SchemeCategory.PENSIONS_AND_DISABILITY]: {
    bg: 'bg-sky-900/10 dark:bg-sky-400/15',
    text: 'text-[#1D4E89] dark:text-sky-300',
    border: 'border-[#1D4E89]/25 dark:border-sky-400/30',
  },
  [SchemeCategory.WOMEN_AND_FAMILIES]: {
    bg: 'bg-rose-950/10 dark:bg-rose-400/15',
    text: 'text-[#80203F] dark:text-rose-300',
    border: 'border-[#80203F]/25 dark:border-rose-400/30',
  },
  [SchemeCategory.STUDENTS_AND_YOUTH]: {
    bg: 'bg-amber-700/12 dark:bg-amber-400/15',
    text: 'text-[#8F5C00] dark:text-amber-300',
    border: 'border-[#8F5C00]/25 dark:border-amber-400/30',
  },
  [SchemeCategory.HEALTH]: {
    bg: 'bg-teal-900/10 dark:bg-teal-400/15',
    text: 'text-[#0F6B6B] dark:text-teal-300',
    border: 'border-[#0F6B6B]/25 dark:border-teal-400/30',
  },
  [SchemeCategory.POST_OFFICE_SAVINGS]: {
    bg: 'bg-indigo-950/10 dark:bg-indigo-400/15',
    text: 'text-[#1E3A6D] dark:text-indigo-300',
    border: 'border-[#1E3A6D]/25 dark:border-indigo-400/30',
  },
  [SchemeCategory.HOUSING_AND_ENERGY]: {
    bg: 'bg-orange-900/10 dark:bg-orange-400/15',
    text: 'text-[#824614] dark:text-orange-300',
    border: 'border-[#824614]/25 dark:border-orange-400/30',
  },
  [SchemeCategory.CITIZEN_SERVICES]: {
    bg: 'bg-slate-800/10 dark:bg-slate-400/15',
    text: 'text-[#334155] dark:text-slate-300',
    border: 'border-[#334155]/25 dark:border-slate-400/30',
  },
};

export interface UIStrings {
  appTitle: string;
  greeting: string;
  subtitle: string;
  micTapToSpeak: string;
  micTapToStop: string;
  typePlaceholder: string;
  send: string;
  allSchemes: string;
  backToHelper: string;
  startOver: string;
  speakSlowly: string;
  stateReady: string;
  stateListening: string;
  stateThinking: string;
  stateSpeaking: string;
  youSaidPrefix: string;
  listen: string;
  copy: string;
  copied: string;
  shareWhatsApp: string;
  officialSite: string;
  callHelpline: string;
  fullDetails: string;
  hideDetails: string;
  whatYouGet: string;
  whoMayQualify: string;
  howToApply: string;
  documentsToCarry: string;
  whereToGo: string;
  importantNote: string;
  showMore: string;
  forMeToggle: string;
  searchSchemesPlaceholder: string;
  allCategories: string;
  allSchemesDisclaimer: string;
  postOfficeDisclaimer: string;
  voiceNotWorkingTitle: string;
  voiceStep1: string;
  voiceStep2: string;
  voiceStep3: string;
  voiceNotAvailable: string;
  didNotCatch: string;
  offlineNotice: string;
  searchWebBtn: string;
  webWarningBanner: string;
  saveBookmark: string;
  savedBookmark: string;
  signInGoogle: string;
  signOut: string;
  liveVoiceMode: string;
  examplePrompts: string[];
  quickTopicChips: string[];
}

const EN_STRINGS: UIStrings = {
  appTitle: 'Thittam Thunai',
  greeting: 'Vanakkam! Ask me like a helpful neighbour.',
  subtitle: 'Tell me about yourself or your family. I will find Tamil Nadu & India Post schemes that may fit.',
  micTapToSpeak: 'Tap to speak',
  micTapToStop: 'Tap to stop',
  typePlaceholder: 'or type here (e.g. I am a farmer with 2 acres)...',
  send: 'Ask',
  allSchemes: 'All schemes',
  backToHelper: 'Ask helper',
  startOver: 'Start over',
  speakSlowly: 'Speak slowly',
  stateReady: 'Ready',
  stateListening: 'Listening',
  stateThinking: 'Thinking',
  stateSpeaking: 'Speaking',
  youSaidPrefix: 'You said:',
  listen: 'Listen',
  copy: 'Copy',
  copied: 'Copied',
  shareWhatsApp: 'Send on WhatsApp',
  officialSite: 'Official site',
  callHelpline: 'Call',
  fullDetails: 'Full details',
  hideDetails: 'Hide details',
  whatYouGet: 'What you may get',
  whoMayQualify: 'Who may qualify',
  howToApply: 'How to apply',
  documentsToCarry: 'Documents to carry',
  whereToGo: 'Where to go',
  importantNote: 'Note',
  showMore: 'Show more',
  forMeToggle: 'For me',
  searchSchemesPlaceholder: 'Search scheme name, benefit, or keyword...',
  allCategories: 'All',
  allSchemesDisclaimer: 'This app lists the main schemes, not every scheme. Information checked up to November 2026. Please confirm at your e-Sevai centre or post office before applying.',
  postOfficeDisclaimer: 'Rate as of Oct to Dec 2026, may change from January 2027. This is information, not financial advice.',
  voiceNotWorkingTitle: 'Voice not working?',
  voiceStep1: '1. Open this page in Google Chrome on Android or desktop.',
  voiceStep2: '2. Allow microphone access when your browser asks.',
  voiceStep3: '3. In phone Settings > Text-to-Speech, install the voice pack for your language.',
  voiceNotAvailable: 'Voice is not available for this language on your device.',
  didNotCatch: 'I did not catch that, please say it once more, a little slower.',
  offlineNotice: 'No internet connection right now. You can still browse and search all stored schemes below.',
  searchWebBtn: 'Search the web for this',
  webWarningBanner: 'From the web, not verified. Please confirm officially.',
  saveBookmark: 'Save',
  savedBookmark: 'Saved',
  signInGoogle: 'Sign in to save',
  signOut: 'Sign out',
  liveVoiceMode: 'Live talk',
  examplePrompts: [
    'Enakku 2 acre nilam irukku, enna scheme kedaikum?',
    'My mother is 72 and has no pension',
    'I want to save for my daughter, she is 5',
    'I am a widow with two children',
  ],
  quickTopicChips: [
    'Farmer with land',
    'Senior citizen (60+)',
    'Women & family support',
    'College student',
    'Post Office savings',
    'Person with disability',
  ],
};

const TA_STRINGS: UIStrings = {
  ...EN_STRINGS,
  appTitle: 'திட்டம் துணை',
  greeting: 'வணக்கம்! அக்கம்பக்கத்து நண்பரிடம் கேட்பது போல் கேளுங்கள்.',
  subtitle: 'உங்களை அல்லது உங்கள் குடும்பத்தைப் பற்றி சொல்லுங்கள். தமிழ்நாடு மற்றும் அஞ்சலகத் திட்டங்களைத் தேடித் தருகிறேன்.',
  micTapToSpeak: 'பேச அழுத்தவும்',
  micTapToStop: 'நிறுத்த அழுத்தவும்',
  typePlaceholder: 'அல்லது இங்கே தட்டச்சு செய்யுங்கள் (எ.கா. எனக்கு 2 ஏக்கர் நிலம் உள்ளது)...',
  send: 'கேள்',
  allSchemes: 'அனைத்து திட்டங்கள்',
  backToHelper: 'உதவியாளர்',
  startOver: 'மீண்டும் தொடங்கு',
  speakSlowly: 'மெதுவாகப் பேசு',
  stateReady: 'தயார்',
  stateListening: 'கேட்கிறேன்',
  stateThinking: 'தேடுகிறேன்',
  stateSpeaking: 'பேசுகிறேன்',
  youSaidPrefix: 'நீங்கள் சொன்னது:',
  listen: 'கேள்',
  copy: 'நகலெடு',
  copied: 'நகலெடுக்கப்பட்டது',
  shareWhatsApp: 'WhatsApp-ல் அனுப்பு',
  officialSite: 'அதிகாரப்பூர்வ தளம்',
  callHelpline: 'அழை',
  fullDetails: 'முழு விவரம்',
  hideDetails: 'விவரத்தை மறை',
  whatYouGet: 'கிடைக்கும் பயன்',
  whoMayQualify: 'யாருக்குத் தகுதி இருக்கலாம்',
  howToApply: 'விண்ணப்பிக்கும் முறை',
  documentsToCarry: 'எடுத்துச் செல்ல வேண்டிய ஆவணங்கள்',
  whereToGo: 'எங்கே செல்வது',
  importantNote: 'குறிப்பு',
  showMore: 'மேலும் காட்டு',
  forMeToggle: 'எனக்கு ஏற்றவை',
  searchSchemesPlaceholder: 'திட்டத்தின் பெயர் அல்லது வார்த்தையைத் தேடுங்கள்...',
  allCategories: 'அனைத்தும்',
  allSchemesDisclaimer: 'இந்த செயலி முக்கியத் திட்டங்களை மட்டுமே காட்டுகிறது, அனைத்துத் திட்டங்களையும் அல்ல. தகவல்கள் நவம்பர் 2026 வரை சரிபார்க்கப்பட்டவை. விண்ணப்பிக்கும் முன் அருகிலுள்ள இ-சேவை மையம் அல்லது அஞ்சல் அலுவலகத்தில் உறுதிப்படுத்தவும்.',
  postOfficeDisclaimer: 'வட்டி விகிதம் அக்டோபர் முதல் டிசம்பர் 2026 வரை மட்டுமே; ஜனவரி 2027 முதல் மாறலாம். இது தகவல் மட்டுமே, நிதி ஆலோசனை அல்ல.',
  voiceNotWorkingTitle: 'குரல் வேலை செய்யவில்லையா?',
  voiceStep1: '1. Android அல்லது கணினியில் Google Chrome-ல் திறக்கவும்.',
  voiceStep2: '2. மைக்ரோஃபோன் அனுமதியை (Allow Microphone) வழங்கவும்.',
  voiceStep3: '3. மொபைல் Settings > Text-to-Speech-ல் உங்கள் மொழிக்குரிய குரலைப் பதிவிறக்கவும்.',
  voiceNotAvailable: 'உங்கள் சாதனத்தில் இந்த மொழிக்கு குரல் வசதி இல்லை.',
  didNotCatch: 'சரியாகக் கேட்கவில்லை, தயவுசெய்து இன்னும் சற்று மெதுவாகச் சொல்லுங்கள்.',
  offlineNotice: 'இணைய இணைப்பு இல்லை. ஆனால் சேமிக்கப்பட்ட அனைத்து திட்டங்களையும் கீழே தேடிப் பார்க்கலாம்.',
  searchWebBtn: 'இணையத்தில் தேடு',
  webWarningBanner: 'இணையத்திலிருந்து பெறப்பட்டது, உறுதிப்படுத்தப்படவில்லை. அதிகாரப்பூர்வமாகச் சரிபார்க்கவும்.',
  saveBookmark: 'சேமி',
  savedBookmark: 'சேமிக்கப்பட்டது',
  signInGoogle: 'சேமிக்க உள்நுழைக',
  signOut: 'வெளியேறு',
  liveVoiceMode: 'நேரலைப் பேச்சு',
  quickTopicChips: [
    'நிலமுள்ள விவசாயி',
    'மூத்த குடிமகன் (60+)',
    'பெண்கள் & குடும்ப உதவி',
    'கல்லூரி மாணவர்',
    'அஞ்சலக சேமிப்பு',
    'மாற்றுத்திறனாளி',
  ],
};

const HI_STRINGS: UIStrings = {
  ...EN_STRINGS,
  appTitle: 'थित्तम थुणै',
  greeting: 'नमस्ते! किसी जानकार पड़ोसी की तरह पूछें।',
  subtitle: 'अपने या अपने परिवार के बारे में बताएं। मैं तमिलनाडु और इंडिया पोस्ट की सही योजनाएं ढूंढकर बताऊंगा।',
  micTapToSpeak: 'बोलने के लिए दबाएं',
  micTapToStop: 'रोकने के लिए दबाएं',
  typePlaceholder: 'या यहाँ लिखें (जैसे: मेरे पास 2 एकड़ ज़मीन है)...',
  send: 'पूछें',
  allSchemes: 'सभी योजनाएं',
  backToHelper: 'मददगार',
  startOver: 'फिर से शुरू करें',
  speakSlowly: 'धीरे बोलें',
  stateReady: 'तैयार',
  stateListening: 'सुन रहा हूँ',
  stateThinking: 'सोच रहा हूँ',
  stateSpeaking: 'बोल रहा हूँ',
  youSaidPrefix: 'आपने कहा:',
  listen: 'सुनें',
  copy: 'कॉपी',
  copied: 'कॉपी हुआ',
  shareWhatsApp: 'WhatsApp पर भेजें',
  officialSite: 'आधिकारिक वेबसाइट',
  callHelpline: 'कॉल करें',
  fullDetails: 'पूरा विवरण',
  hideDetails: 'विवरण छिपाएं',
  whatYouGet: 'क्या मिल सकता है',
  whoMayQualify: 'कौन पात्र हो सकता है',
  howToApply: 'आवेदन कैसे करें',
  documentsToCarry: 'जरूरी दस्तावेज',
  whereToGo: 'कहाँ जाएं',
  importantNote: 'नोट',
  showMore: 'और दिखाएं',
  forMeToggle: 'मेरे लिए',
  searchSchemesPlaceholder: 'योजना का नाम या शब्द खोजें...',
  allCategories: 'सभी',
  allSchemesDisclaimer: 'यह ऐप मुख्य योजनाएं दिखाता है, सभी योजनाएं नहीं। जानकारी नवंबर 2026 तक जाँची गई है। आवेदन से पहले अपने नजदीकी ई-सेवाई केंद्र या डाकघर में पुष्टि करें।',
  postOfficeDisclaimer: 'दरें अक्टूबर से दिसंबर 2026 तक लागू हैं, जनवरी 2027 से बदल सकती हैं। यह केवल जानकारी है, वित्तीय सलाह नहीं।',
  voiceNotWorkingTitle: 'आवाज़ काम नहीं कर रही?',
  voiceStep1: '1. इस पेज को Google Chrome में खोलें।',
  voiceStep2: '2. ब्राउज़र के पूछने पर माइक्रोफ़ोन की अनुमति दें।',
  voiceStep3: '3. फ़ोन Settings > Text-to-Speech में अपनी भाषा की आवाज़ इंस्टॉल करें।',
  voiceNotAvailable: 'आपके डिवाइस पर इस भाषा के लिए आवाज़ उपलब्ध नहीं है।',
  didNotCatch: 'मुझे ठीक से सुनाई नहीं दिया, कृपया थोड़ा धीरे एक बार फिर कहें।',
  offlineNotice: 'इंटरनेट कनेक्शन नहीं है। आप नीचे सहेजी गई सभी योजनाएं देख और खोज सकते हैं।',
  searchWebBtn: 'वेब पर खोजें',
  webWarningBanner: 'वेब से प्राप्त, सत्यापित नहीं। कृपया आधिकारिक रूप से पुष्टि करें।',
  saveBookmark: 'सहेजें',
  savedBookmark: 'सहेजा गया',
  signInGoogle: 'सहेजने के लिए साइन इन करें',
  signOut: 'साइन आउट',
  liveVoiceMode: 'सीधी बातचीत',
};

const TE_STRINGS: UIStrings = {
  ...EN_STRINGS,
  appTitle: 'తిట్టం తుణై',
  greeting: 'నమస్కారం! తెలిసిన పొరుగువారిని అడిగినట్టు అడగండి.',
  subtitle: 'మీ గురించి లేదా మీ కుటుంబం గురించి చెప్పండి. తమిళనాడు & ఇండియా పోస్ట్ పథకాలను వెతికి చెప్తాను.',
  micTapToSpeak: 'మాట్లాడటానికి నొక్కండి',
  micTapToStop: 'ఆపడానికి నొక్కండి',
  typePlaceholder: 'లేదా ఇక్కడ టైప్ చేయండి...',
  send: 'అడగండి',
  allSchemes: 'అన్ని పథకాలు',
  backToHelper: 'సహాయకుడు',
  startOver: 'మళ్ళీ ప్రారంభించండి',
  speakSlowly: 'నెమ్మదిగా మాట్లాడండి',
  stateReady: 'సిద్ధం',
  stateListening: 'వింటున్నాను',
  stateThinking: 'వెతుకుతున్నాను',
  stateSpeaking: 'చెబుతున్నాను',
  youSaidPrefix: 'మీరు చెప్పింది:',
  listen: 'వినండి',
  copy: 'కాపీ',
  copied: 'కాపీ అయింది',
  shareWhatsApp: 'WhatsAppలో పంపండి',
  officialSite: 'అధికారిక సైట్',
  callHelpline: 'కాల్',
  fullDetails: 'పూర్తి వివరాలు',
  hideDetails: 'వివరాలు దాచండి',
  whatYouGet: 'మీకు లభించే ప్రయోజనం',
  whoMayQualify: 'ఎవరికి అర్హత ఉండవచ్చు',
  howToApply: 'దరఖాస్తు విధానం',
  documentsToCarry: 'తీసుకెళ్లాల్సిన పత్రాలు',
  whereToGo: 'ఎక్కడికి వెళ్ళాలి',
  importantNote: 'గమనిక',
  showMore: 'మరిన్ని చూపండి',
  forMeToggle: 'నా కోసం',
  allCategories: 'అన్నీ',
  allSchemesDisclaimer: 'ఈ యాప్ ప్రధాన పథకాలను మాత్రమే చూపిస్తుంది. సమాచారం నవంబర్ 2026 వరకు తనిఖీ చేయబడింది. దరఖాస్తు చేసే ముందు మీ e-Sevai కేంద్రం లేదా పోస్టాఫీసులో నిర్ధారించుకోండి.',
  postOfficeDisclaimer: 'వడ్డీ రేటు అక్టోబర్ నుండి డిసెంబర్ 2026 వరకు మాత్రమే; జనవరి 2027 నుండి మారవచ్చు. ఇది సమాచారం మాత్రమే, ఆర్థిక సలహా కాదు.',
  voiceNotAvailable: 'మీ పరికరంలో ఈ భాషకు వాయిస్ అందుబాటులో లేదు.',
  didNotCatch: 'నాకు స్పష్టంగా వినిపించలేదు, దయచేసి కొంచెం నెమ్మదిగా మళ్ళీ చెప్పండి.',
  searchWebBtn: 'వెబ్‌లో వెతకండి',
  webWarningBanner: 'వెబ్ నుండి సేకరించబడింది, ధృవీకరించబడలేదు. దయచేసి అధికారికంగా నిర్ధారించుకోండి.',
};

const KN_STRINGS: UIStrings = {
  ...EN_STRINGS,
  greeting: 'ನಮಸ್ಕಾರ! ಪರಿಚಿತ ನೆರೆಯವರನ್ನು ಕೇಳಿದಂತೆ ಕೇಳಿ.',
  micTapToSpeak: 'ಮಾತನಾಡಲು ಒತ್ತಿರಿ',
  allSchemes: 'ಎಲ್ಲಾ ಯೋಜನೆಗಳು',
  startOver: 'ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಿ',
  speakSlowly: 'ನಿಧಾನವಾಗಿ ಮಾತನಾಡಿ',
  listen: 'ಕೇಳಿ',
  shareWhatsApp: 'WhatsApp ನಲ್ಲಿ ಕಳುಹಿಸಿ',
  fullDetails: 'ಪೂರ್ಣ ವಿವರ',
  voiceNotAvailable: 'ನಿಮ್ಮ ಸಾಧನದಲ್ಲಿ ಈ ಭಾಷೆಗೆ ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ.',
};

const ML_STRINGS: UIStrings = {
  ...EN_STRINGS,
  greeting: 'നമസ്കാരം! അയൽവാസിയോട് ചോദിക്കുന്നത് പോലെ ചോദിക്കൂ.',
  micTapToSpeak: 'സംസാരിക്കാൻ അമർത്തുക',
  allSchemes: 'എല്ലാ പദ്ധതികളും',
  startOver: 'വീണ്ടും തുടങ്ങുക',
  speakSlowly: 'പതുക്കെ പറയുക',
  listen: 'കേൾക്കുക',
  shareWhatsApp: 'WhatsApp-ൽ അയയ്ക്കുക',
  fullDetails: 'പൂർണ്ണ വിവരങ്ങൾ',
  voiceNotAvailable: 'നിങ്ങളുടെ ഉപകരണത്തിൽ ഈ ഭാഷയ്ക്ക് ശബ്ദം ലഭ്യമല്ല.',
};

const BN_STRINGS: UIStrings = {
  ...EN_STRINGS,
  greeting: 'নমস্কার! পরিচিত প্রতিবেশীর মতো সহজভাবে জিজ্ঞাসা করুন।',
  micTapToSpeak: 'বলতে ট্যাপ করুন',
  allSchemes: 'সব প্রকল্প',
  startOver: 'আবার শুরু করুন',
  speakSlowly: 'ধীরে বলুন',
  listen: 'শুনুন',
  shareWhatsApp: 'WhatsApp-এ পাঠান',
  fullDetails: 'বিস্তারিত দেখুন',
  voiceNotAvailable: 'আপনার ডিভাইসে এই ভাষার জন্য ভয়েস উপলব্ধ নেই।',
};

const MR_STRINGS: UIStrings = {
  ...EN_STRINGS,
  greeting: 'नमस्कार! शेजाऱ्याला विचारल्याप्रमाणे सहज विचारा.',
  micTapToSpeak: 'बोलण्यासाठी दाबा',
  allSchemes: 'सर्व योजना',
  startOver: 'पुन्हा सुरू करा',
  speakSlowly: 'हळू बोला',
  listen: 'ऐका',
  shareWhatsApp: 'WhatsApp वर पाठवा',
  fullDetails: 'संपूर्ण माहिती',
  voiceNotAvailable: 'तुमच्या डिव्हाइसवर या भाषेसाठी आवाज उपलब्ध नाही.',
};

const GU_STRINGS: UIStrings = {
  ...EN_STRINGS,
  greeting: 'નમસ્તે! પડોશીને પૂછતા હોવ તેમ સરળતાથી પૂછો.',
  micTapToSpeak: 'બોલવા માટે દબાવો',
  allSchemes: 'બધી યોજનાઓ',
  startOver: 'ફરીથી શરૂ કરો',
  speakSlowly: 'ધીમે બોલો',
  listen: 'સાંભળો',
  shareWhatsApp: 'WhatsApp પર મોકલો',
  fullDetails: 'પૂરી વિગત',
  voiceNotAvailable: 'તમારા ઉપકરણ પર આ ભાષા માટે અવાજ ઉપલબ્ધ નથી.',
};

const PA_STRINGS: UIStrings = {
  ...EN_STRINGS,
  greeting: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਗੁਆਂਢੀ ਵਾਂਗ ਬੇਝਿਜਕ ਪੁੱਛੋ।',
  micTapToSpeak: 'ਬੋਲਣ ਲਈ ਦਬਾਓ',
  allSchemes: 'ਸਾਰੀਆਂ ਯੋਜਨਾਵਾਂ',
  startOver: 'ਦੁਬਾਰਾ ਸ਼ੁਰੂ ਕਰੋ',
  speakSlowly: 'ਹੌਲੀ ਬੋਲੋ',
  listen: 'ਸੁਣੋ',
  shareWhatsApp: 'WhatsApp ਤੇ ਭੇਜੋ',
  fullDetails: 'ਪੂਰੇ ਵੇਰਵੇ',
  voiceNotAvailable: 'ਤੁਹਾਡੀ ਡਿਵਾਈਸ ਤੇ ਇਸ ਭਾਸ਼ਾ ਲਈ ਆਵਾਜ਼ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।',
};

const OR_STRINGS: UIStrings = {
  ...EN_STRINGS,
  greeting: 'ନମସ୍କାର! ପଡ଼ୋଶୀଙ୍କୁ ପଚାରିଲା ଭଳି ସହଜରେ ପଚାରନ୍ତୁ।',
  micTapToSpeak: 'କହିବା ପାଇଁ ଦବାନ୍ତୁ',
  allSchemes: 'ସମସ୍ତ ଯୋଜନା',
  startOver: 'ପୁଣି ଆରମ୍ଭ କରନ୍ତୁ',
  speakSlowly: 'ଧୀରେ କୁହନ୍ତୁ',
  listen: 'ଶୁଣନ୍ତୁ',
  shareWhatsApp: 'WhatsApp ରେ ପଠାନ୍ତୁ',
  fullDetails: 'ସମ୍ପୂର୍ଣ୍ଣ ବିବରଣୀ',
  voiceNotAvailable: 'ଆପଣଙ୍କ ଡିଭାଇସରେ ଏହି ଭାଷା ପାଇଁ ଭଏସ୍ ଉପଲବ୍ଧ ନାହିଁ।',
};

const UR_STRINGS: UIStrings = {
  ...EN_STRINGS,
  greeting: 'آداب! کسی جانکار پڑوسی کی طرح پوچھیں۔',
  micTapToSpeak: 'بولنے کے لیے دبائیں',
  allSchemes: 'تمام اسکیمیں',
  startOver: 'دوبارہ شروع کریں',
  speakSlowly: 'آہستہ بولیں',
  listen: 'سنیں',
  shareWhatsApp: 'WhatsApp پر بھیجیں',
  fullDetails: 'مکمل تفصیلات',
  voiceNotAvailable: 'آپ کے آلے پر اس زبان کے لیے آواز دستیاب نہیں ہے۔',
};

export const UI_TRANSLATIONS: Record<LanguageCode, UIStrings> = {
  [LanguageCode.EN]: EN_STRINGS,
  [LanguageCode.TA]: TA_STRINGS,
  [LanguageCode.HI]: HI_STRINGS,
  [LanguageCode.TE]: TE_STRINGS,
  [LanguageCode.KN]: KN_STRINGS,
  [LanguageCode.ML]: ML_STRINGS,
  [LanguageCode.BN]: BN_STRINGS,
  [LanguageCode.MR]: MR_STRINGS,
  [LanguageCode.GU]: GU_STRINGS,
  [LanguageCode.PA]: PA_STRINGS,
  [LanguageCode.OR]: OR_STRINGS,
  [LanguageCode.UR]: UR_STRINGS,
};

export function getUIStrings(lang: LanguageCode): UIStrings {
  return UI_TRANSLATIONS[lang] ?? EN_STRINGS;
}
