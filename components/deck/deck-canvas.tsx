"use client";

import { useEffect, useRef, useState } from "react";

import { DeckView } from "@/components/deck/deck-view";
import type { DeckOrder, ShuffleAction } from "@/lib/types";

type DeckCanvasProps = {
  order: DeckOrder;
  /** The move that produced `order`, so it can be acted out. */
  lastAction?: ShuffleAction;
  /** How many cards are dealt out; the rest wait in a pile. */
  dealt?: number;
  celebrate?: boolean;
  /** Called once if this browser cannot draw the deck. */
  onUnavailable: () => void;
};

export function DeckCanvas({ order, lastAction, dealt = 52, celebrate = false, onUnavailable }: DeckCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<DeckView | null>(null);
  const [failed, setFailed] = useState(false);
  // What the effects below read without re-running the mount effect.
  const latest = useRef({ order, dealt, onUnavailable });
  latest.current = { order, dealt, onUnavailable };
  const playedAction = useRef(lastAction);
  const reported = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }

    let view: DeckView;
    try {
      if (!document.createElement("canvas").getContext("webgl2")) {
        throw new Error("WebGL is not available.");
      }
      const reducedMotion =
        typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      view = new DeckView(canvas, { reducedMotion, dealt: latest.current.dealt });
    } catch {
      setFailed(true);
      if (!reported.current) {
        reported.current = true;
        latest.current.onUnavailable();
      }
      return undefined;
    }

    viewRef.current = view;
    view.setOrder(latest.current.order);
    view.setDealt(latest.current.dealt);
    const observer = new ResizeObserver(() => view.resize());
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      view.dispose();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    // Only a move that has not been played yet gets acted out.
    const action = lastAction !== playedAction.current ? lastAction : undefined;
    playedAction.current = lastAction;
    viewRef.current?.setOrder(order, action);
  }, [order, lastAction]);

  useEffect(() => {
    viewRef.current?.setDealt(dealt);
  }, [dealt]);

  useEffect(() => {
    if (celebrate) {
      viewRef.current?.celebrate();
    }
  }, [celebrate]);

  if (failed) {
    return null;
  }

  return <canvas ref={canvasRef} aria-hidden="true" className="deck-canvas" />;
}
