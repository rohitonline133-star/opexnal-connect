import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Search, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/auth/recovery-find-account")({
  head: () => ({ meta: [{ title: "Find Your Opexnal Account" }] }),
  component: FindAccountPage,
});

function FindAccountPage() {
  return (
    <section className="w-full space-y-5 text-[#262626]">
      <Link to="/auth/recovery" className="text-xs text-[#737373] hover:text-[#262626]">
        <ArrowLeft className="mr-1 inline h-4 w-4" /> Back to Recovery
      </Link>
      <header className="space-y-2 text-center">
        <Search className="mx-auto h-8 w-8 text-[#0866ff]" />
        <h1 className="text-2xl font-bold">Find your Opexnal account</h1>
        <p className="text-sm text-[#737373]">Use your username or original account email.</p>
      </header>
      <p className="rounded-2xl border border-[#d9e7ff] bg-white/95 shadow-sm/90 shadow-sm p-4 text-sm text-[#525252]">
        For privacy, this page does not reveal whether an account exists. Submit a recovery request
        to support instead.
      </p>
      <Link
        to="/auth/recovery"
        className="block rounded-full bg-[#0866ff] p-3 text-center text-sm font-semibold"
      >
        Continue to account recovery
      </Link>
      <p className="text-xs text-[#737373]">
        <ShieldCheck className="mr-1 inline h-4 w-4" />
        Never enter your password or one-time code here.
      </p>
    </section>
  );
}
