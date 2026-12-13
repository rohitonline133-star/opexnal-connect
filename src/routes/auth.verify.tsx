import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Mail, Smartphone } from "lucide-react";
import { z } from "zod";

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
  const search = Route.useSearch();
  if (search.type === "phone") {
    return (
      <section className="w-full text-center text-[#262626]">
        <Smartphone className="mx-auto mb-4 h-10 w-10 text-[#0866ff]" />
        <h1 className="mb-2 text-2xl font-semibold">Phone verification</h1>
        <p className="mb-6 text-sm text-[#737373]">
          Phone verification is handled during signup. Start or resume account creation to request a secure
          SMS code.
        </p>
        <Link
          to="/auth/signup"
          className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#0866ff] text-sm font-semibold text-white"
        >
          Continue with email
        </Link>
      </section>
    );
  }
  if (search.verified === "1") {
    return (
      <section className="w-full text-center text-[#262626]">
        <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-emerald-600" />
        <h1 className="mb-2 text-2xl font-semibold">Email verified</h1>
        <p className="mb-6 text-sm text-[#737373]">
          Your email address has been confirmed. You can now log in.
        </p>
        <Link
          to="/auth/login"
          className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#0866ff] text-sm font-semibold text-white"
        >
          Log in
        </Link>
      </section>
    );
  }
  return (
    <section className="w-full text-center text-[#262626]">
      <Mail className="mx-auto mb-4 h-10 w-10 text-[#0866ff]" />
      <h1 className="mb-2 text-2xl font-semibold">Check your email</h1>
      <p className="mb-6 text-sm text-[#737373]">
        Open the verification link sent to your email address. The link expires after 30 minutes.
      </p>
      <Link
        to="/auth/login"
        className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#0866ff] text-sm font-semibold text-white"
      >
        Back to Log In
      </Link>
    </section>
  );
}
