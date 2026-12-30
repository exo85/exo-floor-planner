/**
 * The materials of the 3D view. They are the simple ones of three.js with some additions:
 *
 * - Walls are cut at a height that can change without building them again, or turn into glass.
 * - Lamps shine from a small picture of the floor (see lamp-map.ts), not from real light
 *   sources. So light stops at walls, and a hundred lamps cost as much as one.
 * - Themes can draw their own light (see `Shade` in themes.ts).
 */
import {
  AdditiveBlending,
  DataTexture,
  DoubleSide,
  FloatType,
  FrontSide,
  LineBasicMaterial,
  MeshLambertMaterial,
  NearestFilter,
  NormalBlending,
  RGFormat,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
  type Material,
  type Texture,
} from "three";
import type { Shade } from "../core/themes.ts";

/** More walls and corners than this on one floor are not cut. They stay as they are. */
export const MAX_WALLS = 1024;

export interface FloorUniforms {
  /** For every wall, how high it is and how clear, 0 to 1. */
  readonly cuts: IUniform<DataTexture>;
  readonly lamps: IUniform<Texture | null>;
  /** Left, top, and one divided by the size of the area that the lamp picture covers. */
  readonly lampArea: IUniform<Vector4>;
  readonly lampPower: IUniform<number>;
  /** Light by colour of the surface, light without it, and how dark the sun's shadow is. */
  readonly lampMix: IUniform<Vector3>;
  /** `sun`, `feet` and `depth` of the theme. */
  readonly shade: IUniform<Vector3>;
  /** What is left of the colours in the evening. */
  readonly dusk: IUniform<Vector3>;
  /** How much snow lies outside, 0 to 1. */
  readonly snow: IUniform<number>;
}

export function floorUniforms(shade: Shade | null): FloorUniforms {
  const heights = new DataTexture(
    new Float32Array(MAX_WALLS * 2).map((_, i) => (i % 2 ? 0 : 100)),
    MAX_WALLS,
    1,
    RGFormat,
    FloatType,
  );
  heights.minFilter = NearestFilter;
  heights.magFilter = NearestFilter;
  heights.needsUpdate = true;
  return {
    cuts: { value: heights },
    lamps: { value: null },
    lampArea: { value: new Vector4(0, 0, 1, 1) },
    lampPower: { value: 0 },
    lampMix: { value: new Vector3(...(shade?.lamp ?? [1, 0]), 0) },
    shade: { value: shade ? new Vector3(shade.sun, shade.feet, shade.depth) : new Vector3() },
    dusk: { value: new Vector3(1, 1, 1) },
    snow: { value: 0 },
  };
}

const VERTEX_HEAD = /* glsl */ `
#include <common>
varying vec3 vPlace;
varying vec3 vFacing;
varying float vLit;
varying float vShine;
varying float vRise;
varying float vClear;
#ifdef IS_WALL
  // Width and height of the picture in metres, and how far it is turned.
  uniform vec2 uTile;
  uniform vec2 uTurn;
#endif
#ifdef IS_CUT
  // Number of the wall, bottom of the shape, how much lamps shine on it, and how much it
  // shines by itself.
  attribute vec4 surface;
  uniform sampler2D uCuts;
#endif
`;

const VERTEX_PLACE = /* glsl */ `
#include <begin_vertex>
vLit = 1.0;
vShine = 0.0;
vRise = 9.0;
vClear = 0.0;
#ifdef IS_CUT
  vLit = surface.z;
  vShine = surface.w;
  vRise = transformed.y - surface.y;
  if (surface.x >= 0.0) {
    vec2 wall = texelFetch(uCuts, ivec2(int(surface.x + 0.5), 0), 0).rg;
    vRise = transformed.y;
    vClear = wall.g;
    bool hidden = surface.y >= wall.r - 0.001;
    // A clear wall is drawn by another mesh with the same shape.
    #ifdef IS_SOLID_WALL
      hidden = hidden || wall.g > 0.001;
    #endif
    #ifdef IS_CLEAR_WALL
      hidden = hidden || wall.g <= 0.001;
    #endif
    // What hangs above the cut, such as the piece above a door, disappears in one point.
    if (hidden) transformed = vec3(0.0, -2.0, 0.0);
    else transformed.y = min(transformed.y, wall.r);
  }
#endif
#ifdef IS_WALL
  // After the cut, so that bricks do not get smaller when a wall goes down.
  vec2 onWall = vec2(vMapUv.x * uTile.x, transformed.y);
  vMapUv = vec2(dot(onWall, uTurn), dot(onWall, vec2(-uTurn.y, uTurn.x))) / uTile;
#endif
vPlace = transformed;
vFacing = normal;
`;

const FRAGMENT_HEAD = /* glsl */ `
#include <common>
varying vec3 vPlace;
varying vec3 vFacing;
varying float vLit;
varying float vShine;
varying float vRise;
varying float vClear;
uniform sampler2D uLamps;
uniform vec4 uLampArea;
uniform float uLampPower;
uniform vec3 uLampMix;
uniform vec3 uShade;
uniform vec3 uDusk;
uniform float uSnow;
`;

/** Sides get darker towards the floor, and where they look away from the light. */
const FRAGMENT_SHADE = /* glsl */ `
#ifdef IS_DRAWN
  float up = max(vFacing.y, 0.0);
  up *= up;
  float side = (0.8 + 0.14 * (1.0 + dot(vFacing.xz, vec2(-0.75, 0.66)))) *
    (0.5 + 0.5 * clamp(vRise / 1.6, 0.0, 1.0));
  float shade = 1.0 - uShade.z * (1.0 - up) * (1.0 - side);
  shade *= 1.0 - uShade.x * (0.5 - 0.5 * dot(vFacing, vec3(-0.45, 0.8, 0.4)));
  shade *= 1.0 - uShade.y * (1.0 - up) * (1.0 - smoothstep(0.0, 0.45, max(vPlace.y, 0.0)));
  #ifdef USE_SHADOWMAP
    if (uLampMix.z > 0.0) shade *= 1.0 - uLampMix.z * (1.0 - getShadowMask());
  #endif
  outgoingLight = diffuseColor.rgb * shade * uDusk;
#endif
`;

/** A little of its colour, and a cool shine. */
const FRAGMENT_CLEAR = /* glsl */ `
#ifdef IS_CLEAR_WALL
  outgoingLight = mix(outgoingLight, outgoingLight * 1.7 + vec3(0.015, 0.05, 0.075), vClear);
  diffuseColor.a = mix(1.0, 0.2, vClear);
#endif
`;

const FRAGMENT_LIGHT = /* glsl */ `
${FRAGMENT_SHADE}
if (uLampPower > 0.0 && vLit > 0.0) {
  // A little in front of the surface: what faces a lamp gets more light than its back.
  vec2 at = (vPlace.xz + vFacing.xz * 0.2 - uLampArea.xy) * uLampArea.zw;
  vec3 lamp = texture2D(uLamps, at).rgb;
  vec3 back = diffuseColor.rgb * uLampMix.x + uLampMix.y;
  vec3 more = lamp * back * (uLampPower * vLit * (0.8 + 0.2 * vFacing.y));
  // Up to its own colour and a little more. A white cupboard keeps its shape next to a lamp.
  vec3 full = back * 1.4;
  #ifdef IS_DRAWN
    full *= mix(1.0, shade, 0.7);
  #endif
  vec3 left = max(full - outgoingLight, full * 0.25) + 1e-4;
  float share = max(more.r / left.r, max(more.g / left.g, more.b / left.b));
  outgoingLight += share > 1e-3 ? more * (1.0 - exp(-share)) / share : more;
}
${FRAGMENT_CLEAR}
outgoingLight = mix(outgoingLight, diffuseColor.rgb, vShine);
#include <opaque_fragment>
`;

/** Only on what looks up. */
const FRAGMENT_SNOW = /* glsl */ `
#include <color_fragment>
#ifdef IS_OUTSIDE
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 1.02, 1.05), uSnow * smoothstep(0.35, 0.7, vFacing.y));
#endif
`;

type Define = "IS_OUTSIDE" | "IS_CUT" | "IS_WALL" | "IS_SOLID_WALL" | "IS_CLEAR_WALL";

function patch<T extends Material>(
  material: T,
  uniforms: FloorUniforms,
  { shade }: Look,
  defines: readonly Define[],
  picture: WallPicture | null = null,
): T {
  const all = shade ? [...defines, "IS_DRAWN"] : defines;
  material.defines = {
    ...material.defines,
    ...Object.fromEntries(all.map((name) => [name, ""])),
  };
  const { w = 1, h = 1, turn = 0 } = picture ?? {};
  const angle = (turn * Math.PI) / 180;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uCuts: uniforms.cuts,
      uLamps: uniforms.lamps,
      uLampArea: uniforms.lampArea,
      uLampPower: uniforms.lampPower,
      uLampMix: uniforms.lampMix,
      uShade: uniforms.shade,
      uDusk: uniforms.dusk,
      uSnow: uniforms.snow,
      uTile: { value: new Vector2(w, h) },
      uTurn: { value: new Vector2(Math.cos(angle), Math.sin(angle)) },
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", VERTEX_HEAD)
      .replace("#include <begin_vertex>", VERTEX_PLACE);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", FRAGMENT_HEAD)
      .replace(
        "#include <shadowmap_pars_fragment>",
        "#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>",
      )
      .replace("#include <color_fragment>", FRAGMENT_SNOW)
      .replace("#include <opaque_fragment>", FRAGMENT_LIGHT);
  };
  material.customProgramCacheKey = () => `exo-floor-planner-${all.join()}`;
  return material;
}

/** What the materials need to know about the theme. */
export interface Look {
  readonly shade: Shade | null;
  readonly lines: { readonly glow: boolean } | null;
}

/** With outlines, everything is a little further away than it is, so that they are in front. */
const behindLines = ({ lines }: Look): object =>
  lines ? { polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 } : {};

/** Furniture, frames and doors: one material, the colours are in the mesh. */
export const solidMaterial = (uniforms: FloorUniforms, look: Look): MeshLambertMaterial =>
  patch(
    // Both sides throw shadows. Otherwise the sun shines through the corners of the walls.
    new MeshLambertMaterial({ vertexColors: true, shadowSide: DoubleSide, ...behindLines(look) }),
    uniforms,
    look,
    ["IS_CUT"],
  );

export const glassMaterial = (
  uniforms: FloorUniforms,
  look: Look,
  opacity = 0.32,
): MeshLambertMaterial =>
  patch(
    new MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
      side: DoubleSide,
    }),
    uniforms,
    look,
    ["IS_CUT"],
  );

/** A group of triangles of an own 3D model. */
export const modelMaterial = (
  uniforms: FloorUniforms,
  look: Look,
  {
    map,
    opacity,
    alphaTest,
    double,
  }: {
    readonly map: Texture | null;
    readonly opacity: number;
    readonly alphaTest: number;
    readonly double: boolean;
  },
): MeshLambertMaterial =>
  patch(
    new MeshLambertMaterial({
      vertexColors: true,
      map,
      alphaTest: map ? alphaTest : 0,
      side: double ? DoubleSide : FrontSide,
      shadowSide: DoubleSide,
      ...(opacity < 1 ? { transparent: true, opacity, depthWrite: false } : behindLines(look)),
    }),
    uniforms,
    look,
    ["IS_CUT"],
  );

/** A picture with bricks, tiles or stripes. `w` and `h` are how many metres it covers. */
export interface WallPicture {
  readonly map: Texture;
  readonly w: number;
  readonly h: number;
  /** In degrees, to the left. */
  readonly turn: number;
}

/** The same walls twice: solid, and as glass. Every wall is only drawn by one of them. */
export function wallMaterials(
  uniforms: FloorUniforms,
  look: Look,
  picture: WallPicture | null,
): { solid: MeshLambertMaterial; clear: MeshLambertMaterial } {
  const own = picture ? { map: picture.map } : { vertexColors: true };
  const defines: readonly Define[] = picture ? ["IS_CUT", "IS_WALL"] : ["IS_CUT"];
  return {
    solid: patch(
      new MeshLambertMaterial({ ...own, shadowSide: DoubleSide, ...behindLines(look) }),
      uniforms,
      look,
      [...defines, "IS_SOLID_WALL"],
      picture,
    ),
    clear: patch(
      new MeshLambertMaterial({ ...own, transparent: true, depthWrite: false }),
      uniforms,
      look,
      [...defines, "IS_CLEAR_WALL"],
      picture,
    ),
  };
}

/** Outlines of walls and furniture. */
export const lineMaterial = (uniforms: FloorUniforms, look: Look): LineBasicMaterial =>
  patch(
    new LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: look.lines?.glow ? AdditiveBlending : NormalBlending,
    }),
    uniforms,
    { ...look, shade: null },
    ["IS_CUT"],
  );

export const groundMaterial = (
  uniforms: FloorUniforms,
  look: Look,
  map: Texture | null,
  isOutside = false,
): MeshLambertMaterial =>
  patch(
    new MeshLambertMaterial({ map, ...behindLines(look) }),
    uniforms,
    look,
    isOutside ? ["IS_OUTSIDE"] : [],
  );

export const roofMaterial = (uniforms: FloorUniforms, look: Look): MeshLambertMaterial =>
  patch(
    new MeshLambertMaterial({
      vertexColors: true,
      side: DoubleSide,
      shadowSide: DoubleSide,
      ...behindLines(look),
    }),
    uniforms,
    look,
    ["IS_CUT", "IS_OUTSIDE"],
  );

/** Light behind windows. It is added to what one sees there. */
export const glowMaterial = (uniforms: FloorUniforms, look: Look): MeshLambertMaterial =>
  patch(
    new MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    }),
    uniforms,
    look,
    ["IS_CUT"],
  );
