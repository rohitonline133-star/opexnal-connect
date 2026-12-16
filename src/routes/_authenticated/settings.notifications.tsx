import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Save, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, ScreenHeader } from "@/components/opexnal/app-shell";
import { Switch } from "@/components/ui/switch";
import { useSession } from "@/hooks/use-session";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getStoredSettings, updateSettings } from "@/lib/settings-store";

export const Route = createFileRoute("/_authenticated/settings/notifications")({
  head: () => ({
    meta: [
      { title: "Notification Preferences — Settings — Opexnal" },
      {
        name: "description",
        content: "Control push, email and quiet mode notifications on Opexnal.",
      },
    ],
  }),
  component: SettingsNotificationsPage,
});

function SettingsNotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session, user } = useSession();
  const userId = user?.id || session?.user?.id || "";

  const { data: settings } = useQuery({
    queryKey: ["settings", userId],
    enabled: Boolean(userId),
    queryFn: () => getStoredSettings(userId),
  });

  const [pauseAll, setPauseAll] = useState(settings?.pauseAllNotifications ?? false);
  const [quietMode, setQuietMode] = useState(settings?.quietModeEnabled ?? false);
  const [bedtimeReminder, setBedtimeReminder] = useState(settings?.bedtimeReminderEnabled ?? true);
  const [securityAlerts, setSecurityAlerts] = useState(settings?.securityAlertsEmail ?? true);

  useEffect(() => {
    if (!settings) return;
    setPauseAll(settings.pauseAllNotifications);
    setQuietMode(settings.quietModeEnabled);
    setBedtimeReminder(settings.bedtimeReminderEnabled);
    setSecurityAlerts(settings.securityAlertsEmail);
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      return updateSettings(userId, {
        pauseAllNotifications: pauseAll,
        quietModeEnabled: quietMode,
        bedtimeReminderEnabled: bedtimeReminder,
        securityAlertsEmail: securityAlerts,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings", userId] });
      toast.success("Notification preferences saved on this device.");
    },
    onError: () => {
      toast.error("Failed to update notification settings.");
    },
  });

  return (
    <AppShell activeTab="profile">
      <div className="min-h-screen bg-background text-foreground pb-24 max-w-xl mx-auto">
        <ScreenHeader title="Notifications" showBack onBack={() => navigate({ to: "/settings" })} />

        <div className="space-y-6 px-4 py-4">
          <p className="text-xs text-muted-foreground" role="note">
            These preferences are currently stored on this device. Account-wide notification syncing is not available yet.
          </p>
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-foreground">
              Push Notifications
            </h3>

            <div className="flex items-center justify-between gap-4 border-b border-border/70 px-1 py-3.5">
              <div className="space-y-0.5">
                <span className="text-sm font-semibold text-foreground">Pause All</span>
                <p className="text-xs text-muted-foreground">
                  Temporarily silence all push notifications
                </p>
              </div>
              <Switch checked={pauseAll} onCheckedChange={setPauseAll} />
            </div>

            <div className="p-4 bg-card border border-border rounded-xl flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-sm font-semibold text-foreground">Quiet Mode</span>
                <p className="text-xs text-muted-foreground">
                  Automatically mute notifications overnight (11 PM - 7 AM)
                </p>
              </div>
              <Switch checked={quietMode} onCheckedChange={setQuietMode} />
            </div>

            <div className="p-4 bg-card border border-border rounded-xl flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-sm font-semibold text-foreground">
                  Sleep & Bedtime Reminder
                </span>
                <p className="text-xs text-muted-foreground">
                  Receive gentle alerts to wind down screen time
                </p>
              </div>
              <Switch checked={bedtimeReminder} onCheckedChange={setBedtimeReminder} />
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Security & Email
            </h3>

            <div className="p-4 bg-card border border-border rounded-xl flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-sm font-semibold text-foreground">
                  Security Alerts by Email
                </span>
                <p className="text-xs text-muted-foreground">
                  Immediate email whenever a new login or password reset occurs
                </p>
              </div>
              <Switch checked={securityAlerts} onCheckedChange={setSecurityAlerts} />
            </div>
          </div>

          <button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || !userId}
            className="w-full h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-sm transition flex items-center justify-center gap-2"
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Save on This Device</span>
          </button>
        </div>
      </div>
    </AppShell>
  );
}
