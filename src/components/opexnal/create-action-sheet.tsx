import { Link } from "@tanstack/react-router";
import { BookOpen, Clapperboard, Radio, SquarePlus, X } from "lucide-react";

const actions = [
  { to: "/create", label: "Post", detail: "Share photos and videos", icon: SquarePlus },
  { to: "/create/reel", label: "Reel", detail: "Create a short video", icon: Clapperboard },
  { to: "/create/story", label: "Story", detail: "Share a moment for 24 hours", icon: BookOpen },
  { to: "/live/create", label: "Live", detail: "Start a live video", icon: Radio },
] as const;

export function CreateActionSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 px-0 sm:items-center sm:px-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-action-title"
        className="w-full max-w-md rounded-t-[26px] border border-border bg-background px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:rounded-[26px]"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-muted-foreground/30" />
        <div className="mb-3 flex items-center justify-between">
          <h2 id="create-action-title" className="text-lg font-semibold">
            Create
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create menu"
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="divide-y divide-border">
          {actions.map(({ to, label, detail, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={onClose}
              className="flex min-h-[68px] items-center gap-4 py-3 transition-colors hover:bg-secondary/60"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-foreground">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground">{label}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{detail}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
