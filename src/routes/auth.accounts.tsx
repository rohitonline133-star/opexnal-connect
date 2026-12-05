import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, UserCircle2, Plus, Trash2 } from "lucide-react";

type SavedProfile = { username: string; displayName: string };

export const Route = createFileRoute("/auth/accounts")({
  head: () => ({ meta: [{ title: "Choose an Account — Opexnal" }] }),
  component: SavedAccountsPage,
});

function SavedAccountsPage() {
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState<SavedProfile[]>([]);

  useEffect(() => {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem("opexnal_saved_profiles") || "[]");
      if (Array.isArray(parsed)) {
        setProfiles(
          parsed
            .filter(
              (item) =>
                item && typeof item.username === "string" && typeof item.displayName === "string",
            )
            .slice(0, 5),
        );
      }
    } catch {
      setProfiles([]);
    }
  }, []);

  const remove = (username: string) => {
    const next = profiles.filter((item) => item.username !== username);
    setProfiles(next);
    try {
      localStorage.setItem("opexnal_saved_profiles", JSON.stringify(next));
    } catch {
      /* Optional device-only shortcuts. */
    }
  };

  return (
    <section className="w-full text-[#262626]">
      <Link to="/auth/login" className="mb-8 inline-flex items-center gap-2 text-sm text-[#737373]">
        <ArrowLeft size={18} /> Back
      </Link>
      <h1 className="mb-2 text-2xl font-semibold">Choose an account</h1>
      <p className="mb-6 text-sm text-[#737373]">Accounts saved on this device.</p>
      <div className="divide-y divide-[#ededed] rounded-2xl border border-[#d9e7ff] bg-white/95 shadow-sm">
        {profiles.length === 0 ? (
          <p className="p-5 text-sm text-[#737373]">No saved accounts on this device.</p>
        ) : (
          profiles.map((profile) => (
            <div key={profile.username} className="flex items-center gap-3 p-4">
              <UserCircle2 className="h-10 w-10 text-[#8e8e8e]" />
              <button
                type="button"
                onClick={() =>
                  navigate({ to: "/auth/login", search: { identity: profile.username } })
                }
                className="min-w-0 flex-1 text-left"
              >
                <span className="block truncate text-sm font-semibold">{profile.username}</span>
                <span className="block truncate text-xs text-[#737373]">{profile.displayName}</span>
              </button>
              <button
                type="button"
                onClick={() => remove(profile.username)}
                aria-label={`Remove ${profile.username} from saved accounts`}
                className="p-2 text-[#737373]"
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))
        )}
      </div>
      <button
        type="button"
        onClick={() => navigate({ to: "/auth/login" })}
        className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[#0866ff] text-sm font-semibold text-[#0866ff]"
      >
        <Plus size={17} /> Use another account
      </button>
    </section>
  );
}
