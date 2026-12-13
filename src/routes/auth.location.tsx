import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, Loader2, MapPin } from "lucide-react";

export const Route = createFileRoute("/auth/location")({
  head: () => ({ meta: [{ title: "Allow Location Access — Opexnal" }] }),
  component: LocationOnboardingPage,
});

function LocationOnboardingPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"idle" | "asking" | "granted" | "denied" | "unsupported">("idle");
  const [message, setMessage] = useState("");

  const finish = () => {
    try {
      const raw = sessionStorage.getItem("opexnal_auth_user");
      const session = raw ? (JSON.parse(raw) as { userId?: string }) : null;
      if (session?.userId) localStorage.setItem("opexnal_onboarding_done:" + session.userId, "1");
    } catch {
      // Onboarding completion is a convenience flag; it must never block navigation.
    }
    navigate({ to: "/home", replace: true });
  };

  const allow = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("unsupported");
      setMessage("Location access is not supported on this device. You can continue without it.");
      return;
    }
    setStatus("asking");
    navigator.geolocation.getCurrentPosition(
      () => {
        setStatus("granted");
        setMessage("Location permission is enabled. Opexnal does not save your coordinates during this step.");
      },
      (error) => {
        setStatus(error.code === error.PERMISSION_DENIED ? "denied" : "unsupported");
        setMessage(error.code === error.PERMISSION_DENIED
          ? "Location access was not granted. You can enable it later in device settings."
          : "Your device could not provide location right now. You can continue without it.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  };

  return (
    <section className="mx-auto flex min-h-[70vh] w-full max-w-md flex-col justify-center px-1 text-center text-[#101b4c]">
      <button type="button" onClick={() => navigate({ to: "/auth/notifications" })} aria-label="Back" className="mb-8 self-start text-[#14213d]">
        <ArrowLeft size={21} />
      </button>
      <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#edf4ff] text-[#075ee8]">
        {status === "granted" ? <CheckCircle2 size={34} /> : <MapPin size={34} />}
      </div>
      <h1 className="mb-2 text-2xl font-bold tracking-tight">Allow Location Access</h1>
      <p className="mb-8 text-sm leading-6 text-[#596783]">Find nearby friends and local content when you choose to use location features.</p>
      {message && <p role="status" className="mb-5 rounded-xl bg-[#f1f6ff] p-3 text-sm text-[#31466d]">{message}</p>}
      <button type="button" onClick={allow} disabled={status === "asking" || status === "granted"} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0787ff] to-[#123bdc] text-sm font-bold text-white shadow-[0_6px_14px_rgba(0,81,220,0.18)] disabled:opacity-60">
        {status === "asking" && <Loader2 size={17} className="animate-spin" />}
        {status === "granted" ? "Location Allowed" : "Allow"}
      </button>
      <button type="button" onClick={finish} className="mt-4 h-12 w-full rounded-full border border-[#dbe4ff] bg-white text-sm font-semibold text-[#14213d]">Skip</button>
      <p className="mt-6 text-xs leading-5 text-[#71809d]">Location is optional. This screen checks device permission only and does not save your coordinates.</p>
      {status === "granted" && <button type="button" onClick={finish} className="mt-3 text-sm font-semibold text-[#075ee8]">Finish</button>}
    </section>
  );
}
