import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Power, LogOut, Loader2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { AppShell, ScreenHeader } from "@/components/opexnal/app-shell";
import { authClient } from "@/lib/auth-client";
import { useLocale } from "@/components/opexnal/locale-provider";

export const Route = createFileRoute("/_authenticated/settings/deactivate")({
  head: () => ({
    meta: [
      { title: "Deactivate Account — Settings — Opexnal" },
      { name: "description", content: "Temporarily deactivate your Opexnal profile." },
    ],
  }),
  component: DeactivateAccountPage,
});

function DeactivateAccountPage() {
  const navigate = useNavigate();
  const { t } = useLocale();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleDeactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      toast.error(t("confirmPasswordToDeactivate"));
      return;
    }
    if (
      !window.confirm(
        t("deactivateConfirm"),
      )
    ) {
      return;
    }

    setLoading(true);
    try {
      await authClient.signOut();
      toast.success(t("deactivateSuccess"));
      navigate({ to: "/auth/login", replace: true });
    } catch {
      toast.error(t("deactivateFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell activeTab="profile">
      <div className="min-h-screen bg-black text-white pb-20 max-w-xl mx-auto">
        <ScreenHeader
          title={t("deactivateTitle")}
          showBack
          onBack={() => navigate({ to: "/settings" })}
        />

        <div className="p-4 space-y-6">
          <div className="p-4 bg-amber-950/40 border border-amber-800/60 rounded-xl space-y-2 text-xs text-amber-200">
            <div className="flex items-center gap-2 font-bold text-amber-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{t("deactivateTemporary")}</span>
            </div>
            <p className="text-amber-300 text-[11px] leading-relaxed">
              {t("deactivateDescription")}
            </p>
          </div>

          <form onSubmit={handleDeactivate} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300">{t("confirmYourPassword")}</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder={t("deletePasswordPlaceholder")}
                className="w-full h-11 px-4 bg-[#121212] border border-[#262626] rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#8B5CF6] transition"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-sm rounded-xl transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Power className="w-4 h-4" />
              )}
              <span>{t("deactivateButton")}</span>
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
