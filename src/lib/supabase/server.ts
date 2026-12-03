import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

function envOrThrow(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}

/**
 * Server-side Supabase client bound to the request cookies.
 * Uses the publishable key, so RLS applies — public reads only,
 * plus whatever the current user's session is allowed to do.
 */
export async function createServerSupabaseClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();
  return createServerClient(
    envOrThrow("NEXT_PUBLIC_SUPABASE_URL"),
    envOrThrow("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>
        ) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component — safe to ignore; middleware refreshes.
          }
        },
      },
    }
  );
}

/** Returns the authenticated user's email, or null. */
export async function getSessionEmail(): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  return data.user?.email ?? null;
}

/** True when the current session belongs to an admin (email in admin_users). */
export async function isAdminSession(): Promise<boolean> {
  const email = await getSessionEmail();
  if (!email) return false;
  // Use the server-only secret client (bypasses RLS) with a case-insensitive
  // match, so a differently-cased email in admin_users still resolves.
  const { createAdminClient } = await import("./admin");
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("admin_users")
    .select("email")
    .ilike("email", email)
    .maybeSingle();
  return !!data;
}
