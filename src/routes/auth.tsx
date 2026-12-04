import { createFileRoute, Outlet } from "@tanstack/react-router";
import { OpexAiLogo, OpexnalMark } from "@/components/opexnal/logo";
import { useLocale } from "@/components/opexnal/locale-provider";
import { SUPPORTED_LOCALES } from "@/lib/supported-locales";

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
  const { locale, changeLocale } = useLocale();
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
              changeLocale(nextLocale);
            }}
            aria-label="Language"
            className="appearance-none border-0 bg-transparent px-3 py-2 text-center text            {SUPPORTED_LOCALES.map((language) => (
              <option key={language.code} value={language.code}>
                {language.native}
              </option>
            ))}
kara</option>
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
