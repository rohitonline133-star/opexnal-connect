import { createFileRoute, Link } from "@tanstack/react-router";
import { OpexAiLogo } from "@/components/opexnal/logo";

export const Route = createFileRoute("/auth/welcome")({
  head: () => ({
    meta: [
      { title: "Welcome to Opexnal" },
      { name: "description", content: "Connect, share and explore on Opexnal." },
    ],
  }),
  component: WelcomePage,
});

function WelcomePage() {
  return (
    <section className="flex min-h-[calc(100dvh-10rem)] flex-1 flex-col items-center justify-center px-1 pb-3 pt-2 text-center">
      <div className="relative mx-auto mb-8 flex h-[190px] w-full max-w-[350px] items-center justify-center">
        <div className="absolute left-[5%] top-[20px] h-[142px] w-[112px] -rotate-[17deg] overflow-hidden rounded-[20px] border-[5px] border-white bg-sky-100 shadow-[0_12px_25px_rgba(15,45,95,0.20)]">
          <img src="https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=420&auto=format&fit=crop&q=85" alt="Mountain landscape" className="h-full w-full object-cover" />
        </div>
        <div className="absolute left-[34%] top-[3px] z-10 h-[154px] w-[116px] -rotate-[7deg] overflow-hidden rounded-[20px] border-[5px] border-white bg-blue-100 shadow-[0_12px_25px_rgba(15,45,95,0.22)]">
          <img src="https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=420&auto=format&fit=crop&q=85" alt="Mountain lake" className="h-full w-full object-cover" />
        </div>
        <div className="absolute right-[4%] top-[17px] z-20 h-[150px] w-[116px] rotate-[10deg] overflow-hidden rounded-[20px] border-[5px] border-white bg-rose-100 shadow-[0_12px_25px_rgba(15,45,95,0.24)]">
          <img src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=420&auto=format&fit=crop&q=85" alt="Portrait" className="h-full w-full object-cover" />
        </div>
      </div>
      <h1 className="text-[32px] font-extrabold leading-[1.08] tracking-[-0.045em] text-[#101b4c]">
        Welcome to<br />Opexnal
      </h1>
      <p className="mt-4 text-[16px] font-medium tracking-[-0.02em] text-[#17254f]">
        Connect <span className="px-1 text-[#0878f9]">•</span> Share <span className="px-1 text-[#0878f9]">•</span> Explore
      </p>
      <div className="mt-8 flex w-full flex-col gap-3">
        <Link
          to="/auth/signup"
          className="flex h-[52px] w-full items-center justify-center rounded-full bg-gradient-to-r from-[#0787ff] to-[#123bdc] text-[16px] font-bold text-white shadow-[0_7px_16px_rgba(0,81,220,0.20)] transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          Create new account
        </Link>
        <Link
          to="/auth/login"
          className="flex h-[52px] w-full items-center justify-center rounded-full border border-[#b9d0ff] bg-white/80 text-[16px] font-bold text-[#101b4c] shadow-[0_3px_10px_rgba(21,65,140,0.06)] transition-colors hover:bg-blue-50"
        >
          Log in
        </Link>
      </div>
      <div className="mt-auto flex flex-col items-center pt-8">
        <span className="text-[10px] leading-none text-[#73788b]">from</span>
        <span className="mt-1 inline-flex items-center gap-1.5 text-[17px] font-extrabold leading-none tracking-tight text-[#101b4c]">
          <OpexAiLogo size={19} alt="" /> Opex
        </span>
      </div>
    </section>
  );
}
