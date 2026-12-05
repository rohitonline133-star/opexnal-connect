import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Check, Loader2, Search, UserCircle2 } from "lucide-react";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";

type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  followers_count?: number;
  is_private?: boolean;
};

export const Route = createFileRoute("/auth/discover-people")({
  head: () => ({ meta: [{ title: "Discover People — Opexnal" }] }),
  component: DiscoverPeoplePage,
});

function DiscoverPeoplePage() {
  const navigate = useNavigate();
  const { session, loading: sessionLoading } = useSession();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [following, setFollowing] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadProfiles = async (term = "") => {
    if (!session?.token) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "20" });
      if (term.trim()) params.set("q", term.trim());
      const response = await fetch(apiUrl("/api/v1/users/search?" + params.toString()), {
        headers: { Authorization: "Bearer " + session.token },
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as {
        profiles?: Profile[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "Could not load suggestions.");
      const rows = data.profiles || [];
      const withAvatars = await Promise.all(
        rows.map(async (profile) => {
          if (!profile.avatar_url) return profile;
          try {
            const signedResponse = await fetch(apiUrl("/api/v1/storage/signed-url"), {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: "Bearer " + session.token,
              },
              body: JSON.stringify({ path: profile.avatar_url, expiresIn: 300 }),
            });
            const signedData = (await signedResponse.json().catch(() => ({}))) as {
              signedUrl?: string;
            };
            return signedResponse.ok && signedData.signedUrl
              ? { ...profile, avatar_url: apiUrl(signedData.signedUrl) }
              : { ...profile, avatar_url: null };
          } catch {
            return { ...profile, avatar_url: null };
          }
        }),
      );
      setProfiles(withAvatars);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load suggestions.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session?.token) void loadProfiles();
  }, [session?.token]);

  const finish = () => {
    try {
      if (session?.userId) localStorage.setItem("opexnal_onboarding_done:" + session.userId, "1");
    } catch {
      /* Optional onboarding preference. */
    }
    navigate({ to: "/home", replace: true });
  };

  const follow = async (profile: Profile) => {
    if (!session?.token) return;
    setFollowing((old) => ({ ...old, [profile.id]: "loading" }));
    try {
      const response = await fetch(
        apiUrl("/api/v1/users/" + encodeURIComponent(profile.id) + "/follow"),
        {
          method: "POST",
          headers: { Authorization: "Bearer " + session.token },
        },
      );
      const data = (await response.json().catch(() => ({}))) as { status?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "Could not follow this account.");
      setFollowing((old) => ({
        ...old,
        [profile.id]: data.status === "requested" ? "requested" : "following",
      }));
      toast.success(data.status === "requested" ? "Follow request sent." : "Following.");
    } catch (err) {
      setFollowing((old) => ({ ...old, [profile.id]: "" }));
      toast.error(err instanceof Error ? err.message : "Could not follow this account.");
    }
  };

  if (sessionLoading) return <p className="py-12 text-center text-sm text-[#737373]">Loading…</p>;
  if (!session)
    return (
      <p className="py-12 text-center text-sm text-[#737373]">
        Sign in to discover people.{" "}
        <Link to="/auth/login" className="text-[#0866ff]">
          Log in
        </Link>
      </p>
    );

  return (
    <section className="w-full text-[#262626]">
      <button type="button" onClick={() => navigate({ to: "/auth/add-photo" })} className="mb-7">
        <ArrowLeft size={20} />
      </button>
      <h1 className="mb-2 text-2xl font-semibold">Discover people</h1>
      <p className="mb-6 text-sm text-[#737373]">Find accounts you may know.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void loadProfiles(query);
        }}
        className="mb-5 flex h-12 items-center gap-2 rounded-2xl border border-[#d9e7ff] px-3"
      >
        <Search size={18} className="text-[#8e8e8e]" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search people"
          aria-label="Search people"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
      </form>
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {loading ? (
        <div className="py-8 text-center">
          <Loader2 className="mx-auto animate-spin text-[#0866ff]" />
        </div>
      ) : (
        <div className="divide-y divide-[#ededed]">
          {profiles.map((profile) => {
            const state = following[profile.id] || "";
            const buttonClass =
              state === "following" || state === "requested"
                ? "border border-[#d9e7ff] text-[#262626]"
                : "bg-[#0866ff] text-white";
            return (
              <div key={profile.id} className="flex items-center gap-3 py-4">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt=""
                    className="h-11 w-11 rounded-full object-cover"
                  />
                ) : (
                  <UserCircle2 className="h-11 w-11 text-[#c7c7c7]" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{profile.username}</p>
                  <p className="truncate text-xs text-[#737373]">{profile.display_name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void follow(profile)}
                  disabled={state !== ""}
                  className={
                    "min-w-[92px] rounded-full px-4 py-2 text-xs font-semibold " + buttonClass
                  }
                >
                  {state === "loading" ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : state === "following" ? (
                    <span className="inline-flex items-center gap-1">
                      <Check size={14} /> Following
                    </span>
                  ) : state === "requested" ? (
                    "Requested"
                  ) : (
                    "Follow"
                  )}
                </button>
              </div>
            );
          })}
          {profiles.length === 0 && !error && (
            <p className="py-8 text-center text-sm text-[#737373]">No suggestions yet.</p>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={finish}
        className="mt-7 h-12 w-full rounded-full bg-[#0866ff] text-sm font-semibold text-white"
      >
        Finish
      </button>
      <button
        type="button"
        onClick={finish}
        className="mt-3 w-full text-center text-sm text-[#737373]"
      >
        Skip
      </button>
    </section>
  );
}
