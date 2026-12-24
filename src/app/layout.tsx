import { PullToRefresh } from "@/components/pull-to-refresh";
import type { Metadata } from "next";
// Self-hosted fonts (Fontsource) — no build-time fetch from Google Fonts,
// which was failing Vercel's production builds.
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/newsreader/400.css";
import "@fontsource/newsreader/400-italic.css";
import "@fontsource/newsreader/500.css";
import "@fontsource/newsreader/500-italic.css";
import "@fontsource/newsreader/600.css";
import "@fontsource/newsreader/700.css";
import "./globals.css";
import { LangProvider } from "@/components/providers";
import { FilterProvider } from "@/components/filter-context";
import { AboutProvider } from "@/components/about";
import { Header } from "@/components/header";
import { CapacitorBridge } from "@/components/capacitor-bridge";
import { Footer } from "@/components/footer";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.mexicopressmonitor.org";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Mexico Press Freedom Monitor · Monitor de Libertad de Prensa en México",
    template: "%s · Mexico Press Freedom Monitor",
  },
  description:
    "Real-time bilingual (EN/ES) coverage of press freedom, attacks on journalists, censorship, digital surveillance and media safety in Mexico. / Cobertura bilingüe en tiempo real sobre libertad de prensa, ataques a periodistas, censura, vigilancia digital y seguridad de medios en México.",
  alternates: {
    canonical: "/",
    languages: { "en-US": "/", "es-MX": "/" },
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Mexico Press Freedom Monitor",
    title: "Mexico Press Freedom Monitor · Monitor de Libertad de Prensa en México",
    description:
      "Real-time coverage of attacks, censorship & media safety in Mexico. / Cobertura en tiempo real de ataques, censura y seguridad de medios en México.",
    locale: "es_MX",
    alternateLocale: ["en_US"],
    images: [
      {
        url: `${siteUrl}/og-logo.png`,
        width: 1200,
        height: 630,
        alt: "MPFM — Mexico Press Freedom Monitor",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Mexico Press Freedom Monitor · Monitor de Libertad de Prensa en México",
    description:
      "Real-time coverage of attacks, censorship & media safety in Mexico. / Cobertura en tiempo real de ataques, censura y seguridad de medios en México.",
    images: [`${siteUrl}/og-logo.png`],
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf9f6" },
    { media: "(prefers-color-scheme: dark)", color: "#16181d" },
  ],
} as const;

const themeInit = `(function(){try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <LangProvider>
          <FilterProvider>
            <AboutProvider>
              <CapacitorBridge />
	      <PullToRefresh />	
              <Header />
              {children}
              <Footer />
            </AboutProvider>
          </FilterProvider>
        </LangProvider>
      </body>
    </html>
  );
}
