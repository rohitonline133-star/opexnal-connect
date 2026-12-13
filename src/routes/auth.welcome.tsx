import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { OpexAiLogo } from "@/components/opexnal/logo";

export const Route = createFileRoute("/auth/welcome")({
  head: () => ({
    meta: [
      { title: "Welcome to Opexnal" },
      { name: "description", content: "Connect, share and explore on Opexnal." },
    ],
  }),
  component: WelcomePage,
});

type WelcomePhoto = {
  id: string;
  src: string;
  alt: string;
};

function WelcomePage() {
  const [welcomePhotos, setWelcomePhotos] = useState<WelcomePhoto[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let previousPhotoIds: string[] = [];
    try {
      previousPhotoIds = JSON.parse(
        window.sessionStorage.getItem("opexnal-welcome-photo-ids") || "[]",
      ) as string[];
    } catch {
      previousPhotoIds = [];
    }
    const exclude = previousPhotoIds.filter((id) => typeof id === "string").slice(0, 3);
    const query = exclude.length ? `?exclude=${encodeURIComponent(exclude.join(","))}` : "";
    fetch(`/api/v1/public/welcome-photos${query}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("Fresh Opexnal welcome photos are unavailable.");
        return response.json() as Promise<{ photos?: WelcomePhoto[] }>;
      })
      .then((payload) => {
        if (Array.isArray(payload.photos) && payload.photos.length === 3) {
          const ids = payload.photos.map((photo) => photo.id);
          if (new Set(ids).size !== 3 || ids.some((id) => exclude.includes(id))) {
            throw new Error("The welcome photo library returned repeated images.");
          }
          window.sessionStorage.setItem("opexnal-welcome-photo-ids", JSON.stringify(ids));
          setWelcomePhotos(payload.photos);
        }
      })
      .catch(() => {
        // Keep the supplied reference artwork visible if the Opexnal photo library is unavailable.
      });
    return () => controller.abort();
  }, []);

  return (
    <section className="flex min-h-[calc(100dvh-10rem)] flex-1 flex-col items-center justify-center px-1 pb-3 pt-2 text-center">
      <div className="relative mx-auto mb-8 flex h-[190px] w-full max-w-[350px] items-center justify-center">
        {welcomePhotos ? (
          <div className="relative flex h-[174px] w-full items-center justify-center">
            {welcomePhotos.map((photo, index) => (
              <img
                key={photo.id}
                src={photo.src}
                alt={photo.alt}
                loading="eager"
                className={`absolute h-[142px] w-[112px] rounded-[18px] border-[5px] border-white object-cover shadow-[0_8px_18px_rgba(18,42,95,0.22)] ${index === 0 ? "z-10 -translate-x-[78px] -rotate-[14deg]" : index === 1 ? "z-20 translate-y-[-5px] rotate-[-2deg]" : "z-30 translate-x-[78px] rotate-[12deg]"}`}
                onError={() => setWelcomePhotos(null)}
                draggable={false}
              />
            ))}
          </div>
        ) : (
          <img
            src="data:image/jpeg;base64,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"
            alt="The exact three overlapping photo cards shown in the Opexnal welcome reference"
            className="h-full w-full object-contain"
            draggable={false}
          />
        )}
      </div>
      <h1 className="text-[32px] font-extrabold leading-[1.08] tracking-[-0.045em] text-[#101b4c]">
        Welcome to<br />Opexnal
      </h1>
      <p className="mt-4 text-[16px] font-medium tracking-[-0.02em] text-[#17254f]">
        Connect{" "}
         <span className="px-1 text-[#0878f9]">•</span>{" "}
         Share{" "}
         <span className="px-1 text-[#0878f9]">•</span>{" "}
         Explore
      </p>
      <div className="mt-8 flex w-full flex-col gap-3">
        <Link
          to="/auth/signup"
          className="flex h-[52px] w-full items-center justify-center rounded-full bg-gradient-to-r from-[#0787ff] to-[#123bdc] text-[16px] font-bold text-white shadow-[0_7px_16px_rgba(0,81,220,0.20)] transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          Create new account
        </Link>
        <Link
          to="/auth/login"
          className="flex h-[52px] w-full items-center justify-center rounded-full border border-[#b9d0ff] bg-white/80 text-[16px] font-bold text-[#101b4c] shadow-[0_3px_10px_rgba(21,65,140,0.06)] transition-colors hover:bg-blue-50"
        >
          Log in
        </Link>
      </div>
      <div className="mt-auto flex flex-col items-center pt-8">
        <span className="text-[10px] leading-none text-[#73788b]">from</span>
        <span className="mt-1 inline-flex items-center gap-1.5 text-[17px] font-extrabold leading-none tracking-tight text-[#101b4c]">
          <OpexAiLogo size={19} alt="" /> Opex
        </span>
      </div>
    </section>
  );
}
