import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Camera, Loader2, UserCircle2 } from "lucide-react";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/auth/add-photo")({
  head: () => ({ meta: [{ title: "Add a Profile Photo — Opexnal" }] }),
  component: AddProfilePhotoPage,
});

function AddProfilePhotoPage() {
  const navigate = useNavigate();
  const { session, loading: sessionLoading } = useSession();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const continueToPeople = () => navigate({ to: "/auth/discover-people" });

  const upload = async () => {
    if (!session?.token) {
      navigate({ to: "/auth/login" });
      return;
    }
    if (!file) {
      setError("Choose a photo first.");
      return;
    }
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 20 * 1024 * 1024
    ) {
      setError("Choose a JPG, PNG or WebP image up to 20 MB.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const uploadResponse = await fetch(apiUrl("/api/v1/storage/upload"), {
        method: "POST",
        headers: { Authorization: `Bearer ${session.token}` },
        body: form,
      });
      const uploadData = (await uploadResponse.json().catch(() => ({}))) as {
        storagePath?: string;
        error?: string;
      };
      if (!uploadResponse.ok || !uploadData.storagePath)
        throw new Error(uploadData.error || "Photo upload failed.");
      const profileResponse = await fetch(apiUrl("/api/v1/users/me"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
        body: JSON.stringify({ avatarUrl: uploadData.storagePath }),
      });
      const profileData = (await profileResponse.json().catch(() => ({}))) as { error?: string };
      if (!profileResponse.ok)
        throw new Error(profileData.error || "Could not save your profile photo.");
      toast.success("Profile photo added.");
      continueToPeople();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Photo upload failed.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  if (sessionLoading)
    return <div className="py-12 text-center text-sm text-[#737373]">Loading…</div>;
  if (!session)
    return (
      <div className="py-12 text-center text-sm text-[#737373]">
        Sign in to add a profile photo.{" "}
        <Link to="/auth/login" className="text-[#0866ff]">
          Log in
        </Link>
      </div>
    );

  return (
    <section className="w-full text-[#262626]">
      <button
        type="button"
        onClick={() => navigate({ to: "/auth/signup" })}
        aria-label="Back"
        className="mb-8"
      >
        <ArrowLeft size={20} />
      </button>
      <h1 className="mb-2 text-2xl font-semibold">Add a profile photo</h1>
      <p className="mb-8 text-sm text-[#737373]">Add a photo so people can recognize you.</p>
      <div className="mb-8 flex justify-center">
        {preview ? (
          <img
            src={preview}
            alt="Profile preview"
            className="h-36 w-36 rounded-full border border-[#dbdbdb] object-cover"
          />
        ) : (
          <UserCircle2 className="h-36 w-36 text-[#c7c7c7]" />
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      <label className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0866ff] text-sm font-semibold text-white">
        <Camera size={18} /> Choose photo
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(event) => {
            const next = event.target.files?.[0] || null;
            setFile(next);
            setPreview(next ? URL.createObjectURL(next) : "");
            setError("");
          }}
        />
      </label>
      <button
        type="button"
        onClick={() => void upload()}
        disabled={!file || busy}
        className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[#0866ff] text-sm font-semibold text-[#0866ff] disabled:opacity-50"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Upload photo
      </button>
      <button
        type="button"
        onClick={continueToPeople}
        disabled={busy}
        className="mt-5 w-full text-center text-sm font-semibold text-[#737373]"
      >
        Skip
      </button>
    </section>
  );
}
