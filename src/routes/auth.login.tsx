import React, { useEffect, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { Loader2, AlertCircle, Eye, EyeOff } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";

const loginSearchSchema = z.object({
  redirect: z.string().optional(),
  identity: z.string().optional(),
});
function safeRedirect(value?: string): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes(String.fromCharCode(92))
  )
    return "/home";
  try {
    const target = new URL(value, "https://opexnal.invalid");
    return target.origin === "https://opexnal.invalid"
      ? target.pathname + target.search + target.hash
      : "/home";
  } catch {
    return "/home";
  }
}

export const Route = createFileRoute("/auth/login")({
  validateSearch: (search: Record<string, unknown>) => loginSearchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Log In — Opexnal" },
      { name: "description", content: "Log in to your Opexnal account." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [identity, setIdentity] = useState(search.identity || "");
  const [savedProfiles, setSavedProfiles] = useState<
    Array<{ username: string; displayName: string }>
  >([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("opexnal_saved_profiles");
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed))
        setSavedProfiles(
          parsed
            .filter((item: unknown): item is { username: string; displayName: string } =>
              Boolean(
                item &&
                typeof item === "object" &&
                "username" in item &&
                typeof item.username === "string" &&
                "displayName" in item &&
                typeof item.displayName === "string",
              ),
            )
            .slice(0, 5),
        );
    } catch {
      setSavedProfiles([]);
    }
  }, []);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [challengeToken, setChallengeToken] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!identity.trim()) {
      setErrorMessage("Enter your username, email or mobile number.");
      return;
    }
    if (!password) {
      setErrorMessage("Enter your password.");
      return;
    }
    setLoading(true);
    try {
      const result = await authClient.signInWithPassword({
        email: identity.trim(),
        password,
      });
      const { data, error } = result;
      if (error) {
        setErrorMessage(error.message);
        toast.error(error.message);
        return;
      }
      if (result.requiresOtp && result.challengeToken) {
        setChallengeToken(result.challengeToken);
        setMaskedEmail(result.maskedEmail || "your registered email");
        setOtpCode("");
        return;
      }
      if (data?.session) {
        toast.success("Logged in successfully.");
        try {
          const current = JSON.parse(localStorage.getItem("opexnal_saved_profiles") || "[]");
          const next = [
            {
              username: data.user.username,
              displayName: data.user.displayName || data.user.username,
            },
            ...current.filter(
              (item: { username?: string }) => item?.username !== data.user.username,
            ),
          ].slice(0, 5);
          localStorage.setItem("opexnal_saved_profiles", JSON.stringify(next));
        } catch {
          /* Saved shortcuts never block sign-in. */
        }
        const onboardingKey = "opexnal_onboarding_done:" + data.user.id;
        const onboardingDone = localStorage.getItem(onboardingKey) === "1";
        if (!data.user.avatarUrl && !onboardingDone) {
          navigate({ to: "/auth/add-photo", replace: true });
        } else {
          navigate({ to: safeRedirect(search.redirect), replace: true });
        }
      } else {
        const message = "Sign in could not be completed. Please try again.";
        setErrorMessage(message);
        toast.error(message);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Authentication error";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const verifyNewDevice = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!/^\d{6}$/.test(otpCode)) {
      setErrorMessage("Enter the 6-digit Opex code.");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await authClient.verifyNewDeviceLogin(challengeToken, otpCode);
      if (error || !data?.session) throw error || new Error("Device verification failed.");
      toast.success("Device verified. Logged in successfully.");
      const onboardingKey = "opexnal_onboarding_done:" + data.user.id;
      if (!data.user.avatarUrl && localStorage.getItem(onboardingKey) !== "1")
        navigate({ to: "/auth/add-photo", replace: true });
      else navigate({ to: safeRedirect(search.redirect), replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Verification failed.";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col pt-[clamp(3.5rem,12vh,7rem)]">
      {errorMessage && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {challengeToken ? (
        <form onSubmit={(event) => void verifyNewDevice(event)} className="space-y-4">
          <div className="rounded-xl border border-[#dbe7ff] bg-[#f5f8ff] p-4 text-sm text-[#243b70]">
            We sent a 6-digit Opex security code to {maskedEmail}. Enter it to approve this new
            device.
          </div>
          <input
            id="login-device-otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]{6}"
            placeholder="Enter 6-digit code"
            aria-label="Opex security code"
            value={otpCode}
            onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            disabled={loading}
            required
            className="h-[58px] w-full rounded-[16px] border border-[#dbdbdb] bg-white px-4 text-center text-xl tracking-[0.4em] text-[#262626] outline-none focus:border-[#0866ff]"
          />
          <button
            type="submit"
            disabled={loading || otpCode.length !== 6}
            className="flex h-[48px] w-full items-center justify-center rounded-full bg-[#0866ff] text-[16px] font-semibold text-white disabled:opacity-60"
          >
            {loading ? "Verifying…" : "Verify and log in"}
          </button>
          <button
            type="button"
            onClick={() => {
              setChallengeToken("");
              setOtpCode("");
              setErrorMessage(null);
            }}
            className="w-full text-sm text-[#0866ff]"
          >
            Back to login
          </button>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <input
              id="login-identity-input"
              type="text"
              placeholder="Username, email or mobile number"
              aria-label="Username, email or mobile number"
              autoComplete="username"
              autoCapitalize="none"
              value={identity}
              onChange={(e) => setIdentity(e.target.value)}
              disabled={loading}
              required
              className="h-[58px] w-full min-w-0 rounded-[16px] border border-[#dbdbdb] bg-white px-4 text-[16px] text-[#262626] placeholder:text-[#737373] outline-none transition-colors focus:border-[#0866ff] disabled:opacity-60"
            />
          </div>
          <div className="relative">
            <input
              id="login-password-input"
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              aria-label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              required
              className="h-[58px] w-full min-w-0 rounded-[16px] border border-[#dbdbdb] bg-white px-4 pr-14 text-[16px] text-[#262626] placeholder:text-[#73738a] outline-none transition-colors focus:border-[#0866ff] disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-4 inline-flex items-center justify-center text-[#737373]"
            >
              {showPassword ? <EyeOff size={24} /> : <Eye size={28} />}
            </button>
          </div>
          <button
            id="login-submit-button"
            type="submit"
            disabled={loading}
            className="mt-1 flex h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#0866ff] text-[16px] font-semibold text-white transition-colors hover:bg-[#005ce6] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-5 w-5 animate-spin" />}
            {loading ? "Logging in…" : "Log in"}
          </button>
        </form>
      )}

      {!challengeToken && (
        <div className="mt-8 text-center">
          <Link
            to="/auth/forgot-password"
            className="text-[16px] font-medium text-[#262626] hover:underline"
          >
            Forgot password?
          </Link>
        </div>
      )}

      {!challengeToken && (
        <div className="mt-auto pt-12">
          <Link
            to="/auth/signup"
            search={{ redirect: safeRedirect(search.redirect) }}
            className="flex h-[48px] w-full items-center justify-center rounded-full border border-[#0866ff] text-[16px] font-semibold text-[#0866ff] transition-colors hover:bg-blue-50"
          >
            Create new account
          </Link>
          {savedProfiles.length > 0 && (
            <Link
              to="/auth/accounts"
              className="mt-4 block text-center text-sm font-medium text-[#0866ff]"
            >
              Switch accounts
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
