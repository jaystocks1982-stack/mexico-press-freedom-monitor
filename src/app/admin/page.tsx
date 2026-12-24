import { redirect } from "next/navigation";
import { getSessionEmail, isAdminSession } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { NativeAdminGuard } from "@/components/admin/native-admin-guard";
import type { Article, BlogPost, ScrapeLog, Source } from "@/lib/types";

import { DEFAULT_PAGE_SIZE, pageRange } from "@/lib/adminArticles";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const email = await getSessionEmail();
  if (!email) redirect("/admin/login");
  if (!(await isAdminSession())) redirect("/admin/login?error=not-admin");

  const supabase = createAdminClient();

  const { from, to } = pageRange(1, DEFAULT_PAGE_SIZE);
  const [articlesRes, articlesTotalRes, articlesTotalAllRes, sourcesRes, logsRes, postsRes] = await Promise.all([
    supabase
      .from("articles")
      .select("*", { count: "exact" })
      .order("published_at", { ascending: false })
      .range(from, to),
    supabase
      .from("articles")
      .select("id", { count: "exact", head: true }),
    supabase
      .from("articles")
      .select("id", { count: "exact", head: true }),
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
      <NativeAdminGuard />
        <AdminDashboard
        email={email}
        initialArticles={(articlesRes.data ?? []) as Article[]}
        initialArticlesTotal={articlesTotalRes.count ?? articlesRes.data?.length ?? 0}
        initialArticlesTotalAll={articlesTotalAllRes.count ?? 0}
        initialSources={(sourcesRes.data ?? []) as Source[]}
        initialLogs={(logsRes.data ?? []) as ScrapeLog[]}
        initialPosts={(postsRes.data ?? []) as BlogPost[]}
      />
    </main>
  );
}
