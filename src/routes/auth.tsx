import { createFileRoute, Outlet } from "@tanstack/react-router";
import { OpexAiLogo, OpexnalMark } from "@/components/opexnal/logo";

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
  return (
    <div className="min-h-[100dvh] bg-white px-5 py-5 font-sans text-[#262626] selection:bg-blue-100">
      <main className="mx-auto flex min-h-[calc(100dvh-2.5rem)] w-full max-w-[430px] flex-col">
        <div className="flex justify-center pt-2">
          <label className="sr-only" htmlFor="auth-language">
            Language
          </label>
          <select
            id="auth-language"
            defaultValue="English (US)"
            aria-label="Language"
            className="appearance-none border-0 bg-transparent px-3 py-2 text-center text-[16px] font-semibold text-[#0866ff] outline-none"
          >
            <option>English (US)</option>
          </select>
        </div>
        <div className="flex justify-center pt-5" aria-label="Opexnal app logo">
          <OpexnalMark className="h-[112px] w-[112px] rounded-[26px] sm:h-[128px] sm:w-[128px]" />
        </div>
        <div className="flex flex-1 flex-col justify-center py-8">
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
