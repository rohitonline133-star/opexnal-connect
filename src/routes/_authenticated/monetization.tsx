import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Award,
  BadgeCheck,
  BookOpen,
  Gift,
  HeartHandshake,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Star,
  Video,
} from "lucide-react";
import { AppShell, ScreenHeader } from "@/components/opexnal/app-shell";

export const Route = createFileRoute("/_authenticated/monetization")({
  head: () => ({
    meta: [
      { title: "Creator Earnings — Opexnal" },
      {
        name: "description",
        content: "Explore Opexnal creator earning programs and eligibility rules.",
      },
    ],
  }),
  component: MonetizationPage,
});

const programs = [
  { title: "Reels Performance Rewards", group: "Opexnal Rewards", icon: Video },
  { title: "Video Views Rewards", group: "Opexnal Rewards", icon: Video },
  { title: "Gifts", group: "Fan Support", icon: Gift },
  { title: "Live Support", group: "Fan Support", icon: HeartHandshake },
  { title: "Creator Subscriptions", group: "Fan Support", icon: Star },
  { title: "Paid Exclusive Content", group: "Creator Products", icon: BookOpen },
  { title: "Ads Revenue Share", group: "Partner Revenue", icon: Megaphone },
  { title: "Brand Deals", group: "Partner Revenue", icon: BadgeCheck },
  { title: "Creator Marketplace", group: "Partner Revenue", icon: BadgeCheck },
  { title: "Affiliate Earnings", group: "Partner Revenue", icon: Sparkles },
  { title: "Tips", group: "Fan Support", icon: HeartHandshake },
  { title: "Content Licensing", group: "Creator Products", icon: BookOpen },
  { title: "Digital Products", group: "Creator Products", icon: BookOpen },
  { title: "Paid Events", group: "Creator Products", icon: Star },
  { title: "Creator Challenge Rewards", group: "Opexnal Rewards", icon: Award },
  { title: "Weekly Performance Rewards", group: "Opexnal Rewards", icon: Award },
  { title: "Monthly Creator Awards", group: "Opexnal Rewards", icon: Award },
  { title: "Original Content Rewards", group: "Opexnal Rewards", icon: Sparkles },
  { title: "Community Engagement Rewards", group: "Opexnal Rewards", icon: HeartHandshake },
  { title: "Opexnal Campaign Rewards", group: "Opexnal Rewards", icon: Megaphone },
];

function MonetizationPage() {
  const navigate = useNavigate();

  return (
    <AppShell activeTab="profile">
      <div className="min-h-screen bg-black text-white pb-20 max-w-xl mx-auto">
        <ScreenHeader
          title="Creator Earnings"
          showBack
          onBack={() => navigate({ to: "/professional" })}
        />

        <div className="p-4 space-y-5">
          <div className="p-4 bg-[#121212] border border-[#343434] rounded-2xl flex items-start gap-3">
            <ShieldCheck className="w-6 h-6 text-sky-400 shrink-0" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-white">Program information</h2>
              <p className="text-xs leading-5 text-gray-300">
                These are planned earning programs, not active offers. Availability, funding,
                eligibility and rules must be approved before a program can launch. Earnings are
                never guaranteed.
              </p>
              <p className="text-xs leading-5 text-gray-400">
                Payment collection and payouts are unavailable here. Real-money services require an
                eligible adult-owned provider account and applicable legal checks.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Earning program catalog
            </h3>
            <span className="text-[11px] text-gray-500">{programs.length} programs</span>
          </div>

          <div className="space-y-2">
            {programs.map((program, index) => {
              const Icon = program.icon;
              return (
                <div
                  key={program.title}
                  className="p-3 bg-[#121212] border border-[#262626] rounded-xl flex items-center gap-3"
                >
                  <div className="p-2 rounded-lg bg-[#202020] text-gray-300 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-semibold text-white">
                      {index + 1}. {program.title}
                    </h4>
                    <p className="text-[11px] text-gray-500">{program.group}</p>
                  </div>
                  <span className="text-[10px] px-2 py-1 rounded-full border border-[#454545] text-gray-400">
                    Planned
                  </span>
                </div>
              );
            })}
          </div>

          <div className="p-4 bg-[#121212] border border-[#262626] rounded-2xl">
            <div className="flex items-center gap-2 mb-2">
              <BookOpen className="w-4 h-4 text-sky-400" />
              <h3 className="text-xs font-semibold text-white">How creator earnings work</h3>
            </div>
            <ol className="list-decimal pl-4 space-y-2 text-xs leading-5 text-gray-400">
              <li>A program must publish its rules and confirm a real funding source.</li>
              <li>Eligible activity is reviewed for originality, policy compliance and fraud.</li>
              <li>Approved events are recorded in an auditable accounting ledger.</li>
              <li>Any future payout requires provider settlement and all required checks.</li>
            </ol>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
