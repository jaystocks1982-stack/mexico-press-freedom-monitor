"use client";

import { useRef, useState } from "react";

import {
  Bold,
  FileText,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
  Quote,
  Strikethrough,
  Trash2,
  Underline,
} from "lucide-react";
import { MarkdownBody } from "../markdown-body";
import {
  insertHr,
  insertLink,
  prefixLines,
  toggleHeading,
  wrapSelection,
  type TextState,
} from "@/lib/markdownToolbar";
import { cn } from "@/lib/utils";

import type { BlogPost, BlogType } from "@/lib/types";
import { slugify } from "@/lib/blog";
import { useLang } from "../providers";
import { formatDateTime } from "@/lib/utils";

const EMPTY_FORM = {
  blog_type: "commentary" as BlogType,
  slug: "",
  title_en: "",
  title_es: "",
  summary_en: "",
  summary_es: "",
  body_en: "",
  body_es: "",
  author: "Jan-Albert Hootsen",
  published: false,
  show_in_feed: true,
  featured: false,
};

export function BlogManager({
  posts,
  onChanged,
}: {
  posts: BlogPost[];
  onChanged: (p: BlogPost[]) => void;
}) {
  const { lang, dict } = useLang();
  const b = dict.blog;
  const [filter, setFilter] = useState<"all" | BlogType>("all");
  const [editing, setEditing] = useState<BlogPost | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const visible = posts.filter((p) => (filter === "all" ? true : p.blog_type === filter));

  const save = async (form: typeof EMPTY_FORM, id?: string) => {
    if (saving) return; // hard guard against double-clicks
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/blog", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id, ...form } : form), // form carries show_in_feed/featured
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: `${b.error}: ${data.error ?? res.statusText}` });
        return;
      }
      const post = data.post as BlogPost;
      // refresh the list immediately; transition the editor onto the saved
      // post so further saves UPDATE instead of inserting duplicates
      onChanged(id ? posts.map((p) => (p.id === id ? post : p)) : [post, ...posts]);
      setShowNew(false);
      setEditing(post);
      setBanner({
        type: "ok",
        text: post.published ? b.publishedOk : b.saved,
      });
      setTimeout(() => setBanner((cur) => (cur?.type === "ok" ? null : cur)), 5000);
    } catch (e) {
      setBanner({ type: "err", text: `${b.error}: ${e instanceof Error ? e.message : String(e)}` });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (p: BlogPost) => {
    const res = await fetch("/api/admin/blog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: p.id, published: !p.published }),
    });
    if (res.ok) {
      const { post } = await res.json();
      onChanged(posts.map((x) => (x.id === p.id ? post : x)));
    }
  };

  const patchFlags = async (p: BlogPost, patch: Record<string, boolean>) => {
    const res = await fetch("/api/admin/blog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: p.id, ...patch }),
    });
    if (res.ok) {
      const { post } = await res.json();
      onChanged(posts.map((x) => (x.id === p.id ? post : x)));
    }
  };

  const remove = async (p: BlogPost) => {
    if (!window.confirm(b.confirmDelete)) return;
    const res = await fetch(`/api/admin/blog?id=${p.id}`, { method: "DELETE" });
    if (res.ok) onChanged(posts.filter((x) => x.id !== p.id));
  };

  return (
    <section className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-neutral-300 dark:border-neutral-700">
          {(["all", "commentary", "dev"] as const).map((f, i) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-xs font-semibold capitalize ${
                i === 0 ? "rounded-l-md" : i === 2 ? "rounded-r-md" : ""
              } ${filter === f ? "bg-ink text-paper dark:bg-neutral-200 dark:text-charcoal" : "text-neutral-500 dark:text-neutral-400"}`}
            >
              {f === "all" ? b.all : f === "commentary" ? b.commentary : b.dev}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setShowNew(true)} className="btn ml-auto">
          <Plus size={15} /> {b.newPost}
        </button>
      </div>
      {banner && (
        <p
          role="alert"
          className={`rounded-md border px-3 py-2 text-sm font-medium ${
            banner.type === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              : "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          }`}
        >
          {banner.text}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-neutral-500">{b.noPosts}</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {visible.map((p) => (
            <li key={p.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <span className={`chip border ${p.blog_type === "commentary" ? "border-violet-300 text-violet-700 dark:border-violet-800 dark:text-violet-300" : "border-sky-300 text-sky-700 dark:border-sky-800 dark:text-sky-300"}`}>
                  {p.blog_type === "commentary" ? b.commentary : b.dev}
                </span>
                <span className={`chip border ${p.published ? "border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300" : "border-neutral-300 text-neutral-500"}`}>
                  {p.published ? b.publishedBadge : b.draft}
                </span>
                {p.featured && (
                  <span className="chip border border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    ★ {b.featuredBadge}
                  </span>
                )}
                {p.published && (
                  <span className={`chip border ${p.show_in_feed ? "border-sky-300 text-sky-700 dark:border-sky-800 dark:text-sky-300" : "border-neutral-300 text-neutral-400"}`}>
                    {p.show_in_feed ? b.feedToggleOn : "—"}
                  </span>
                )}
                <span className="font-mono">/{p.blog_type === "dev" ? "dev-blog" : "commentary"}/{p.slug}</span>
                <span className="ml-auto">{p.published_at ? formatDateTime(p.published_at, lang) : "—"}</span>
              </div>
              <p className="mt-1 font-serif text-base font-semibold leading-snug">
                {lang === "es" ? p.title_es || p.title_en : p.title_en}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <ActionBtn onClick={() => setEditing(p)}>{b.edit}</ActionBtn>
                <ActionBtn onClick={() => togglePublish(p)}>
                  {p.published ? b.unpublish : b.publish}
                </ActionBtn>
                <ActionBtn onClick={() => patchFlags(p, { show_in_feed: !p.show_in_feed })}>
                  {p.show_in_feed ? b.feedToggleOn : b.feedToggleOff}
                </ActionBtn>
                <ActionBtn onClick={() => patchFlags(p, { featured: !p.featured })}>
                  {p.featured ? b.featureToggleOn : b.featureToggleOff}
                </ActionBtn>
                <ActionBtn onClick={() => remove(p)} icon={<Trash2 size={13} />}>
                  {b.delete}
                </ActionBtn>
              </div>
            </li>
          ))}
        </ul>
      )}

      {(showNew || editing) && (
        <PostForm
          initial={editing ? editing : EMPTY_FORM}
          saving={saving}
          onSave={(form) => save(form, editing?.id)}
          onClose={() => {
            setShowNew(false);
            setEditing(null);
            setBanner(null);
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
}: {
  children: React.ReactNode;
  onClick: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} className="btn !px-2.5 !py-1 text-xs">
      {icon} {children}
    </button>
  );
}

function PostForm({
  initial,
  saving,
  onSave,
  onClose,
}: {
  initial: typeof EMPTY_FORM | BlogPost;
  saving: boolean;
  onSave: (f: typeof EMPTY_FORM) => void;
  onClose: () => void;
}) {
  const { dict } = useLang();
  const b = dict.blog;
  const [form, setForm] = useState<typeof EMPTY_FORM>(() => ({
    blog_type: initial.blog_type,
    slug: "slug" in initial ? initial.slug : "",
    title_en: initial.title_en,
    title_es: initial.title_es,
    summary_en: initial.summary_en ?? "",
    summary_es: initial.summary_es ?? "",
    body_en: initial.body_en,
    body_es: initial.body_es,
    author: initial.author,
    published: initial.published,
    show_in_feed: initial.show_in_feed ?? initial.blog_type === "commentary",
    featured: initial.featured ?? false,
  }));
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  // Image upload: pick a file, upload to /api/admin/upload-blog-image, then
  // insert ![alt](url) at the cursor of the target body field.
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bodyEnRef = useRef<HTMLTextAreaElement>(null);
  const bodyEsRef = useRef<HTMLTextAreaElement>(null);
  const [uploadTarget, setUploadTarget] = useState<"body_en" | "body_es" | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ body_en: boolean; body_es: boolean }>({ body_en: false, body_es: false });

  const pickImage = (target: "body_en" | "body_es") => {
    setUploadTarget(target);
    setUploadError(null);
    fileInputRef.current?.click();
  };

  const onFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !uploadTarget) return;
    setUploading(true);
    setUploadError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/upload-blog-image", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      const ta = uploadTarget === "body_en" ? bodyEnRef.current : bodyEsRef.current;
      const snippet = `![Image description](${data.url})`;
      if (ta) {
        const start = ta.selectionStart ?? form[uploadTarget].length;
        const end = ta.selectionEnd ?? start;
        const next = form[uploadTarget].slice(0, start) + snippet + form[uploadTarget].slice(end);
        set({ [uploadTarget]: next } as Partial<typeof form>);
        requestAnimationFrame(() => {
          ta.focus();
          ta.selectionStart = ta.selectionEnd = start + snippet.length;
        });
      } else {
        set({ [uploadTarget]: form[uploadTarget] + "\n" + snippet } as Partial<typeof form>);
      }
    } catch (err) {
      setUploadError(`${b.uploadFailed}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setUploading(false);
      setUploadTarget(null);
    }
  };

  // Apply a toolbar transform at the current cursor/selection of a body field.
  const applyTransform = (key: "body_en" | "body_es", fn: (s: TextState) => TextState) => {
    const ta = key === "body_en" ? bodyEnRef.current : bodyEsRef.current;
    const text = form[key];
    const start = ta?.selectionStart ?? text.length;
    const end = ta?.selectionEnd ?? start;
    const next = fn({ text, selectionStart: start, selectionEnd: end });
    set({ [key]: next.text } as Partial<typeof form>);
    requestAnimationFrame(() => {
      if (ta) {
        ta.focus();
        ta.selectionStart = next.selectionStart;
        ta.selectionEnd = next.selectionEnd;
      }
    });
  };

  const onBodyKeyDown = (key: "body_en" | "body_es") => (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === "b") {
      e.preventDefault();
      applyTransform(key, (s) => wrapSelection(s, "**", "**", "bold text"));
    } else if (k === "i") {
      e.preventDefault();
      applyTransform(key, (s) => wrapSelection(s, "*", "*", "italic text"));
    } else if (k === "u") {
      e.preventDefault();
      applyTransform(key, (s) => wrapSelection(s, "<u>", "</u>", "underlined text"));
    }
  };

  const tbBtn = (
    title: string,
    onClick: () => void,
    icon: React.ReactNode
  ) => (
    <button
      type="button"
      title={title}
      // keep the textarea selection when clicking toolbar buttons
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="inline-flex h-7 w-7 items-center justify-center rounded border border-transparent text-neutral-500 hover:border-neutral-300 hover:bg-neutral-100 hover:text-ink dark:text-neutral-400 dark:hover:border-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
    >
      {icon}
    </button>
  );

  const bodyField = (label: string, key: "body_en" | "body_es", taRef: React.RefObject<HTMLTextAreaElement | null>) => {
    const isPreview = preview[key];
    return (
      <div className="sm:col-span-2">
        {/* toolbar + write/preview toggle */}
        <div className="mb-1 flex flex-wrap items-center gap-1">
          <span className="label !mb-0 mr-1">{label}</span>
          <div className="flex flex-wrap items-center gap-0.5">
            {tbBtn("Bold (Ctrl+B)", () => applyTransform(key, (s) => wrapSelection(s, "**", "**", "bold text")), <Bold size={14} />)}
            {tbBtn("Italic (Ctrl+I)", () => applyTransform(key, (s) => wrapSelection(s, "*", "*", "italic text")), <Italic size={14} />)}
            {tbBtn("Underline (Ctrl+U)", () => applyTransform(key, (s) => wrapSelection(s, "<u>", "</u>", "underlined text")), <Underline size={14} />)}
            {tbBtn("Strikethrough", () => applyTransform(key, (s) => wrapSelection(s, "~~", "~~", "struck text")), <Strikethrough size={14} />)}
            {tbBtn("Heading 2", () => applyTransform(key, (s) => toggleHeading(s, 2)), <Heading2 size={14} />)}
            {tbBtn("Heading 3", () => applyTransform(key, (s) => toggleHeading(s, 3)), <Heading3 size={14} />)}
            {tbBtn("Bullet list", () => applyTransform(key, (s) => prefixLines(s, "ul")), <List size={14} />)}
            {tbBtn("Numbered list", () => applyTransform(key, (s) => prefixLines(s, "ol")), <ListOrdered size={14} />)}
            {tbBtn("Blockquote", () => applyTransform(key, (s) => prefixLines(s, "quote")), <Quote size={14} />)}
            {tbBtn("Link", () => applyTransform(key, insertLink), <Link2 size={14} />)}
            {tbBtn("Horizontal rule", () => applyTransform(key, insertHr), <Minus size={14} />)}
            <button
              type="button"
              onClick={() => pickImage(key)}
              disabled={uploading}
              className="btn !px-2 !py-0.5 !text-[11px] disabled:opacity-60"
              title="Upload an image and insert it at the cursor"
            >
              <ImagePlus size={12} />
              {uploading && uploadTarget === key ? b.uploadingImage : b.insertImage}
            </button>
          </div>
          <div className="ml-auto flex h-7 items-center rounded-md border border-neutral-300 dark:border-neutral-700">
            {(["write", "preview"] as const).map((mode, i) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPreview((p) => ({ ...p, [key]: mode === "preview" }))}
                className={cn(
                  "h-full px-2.5 text-[11px] font-semibold",
                  i === 0 ? "rounded-l-md" : "rounded-r-md",
                  (mode === "preview") === isPreview
                    ? "bg-ink text-paper dark:bg-neutral-200 dark:text-charcoal"
                    : "text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                )}
              >
                {mode === "write" ? b.write : b.preview}
              </button>
            ))}
          </div>
        </div>
        {isPreview && (
          <div className="mb-2 min-h-40 rounded-md border border-neutral-300 bg-white p-4 dark:border-neutral-700 dark:bg-neutral-900">
            <MarkdownBody>{form[key].trim() ? form[key] : "*Nothing to preview yet.*"}</MarkdownBody>
          </div>
        )}
        <textarea
          ref={taRef}
          className={cn("input min-h-40 font-mono text-xs", isPreview && "hidden")}
          value={form[key]}
          onChange={(e) => set({ [key]: e.target.value } as Partial<typeof form>)}
          onKeyDown={onBodyKeyDown(key)}
        />
      </div>
    );
  };

  const field = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    opts: { textarea?: boolean; placeholder?: string } = {}
  ) => (
    <label className="block">
      <span className="label">{label}</span>
      {opts.textarea ? (
        <textarea
          className="input min-h-40 font-mono text-xs"
          value={value}
          placeholder={opts.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          className="input"
          value={value}
          placeholder={opts.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );

  return (
    <div className="rounded-md border border-neutral-200 p-4 dark:border-neutral-700">
      <div className="mb-3 flex items-center gap-2">
        <FileText size={16} />
        <h3 className="font-serif text-base font-semibold">{b.newPost}</h3>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">{b.typeLabel}</span>
          <select
            className="input"
            value={form.blog_type}
            onChange={(e) => set({ blog_type: e.target.value as BlogType })}
          >
            <option value="commentary">{b.typeCommentary}</option>
            <option value="dev">{b.typeDev}</option>
          </select>
        </label>
        {field(b.slug, form.slug, (v) => set({ slug: v }), { placeholder: "auto-from-title" })}
        {field(b.author, form.author, (v) => set({ author: v }))}
        <label className="flex items-end gap-2 pb-2">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => set({ published: e.target.checked })}
          />
          <span className="text-sm">{b.published}</span>
        </label>
        <label className="flex items-end gap-2 pb-2" title={b.feedLabel}>
          <input
            type="checkbox"
            checked={form.show_in_feed}
            onChange={(e) => set({ show_in_feed: e.target.checked })}
          />
          <span className="text-sm">{b.feedLabel}</span>
        </label>
        <label className="flex items-end gap-2 pb-2" title={b.featureLabel}>
          <input
            type="checkbox"
            checked={form.featured}
            onChange={(e) => set({ featured: e.target.checked })}
          />
          <span className="text-sm">★ {b.featureLabel}</span>
        </label>
        {field(b.titleEn, form.title_en, (v) => set({ title_en: v, slug: form.slug || slugify(v) }))}
        {field(b.titleEs, form.title_es, (v) => set({ title_es: v }))}
        {field(b.summaryEn, form.summary_en, (v) => set({ summary_en: v }))}
        {field(b.summaryEs, form.summary_es, (v) => set({ summary_es: v }))}
        {bodyField(b.bodyEn, "body_en", bodyEnRef)}
        {bodyField(b.bodyEs, "body_es", bodyEsRef)}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={onFilePicked}
        />
        <p className="sm:col-span-2 text-xs text-neutral-500 dark:text-neutral-400">{b.editorHint}</p>
        {uploadError && (
          <p role="alert" className="sm:col-span-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {uploadError}
          </p>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => onSave(form)}
          disabled={saving}
          className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? b.saving : b.save}
        </button>
        <button type="button" onClick={onClose} disabled={saving} className="btn disabled:opacity-60">
          {b.cancel}
        </button>
      </div>
    </div>
  );
}
