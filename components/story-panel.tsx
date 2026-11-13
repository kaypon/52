"use client";

import { MixMeter } from "@/components/mix-meter";
import { CHAPTERS, formatBig, orderingsAfter, type Chapter } from "@/lib/story";
import type { DeckOrder, ShuffleAction } from "@/lib/types";

type StoryPanelProps = {
  chapter: 1 | 2;
  onChapter: (chapter: Chapter) => void;
  dealt: number;
  demoDeck: DeckOrder;
  demoActions: ShuffleAction[];
  onReplay: () => void;
};

export function StoryPanel({ chapter, onChapter, dealt, demoDeck, demoActions, onReplay }: StoryPanelProps) {
  const { title, body } = CHAPTERS[chapter];

  return (
    <section className="story-panel" data-testid="story-panel">
      <p className="eyebrow">Chapter {chapter} of 3</p>
      <h2>{title}</h2>

      {chapter === 1 ? (
        <div className="orderings">
          <span className="orderings-label">
            {dealt === 0 ? "No cards dealt" : `${dealt} ${dealt === 1 ? "card" : "cards"} dealt. Possible orders:`}
          </span>
          <strong className="orderings-count" data-testid="orderings-count">
            {formatBig(orderingsAfter(dealt))}
          </strong>
        </div>
      ) : (
        <MixMeter actions={demoActions} deck={demoDeck} />
      )}

      {body.map((paragraph) => (
        <p key={paragraph} className="story-copy">
          {paragraph}
        </p>
      ))}

      <div className="story-nav">
        {chapter === 2 ? (
          <button className="secondary-button" onClick={() => onChapter(1)} type="button">
            Back
          </button>
        ) : null}
        <button className="secondary-button" onClick={onReplay} type="button">
          Replay
        </button>
        <button className="primary-button" onClick={() => onChapter(chapter === 1 ? 2 : 3)} type="button">
          Next
        </button>
      </div>
      <button className="link-button" onClick={() => onChapter(3)} type="button">
        Skip to shuffling
      </button>
    </section>
  );
}
