import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Bell, CheckCircle2, Loader2 } from "lucide-react";

export const Route = createFileRoute("/auth/notifications")({
  head: () => ({ meta: [{ title: "Turn On Notifications — Opexnal" }] }),
  component: NotificationsOnboardingPage,
});

function NotificationsOnboardingPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<
    "idle" | "asking" | "granted" | "denied" | "unsupported"
  >("idle");
  const [message, setMessage] = useState("");

  const enable = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setStatus("unsupported");
      setMessage(
        "Notifications are not supported in this browser. You can continue and change device settings later.",
      );
      return;
    }
    setStatus("asking");
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        setStatus("granted");
        setMessage("Notification permission is enabled on this device.");
      } else {
        setStatus("denied");
        setMessage(
          "Notifications are currently turned off. You can enable them later in device settings.",
        );
      }
    } catch {
      setStatus("unsupported");
      setMessage("Your device could not open notification permissions. You can continue.");
    }
  };

  const next = () => navigate({ to: "/auth/location" });

  return (
    <section className="mx-auto flex min-h-[70vh] w-full max-w-md flex-col justify-center px-1 text-center text-[#101b4c]">
      <button
        type="button"
        onClick={() => navigate({ to: "/auth/discover-people" })}
        aria-label="Back"
        className="mb-8 self-start text-[#14213d]"
      >
        <ArrowLeft size={21} />
      </button>
      <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#edf4ff] text-[#075ee8]">
        {status === "granted" ? <CheckCircle2 size={34} /> : <Bell size={34} />}
      </div>
      <h1 className="mb-2 text-2xl font-bold tracking-tight">Turn On Notifications</h1>
      <p className="mb-8 text-sm leading-6 text-[#596783]">
        Get notified about new activity on Opexnal.
      </p>
      {message && (
        <p role="status" className="mb-5 rounded-xl bg-[#f1f6ff] p-3 text-sm text-[#31466d]">
          {message}
        </p>
      )}
      <button
        type="button"
        onClick={() => void enable()}
        disabled={status === "asking" || status === "granted"}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0787ff] to-[#123bdc] text-sm font-bold text-white shadow-[0_6px_14px_rgba(0,81,220,0.18)] disabled:opacity-60"
      >
        {status === "asking" && <Loader2 size={17} className="animate-spin" />}
        {status === "granted" ? "Notifications Enabled" : "Enable Notifications"}
      </button>
      <button
        type="button"
        onClick={next}
        className="mt-4 h-12 w-full rounded-full border border-[#dbe4ff] bg-white text-sm font-semibold text-[#14213d]"
      >
        Skip
      </button>
      <p className="mt-6 text-xs leading-5 text-[#71809d]">
        You can change notification permissions any time in your device settings. Permission alone
        does not register a push-notification service.
      </p>
      {status === "granted" && (
        <button
          type="button"
          onClick={next}
          className="mt-3 text-sm font-semibold text-[#075ee8]"
        >
          Next
        </button>
      )}
    </section>
  );
}
