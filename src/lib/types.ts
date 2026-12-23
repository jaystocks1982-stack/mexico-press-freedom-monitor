export type Lang = "en" | "es";

export type SourceType =
  | "watchdog"
  | "national"
  | "regional"
  | "international";

export type IncidentType =
  | "violence_attack"
  | "killing"
  | "judicial_harassment"
  | "censorship_surveillance"
  | "policy_protection"
  | "general";

export interface Article {
  id: string;
  title: string;
  url: string;
  source_name: string;
  source_type: SourceType;
  language: Lang;
  published_at: string;
  summary: string | null;
  title_en?: string | null;
  summary_en?: string | null;
  title_es?: string | null;
  summary_es?: string | null;
  image_url: string | null;
  state: string | null;
  incident_type: IncidentType | null;
  is_featured: boolean;
  is_hidden: boolean;
  created_at: string;
}

export interface Source {
  id: string;
  name: string;
  url: string;
  type: SourceType;
  language: Lang;
  active: boolean;
  last_scraped_at: string | null;
  created_at: string;
}

export interface ScrapeLog {
  id: string;
  started_at: string;
  finished_at: string | null;
  triggered_by: string;
  items_fetched: number;
  items_filtered: number;
  items_added: number;
  details: Record<string, unknown>;
}

export interface AlertSubscription {
  id: string;
  email: string;
  language: Lang;
  active: boolean;
  created_at: string;
  unsubscribed_at: string | null;
}

export type BlogType = "dev" | "commentary";

export interface BlogPost {
  id: string;
  blog_type: BlogType;
  slug: string;
  title_en: string;
  title_es: string;
  summary_en: string | null;
  summary_es: string | null;
  body_en: string;
  body_es: string;
  author: string;
  published: boolean;
  published_at: string | null;
  show_in_feed: boolean;
  featured: boolean;
  homepage_article_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScrapeResult {
  ok: boolean;
  /** true when the 45s soft time budget stopped new feed batches early */
  partial?: boolean;
  itemsFetched: number;
  itemsFiltered: number;
  itemsAdded: number;
  duplicates: number;
  errors: string[];
  perSource: Array<{
    name: string;
    fetched: number;
    accepted: number;
    error?: string;
    /** rejection breakdown by classifier reason: mexico / press / signal / foreign / noise / invalid */
    rejected?: Record<string, number>;
  }>;
  /** end-of-run translation safety-net drain (ES→EN / EN→ES backfill) */
  translations?: {
    scanned: number;
    translatedEn: number;
    translatedEs: number;
    failed: number;
    remaining: number;
    partial: boolean;
    apiError: string | null;
  };
}
