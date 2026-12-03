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
}
