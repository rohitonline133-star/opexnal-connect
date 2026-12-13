import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/auth/created")({
  head: () => ({ meta: [{ title: "Account Created — Opexnal" }] }),
  component: AccountCreatedPage,
});

function AccountCreatedPage() {
  const navigate = useNavigate();
  const { session, loading } = useSession();

  useEffect(() => {
    if (!loading && !session) {
      navigate({ to: "/auth/login", replace: true });
      return;
    }
    if (session?.userId) {
      try {
        localStorage.setItem("opexnal_onboarding_done:" + session.userId, "1");
      } catch {
        // A storage restriction must not block the account-created screen.
      }
    }
  }, [loading, session, navigate]);

  const goHome = () => navigate({ to: "/home", replace: true });

  if (loading || !session) {
    return <p className="py-12 text-center text-sm text-[#596783]">Loading your account…</p>;
  }

  return (
    <section className="mx-auto flex min-h-[70vh] w-full max-w-md flex-col items-center justify-center px-1 text-center text-[#101b4c]">
      <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#0787ff] to-[#123bdc] text-white shadow-[0_8px_22px_rgba(0,81,220,0.22)]">
        <Check size={44} strokeWidth={3} />
      </div>
      <h1 className="mb-3 text-2xl font-bold tracking-tight">Account Created!</h1>
      <p className="mb-8 text-sm leading-6 text-[#596783]">
        Welcome to Opexnal. Enjoy connecting!
      </p>
      <button
        type="button"
        onClick={goHome}
        className="h-12 w-full rounded-full bg-gradient-to-r from-[#0787ff] to-[#123bdc] text-sm font-bold text-white shadow-[0_6px_14px_rgba(0,81,220,0.18)]"
      >
        Go to Home
      </button>
    </section>
  );
}
