import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Search,
  ShieldCheck,
  Layers3,
  ListChecks,
  AlertCircle,
} from "lucide-react";

type ModuleItem = { id: number; name: string; summary: string; entries: number; note?: string };

const modules: ModuleItem[] = [
  {
    id: 1,
    name: "Account & Authentication",
    summary: "Signup, login, OTP, sessions and recovery",
    entries: 30,
  },
  {
    id: 2,
    name: "Home Feed",
    summary: "Following, recommendations, refresh and feed controls",
    entries: 25,
  },
  {
    id: 3,
    name: "Post System",
    summary: "Create, edit, publish, archive and share posts",
    entries: 30,
  },
  {
    id: 4,
    name: "Reels",
    summary: "Record, upload, edit, publish and interact with reels",
    entries: 40,
  },
  {
    id: 5,
    name: "Stories",
    summary: "Create, view, stickers, replies and archive",
    entries: 34,
  },
  {
    id: 6,
    name: "Story Highlights",
    summary: "Create, arrange, edit and share highlights",
    entries: 12,
  },
  {
    id: 7,
    name: "Profile",
    summary: "Profile details, tabs, visibility and sharing",
    entries: 26,
  },
  {
    id: 8,
    name: "Followers",
    summary: "Follow requests, lists, block and restrict",
    entries: 17,
  },
  {
    id: 9,
    name: "Search",
    summary: "People, posts, reels, hashtags and history",
    entries: 15,
  },
  {
    id: 10,
    name: "Explore",
    summary: "Discovery, trends and recommendations",
    entries: 14,
  },
  {
    id: 11,
    name: "Likes",
    summary: "Like actions, visibility and activity",
    entries: 11,
  },
  {
    id: 12,
    name: "Comments",
    summary: "Comments, replies, moderation and controls",
    entries: 20,
  },
  {
    id: 13,
    name: "Sharing",
    summary: "Share posts, reels, stories and external links",
    entries: 15,
  },
  {
    id: 14,
    name: "Direct Messages",
    summary: "Inbox, chat, message actions and privacy",
    entries: 35,
  },
  {
    id: 15,
    name: "Group Chats",
    summary: "Groups, members, roles and group settings",
    entries: 20,
  },
  {
    id: 16,
    name: "Notifications",
    summary: "Activity, push, email and notification controls",
    entries: 22,
  },
  {
    id: 17,
    name: "Saved & Collections",
    summary: "Save content and manage collections",
    entries: 12,
  },
  {
    id: 18,
    name: "Archive",
    summary: "Archived posts, stories and restore actions",
    entries: 10,
  },
  {
    id: 19,
    name: "Tags & Mentions",
    summary: "Tagging, mentions and approval controls",
    entries: 11,
  },
  {
    id: 20,
    name: "Live",
    summary: "Live video, guests, moderation and replay",
    entries: 13,
  },
  {
    id: 21,
    name: "Music & Audio",
    summary: "Audio discovery, music and original audio",
    entries: 13,
  },
  {
    id: 22,
    name: "Media Editor",
    summary: "Editing, trim, text, effects and cover tools",
    entries: 20,
  },
  {
    id: 23,
    name: "Privacy",
    summary: "Account privacy, visibility and interaction rules",
    entries: 20,
  },
  {
    id: 24,
    name: "Security",
    summary: "2FA, sessions, alerts and security controls",
    entries: 20,
  },
  {
    id: 25,
    name: "Content Controls",
    summary: "Hidden words, sensitive content and preferences",
    entries: 12,
  },
  {
    id: 26,
    name: "Accessibility",
    summary: "Captions, display, motion and accessibility",
    entries: 12,
  },
  {
    id: 27,
    name: "Time Management",
    summary: "Time spent, reminders and break controls",
    entries: 10,
  },
  {
    id: 28,
    name: "Help & Support",
    summary: "Help center, reports, feedback and policies",
    entries: 18,
  },
  {
    id: 29,
    name: "Admin Panel",
    summary: "Admin access, moderation and audit controls",
    entries: 30,
  },
  {
    id: 30,
    name: "Backend & Database",
    summary: "Users, sessions, OTP, media, database and RLS",
    entries: 0,
    note: "Foundation module is specified in the P0 phase, but has no individual feature-ID rows in this sheet.",
  },
  {
    id: 31,
    name: "Navigation / App Shell",
    summary: "App navigation, menus and global shell",
    entries: 53,
  },
  {
    id: 32,
    name: "Accounts Center",
    summary: "Connected accounts, personal details and permissions",
    entries: 58,
  },
  {
    id: 33,
    name: "Your Activity",
    summary: "Activity history, interactions and downloads",
    entries: 43,
  },
  {
    id: 34,
    name: "Creator / Business / Professional",
    summary: "Professional account types, dashboard and tools",
    entries: 55,
  },
  {
    id: 35,
    name: "Monetization / Gifts / Subscriptions",
    summary: "Creator eligibility, gifts, subscriptions and badges",
    entries: 37,
  },
  {
    id: 36,
    name: "Broadcast / Notes / Map / Crosspost",
    summary: "Broadcast channels, notes, map and cross-posting",
    entries: 49,
  },
  {
    id: 37,
    name: "Shop / Commerce / Ads",
    summary: "Commerce, product tagging and advertising controls",
    entries: 35,
  },
  {
    id: 38,
    name: "AI / Assistant / Translation",
    summary: "AI features, assistant and translation controls",
    entries: 24,
  },
  {
    id: 39,
    name: "Supervision / Teen / Family",
    summary: "Age-appropriate experiences and family controls",
    entries: 21,
  },
  {
    id: 40,
    name: "Safety / Report / Appeal",
    summary: "Reports, account status, reviews and appeals",
    entries: 35,
  },
  {
    id: 41,
    name: "DM Deep Controls",
    summary: "Detailed messaging controls and edge cases",
    entries: 68,
  },
  {
    id: 42,
    name: "Post / Reel / Story / Live Editors",
    summary: "Detailed creation and editor actions",
    entries: 85,
  },
  {
    id: 43,
    name: "Feed / Explore / Search Controls",
    summary: "Detailed discovery and ranking controls",
    entries: 43,
  },
  {
    id: 44,
    name: "Profile Deep Controls",
    summary: "Detailed profile actions and settings",
    entries: 51,
  },
  {
    id: 45,
    name: "Settings Deep Tree",
    summary: "Settings and Activity, every nested control",
    entries: 55,
  },
  {
    id: 46,
    name: "Notification Deep Controls",
    summary: "Detailed notification categories and toggles",
    entries: 36,
  },
  {
    id: 47,
    name: "Privacy Deep Controls",
    summary: "Detailed privacy permissions and interactions",
    entries: 46,
  },
  {
    id: 48,
    name: "Orders / Payments / Fundraisers",
    summary: "Commerce order and payment flows",
    entries: 23,
  },
  {
    id: 49,
    name: "Web / Desktop / Other Surfaces",
    summary: "Web and desktop experience coverage",
    entries: 20,
  },
  {
    id: 50,
    name: "Accessibility / App / Media / Misc",
    summary: "App preferences, media and miscellaneous controls",
    entries: 39,
  },
  {
    id: 51,
    name: "Module 51 — Missing in source sheet",
    summary: "No Module 51 heading or feature rows were found in the supplied master sheet",
    entries: 0,
    note: "Needs source reconciliation; no features have been invented.",
  },
  {
    id: 52,
    name: "Final Gap Audit",
    summary: "Your Activity, Home, Reels, Story, Report, Appeal and Pro details",
    entries: 308,
    note: "The Module 52 table uses a different column layout and requires a feature-by-feature status audit.",
  },
];

export function MasterFeatureControl() {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const visibleModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? modules.filter((m) => `${m.id} ${m.name} ${m.summary}`.toLowerCase().includes(q))
      : modules;
  }, [query]);

  return (
    <section
      id="master-feature-control"
      className="space-y-4 rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-4"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-foreground">Master Feature Control</h2>
          <p className="text-xs text-muted-foreground">
            Opexnal implementation register · source sheet dated 15 Dec 2026
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-border bg-background p-3 text-center">
          <Layers3 className="mx-auto mb-1 h-4 w-4 text-primary" />
          <p className="text-xl font-bold tabular-nums">1,833</p>
          <p className="text-[10px] text-muted-foreground">Options claimed</p>
        </div>
        <div className="rounded-xl border border-border bg-background p-3 text-center">
          <ListChecks className="mx-auto mb-1 h-4 w-4 text-primary" />
          <p className="text-xl font-bold tabular-nums">52</p>
          <p className="text-[10px] text-muted-foreground">Modules</p>
        </div>
        <div className="rounded-xl border border-border bg-background p-3 text-center">
          <ListChecks className="mx-auto mb-1 h-4 w-4 text-primary" />
          <p className="text-xl font-bold tabular-nums">133</p>
          <p className="text-[10px] text-muted-foreground">Journey rows</p>
        </div>
      </div>

      <div className="rounded-xl border border-amber-300/60 bg-amber-50 p-3 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="text-xs leading-relaxed">
            <strong>Source reconciliation required:</strong> 1,751 distinct feature IDs are
            currently mapped from the supplied sheet. The sheet states 1,833, leaving 82 entries
            without distinct feature IDs in the parsed inventory. Module 51 is also absent; Module
            30 has no individual feature rows.
          </div>
        </div>
      </div>

      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search modules..."
          aria-label="Search master feature modules"
          className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
        />
      </label>

      <div className="flex items-center justify-between px-1">
        <h3 className="text-sm font-semibold">All modules ({visibleModules.length}/52)</h3>
        <span className="text-[11px] text-muted-foreground">
          Specification entries: 1,751 mapped
        </span>
      </div>

      <div className="space-y-2">
        {visibleModules.map((module) => {
          const isOpen = expanded === module.id;
          return (
            <div
              key={module.id}
              className="overflow-hidden rounded-xl border border-border bg-background"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setExpanded(isOpen ? null : module.id)}
                className="flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-muted/50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                  {String(module.id).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">
                    Module {String(module.id).padStart(2, "0")}: {module.name}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {module.summary}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-bold tabular-nums">{module.entries}</span>
                  <span className="block text-[10px] text-muted-foreground">entries</span>
                </span>
                {isOpen ? (
                  <ChevronDown className="h-4 w-4 shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0" />
                )}
              </button>
              {isOpen && (
                <div className="border-t border-border bg-muted/20 px-3 py-3 text-xs text-muted-foreground">
                  <p>{module.summary}</p>
                  <p className="mt-2 font-medium text-foreground">
                    {module.entries > 0
                      ? `${module.entries} specification entries mapped from the source sheet.`
                      : "No individual feature-ID rows mapped in the source sheet."}
                  </p>
                  {module.note && (
                    <p className="mt-2 rounded-lg bg-background p-2">{module.note}</p>
                  )}
                  <p className="mt-2">
                    Implementation status is not marked VERIFIED here. Each option still needs UI,
                    behavior, API, database, privacy/security and Android + Web test evidence.
                  </p>
                </div>
              )}
            </div>
          );
        })}
        {visibleModules.length === 0 && (
          <p className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
            No matching module found.
          </p>
        )}
      </div>
    </section>
  );
}
