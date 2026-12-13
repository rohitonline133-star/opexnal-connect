import { createFileRoute, Outlet, Link, useRouterState } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { OpexAiLogo } from "@/components/opexnal/logo";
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
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isLoginPage = pathname === "/auth/login";
  const isSplashPage = pathname === "/auth/splash";
  const isWelcomePage = pathname === "/auth/welcome";
  const showAuthChrome = !isSplashPage && !isWelcomePage;
  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[radial-gradient(ellipse_at_90%_8%,rgba(96,165,250,0.16),transparent_34%),linear-gradient(180deg,#f8fbff_0%,#ffffff_58%,#eaf4ff_100%)] px-5 py-5 font-sans text-[#14213d] selection:bg-blue-100 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-0 before:h-40 before:bg-[radial-gradient(ellipse_at_20%_100%,rgba(59,130,246,0.20),transparent_60%),radial-gradient(ellipse_at_85%_100%,rgba(14,165,233,0.16),transparent_55%)]">
      <main className="relative z-10 mx-auto flex min-h-[calc(100dvh-2.5rem)] w-full max-w-[430px] flex-col">
        {showAuthChrome && (
          <div className="relative flex h-10 items-center justify-center pt-2">
            <Link
              to={isLoginPage ? "/auth/welcome" : "/"}
              aria-label="Back"
              className="absolute left-0 inline-flex h-10 w-10 items-center justify-start text-[#17254f]"
            >
              <ArrowLeft size={25} strokeWidth={2.1} />
            </Link>
            {!isLoginPage && (
              <>
                <label className="sr-only" htmlFor="auth-language">
                  Language
                </label>
                <select
                  id="auth-language"
                  value={locale}
                  onChange={(event) => changeLocale(event.target.value)}
                  aria-label="Language"
                  className="appearance-none border-0 bg-transparent px-3 py-2 text-center text-[16px] font-normal text-[#737373] outline-none"
                >
                  {SUPPORTED_LOCALES.map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.native}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        )}
        <div className="flex min-h-0 flex-1 flex-col py-8">
          <Outlet />
        </div>
        {!isSplashPage && !isWelcomePage && (
          <footer
            className="flex flex-col items-center justify-center gap-1 pb-2 pt-5"
            aria-label="from Opex"
          >
            <span className="text-[12px] leading-none text-[#73788b]">from</span>
            <span className="inline-flex items-center gap-1.5">
              <OpexAiLogo size={12} alt="" />
              <span className="text-[12px] font-extrabold leading-none tracking-tight text-[#0878f9]">
                Opex
              </span>
            </span>
          </footer>
        )}
      </main>
    </div>
  );
}
