import React, { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { Loader2, AlertCircle, CheckCircle2, XCircle, ArrowLeft, ArrowRight } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { apiUrl } from "@/lib/api-client";
import { evaluatePasswordStrength, type PasswordEvaluation } from "@/lib/account-security";

const signupSearchSchema = z.object({ redirect: z.string().optional() });
type SignupStep =
  | "email"
  | "phone"
  | "purpose"
  | "name"
  | "username"
  | "birthday"
  | "password"
  | "terms"
  | "welcome";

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
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [step, setStep] = useState<SignupStep>("email");
  const [accountPurpose, setAccountPurpose] = useState<"personal" | "business" | "creator" | null>(
    null,
  );
  const [privateAccount, setPrivateAccount] = useState(false);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [birthday, setBirthday] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
      const responseText = await response.text();
      let parsed: unknown = null;
      try {
        parsed = responseText ? JSON.parse(responseText) : null;
      } catch {
        parsed = null;
      }
      const payload = parsed as {
        available?: boolean;
        data?: { available?: boolean };
        error?: string;
        message?: string;
      } | null;
      if (!response.ok) {
        setErrorMessage(
          payload?.error || payload?.message || "Username check failed. Please retry in a moment.",
        );
        return null;
      }
      if (!payload || typeof payload !== "object") {
        setErrorMessage("Opexnal API returned an unreadable username result. Please retry.");
        return null;
      }
      if (typeof payload.available === "boolean") return payload.available;
      if (typeof payload.data?.available === "boolean") return payload.data.available;
      return null;
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? `Could not reach Opexnal username service: ${error.message}`
          : "Could not reach Opexnal username service. Check your connection and try again.",
      );
      return null;
    }
  };

  const checkUsername = (value: string) => {
    const clean = value
      .toLowerCase()
      .replace(/[^a-z0-9_.]/g, "")
      .slice(0, 30);
    usernameCheckSequence.current += 1;
    setUsername(clean);
    setUsernameStatus("idle");
    setErrorMessage(null);
    setUsernameSuggestions([]);
  };

  // Debounce checks so each keystroke does not consume the per-IP API quota.
  useEffect(() => {
    if (step !== "username" || username.length < 3) {
      setUsernameStatus("idle");
      return;
    }
    const sequence = ++usernameCheckSequence.current;
    setUsernameStatus("checking");
    const timer = window.setTimeout(async () => {
      const available = await fetchUsernameAvailability(username);
      if (sequence === usernameCheckSequence.current) {
        setUsernameStatus(available === null ? "idle" : available ? "available" : "taken");
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [step, username]);

  const validateStep = () => {
    setErrorMessage(null);
    if (step === "email") {
      const value = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        setErrorMessage("Enter a valid email address.");
        return false;
      }
      setEmail(value);
      return true;
    }
    if (step === "phone") {
      const digits = phone.replace(/[\s()-]/g, "");
      if (!/^\+?[1-9]\d{7,14}$/.test(digits)) {
        setErrorMessage("Enter a valid phone number with country code, e.g. +919876543210.");
        return false;
      }
      setPhone(digits);
      return true;
    }
    if (step === "purpose") return true;
    if (step === "name") {
      if (!fullName.trim()) {
        setErrorMessage("Enter your name.");
        return false;
      }
      return true;
    }
    if (step === "username") {
      if (username.length < 3) {
        setErrorMessage("Username must be at least 3 characters.");
        return false;
      }
      if (usernameStatus !== "available") {
        setErrorMessage(
          usernameStatus === "taken"
            ? "This username is not available."
            : "Wait for the username check to finish.",
        );
        return false;
      }
      return true;
    }
    if (step === "birthday") {
      if (!birthday) {
        setErrorMessage("Enter your date of birth.");
        return false;
      }
      const dateParts = birthday.split("-");
      if (dateParts.length !== 3 || dateParts.some((part) => !/^\d+$/.test(part))) {
        setErrorMessage("Enter a valid date.");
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
      let age = now.getUTCFullYear() - year;
      if (
        now.getUTCMonth() + 1 < month ||
        (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)
      )
        age--;
      if (age < 13) {
        setErrorMessage("You must be at least 13 years old to create an Opexnal account.");
        return false;
      }
      return true;
    }
    if (step === "password") {
      if (password.length > 128) {
        setErrorMessage("Password must be 128 characters or fewer.");
        return false;
      }
      return true;
    }
    if (step === "terms") {
      if (!agreeTerms) {
        setErrorMessage("Agree to the Terms of Service and Privacy Policy to continue.");
        return false;
      }
      return true;
    }
    return true;
  };

  const steps: SignupStep[] = [
    "email",
    "phone",
    "purpose",
    "name",
    "username",
    "birthday",
    "password",
    "terms",
  ];
  const goNext = async () => {
    if (!validateStep()) return;
    if (step === "password" && password.length === 0) {
      const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*-_+";
      const randomValues = new Uint32Array(24);
      crypto.getRandomValues(randomValues);
      const generatedPassword = Array.from(
        randomValues,
        (value) => alphabet[value % alphabet.length],
      ).join("");
      setPassword(generatedPassword);
      setShowPassword(true);
      setErrorMessage(
        "A strong 24-character password was generated and shown below. Save it in your password manager, then continue.",
      );
      return;
    }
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
        phone,
        dateOfBirth: birthday,
        options: {
          data: {
            username: username.trim(),
            full_name: fullName.trim(),
            account_purpose: accountPurpose ?? "personal",
            is_private: privateAccount,
          },
        },
      });
      if (error) {
        setErrorMessage(error.message);
        toast.error(error.message);
        return;
      }
      if (data?.emailVerificationRequired && data.phoneVerificationRequired) {
        setStep("welcome");
        toast.success("Account created. Enter the verification code sent to your email.");
      } else {
        setErrorMessage(
          "The server did not confirm both email and phone verification setup. Please try again later.",
        );
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Registration failed";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const verifyEmailCode = async () => {
    if (!/^\d{6}$/.test(verificationCode)) {
      setErrorMessage("Enter the 6-digit code sent to your email.");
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
        throw new Error(payload.error || "Verification failed.");
      setEmailVerified(true);
      toast.success("Email verified successfully.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Verification failed.";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };
  const verifyPhoneCode = async () => {
    if (!/^\d{6}$/.test(phoneCode)) {
      setErrorMessage("Enter the 6-digit SMS code.");
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const response = await fetch(apiUrl("/api/v1/auth/phone-otp/verify"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code: phoneCode }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.success)
        throw new Error(payload.error || "Phone verification failed.");
      setPhoneVerified(true);
      toast.success("Phone number verified successfully.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Phone verification failed.";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };
  const resendPhoneCode = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const response = await fetch(apiUrl("/api/v1/auth/phone-otp/resend"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!response.ok || !payload.success)
        throw new Error(payload.error || "Could not resend SMS code.");
      setPhoneCode("");
      toast.success(payload.message || "If eligible, a new SMS code will be queued.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not resend SMS code.";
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
        throw new Error(payload.error || "Could not resend the code.");
      setVerificationCode("");
      toast.success(
        payload.message || "If your account is awaiting verification, a new code will be sent.",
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
    email: "Enter your email",
    phone: "Verify your phone number",
    purpose: "What’s Your Purpose?",
    name: "What's your name?",
    username: "Create a username",
    birthday: "What's your date of birth?",
    password: "Create a password",
    terms: "Agree to the terms",
    welcome: "Check your email",
  };
  const descriptions: Record<SignupStep, string> = {
    email: "You'll use this to log in and receive updates.",
    phone: "A one-time code will be sent to this number through the paired Opexnal SIM phone.",
    name: "Add the name people know you by.",
    username: "Choose a username. You can change it later.",
    birthday: "This won't be part of your public profile.",
    password:
      "Choose any password you can remember, or leave it empty and Continue to generate a strong one.",
    terms: "Review and accept Opexnal's policies to create your account.",
    purpose: "Choose Personal, Business or Creator. Skip to keep your account private.",
    welcome: "Enter the 6-digit code sent to your email. The code expires in 5 minutes.",
  };

  return (
    <div className="w-full">
      <div className="mb-7">
        {step !== "welcome" && (
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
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
          {emailVerified && phoneVerified ? (
            <>
              <div className="flex justify-center">
                <CheckCircle2 className="h-14 w-14 text-emerald-600" />
              </div>
              <p className="text-center text-sm text-[#737373]">Email and phone number verified.</p>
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
                Continue to Log In
              </button>
            </>
          ) : (
            <>
              {!emailVerified ? (
                <>
                  <p className="text-sm text-[#737373]">Email code sent to {email}</p>
                  <input
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="Email 6-digit code"
                    aria-label="Email verification code"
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
                    className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#0866ff] text-base font-semibold text-white disabled:opacity-60"
                  >
                    Verify email
                  </button>
                  <button
                    type="button"
                    onClick={() => void resendEmailCode()}
                    disabled={loading}
                    className="w-full text-center text-sm font-semibold text-[#0866ff] disabled:opacity-50"
                  >
                    Resend email code
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm text-[#737373]">
                    SMS code sent to {phone}. Keep the paired Opexnal Android bridge online.
                  </p>
                  <input
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="SMS 6-digit code"
                    aria-label="Phone verification code"
                    value={phoneCode}
                    onChange={(event) =>
                      setPhoneCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    disabled={loading}
                    className="h-[58px] w-full rounded-[16px] border border-[#dbdbdb] bg-white px-5 text-center text-2xl tracking-[0.45em] text-[#262626] outline-none focus:border-[#0866ff]"
                  />
                  <button
                    type="button"
                    onClick={() => void verifyPhoneCode()}
                    disabled={loading || phoneCode.length !== 6}
                    className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#0866ff] text-base font-semibold text-white disabled:opacity-60"
                  >
                    Verify phone
                  </button>
                  <button
                    type="button"
                    onClick={() => void resendPhoneCode()}
                    disabled={loading}
                    className="w-full text-center text-sm font-semibold text-[#0866ff] disabled:opacity-50"
                  >
                    Resend SMS code
                  </button>
                </>
              )}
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
          {step === "purpose" && (
            <div className="space-y-3">
              {(["personal", "business", "creator"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setAccountPurpose(value)}
                  aria-pressed={accountPurpose === value}
                  className={
                    accountPurpose === value
                      ? "h-14 w-full rounded-2xl border border-[#0866ff] bg-blue-50 font-semibold capitalize text-[#14213d]"
                      : "h-14 w-full rounded-2xl border border-[#dbeafe] bg-white font-semibold capitalize text-[#14213d]"
                  }
                >
                  {value}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setAccountPurpose(null);
                  setPrivateAccount(true);
                  setStep("name");
                }}
                className="h-11 w-full rounded-full border border-[#cfe0ff] bg-white font-semibold text-[#14213d]"
              >
                Skip
              </button>
            </div>
          )}
          {step === "phone" && (
            <input
              autoFocus
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+91 98765 43210"
              aria-label="Phone number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={loading}
              required
              className="h-[58px] w-full rounded-[16px] border border-[#dbdbdb] bg-white px-5 text-base text-[#262626] placeholder:text-[#737373] outline-none focus:border-[#0866ff]"
            />
          )}
          {step === "email" && (
            <input
              autoFocus
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              placeholder="Email address"
              aria-label="Email address"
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
              placeholder="Full name"
              aria-label="Full name"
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
                  placeholder="Username"
                  aria-label="Username"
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
                      aria-label="Clear username"
                      onClick={() => void checkUsername("")}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[#737373] hover:bg-[#f2f2f2]"
                    >
                      <XCircle className="h-4 w-4" />
                    </button>
                  )}
                </span>
              </div>
              {usernameStatus === "available" && (
                <p className="text-sm text-emerald-700">Username available</p>
              )}
              {usernameStatus === "taken" && (
                <p className="text-sm text-red-600">The username {username} is not available.</p>
              )}
              {usernameSuggestions.length > 0 && (
                <div className="space-y-2" aria-label="Available username suggestions">
                  <p className="text-sm font-medium text-[#525252]">Available suggestions</p>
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
              aria-label="Date of birth"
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
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Password"
                aria-label="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                maxLength={128}
                className="h-[58px] w-full rounded-[16px] border border-[#dbdbdb] bg-white px-5 text-base text-[#262626] placeholder:text-[#737373] outline-none focus:border-[#0866ff]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                className="text-sm font-medium text-[#0866ff]"
              >
                {showPassword ? "Hide password" : "Show password"}
              </button>
              {password.length > 0 && (
                <p className="text-sm text-[#737373]">Password strength: {passwordEval.label}</p>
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
                I agree to Opexnal's{" "}
                <Link to="/help" className="text-[#0866ff]">
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link to="/help" className="text-[#0866ff]">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>
          )}
          <button
            type="submit"
            disabled={
              loading ||
              (step === "username" && usernameStatus === "checking") ||
              (step === "purpose" && !accountPurpose)
            }
            className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#0866ff] text-base font-semibold text-white hover:bg-[#005ce6] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {step === "terms" ? "Create account" : "Next"}
            {!loading && step !== "terms" && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>
      )}
      {step !== "welcome" && (
        <p className="mt-8 text-center text-sm text-[#737373]">
          Already have an account?{" "}
          <Link
            to="/auth/login"
            search={{ redirect: search.redirect }}
            className="font-semibold text-[#0866ff]"
          >
            Log in
          </Link>
        </p>
      )}
    </div>
  );
}
