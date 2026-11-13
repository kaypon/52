"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "zustand";

import { OrderList } from "@/components/order-list";
import { RecordsScreen } from "@/components/records-screen";
import { ResultDialog } from "@/components/result-dialog";
import { ShuffleStage } from "@/components/shuffle-stage";
import { StoryPanel } from "@/components/story-panel";
import { useDemoDeck } from "@/components/use-demo-deck";
import { assessMix } from "@/lib/mix";
import { markStorySeen, readStorySeen, type Chapter } from "@/lib/story";
import { createShuffleStore } from "@/lib/store/shuffle-store";
import type { DeckListEntry, DeckSubmissionRequest, DeckSubmissionResult } from "@/lib/types";

// three.js arrives after the page has painted, and never on the server.
const DeckCanvas = dynamic(() => import("@/components/deck/deck-canvas").then((module) => module.DeckCanvas), {
  ssr: false,
});

type Stage = "shuffle" | "records";

type ShuffleExperienceProps = {
  submitDeck?: (payload: DeckSubmissionRequest) => Promise<DeckSubmissionResult>;
  fetchDecks?: () => Promise<DeckListEntry[]>;
  /** Where to open. Left out, first visits get the story and return visits go straight to shuffling. */
  initialChapter?: Chapter;
};

async function defaultSubmitDeck(payload: DeckSubmissionRequest): Promise<DeckSubmissionResult> {
  const response = await fetch("/api/deck", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json()) as DeckSubmissionResult & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? "Unable to lock in this deck.");
  }

  return data;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ShuffleExperience({ submitDeck = defaultSubmitDeck, fetchDecks, initialChapter }: ShuffleExperienceProps) {
  const [store] = useState(createShuffleStore);
  const [stage, setStage] = useState<Stage>("shuffle");
  const [showResult, setShowResult] = useState(false);
  // Unknown until the browser says whether this visitor has seen the story.
  const [chapter, setChapter] = useState<Chapter | null>(initialChapter ?? null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [noWebgl, setNoWebgl] = useState(false);
  const handleUnavailable = useCallback(() => setNoWebgl(true), []);
  const result = useStore(store, (state) => state.result);
  const deck = useStore(store, (state) => state.deck);
  const actions = useStore(store, (state) => state.actions);
  const demo = useDemoDeck(stage === "shuffle" ? chapter : null, reducedMotion);

  useEffect(() => {
    setReducedMotion(prefersReducedMotion());
    setChapter((current) => current ?? (readStorySeen() ? 3 : 1));
  }, []);

  useEffect(() => {
    if (chapter === 3) {
      markStorySeen();
    }
  }, [chapter]);

  function handleReset() {
    setShowResult(false);
    store.getState().reset();
    setStage("shuffle");
  }

  const shownDeck = chapter === 3 ? deck : demo.deck;
  const shownAction = chapter === 3 ? actions.at(-1) : demo.actions.at(-1);
  const celebrating = Boolean(result?.isNew && showResult && assessMix(actions).wellMixed);

  return (
    <div className="app-shell">
      <header className="nav-bar">
        <Link className="nav-title" href="/">
          52!
        </Link>
        <div className="nav-actions">
          {result ? (
            <button className="secondary-button" onClick={() => setShowResult(true)} type="button">
              View result
            </button>
          ) : null}
          {chapter === 3 && stage === "shuffle" ? (
            <button className="secondary-button" onClick={() => setChapter(1)} type="button">
              How it works
            </button>
          ) : null}
          <button
            className="secondary-button"
            onClick={() => setStage(stage === "records" ? "shuffle" : "records")}
            type="button"
          >
            {stage === "records" ? "Back to Shuffle" : "Records"}
          </button>
          {chapter === 3 ? (
            <button className="secondary-button" onClick={handleReset} type="button">
              Reset deck
            </button>
          ) : null}
        </div>
      </header>

      <main className="workspace">
        {stage === "records" ? (
          <RecordsScreen fetchDecks={fetchDecks} onShuffleAgain={handleReset} />
        ) : (
          <div className="experience">
            <div className="deck-stage">
              {chapter !== null && !noWebgl ? (
                <DeckCanvas
                  celebrate={celebrating}
                  dealt={chapter === 1 ? demo.dealt : 52}
                  lastAction={shownAction}
                  onUnavailable={handleUnavailable}
                  order={shownDeck}
                />
              ) : null}
              {chapter !== null && !noWebgl ? (
                <p className="stage-hint">Drag to look around. Double-click to reset.</p>
              ) : null}
              <OrderList deck={shownDeck} visible={noWebgl} />
            </div>
            <aside className="side-panel">
              {chapter === 3 ? (
                <ShuffleStage store={store} submitDeck={submitDeck} onResult={() => setShowResult(true)} />
              ) : chapter !== null ? (
                <StoryPanel
                  chapter={chapter}
                  dealt={demo.dealt}
                  demoActions={demo.actions}
                  demoDeck={demo.deck}
                  onChapter={setChapter}
                  onReplay={demo.replay}
                />
              ) : null}
            </aside>
          </div>
        )}
      </main>

      {result && showResult ? (
        <ResultDialog
          result={result}
          verdict={assessMix(actions)}
          onClose={() => setShowResult(false)}
          onViewRecords={() => {
            setShowResult(false);
            setStage("records");
          }}
        />
      ) : null}
    </div>
  );
}
