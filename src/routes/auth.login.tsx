import React, { useEffect, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { Loader2, AlertCircle, Eye, EyeOff, UserRound, LockKeyhole } from "lucide-react";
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
      const { data, error } = await authClient.signInWithPassword({
        email: identity.trim(),
        password,
      });
      if (error) {
        setErrorMessage(error.message);
        toast.error(error.message);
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

  return (
    <div className="flex h-full w-full flex-col pt-[clamp(1.5rem,5vh,3rem)]">
      <div className="mb-8 flex flex-col items-center text-center">
        <img
          src="/branding/opexnal-official.webp"
          alt="Opexnal logo"
          className="mb-3 h-12 w-12 object-contain"
        />
        <h1 className="text-[29px] font-extrabold leading-tight tracking-[-0.04em] text-[#101b4c]">
          Log in
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#24345f]">Welcome back!</p>
      </div>
      {errorMessage && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="relative">
          <UserRound
            className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#17254f]"
            aria-hidden="true"
          />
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
            className="h-[50px] w-full min-w-0 rounded-[14px] border border-[#dbe4ff] bg-white/90 pl-11 pr-4 text-[14px] text-[#17254f] placeholder:text-[#65718e] outline-none transition-colors focus:border-[#0866ff] disabled:opacity-60"
          />
        </div>
        <div className="relative">
          <LockKeyhole
            className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#17254f]"
            aria-hidden="true"
          />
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
            className="h-[50px] w-full min-w-0 rounded-[14px] border border-[#dbe4ff] bg-white/90 pl-11 pr-14 text-[14px] text-[#17254f] placeholder:text-[#65718e] outline-none transition-colors focus:border-[#0866ff] disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-4 inline-flex items-center justify-center text-[#737373]"
          >
            {showPassword ? <EyeOff size={21} /> : <Eye size={21} />}
          </button>
        </div>
        <div className="flex justify-end pt-0.5">
          <Link
            to="/auth/forgot-password"
            className="text-[13px] font-semibold text-[#1459e8] hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <button
          id="login-submit-button"
          type="submit"
          disabled={loading}
          className="mt-1 flex h-[48px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0787ff] to-[#123bdc] text-[15px] font-bold text-white shadow-[0_6px_14px_rgba(0,81,220,0.18)] transition-colors hover:brightness-105 disabled:opacity-60"
        >
          {loading && <Loader2 className="h-5 w-5 animate-spin" />}
          {loading ? "Logging in…" : "Log in"}
        </button>
      </form>

      <div className="mt-auto pt-8">
        <div className="mb-3 flex items-center gap-3 text-[12px] font-medium text-[#7c86a1]">
          <span className="h-px flex-1 bg-[#e2e9f7]" />
          <span>or</span>
          <span className="h-px flex-1 bg-[#e2e9f7]" />
        </div>
        <Link
          to="/auth/signup"
          search={{ redirect: safeRedirect(search.redirect) }}
          className="flex h-[48px] w-full items-center justify-center rounded-full border border-[#b9d0ff] bg-white/80 text-[15px] font-bold text-[#101b4c] transition-colors hover:bg-blue-50"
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
    </div>
  );
}
