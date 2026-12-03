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
    <div className="min-h-screen bg-white px-5 py-6 font-sans text-[#262626] selection:bg-blue-100">
      <main className="mx-auto flex min-h-[calc(100dvh-3rem)] w-full max-w-[430px] flex-col">
        <div className="flex justify-center pt-8" aria-label="Opexnal app logo">
          <OpexnalMark className="h-[112px] w-[112px] rounded-[28px]" />
        </div>
        <div className="flex flex-1 flex-col justify-center py-8">
          <Outlet />
        </div>
        <footer
          className="flex flex-col items-center justify-center gap-1 pb-2 pt-6"
          aria-label="from Opex"
        >
          <span className="text-[14px] leading-none text-[#73788b]">from</span>
          <span className="inline-flex items-center gap-1.5">
            <OpexAiLogo size={27} alt="" />
            <span className="text-[21px] font-semibold leading-none tracking-tight text-[#0878f9]">
              Opex
            </span>
          </span>
        </footer>
      </main>
    </div>
  );
}
