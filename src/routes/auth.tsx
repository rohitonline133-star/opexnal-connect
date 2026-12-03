import { createFileRoute, Outlet } from "@tanstack/react-router";
import { OpexnalMark, OpexnalWordmark } from "@/components/opexnal/logo";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Opexnal — Account Access" },
      { name: "description", content: "Sign in or create your Opexnal account." },
    ],
  }),
  component: AuthLayout,
});

export function AuthLayout() {
  return (
    <div className="min-h-screen bg-white px-5 py-6 font-sans text-[#262626] selection:bg-blue-100">
      <main className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-[430px] flex-col justify-center gap-8">
        <div className="flex flex-col items-center gap-3" aria-label="Opexnal">
          <OpexnalMark className="h-[76px] w-[76px] rounded-[22px]" />
          <OpexnalWordmark className="text-[34px] italic leading-none" />
        </div>
        <Outlet />
      </main>
    </div>
  );
}
