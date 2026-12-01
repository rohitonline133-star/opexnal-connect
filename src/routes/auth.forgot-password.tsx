import React, { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, AlertCircle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api-client";

export const Route = createFileRoute("/auth/forgot-password")({
  head: () => ({ meta: [{ title: "Trouble Logging In? — Opexnal" }] }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(apiUrl("/api/v1/auth/password-reset/request"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!response.ok) throw new Error(data.error || "Could not send reset instructions.");
      setRequested(true);
      toast.success(data.message || "If an account exists, a reset link will be sent.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not send reset instructions.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="w-full text-[#262626]">
      <Link to="/auth/login" className="mb-8 inline-flex items-center gap-2 text-sm text-[#737373]">
        <ArrowLeft size={18} /> Back
      </Link>
      <div className="mb-7 text-center">
        <KeyRound className="mx-auto mb-3 h-9 w-9 text-[#0866ff]" />
        <h1 className="text-2xl font-semibold">
          {requested ? "Check your email" : "Trouble logging in?"}
        </h1>
        <p className="mt-2 text-sm text-[#737373]">
          {requested
            ? "Open the password reset link in your email. The link expires after 30 minutes."
            : "Enter the email address linked to your account."}
        </p>
      </div>
      {error && (
        <p
          role="alert"
          className="mb-4 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <AlertCircle size={17} />
          {error}
        </p>
      )}
      {requested ? (
        <div className="space-y-5 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <p className="text-sm text-[#737373]">
            If an account matches that email, reset instructions have been sent.
          </p>
          <button
            type="button"
            onClick={() => {
              setRequested(false);
              setError("");
            }}
            className="text-sm font-semibold text-[#0866ff]"
          >
            Try another email
          </button>
          <Link
            to="/auth/login"
            className="block h-12 rounded-full bg-[#0866ff] py-3 text-sm font-semibold text-white"
          >
            Back to Log In
          </Link>
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="space-y-3">
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            placeholder="Email address"
            aria-label="Email address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            disabled={loading}
            className="h-14 w-full rounded-2xl border border-[#dbdbdb] px-5 text-base outline-none focus:border-[#0866ff]"
          />
          <button
            type="submit"
            disabled={loading}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0866ff] text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />} Send reset link
          </button>
        </form>
      )}
    </section>
  );
}
