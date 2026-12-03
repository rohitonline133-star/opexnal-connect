import { useEffect } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { OpexnalWordmark } from "@/components/opexnal/logo";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.user) {
        throw redirect({ to: "/home" });
      } else {
        throw redirect({ to: "/auth", search: { mode: "login" } });
      }
    } catch (err) {
      if (err && typeof err === "object" && "to" in err) {
        throw err;
      }
      throw redirect({ to: "/auth", search: { mode: "login" } });
    }
  },
  head: () => ({
    meta: [
      { title: "Opexnal — Create. Connect. Grow." },
      {
        name: "description",
        content:
          "Opexnal is a global social platform for creators and communities. Share moments, build an audience and grow — privately and securely.",
      },
    ],
  }),
  component: IndexRedirect,
});

function IndexRedirect() {
  const { user, loading } = useSession();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading) {
      if (user) {
        navigate({ to: "/home", replace: true });
      } else {
        navigate({ to: "/auth", search: { mode: "login" }, replace: true });
      }
    }
  }, [user, loading, navigate]);

  return (
    <main
      aria-label="Opexnal is starting"
      className="flex min-h-screen flex-col items-center justify-center gap-5 bg-white text-center"
    >
      <OpexnalWordmark className="text-4xl" />
      <div
        role="status"
        aria-label="Loading Opexnal"
        className="h-5 w-5 animate-spin rounded-full border-2 border-[#0878f9] border-t-transparent"
      />
      <p className="text-xs font-medium tracking-wide text-slate-400">Create. Connect. Grow.</p>
    </main>
  );
}
