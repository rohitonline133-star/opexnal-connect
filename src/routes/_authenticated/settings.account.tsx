import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { User, Mail, Phone, Calendar, ArrowLeft, Save, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { AppShell, ScreenHeader } from "@/components/opexnal/app-shell";
import { useSession } from "@/hooks/use-session";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getStoredSettings, updateSettings } from "@/lib/settings-store";
import { PHONE_COUNTRIES, countryFlag } from "@/lib/phone-countries";
import { useLocale } from "@/components/opexnal/locale-provider";

export const Route = createFileRoute("/_authenticated/settings/account")({
  head: () => ({
    meta: [
      { title: "Account Details — Settings — Opexnal" },
      {
        name: "description",
        content: "Manage personal details, contact info, and birth date on Opexnal.",
      },
    ],
  }),
  component: SettingsAccountPage,
});

function SettingsAccountPage() {
  const navigate = useNavigate();
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const { session, user } = useSession();
  const userId = user?.id || session?.user?.id || "";

  const { data: settings, isLoading } = useQuery({
    queryKey: ["settings", userId],
    enabled: Boolean(userId),
    queryFn: () => getStoredSettings(userId),
  });

  const [email, setEmail] = useState(settings?.email || user?.email || "");
  const [phone, setPhone] = useState(settings?.phone || "");
  const [phoneCountry, setPhoneCountry] = useState("IN");
  const [dob, setDob] = useState(settings?.dateOfBirth || "");
  const [recoveryEmail, setRecoveryEmail] = useState(settings?.recoveryEmail || "");

  useEffect(() => {
    if (!settings) return;
    setEmail(settings.email || user?.email || "");
    const savedPhone = settings.phone || "";
    const matchedCountry = PHONE_COUNTRIES.filter((country) =>
      savedPhone.startsWith(country.dialCode),
    ).sort((a, b) => b.dialCode.length - a.dialCode.length)[0];
    if (matchedCountry) {
      setPhoneCountry(matchedCountry.iso2);
      setPhone(savedPhone.slice(matchedCountry.dialCode.length));
    } else {
      setPhone(savedPhone);
    }
    setDob(settings.dateOfBirth || "");
    setRecoveryEmail(settings.recoveryEmail || "");
  }, [settings, user?.email]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      return updateSettings(userId, {
        email,
        phone: phone.trim().startsWith("+")
          ? phone.trim()
          : `${PHONE_COUNTRIES.find((country) => country.iso2 === phoneCountry)?.dialCode || "+91"}${phone.replace(/\D/g, "")}`,
        dateOfBirth: dob,
        recoveryEmail,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings", userId] });
      toast.success(t("saved"));
    },
    onError: () => {
      toast.error(t("saveFailed"));
    },
  });

  return (
    <AppShell activeTab="profile">
      <div className="min-h-screen bg-black text-white pb-20 max-w-xl mx-auto">
        <ScreenHeader
          title={t("accountDetails")}
          showBack
          onBack={() => navigate({ to: "/settings" })}
        />

        <div className="p-4 space-y-6">
          <div className="p-3.5 bg-[#121212] border border-[#262626] rounded-xl flex items-center gap-3 text-xs text-gray-300">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <p>{t("contactNotice")}</p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            {/* Email */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300">{t("primaryEmail")}</label>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-gray-400">
                  <Mail size={16} />
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full h-11 pl-10 pr-4 bg-[#121212] border border-[#262626] rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#8B5CF6] transition"
                />
              </div>
            </div>

            {/* Mobile Phone */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300">{t("mobilePhone")}</label>
              <div className="flex gap-2">
                <select
                  aria-label={t("countryCallingCode")}
                  value={phoneCountry}
                  onChange={(event) => setPhoneCountry(event.target.value)}
                  className="h-11 max-w-[48%] rounded-xl border border-[#262626] bg-[#121212] px-2 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                >
                  {PHONE_COUNTRIES.map((country) => (
                    <option key={country.iso2} value={country.iso2}>
                      {countryFlag(country.iso2)} {country.name} ({country.dialCode})
                    </option>
                  ))}
                </select>
                <div className="relative flex min-w-0 flex-1 items-center">
                  <span className="absolute left-3.5 text-gray-400">
                    <Phone size={16} />
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t("phoneNumberPlaceholder")}
                    className="h-11 w-full rounded-xl border border-[#262626] bg-[#121212] pl-10 pr-4 text-sm text-white placeholder-gray-500 transition focus:border-[#8B5CF6] focus:outline-none"
                  />
                </div>
              </div>
              <p className="text-[11px] text-gray-500">{t("phoneHint")}</p>
            </div>

            {/* Date of Birth */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300">{t("dateOfBirth")}</label>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-gray-400">
                  <Calendar size={16} />
                </span>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  required
                  className="w-full h-11 pl-10 pr-4 bg-[#121212] border border-[#262626] rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#8B5CF6] transition"
                />
              </div>
              <p className="text-[11px] text-gray-500">{t("ageHint")}</p>
            </div>

            {/* Recovery Email */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-300">{t("recoveryEmail")}</label>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-gray-400">
                  <Mail size={16} />
                </span>
                <input
                  type="email"
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="backup@example.com"
                  className="w-full h-11 pl-10 pr-4 bg-[#121212] border border-[#262626] rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#8B5CF6] transition"
                />
              </div>
              <p className="text-[11px] text-gray-500">{t("recoveryHint")}</p>
            </div>

            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="w-full h-11 mt-4 bg-gradient-to-r from-[#7C3AED] to-[#9333EA] hover:from-[#6D28D9] hover:to-[#7E22CE] text-white font-semibold text-sm rounded-xl transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saveMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{t("saveAccount")}</span>
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
