"use client";

import { useEffect, useState } from "react";

import { MIN_DURATION_MS } from "@/lib/deck";
import { formatDuration } from "@/lib/format";
import { getProgressLabel } from "@/lib/store/shuffle-store";

type TimerProps = {
  startedAt: number | null;
  running: boolean;
};

/** Ticks twice a second. Only the component that calls it re-renders. */
function useElapsed({ startedAt, running }: TimerProps): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!startedAt || !running) {
      return undefined;
    }

    const interval = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(interval);
  }, [startedAt, running]);

  return startedAt ? Math.max(0, now - startedAt) : 0;
}

export function ShuffleTimer(props: TimerProps) {
  return <strong>{formatDuration(useElapsed(props))}</strong>;
}

type ProgressProps = TimerProps & {
  actionCount: number;
  onEligible: (eligible: boolean) => void;
};

/** The "keep going" line, and the signal that the minimum time has passed. */
export function ShuffleProgress({ actionCount, onEligible, ...timer }: ProgressProps) {
  const elapsed = useElapsed(timer);
  const timeReady = elapsed >= MIN_DURATION_MS;

  useEffect(() => {
    onEligible(timeReady);
  }, [onEligible, timeReady]);

  return <p className="status-copy">{getProgressLabel(actionCount, elapsed)}</p>;
}
