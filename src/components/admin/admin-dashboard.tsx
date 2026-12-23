"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Pin,
  PinOff,
  Play,
  Plus,
  RefreshCw,
  Mail,
  X,
} from "lucide-react";
import { useLang } from "../providers";
import { BlogManager } from "./blog-manager";
import { createClient } from "@/lib/supabase/client";
import { MEXICAN_STATES } from "@/lib/scraper/tags";

import { toMexicoCityDateInput, todayInMexicoCity } from "@/lib/publishedAt";

import { DEFAULT_PAGE_SIZE, showingRange } from "@/lib/adminArticles";
import { formatDateTime } from "@/lib/utils";
import type { Article, BlogPost, IncidentType, Lang, ScrapeLog, ScrapeResult, Source, SourceType } from "@/lib/types";

const INCIDENT_TYPES: IncidentType[] = [
  "violence_attack",
  "killing",
  "judicial_harassment",
  "censorship_surveillance",
  "policy_protection",
  "general",
];
const SOURCE_TYPES: SourceType[] = ["watchdog", "national", "regional", "international"];

type Tab = "scrape" | "articles" | "sources" | "blog";

export function AdminDashboard({
  email,
  initialArticles,
  initialArticlesTotal,
  initialArticlesTotalAll,
  initialSources,
  initialLogs,
  initialPosts,
}: {
  email: string;
  initialArticles: Article[];
  initialArticlesTotal: number;
  initialArticlesTotalAll: number;
  initialSources: Source[];
  initialLogs: ScrapeLog[];
  initialPosts: BlogPost[];
}) {
  const { lang, dict } = useLang();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("scrape");
  const [articlesTotalAll, setArticlesTotalAll] = useState(initialArticlesTotalAll);
  const [sources, setSources] = useState(initialSources);
  const [logs, setLogs] = useState(initialLogs);
  const [posts, setPosts] = useState(initialPosts);

  const signOut = async () => {
    await createClient().auth.signOut();
    router.push("/admin/login");
    router.refresh();
  };

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "scrape", label: dict.runScrape },
    { id: "articles", label: `${dict.articles} (${articlesTotalAll})` },
    { id: "sources", label: `${dict.sources} (${sources.length})` },
    { id: "blog", label: `${dict.blog.tab} (${posts.length})` },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold">{dict.adminDashboard}</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">{email}</p>
        </div>
        <button type="button" onClick={signOut} className="btn">
          {dict.logout}
        </button>
      </div>

      <div className="hairline mt-4 flex gap-1 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap px-4 py-2 text-sm font-semibold transition-colors ${
              tab === t.id
                ? "border-b-2 border-ink text-ink dark:border-neutral-200 dark:text-neutral-100"
                : "text-neutral-500 hover:text-ink dark:text-neutral-400 dark:hover:text-neutral-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "scrape" && (
        <ScrapePanel
          logs={logs}
          onLogsChanged={(l) => setLogs(l)}
          onScraped={() => {
            router.refresh();
          }}
        />
      )}
      {tab === "articles" && (
        <ArticlesPanel
          initialArticles={initialArticles}
          initialTotal={initialArticlesTotal}
          initialTotalAll={initialArticlesTotalAll}
        />
      )}
      {tab === "sources" && <SourcesPanel sources={sources} onChanged={setSources} />}
      {tab === "blog" && <BlogManager posts={posts} onChanged={setPosts} />}
    </div>
  );
}

/* ── Scrape tab ─────────────────────────────────────────────────────────── */

function ScrapePanel({
  logs,
  onLogsChanged,
  onScraped,
}: {
  logs: ScrapeLog[];
  onLogsChanged: (l: ScrapeLog[]) => void;
  onScraped: () => void;
}) {
  const { lang, dict } = useLang();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScrapeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [digestBusy, setDigestBusy] = useState(false);
  const [digestMsg, setDigestMsg] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/admin/scrape", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "scrape failed");
      setResult(data as ScrapeResult);
      const logsRes = await fetch("/api/admin/logs");
      if (logsRes.ok) onLogsChanged((await logsRes.json()).logs ?? []);
      onScraped();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const sendTestDigest = async () => {
    setDigestBusy(true);
    setDigestMsg(null);
    try {
      const res = await fetch("/api/alerts/send?test=1&force=1", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "send failed");
      const parts = [
        `Test digest: sent ${data.sent}/${data.recipientsMatched} recipient(s)`,
        `${data.articles} article(s)`,
        `from: ${data.from}`,
      ];
      if (data.failed?.length) parts.push(`errors: ${data.failed.join(" | ")}`);
      setDigestMsg(parts.join(" · "));
    } catch (e) {
      setDigestMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setDigestBusy(false);
    }
  };

  return (
    <section className="mt-6 space-y-6">
      <div className="flex items-center gap-3">
        <button type="button" onClick={run} disabled={busy} className="btn btn-primary">
          {busy ? <RefreshCw size={15} className="animate-spin" /> : <Play size={15} />}
          {busy ? dict.scraping : dict.runScrape}
        </button>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {result && !error && <p className="text-sm text-emerald-600 dark:text-emerald-400">{dict.scrapeDone}</p>}
        <button
          type="button"
          onClick={sendTestDigest}
          disabled={digestBusy}
          className="btn"
          title="Send a preview digest to your admin email"
        >
          <Mail size={15} /> {digestBusy ? dict.loading : "Send Test Digest Now"}
        </button>
      </div>
      {digestMsg && (
        <p className="text-sm text-neutral-600 dark:text-neutral-300">{digestMsg}</p>
      )}

      {result && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label={dict.fetched} value={result.itemsFetched} />
          <Stat label={dict.filtered} value={result.itemsFiltered} />
          <Stat label={dict.added} value={result.itemsAdded} />
          <Stat label={dict.duplicates} value={result.duplicates} />
        </div>
      )}
      {result && result.errors.length > 0 && (
        <details className="rounded-md border border-neutral-200 p-3 text-sm dark:border-neutral-700">
          <summary className="cursor-pointer font-semibold">{dict.errors} ({result.errors.length})</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-neutral-600 dark:text-neutral-300">
            {result.errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </details>
      )}
      {result && (
        <details className="rounded-md border border-neutral-200 p-3 text-sm dark:border-neutral-700">
          <summary className="cursor-pointer font-semibold">{dict.perSource}</summary>
          <table className="mt-2 w-full text-left text-xs">
            <thead>
              <tr className="text-neutral-500">
                <th className="py-1 pr-3">Source</th>
                <th className="py-1 pr-3">{dict.fetched}</th>
                <th className="py-1 pr-3">{dict.added}</th>
                <th className="py-1 pr-3">{dict.rejected}</th>
                <th className="py-1">{dict.errors}</th>
              </tr>
            </thead>
            <tbody>
              {result.perSource.map((s, i) => (
                <tr key={i} className="border-t border-neutral-100 dark:border-neutral-800">
                  <td className="max-w-[16rem] truncate py-1 pr-3" title={s.name}>{s.name}</td>
                  <td className="py-1 pr-3">{s.fetched}</td>
                  <td className="py-1 pr-3">{s.accepted}</td>
                  <td className="py-1 pr-3 text-neutral-500" title={s.rejected ? Object.entries(s.rejected).map(([k, v]) => `${k}:${v}`).join(", ") : ""}>
                    {s.rejected
                      ? Object.entries(s.rejected).map(([k, v]) => `${k}:${v}`).join(" ")
                      : ""}
                  </td>
                  <td className="py-1 text-red-600 dark:text-red-400">{s.error ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}

      <div>
        <h2 className="mb-2 font-serif text-lg font-semibold">{dict.scrapeLogs}</h2>
        {logs.length === 0 ? (
          <p className="text-sm text-neutral-500">{dict.noLogs}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-neutral-500">
                <th className="py-1 pr-3">{dict.lastRun}</th>
                <th className="py-1 pr-3">Trigger</th>
                <th className="py-1 pr-3">{dict.fetched}</th>
                <th className="py-1 pr-3">{dict.filtered}</th>
                <th className="py-1">{dict.added}</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="hairline">
                  <td className="py-2 pr-3">{formatDateTime(l.started_at, lang)}</td>
                  <td className="py-2 pr-3">{l.triggered_by}</td>
                  <td className="py-2 pr-3">{l.items_fetched}</td>
                  <td className="py-2 pr-3">{l.items_filtered}</td>
                  <td className="py-2">{l.items_added}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-neutral-200 p-3 dark:border-neutral-700">
      <p className="text-2xl font-semibold">{value}</p>
      <p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p>
    </div>
  );
}

/* ── Articles tab ───────────────────────────────────────────────────────── */

function ArticlesPanel({
  initialArticles,
  initialTotal,
  initialTotalAll,
}: {
  initialArticles: Article[];
  initialTotal: number;
  initialTotalAll: number;
}) {
  const { lang, dict } = useLang();
  const [editing, setEditing] = useState<Article | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [filter, setFilter] = useState<"all" | "hidden" | "featured" | "noimage">("all");
  const [query, setQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = DEFAULT_PAGE_SIZE;
  const [list, setList] = useState<Article[]>(initialArticles);
  const [total, setTotal] = useState(initialTotal);
  const [totalAll, setTotalAll] = useState(initialTotalAll);
  const [loading, setLoading] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [patchError, setPatchError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);
  const [translateBusy, setTranslateBusy] = useState(false);
  const [translateMsg, setTranslateMsg] = useState<string | null>(null);
  const [imgBusy, setImgBusy] = useState(false);
  const [imgMsg, setImgMsg] = useState<string | null>(null);
  const [imgEditing, setImgEditing] = useState<Article | null>(null);

  // One-click backfill: translate all ES articles whose title_en is NULL
  // and all EN articles whose title_es is NULL.
  const backfillTranslations = async () => {
    if (translateBusy) return;
    setTranslateBusy(true);
    setTranslateMsg(null);
    try {
      const res = await fetch("/api/admin/backfill-translations", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setTranslateMsg(
          dict.translateResult
            .replace("{t}", String(data.translatedEn ?? data.translated ?? 0))
            .replace("{u}", String(data.translatedEs ?? 0))
            .replace("{s}", String(data.scanned))
            .replace("{r}", String(data.remaining))
        );
        if (data.apiError) setTranslateMsg((m) => `${m} — API error: ${data.apiError}`);
        else if (data.hint) setTranslateMsg((m) => `${m} — ${data.hint}`);
      } else {
        setTranslateMsg(`⚠ ${data.error ?? res.statusText}`);
      }
    } catch (e) {
      setTranslateMsg(`⚠ ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setTranslateBusy(false);
    }
  };

  // One-click thumbnail backfill: populate image_url for existing articles
  // scraped before image support (og:image / twitter:image per article page).
  const backfillImages = async () => {
    if (imgBusy) return;
    setImgBusy(true);
    setImgMsg(null);
    try {
      const res = await fetch("/api/admin/backfill-images", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setImgMsg(
          dict.backfillImagesResult
            .replace("{u}", String(data.updated ?? 0))
            .replace("{c}", String(data.checked ?? 0))
            .replace("{r}", String(data.remaining ?? 0)) +
          (data.sampleErrors?.length ? ` — e.g. ${data.sampleErrors[0]}` : "")
        );
      } else {
        setImgMsg(`⚠ ${data.error ?? res.statusText}`);
      }
    } catch (e) {
      setImgMsg(`⚠ ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setImgBusy(false);
    }
  };

  // debounce the search box
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  // (re)fetch the current page whenever page/filter/search changes
  const reload = async (p = page, f = filter, q = debouncedQ) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ page: String(p), pageSize: String(pageSize), filter: f });
      if (q) sp.set("q", q);
      const res = await fetch(`/api/admin/articles?${sp}`);
      if (res.ok) {
        const data = await res.json();
        setList(data.articles ?? []);
        setTotal(data.total ?? 0);
        setTotalAll(data.totalAll ?? 0);
      }
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    reload(page, filter, debouncedQ);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filter, debouncedQ]);

  const gotoFilter = (f: "all" | "hidden" | "featured" | "noimage") => {
    setFilter(f);
    setPage(1);
  };

  const patch = async (id: string, patchBody: Record<string, unknown>) => {
    setPatchError(null);
    const res = await fetch("/api/admin/articles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patchBody }),
    });
    if (res.ok) {
      const { article } = await res.json();
      setList((cur) =>
        cur.map((a) =>
          a.id === id ? article : patchBody.is_featured === true ? { ...a, is_featured: false } : a
        )
      );
      reload();
    } else {
      let msg = `${res.status} ${res.statusText}`;
      try {
        const data = await res.json();
        if (data.error) msg = String(data.error);
      } catch { /* keep status text */ }
      setPatchError(msg);
    }
  };

  const removeArticle = async (a: Article) => {
    setPatchError(null);
    setDeleteMsg(null);
    const res = await fetch(`/api/admin/articles?id=${a.id}`, { method: "DELETE" });
    if (res.ok) {
      setList((cur) => cur.filter((x) => x.id !== a.id));
      setConfirmDeleteId(null);
      setDeleteMsg(dict.articleDeleted);
      setTimeout(() => setDeleteMsg((cur) => (cur === dict.articleDeleted ? null : cur)), 4000);
      if (page > 1 && list.length === 1) setPage(page - 1);
      else reload();
    } else {
      let msg = `${res.status} ${res.statusText}`;
      try {
        const data = await res.json();
        if (data.error) msg = String(data.error);
      } catch { /* keep status */ }
      setPatchError(msg);
      setConfirmDeleteId(null);
    }
  };

  // One-click "Copy for X": EN headline + URL; ES headline gets an (ES) tag.
  const copyForX = async (a: Article) => {
    const text =
      a.language === "es" ? `${a.title} (ES)\n${a.url}` : `${a.title}\n${a.url}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(a.id);
      setTimeout(() => setCopiedId((cur) => (cur === a.id ? null : cur)), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  const { from, to } = showingRange(page, pageSize, total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const visible = list;

  return (
    <section className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-neutral-300 dark:border-neutral-700">
          {(["all", "featured", "hidden", "noimage"] as const).map((f, i) => (
            <button
              key={f}
              type="button"
              onClick={() => gotoFilter(f)}
              className={`px-3 py-1.5 text-xs font-semibold capitalize ${
                i === 0 ? "rounded-l-md" : i === 3 ? "rounded-r-md" : ""
              } ${filter === f ? "bg-ink text-paper dark:bg-neutral-200 dark:text-charcoal" : "text-neutral-500 dark:text-neutral-400"}`}
            >
              {f === "all" ? dict.allLanguages === "All" ? "All" : "Todos" : f === "featured" ? dict.featured : f === "hidden" ? dict.hidden : dict.noImage}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="input !w-auto min-w-52 flex-1 sm:max-w-xs"
          placeholder={dict.searchArticles}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
          aria-label={dict.searchArticles}
        />
        <button
          type="button"
          onClick={backfillTranslations}
          disabled={translateBusy}
          className="btn disabled:opacity-60"
          title="Translate ES articles that have no title_en yet"
        >
          {translateBusy ? dict.translateRunning : dict.translateBtn}
        </button>
        <button
          type="button"
          onClick={backfillImages}
          disabled={imgBusy}
          className="btn disabled:opacity-60"
          title="Fetch og:image / twitter:image for articles with no thumbnail yet"
        >
          {imgBusy ? dict.backfillImagesRunning : dict.backfillImagesBtn}
        </button>
        <button type="button" onClick={() => setShowAdd(true)} className="btn ml-auto">
          <Plus size={15} /> {dict.addArticle}
        </button>
      </div>
      {translateMsg && (
        <p role="status" className="rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-600 dark:border-neutral-700 dark:text-neutral-300">
          {translateMsg}
        </p>
      )}
      {imgMsg && (
        <p role="status" className="rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-600 dark:border-neutral-700 dark:text-neutral-300">
          {imgMsg}
        </p>
      )}
      {patchError && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {patchError}
        </p>
      )}
      {deleteMsg && (
        <p role="status" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          {deleteMsg}
        </p>
      )}
      {confirmDeleteId && (
        <p role="status" className="text-xs text-amber-600 dark:text-amber-400">
          {dict.confirmDeleteArticle}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-neutral-500">{dict.noArticles}</p>
      ) : (
        <ul className={`divide-y divide-neutral-200 dark:divide-neutral-800 ${loading ? "opacity-60 transition-opacity" : ""}`}>
          {visible.map((a) => (
            <li key={a.id} className={`py-3 ${a.is_hidden ? "opacity-50" : ""}`}>
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <span className="font-semibold text-neutral-700 dark:text-neutral-300">{a.source_name}</span>
                <span className="chip !py-px font-bold">{dict.languageBadge[a.language]}</span>
                {a.state && <span className="chip">{a.state}</span>}
                {a.incident_type && <span className="chip">{dict.incidents[a.incident_type]}</span>}
                {a.is_featured && <span className="chip border-amber-400 text-amber-600">{dict.featured}</span>}
                {a.is_hidden && <span className="chip border-red-300 text-red-600">{dict.hidden}</span>}
                {a.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={a.image_url}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-6 w-9 rounded-sm border border-black/10 object-cover dark:border-white/10"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                  />
                ) : (
                  <span className="chip border-dashed">{dict.noImage}</span>
                )}
                <span className="ml-auto">{formatDateTime(a.published_at, lang)}</span>
              </div>
              <a
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block font-serif text-base font-semibold leading-snug hover:underline"
              >
                {a.title}
              </a>
              <div className="mt-2 flex flex-wrap gap-2">
                <ActionBtn
                  onClick={() => patch(a.id, { is_hidden: !a.is_hidden })}
                  icon={a.is_hidden ? <Eye size={13} /> : <EyeOff size={13} />}
                  title={dict.confirmDeleteArticle}
                >
                  {a.is_hidden ? dict.unhide : dict.hide}
                </ActionBtn>
                <ActionBtn onClick={() => patch(a.id, { is_featured: !a.is_featured })} icon={a.is_featured ? <PinOff size={13} /> : <Pin size={13} />}>
                  {a.is_featured ? dict.unfeature : dict.feature}
                </ActionBtn>
                <ActionBtn
                  onClick={() => copyForX(a)}
                  icon={copiedId === a.id ? <Check size={13} /> : <Copy size={13} />}
                >
                  {copiedId === a.id ? dict.copied : dict.copyForX}
                </ActionBtn>
                <ActionBtn onClick={() => setEditing(a)}>{dict.edit}</ActionBtn>
                <ActionBtn onClick={() => setImgEditing(a)} icon={<ImageIcon size={13} />}>
                  {dict.imageBtn}
                </ActionBtn>
                {confirmDeleteId === a.id ? (
                  <>
                    <ActionBtn onClick={() => removeArticle(a)}>
                      <span className="text-red-600 dark:text-red-400">{dict.deleteArticle} ✓</span>
                    </ActionBtn>
                    <ActionBtn onClick={() => setConfirmDeleteId(null)}>{dict.cancel}</ActionBtn>
                  </>
                ) : (
                  <ActionBtn onClick={() => { setConfirmDeleteId(a.id); setPatchError(null); }}>
                    <span className="text-red-500 hover:text-red-700 dark:text-red-400">{dict.deleteArticle}</span>
                  </ActionBtn>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* pagination */}
      <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-3 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
        <span>
          {dict.showingArticles
            .replace("{from}", String(from))
            .replace("{to}", String(to))
            .replace("{total}", String(total))}
          {totalAll !== total ? ` · ${dict.articles} (${totalAll})` : ""}
        </span>
        <div className="ml-auto flex gap-2">
          <button type="button" className="btn !px-2.5 !py-1 text-xs" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>
            ← {dict.previous}
          </button>
          <span className="px-1 py-1">{page} / {totalPages}</span>
          <button type="button" className="btn !px-2.5 !py-1 text-xs" disabled={page >= totalPages || loading} onClick={() => setPage(page + 1)}>
            {dict.next} →
          </button>
        </div>
      </div>

      {showAdd && (
        <AddArticleModal
          onClose={() => setShowAdd(false)}
          onAdded={() => { setShowAdd(false); setPage(1); reload(1, filter, debouncedQ); }}
        />
      )}
      {editing && (
        <EditArticleModal
          article={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {imgEditing && (
        <EditImageModal
          article={imgEditing}
          onClose={() => setImgEditing(null)}
          onSaved={() => {
            setImgEditing(null);
            reload();
          }}
        />
      )}
    </section>
  );
}
function ActionBtn({
  children,
  onClick,
  icon,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  icon?: React.ReactNode;
  title?: string;
}) {
  return (
    <button type="button" onClick={onClick} title={title} className="btn !px-2 !py-1 !text-xs">
      {icon} {children}
    </button>
  );
}

function EditArticleModal({
  article,
  onClose,
  onSaved,
}: {
  article: Article;
  onClose: () => void;
  onSaved: (a: Article) => void;
}) {
  const { lang, dict } = useLang();
  const [form, setForm] = useState({
    title: article.title,
    url: article.url,
    source_name: article.source_name,
    summary: article.summary ?? "",
    language: article.language,
    state: article.state ?? "Nacional",
    incident_type: article.incident_type ?? "general",
    published_date: toMexicoCityDateInput(article.published_at),
    title_en: article.title_en ?? "",
    summary_en: article.summary_en ?? "",
    title_es: article.title_es ?? "",
    summary_es: article.summary_es ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    setBusy(true);
    const res = await fetch("/api/admin/articles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: article.id, ...form, published_at: form.published_date || undefined }),
    });
    setBusy(false);
    if (res.ok) onSaved((await res.json()).article);
    else onClose();
  };

  return (
    <Modal title={dict.edit} onClose={onClose}>
      <div className="space-y-3">
        <Field label={dict.fieldTitle}>
          <input className="input" value={form.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label={dict.fieldUrl}>
          <input className="input" value={form.url} onChange={(e) => set({ url: e.target.value })} />
        </Field>
        <Field label={dict.fieldSource}>
          <input className="input" value={form.source_name} onChange={(e) => set({ source_name: e.target.value })} />
        </Field>
        <Field label={dict.summary}>
          <textarea className="input" rows={3} value={form.summary} onChange={(e) => set({ summary: e.target.value })} />
        </Field>
        <Field label={dict.fieldTitleEn}>
          <input className="input" value={form.title_en} onChange={(e) => set({ title_en: e.target.value })} />
        </Field>
        <Field label={dict.fieldSummaryEn}>
          <textarea className="input" rows={2} value={form.summary_en} onChange={(e) => set({ summary_en: e.target.value })} />
        </Field>
        <Field label={dict.fieldTitleEs}>
          <input className="input" value={form.title_es} onChange={(e) => set({ title_es: e.target.value })} />
        </Field>
        <Field label={dict.fieldSummaryEs}>
          <textarea className="input" rows={2} value={form.summary_es} onChange={(e) => set({ summary_es: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={dict.fieldLanguage}>
            <select className="input" value={form.language} onChange={(e) => set({ language: e.target.value as Lang })}>
              <option value="es">ES</option>
              <option value="en">EN</option>
            </select>
          </Field>
          <Field label={dict.fieldState}>
            <select className="input" value={form.state} onChange={(e) => set({ state: e.target.value })}>
              {MEXICAN_STATES.map((s) => (
                <option key={s.name} value={s.name}>{s.name}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label={dict.fieldCategory}>
          <select
            className="input"
            value={form.incident_type}
            onChange={(e) => set({ incident_type: e.target.value as IncidentType })}
          >
            {INCIDENT_TYPES.map((t) => (
              <option key={t} value={t}>{dict.incidents[t]}</option>
            ))}
          </select>
        </Field>
        <Field label={dict.fieldPublishedAt}>
          <input
            type="date"
            className="input"
            value={form.published_date}
            max={todayInMexicoCity()}
            onChange={(e) => set({ published_date: e.target.value })}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn">{dict.cancel}</button>
          <button type="button" onClick={save} disabled={busy} className="btn btn-primary">{dict.save}</button>
        </div>
      </div>
    </Modal>
  );
}

function AddArticleModal({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (a: Article) => void;
}) {
  const { dict } = useLang();
  const [form, setForm] = useState({
    title: "",
    url: "",
    source_name: "",
    summary: "",
    language: "es" as Lang,
    source_type: "national" as SourceType,
    is_featured: false,
    published_date: todayInMexicoCity(),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metaBusy, setMetaBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  // Pre-fill from the page's OpenGraph / JSON-LD metadata when a URL is set
  // (article:published_time becomes the Publication Date, still editable).
  const fetchMeta = async () => {
    if (!form.url.trim()) return;
    setMetaBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/articles/fetch-meta?url=${encodeURIComponent(form.url.trim())}`);
      const data = await res.json();
      if (res.ok && data.meta) {
        const m = data.meta;
        setForm((f) => ({
          ...f,
          title: f.title || m.title || f.title,
          summary: f.summary || m.summary || f.summary,
          source_name: f.source_name || m.siteName || f.source_name,
          published_date: m.publishedAt ? toMexicoCityDateInput(m.publishedAt) : f.published_date,
        }));
      } else if (!res.ok) {
        setError(data.error ?? "metadata fetch failed");
      }
    } catch {
      // non-fatal: the form can be filled manually
    } finally {
      setMetaBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/articles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, published_at: form.published_date || undefined }),
    });
    setBusy(false);
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "error");
      return;
    }
    onAdded(data.article);
  };

  return (
    <Modal title={dict.addArticle} onClose={onClose}>
      <div className="space-y-3">
        <Field label={dict.fieldUrl}>
          <div className="flex gap-2">
            <input className="input flex-1" placeholder="https://…" value={form.url} onChange={(e) => set({ url: e.target.value })} />
            <button type="button" onClick={fetchMeta} disabled={metaBusy || !form.url.trim()} className="btn !px-2.5 text-xs disabled:opacity-60">
              {metaBusy ? dict.loading : dict.fetchMeta}
            </button>
          </div>
        </Field>
        <Field label={dict.fieldTitle}>
          <input className="input" value={form.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label={dict.fieldSource}>
          <input className="input" value={form.source_name} onChange={(e) => set({ source_name: e.target.value })} />
        </Field>
        <Field label={dict.summary}>
          <textarea className="input" rows={2} value={form.summary} onChange={(e) => set({ summary: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={dict.fieldLanguage}>
            <select className="input" value={form.language} onChange={(e) => set({ language: e.target.value as Lang })}>
              <option value="es">ES</option>
              <option value="en">EN</option>
            </select>
          </Field>
          <Field label={dict.sourceType}>
            <select className="input" value={form.source_type} onChange={(e) => set({ source_type: e.target.value as SourceType })}>
              {SOURCE_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={dict.fieldPublishedAt}>
            <input
              type="date"
              className="input"
              value={form.published_date}
              max={todayInMexicoCity()}
              onChange={(e) => set({ published_date: e.target.value })}
            />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.is_featured} onChange={(e) => set({ is_featured: e.target.checked })} />
          {dict.featured}
        </label>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn">{dict.cancel}</button>
          <button type="button" onClick={save} disabled={busy || !form.url || !form.title} className="btn btn-primary">
            {busy ? dict.loading : dict.save}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ── Sources tab ────────────────────────────────────────────────────────── */

function SourcesPanel({
  sources,
  onChanged,
}: {
  sources: Source[];
  onChanged: (s: Source[]) => void;
}) {
  const { lang, dict } = useLang();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Source | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const toggle = async (s: Source) => {
    setBanner(null);
    const res = await fetch("/api/admin/sources", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, active: !s.active }),
    });
    if (res.ok) {
      const { source } = await res.json();
      onChanged(sources.map((x) => (x.id === s.id ? source : x)));
    } else {
      const data = await res.json().catch(() => ({}));
      setBanner({ type: "err", text: String(data.error ?? res.statusText) });
    }
  };

  const remove = async (s: Source) => {
    setBanner(null);
    const res = await fetch(`/api/admin/sources?id=${s.id}`, { method: "DELETE" });
    if (res.ok) {
      onChanged(sources.filter((x) => x.id !== s.id));
      setConfirmDeleteId(null);
      setBanner({ type: "ok", text: dict.sourceDeleted });
    } else {
      const data = await res.json().catch(() => ({}));
      setBanner({ type: "err", text: String(data.error ?? res.statusText) });
      setConfirmDeleteId(null);
    }
  };

  const q = query.trim().toLowerCase();
  const visible = q
    ? sources.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.url.toLowerCase().includes(q) ||
          s.type.toLowerCase().includes(q)
      )
    : sources;

  return (
    <section className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          className="input !w-auto min-w-52 flex-1 sm:max-w-xs"
          placeholder={dict.searchSources}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={dict.searchSources}
        />
        <button type="button" onClick={() => setShowAdd(true)} className="btn ml-auto">
          <Plus size={15} /> {dict.addSource}
        </button>
      </div>
      {banner && (
        <p
          role="alert"
          className={`rounded-md border px-3 py-2 text-xs font-medium ${
            banner.type === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              : "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          }`}
        >
          {banner.text}
        </p>
      )}
      {visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-neutral-500">{dict.noSources}</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {visible.map((s) => (
            <li key={s.id} className={`flex flex-wrap items-center gap-3 py-3 ${s.active ? "" : "opacity-50"}`}>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="truncate text-xs text-neutral-500">{s.url}</p>
                <p className="mt-0.5 text-xs text-neutral-400">
                  {s.type} · {s.language.toUpperCase()} ·{" "}
                  {dict.lastRun}: {s.last_scraped_at ? formatDateTime(s.last_scraped_at, lang) : dict.never}
                </p>
              </div>
              <span className={`chip ${s.active ? "border-emerald-400 text-emerald-600" : ""}`}>
                {s.active ? dict.active : dict.inactive}
              </span>
              <ActionBtn onClick={() => toggle(s)}>{dict.toggleActive}</ActionBtn>
              <ActionBtn onClick={() => { setEditing(s); setConfirmDeleteId(null); setBanner(null); }}>
                {dict.edit}
              </ActionBtn>
              {confirmDeleteId === s.id ? (
                <>
                  <ActionBtn onClick={() => remove(s)}>
                    {dict.deleteSource} ✓
                  </ActionBtn>
                  <ActionBtn onClick={() => setConfirmDeleteId(null)}>{dict.cancel}</ActionBtn>
                </>
              ) : (
                <ActionBtn onClick={() => { setConfirmDeleteId(s.id); setBanner(null); }}>
                  {dict.deleteSource}
                </ActionBtn>
              )}
            </li>
          ))}
        </ul>
      )}
      {confirmDeleteId && (
        <p role="status" className="text-xs text-amber-600 dark:text-amber-400">
          {dict.confirmDeleteSource}
        </p>
      )}
      {showAdd && <AddSourceModal onClose={() => setShowAdd(false)} onAdded={(s) => { onChanged([...sources, s]); setShowAdd(false); }} />}
      {editing && (
        <EditSourceModal
          source={editing}
          onClose={() => setEditing(null)}
          onSaved={(s) => {
            onChanged(sources.map((x) => (x.id === s.id ? s : x)));
            setEditing(null);
            setBanner({ type: "ok", text: dict.sourceSaved });
          }}
          onError={(msg) => setBanner({ type: "err", text: msg })}
        />
      )}
    </section>
  );
}

function SourceFormFields({
  form,
  set,
}: {
  form: { name: string; url: string; type: SourceType; language: Lang };
  set: (patch: Partial<typeof form>) => void;
}) {
  const { dict } = useLang();
  return (
    <>
      <Field label={dict.fieldSource}>
        <input className="input" value={form.name} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Field label={dict.sourceUrl}>
        <input className="input" placeholder="https://…/feed/" value={form.url} onChange={(e) => set({ url: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={dict.sourceType}>
          <select className="input" value={form.type} onChange={(e) => set({ type: e.target.value as SourceType })}>
            {SOURCE_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label={dict.fieldLanguage}>
          <select className="input" value={form.language} onChange={(e) => set({ language: e.target.value as Lang })}>
            <option value="es">ES</option>
            <option value="en">EN</option>
          </select>
        </Field>
      </div>
    </>
  );
}

function AddSourceModal({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (s: Source) => void;
}) {
  const { dict } = useLang();
  const [form, setForm] = useState({ name: "", url: "", type: "national" as SourceType, language: "es" as Lang });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setBusy(false);
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "error");
      return;
    }
    onAdded(data.source);
  };

  return (
    <Modal title={dict.addSource} onClose={onClose}>
      <div className="space-y-3">
        <SourceFormFields form={form} set={set} />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn">{dict.cancel}</button>
          <button type="button" onClick={save} disabled={busy || !form.name || !form.url} className="btn btn-primary">
            {busy ? dict.loading : dict.save}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function EditSourceModal({
  source,
  onClose,
  onSaved,
  onError,
}: {
  source: Source;
  onClose: () => void;
  onSaved: (s: Source) => void;
  onError: (msg: string) => void;
}) {
  const { dict } = useLang();
  const [form, setForm] = useState({
    name: source.name,
    url: source.url,
    type: source.type,
    language: source.language,
    active: source.active,
  });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    setBusy(true);
    const res = await fetch("/api/admin/sources", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: source.id, ...form }),
    });
    setBusy(false);
    const data = await res.json();
    if (!res.ok) {
      onError(String(data.error ?? res.statusText));
      return;
    }
    onSaved(data.source);
  };

  return (
    <Modal title={dict.editSource} onClose={onClose}>
      <div className="space-y-3">
        <SourceFormFields form={form} set={set} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
          {dict.active}
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn">{dict.cancel}</button>
          <button type="button" onClick={save} disabled={busy || !form.name.trim() || !form.url.trim()} className="btn btn-primary">
            {busy ? dict.loading : dict.save}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ── Shared modal / field ───────────────────────────────────────────────── */

/** Modal to set/clear an article thumbnail: paste a URL or upload a file. */
function EditImageModal({
  article,
  onClose,
  onSaved,
}: {
  article: Article;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { dict } = useLang();
  const [url, setUrl] = useState(article.image_url ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [previewOk, setPreviewOk] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  const save = async (imageUrl: string | null) => {
    setBusy(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/admin/articles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: article.id, image_url: imageUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `${res.status} ${res.statusText}`);
      setSavedMsg(dict.imageSaved);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "articles");
      const res = await fetch("/api/admin/upload-blog-image", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `${res.status} ${res.statusText}`);
      setUrl(data.url);
      setPreviewOk(true);
      await save(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={dict.imageBtn} onClose={onClose}>
      <div className="space-y-3">
        <Field label={dict.fieldImageUrl}>
          <input
            className="input font-mono text-xs"
            value={url}
            placeholder="https://…"
            onChange={(e) => { setUrl(e.target.value); setPreviewOk(true); }}
          />
        </Field>
        {url.trim() && previewOk && (
          <div className="overflow-hidden rounded-md border border-black/10 dark:border-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url.trim()}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setPreviewOk(false)}
              className="max-h-44 w-full object-cover"
            />
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}
        {savedMsg && <p role="status" className="text-xs text-emerald-600 dark:text-emerald-400">{savedMsg}</p>}
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={onFile} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary !px-3 !py-1.5 !text-xs disabled:opacity-60" disabled={busy} onClick={() => save(url.trim() || null)}>
            {dict.saveImage}
          </button>
          <button type="button" className="btn !px-3 !py-1.5 !text-xs disabled:opacity-60" disabled={busy || !article.image_url} onClick={() => save(null)}>
            {dict.clearImage}
          </button>
          <button type="button" className="btn !px-3 !py-1.5 !text-xs disabled:opacity-60" disabled={busy} onClick={() => fileRef.current?.click()}>
            <ImageIcon size={13} /> {dict.uploadImage}
          </button>
          <button type="button" className="btn !px-3 !py-1.5 !text-xs ml-auto" onClick={onClose}>
            {dict.cancel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-neutral-200 bg-paper p-6 shadow-xl dark:border-neutral-700 dark:bg-charcoal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="btn !px-2" aria-label="close">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="label">{label}</span>
      {children}
    </div>
  );
}
