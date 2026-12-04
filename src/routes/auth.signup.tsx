import React, { useRef, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { Loader2, AlertCircle, CheckCircle2, XCircle, ArrowLeft, ArrowRight } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { useLocale } from "@/components/opexnal/locale-provider";
import { apiUrl } from "@/lib/api-client";
import { evaluatePasswordStrength, type PasswordEvaluation } from "@/lib/account-security";

const signupSearchSchema = z.object({ redirect: z.string().optional() });
type SignupStep = "email" | "name" | "username" | "birthday" | "password" | "terms" | "welcome";

export const Route = createFileRoute("/auth/signup")({
  validateSearch: (search: Record<string, unknown>) => signupSearchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Create Account — Opexnal" },
      { name: "description", content: "Create your Opexnal account." },
    ],
  }),
  component: SignupPage,
});

function SignupPage() {
  const { t } = useLocale();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [step, setStep] = useState<SignupStep>("email");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [birthday, setBirthday] = useState("");
  const [password, setPassword] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "checking" | "available" | "taken">(
    "idle",
  );
  const [usernameSuggestions, setUsernameSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const usernameCheckSequence = useRef(0);
  const passwordEval: PasswordEvaluation = evaluatePasswordStrength(password, username);

  const fetchUsernameAvailability = async (value: string): Promise<boolean | null> => {
    try {
      const response = await fetch(
        apiUrl(`/api/v1/auth/username-availability?username=${encodeURIComponent(value)}`),
        { cache: "no-store", headers: { Accept: "application/json" } },
      );
      if (
        !(response.headers.get("content-type") || "").toLowerCase().includes("application/json")
      ) {
        return null;
      }
      const payload = (await response.json().catch(() => null)) as {
        available?: boolean;
        data?: { available?: boolean };
        error?: string;
        message?: string;
      } | null;
      if (!response.ok) {
        setErrorMessage(
          payload?.error ||
            payload?.message ||
            `Username service returned HTTP ${response.status}. Check OPEXNAL_API_URL and the first-party API deployment.`,
        );
        return null;
      }
      if (!payload) return null;
      if (typeof payload.available === "boolean") return payload.available;
      if (typeof payload.data?.available === "boolean") return payload.data.available;
      return null;
    } catch {
      return null;
    }
  };

  const checkUsername = async (value: string) => {
    const clean = value.toLowerCase().replace(/[^a-z0-9_.]/g, "");
    setUsername(clean);
    const sequence = ++usernameCheckSequence.current;
    setErrorMessage(null);
    setUsernameSuggestions([]);
    if (clean.length < 3) {
      setUsernameStatus("idle");
      return;
    }
    setUsernameStatus("checking");
    const available = await fetchUsernameAvailability(clean);
    if (sequence !== usernameCheckSequence.current) return;
    if (available === null) {
      setUsernameStatus("idle");
      setErrorMessage(
        (current) =>
          current ||
          "Opexnal username service did not return a valid JSON availability result. Please retry or check the API deployment.",
      );
      return;
    }
    setUsernameStatus(available ? "available" : "taken");
    if (!available) {
      const candidates = [clean + "_", clean + ".official", clean + "2026", "the_" + clean].filter(
        (candidate) => candidate.length <= 30 && candidate !== clean,
      );
      const results = await Promise.all(
        candidates.map(async (candidate) => ({
          username: candidate,
          available: await fetchUsernameAvailability(candidate),
        })),
      );
      if (sequence === usernameCheckSequence.current) {
        setUsernameSuggestions(
          results.filter((item) => item.available === true).map((item) => item.username),
        );
      }
    }
  };

  const validateStep = () => {
    setErrorMessage(null);
    if (step === "email") {
      const value = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        setErrorMessage(t("emailInvalid"));
        return false;
      }
      setEmail(value);
      return true;
    }
    if (step === "name") {
      if (!fullName.trim()) {
        setErrorMessage(t("signupFullName"));
        return false;
      }
      return true;
    }
    if (step === "username") {
      if (username.length < 3) {
        setErrorMessage(t("signupUsernameTaken"));
        return false;
      }
      if (usernameStatus !== "available") {
        setErrorMessage(
          usernameStatus === "taken"
            ? t("signupUsernameTaken")
            : "Wait for the username check to finish.",
        );
        return false;
      }
      return true;
    }
    if (step === "birthday") {
      if (!birthday) {
        setErrorMessage(t("signupBirthdayTitle"));
        return false;
      }
      const dateParts = birthday.split("-");
      if (dateParts.length !== 3 || dateParts.some((part) => !/^\\d+$/.test(part))) {
        setErrorMessage(t("signupBirthdayTitle"));
        return false;
      }
      const year = Number(dateParts[0]);
      const month = Number(dateParts[1]);
      const day = Number(dateParts[2]);
      const date = new Date(Date.UTC(year, month - 1, day));
      if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
      ) {
        setErrorMessage("Enter a valid date.");
        return false;
      }
      const now = new Date();
      let age = now.getFullYear() - year;
      if (now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day))
        age--;
      if (age < 13) {
        setErrorMessage(t("signupBirthdayTitle"));
        return false;
      }
      return true;
    }
    if (step === "password") {
      if (!passwordEval.isValid) {
        setErrorMessage(passwordEval.errors[0] || t("signupPasswordDescription"));
        return false;
      }
      return true;
    }
    if (step === "terms") {
      if (!agreeTerms) {
        setErrorMessage(t("signupTermsDescription"));
        return false;
      }
      return true;
    }
    return true;
  };

  const steps: SignupStep[] = ["email", "name", "username", "birthday", "password", "terms"];
  const goNext = async () => {
    if (!validateStep()) return;
    if (step === "terms") {
      await createAccount();
      return;
    }
    const index = steps.indexOf(step);
    const nextStep = steps[index + 1];
    if (nextStep) setStep(nextStep);
  };
  const goBack = () => {
    setErrorMessage(null);
    const index = steps.indexOf(step);
    const previousStep = steps[index - 1];
    if (previousStep) setStep(previousStep);
    else navigate({ to: "/auth/login", search: { redirect: search.redirect } });
  };

  const createAccount = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const { data, error } = await authClient.signUp({
        email,
        password,
        dateOfBirth: birthday,
        options: { data: { username: username.trim(), full_name: fullName.trim() } },
      });
      if (error) {
        setErrorMessage(error.message);
        toast.error(error.message);
        return;
      }
      if (data?.emailVerificationRequired) {
        setStep("welcome");
        toast.success(t("signupEmailSent"));
      } else {
        setErrorMessage(t("signupServerVerifyError"));
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t("signupRegistrationFailed");
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const verifyEmailCode = async () => {
    if (!/^\d{6}$/.test(verificationCode)) {
      setErrorMessage(t("signupCodeLabel"));
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const response = await fetch(apiUrl("/api/v1/auth/verify-signup-otp"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: verificationCode }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.success)
        throw new Error(payload.error || t("signupVerifyError"));
      setEmailVerified(true);
      toast.success(t("signupVerifySuccess"));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Verification failed.";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };
  const resendEmailCode = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const response = await fetch(apiUrl("/api/v1/auth/resend-signup-otp"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        error?: string;
      };
      if (!response.ok || !payload.success)
        throw new Error(payload.error || t("signupResendError"));
      setVerificationCode("");
      toast.success(
        payload.message || t("signupResendSuccess"),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not resend the code.";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };
  const titles: Record<SignupStep, string> = {
    email: t("signupEmailTitle"),
    name: t("signupNameTitle"),
    username: t("signupUsernameTitle"),
    birthday: t("signupBirthdayTitle"),
    password: t("signupPasswordTitle"),
    terms: t("signupTermsTitle"),
    welcome: t("checkEmail"),
  };
  const descriptions: Record<SignupStep, string> = {
    email: t("signupEmailDescription"),
    name: t("signupNameDescription"),
    username: t("signupUsernameDescription"),
    birthday: t("signupBirthdayDescription"),
    password: t("signupPasswordDescription"),
    terms: t("signupTermsDescription"),
    welcome: t("signupWelcomeDescription"),
  };

  return (
    <div className="w-full">
      <div className="mb-7">
        {step !== "welcome" && (
          <button
            type="button"
            onClick={goBack}
            aria-label={t("signupBack")}
            className="inline-flex h-9 w-9 items-center justify-center text-[#262626]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
      </div>
      <header className="mb-8 space-y-2">
        <h1 className="text-[26px] font-semibold tracking-tight text-[#262626]">{titles[step]}</h1>
        <p className="text-[15px] leading-6 text-[#737373]">{descriptions[step]}</p>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {step === "welcome" ? (
        <div className="space-y-5">
          {emailVerified ? (
            <>
              <div className="flex justify-center">
                <CheckCircle2 className="h-14 w-14 text-emerald-600" />
              </div>
              <button
                type="button"
                onClick={() =>
                  navigate({
                    to: "/auth/login",
                    search: { redirect: search.redirect },
                    replace: true,
                  })
                }
                className="h-[52px] w-full rounded-full bg-[#0866ff] text-base font-semibold text-white hover:bg-[#005ce6]"
              >
                {t("signupContinueLogin")}
              </button>
            </>
          ) : (
            <>
              <input
                autoFocus
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder={t("signupCodePlaceholder")}
                aria-label={t("signupCodeLabel")}
                value={verificationCode}
                onChange={(event) =>
                  setVerificationCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
                disabled={loading}
                className="h-[58px] w-full rounded-[16px] border border-[#dbdbdb] bg-white px-5 text-center text-2xl tracking-[0.45em] text-[#262626] outline-none focus:border-[#0866ff]"
              />
              <button
                type="button"
                onClick={() => void verifyEmailCode()}
                disabled={loading || verificationCode.length !== 6}
                className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#0866ff] text-base font-semibold text-white hover:bg-[#005ce6] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />} {t("signupVerifyCode")}
              </button>
              <button
                type="button"
                onClick={() => void resendEmailCode()}
                disabled={loading}
                className="w-full text-center text-sm font-semibold text-[#0866ff] disabled:opacity-50"
              >
                {t("signupResendCode")}
              </button>
            </>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void goNext();
          }}
          className="space-y-4"
        >
          {step === "email" && (
            <input
              autoFocus
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              placeholder={t("signupEmailPlaceholder")}
              aria-label={t("signupEmailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
              className="h-[58px] w-full rounded-[16px] border border-[#dbdbdb] bg-white px-5 text-base text-[#262626] placeholder:text-[#737373] outline-none focus:border-[#0866ff]"
            />
          )}
          {step === "name" && (
            <input
              autoFocus
              type="text"
              autoComplete="name"
              placeholder={t("signupFullName")}
              aria-label={t("signupFullName")}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={loading}
              required
              className="h-[58px] w-full rounded-[16px] border border-[#dbdbdb] bg-white px-5 text-base text-[#262626] placeholder:text-[#737373] outline-none focus:border-[#0866ff]"
            />
          )}
          {step === "username" && (
            <>
              <div className="relative">
                <input
                  autoFocus
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder={t("signupUsername")}
                  aria-label={t("signupUsername")}
                  value={username}
                  onChange={(e) => void checkUsername(e.target.value)}
                  disabled={loading}
                  required
                  className="h-[58px] w-full rounded-[16px] border border-[#dbdbdb] bg-white px-5 pr-12 text-base text-[#262626] placeholder:text-[#737373] outline-none focus:border-[#0866ff]"
                />
                <span className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
                  {usernameStatus === "checking" && (
                    <Loader2 className="h-5 w-5 animate-spin text-[#737373]" />
                  )}
                  {usernameStatus === "available" && (
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  )}
                  {usernameStatus === "taken" && <XCircle className="h-5 w-5 text-red-600" />}
                  {username.length > 0 && (
                    <button
                      type="button"
                      aria-label={t("signupClearUsername")}
                      onClick={() => void checkUsername("")}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[#737373] hover:bg-[#f2f2f2]"
                    >
                      <XCircle className="h-4 w-4" />
                    </button>
                  )}
                </span>
              </div>
              {usernameStatus === "available" && (
                <p className="text-sm text-emerald-700">{t("signupUsernameAvailable")}</p>
              )}
              {usernameStatus === "taken" && (
                <p className="text-sm text-red-600">{t("signupUsernameTaken")}</p>
              )}
              {usernameSuggestions.length > 0 && (
                <div className="space-y-2" aria-label={t("signupSuggestions")}>
                  <p className="text-sm font-medium text-[#525252]">{t("signupSuggestions")}</p>
                  <div className="flex flex-wrap gap-2">
                    {usernameSuggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => void checkUsername(suggestion)}
                        className="rounded-full border border-[#dbeafe] bg-blue-50 px-3 py-2 text-sm font-medium text-[#0866ff] hover:bg-blue-100"
                      >
                        @{suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          {step === "birthday" && (
            <input
              autoFocus
              type="date"
              aria-label={t("dateOfBirth")}
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              disabled={loading}
              required
              className="h-[58px] w-full rounded-[16px] border border-[#dbdbdb] bg-white px-5 text-base text-[#262626] outline-none focus:border-[#0866ff]"
            />
          )}
          {step === "password" && (
            <>
              <input
                autoFocus
                type="password"
                autoComplete="new-password"
                placeholder={t("signupPassword")}
                aria-label={t("signupPassword")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                required
                className="h-[58px] w-full rounded-[16px] border border-[#dbdbdb] bg-white px-5 text-base text-[#262626] placeholder:text-[#737373] outline-none focus:border-[#0866ff]"
              />
              {password.length > 0 && (
                <p className="text-sm text-[#737373]">{t("signupPasswordStrength")} {passwordEval.label}</p>
              )}
            </>
          )}
          {step === "terms" && (
            <label className="flex items-start gap-3 text-sm leading-6 text-[#525252]">
              <input
                type="checkbox"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#0866ff]"
              />
              <span>
                {t("signupAgreeTerms")}{" "}
                <Link to="/help" className="text-[#0866ff]">
                  {t("signupTermsOfService")}
                </Link>{" "}
                and{" "}
                <Link to="/help" className="text-[#0866ff]">
                  {t("signupPrivacyPolicy")}
                </Link>
                .
              </span>
            </label>
          )}
          <button
            type="submit"
            disabled={loading || (step === "username" && usernameStatus === "checking")}
            className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#0866ff] text-base font-semibold text-white hover:bg-[#005ce6] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {step === "terms" ? t("signupCreate") : t("signupNext")}
            {!loading && step !== "terms" && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>
      )}
      {step !== "welcome" && (
        <p className="mt-8 text-center text-sm text-[#737373]">
          {t("signupAlreadyAccount")}{" "}
          <Link
            to="/auth/login"
            search={{ redirect: search.redirect }}
            className="font-semibold text-[#0866ff]"
          >
            {t("logIn")}
          </Link>
        </p>
      )}
    </div>
  );
}
