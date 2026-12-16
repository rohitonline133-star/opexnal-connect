import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Home,
  Search,
  PlusSquare,
  User,
  Clapperboard,
  ArrowLeft,
  MessageCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { OpexAiLogo } from "@/components/opexnal/logo";

const tabs = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/explore", label: "Search", icon: Search },
  { to: "/reels", label: "Reels", icon: Clapperboard },
  { to: "/messages", label: "Messages", icon: MessageCircle },
  { to: "/profile", label: "Profile", icon: User },
] as const;

export function AppShell({
  children,
  header,
  activeTab,
  hideBrandHeader = false,
}: {
  children: ReactNode;
  header?: ReactNode;
  activeTab?: string;
  hideBrandHeader?: boolean;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-background">
      {!hideBrandHeader && (
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background px-4">
        <Link to="/home" aria-label="Opexnal home" className="flex min-w-0 items-center gap-2">
          <OpexAiLogo size={26} alt="Opex official logo" />
          <span className="flex flex-col leading-none">
            <span className="text-[18px] font-bold tracking-tight text-[#0878f9]">Opexnal</span>
            <span className="mt-1 text-[9px] font-medium text-muted-foreground">from Opex</span>
          </span>
        </Link>
        <Link
          to="/create"
          aria-label="Create a post, reel or story"
          className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-secondary"
        >
          <PlusSquare className="h-5 w-5" aria-hidden="true" />
        </Link>
        </div>
      )}
      {header}
      <main className="flex-1 pb-24">{children}</main>

      <nav
        aria-label="Primary"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 mx-auto grid w-full max-w-md grid-cols-5 border-t border-border bg-background/95 px-1 pt-2 pb-1 backdrop-blur"
      >
        {tabs.map(({ to, label, icon: Icon }) => {
          const active =
            (activeTab && to === `/${activeTab}`) ||
            pathname === to ||
            pathname.startsWith(`${to}/`);
          return (
            <Link
              key={to}
              to={to}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-medium transition-colors",
                active ? "text-[#0878f9]" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function ScreenHeader({
  title,
  left,
  right,
  showBack,
  onBack,
}: {
  title: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  showBack?: boolean;
  onBack?: () => void | Promise<void>;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur">
      <div className="flex w-16 items-center">
        {left ||
          (showBack && (
            <button
              type="button"
              onClick={() => (onBack ? onBack() : window.history.back())}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
              aria-label="Go back"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ))}
      </div>
      <h1 className="truncate text-base font-semibold">{title}</h1>
      <div className="flex w-16 items-center justify-end gap-1">{right}</div>
    </header>
  );
}
