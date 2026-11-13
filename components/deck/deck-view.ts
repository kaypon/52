// The 3D deck: one scene, 52 toon cards, and the animation of every move.
// It follows whatever order it is given and never decides one itself.
import * as THREE from "three";

import { createCardAtlas, type CardAtlas } from "@/components/deck/card-atlas";
import { Confetti } from "@/components/deck/confetti";
import {
  CARD_ASPECT,
  cardSize,
  planMove,
  spreadPoses,
  stackPoses,
  viewBounds,
  type CardPose,
} from "@/components/deck/layout";
import {
  createOutlineMaterial,
  easeInOutCubic,
  easeOutBack,
  INK,
  TOON_COLORS,
  toonRamp,
} from "@/components/deck/toon";
import { createCanonicalDeck } from "@/lib/deck";
import type { CardId, DeckOrder, ShuffleAction } from "@/lib/types";

type Tween = {
  from: CardPose;
  to: CardPose;
  start: number;
  duration: number;
  ease: (t: number) => number;
  /** Fly in an arc over the table rather than sliding across it. */
  arc: number;
};

type Card = {
  id: CardId;
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  pose: CardPose;
  tween: Tween | null;
};

type RunningPlan = {
  stages: Map<CardId, CardPose>[];
  starts: number[];
  durations: number[];
  next: number;
};

const CARD_H = 1 / CARD_ASPECT;
const CARD_DEPTH = 0.011;
const CORNER = 0.075;
const OUTLINE = 0.04;
const FOV = 32;
const CAMERA_TILT = 0.32;
const MAX_PITCH = (70 * Math.PI) / 180;
const DRAG_SPEED = 0.008;
const DEAL_MS = 320;
const FONT_FALLBACK = '"Arial Black", Impact, sans-serif';

function roundedCard(): THREE.ExtrudeGeometry {
  const w = 0.5;
  const h = CARD_H / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w + CORNER, -h);
  shape.lineTo(w - CORNER, -h);
  shape.quadraticCurveTo(w, -h, w, -h + CORNER);
  shape.lineTo(w, h - CORNER);
  shape.quadraticCurveTo(w, h, w - CORNER, h);
  shape.lineTo(-w + CORNER, h);
  shape.quadraticCurveTo(-w, h, -w, h - CORNER);
  shape.lineTo(-w, -h + CORNER);
  shape.quadraticCurveTo(-w, -h, -w + CORNER, -h);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: CARD_DEPTH, bevelEnabled: false, curveSegments: 5 });
  geometry.translate(0, 0, -CARD_DEPTH / 2);
  return geometry;
}

/** Point the front of a card at its face in the atlas and the rear at the shared back. */
function mapCard(geometry: THREE.BufferGeometry, atlas: CardAtlas, card: CardId) {
  const face = atlas.uv(card);
  const back = atlas.uv("back");
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const uv = geometry.getAttribute("uv");
  const inset = 0.02;
  for (let index = 0; index < position.count; index += 1) {
    const nz = normal.getZ(index);
    if (Math.abs(nz) < 0.5) continue;
    const across = THREE.MathUtils.lerp(inset, 1 - inset, position.getX(index) + 0.5);
    const up = THREE.MathUtils.lerp(inset, 1 - inset, position.getY(index) / CARD_H + 0.5);
    const cell = nz > 0 ? face : back;
    const u = nz > 0 ? across : 1 - across;
    uv.setXY(index, THREE.MathUtils.lerp(cell.u0, cell.u1, u), THREE.MathUtils.lerp(cell.v0, cell.v1, up));
  }
  uv.needsUpdate = true;
}

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

function mixPose(from: CardPose, to: CardPose, t: number): CardPose {
  return {
    x: mix(from.x, to.x, t),
    y: mix(from.y, to.y, t),
    z: mix(from.z, to.z, t),
    rotX: mix(from.rotX, to.rotX, t),
    rotY: mix(from.rotY, to.rotY, t),
    rotZ: mix(from.rotZ, to.rotZ, t),
    scale: mix(from.scale, to.scale, t),
  };
}

export class DeckView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  /** Everything that turns when the visitor drags to look around. */
  private deck = new THREE.Group();
  private cards = new Map<CardId, Card>();
  private atlas: CardAtlas;
  private ramp = toonRamp();
  private baseGeometry = roundedCard();
  private materials: THREE.Material[];
  private outlineMaterial = createOutlineMaterial();
  private confetti: Confetti;

  private order: DeckOrder = createCanonicalDeck();
  private placed = false;
  private dealt = 52;
  private aspect = 1;
  private cardW = 1;
  private spread = new Map<CardId, CardPose>();
  private plan: RunningPlan | null = null;

  private yaw = 0;
  private pitch = 0;
  private drag: { id: number; x: number; y: number } | null = null;
  private orbitReset: { yaw: number; pitch: number; start: number } | null = null;

  private running = false;
  private lastFrame = 0;
  private disposed = false;
  private reducedMotion: boolean;

  constructor(
    private canvas: HTMLCanvasElement,
    opts: { reducedMotion: boolean; dealt?: number },
  ) {
    this.reducedMotion = opts.reducedMotion;
    // Start with the right cards in the pile, so the first frame is not a full spread.
    this.dealt = Math.max(0, Math.min(52, Math.floor(opts.dealt ?? 52)));
    // Throws when the browser cannot give us WebGL; the caller falls back to text.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;

    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(3, -4.5, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 10;
    key.shadow.blurSamples = 16;
    key.shadow.bias = -0.0005;
    const shadowCam = key.shadow.camera;
    shadowCam.left = shadowCam.bottom = -8;
    shadowCam.right = shadowCam.top = 8;
    shadowCam.near = 1;
    shadowCam.far = 30;
    const fill = new THREE.HemisphereLight(0xffffff, 0xd9d2c3, 0.5);
    fill.position.set(0, 0, 1);
    this.scene.add(key, fill);

    // The page's paper shows through; this plane only catches shadows.
    const table = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.ShadowMaterial({ color: INK, opacity: 0.2, depthWrite: false }),
    );
    table.position.z = -0.04;
    table.receiveShadow = true;
    this.scene.add(table, this.deck);

    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim();
    const font = family ? `${family}, ${FONT_FALLBACK}` : FONT_FALLBACK;
    this.atlas = createCardAtlas(font);
    // The display font may still be on its way; redraw the faces when it lands.
    document.fonts
      ?.load(`100px ${font}`)
      .then(() => {
        if (!this.disposed) {
          this.atlas.redraw(font);
          this.invalidate();
        }
      })
      .catch(() => undefined);

    this.materials = [
      new THREE.MeshToonMaterial({ map: this.atlas.texture, gradientMap: this.ramp }),
      new THREE.MeshToonMaterial({ color: 0xfffdf7, gradientMap: this.ramp }),
    ];

    for (const id of this.order) {
      const geometry = this.baseGeometry.clone();
      mapCard(geometry, this.atlas, id);
      const mesh = new THREE.Mesh(geometry, this.materials);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const outline = new THREE.Mesh(this.baseGeometry, this.outlineMaterial);
      outline.scale.set(1 + OUTLINE * 2, 1 + OUTLINE * 2 * CARD_ASPECT, 2.6);
      mesh.add(outline);
      this.deck.add(mesh);
      this.cards.set(id, { id, mesh, geometry, pose: stackPoses(this.order).get(id)!, tween: null });
    }

    this.confetti = new Confetti(this.scene, TOON_COLORS, this.ramp, 0);

    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("dblclick", this.onDoubleClick);

    this.resize();
  }

  /** Follow a new order. With the action that caused it, the move is acted out. */
  setOrder(order: DeckOrder, action?: ShuffleAction): void {
    const same = this.placed && order.length === this.order.length && order.every((card, i) => card === this.order[i]);
    if (same) return;

    this.settle();
    const before = this.order;
    this.order = [...order];
    this.spread = spreadPoses(this.order, this.aspect);

    if (!this.placed) {
      this.placed = true;
      this.settle();
      return;
    }

    const plan = planMove(action?.type ?? null, before, this.order, action?.meta, this.aspect, this.reducedMotion);
    if (plan.durationMs <= 0) {
      this.settle();
      return;
    }

    // The landing gets the largest share: it is the part with the bounce.
    const count = plan.stages.length;
    const landing = count === 1 ? plan.durationMs : plan.durationMs * 0.4;
    const step = count === 1 ? 0 : (plan.durationMs - landing) / (count - 1);
    const now = performance.now();
    this.plan = {
      stages: plan.stages,
      durations: plan.stages.map((_, index) => (index === count - 1 ? landing : step)),
      starts: plan.stages.map((_, index) => now + index * step),
      next: 0,
    };
    this.invalidate();
  }

  /** How many cards have been dealt out; the rest wait in a pile. */
  setDealt(count: number): void {
    const dealt = Math.max(0, Math.min(52, Math.floor(count)));
    if (dealt === this.dealt) return;
    if (this.plan) this.settle();

    const from = Math.min(dealt, this.dealt);
    const to = Math.max(dealt, this.dealt);
    this.dealt = dealt;
    const now = performance.now();
    for (let index = from; index < to; index += 1) {
      const card = this.cards.get(this.order[index])!;
      const rest = this.restPose(card.id, index);
      if (this.reducedMotion) {
        card.pose = rest;
        card.tween = null;
      } else {
        card.tween = { from: card.pose, to: rest, start: now, duration: DEAL_MS, ease: easeOutBack, arc: 0.6 };
      }
    }
    this.invalidate();
  }

  celebrate(): void {
    if (this.reducedMotion) return;
    this.confetti.burst(180);
    this.invalidate();
  }

  resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;

    this.renderer.setSize(width, height, false);
    this.aspect = width / height;
    this.cardW = cardSize(this.aspect).w;
    this.spread = spreadPoses(this.order, this.aspect);

    const { halfH } = viewBounds(this.aspect);
    const distance = (halfH * 1.16) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    this.camera.aspect = this.aspect;
    this.camera.position.set(0, -Math.sin(CAMERA_TILT) * distance, Math.cos(CAMERA_TILT) * distance);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, -halfH * 0.04, 0);
    this.camera.updateProjectionMatrix();

    this.settle();
  }

  dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("dblclick", this.onDoubleClick);
    for (const card of this.cards.values()) card.geometry.dispose();
    this.baseGeometry.dispose();
    this.materials.forEach((material) => material.dispose());
    this.outlineMaterial.dispose();
    this.confetti.dispose();
    this.atlas.dispose();
    this.ramp.dispose();
    this.renderer.dispose();
  }

  /** Where a card belongs when nothing is moving. */
  private restPose(id: CardId, index: number): CardPose {
    if (index < this.dealt) {
      return this.spread.get(id)!;
    }
    // Not dealt yet: waiting in a pile held above the table.
    const pile = stackPoses(this.order).get(id)!;
    return { ...pile, z: pile.z + 0.7 };
  }

  /** Drop whatever is playing and put every card where it belongs, now. */
  private settle(): void {
    this.plan = null;
    this.order.forEach((id, index) => {
      const card = this.cards.get(id)!;
      card.pose = this.restPose(id, index);
      card.tween = null;
    });
    this.invalidate();
  }

  private startStage(index: number, now: number): void {
    const plan = this.plan!;
    const stage = plan.stages[index];
    const duration = plan.durations[index];
    const landing = index === plan.stages.length - 1;
    this.order.forEach((id, position) => {
      const card = this.cards.get(id)!;
      // On the landing, cards peel off one after another in their new order.
      const delay = landing ? (position / 51) * duration * 0.3 : 0;
      card.tween = {
        from: card.pose,
        to: stage.get(id)!,
        start: now + delay,
        duration: landing ? duration * 0.7 : duration,
        ease: landing ? easeOutBack : easeInOutCubic,
        arc: landing ? 0.5 : 0,
      };
    });
  }

  private invalidate(): void {
    if (this.running || this.disposed) return;
    this.running = true;
    this.lastFrame = performance.now();
    this.renderer.setAnimationLoop(this.frame);
  }

  private frame = (): void => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    let active = this.drag !== null;

    if (this.plan) {
      while (this.plan.next < this.plan.stages.length && now >= this.plan.starts[this.plan.next]) {
        this.startStage(this.plan.next, now);
        this.plan.next += 1;
      }
      if (this.plan.next >= this.plan.stages.length) {
        this.plan = null;
      } else {
        active = true;
      }
    }

    for (const card of this.cards.values()) {
      const tween = card.tween;
      if (tween) {
        const progress = THREE.MathUtils.clamp((now - tween.start) / tween.duration, 0, 1);
        card.pose = mixPose(tween.from, tween.to, tween.ease(progress));
        if (tween.arc) {
          const travel = Math.hypot(tween.to.x - tween.from.x, tween.to.y - tween.from.y);
          card.pose.z += Math.sin(Math.PI * progress) * tween.arc * Math.min(1, travel / 3);
        }
        if (progress >= 1) {
          card.pose = tween.to;
          card.tween = null;
        } else {
          active = true;
        }
      }
      const { pose, mesh } = card;
      const size = this.cardW * pose.scale;
      mesh.position.set(pose.x, pose.y, pose.z);
      mesh.rotation.set(pose.rotX, pose.rotY, pose.rotZ);
      mesh.scale.set(size, size, pose.scale);
    }

    if (this.orbitReset) {
      const progress = THREE.MathUtils.clamp((now - this.orbitReset.start) / 450, 0, 1);
      const eased = this.reducedMotion ? 1 : easeInOutCubic(progress);
      this.yaw = mix(this.orbitReset.yaw, 0, eased);
      this.pitch = mix(this.orbitReset.pitch, 0, eased);
      if (progress >= 1) {
        this.orbitReset = null;
      } else {
        active = true;
      }
    }
    this.deck.rotation.set(this.pitch, this.yaw, 0);

    this.confetti.update(dt);
    active = active || this.confetti.active;

    this.renderer.render(this.scene, this.camera);

    // Nothing moving: stop drawing until something does.
    if (!active) {
      this.running = false;
      this.renderer.setAnimationLoop(null);
    }
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    this.orbitReset = null;
    this.canvas.setPointerCapture(event.pointerId);
    this.invalidate();
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.drag || event.pointerId !== this.drag.id) return;
    this.yaw += (event.clientX - this.drag.x) * DRAG_SPEED;
    this.pitch = THREE.MathUtils.clamp(this.pitch + (event.clientY - this.drag.y) * DRAG_SPEED, -MAX_PITCH, MAX_PITCH);
    this.drag.x = event.clientX;
    this.drag.y = event.clientY;
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (!this.drag || event.pointerId !== this.drag.id) return;
    this.drag = null;
  };

  private onDoubleClick = (): void => {
    // Unwind the short way round.
    const yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    this.orbitReset = { yaw, pitch: this.pitch, start: performance.now() };
    this.invalidate();
  };
}
