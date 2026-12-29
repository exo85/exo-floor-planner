/**
 * Draws the house with soft light: many pictures, each with one lamp, one bit of sky and one
 * reflection, all from slightly different places, and then their average.
 */
import {
  ACESFilmicToneMapping,
  AddEquation,
  Color,
  CustomBlending,
  DirectionalLight,
  FloatType,
  HalfFloatType,
  Mesh,
  type MeshLambertMaterial,
  NearestFilter,
  OneFactor,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { buildHouse } from "./house.ts";

export interface View {
  width: number;
  height: number;
  samples: number;
  /** Where the camera is, and what it looks at. */
  from: [number, number, number];
  to: [number, number, number];
  fov: number;
  sky: number;
}
export interface Picture {
  url: string;
  /** Height divided by width. */
  ratio: number;
}

/** Evenly spread numbers between 0 and 1. */
function halton(index: number, base: number): number {
  let [result, fraction] = [0, 1];
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    fraction /= base;
    result += fraction * (i % base);
  }
  return result;
}

export async function render(view: View): Promise<Picture> {
  const renderer = new WebGLRenderer({
    alpha: true,
    preserveDrawingBuffer: true,
    premultipliedAlpha: false,
  });
  renderer.setSize(view.width, view.height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const { house, lamps, bulbs } = buildHouse();
  scene.add(house);

  const camera = new PerspectiveCamera(view.fov, view.width / view.height, 0.5, 60);
  camera.position.set(...view.from);
  camera.lookAt(...view.to);

  const lamp = new PointLight("#fff", 1, 0, 2);
  const bounce = new PointLight("#fff", 1, 0, 2);
  const sky = new DirectionalLight("#fff", 1);
  for (const [light, size] of [
    [lamp, 1024],
    [bounce, 256],
  ] as const) {
    light.castShadow = true;
    light.shadow.mapSize.set(size, size);
    light.shadow.camera.near = 0.02;
    light.shadow.camera.far = 14;
    light.shadow.bias = -0.002;
    light.shadow.normalBias = 0.006;
    scene.add(light);
  }
  sky.castShadow = true;
  sky.shadow.mapSize.set(1536, 1536);
  Object.assign(sky.shadow.camera, {
    left: -4.6,
    right: 4.6,
    top: 4.6,
    bottom: -4.6,
    near: 1,
    far: 24,
  });
  sky.shadow.normalBias = 0.01;
  scene.add(sky);

  const one = new WebGLRenderTarget(view.width, view.height, { type: HalfFloatType });
  const sum = new WebGLRenderTarget(view.width, view.height, {
    type: FloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
  });
  const flatCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (
    fragmentShader: string,
    extra: object = {},
  ): { scene: Scene; material: ShaderMaterial } => {
    const material = new ShaderMaterial({
      uniforms: { map: { value: null }, scale: { value: 1 } },
      vertexShader:
        "varying vec2 p; void main() { p = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `uniform sampler2D map; uniform float scale; varying vec2 p; ${fragmentShader}`,
      depthTest: false,
      depthWrite: false,
      ...extra,
    });
    const quad = new Scene();
    quad.add(new Mesh(new PlaneGeometry(2, 2), material));
    return { scene: quad, material };
  };
  const add = pass("void main() { gl_FragColor = min(texture2D(map, p), vec4(24.)); }", {
    transparent: true,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
  const show = pass(`void main() {
    vec4 c = texture2D(map, p) * scale;
    float a = clamp(c.a, 0., 1.);
    gl_FragColor = vec4(a > 0. ? c.rgb / a : vec3(0.), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`);

  renderer.setRenderTarget(sum);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.autoClear = false;
  const caster = new Raycaster();
  const solid = house.children.filter((child) => !bulbs.includes(child as Mesh));
  const skyColor = new Color("#a5bccb");
  const moon = new Vector3(-3, 7, 2.5).normalize();
  for (let i = 1; i <= view.samples; i++) {
    const [a, b, c, d] = [halton(i, 2), halton(i, 3), halton(i, 5), halton(i, 7)];
    camera.setViewOffset(
      view.width,
      view.height,
      halton(i, 11) - 0.5,
      halton(i, 13) - 0.5,
      view.width,
      view.height,
    );

    const { at, color, power } = lamps[i % lamps.length]!;
    const direction = new Vector3(
      Math.sqrt(1 - (2 * a - 1) ** 2) * Math.cos(6.2832 * b),
      2 * a - 1,
      Math.sqrt(1 - (2 * a - 1) ** 2) * Math.sin(6.2832 * b),
    );
    lamp.position.copy(at).addScaledVector(direction, 0.05);
    lamp.color.copy(color);
    lamp.intensity = power * lamps.length;

    // Light that comes back from what the lamp shines on
    caster.set(at, direction);
    const hit = caster.intersectObjects(solid, false)[0];
    bounce.visible = Boolean(hit?.face);
    if (hit?.face) {
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      bounce.position.copy(hit.point).addScaledVector(normal, 0.12);
      const material = (hit.object as Mesh).material as MeshLambertMaterial;
      bounce.color.copy(material.map ? new Color("#c8955f") : material.color).multiply(color);
      bounce.intensity = power * lamps.length * 0.8;
    }

    // Every third time the moon, otherwise some place in the sky
    if (i % 3 === 0) {
      sky.position
        .copy(moon)
        .addScaledVector(new Vector3(c - 0.5, d - 0.5, a - 0.5), 0.12)
        .multiplyScalar(11);
      sky.color.set("#c3d3de");
      sky.intensity = view.sky * 1.5;
    } else {
      const r = Math.sqrt(c);
      sky.position
        .set(r * Math.cos(6.2832 * d), Math.sqrt(1 - c), r * Math.sin(6.2832 * d))
        .multiplyScalar(11);
      sky.color.copy(skyColor);
      sky.intensity = view.sky * 0.75;
    }

    renderer.setRenderTarget(one);
    renderer.clear();
    renderer.render(scene, camera);
    add.material.uniforms["map"]!.value = one.texture;
    renderer.setRenderTarget(sum);
    renderer.render(add.scene, flatCamera);
    if (i % 8 === 0) await new Promise((resolve) => setTimeout(resolve));
  }
  show.material.uniforms["map"]!.value = sum.texture;
  show.material.uniforms["scale"]!.value = 1 / view.samples;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setRenderTarget(null);
  renderer.clear();
  renderer.render(show.scene, flatCamera);
  const data = trim(renderer.domElement);
  renderer.dispose();
  return data;
}

/** Cuts off the empty space around the house. */
function trim(source: HTMLCanvasElement): Picture {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  canvas.width = source.width;
  canvas.height = source.height;
  context.drawImage(source, 0, 0);
  const { data } = context.getImageData(0, 0, source.width, source.height);
  let [left, top, right, bottom] = [source.width, source.height, 0, 0];
  for (let i = 3; i < data.length; i += 4) {
    if (data[i]! < 8) continue;
    const x = ((i - 3) / 4) % source.width;
    const y = Math.floor((i - 3) / 4 / source.width);
    [left, right] = [Math.min(left, x), Math.max(right, x + 1)];
    [top, bottom] = [Math.min(top, y), Math.max(bottom, y + 1)];
  }
  canvas.width = right - left;
  canvas.height = bottom - top;
  context.drawImage(source, -left, -top);
  return { url: canvas.toDataURL("image/png"), ratio: canvas.height / canvas.width };
}
Object.assign(window, { renderHouse: render });
