import React, { useState, useEffect } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import {
  User,
  KeyRound,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api-client";

export const Route = createFileRoute("/auth/forgot-password")({
  head: () => ({
    meta: [
      { title: "Forgot Password — Opexnal" },
      {
        name: "description",
        content: "Recover your Opexnal account password safely and securely.",
      },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [identity, setIdentity] = useState("");
  const [loading, setLoading] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [cooldown, setCooldown] = useState(60);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!codeSent || cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown, codeSent]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const target = identity.trim();
    if (!target) {
      setErrorMessage("Please enter the email address associated with your account.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(apiUrl("/api/v1/auth/password-reset/request"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: target }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Failed to send reset instructions");
        toast.error(data.error || "Failed to send reset instructions");
        return;
      }
      setCodeSent(true);
      setCooldown(60);
      toast.success(
        data.message || "If an account exists for that email, reset instructions will be sent.",
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to send reset instructions";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full">
      <div className="mb-4">
        <Link
          to="/auth/login"
          className="inline-flex items-center gap-1.5 text-xs text-[#737373] hover:text-[#262626] transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Login</span>
        </Link>
      </div>

      <div className="text-center mb-6">
        <div className="w-12 h-12 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto mb-3 text-[#0866ff]">
          <KeyRound className="w-6 h-6" />
        </div>
        <h2 className="text-2xl font-bold text-[#262626] mb-1">Trouble Logging In?</h2>
        <p className="text-xs text-[#737373] font-medium">
          Enter your account email. If it matches an account, we will send a time-limited password
          reset link.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="w-full mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-start gap-2 animate-in fade-in duration-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
          <span className="flex-1 leading-relaxed">{errorMessage}</span>
        </div>
      )}

      {codeSent ? (
        <div className="space-y-4">
          <div className="p-3.5 bg-emerald-950/50 border border-emerald-800/60 rounded-xl text-emerald-200 text-xs flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Check your email</p>
              <p className="text-emerald-300 text-[11px] leading-relaxed">
                If an account exists matching <strong className="text-[#262626]">{identity}</strong>, a
                password reset instructions will be sent if the account exists.
              </p>
            </div>
          </div>

          <Link
            to="/auth/reset-password"
            className="w-full h-11 bg-[#0866ff] hover:bg-[#005ce6] text-[#262626] font-semibold text-sm rounded-xl transition shadow-lg flex items-center justify-center gap-2"
          >
            Open the reset link from your email
          </Link>

          <div className="flex justify-between items-center text-xs pt-1">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={cooldown > 0 || loading}
              className="text-[#0866ff] font-semibold hover:underline disabled:text-[#737373] disabled:no-underline"
            >
              {cooldown > 0 ? `Resend code (${cooldown}s)` : "Resend code"}
            </button>

            <Link to="/auth/recovery" className="text-[#737373] hover:text-[#262626] transition">
              Can't access your email/phone?
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="w-full space-y-4">
          <div className="relative flex items-center">
            <span className="absolute left-4 text-[#737373]">
              <User size={18} />
            </span>
            <input
              type="email"
              placeholder="Account email address"
              value={identity}
              onChange={(e) => setIdentity(e.target.value)}
              disabled={loading}
              autoFocus
              required
              className="w-full h-12 pl-11 pr-4 bg-white border border-[#dbdbdb] rounded-xl text-sm text-[#262626] placeholder-[#737373] focus:outline-none focus:border-[#0866ff] transition disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 bg-[#0866ff] hover:bg-[#005ce6] text-[#262626] font-semibold text-sm rounded-xl transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send Login Link & Code"}
          </button>

          <div className="p-3 bg-white border border-[#dbdbdb] rounded-xl flex items-start gap-2.5 text-xs text-[#737373]">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              If your account was compromised or you lost access to your primary email and phone,
              submit an{" "}
              <Link to="/auth/recovery" className="text-[#0866ff] font-semibold hover:underline">
                Account Recovery Request
              </Link>
              .
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
