/**
 * The materials of the 3D view. They are the simple ones of three.js with two additions:
 *
 * - Walls are cut at a height that can change without building them again.
 * - Lamps shine from a small picture of the floor (see lamp-map.ts), not from real light
 *   sources. So light stops at walls, and a hundred lamps cost as much as one.
 */
import {
  DataTexture,
  DoubleSide,
  FloatType,
  LineBasicMaterial,
  MeshLambertMaterial,
  NearestFilter,
  RedFormat,
  Vector4,
  type IUniform,
  type Material,
  type Texture,
} from "three";

/** More walls and corners than this on one floor are not cut. They stay as they are. */
export const MAX_WALLS = 1024;

export interface FloorUniforms {
  /** One height per wall. */
  readonly cuts: IUniform<DataTexture>;
  readonly lamps: IUniform<Texture | null>;
  /** Left, top, and one divided by the size of the area that the lamp picture covers. */
  readonly lampArea: IUniform<Vector4>;
  readonly lampPower: IUniform<number>;
}

export function floorUniforms(): FloorUniforms {
  const heights = new DataTexture(
    new Float32Array(MAX_WALLS).fill(100),
    MAX_WALLS,
    1,
    RedFormat,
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
  };
}

const VERTEX_HEAD = /* glsl */ `
#include <common>
varying vec3 vPlace;
varying vec3 vFacing;
varying float vLit;
varying float vShine;
#ifdef IS_WALL
  uniform float uTile;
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
#ifdef IS_CUT
  vLit = surface.z;
  vShine = surface.w;
  if (surface.x >= 0.0) {
    float height = texelFetch(uCuts, ivec2(int(surface.x + 0.5), 0), 0).r;
    // What hangs above the cut, such as the piece above a door, disappears in one point.
    if (surface.y >= height - 0.001) transformed = vec3(0.0, -2.0, 0.0);
    else transformed.y = min(transformed.y, height);
  }
#endif
#ifdef IS_WALL
  // After the cut, so that bricks do not get smaller when a wall goes down.
  vMapUv.y = transformed.y * uTile;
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
uniform sampler2D uLamps;
uniform vec4 uLampArea;
uniform float uLampPower;
`;

const FRAGMENT_LIGHT = /* glsl */ `
if (uLampPower > 0.0 && vLit > 0.0) {
  // A little in front of the surface: what faces a lamp gets more light than its back.
  vec2 at = (vPlace.xz + vFacing.xz * 0.2 - uLampArea.xy) * uLampArea.zw;
  vec3 lamp = texture2D(uLamps, at).rgb;
  outgoingLight += lamp * diffuseColor.rgb * (uLampPower * vLit * (0.8 + 0.2 * vFacing.y));
}
outgoingLight = mix(outgoingLight, diffuseColor.rgb, vShine);
#include <opaque_fragment>
`;

function patch<T extends Material>(
  material: T,
  uniforms: FloorUniforms,
  isCut: boolean,
  tile: number | null = null,
): T {
  if (isCut) material.defines = { ...material.defines, IS_CUT: "" };
  if (tile !== null) material.defines = { ...material.defines, IS_WALL: "" };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uCuts: uniforms.cuts,
      uLamps: uniforms.lamps,
      uLampArea: uniforms.lampArea,
      uLampPower: uniforms.lampPower,
      uTile: { value: tile ?? 1 },
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", VERTEX_HEAD)
      .replace("#include <begin_vertex>", VERTEX_PLACE);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", FRAGMENT_HEAD)
      .replace("#include <opaque_fragment>", FRAGMENT_LIGHT);
  };
  material.customProgramCacheKey = () =>
    `exo-floor-planner-${isCut ? "cut" : "whole"}${tile === null ? "" : "-wall"}`;
  return material;
}

/** With outlines, everything is a little further away than it is, so that they are in front. */
const behindLines = (outlined: boolean): object =>
  outlined ? { polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 } : {};

/** Walls, furniture, frames and doors: one material, the colours are in the mesh. */
export const solidMaterial = (uniforms: FloorUniforms, outlined: boolean): MeshLambertMaterial =>
  patch(
    // Both sides throw shadows. Otherwise the sun shines through the corners of the walls.
    new MeshLambertMaterial({
      vertexColors: true,
      shadowSide: DoubleSide,
      ...behindLines(outlined),
    }),
    uniforms,
    true,
  );

export const glassMaterial = (uniforms: FloorUniforms): MeshLambertMaterial =>
  patch(
    new MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: DoubleSide,
    }),
    uniforms,
    true,
  );

/** Walls with bricks, tiles or stripes. `height` is how many metres the picture covers. */
export const wallMaterial = (
  uniforms: FloorUniforms,
  map: Texture,
  height: number,
  outlined: boolean,
): MeshLambertMaterial =>
  patch(
    new MeshLambertMaterial({ map, shadowSide: DoubleSide, ...behindLines(outlined) }),
    uniforms,
    true,
    1 / height,
  );

/** Outlines of walls and furniture. */
export const lineMaterial = (uniforms: FloorUniforms): LineBasicMaterial =>
  patch(new LineBasicMaterial({ vertexColors: true }), uniforms, true);

export const groundMaterial = (
  uniforms: FloorUniforms,
  map: Texture | null,
  outlined: boolean,
): MeshLambertMaterial =>
  patch(new MeshLambertMaterial({ map, ...behindLines(outlined) }), uniforms, false);
