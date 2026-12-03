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
    <div className="w-full">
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
            className="pointer-events-none absolute left-5 top-1/2 h-6 w-6 -translate-y-1/2 text-[#555b78]"
            aria-hidden="true"
          />
          <input
            id="login-identity-input"
            type="text"
            placeholder="Username, email or mobile"
            aria-label="Username, email or mobile number"
            autoComplete="username"
            autoCapitalize="none"
            value={identity}
            onChange={(e) => setIdentity(e.target.value)}
            disabled={loading}
            required
            className="h-[62px] w-full min-w-0 rounded-[24px] border-2 border-[#e1e1e5] bg-white pl-[64px] pr-3 text-[16px] text-[#262626] placeholder:text-[#73738a] outline-none transition-colors focus:border-[#0866ff] disabled:opacity-60"
          />
        </div>
        <div className="relative">
          <LockKeyhole
            className="pointer-events-none absolute left-5 top-1/2 h-7 w-7 -translate-y-1/2 text-[#555b78]"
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
            className="h-[62px] w-full min-w-0 rounded-[24px] border-2 border-[#e1e1e5] bg-white pl-[64px] pr-14 text-[16px] text-[#262626] placeholder:text-[#73738a] outline-none transition-colors focus:border-[#0866ff] disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-5 inline-flex items-center justify-center text-[#555b78]"
          >
            {showPassword ? <EyeOff size={24} /> : <Eye size={28} />}
          </button>
        </div>
        <button
          id="login-submit-button"
          type="submit"
          disabled={loading}
          className="mt-2 flex h-[60px] w-full items-center justify-center gap-2 rounded-full bg-[#0866ff] text-[18px] font-semibold text-white transition-colors hover:bg-[#005ce6] disabled:opacity-60"
        >
          {loading && <Loader2 className="h-5 w-5 animate-spin" />}
          {loading ? "Logging in…" : "Log in"}
        </button>
      </form>

      <div className="mt-7 text-center">
        <Link
          to="/auth/forgot-password"
          className="text-[19px] font-semibold text-[#0866ff] hover:underline"
        >
          Forgot password?
        </Link>
      </div>

      <div className="mt-20">
        <Link
          to="/auth/signup"
          search={{ redirect: safeRedirect(search.redirect) }}
          className="flex h-[60px] w-full items-center justify-center rounded-full border-2 border-[#0866ff] text-[18px] font-semibold text-[#0866ff] transition-colors hover:bg-blue-50"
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
