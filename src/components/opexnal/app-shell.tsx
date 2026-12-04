import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Home, Search, PlusSquare, User, Clapperboard, ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/opexnal/locale-provider";
import { OpexAiLogo } from "@/components/opexnal/logo";

const tabs = [
  { to: "/home", label: "Home", labelKey: "home", icon: Home },
  { to: "/reels", label: "Reels", labelKey: "reels", icon: Clapperboard },
  { to: "/create", label: "Create", labelKey: "create", icon: PlusSquare, primary: true },
  { to: "/explore", label: "Search", labelKey: "search", icon: Search },
  { to: "/profile", label: "Profile", labelKey: "profile", icon: User },
] as const;

export function AppShell({
  children,
  header,
  activeTab,
}: {
  children: ReactNode;
  header?: ReactNode;
  activeTab?: string;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { t } = useLocale();

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-background">
      <div className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b border-border bg-background px-4">
        <OpexAiLogo size={25} alt="Opex official logo" />
        <span className="text-[18px] font-semibold tracking-tight text-[#0878f9]">Opex</span>
      </div>
      {header}
      <main className="flex-1 pb-24">{children}</main>

      <nav
        aria-label="Primary"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-md items-center justify-around border-t border-border bg-background/95 px-2 pt-2 backdrop-blur"
      >
        {tabs.map(({ to, labelKey, icon: Icon, ...rest }) => {
          const translatedLabel = t(labelKey);
          const primary = "primary" in rest && rest.primary;
          const active =
            (activeTab && to === `/${activeTab}`) ||
            pathname === to ||
            pathname.startsWith(`${to}/`);
          return (
            <Link
              key={to}
              to={to}
              aria-label={translatedLabel}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-xl transition-colors",
                primary && "brand-gradient-bg text-primary-foreground shadow-[var(--shadow-brand)]",
                !primary &&
                  (active ? "text-foreground" : "text-muted-foreground hover:text-foreground"),
              )}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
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
