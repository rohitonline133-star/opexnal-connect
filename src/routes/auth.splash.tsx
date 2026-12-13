import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { OpexnalMark, OpexnalWordmark } from "@/components/opexnal/logo";

export const Route = createFileRoute("/auth/splash")({
  head: () => ({
    meta: [
      { title: "Opexnal" },
      { name: "description", content: "Connect, share and explore on Opexnal." },
    ],
  }),
  component: SplashPage,
});

function SplashPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      navigate({ to: "/auth/welcome", replace: true });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [navigate]);

  return (
    <section
      aria-label="Opexnal splash screen"
      className="relative flex min-h-[calc(100dvh-10rem)] flex-1 flex-col items-center justify-center overflow-hidden"
    >
      <div className="relative z-10 flex flex-col items-center">
        <OpexnalMark className="h-28 w-28 drop-shadow-[0_10px_18px_rgba(0,93,255,0.16)] sm:h-32 sm:w-32" />
        <OpexnalWordmark className="mt-3 text-[34px] font-extrabold tracking-[-0.055em] text-[#101b4c]" />
        <span className="mt-10 h-7 w-7 animate-spin rounded-full border-[3px] border-[#0b73ff]/20 border-t-[#0b73ff]" />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[-15%] bottom-[-2px] h-[34%] min-h-48"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_10%,rgba(58,153,255,0.15),transparent_55%),linear-gradient(180deg,transparent_0%,rgba(216,237,255,0.58)_100%)]" />
        <svg
          viewBox="0 0 900 300"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          <path
            d="M0 172 C160 80 250 250 405 178 C555 108 650 205 900 40 L900 300 L0 300Z"
            fill="#dceeff"
          />
          <path
            d="M0 220 C160 115 260 282 430 202 C590 126 690 222 900 80 L900 300 L0 300Z"
            fill="#8ecbff"
          />
          <path
            d="M0 250 C170 150 280 300 455 225 C625 150 710 260 900 122 L900 300 L0 300Z"
            fill="#168cff"
          />
          <path
            d="M0 276 C175 190 300 315 485 250 C650 190 750 285 900 170 L900 300 L0 300Z"
            fill="#0752dc"
          />
        </svg>
      </div>
    </section>
  );
}
