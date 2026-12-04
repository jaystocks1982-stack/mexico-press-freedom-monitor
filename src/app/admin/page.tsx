import { redirect } from "next/navigation";
import { getSessionEmail, isAdminSession } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import type { Article, BlogPost, ScrapeLog, Source } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const email = await getSessionEmail();
  if (!email) redirect("/admin/login");
  if (!(await isAdminSession())) redirect("/admin/login?error=not-admin");

  const supabase = createAdminClient();

  const [articlesRes, sourcesRes, logsRes, postsRes] = await Promise.all([
    supabase
      .from("articles")
      .select("*")
      .order("published_at", { ascending: false })
      .limit(100),
    supabase.from("sources").select("*").order("name"),
    supabase
      .from("scrape_logs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(10),
    supabase.from("blog_posts").select("*").order("created_at", { ascending: false }),
  ]);

  return (
    <main className="mx-auto w-full max-w-editorial px-4 py-8 sm:px-6">
      <AdminDashboard
        email={email}
        initialArticles={(articlesRes.data ?? []) as Article[]}
        initialSources={(sourcesRes.data ?? []) as Source[]}
        initialLogs={(logsRes.data ?? []) as ScrapeLog[]}
        initialPosts={(postsRes.data ?? []) as BlogPost[]}
      />
    </main>
  );
}
