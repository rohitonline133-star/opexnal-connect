import React, { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ShieldAlert,
  User,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  Clock,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { type RecoveryReason } from "@/lib/account-security";

export const Route = createFileRoute("/auth/recovery")({
  head: () => ({
    meta: [
      { title: "Account Recovery Center — Opexnal" },
      {
        name: "description",
        content: "Official Opexnal account recovery for hacked, locked, or inaccessible accounts.",
      },
    ],
  }),
  component: AccountRecoveryPage,
});

function AccountRecoveryPage() {
  const [tab, setTab] = useState<"submit" | "track">("submit");

  // Form Fields
  const [identityInput, setIdentityInput] = useState("");
  const [reason, setReason] = useState<RecoveryReason>("account_takeover");
  const [additionalDetails, setAdditionalDetails] = useState("");

  // Status Check Form
  const [lookupTicketId, setLookupTicketId] = useState("");
  const [trackedTicket, setTrackedTicket] = useState<{
    id: string;
    reason: string;
    status: "received" | "manual_review" | "resolved" | "closed";
    createdAt: number;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedTicketId, setSubmittedTicketId] = useState<string | null>(null);

  const handleSubmitRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!identityInput.trim()) {
      setErrorMessage("Please enter your Opexnal username or the original email on the account.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/recovery/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identityInput: identityInput.trim(),
          reason,
          additionalDetails: additionalDetails.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Failed to submit recovery request");
        return;
      }

      if (typeof data.ticket?.id !== "string" || !data.ticket.id.trim()) {
        setErrorMessage(
          "The recovery service returned an incomplete response. No request confirmation is available; please try again later.",
        );
        return;
      }
      setSubmittedTicketId(data.ticket.id);
      toast.success("Recovery request filed successfully!");
    } catch {
      setErrorMessage(
        "Unable to reach the recovery service. Your request was not confirmed. Check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLookupStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!lookupTicketId.trim()) {
      setErrorMessage("Please enter your Recovery Ticket ID (e.g. rec_...)");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/recovery/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId: lookupTicketId.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ticket) {
        setErrorMessage(data.error || "Ticket not found. Check ID and try again.");
        setTrackedTicket(null);
        return;
      }
      setTrackedTicket(data.ticket);
    } catch {
      setErrorMessage("Unable to retrieve ticket status. Please check your network.");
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
        <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mx-auto mb-3 text-rose-600">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-2xl font-bold text-[#262626] mb-1">Account Recovery Engine</h2>
        <p className="text-xs text-[#737373] font-medium">
          Submit a request for a compromised or inaccessible Opexnal account. This form does not
          restore access automatically.
        </p>
      </div>

      {/* Tabs: Submit vs Track */}
      <div className="flex w-full bg-white border border-[#dbdbdb] p-1 rounded-xl mb-4 gap-1">
        <button
          type="button"
          onClick={() => {
            setTab("submit");
            setErrorMessage(null);
          }}
          className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
            tab === "submit"
              ? "bg-[#e5e5e5] text-[#262626] shadow-xs"
              : "text-[#737373] hover:text-[#262626]"
          }`}
        >
          Submit Request
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("track");
            setErrorMessage(null);
          }}
          className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
            tab === "track"
              ? "bg-[#e5e5e5] text-[#262626] shadow-xs"
              : "text-[#737373] hover:text-[#262626]"
          }`}
        >
          Track Case Status
        </button>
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

      {tab === "submit" ? (
        submittedTicketId ? (
          <div className="space-y-4 text-center py-2">
            <div className="p-4 bg-emerald-50 border border-emerald-800/70 rounded-xl text-emerald-800 text-left space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-700">
                <CheckCircle2 className="w-5 h-5" />
                <span>Recovery Request Received</span>
              </div>
              <p className="text-xs text-emerald-800/90 leading-relaxed">
                Your ticket has been generated. Keep your ticket ID safe for tracking:
              </p>
              <div className="p-2.5 bg-[#f5f5f5] rounded-lg font-mono text-center text-sm font-semibold tracking-wider text-emerald-700 border border-emerald-900/60">
                {submittedTicketId}
              </div>
              <p className="text-[11px] text-[#737373] pt-1 leading-normal">
                Your request has been recorded, but it has not yet been reviewed. Keep this tracking
                ID private. Submitting a request does not restore account access.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setLookupTicketId(submittedTicketId);
                setTab("track");
              }}
              className="w-full h-11 bg-[#1c1c1c] border border-[#2a2a2a] hover:bg-[#252525] text-[#262626] font-semibold text-xs rounded-xl transition"
            >
              Track This Request Now
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitRecovery} className="w-full space-y-3.5">
            {/* Identity Input */}
            <div className="relative flex items-center">
              <span className="absolute left-4 text-[#737373]">
                <User size={18} />
              </span>
              <input
                type="text"
                placeholder="Opexnal username or account email"
                value={identityInput}
                onChange={(e) => setIdentityInput(e.target.value)}
                disabled={loading}
                required
                className="w-full h-11 pl-11 pr-4 bg-white border border-[#dbdbdb] rounded-xl text-sm text-[#262626] placeholder-[#737373] focus:outline-none focus:border-[#0866ff] transition disabled:opacity-50"
              />
            </div>

            {/* Reason selector */}
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#737373] pl-1">
                What happened to your account?
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as RecoveryReason)}
                className="w-full h-11 px-3 bg-white border border-[#dbdbdb] rounded-xl text-xs text-[#262626] focus:outline-none focus:border-[#0866ff]"
              >
                <option value="account_takeover">
                  My account was hacked / unauthorized password change
                </option>
                <option value="lost_email">
                  I no longer have access to my registered email address
                </option>
                <option value="lost_phone">
                  I lost access to my registered phone number / SIM swapped
                </option>
                <option value="suspicious_login">
                  Suspicious login activity / unrecognized device login
                </option>
                <option value="forgot_password">
                  I cannot reset my password via standard flow
                </option>
                <option value="other">Other account access problem</option>
              </select>
            </div>

            {/* Additional details */}
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#737373] pl-1">
                Additional context or approximate creation date
              </label>
              <textarea
                rows={2}
                maxLength={1000}
                placeholder="Optional context (e.g. approximate account creation month). Never enter your password, OTP, or government ID."
                value={additionalDetails}
                onChange={(e) => setAdditionalDetails(e.target.value)}
                disabled={loading}
                className="w-full p-3 bg-white border border-[#dbdbdb] rounded-xl text-xs text-[#262626] placeholder-[#737373] focus:outline-none focus:border-[#0866ff] transition resize-none"
              />
            </div>

            <div className="p-3 bg-white border border-[#dbdbdb] rounded-xl text-[11px] text-[#737373] space-y-1">
              <span className="font-semibold text-[#525252]">
                Protect your account information:
              </span>
              <p>
                This form records your account identifier, selected reason, and optional details for
                support review. Do not include passwords, one-time codes, payment details, or
                government identity numbers. A request is not proof of ownership or an account
                recovery approval.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-gradient-to-r from-rose-600 to-[#7C3AED] hover:from-rose-700 hover:to-[#6D28D9] text-[#262626] font-semibold text-sm rounded-xl transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Submit Recovery Request</span>
            </button>
          </form>
        )
      ) : (
        /* TRACK TAB */
        <div className="space-y-4">
          <form onSubmit={handleLookupStatus} className="flex gap-2">
            <div className="relative flex-1 flex items-center">
              <span className="absolute left-3.5 text-[#737373]">
                <Search size={16} />
              </span>
              <input
                type="text"
                placeholder="Enter your private recovery tracking ID"
                value={lookupTicketId}
                onChange={(e) => setLookupTicketId(e.target.value)}
                disabled={loading}
                required
                className="w-full h-10 pl-9 pr-3 bg-white border border-[#dbdbdb] rounded-xl text-xs text-[#262626] font-mono placeholder-[#737373] focus:outline-none focus:border-[#0866ff]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 h-10 bg-[#e5e5e5] hover:bg-[#333333] text-[#262626] text-xs font-semibold rounded-xl transition shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Lookup"}
            </button>
          </form>

          {trackedTicket && (
            <div className="p-4 bg-white border border-[#dbdbdb] rounded-xl space-y-3 animate-in fade-in duration-200">
              <div className="flex justify-between items-center pb-2 border-b border-[#222]">
                <div>
                  <span className="text-[11px] text-[#737373]">Case Reference</span>
                  <p className="font-mono text-xs font-bold text-[#262626]">{trackedTicket.id}</p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    trackedTicket.status === "resolved"
                      ? "bg-emerald-500/20 text-emerald-700 border border-emerald-500/30"
                      : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                  }`}
                >
                  {trackedTicket.status.replace(/_/g, " ")}
                </span>
              </div>

              <div className="text-xs space-y-1.5 text-[#525252]">
                <div className="flex justify-between">
                  <span className="text-[#737373]">Reason:</span>
                  <span className="capitalize">{trackedTicket.reason.replace("_", " ")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#737373]">Filed On:</span>
                  <span>{new Date(trackedTicket.createdAt).toLocaleDateString()}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-[#222] text-[11px] text-[#737373]">
                {trackedTicket.status === "manual_review" ? (
                  <p className="flex items-center gap-1.5 text-amber-700/90">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {" "}
                      Your request has been received. It is not yet an approval or account-access
                      change.
                    </span>
                  </p>
                ) : trackedTicket.status === "received" ? (
                  <p className="flex items-center gap-1.5 text-amber-700/90">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Your request has been received. It has not been reviewed or approved yet.
                    </span>
                  </p>
                ) : trackedTicket.status === "resolved" ? (
                  <p className="flex items-center gap-1.5 text-emerald-700/90">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      The case status is marked resolved. If you still cannot access your account,
                      use the support contact shown on Opexnal.
                    </span>
                  </p>
                ) : (
                  <p className="text-[#737373]">
                    This support request is closed. If you still need help, submit a new request
                    through Opexnal Support.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <nav
        aria-label="Recovery steps"
        className="mt-5 grid grid-cols-2 gap-2 border-t border-[#dbdbdb] pt-4 text-xs"
      >
        <Link to="/auth/recovery-find-account" className="rounded-lg border p-3 text-[#525252]">
          Find my account
        </Link>
        <Link to="/auth/recovery-choose-method" className="rounded-lg border p-3 text-[#525252]">
          Choose recovery method
        </Link>
        <Link to="/auth/recovery-support" className="rounded-lg border p-3 text-[#525252]">
          Request support
        </Link>
        <Link to="/auth/recovery-methods" className="rounded-lg border p-3 text-[#525252]">
          Recovery methods
        </Link>
      </nav>
    </div>
  );
}
