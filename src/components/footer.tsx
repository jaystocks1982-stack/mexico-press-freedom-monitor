"use client";

import Link from "next/link";

import { useLang } from "./providers";
import { useAbout } from "./about";

export function Footer() {
  const { dict } = useLang();
  const { openAbout } = useAbout();
  return (
    <footer className="hairline-t mt-8">
      <div className="mx-auto w-full max-w-editorial px-4 py-8 sm:px-6">
        <p className="font-serif text-lg font-semibold">{dict.siteTitle}</p>
        <p className="mt-2 max-w-2xl text-sm text-neutral-500 dark:text-neutral-400">{dict.footer}</p>
        <p className="mt-4 text-xs text-neutral-400 dark:text-neutral-500">
          <Link href="/commentary" className="font-medium underline-offset-4 hover:underline">
            {dict.navCommentary}
          </Link>
          {" · "}
          <Link href="/dev-blog" className="font-medium underline-offset-4 hover:underline">
            {dict.navDevBlog}
          </Link>
          {" · "}
          <Link href="/analytics" className="font-medium underline-offset-4 hover:underline">
            {dict.navAnalytics}
          </Link>
          {" · "}
          {dict.copyright} · {dict.footerRights}{" "}
          <button
            type="button"
            onClick={openAbout}
            className="font-medium underline-offset-4 hover:underline"
          >
            {dict.aboutFooter}
          </button>
        </p>
      </div>
    </footer>
  );
}
