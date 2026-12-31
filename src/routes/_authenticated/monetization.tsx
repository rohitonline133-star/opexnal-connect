import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { AppShell, ScreenHeader } from "@/components/opexnal/app-shell";

export const Route = createFileRoute("/_authenticated/monetization")({
  head: () => ({
    meta: [
      { title: "Monetization — Opexnal" },
      {
        name: "description",
        content: "Monetization availability and eligibility information on Opexnal.",
      },
    ],
  }),
  component: MonetizationPage,
});

function MonetizationPage() {
  const navigate = useNavigate();

  return (
    <AppShell activeTab="profile">
      <div className="min-h-screen bg-black text-white pb-20 max-w-xl mx-auto">
        <ScreenHeader
          title="Monetization"
          showBack
          onBack={() => navigate({ to: "/professional" })}
        />

        <div className="p-4">
          <section
            className="rounded-2xl border border-[#383838] bg-[#121212] p-4"
            aria-live="polite"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-6 w-6 shrink-0 text-gray-300" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Monetization is not enabled
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                  Eligibility checks and payout services are not yet available on this account.
                </p>
              </div>
            </div>
            <p className="mt-4 text-xs leading-5 text-gray-400">
              Monetization is not automatically enabled based on age. Any future access requires
              verified eligibility and applicable policy checks. Accounts belonging to people
              under 18 cannot use creator earning or payout features.
            </p>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
