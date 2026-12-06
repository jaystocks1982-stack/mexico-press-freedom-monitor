import type { Metadata } from "next";
import { Suspense } from "react";

import { EsFeed } from "@/components/es-feed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Monitor de Libertad de Prensa en México",
  description:
    "Cobertura en tiempo real sobre ataques, censura y seguridad de periodistas y medios en México.",
  openGraph: {
    type: "website",
    url: "/es",
    siteName: "Monitor de Libertad de Prensa en México",
    title: "Monitor de Libertad de Prensa en México",
    description:
      "Cobertura en tiempo real sobre ataques, censura y seguridad de periodistas y medios en México.",
    locale: "es_MX",
    images: [
      {
        url: "https://www.mexicopressmonitor.org/og-logo.png",
        width: 1200,
        height: 630,
        alt: "MPFM — Monitor de Libertad de Prensa en México",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Monitor de Libertad de Prensa en México",
    description:
      "Cobertura en tiempo real sobre ataques, censura y seguridad de periodistas y medios en México.",
    images: ["https://www.mexicopressmonitor.org/og-logo.png"],
  },
};

export default function EsPage() {
  return (
    <main className="mx-auto w-full max-w-editorial px-4 pb-24 sm:px-6">
      <Suspense fallback={null}><EsFeed /></Suspense>
    </main>
  );
}
