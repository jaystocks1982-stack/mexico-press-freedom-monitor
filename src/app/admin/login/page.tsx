import { redirect } from "next/navigation";
import { getSessionEmail, isAdminSession } from "@/lib/supabase/server";
import { LoginForm } from "@/components/admin/login-form";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const email = await getSessionEmail();
  if (email && (await isAdminSession())) redirect("/admin");

  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <main className="mx-auto flex w-full max-w-editorial flex-col items-center px-4 py-24 sm:px-6">
      <LoginForm initialError={error} />
    </main>
  );
}
