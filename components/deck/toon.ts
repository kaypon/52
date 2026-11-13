// The cube's toon kit: three hard bands of light, an ink shell around every
// shape, and easings that wind up and overshoot.
import * as THREE from "three";

export const INK = 0x191611;
export const PAPER = 0xf2f2f0;
/** Red, green, yellow, orange, blue: the cube's toon stickers. */
export const TOON_COLORS = [0xff3f3a, 0x22cc66, 0xffd600, 0xff8c1a, 0x2d7dff];

export function toonRamp(): THREE.DataTexture {
  // Shadow, mid, lit.
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  const ramp = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

/** Drawn on a slightly larger copy of a mesh, back faces only: an ink outline. */
export function createOutlineMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
}

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export const easeInOutBack = (t: number, c1 = 1.1) => {
  const c2 = c1 * 1.525;
  return t < 0.5
    ? ((2 * t) ** 2 * ((c2 + 1) * 2 * t - c2)) / 2
    : ((2 * t - 2) ** 2 * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
};

export const easeOutBack = (t: number, c1 = 1.4) => 1 + (c1 + 1) * (t - 1) ** 3 + c1 * (t - 1) ** 2;
