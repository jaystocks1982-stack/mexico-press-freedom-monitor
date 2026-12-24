"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

const THRESHOLD = 80; // px to pull before triggering refresh
const MAX_PULL = 110;

export function PullToRefresh() {
  const router = useRouter();
  const startY = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      if (refreshing) return;
      // Only start tracking when scrolled all the way to the top
      if (window.scrollY <= 0) {
        startY.current = e.touches[0].clientY;
      } else {
        startY.current = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startY.current === null || refreshing) return;
      const diff = e.touches[0].clientY - startY.current;
      if (diff > 0 && window.scrollY <= 0) {
        setPullDistance(Math.min(diff * 0.5, MAX_PULL));
      } else {
        setPullDistance(0);
      }
    };

    const onTouchEnd = () => {
      if (startY.current === null) return;
      if (pullDistance >= THRESHOLD && !refreshing) {
        setRefreshing(true);
        setPullDistance(THRESHOLD * 0.65);
        router.refresh();
        // Keep spinner briefly visible so the user knows it worked
        setTimeout(() => {
          setRefreshing(false);
          setPullDistance(0);
        }, 700);
      } else {
        setPullDistance(0);
      }
      startY.current = null;
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd);

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [pullDistance, refreshing, router]);

  if (pullDistance === 0 && !refreshing) return null;

  const progress = Math.min(pullDistance / THRESHOLD, 1);

  return (
    <div
      className="pointer-events-none fixed left-0 right-0 top-0 z-50 flex justify-center transition-transform duration-150"
      style={{
        transform: `translateY(${Math.max(pullDistance - 40, 8)}px)`,
        opacity: refreshing ? 1 : progress,
      }}
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-paper shadow-md dark:border-neutral-700 dark:bg-charcoal">
        <RefreshCw
          size={16}
          className={`text-accent ${refreshing ? "animate-spin" : ""}`}
          style={!refreshing ? { transform: `rotate(${progress * 180}deg)` } : undefined}
        />
      </div>
    </div>
  );
}