// Every card face, plus one back, drawn onto a single canvas at runtime and
// used as one texture. No image files to download.
import * as THREE from "three";

import { createCanonicalDeck } from "@/lib/deck";
import type { CardId } from "@/lib/types";

const CELL_W = 200;
const CELL_H = 280;
const COLUMNS = 9;
const ROWS = 6;
const RED = "#ff3f3a";
const INK = "#191611";
const FACE = "#fffdf7";
const BACK = "#2d7dff";

export type CardUv = { u0: number; v0: number; u1: number; v1: number };
export type CardAtlas = {
  texture: THREE.CanvasTexture;
  uv(card: CardId | "back"): CardUv;
  /** Redraw with another font, once it has loaded. */
  redraw(fontFamily: string): void;
  dispose(): void;
};

type Ctx = CanvasRenderingContext2D;

// Suits are drawn as shapes, not typed: font suit glyphs turn into emoji on some phones.
function suitPath(ctx: Ctx, suit: string, cx: number, cy: number, size: number) {
  const s = size / 2;
  ctx.beginPath();
  if (suit === "D") {
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.78, cy);
    ctx.lineTo(cx, cy + s);
    ctx.lineTo(cx - s * 0.78, cy);
    ctx.closePath();
    return;
  }
  if (suit === "H") {
    ctx.moveTo(cx, cy + s);
    ctx.bezierCurveTo(cx - s * 1.5, cy - s * 0.1, cx - s * 0.75, cy - s * 1.25, cx, cy - s * 0.45);
    ctx.bezierCurveTo(cx + s * 0.75, cy - s * 1.25, cx + s * 1.5, cy - s * 0.1, cx, cy + s);
    ctx.closePath();
    return;
  }
  if (suit === "S") {
    ctx.moveTo(cx, cy - s);
    ctx.bezierCurveTo(cx + s * 1.5, cy + s * 0.1, cx + s * 0.75, cy + s * 1.05, cx + s * 0.12, cy + s * 0.4);
    ctx.lineTo(cx + s * 0.4, cy + s);
    ctx.lineTo(cx - s * 0.4, cy + s);
    ctx.lineTo(cx - s * 0.12, cy + s * 0.4);
    ctx.bezierCurveTo(cx - s * 0.75, cy + s * 1.05, cx - s * 1.5, cy + s * 0.1, cx, cy - s);
    ctx.closePath();
    return;
  }
  // Club: three lobes and a stem.
  const r = s * 0.44;
  ctx.arc(cx, cy - s * 0.5, r, 0, Math.PI * 2);
  ctx.moveTo(cx - s * 0.48 + r, cy + s * 0.15);
  ctx.arc(cx - s * 0.48, cy + s * 0.15, r, 0, Math.PI * 2);
  ctx.moveTo(cx + s * 0.48 + r, cy + s * 0.15);
  ctx.arc(cx + s * 0.48, cy + s * 0.15, r, 0, Math.PI * 2);
  ctx.moveTo(cx - s * 0.14, cy);
  ctx.lineTo(cx + s * 0.14, cy);
  ctx.lineTo(cx + s * 0.4, cy + s);
  ctx.lineTo(cx - s * 0.4, cy + s);
  ctx.closePath();
}

function drawFace(ctx: Ctx, card: CardId, x: number, y: number, fontFamily: string) {
  const suit = card.slice(-1);
  const rank = card.slice(0, -1);
  const color = suit === "H" || suit === "D" ? RED : INK;

  ctx.fillStyle = FACE;
  ctx.fillRect(x, y, CELL_W, CELL_H);

  // Rank up top, suit below: both as large as the card allows, to read when small.
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${rank.length > 1 ? 104 : 124}px ${fontFamily}`;
  ctx.fillText(rank, x + CELL_W / 2, y + CELL_H * 0.3);

  suitPath(ctx, suit, x + CELL_W / 2, y + CELL_H * 0.71, 104);
  ctx.fill();
}

function drawBack(ctx: Ctx, x: number, y: number, fontFamily: string) {
  ctx.fillStyle = BACK;
  ctx.fillRect(x, y, CELL_W, CELL_H);

  ctx.strokeStyle = FACE;
  ctx.lineWidth = 7;
  ctx.strokeRect(x + 22, y + 22, CELL_W - 44, CELL_H - 44);

  ctx.fillStyle = "rgba(255, 253, 247, 0.28)";
  for (let row = 0; row < 7; row += 1) {
    for (let column = 0; column < 5; column += 1) {
      if ((row + column) % 2 === 0) {
        suitPath(ctx, "D", x + 44 + column * 28, y + 50 + row * 30, 22);
        ctx.fill();
      }
    }
  }

  ctx.fillStyle = FACE;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `64px ${fontFamily}`;
  ctx.fillText("52!", x + CELL_W / 2, y + CELL_H / 2);
}

export function createCardAtlas(fontFamily: string): CardAtlas {
  const canvas = document.createElement("canvas");
  canvas.width = CELL_W * COLUMNS;
  canvas.height = CELL_H * ROWS;
  const cards = createCanonicalDeck();
  const cellOf = (card: CardId | "back") => {
    const index = card === "back" ? cards.length : cards.indexOf(card);
    return { column: index % COLUMNS, row: Math.floor(index / COLUMNS) };
  };

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  function redraw(family: string) {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.fillStyle = FACE;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const card of cards) {
      const { column, row } = cellOf(card);
      drawFace(ctx, card, column * CELL_W, row * CELL_H, family);
    }
    const back = cellOf("back");
    drawBack(ctx, back.column * CELL_W, back.row * CELL_H, family);
    texture.needsUpdate = true;
  }

  redraw(fontFamily);

  return {
    texture,
    redraw,
    uv(card) {
      const { column, row } = cellOf(card);
      // Canvas rows run down, texture v runs up.
      return {
        u0: column / COLUMNS,
        u1: (column + 1) / COLUMNS,
        v0: 1 - (row + 1) / ROWS,
        v1: 1 - row / ROWS,
      };
    },
    dispose: () => texture.dispose(),
  };
}
