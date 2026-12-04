import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Eye, Type, Sparkles, Save, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, ScreenHeader } from "@/components/opexnal/app-shell";
import { Switch } from "@/components/ui/switch";
import { useSession } from "@/hooks/use-session";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getStoredSettings, updateSettings } from "@/lib/settings-store";
import { useLocale } from "@/components/opexnal/locale-provider";

export const Route = createFileRoute("/_authenticated/settings/accessibility")({
  head: () => ({
    meta: [
      { title: "Accessibility — Settings — Opexnal" },
      {
        name: "description",
        content: "Accessibility, screen reader, captions and contrast controls on Opexnal.",
      },
    ],
  }),
  component: SettingsAccessibilityPage,
});

function SettingsAccessibilityPage() {
  const navigate = useNavigate();
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const { session, user } = useSession();
  const userId = user?.id || session?.user?.id || "";

  const { data: settings } = useQuery({
    queryKey: ["settings", userId],
    enabled: Boolean(userId),
    queryFn: () => getStoredSettings(userId),
  });

  const [autoCaptions, setAutoCaptions] = useState(settings?.autoGenerateCaptions ?? true);
  const [highContrast, setHighContrast] = useState(settings?.highContrastText ?? false);
  const [reducedMotion, setReducedMotion] = useState(settings?.reducedMotion ?? false);

  const saveMutation = useMutation({
    mutationFn: async () => {
      return updateSettings(userId, {
        autoGenerateCaptions: autoCaptions,
        highContrastText: highContrast,
        reducedMotion: reducedMotion,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings", userId] });
      toast.success(t("accessibilitySaved"));
    },
    onError: () => {
      toast.error(t("accessibilityFailed"));
    },
  });

  return (
    <AppShell activeTab="profile">
      <div className="min-h-screen bg-black text-white pb-20 max-w-xl mx-auto">
        <ScreenHeader title={t("accessibility")} showBack onBack={() => navigate({ to: "/settings" })} />

        <div className="p-4 space-y-6">
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
              {t("captionsVisuals")}
            </h3>

            <div className="p-4 bg-[#121212] border border-[#262626] rounded-xl flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-sm font-semibold text-white">{t("autoCaptions")}</span>
                <p className="text-xs text-gray-400">
                  {t("autoCaptionsDescription")}
                </p>
              </div>
              <Switch checked={autoCaptions} onCheckedChange={setAutoCaptions} />
            </div>

            <div className="p-4 bg-[#121212] border border-[#262626] rounded-xl flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-sm font-semibold text-white">{t("highContrast")}</span>
                <p className="text-xs text-gray-400">
                  {t("highContrastDescription")}
                </p>
              </div>
              <Switch checked={highContrast} onCheckedChange={setHighContrast} />
            </div>

            <div className="p-4 bg-[#121212] border border-[#262626] rounded-xl flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-sm font-semibold text-white">{t("reducedMotion")}</span>
                <p className="text-xs text-gray-400">{t("reducedMotionDescription")}</p>
              </div>
              <Switch checked={reducedMotion} onCheckedChange={setReducedMotion} />
            </div>
          </div>

          <button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="w-full h-11 bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white font-semibold text-sm rounded-xl transition shadow-lg flex items-center justify-center gap-2"
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{t("savePreferences")}</span>
          </button>
        </div>
      </div>
    </AppShell>
  );
}
