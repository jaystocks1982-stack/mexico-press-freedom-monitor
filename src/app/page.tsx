import { Suspense } from "react";

import { FeedExplorer } from "@/components/feed-explorer";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-editorial px-4 pb-24 sm:px-6">
      <Suspense fallback={null}><FeedExplorer /></Suspense>
    </main>
  );
}
