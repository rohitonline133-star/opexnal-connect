import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Award, CalendarDays, ShieldCheck, Sparkles } from "lucide-react";
import { AppShell, ScreenHeader } from "@/components/opexnal/app-shell";

export const Route = createFileRoute("/_authenticated/bonuses")({
  head: () => ({
    meta: [
      { title: "Creator Bonuses — Opexnal" },
      {
        name: "description",
        content: "Review planned Opexnal creator bonus categories and their rules.",
      },
    ],
  }),
  component: BonusesPage,
});

const bonuses = [
  ["Welcome Bonus", "A possible introductory campaign for eligible new creators."],
  ["First Post Bonus", "A possible reward for a qualifying original first post."],
  ["First Reel Bonus", "A possible reward for a qualifying original first reel."],
  ["Consistency Bonus", "A possible campaign for consistent, policy-compliant publishing."],
  ["Originality Bonus", "A possible reward for original work with rights confirmed."],
  ["Milestone Bonus", "A possible reward for verified creator milestones."],
  ["Seasonal Bonus", "A possible time-limited seasonal campaign."],
  ["Community Bonus", "A possible reward for authentic, positive community participation."],
];

function BonusesPage() {
  const navigate = useNavigate();

  return (
    <AppShell activeTab="profile">
      <div className="min-h-screen bg-black text-white pb-20 max-w-xl mx-auto">
        <ScreenHeader
          title="Creator Bonuses"
          showBack
          onBack={() => navigate({ to: "/monetization" })}
        />

        <div className="p-4 space-y-4">
          <div className="p-4 bg-[#121212] border border-[#343434] rounded-2xl flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-white">Bonus programs are planned</h2>
              <p className="text-xs text-gray-400 leading-5 mt-1">
                No bonus is currently promised or payable. Each campaign needs a published budget,
                dates, eligibility rules, review process and fraud checks before launch.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {bonuses.map(([title, description]) => (
              <div
                key={title}
                className="p-4 bg-[#121212] border border-[#262626] rounded-xl flex gap-3"
              >
                <div className="p-2 rounded-lg bg-[#202020] text-purple-300 h-fit">
                  <Award className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-semibold text-white">{title}</h3>
                    <span className="text-[10px] px-2 py-0.5 rounded-full border border-[#454545] text-gray-400">
                      Planned
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 leading-5 mt-1">{description}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 bg-[#121212] border border-[#262626] rounded-xl flex gap-3">
            <CalendarDays className="w-4 h-4 text-gray-400 shrink-0" />
            <p className="text-xs text-gray-400 leading-5">
              Campaign dates and progress will appear here only after a funded campaign is
              officially published.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-gray-500">
            <Sparkles className="w-3.5 h-3.5" />
            No fixed reward amount or income is guaranteed.
          </div>
        </div>
      </div>
    </AppShell>
  );
}
