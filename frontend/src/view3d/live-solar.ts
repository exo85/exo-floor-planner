/** Solar modules that glow with what they give, and light that runs over them. */
import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Object3D,
} from "three";
import type { Point3 } from "../core/camera.ts";
import { piecePanes, roofPanesOf, type SolarPane } from "../core/solar.ts";
import type { Floor, Point } from "../core/types.ts";

/** The frame of a module on a roof, in metres. */
const THICK = 0.05;
/** Cells next to each other, and above each other. */
const CELLS = [6, 10] as const;
const PIXELS = 18;
const GLOW = "#1f6fe0";
/** 20 pictures in a second are enough for light that runs slowly. */
const PICTURE_MS = 48;
/** Metres in a second, and metres between two waves. */
const SPEED = 2.2;
const WAVE = 9;
const WIDE = 1.1;

export interface SolarFloor {
  readonly floor: Floor;
  readonly above: Floor | undefined;
  readonly below: Floor | undefined;
  readonly group: Object3D;
  /** Height of the floor in the scene. */
  readonly z: number;
  readonly hasRoof: boolean;
  readonly isBehind: boolean;
}

export interface PlacedPane extends SolarPane {
  readonly z: number;
}

export class LiveSolar {
  panes: readonly PlacedPane[] = [];
  private meshes: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];
  private materials: { solid: MeshStandardMaterial; clear: MeshStandardMaterial } | null = null;
  private known: readonly unknown[] = [];
  private part = 0;

  /** `changed` is called when the plan has to be drawn again. */
  constructor(private readonly changed: () => void) {}

  setFloors(floors: readonly SolarFloor[]): void {
    const known = floors.flatMap((f) => [f.group, f.z, f.hasRoof, f.above, f.below]);
    if (known.length === this.known.length && known.every((k, i) => k === this.known[i])) return;
    this.known = known;
    this.clear();
    this.panes = floors.flatMap(({ floor, above, below, group, z, hasRoof, isBehind }) => {
      if (isBehind) return [];
      const roof = hasRoof ? roofPanesOf(floor, { above, below }) : [];
      const pieces = piecePanes(floor);
      this.add(group, roof, THICK, false);
      for (const clear of [false, true]) {
        this.add(
          group,
          pieces.filter((p) => p.clear === clear),
          0,
          clear,
        );
      }
      return [...roof, ...pieces].map((pane) => ({ ...pane, z }));
    });
  }

  /** From 0, at night, to 1, in full sun. */
  setPart(part: number): void {
    if (part === this.part) return;
    this.part = part;
    this.glow();
    if (this.meshes.length > 0) this.changed();
  }

  dispose(): void {
    this.clear();
    this.panes = [];
    this.known = [];
    if (!this.materials) return;
    const { solid, clear } = this.materials;
    solid.map?.dispose();
    solid.emissiveMap?.dispose();
    solid.dispose();
    clear.dispose();
    this.materials = null;
  }

  private clear(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      mesh.removeFromParent();
    }
    this.meshes = [];
  }

  private add(group: Object3D, panes: readonly SolarPane[], thick: number, clear: boolean): void {
    if (panes.length === 0) return;
    this.materials ??= createMaterials();
    this.glow();
    const mesh = new Mesh(
      geometryOf(panes, thick),
      clear ? this.materials.clear : this.materials.solid,
    );
    mesh.receiveShadow = true;
    group.add(mesh);
    this.meshes.push(mesh);
  }

  private glow(): void {
    if (!this.materials) return;
    const intensity = this.part === 0 ? 0 : 0.12 + 0.6 * this.part;
    this.materials.solid.emissiveIntensity = intensity;
    this.materials.clear.emissiveIntensity = intensity;
  }
}

function geometryOf(panes: readonly SolarPane[], thick: number): BufferGeometry {
  const [positions, normals, uvs]: [number[], number[], number[]] = [[], [], []];
  const quad = (
    corners: readonly Point3[],
    [nx, ny, nz]: Point3,
    uv: readonly (readonly [number, number])[],
  ): void => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z] = corners[i]!;
      positions.push(x, z, y);
      normals.push(nx, nz, ny);
      uvs.push(...uv[i]!);
    }
  };
  const whole = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ] as const;
  const edge = [0, 0, 0, 0].map(() => [0.004, 0.004] as const);
  for (const { corners, normal } of panes) {
    quad(corners, normal, whole);
    if (thick === 0) continue;
    const below = corners.map((c) => c.map((v, k) => v - normal[k]! * thick) as unknown as Point3);
    corners.forEach((a, i) => {
      const k = (i + 1) % 4;
      const b = corners[k]!;
      // Away from the middle: along the side before this edge.
      const before = corners[(i + 3) % 4]!;
      const size = Math.hypot(...a.map((v, j) => v - before[j]!));
      const out = a.map((v, j) => (v - before[j]!) / size) as unknown as Point3;
      quad([a, b, below[k]!, below[i]!], out, edge);
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  return geometry;
}

function createMaterials(): { solid: MeshStandardMaterial; clear: MeshStandardMaterial } {
  const options = {
    map: moduleTexture("#a9b1bc", "#0c1a33", "#33496f"),
    // Only the cells glow, not the frame around them.
    emissiveMap: moduleTexture("#000000", "#ffffff", "#30405c"),
    emissive: GLOW,
    emissiveIntensity: 0,
    roughness: 0.28,
    metalness: 0.15,
    side: DoubleSide,
  };
  return {
    solid: new MeshStandardMaterial(options),
    clear: new MeshStandardMaterial({
      ...options,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  };
}

function moduleTexture(frame: string, cell: string, line: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  const [columns, rows] = CELLS;
  const border = 5;
  canvas.width = columns * PIXELS + 2 * border;
  canvas.height = rows * PIXELS + 2 * border;
  const c = canvas.getContext("2d");
  if (c) {
    c.fillStyle = frame;
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = line;
    c.fillRect(border, border, columns * PIXELS, rows * PIXELS);
    c.fillStyle = cell;
    for (let i = 0; i < columns; i++) {
      for (let j = 0; j < rows; j++) {
        c.fillRect(border + i * PIXELS + 1, border + j * PIXELS + 1, PIXELS - 2, PIXELS - 2);
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A module on the screen. */
interface Shown {
  readonly points: readonly Point[];
  /** Where the wave meets it, in metres. */
  readonly at: number;
}

/**
 * Light that runs over the modules. It has a canvas of its own above the house, so the house does
 * not have to be drawn again for it.
 */
export class SolarShine {
  readonly canvas = document.createElement("canvas");
  /** For the tests: how many pictures were drawn. */
  pictures = 0;
  private shown: readonly Shown[] = [];
  private part = 0;
  private visible = true;
  private request = 0;
  private last = 0;
  private time = 0;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");

  /** Puts its canvas on top of `below`, but only when there is something to draw. */
  constructor(private readonly below: HTMLElement) {
    this.canvas.className = "shine";
    this.canvas.setAttribute("aria-hidden", "true");
    this.calm.addEventListener("change", this.run);
  }

  setPart(part: number): void {
    if (part === this.part) return;
    this.part = part;
    this.run();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.run();
  }

  /** `screenOf` returns null for what one does not see. */
  place(
    panes: readonly PlacedPane[],
    eye: Point3,
    screenOf: (p: Point3) => Point | null,
    isHidden: (p: Point3) => boolean,
  ): void {
    this.shown = panes.flatMap(({ corners, normal, z }): Shown[] => {
      const [a, , c] = corners;
      const middle: Point3 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2 + z];
      const faces = middle.reduce((sum, v, k) => sum + (eye[k]! - v) * normal[k]!, 0) > 0;
      if (!faces || isHidden(middle)) return [];
      const points = corners.map((p) => screenOf([p[0], p[1], p[2] + z]));
      if (points.includes(null)) return [];
      return [{ points: points as Point[], at: middle[0] + middle[1] * 0.6 }];
    });
    const isNeeded = panes.length > 0;
    if (isNeeded && !this.canvas.isConnected) this.below.after(this.canvas);
    else if (!isNeeded) this.canvas.remove();
    this.run();
    this.draw();
  }

  dispose(): void {
    cancelAnimationFrame(this.request);
    this.request = 0;
    this.calm.removeEventListener("change", this.run);
    this.canvas.remove();
    this.shown = [];
  }

  private readonly run = (): void => {
    const moves = this.visible && this.part > 0 && this.shown.length > 0 && !this.calm.matches;
    if (moves && !this.request) this.request = requestAnimationFrame(this.next);
    else if (!moves && this.request) {
      cancelAnimationFrame(this.request);
      this.request = 0;
      this.draw(true);
    }
  };

  private readonly next = (now: number): void => {
    this.request = requestAnimationFrame(this.next);
    const passed = now - this.last;
    if (passed < PICTURE_MS) return;
    this.last = now;
    this.time += Math.min(0.2, passed / 1000);
    this.draw();
  };

  private draw(empty = false): void {
    if (!this.request && !empty) return;
    const { canvas } = this;
    const { clientWidth: w, clientHeight: h } = canvas;
    const c = canvas.getContext("2d");
    if (!c || w === 0) return;
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    c.clearRect(0, 0, w, h);
    if (empty) return;
    this.pictures++;
    c.fillStyle = "#d9f0ff";
    const wave = this.time * SPEED;
    for (const { points, at } of this.shown) {
      const gap = ((((at - wave) % WAVE) + WAVE) % WAVE) - WAVE / 2;
      const light = Math.exp(-((gap / WIDE) ** 2));
      if (light < 0.03) continue;
      c.globalAlpha = light * (0.18 + 0.42 * this.part);
      c.beginPath();
      points.forEach((p, i) => (i === 0 ? c.moveTo(...p) : c.lineTo(...p)));
      c.closePath();
      c.fill();
    }
    c.globalAlpha = 1;
  }
}
