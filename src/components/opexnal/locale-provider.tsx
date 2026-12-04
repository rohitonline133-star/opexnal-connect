import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getStoredLocale, setStoredLocale } from "@/lib/locale";
import { normalizeLocale, isRtlLocale } from "@/lib/supported-locales";

const messages = {
  en: {
    home: "Home",
    reels: "Reels",
    create: "Create",
    search: "Search",
    profile: "Profile",
    accountDetails: "Account Details",
    contactNotice:
      "Your contact details are encrypted and used for account verification and security notifications.",
    primaryEmail: "Primary Email",
    mobilePhone: "Mobile Phone",
    phoneHint: "Select your country to add its international calling code.",
    dateOfBirth: "Date of Birth",
    ageHint: "Used to verify age compliance and provide age-appropriate experiences.",
    recoveryEmail: "Backup Recovery Email",
    recoveryHint: "Used strictly to verify account ownership if your primary email is compromised.",
    saveAccount: "Save Account Information",
    saved: "Account information saved successfully.",
    saveFailed: "Failed to update account information.",
    language: "Language",
    languageTitle: "App Language",
    languageDescription: "Choose your preferred language. Your selection is saved on this device.",
    translationCoverageNotice: "Translations are currently complete for English, Hindi, and Gujarati. Other languages may show English until their translations are reviewed and added.",
    languageSaved: "Language preference saved",
    phoneNumber: "Phone number",
    back: "Go back",
  },
  hi: {
    home: "होम",
    reels: "रील्स",
    create: "बनाएँ",
    search: "खोजें",
    profile: "प्रोफ़ाइल",
    accountDetails: "खाता विवरण",
    contactNotice:
      "आपकी संपर्क जानकारी एन्क्रिप्ट की जाती है और खाते के सत्यापन व सुरक्षा सूचनाओं के लिए उपयोग होती है।",
    primaryEmail: "मुख्य ईमेल",
    mobilePhone: "मोबाइल नंबर",
    phoneHint: "अंतरराष्ट्रीय कॉलिंग कोड जोड़ने के लिए अपना देश चुनें।",
    dateOfBirth: "जन्म तिथि",
    ageHint: "इसका उपयोग आयु सत्यापन और आयु-अनुकूल अनुभव देने के लिए होता है।",
    recoveryEmail: "वैकल्पिक रिकवरी ईमेल",
    recoveryHint: "मुख्य ईमेल उपलब्ध न होने पर खाते का स्वामित्व सत्यापित करने के लिए।",
    saveAccount: "खाते की जानकारी सेव करें",
    saved: "खाते की जानकारी सफलतापूर्वक सेव हुई।",
    saveFailed: "खाते की जानकारी अपडेट नहीं हो सकी।",
    language: "भाषा",
    languageTitle: "ऐप की भाषा",
    languageDescription: "अपनी पसंदीदा भाषा चुनें। आपका चयन इस डिवाइस पर सेव रहेगा।",
    translationCoverageNotice: "नेविगेशन के मुख्य शब्द सभी 59 भाषाओं में उपलब्ध हैं। खाता और भाषा सेटिंग के पूरे अनुवाद अभी अंग्रेज़ी, हिंदी और गुजराती में उपलब्ध हैं; अन्य स्क्रीन पर कुछ टेक्स्ट अंग्रेज़ी में दिख सकता है।",
    languageSaved: "भाषा की पसंद सेव हो गई",
    phoneNumber: "फ़ोन नंबर",
    back: "वापस जाएँ",
  },
} as const;


type NavigationMessages = Pick<typeof messages.en, "home" | "reels" | "create" | "search" | "profile">;

// Reviewed first-pass navigation labels for every language offered in the picker.
// Other message keys intentionally fall back to English until their full screen
// translations are added and reviewed.
const navigationMessages: Partial<Record<string, NavigationMessages>> = {
  bn: { home: "হোম", reels: "রিলস", create: "তৈরি করুন", search: "খুঁজুন", profile: "প্রোফাইল" },
  te: { home: "హోమ్", reels: "రీల్స్", create: "సృష్టించు", search: "వెతుకు", profile: "ప్రొఫైల్" },
  mr: { home: "मुख्यपृष्ठ", reels: "रील्स", create: "तयार करा", search: "शोधा", profile: "प्रोफाइल" },
  ta: { home: "முகப்பு", reels: "ரீல்ஸ்", create: "உருவாக்கு", search: "தேடு", profile: "சுயவிவரம்" },
  ur: { home: "ہوم", reels: "ریلز", create: "بنائیں", search: "تلاش", profile: "پروفائل" },
  gu: { home: "હોમ", reels: "રીલ્સ", create: "બનાવો", search: "શોધો", profile: "પ્રોફાઇલ" },
  kn: { home: "ಮುಖಪುಟ", reels: "ರೀಲ್ಸ್", create: "ರಚಿಸಿ", search: "ಹುಡುಕಿ", profile: "ಪ್ರೊಫೈಲ್" },
  ml: { home: "ഹോം", reels: "റീൽസ്", create: "സൃഷ്ടിക്കുക", search: "തിരയുക", profile: "പ്രൊഫൈൽ" },
  pa: { home: "ਮੁੱਖ ਪੰਨਾ", reels: "ਰੀਲਜ਼", create: "ਬਣਾਓ", search: "ਖੋਜੋ", profile: "ਪ੍ਰੋਫ਼ਾਈਲ" },
  or: { home: "ମୂଳପୃଷ୍ଠା", reels: "ରିଲ୍ସ", create: "ତିଆରି କରନ୍ତୁ", search: "ଖୋଜନ୍ତୁ", profile: "ପ୍ରୋଫାଇଲ୍" },
  as: { home: "মুখ্যপৃষ্ঠা", reels: "ৰীলছ", create: "সৃষ্টি কৰক", search: "সন্ধান", profile: "প্ৰ'ফাইল" },
  ne: { home: "गृहपृष्ठ", reels: "रिल्स", create: "सिर्जना", search: "खोज्नुहोस्", profile: "प्रोफाइल" },
  si: { home: "මුල් පිටුව", reels: "රීල්ස්", create: "සාදන්න", search: "සොයන්න", profile: "පැතිකඩ" },
  ar: { home: "الرئيسية", reels: "ريلز", create: "إنشاء", search: "بحث", profile: "الملف الشخصي" },
  zh: { home: "首页", reels: "短视频", create: "创建", search: "搜索", profile: "个人主页" },
  "zh-TW": { home: "首頁", reels: "短影音", create: "建立", search: "搜尋", profile: "個人檔案" },
  ja: { home: "ホーム", reels: "リール", create: "作成", search: "検索", profile: "プロフィール" },
  ko: { home: "홈", reels: "릴스", create: "만들기", search: "검색", profile: "프로필" },
  es: { home: "Inicio", reels: "Reels", create: "Crear", search: "Buscar", profile: "Perfil" },
  fr: { home: "Accueil", reels: "Reels", create: "Créer", search: "Rechercher", profile: "Profil" },
  de: { home: "Startseite", reels: "Reels", create: "Erstellen", search: "Suchen", profile: "Profil" },
  pt: { home: "Início", reels: "Reels", create: "Criar", search: "Pesquisar", profile: "Perfil" },
  ru: { home: "Главная", reels: "Рилсы", create: "Создать", search: "Поиск", profile: "Профиль" },
  it: { home: "Home", reels: "Reel", create: "Crea", search: "Cerca", profile: "Profilo" },
  nl: { home: "Start", reels: "Reels", create: "Maken", search: "Zoeken", profile: "Profiel" },
  tr: { home: "Ana Sayfa", reels: "Reels", create: "Oluştur", search: "Ara", profile: "Profil" },
  id: { home: "Beranda", reels: "Reels", create: "Buat", search: "Cari", profile: "Profil" },
  ms: { home: "Laman Utama", reels: "Reels", create: "Cipta", search: "Cari", profile: "Profil" },
  th: { home: "หน้าหลัก", reels: "รีลส์", create: "สร้าง", search: "ค้นหา", profile: "โปรไฟล์" },
  vi: { home: "Trang chủ", reels: "Reels", create: "Tạo", search: "Tìm kiếm", profile: "Hồ sơ" },
  fil: { home: "Home", reels: "Reels", create: "Gumawa", search: "Maghanap", profile: "Profile" },
  fa: { home: "خانه", reels: "ریلز", create: "ایجاد", search: "جستجو", profile: "نمایه" },
  he: { home: "דף הבית", reels: "רילס", create: "יצירה", search: "חיפוש", profile: "פרופיל" },
  sw: { home: "Nyumbani", reels: "Reels", create: "Unda", search: "Tafuta", profile: "Wasifu" },
  am: { home: "መነሻ", reels: "ሪልስ", create: "ፍጠር", search: "ፈልግ", profile: "መገለጫ" },
  yo: { home: "Ilé", reels: "Reels", create: "Ṣẹ̀dá", search: "Wá", profile: "Profaili" },
  ha: { home: "Gida", reels: "Reels", create: "Ƙirƙira", search: "Nema", profile: "Bayanan martaba" },
  ig: { home: "Ụlọ", reels: "Reels", create: "Mepụta", search: "Chọọ", profile: "Profaịlụ" },
  zu: { home: "Ikhaya", reels: "Ama-Reels", create: "Dala", search: "Sesha", profile: "Iphrofayela" },
  af: { home: "Tuis", reels: "Reels", create: "Skep", search: "Soek", profile: "Profiel" },
  uk: { home: "Головна", reels: "Рілси", create: "Створити", search: "Пошук", profile: "Профіль" },
  pl: { home: "Strona główna", reels: "Reels", create: "Utwórz", search: "Szukaj", profile: "Profil" },
  cs: { home: "Domů", reels: "Reels", create: "Vytvořit", search: "Hledat", profile: "Profil" },
  sk: { home: "Domov", reels: "Reels", create: "Vytvoriť", search: "Hľadať", profile: "Profil" },
  hu: { home: "Kezdőlap", reels: "Reels", create: "Létrehozás", search: "Keresés", profile: "Profil" },
  ro: { home: "Acasă", reels: "Reels", create: "Creează", search: "Caută", profile: "Profil" },
  el: { home: "Αρχική", reels: "Reels", create: "Δημιουργία", search: "Αναζήτηση", profile: "Προφίλ" },
  sv: { home: "Hem", reels: "Reels", create: "Skapa", search: "Sök", profile: "Profil" },
  da: { home: "Hjem", reels: "Reels", create: "Opret", search: "Søg", profile: "Profil" },
  no: { home: "Hjem", reels: "Reels", create: "Opprett", search: "Søk", profile: "Profil" },
  fi: { home: "Etusivu", reels: "Reels", create: "Luo", search: "Hae", profile: "Profiili" },
  hr: { home: "Početna", reels: "Reels", create: "Stvori", search: "Pretraži", profile: "Profil" },
  sr: { home: "Почетна", reels: "Рилс", create: "Направи", search: "Претрага", profile: "Профил" },
  bg: { home: "Начало", reels: "Рийлс", create: "Създай", search: "Търсене", profile: "Профил" },
  ca: { home: "Inici", reels: "Reels", create: "Crea", search: "Cerca", profile: "Perfil" },
  eu: { home: "Hasiera", reels: "Reels", create: "Sortu", search: "Bilatu", profile: "Profila" },
  gl: { home: "Inicio", reels: "Reels", create: "Crear", search: "Buscar", profile: "Perfil" },
};

type MessageKey = keyof typeof messages.en;
type LocaleContextValue = {
  locale: string;
  t: (key: MessageKey) => string;
  changeLocale: (locale: string) => void;
};
const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState("en");
  useEffect(() => {
    const initialLocale = getStoredLocale();
    setLocale(initialLocale);
    document.documentElement.lang = initialLocale;
    document.documentElement.dir = isRtlLocale(initialLocale) ? "rtl" : "ltr";
    const onChange = (event: Event) => {
      const next = normalizeLocale((event as CustomEvent<{ locale?: string }>).detail?.locale);
      setLocale(next);
      document.documentElement.lang = next;
      document.documentElement.dir = isRtlLocale(next) ? "rtl" : "ltr";
    };
    window.addEventListener("opexnal:locale-change", onChange);
    return () => window.removeEventListener("opexnal:locale-change", onChange);
  }, []);
  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      t: (key) => {
        if (locale === "hi") return messages.hi[key];
        if (locale === "gu") return messages.gu[key];
        if (locale === "en") return messages.en[key];
        return navigationMessages[locale]?.[key as keyof NavigationMessages] ?? messages.en[key];
      },
      changeLocale: (next) => {
        setStoredLocale(next);
        setLocale(normalizeLocale(next));
      },
    }),
    [locale],
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("useLocale must be used inside LocaleProvider");
  return value;
}
