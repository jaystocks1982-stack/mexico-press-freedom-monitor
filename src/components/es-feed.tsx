"use client";

import { useEffect } from "react";
import { useLang } from "./providers";
import { FeedExplorer } from "./feed-explorer";

/**
 * /es entry point: pins the interface language to Spanish (persisted to
 * localStorage) and renders the main feed.
 */
export function EsFeed() {
  const { lang, setLang } = useLang();

  useEffect(() => {
    if (lang !== "es") setLang("es");
  }, [lang, setLang]);

  return <FeedExplorer />;
}
