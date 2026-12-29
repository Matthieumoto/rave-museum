import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WALLS } from './scene/layout.js';
import { smokeGLSL } from './scene/smoke.js';

const HAZE_SCALE = 0.5; // the haze is soft: half the resolution is enough
const SAMPLES = 4; // hardware anti-aliasing

const quadVertex = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const depthGLSL = /* glsl */`
  uniform highp sampler2D tDepth;
  uniform mat4 uInverseProjection; uniform mat4 uCameraWorld; uniform vec3 uEye; uniform vec2 uRange;
  /** Distance in front of the camera, negative like in view space. */
  float depthAt(vec2 uv) { return uRange.x * uRange.y / ((uRange.y - uRange.x) * texture2D(tDepth, uv).r - uRange.y); }
  vec3 viewAt(vec2 uv) {
    vec4 p = uInverseProjection * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
`;

/** Light caught by the smoke between the eye and the scene: beams, glows and the crowd's shadows. */
function hazeMaterial(heads, glows, noise) {
  const list = (count, make) => ({ value: Array.from({ length: count }, make) });
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      tDepth: { value: null }, uInverseProjection: { value: new THREE.Matrix4() }, uCameraWorld: { value: new THREE.Matrix4() },
      uEye: { value: new THREE.Vector3() }, uRange: { value: new THREE.Vector2() }, uSmoke: { value: noise }, uTime: { value: 0 },
      uHeadOrigin: list(heads, () => new THREE.Vector3()), uHeadDirection: list(heads, () => new THREE.Vector3()),
      uHeadColour: list(heads, () => new THREE.Color()), uHeadLength: list(heads, () => 1),
      uGlowOrigin: list(glows, () => new THREE.Vector3()), uGlowColour: list(glows, () => new THREE.Color()),
      uKeyOrigin: { value: new THREE.Vector3() }, uKeyDirection: { value: new THREE.Vector3() },
      uKeyColour: { value: new THREE.Color() }, uKeyCone: { value: new THREE.Vector2() },
      uKeyMatrix: { value: new THREE.Matrix4() }, uKeyShadow: { value: null }, uFlash: { value: 0 },
    },
    vertexShader: quadVertex,
    fragmentShader: /* glsl */`
      #define STEPS 14
      varying vec2 vUv;
      uniform float uTime; uniform float uFlash;
      uniform vec3 uHeadOrigin[${heads}]; uniform vec3 uHeadDirection[${heads}]; uniform vec3 uHeadColour[${heads}]; uniform float uHeadLength[${heads}];
      uniform vec3 uGlowOrigin[${glows}]; uniform vec3 uGlowColour[${glows}];
      uniform vec3 uKeyOrigin; uniform vec3 uKeyDirection; uniform vec3 uKeyColour; uniform vec2 uKeyCone;
      uniform mat4 uKeyMatrix; uniform highp sampler2DShadow uKeyShadow;
      const vec3 BOX_MIN = vec3(${[WALLS.minX, -0.1, WALLS.minZ].map((v) => v.toFixed(2)).join(',')});
      const vec3 BOX_MAX = vec3(${[WALLS.maxX, 6.6, WALLS.maxZ].map((v) => v.toFixed(2)).join(',')});
      const float DENSITY = 0.032;
      ${depthGLSL}
      ${smokeGLSL}

      void main() {
        vec3 world = (uCameraWorld * vec4(viewAt(vUv), 1.0)).xyz;
        vec3 ray = world - uEye;
        float reach = length(ray);
        ray /= reach;
        // Smoke only fills the hall, not the street behind the windows.
        vec3 a = (BOX_MIN - uEye) / ray; vec3 b = (BOX_MAX - uEye) / ray;
        vec3 low = min(a, b); vec3 high = max(a, b);
        float start = max(0.0, max(low.x, max(low.y, low.z)));
        float end = min(reach, min(high.x, min(high.y, high.z)));
        if (end <= start) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec3 light = vec3(0.0);

        // Glow around each lamp: exact integral of 1/d2 along the ray.
        for (int i = 0; i < ${glows}; i++) {
          vec3 q = uEye - uGlowOrigin[i];
          float along = dot(q, ray);
          float s = 1.0 / sqrt(max(dot(q, q) - along * along, 0.05));
          light += uGlowColour[i] * 0.075 * s * (atan((end + along) * s) - atan((start + along) * s));
        }

        // Moving heads: closest approach between the ray and the axis of a soft-edged beam.
        vec3 beams = vec3(0.0);
        for (int i = 0; i < ${heads}; i++) {
          vec3 r = uEye - uHeadOrigin[i];
          vec3 u = uHeadDirection[i];
          float c = dot(ray, u); float d = dot(ray, r); float e = dot(u, r);
          float open = max(1.0 - c * c, 1e-3);
          float s = clamp((e - c * d) / open, 0.0, uHeadLength[i]);
          float t = clamp(dot(uHeadOrigin[i] + u * s - uEye, ray), start, end);
          s = clamp(dot(uEye + ray * t - uHeadOrigin[i], u), 0.0, uHeadLength[i]);
          vec3 at = uEye + ray * t;
          float gap = length(at - uHeadOrigin[i] - u * s);
          float width = 0.05 + 0.036 * s;
          float chord = min(1.0 / sqrt(open), 3.0);
          beams += uHeadColour[i] * exp(-gap * gap / (width * width)) * chord * (0.05 / width)
            * (0.35 + 0.9 * smokeAt(at, uTime)) * exp(-DENSITY * t) * 2.6;
        }
        light += beams / (1.0 + 1.6 * max(beams.r, max(beams.g, beams.b))); // standing in a beam must not blind anyone

        // The backlight goes through the crowd: march, and ask the shadow map who is in the way.
        float stride = (min(end, 28.0) - start) / float(STEPS);
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float mist = 0.0; float shafts = 0.0;
        for (int i = 0; i < STEPS; i++) {
          float t = start + stride * (float(i) + jitter);
          vec3 p = uEye + ray * t;
          float smoke = 0.3 + 1.1 * smokeAt(p, uTime);
          mist += smoke;
          vec3 from = p - uKeyOrigin;
          float far2 = dot(from, from);
          vec3 l = from / sqrt(far2);
          float cone = smoothstep(uKeyCone.x, uKeyCone.y, dot(l, uKeyDirection));
          if (cone <= 0.0) continue;
          vec4 coord = uKeyMatrix * vec4(p, 1.0);
          coord.xyz /= coord.w;
          float lit = texture(uKeyShadow, vec3(coord.xy, coord.z - 0.0008));
          float towards = 0.35 + 1.9 * pow(max(dot(ray, -l), 0.0), 5.0); // smoke scatters forward
          shafts += smoke * cone * lit * towards / (1.5 + 0.09 * far2) * exp(-DENSITY * t);
        }
        light += uKeyColour * shafts * stride * 0.16;

        float through = exp(-DENSITY * mist * stride);
        light += (vec3(0.006, 0.008, 0.016) + vec3(0.55) * uFlash) * (1.0 - through);
        gl_FragColor = vec4(light, through);
      }`,
  });
}

/** Puts the haze over the picture, following the edges of things, and wets the concrete floor. */
function compositeMaterial(noise) {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null }, tHaze: { value: null }, tDepth: { value: null }, uSmoke: { value: noise },
      uInverseProjection: { value: new THREE.Matrix4() }, uCameraWorld: { value: new THREE.Matrix4() },
      uEye: { value: new THREE.Vector3() }, uRange: { value: new THREE.Vector2() }, uViewProjection: { value: new THREE.Matrix4() }, uView: { value: new THREE.Matrix4() },
      uHazeSize: { value: new THREE.Vector2() },
    },
    vertexShader: quadVertex,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform sampler2D tScene; uniform sampler2D tHaze; uniform mediump sampler3D uSmoke;
      uniform mat4 uViewProjection; uniform mat4 uView; uniform vec2 uHazeSize;
      ${depthGLSL}

      vec4 hazeAt(vec2 uv, float depth) {
        vec2 texel = 1.0 / uHazeSize;
        vec2 base = (floor(uv * uHazeSize - 0.5) + 0.5) * texel;
        vec4 sum = vec4(0.0); float total = 1e-4;
        for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
          vec2 at = base + vec2(x, y) * texel;
          float weight = 1.0 / (0.02 + abs(depthAt(at) - depth) / max(0.3, -depth * 0.08));
          vec2 away = (at - uv) * uHazeSize;
          weight *= exp(-dot(away, away) * 0.45);
          sum += texture2D(tHaze, at) * weight; total += weight;
        }
        return sum / total;
      }

      /** Puddles: follow the mirrored ray on screen until it meets something. */
      vec3 reflection(vec3 at, vec3 ray, float wobble) {
        vec3 mirrored = normalize(vec3(ray.x + wobble, -ray.y, ray.z + wobble * 0.7));
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float t = 0.06; float before = 0.0; vec2 last = vec2(-1.0);
        for (int i = 0; i < 22; i++) {
          t *= 1.27 + 0.06 * jitter;
          vec3 p = at + mirrored * t;
          vec4 clip = uViewProjection * vec4(p, 1.0);
          if (clip.w <= 0.0) break;
          vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
          last = uv;
          float behind = depthAt(uv) - (uView * vec4(p, 1.0)).z; // positive: the ray went behind something
          if (behind <= 0.0) { before = t; continue; }
          if (behind > 0.25 + t * 0.22) continue;
          // Crossed a surface between the last two steps: close in on the exact spot.
          float near = before; float far = t;
          for (int k = 0; k < 6; k++) {
            float middle = 0.5 * (near + far);
            vec3 m = at + mirrored * middle;
            vec4 c = uViewProjection * vec4(m, 1.0);
            uv = c.xy / c.w * 0.5 + 0.5;
            if (depthAt(uv) > (uView * vec4(m, 1.0)).z) far = middle; else near = middle;
          }
          vec2 rim = smoothstep(vec2(0.0), vec2(0.08), uv) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - uv);
          // Rough water stretches what it mirrors: average a short vertical line.
          vec3 seen = vec3(0.0);
          for (int k = -2; k <= 2; k++) seen += min(texture2D(tScene, uv + vec2(0.0, float(k) * 0.0035)).rgb, vec3(3.0));
          return seen * 0.2 * rim.x * rim.y + texture2D(tHaze, uv).rgb;
        }
        return last.x < 0.0 ? vec3(0.0) : texture2D(tHaze, last).rgb;
      }

      void main() {
        vec3 view = viewAt(vUv);
        vec3 colour = texture2D(tScene, vUv).rgb;
        vec3 world = (uCameraWorld * vec4(view, 1.0)).xyz;
        if (abs(world.y) < 0.012 && world.x > ${WALLS.minX.toFixed(1)} && world.x < ${WALLS.maxX.toFixed(1)} && world.z > ${WALLS.minZ.toFixed(1)} && world.z < ${WALLS.maxZ.toFixed(1)}) {
          vec3 ray = normalize(world - uEye);
          float pool = texture(uSmoke, vec3(world.xz * 0.052, 0.37)).r * 0.7 + texture(uSmoke, vec3(world.xz * 0.21, 0.71)).r * 0.3;
          float wet = mix(0.1, 1.0, smoothstep(0.5, 0.6, pool));
          float fresnel = 0.05 + 0.95 * pow(1.0 - max(-ray.y, 0.0), 4.0);
          float share = wet * fresnel;
          float wobble = (texture(uSmoke, vec3(world.xz * 1.7, 0.2)).r - 0.5) * mix(0.16, 0.02, wet);
          colour *= mix(1.0, 0.6, wet);
          if (share > 0.015) colour += min(reflection(world, ray, wobble), vec3(6.0)) * share;
        }
        vec4 haze = hazeAt(vUv, view.z);
        gl_FragColor = vec4(min(colour * haze.a + haze.rgb, vec3(8.0)), 1.0); // keeps the bloom from blinding
      }`,
  });
}

/** First pass of the chain: draws the hall, its haze and its puddles. */
class HallPass extends Pass {
  constructor(renderer, scene, camera, noise) {
    super();
    Object.assign(this, { scene, camera, noise });
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: SAMPLES });
    this.target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.hazeTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.composite = new FullScreenQuad(compositeMaterial(noise));
    this.haze = null;
    this.source = null;
  }

  /** @param {object} source the `haze` description kept up to date by the light rig */
  setLights(source) {
    this.source = source;
    this.haze = new FullScreenQuad(hazeMaterial(source.heads.length, source.glows.length, this.noise));
  }

  setSize(width, height) {
    this.target.setSize(width, height);
    const [w, h] = [width, height].map((v) => Math.max(1, Math.round(v * HAZE_SCALE)));
    this.hazeTarget.setSize(w, h);
    this.composite.material.uniforms.uHazeSize.value.set(w, h);
  }

  shareCamera({ uniforms }) {
    uniforms.tDepth.value = this.target.depthTexture;
    uniforms.uInverseProjection.value.copy(this.camera.projectionMatrixInverse);
    uniforms.uCameraWorld.value.copy(this.camera.matrixWorld);
    uniforms.uEye.value.setFromMatrixPosition(this.camera.matrixWorld);
    uniforms.uRange.value.set(this.camera.near, this.camera.far);
  }

  readLights(time) {
    const { uniforms } = this.haze.material;
    const { heads, glows, key, flash } = this.source;
    heads.forEach((head, i) => {
      uniforms.uHeadOrigin.value[i].copy(head.origin);
      uniforms.uHeadDirection.value[i].copy(head.direction);
      uniforms.uHeadColour.value[i].copy(head.colour);
      uniforms.uHeadLength.value[i] = head.length;
    });
    glows.forEach((glow, i) => { uniforms.uGlowOrigin.value[i].copy(glow.origin); uniforms.uGlowColour.value[i].copy(glow.colour); });
    const { light } = key;
    uniforms.uKeyOrigin.value.copy(light.position);
    uniforms.uKeyDirection.value.subVectors(light.target.position, light.position).normalize();
    uniforms.uKeyColour.value.copy(key.colour);
    uniforms.uKeyCone.value.set(Math.cos(light.angle), Math.cos(light.angle * (1 - light.penumbra)));
    uniforms.uKeyMatrix.value.copy(light.shadow.matrix);
    uniforms.uKeyShadow.value = light.shadow.map?.depthTexture ?? null;
    uniforms.uFlash.value = flash;
    uniforms.uTime.value = time;
  }

  render(renderer, writeBuffer) {
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    if (this.haze) {
      this.shareCamera(this.haze.material);
      this.readLights(this.time);
      renderer.setRenderTarget(this.hazeTarget);
      this.haze.render(renderer);
    }
    const { uniforms } = this.composite.material;
    this.shareCamera(this.composite.material);
    uniforms.tScene.value = this.target.texture;
    uniforms.tHaze.value = this.hazeTarget.texture;
    uniforms.uView.value.copy(this.camera.matrixWorldInverse);
    uniforms.uViewProjection.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.composite.render(renderer);
  }
}

// Film look: grain, vignette and a touch of chromatic fringing, like a 1989 photo.
const FilmShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.045 }, uVignette: { value: 1.0 } },
  vertexShader: quadVertex,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uGrain; uniform float uVignette;
    varying vec2 vUv;
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 offset = (vUv - 0.5) * 0.0022;
      vec3 colour = vec3(
        texture2D(tDiffuse, vUv + offset).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - offset).b);
      float grain = rand(gl_FragCoord.xy * 0.37 + uTime) - 0.5;
      float brightness = dot(colour, vec3(0.3, 0.6, 0.1));
      colour += grain * uGrain * (1.0 - 0.6 * brightness); // film grain hides in the bright parts
      float d = distance(vUv, vec2(0.5));
      colour *= 1.0 - 0.75 * smoothstep(0.35, 0.95, d * uVignette);
      gl_FragColor = vec4(colour, 1.0);
    }`,
};

// Sharpness steps, from a good graphics card down to an old laptop.
const RATIOS = [1.5, 1.25, 1, 0.8, 0.65];
const SLOW_FRAME = 1 / 42; // seconds: below 42 images a second, give up some sharpness
const CHECK_EVERY = 40; // frames

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 * @param {THREE.Data3DTexture} noise
 */
export function createPost(renderer, scene, camera, noise) {
  const composer = new EffectComposer(renderer);
  const hall = new HallPass(renderer, scene, camera, noise);
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.6, 0.85);
  const film = new ShaderPass(FilmShader);
  [hall, bloom, new OutputPass(), film].forEach((pass) => composer.addPass(pass));

  let step = Math.max(0, RATIOS.findIndex((r) => r <= devicePixelRatio));
  let frames = 0;
  let elapsed = 0;
  let before = 0; // frame time measured before the last change
  let adaptive = true;

  /** Too slow: draw fewer pixels. If that does not help, the pixels were not the problem. */
  function adapt(average) {
    if (before && average > before * 0.93) {
      step -= 1;
      adaptive = false;
      apply();
      return;
    }
    before = 0;
    if (average < SLOW_FRAME || step === RATIOS.length - 1) return;
    before = average;
    step += 1;
    apply();
  }

  function apply() {
    const ratio = Math.min(devicePixelRatio, RATIOS[step]);
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight);
    composer.setPixelRatio(ratio);
    composer.setSize(innerWidth, innerHeight);
  }
  apply();

  return {
    setLights(source) { hall.setLights(source); },
    /** Turn the automatic sharpness off (tests, screenshots). */
    setAdaptive(on) { adaptive = on; step = 0; apply(); },
    /** Size of a pixel one metre away from the camera. */
    get pixel() { return (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / renderer.domElement.height; },
    render(time, delta) {
      if (delta < 0.1) { frames += 1; elapsed += delta; } // longer: loading, or the tab was hidden
      if (frames >= CHECK_EVERY) {
        if (adaptive) adapt(elapsed / frames);
        frames = 0;
        elapsed = 0;
      }
      film.uniforms.uTime.value = time % 100;
      hall.time = time;
      composer.render(delta);
    },
    resize: apply,
  };
}
