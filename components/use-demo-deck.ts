"use client";

import { useCallback, useEffect, useState } from "react";

import { applyShuffleAction, createCanonicalDeck } from "@/lib/deck";
import { DEAL_INTERVAL_MS, DEMO_SCRIPT, DEMO_STEP_MS, type Chapter } from "@/lib/story";
import type { DeckOrder, ShuffleAction } from "@/lib/types";

type Demo = { dealt: number; deck: DeckOrder; actions: ShuffleAction[] };

const freshDemo = (dealt: number): Demo => ({ dealt, deck: createCanonicalDeck(), actions: [] });

/**
 * The deck the story plays with. Chapter 1 deals it out a card at a time;
 * chapter 2 cuts it, then riffles it seven times. It is never the visitor's
 * deck: nothing here is logged or submitted.
 */
export function useDemoDeck(chapter: Chapter | null, reducedMotion: boolean) {
  const [demo, setDemo] = useState<Demo>(() => freshDemo(52));
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (chapter === 1) {
      if (reducedMotion) {
        setDemo(freshDemo(52));
        return undefined;
      }

      setDemo(freshDemo(0));
      const interval = window.setInterval(() => {
        setDemo((current) => {
          if (current.dealt >= 52) {
            window.clearInterval(interval);
            return current;
          }
          return { ...current, dealt: current.dealt + 1 };
        });
      }, DEAL_INTERVAL_MS);
      return () => window.clearInterval(interval);
    }

    if (chapter === 2) {
      setDemo(freshDemo(52));
      const interval = window.setInterval(() => {
        setDemo((current) => {
          const type = DEMO_SCRIPT[current.actions.length];
          if (!type) {
            window.clearInterval(interval);
            return current;
          }
          const { deck, action } = applyShuffleAction(current.deck, type);
          return { dealt: 52, deck, actions: [...current.actions, action] };
        });
      }, DEMO_STEP_MS);
      return () => window.clearInterval(interval);
    }

    return undefined;
  }, [chapter, reducedMotion, run]);

  const replay = useCallback(() => setRun((count) => count + 1), []);

  return { ...demo, replay };
}
