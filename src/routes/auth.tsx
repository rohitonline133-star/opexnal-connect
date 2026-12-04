import { createFileRoute, Outlet } from "@tanstack/react-router";
import { OpexAiLogo, OpexnalMark } from "@/components/opexnal/logo";
import { useEffect, useState } from "react";
import { getStoredLocale, setStoredLocale } from "@/lib/locale";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Opexnal — Account Access" },
      { name: "description", content: "Sign in or create your Opexnal account." },
    ],
  }),
  component: AuthLayout,
});

export function AuthLayout() {
  const [locale, setLocale] = useState("en");
  useEffect(() => setLocale(getStoredLocale()), []);
  return (
    <div className="min-h-[100dvh] bg-white px-5 py-5 font-sans text-[#262626] selection:bg-blue-100">
      <main className="mx-auto flex min-h-[calc(100dvh-2.5rem)] w-full max-w-[430px] flex-col">
        <div className="flex justify-center pt-2">
          <label className="sr-only" htmlFor="auth-language">
            Language
          </label>
          <select
            id="auth-language"
            value={locale}
            onChange={(event) => {
              const nextLocale = event.target.value;
              setLocale(nextLocale);
              setStoredLocale(nextLocale);
            }}
            aria-label="Language"
            className="appearance-none border-0 bg-transparent px-3 py-2 text-center text-[16px] font-normal text-[#737373] outline-none"
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="bn">বাংলা</option>
            <option value="te">తెలుగు</option>
            <option value="mr">मराठी</option>
            <option value="ta">தமிழ்</option>
            <option value="ur">اردو</option>
            <option value="gu">ગુજરાતી</option>
            <option value="kn">ಕನ್ನಡ</option>
            <option value="ml">മലയാളം</option>
            <option value="pa">ਪੰਜਾਬੀ</option>
            <option value="or">ଓଡ଼ିଆ</option>
            <option value="as">অসমীয়া</option>
            <option value="ne">नेपाली</option>
            <option value="si">සිංහල</option>
            <option value="ar">العربية</option>
            <option value="zh">中文 (简体)</option>
            <option value="zh-TW">中文 (繁體)</option>
            <option value="ja">日本語</option>
            <option value="ko">한국어</option>
            <option value="es">Español</option>
            <option value="fr">Français</option>
            <option value="de">Deutsch</option>
            <option value="pt">Português</option>
            <option value="ru">Русский</option>
            <option value="it">Italiano</option>
            <option value="nl">Nederlands</option>
            <option value="tr">Türkçe</option>
            <option value="id">Bahasa Indonesia</option>
            <option value="ms">Bahasa Melayu</option>
            <option value="th">ไทย</option>
            <option value="vi">Tiếng Việt</option>
            <option value="fil">Filipino</option>
            <option value="fa">فارسی</option>
            <option value="he">עברית</option>
            <option value="sw">Kiswahili</option>
            <option value="am">አማርኛ</option>
            <option value="yo">Yorùbá</option>
            <option value="ha">Hausa</option>
            <option value="ig">Igbo</option>
            <option value="zu">isiZulu</option>
            <option value="af">Afrikaans</option>
            <option value="uk">Українська</option>
            <option value="pl">Polski</option>
            <option value="cs">Čeština</option>
            <option value="sk">Slovenčina</option>
            <option value="hu">Magyar</option>
            <option value="ro">Română</option>
            <option value="el">Ελληνικά</option>
            <option value="sv">Svenska</option>
            <option value="da">Dansk</option>
            <option value="no">Norsk</option>
            <option value="fi">Suomi</option>
            <option value="hr">Hrvatski</option>
            <option value="sr">Српски</option>
            <option value="bg">Български</option>
            <option value="ca">Català</option>
            <option value="eu">Euskara</option>
            <option value="gl">Galego</option>
          </select>
        </div>
        <div className="flex justify-center pt-20" aria-label="Opexnal app logo">
          <OpexnalMark className="h-[104px] w-[104px] rounded-[24px] sm:h-[112px] sm:w-[112px]" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col py-8">
          <Outlet />
        </div>
        <footer
          className="flex flex-col items-center justify-center gap-1 pb-2 pt-5"
          aria-label="from Opex"
        >
          <span className="text-[14px] leading-none text-[#73788b]">from</span>
          <span className="inline-flex items-center gap-1.5">
            <OpexAiLogo size={34} alt="" />
            <span className="text-[22px] font-semibold leading-none tracking-tight text-[#0878f9]">
              Opex
            </span>
          </span>
        </footer>
      </main>
    </div>
  );
}
