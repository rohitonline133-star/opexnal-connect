import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BarChart3,
  BookOpen,
  ChevronLeft,
  CircleDollarSign,
  Gift,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppShell, ScreenHeader } from "@/components/opexnal/app-shell";

export const Route = createFileRoute("/_authenticated/creator")({
  head: () => ({
    meta: [
      { title: "Professional Creator Dashboard — Opexnal" },
      {
        name: "description",
        content:
          "Review creator insights, planned earning programs and bonus categories on Opexnal.",
      },
    ],
  }),
  component: CreatorDashboardPage,
});

type CreatorTab = "insights" | "programs" | "bonuses";

function CreatorDashboardPage() {
  const [activeTab, setActiveTab] = useState<CreatorTab>("insights");

  return (
    <AppShell
      header={
        <ScreenHeader
          title="Professional Dashboard"
          left={
            <Link
              to="/settings"
              aria-label="Back"
              className="text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="h-5 w-5" />
            </Link>
          }
        />
      }
    >
      <main className="mx-auto max-w-md space-y-4 px-4 py-4">
        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1">
          {(
            [
              { id: "insights", label: "Insights", icon: BarChart3 },
              { id: "programs", label: "Earning programs", icon: CircleDollarSign },
              { id: "bonuses", label: "Bonuses", icon: Gift },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={activeTab === tab.id}
                className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition-colors ${
                  activeTab === tab.id
                    ? "bg-card text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === "insights" && (
          <section className="space-y-3">
            <div className="rounded-3xl border border-border bg-card p-4">
              <div className="mb-2 flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary" />
                <h2 className="text-sm font-bold">Creator insights</h2>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                Reach, impressions, engagement and audience analytics will appear here when the
                production analytics service is connected. No sample figures are presented as real
                account data.
              </p>
              <span className="mt-3 inline-flex rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold text-amber-500">
                Analytics connection pending
              </span>
            </div>
            <div className="rounded-3xl border border-border bg-card p-4">
              <div className="mb-2 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                <h2 className="text-sm font-bold">Account status</h2>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                Creator programs are planning-only until their rules, funding, eligibility and
                review process are approved and published.
              </p>
            </div>
          </section>
        )}

        {activeTab === "programs" && (
          <section className="space-y-3">
            <div className="rounded-3xl border border-border bg-card p-4">
              <div className="mb-2 flex items-center gap-2">
                <CircleDollarSign className="h-5 w-5 text-primary" />
                <h2 className="text-sm font-bold">Opexnal earning programs</h2>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                Explore all 20 proposed earning programs and their funding and eligibility
                requirements. These are not active offers and do not guarantee earnings.
              </p>
              <Link
                to="/monetization"
                className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground"
              >
                View all 20 programs
              </Link>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-3">
              <p className="text-xs font-semibold">No live earnings or payouts</p>
              <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                This dashboard does not collect payment details, connect bank accounts or submit
                payout requests. Any future financial service requires separate legal and provider
                approval.
              </p>
            </div>
          </section>
        )}

        {activeTab === "bonuses" && (
          <section className="space-y-3">
            <div className="rounded-3xl border border-border bg-card p-4">
              <div className="mb-2 flex items-center gap-2">
                <Gift className="h-5 w-5 text-primary" />
                <h2 className="text-sm font-bold">Creator bonus categories</h2>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                Review the eight proposed bonus categories. A bonus is not payable unless a campaign
                is funded, approved and published with clear criteria.
              </p>
              <Link
                to="/bonuses"
                className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground"
              >
                View all 8 bonus types
              </Link>
            </div>
          </section>
        )}

        <div className="rounded-2xl border border-border bg-surface p-3">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <BookOpen className="h-4 w-4 text-primary" />
            <span>Creator learning and setup</span>
          </div>
          <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
            Learn the program rules before participating. Opexnal will show an offer here only after
            its funding source, campaign limits and review policy are confirmed.
          </p>
          <Link
            to="/ai"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Open Opexnal AI
          </Link>
        </div>
      </main>
    </AppShell>
  );
}
