import type { Metadata } from "next";
import { Inter, Newsreader } from "next/font/google";
import "./globals.css";
import { LangProvider } from "@/components/providers";
import { AboutProvider } from "@/components/about";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const serif = Newsreader({
  subsets: ["latin"],
  variable: "--font-serif",
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Mexico Press Freedom Monitor · Monitor de Libertad de Prensa en México",
    template: "%s · Mexico Press Freedom Monitor",
  },
  description:
    "Bilingual (EN/ES) monitor aggregating news on press freedom, attacks against journalists, censorship, digital surveillance and media safety in Mexico. / Monitor bilingüe sobre libertad de prensa, ataques a periodistas, censura, vigilancia digital y seguridad de medios en México.",
};

const themeInit = `(function(){try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning className={`${sans.variable} ${serif.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <LangProvider>
          <AboutProvider>
            <Header />
            {children}
            <Footer />
          </AboutProvider>
        </LangProvider>
      </body>
    </html>
  );
}
