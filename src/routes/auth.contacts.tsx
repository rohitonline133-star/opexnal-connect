import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ContactRound, Loader2, Users } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { apiUrl } from "@/lib/api-client";

type PickedContact = { name?: string[]; tel?: string[] };
type ContactPickerNavigator = Navigator & {
  contacts?: {
    select: (properties: string[], options?: { multiple?: boolean }) => Promise<PickedContact[]>;
  };
};

type MatchedProfile = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
};

function toE164(value: string): string | null {
  const normalized = value.trim().replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : null;
}

export const Route = createFileRoute("/auth/contacts")({
  head: () => ({ meta: [{ title: "Connect Contacts — Opexnal" }] }),
  component: ConnectContactsPage,
});

function ConnectContactsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [matches, setMatches] = useState<MatchedProfile[]>([]);

  const connect = async () => {
    const picker = (navigator as ContactPickerNavigator).contacts;
    if (!picker?.select) {
      setMessage(
        "Contact selection is not supported by this browser. You can skip and find people later.",
      );
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      // The device picker opens only after this explicit user action.
      const selected = await picker.select(["name", "tel"], { multiple: true });
      const phones = [
        ...new Set(
          selected
            .flatMap((contact) => contact.tel || [])
            .map(toE164)
            .filter((phone): phone is string => Boolean(phone)),
        ),
      ].slice(0, 500);
      if (phones.length === 0) {
        setMessage(
          "No international-format phone numbers were selected. You can skip and continue.",
        );
        return;
      }
      const response = await fetch(apiUrl("/api/v1/users/contact-matches"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...authClient.getAuthHeader(),
        },
        body: JSON.stringify({ phones }),
        cache: "no-store",
      });
      const payload = (await response.json().catch(() => ({}))) as {
        profiles?: MatchedProfile[];
        error?: string;
        contactsStored?: boolean;
      };
      if (!response.ok) throw new Error(payload.error || "Could not match selected contacts.");
      setMatches(payload.profiles || []);
      setMessage(
        payload.profiles?.length
          ? "We found Opexnal accounts linked to selected contacts."
          : "No Opexnal accounts matched the selected contacts yet.",
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setMessage("Contact selection was cancelled. You can try again or skip.");
      } else {
        setMessage(
          error instanceof Error
            ? error.message
            : "Contact matching is unavailable right now.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const next = () => navigate({ to: "/auth/discover-people" });

  return (
    <section className="mx-auto flex min-h-[70vh] w-full max-w-md flex-col justify-center px-1 text-center text-[#101b4c]">
      <button
        type="button"
        onClick={() => navigate({ to: "/auth/signup" })}
        aria-label="Back"
        className="mb-8 self-start text-[#14213d]"
      >
        <ArrowLeft size={21} />
      </button>
      <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#edf4ff] text-[#075ee8]">
        <ContactRound size={34} />
      </div>
      <h1 className="mb-2 text-2xl font-bold tracking-tight">Connect Contacts</h1>
      <p className="mb-7 text-sm leading-6 text-[#596783]">
        Find people you know on Opexnal. You choose which contacts to share.
      </p>
      {message && (
        <p role="status" className="mb-5 rounded-xl bg-[#f1f6ff] p-3 text-sm text-[#31466d]">
          {message}
        </p>
      )}
      {matches.length > 0 && (
        <div className="mb-6 space-y-3 text-left">
          {matches.slice(0, 5).map((profile) => (
            <div
              key={profile.id}
              className="flex items-center gap-3 rounded-xl border border-[#e2eaff] bg-white p-3"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#edf4ff] text-sm font-bold text-[#075ee8]">
                {(profile.displayName || profile.username).slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {profile.displayName || profile.username}
                </p>
                <p className="truncate text-xs text-[#71809d]">@{profile.username}</p>
              </div>
            </div>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => void connect()}
        disabled={loading}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0787ff] to-[#123bdc] text-sm font-bold text-white shadow-[0_6px_14px_rgba(0,81,220,0.18)] disabled:opacity-60"
      >
        {loading ? <Loader2 size={17} className="animate-spin" /> : <Users size={17} />}
        {loading ? "Checking selected contacts…" : "Allow Access"}
      </button>
      <button
        type="button"
        onClick={next}
        className="mt-4 h-12 w-full rounded-full border border-[#dbe4ff] bg-white text-sm font-semibold text-[#14213d]"
      >
        Skip
      </button>
      <p className="mt-6 text-xs leading-5 text-[#71809d]">
        Only phone numbers you select are sent securely for matching. Opexnal does not save your
        address book. Phone numbers must include a country code to match.
      </p>
      {matches.length > 0 && (
        <button
          type="button"
          onClick={next}
          className="mt-3 text-sm font-semibold text-[#075ee8]"
        >
          Continue
        </button>
      )}
    </section>
  );
}
