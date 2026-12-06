/**
 * Scrape-time headline/summary translation (bidirectional).
 *
 * Spanish articles get an English translation (title_en / summary_en) and
 * English articles get a Mexican/Latin American Spanish translation
 * (title_es / summary_es) via an LLM API, so both EN-mode and ES-mode
 * visitors can read every story. Uses the first available key among
 * MISTRAL_API_KEY / OPENAI_API_KEY. Every failure mode (missing key,
 * timeout, rate limit, malformed JSON) returns nulls plus an `error`
 * message — translation must NEVER break or stall a scrape.
 */

/** Result of a translation call (generic direction). */
export interface Translation {
  title: string | null;
  summary: string | null;
  /** populated when the call failed (missing key, HTTP error, timeout, bad JSON) */
  error?: string;
}

/** Backward-compatible ES→EN result shape. */
export interface EnTranslation {
  title_en: string | null;
  summary_en: string | null;
  error?: string;
}

/** EN→ES result shape. */
export interface EsTranslation {
  title_es: string | null;
  summary_es: string | null;
  error?: string;
}

const TIMEOUT_MS = 8000;

/** Extract the first JSON object from an LLM text response (handles ```json fences). */
export function extractJsonObject(text: string): Record<string, unknown> | null {
  if (!text) return null;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const SYSTEM_PROMPTS: Record<"en" | "es", string> = {
  en:
    "You are a professional news translator for a press-freedom monitoring site. " +
    "Translate the given Spanish headline and summary into clean, journalistic English. " +
    "Preserve names, places, institutions, numbers and quotes exactly. " +
    "Do not add commentary. Respond with ONLY a JSON object: " +
    '{"title": "...", "summary": "..."}. If a field is empty, use null.',
  es:
    "Eres un traductor profesional de noticias para un sitio de monitoreo de libertad de prensa. " +
    "Traduce el titular y el resumen dados del inglés al español natural de México / Latinoamérica. " +
    "Conserva nombres, lugares, instituciones, números y citas textualmente. " +
    "Sin comentarios adicionales. Responde SOLO con un objeto JSON: " +
    '{"title": "...", "summary": "..."}. Si un campo está vacío, usa null.',
};

function clean(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

async function callMistral(
  apiKey: string,
  title: string,
  summary: string | null,
  target: "en" | "es"
): Promise<Translation> {
  const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "mistral-small-latest",
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPTS[target] },
        { role: "user", content: JSON.stringify({ title, summary: summary ?? "" }) },
      ],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`mistral HTTP ${res.status}`);
  const data = await res.json();
  const obj = extractJsonObject(String(data?.choices?.[0]?.message?.content ?? ""));
  return { title: clean(obj?.title), summary: clean(obj?.summary) };
}

async function callOpenAI(
  apiKey: string,
  title: string,
  summary: string | null,
  target: "en" | "es"
): Promise<Translation> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPTS[target] },
        { role: "user", content: JSON.stringify({ title, summary: summary ?? "" }) },
      ],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`openai HTTP ${res.status}`);
  const data = await res.json();
  const obj = extractJsonObject(String(data?.choices?.[0]?.message?.content ?? ""));
  return { title: clean(obj?.title), summary: clean(obj?.summary) };
}

/**
 * Translate a title/summary into the target language. Returns nulls plus an
 * `error` when no API key is configured or any call fails — callers must
 * treat nulls as "no translation available", never as a failure.
 */
export async function translateText(
  title: string,
  summary: string | null,
  target: "en" | "es"
): Promise<Translation> {
  const mistralKey = process.env.MISTRAL_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!mistralKey && !openaiKey) {
    return {
      title: null,
      summary: null,
      error: "no MISTRAL_API_KEY or OPENAI_API_KEY configured on the server",
    };
  }
  try {
    if (mistralKey) return await callMistral(mistralKey, title, summary, target);
    return await callOpenAI(openaiKey!, title, summary, target);
  } catch (e) {
    // Nulls keep scraping/saving alive, but the error is reported (never swallowed).
    return { title: null, summary: null, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Translate Spanish → English (title_en / summary_en). */
export async function translateToEnglish(title: string, summary: string | null): Promise<EnTranslation> {
  const t = await translateText(title, summary, "en");
  return { title_en: t.title, summary_en: t.summary, error: t.error };
}

/** Translate English → Mexican/Latin American Spanish (title_es / summary_es). */
export async function translateToSpanish(title: string, summary: string | null): Promise<EsTranslation> {
  const t = await translateText(title, summary, "es");
  return { title_es: t.title, summary_es: t.summary, error: t.error };
}
