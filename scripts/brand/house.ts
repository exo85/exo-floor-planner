/**
 * The logo as a small house: its letters are the walls, seen from above in the evening.
 * One unit is 100 units of the logo. `y` is up.
 */
import {
  CanvasTexture,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  MeshBasicMaterial,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { LOGO } from "./logo.ts";

export const WALL = 0.4;
export interface Lamp {
  at: Vector3;
  color: Color;
  power: number;
}

const place = (u: number, v: number): [number, number] => [(u - 344) / 100, (v - 147) / 100];
/** A shape that lies on the ground after `flat`. */
function shapeOf(points: [number, number][]): Shape {
  return new Shape(points.map(([u, v]) => new Vector2(place(u, v)[0], -place(u, v)[1])));
}
const flat = <G extends BufferGeometry>(geometry: G): G => geometry.rotateX(-Math.PI / 2) as G;

function outline(path: string): [number, number][] {
  const { paths } = new SVGLoader().parse(`<svg><path d="${path}"/></svg>`);
  return paths[0]!.subPaths[0]!.getPoints(64).map((p) => [p.x, p.y]);
}

function planks(light: string, dark: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const context = canvas.getContext("2d")!;
  const from = new Color(light);
  const to = new Color(dark);
  let seed = 7;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < 16; row++) {
    let x = -random() * 400;
    while (x < 1024) {
      const length = 300 + random() * 300;
      context.fillStyle = `#${from.clone().lerp(to, random()).getHexString()}`;
      context.fillRect(x, row * 64, length, 64);
      context.fillStyle = "rgba(40,20,5,.35)";
      context.fillRect(x, row * 64, 3, 64);
      context.fillRect(x, row * 64, length, 3);
      x += length;
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(0.62, 0.62);
  texture.anisotropy = 8;
  return texture;
}

export function buildHouse(): { house: Group; lamps: Lamp[]; bulbs: Mesh[] } {
  const house = new Group();
  const lamps: Lamp[] = [];
  const bulbs: Mesh[] = [];
  const paint = (color: string): MeshLambertMaterial => new MeshLambertMaterial({ color });
  const add = (
    geometry: BufferGeometry,
    material: Material | Material[],
    x = 0,
    y = 0,
    z = 0,
    turn = 0,
  ): Mesh => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    mesh.castShadow = mesh.receiveShadow = true;
    house.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, r = 0.02): BufferGeometry =>
    new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01)).translate(
      0,
      h / 2,
      0,
    );
  const round = (r: number, h: number, top = r): BufferGeometry =>
    new CylinderGeometry(top, r, h, 48).translate(0, h / 2, 0);

  // The ground plate, a little larger than the logo
  const plate = new Shape();
  const [w, h] = [3.44 + 0.22, 1.47 + 0.22];
  plate
    .moveTo(-w + h, -h)
    .lineTo(w - h, -h)
    .absarc(w - h, 0, h, -Math.PI / 2, Math.PI / 2, false);
  plate.lineTo(-w + h, h).absarc(-w + h, 0, h, Math.PI / 2, (3 * Math.PI) / 2, false);
  add(
    flat(
      new ExtrudeGeometry(plate, {
        depth: 0.12,
        bevelSize: 0.03,
        bevelThickness: 0.03,
        curveSegments: 64,
      }),
    ).translate(0, -0.15, 0),
    paint("#8c979c"),
  );

  // Floors: wood inside, a terrace above and a lawn below the x
  const wood = new MeshLambertMaterial({ map: planks("#d9a873", "#b27f4d") });
  const inside = new Shape();
  inside
    .moveTo(-1.97, -1.45)
    .lineTo(1.97, -1.45)
    .absarc(1.97, 0, 1.45, -Math.PI / 2, Math.PI / 2, false);
  inside.lineTo(-1.97, 1.45).absarc(-1.97, 0, 1.45, Math.PI / 2, (3 * Math.PI) / 2, false);
  add(flat(new ShapeGeometry(inside, 64)), wood, 0, 0.004);
  const yard = (sign: 1 | -1, color: string): void => {
    const v = (value: number): number => 147 + sign * (147 - value);
    const area: [number, number][] = [
      [214, v(2)],
      [474, v(2)],
      [462, v(52)],
      [344, v(140)],
      [226, v(52)],
    ];
    add(flat(new ShapeGeometry(shapeOf(area))), paint(color), 0, 0.012);
  };
  yard(1, "#7fa765");
  yard(-1, "#a3a9a6");

  // The letters are the walls
  // From above one has to see the logo first, so the tops of the walls are white by themselves.
  const top = new MeshLambertMaterial({
    color: "#ffffff",
    emissive: "#f1f4f5",
    emissiveIntensity: 2.1,
  });
  const plaster = [top, paint("#f6f3ee")];
  for (const letter of [LOGO.e, LOGO.x, LOGO.o]) {
    const geometry = new ExtrudeGeometry(shapeOf(outline(letter)), {
      depth: WALL - 0.03,
      bevelSize: 0.012,
      bevelOffset: -0.012,
      bevelThickness: 0.015,
      bevelSegments: 3,
    });
    add(flat(geometry), plaster, 0, 0.015);
  }

  const glow = (
    x: number,
    y: number,
    z: number,
    r: number,
    power: number,
    color = "#ffab52",
  ): void => {
    lamps.push({ at: new Vector3(x, y, z), color: new Color(color), power });
    const bulb = new Mesh(
      new SphereGeometry(r, 32, 24),
      new MeshBasicMaterial({ color: new Color("#ffd9a0").multiplyScalar(5) }),
    );
    bulb.position.set(x, y, z);
    bulbs.push(bulb);
    house.add(bulb);
  };

  const cloth = paint("#3f7c86");
  const cushion = paint("#e3a13c");
  const linen = paint("#efe8dc");
  const oak = paint("#a8743f");
  const dark = paint("#3a3f45");
  const leaf = paint("#3f7a46");
  const pot = paint("#c56f4a");
  const plant = (x: number, z: number, s = 1): void => {
    add(round(0.05 * s, 0.09 * s, 0.065 * s), pot, x, 0.01, z);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      const d = i === 0 ? 0 : 0.055 * s;
      add(
        new SphereGeometry(0.052 * s, 16, 12),
        leaf,
        x + Math.cos(a) * d,
        (0.15 + (i % 3) * 0.035) * s,
        z + Math.sin(a) * d,
      );
    }
  };

  // Living room: the upper half of the e
  const cx = -1.97;
  add(round(0.4, 0.012), paint("#d8cbb6"), cx + 0.12, 0.006, -0.56);
  add(box(0.8, 0.13, 0.27, 0.05), cloth, cx, 0.01, -0.72);
  add(box(0.8, 0.27, 0.09, 0.04), cloth, cx, 0.01, -0.84);
  for (const s of [-1, 1]) add(box(0.09, 0.2, 0.28, 0.04), cloth, cx + s * 0.4, 0.01, -0.73);
  for (const s of [-1, 1])
    add(box(0.17, 0.14, 0.06, 0.03), s < 0 ? cushion : linen, cx + s * 0.22, 0.13, -0.77, s * 0.2);
  add(round(0.13, 0.02), oak, cx + 0.12, 0.11, -0.43);
  add(round(0.025, 0.11), oak, cx + 0.12, 0.01, -0.43);
  glow(cx + 0.66, 0.36, -0.62, 0.05, 1.15);
  add(round(0.008, 0.32), dark, cx + 0.66, 0.01, -0.62);
  add(round(0.05, 0.015), dark, cx + 0.66, 0.01, -0.62);
  plant(cx - 0.66, -0.5, 1.15);

  // Bedroom: the lower half of the e
  add(box(0.56, 0.1, 0.58, 0.03), oak, cx - 0.02, 0.01, 0.56);
  add(box(0.52, 0.1, 0.54, 0.045), linen, cx - 0.02, 0.09, 0.56);
  add(box(0.54, 0.075, 0.36, 0.035), paint("#7f97b8"), cx - 0.02, 0.13, 0.66);
  for (const s of [-1, 1])
    add(box(0.2, 0.06, 0.12, 0.028), paint("#ffffff"), cx - 0.02 + s * 0.13, 0.18, 0.38);
  add(box(0.15, 0.15, 0.14, 0.015), oak, cx + 0.38, 0.01, 0.36);
  glow(cx + 0.38, 0.25, 0.36, 0.04, 0.55, "#ff9c45");
  add(round(0.012, 0.06), dark, cx + 0.38, 0.16, 0.36);
  plant(cx - 0.6, 0.5, 0.9);

  // Dining room: the o
  const ox = 1.97;
  add(round(0.56, 0.012), paint("#2f6a75"), ox, 0.006, 0);
  add(round(0.5, 0.014), paint("#e9dfcd"), ox, 0.008, 0);
  add(round(0.27, 0.022), oak, ox, 0.2, 0);
  add(round(0.1, 0.02, 0.03), oak, ox, 0.01, 0);
  add(round(0.03, 0.2), oak, ox, 0.01, 0);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const [px, pz] = [ox + Math.cos(a) * 0.4, Math.sin(a) * 0.4];
    add(box(0.16, 0.03, 0.16, 0.02), linen, px, 0.115, pz, -a);
    add(
      box(0.022, 0.16, 0.16, 0.01),
      linen,
      px + Math.cos(a) * 0.08,
      0.13,
      pz + Math.sin(a) * 0.08,
      -a,
    );
    for (const [sx, sz] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const) {
      const leg = new Vector3(sx * 0.06, 0, sz * 0.06).applyAxisAngle(new Vector3(0, 1, 0), -a);
      add(round(0.008, 0.12), oak, px + leg.x, 0.01, pz + leg.z);
    }
  }
  add(round(0.05, 0.03, 0.075), paint("#f3f0ea"), ox + 0.08, 0.222, 0.07);
  for (let i = 0; i < 3; i++)
    add(
      new SphereGeometry(0.026, 16, 12),
      cushion,
      ox + 0.08 + Math.cos(i * 2.1) * 0.026,
      0.262,
      0.07 + Math.sin(i * 2.1) * 0.026,
    );
  glow(ox, 0.46, 0, 0.05, 1.15);
  plant(ox + 0.72, 0.38, 1.2);

  // Outside
  plant(-0.36, -1.16, 1.3);
  plant(0.42, -1.2, 1);
  for (const [px, pz, s] of [
    [-0.55, 1.22, 1.5],
    [0.5, 1.2, 1.7],
    [0.05, 0.86, 1.1],
  ] as const) {
    for (let i = 0; i < 6; i++)
      add(
        new SphereGeometry(0.085 * s, 18, 14),
        leaf,
        px + Math.cos(i * 2.4) * 0.06 * s * Math.min(i, 1),
        0.06 * s + (i % 2) * 0.05,
        pz + Math.sin(i * 2.4) * 0.05 * s * Math.min(i, 1),
      );
  }
  return { house, lamps, bulbs };
}
