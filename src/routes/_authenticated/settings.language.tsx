import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { AppShell, ScreenHeader } from "@/components/opexnal/app-shell";
import { useLocale } from "@/components/opexnal/locale-provider";
import { SUPPORTED_LOCALES } from "@/lib/supported-locales";

export const Route = createFileRoute("/_authenticated/settings/language")({
  head: () => ({
    meta: [
      { title: "Language & Regional Settings — Opexnal" },
      {
        name: "description",
        content: "Select preferred language and translation settings on Opexnal.",
      },
    ],
  }),
  component: SettingsLanguagePage,
});

function SettingsLanguagePage() {
  const navigate = useNavigate();
  const { locale, changeLocale, t } = useLocale();

  const handleSelect = (code: string, name: string) => {
    changeLocale(code);
    toast.success(`${t("languageSaved")}: ${name}`);
  };

  return (
    <AppShell activeTab="profile">
      <div className="min-h-screen bg-black text-white pb-20 max-w-xl mx-auto">
        <ScreenHeader
          title={t("languageTitle")}
          showBack
          onBack={() => navigate({ to: "/settings" })}
        />

        <div className="p-4 space-y-3">
          <p className="text-xs text-gray-400">{t("languageDescription")}</p>

          <p
            role="status"
            className="rounded-lg border border-amber-700/40 bg-amber-950/20 p-3 text-[11px] leading-relaxed text-amber-200"
          >
            {t("translationCoverageNotice")}
          </p>

          <div className="space-y-1.5">
            {SUPPORTED_LOCALES.map((language) => (
              <button
                key={language.code}
                type="button"
                onClick={() => handleSelect(language.code, language.name)}
                aria-pressed={locale === language.code}
                className={`w-full p-3.5 rounded-xl border flex items-center justify-between transition text-xs ${
                  locale === language.code
                    ? "bg-purple-950/30 border-purple-800/80 text-white"
                    : "bg-[#121212] border-[#262626] text-gray-300 hover:bg-[#1a1a1a]"
                }`}
              >
                <span className="text-left">
                  <span className="font-semibold text-white block">{language.name}</span>
                  <span className="text-[11px] text-gray-400">{language.native}</span>
                </span>
                {locale === language.code && <Check className="w-4 h-4 text-purple-400" />}
              </button>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
