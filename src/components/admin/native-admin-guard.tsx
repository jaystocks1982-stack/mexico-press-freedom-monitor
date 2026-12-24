"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { shouldHideAdmin } from "@/lib/capacitor";

/** Inside the native Capacitor app, /admin is hidden — bounce to the feed. */
export function NativeAdminGuard() {
  const router = useRouter();
  useEffect(() => {
    if (shouldHideAdmin()) router.replace("/");
  }, [router]);
  return null;
}
