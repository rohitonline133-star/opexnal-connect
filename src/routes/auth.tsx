import { createFileRoute, Outlet, Link, useRouterState } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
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
  const isLoginPage = useRouterState({
    select: (state) => state.location.pathname === "/auth/login",
  });
  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[linear-gradient(145deg,#f7faff_0%,#edf4ff_48%,#ffffff_72%,#e6f0ff_100%)] px-5 py-5 font-sans text-[#071b49] selection:bg-blue-100 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-0 before:h-48 before:bg-[linear-gradient(168deg,transparent_0%,transparent_35%,rgba(184,207,239,0.58)_36%,rgba(225,236,251,0.82)_52%,rgba(29,93,173,0.92)_53%,rgba(7,35,91,0.98)_72%,#0b2d68_100%)] before:opacity-95 after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-36 after:bg-[linear-gradient(12deg,transparent_0%,transparent_36%,rgba(65,145,235,0.72)_37%,rgba(169,207,248,0.82)_56%,transparent_57%)]">
      <main className="relative z-10 mx-auto flex min-h-[calc(100dvh-2.5rem)] w-full max-w-[430px] flex-col">
        <div className="relative flex h-10 items-center justify-center pt-2">
          <Link
            to="/"
            aria-label="Back"
            className="absolute left-0 inline-flex h-10 w-10 items-center justify-start text-[#071b49]"
          >
            <ArrowLeft size={26} strokeWidth={2.2} />
          </Link>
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
            className="appearance-none border-0 bg-transparent px-3 py-2 text-center text-[14px] font-semibold text-[#536789] outline-none"
          >
            {SUPPORTED_LOCALES.map((language) => (
              <option key={language.code} value={language.code}>
                {language.native}
              </option>
            ))}
          </select>
        </div>
        {isLoginPage && (
          <div
            className="flex flex-col items-center justify-center gap-1 pt-5"
            aria-label="Opexnal official logo"
          >
            <OpexnalMark className="h-[42px] w-[42px] rounded-[10px] shadow-[0_5px_14px_rgba(10,65,145,0.16)]" />
            <span className="text-[20px] font-extrabold leading-none tracking-tight text-[#071b49]">
              Opexnal
            </span>
          </div>
        )}
        <div className="flex min-h-0 flex-1 flex-col py-7">
          <Outlet />
        </div>
        <footer
          className="flex flex-col items-center justify-center gap-1 pb-2 pt-5"
          aria-label="from Opex"
        >
          <span className="text-[12px] font-medium leading-none text-[#536789]">from</span>
          <span className="inline-flex items-center gap-2">
            <OpexAiLogo size={17} alt="" />
            <span className="text-[20px] font-extrabold leading-none tracking-tight text-[#0754bd]">
              Opex
            </span>
          </span>
        </footer>
      </main>
    </div>
  );
}
