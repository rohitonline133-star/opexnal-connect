import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Mail, Smartphone } from "lucide-react";
import { z } from "zod";
import { useLocale } from "@/components/opexnal/locale-provider";

const verifySearchSchema = z.object({
  verified: z.enum(["1"]).optional(),
  type: z.enum(["email", "phone"]).optional().default("email"),
  contact: z.string().optional().default(""),
});

export const Route = createFileRoute("/auth/verify")({
  validateSearch: (search: Record<string, unknown>) => verifySearchSchema.parse(search),
  head: () => ({ meta: [{ title: "Verify Your Account — Opexnal" }] }),
  component: VerifyPage,
});

function VerifyPage() {
  const { t } = useLocale();
  const search = Route.useSearch();
  if (search.type === "phone") {
    return (
      <section className="w-full text-center text-[#262626]">
        <Smartphone className="mx-auto mb-4 h-10 w-10 text-[#0866ff]" />
        <h1 className="mb-2 text-2xl font-semibold">{t("phoneVerification")}</h1>
        <p className="mb-6 text-sm text-[#737373]">
          {t("phoneVerificationUnavailable")}
        </p>
        <Link
          to="/auth/signup"
          className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#0866ff] text-sm font-semibold text-white"
        >
          {t("continueWithEmail")}
        </Link>
      </section>
    );
  }
  if (search.verified === "1") {
    return (
      <section className="w-full text-center text-[#262626]">
        <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-emerald-600" />
        <h1 className="mb-2 text-2xl font-semibold">{t("emailVerified")}</h1>
        <p className="mb-6 text-sm text-[#737373]">
          Your email address has been confirmed. You can now log in.
        </p>
        <Link
          to="/auth/login"
          className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#0866ff] text-sm font-semibold text-white"
        >
          {t("logIn")}
        </Link>
      </section>
    );
  }
  return (
    <section className="w-full text-center text-[#262626]">
      <Mail className="mx-auto mb-4 h-10 w-10 text-[#0866ff]" />
      <h1 className="mb-2 text-2xl font-semibold">{t("checkEmail")}</h1>
      <p className="mb-6 text-sm text-[#737373]">
        {t("emailVerificationInstructions")}
      </p>
      <Link
        to="/auth/login"
        className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#0866ff] text-sm font-semibold text-white"
      >
        {t("backToLogin")}
      </Link>
    </section>
  );
}
