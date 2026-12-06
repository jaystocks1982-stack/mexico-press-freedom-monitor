/**
 * Scrape-time headline/summary translation.
 *
 * Spanish articles get an English translation (title_en / summary_en) via an
 * LLM API so EN-mode visitors can read them immediately. Uses the first
 * available key among MISTRAL_API_KEY / OPENAI_API_KEY. Every failure mode
 * (missing key, timeout, rate limit, malformed JSON) returns nulls —
 * translation must NEVER break or stall a scrape.
 */

export interface EnTranslation {
  title_en: string | null;
  summary_en: string | null;
  /** populated when the call failed (missing key, HTTP error, timeout, bad JSON) */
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

const SYSTEM_PROMPT =
  "You are a professional news translator for a press-freedom monitoring site. " +
  "Translate the given Spanish headline and summary into clean, journalistic English. " +
  "Preserve names, places, institutions, numbers and quotes exactly. " +
  "Do not add commentary. Respond with ONLY a JSON object: " +
  '{"title_en": "...", "summary_en": "..."}. If a field is empty, use null.';

function clean(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

async function callMistral(apiKey: string, title: string, summary: string | null): Promise<EnTranslation> {
  const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "mistral-small-latest",
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify({ title, summary: summary ?? "" }) },
      ],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`mistral HTTP ${res.status}`);
  const data = await res.json();
  const obj = extractJsonObject(String(data?.choices?.[0]?.message?.content ?? ""));
  return { title_en: clean(obj?.title_en), summary_en: clean(obj?.summary_en) };
}

async function callOpenAI(apiKey: string, title: string, summary: string | null): Promise<EnTranslation> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify({ title, summary: summary ?? "" }) },
      ],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`openai HTTP ${res.status}`);
  const data = await res.json();
  const obj = extractJsonObject(String(data?.choices?.[0]?.message?.content ?? ""));
  return { title_en: clean(obj?.title_en), summary_en: clean(obj?.summary_en) };
}

/**
 * Translate a Spanish title/summary to English. Returns nulls when no API key
 * is configured or any error occurs — callers must treat nulls as "no
 * translation available", never as a failure.
 */
export async function translateToEnglish(title: string, summary: string | null): Promise<EnTranslation> {
  const mistralKey = process.env.MISTRAL_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!mistralKey && !openaiKey) {
    return {
      title_en: null,
      summary_en: null,
      error: "no MISTRAL_API_KEY or OPENAI_API_KEY configured on the server",
    };
  }
  try {
    if (mistralKey) return await callMistral(mistralKey, title, summary);
    return await callOpenAI(openaiKey!, title, summary);
  } catch (e) {
    // Nulls keep scraping/saving alive, but the error is reported (never swallowed).
    return {
      title_en: null,
      summary_en: null,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
