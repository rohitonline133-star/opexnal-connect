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
    translationCoverageNotice: "Translations are currently complete only for English and Hindi. Other languages may show English until their translations are reviewed and added.",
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
    translationCoverageNotice: "फिलहाल केवल अंग्रेज़ी और हिंदी के अनुवाद पूरे हैं। अन्य भाषाओं में समीक्षा और अनुवाद जोड़े जाने तक कुछ टेक्स्ट अंग्रेज़ी में दिख सकता है।",
    languageSaved: "भाषा की पसंद सेव हो गई",
    phoneNumber: "फ़ोन नंबर",
    back: "वापस जाएँ",
  },
} as const;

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
      t: (key) => (locale === "hi" ? messages.hi[key] : messages.en[key]),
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
