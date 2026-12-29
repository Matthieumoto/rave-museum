import * as THREE from 'three';

// One draw call per body and level of detail. Bones, position and outfit of every dancer live in
// a "palette" texture (one row per dancer); these patches make three.js's own materials read it.

const vertexPars = (bones) => /* glsl */`
  uniform highp sampler2D uPalette;
  attribute float aSlot;
  attribute vec4 skinIndex;
  attribute vec4 skinWeight;
  const int LOOK = ${bones * 3};
  vec4 palette(int x) { return texelFetch(uPalette, ivec2(x, int(aSlot + 0.5)), 0); }
`;

const vertexBones = /* glsl */`
  vec4 row0 = vec4(0.0); vec4 row1 = vec4(0.0); vec4 row2 = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    float w = skinWeight[i];
    if (w <= 0.0) continue;
    int bone = int(skinIndex[i] + 0.5) * 3;
    row0 += w * palette(bone); row1 += w * palette(bone + 1); row2 += w * palette(bone + 2);
  }
  float total = max(1e-4, skinWeight.x + skinWeight.y + skinWeight.z + skinWeight.w);
  row0 /= total; row1 /= total; row2 /= total;
  vec4 stand = palette(LOOK); // x, z, sin(yaw), cos(yaw)
  vec4 size = palette(LOOK + 1); // width, height, seed
  mat3 turn = mat3(stand.w, 0.0, -stand.z, 0.0, 1.0, 0.0, stand.z, 0.0, stand.w);
`;

const vertexPosition = /* glsl */`
  vec4 rest = vec4(position, 1.0);
  vec3 transformed = vec3(dot(row0, rest), dot(row1, rest), dot(row2, rest)) * size.xyx;
  transformed = turn * transformed + vec3(stand.x, 0.0, stand.y);
`;

const vertexLookPars = /* glsl */`
  uniform vec4 uBody; // neck height, hip height, centre x, metres per unit (T-pose)
  varying vec4 vTop; varying vec4 vBottom; varying vec4 vAccent; varying vec4 vHair; varying vec3 vShoes;
  varying vec4 vRest;
`;

const vertexLook = /* glsl */`
  vTop = palette(LOOK + 2); vBottom = palette(LOOK + 3); vAccent = palette(LOOK + 4);
  vHair = palette(LOOK + 5); vShoes = palette(LOOK + 6).rgb;
  vRest = vec4((position.x - uBody.z) * uBody.w, (position.y - uBody.y) / (uBody.x - uBody.y), normal.z, size.z);
`;

const fragmentPars = /* glsl */`
  uniform sampler2D uMask; uniform vec3 uFabric; uniform vec3 uRim; uniform float uBlacklight;
  varying vec4 vTop; varying vec4 vBottom; varying vec4 vAccent; varying vec4 vHair; varying vec3 vShoes;
  varying vec4 vRest; // x in metres, 0 at the hips to 1 at the neck, facing, seed

  float disc(vec2 p, vec2 centre, vec2 radius) { return 1.0 - smoothstep(0.85, 1.1, length((p - centre) / radius)); }

  /** Printed front of a T-shirt; p is in units of the smiley's radius. */
  vec3 smiley(vec2 p, vec3 cloth, vec3 yellow) {
    float face = 1.0 - smoothstep(0.94, 1.0, length(p));
    float rim = smoothstep(0.84, 0.9, length(p));
    float eyes = disc(p, vec2(-0.3, 0.26), vec2(0.1, 0.19)) + disc(p, vec2(0.3, 0.26), vec2(0.1, 0.19));
    float mouth = (1.0 - smoothstep(0.05, 0.1, abs(length(p - vec2(0.0, 0.06)) - 0.56))) * step(p.y, -0.12);
    return mix(cloth, mix(yellow, vec3(0.01), clamp(eyes + mouth + rim, 0.0, 1.0)), face);
  }

  vec3 outfitTop() {
    float side = vRest.x; float up = vRest.y; bool front = vRest.z > 0.0; float seed = vRest.w;
    int pattern = int(vTop.a + 0.5);
    if (pattern == 1) return front ? smiley(vec2(side, (up - 0.63) * 0.62) / 0.115, vTop.rgb, vAccent.rgb) : vTop.rgb;
    if (pattern == 2) {
      vec2 p = vec2(side, (up - 0.6) * 0.62);
      float swirl = length(p) * 34.0 + atan(p.y, p.x) * 2.0 + seed * 6.0;
      vec3 dye = mix(vTop.rgb, vAccent.rgb, smoothstep(-0.4, 0.4, sin(swirl)));
      return mix(dye, vec3(0.85), 0.35 * smoothstep(0.6, 1.0, sin(swirl * 0.5 + 1.0)));
    }
    if (pattern == 3) return mix(vTop.rgb, vAccent.rgb, smoothstep(-0.12, 0.12, sin(up * 46.0)));
    if (pattern == 4) {
      float bib = step(up, 0.74) * step(abs(side), 0.125) + step(up, 0.34);
      float straps = step(0.085, abs(side)) * step(abs(side), 0.125) * step(0.7, up);
      return mix(vTop.rgb, vAccent.rgb, clamp(bib * (front ? 1.0 : step(up, 0.6)) + straps, 0.0, 1.0));
    }
    if (pattern == 5) {
      float vest = step(abs(side), 0.215) * step(0.012, abs(side) + (front ? 0.0 : 1.0));
      float tape = step(abs(up - 0.42), 0.035) + step(abs(up - 0.62), 0.035);
      return mix(vTop.rgb, mix(vAccent.rgb, vec3(0.8), clamp(tape, 0.0, 1.0)), vest);
    }
    return vTop.rgb;
  }
`;

const fragmentOutfit = /* glsl */`
  #include <map_fragment>
  vec2 maskUv = vec2(clamp(fract(vMapUv.x), 0.002, 0.998) * 0.5, fract(vMapUv.y));
  vec3 cloth = texture2D(uMask, maskUv).rgb;
  vec2 other = texture2D(uMask, maskUv + vec2(0.5, 0.0)).rg;
  // Keep the scan's folds and shadows, replace its dye.
  float light = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 dressed = diffuseColor.rgb;
  vec3 topDye = outfitTop();
  dressed = mix(dressed, topDye * clamp(light / uFabric.x, 0.25, 1.5), cloth.r);
  dressed = mix(dressed, vBottom.rgb * clamp(light / uFabric.y, 0.3, 1.8), cloth.g * vBottom.a);
  dressed = mix(dressed, dressed * mix(vec3(1.0), vec3(0.30, 0.20, 0.15), vAccent.a), cloth.b);
  dressed = mix(dressed, vHair.rgb * clamp(light / uFabric.z, 0.2, 2.5), other.r * vHair.a);
  dressed = mix(dressed, vShoes * clamp(light * 1.6, 0.2, 1.3), other.g);
  diffuseColor.rgb = dressed;
`;

const fragmentGlow = /* glsl */`
  #include <emissivemap_fragment>
  // Fluorescent dye answers the UV tubes; a thin rim keeps silhouettes readable in the smoke.
  float dye = max(max(topDye.r, topDye.g), topDye.b) - min(min(topDye.r, topDye.g), topDye.b);
  float folds = clamp(light / uFabric.x, 0.1, 1.2);
  vec3 uv = topDye * topDye * smoothstep(0.45, 0.95, dye); // squared: fluorescence is more saturated than paint
  totalEmissiveRadiance += uv * cloth.r * folds * folds * (0.62 + 0.38 * normal.y) * uBlacklight;
  float grazing = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  totalEmissiveRadiance += uRim * pow(grazing, 4.0) * (0.12 + 0.75 * diffuseColor.rgb);
`;

function patchVertex(shader, bones, uniforms, look) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${vertexPars(bones)}${look ? vertexLookPars : ''}`)
    .replace('#include <uv_vertex>', `#include <uv_vertex>\n${vertexBones}${look ? vertexLook : ''}`)
    .replace('#include <beginnormal_vertex>', `
      vec3 objectNormal = turn * normalize(vec3(dot(row0.xyz, normal), dot(row1.xyz, normal), dot(row2.xyz, normal)));`)
    .replace('#include <begin_vertex>', vertexPosition);
}

/**
 * @param {Object} options
 * @param {THREE.Texture} options.map the scan's own photo texture
 * @param {number} options.bones
 * @param {Record<string, { value: unknown }>} options.uniforms shared by every level of detail
 */
export function createBodyMaterial({ map, bones, uniforms }) {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    patchVertex(shader, bones, uniforms, true);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentPars}`)
      .replace('#include <map_fragment>', fragmentOutfit)
      .replace('#include <emissivemap_fragment>', fragmentGlow);
  };
  material.customProgramCacheKey = () => `dancer-body-${bones}`;
  return material;
}

/** Hats, glasses, glow sticks: rigid parts that follow one bone, coloured per dancer. */
export function createAccessoryMaterial({ bones, uniforms, glow = 0, roughness = 0.7, metalness = 0 }) {
  const material = new THREE.MeshStandardMaterial({ roughness, metalness, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    patchVertex(shader, bones, uniforms, false);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aTint; varying vec3 vTint;')
      .replace('vec4 rest = vec4(position, 1.0);', 'vec4 rest = vec4(position, 1.0); vTint = aTint;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTint;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vTint * ${glow.toFixed(2)};`);
  };
  material.customProgramCacheKey = () => `dancer-accessory-${bones}-${glow}`;
  return material;
}

/** Depth only, for the shadow maps. */
export function createShadowMaterial({ bones, uniforms }) {
  const material = new THREE.MeshDepthMaterial();
  material.onBeforeCompile = (shader) => patchVertex(shader, bones, uniforms, false);
  material.customProgramCacheKey = () => `dancer-shadow-${bones}`;
  return material;
}
