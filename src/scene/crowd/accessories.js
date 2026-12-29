import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Small period props, modelled around each scan's own head and hands (T-pose, in metres) and
// rigidly attached to one bone: bucket hats, headbands, round shades, glow sticks, DJ headphones.

/** Size of the skull above the eyes, read from the mesh itself. */
function measureHead(geometry, rig) {
  const position = geometry.attributes.position;
  const head = rig.bindPosition[rig.at('head')];
  const eyes = rig.bindPosition[rig.at('eye_l')].clone().add(rig.bindPosition[rig.at('eye_r')]).multiplyScalar(0.5);
  const box = new THREE.Box3();
  const scalp = [];
  for (let i = 0; i < position.count; i += 1) {
    const v = new THREE.Vector3().fromBufferAttribute(position, i).multiplyScalar(rig.metresPerUnit);
    if (v.y > eyes.y + 0.02 && Math.abs(v.x - head.x) < 0.2) { box.expandByPoint(v); scalp.push(v); }
  }
  const [x, z] = [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2];
  const [rx, rz] = [(box.max.x - box.min.x) / 2, (box.max.z - box.min.z) / 2];
  // How far the hair sticks out of the ellipse, so that hats can cover all of it.
  const hair = Math.max(...scalp.map((v) => Math.hypot((v.x - x) / rx, (v.z - z) / rz)));
  return { eyes, top: box.max.y, x, z, rx, rz, hair };
}

function bucketHat({ eyes, top, x, z, rx, rz, hair }) {
  const rimY = eyes.y + 0.035;
  const r = rx * hair;
  const points = [
    [0, top + 0.018], [r * 0.6, top + 0.017], [r * 0.9, top + 0.008], [r * 0.98, top - 0.008], [r * 1.03, rimY + 0.03],
    [r * 1.04, rimY + 0.02], [r * 1.04 + 0.022, rimY - 0.008], [r * 1.04 + 0.04, rimY - 0.034],
  ].map(([radius, y]) => new THREE.Vector2(radius, y));
  return new THREE.LatheGeometry(points, 22).scale(1, 1, rz / rx).translate(x, 0, z);
}

function headband({ eyes, x, z, rx, rz }) {
  return new THREE.CylinderGeometry(rx * 1.03, rx * 1.06, 0.034, 22, 1, true).scale(1, 1, rz / rx)
    .translate(x, eyes.y + 0.055, z);
}

function shades(rig) {
  const lenses = ['eye_l', 'eye_r'].map((name) => {
    const eye = rig.bindPosition[rig.at(name)];
    return new THREE.CylinderGeometry(0.026, 0.026, 0.006, 16).rotateX(Math.PI / 2).translate(eye.x, eye.y - 0.002, eye.z + 0.027);
  });
  const [l, r] = ['eye_l', 'eye_r'].map((name) => rig.bindPosition[rig.at(name)]);
  const bridge = new THREE.BoxGeometry(Math.abs(l.x - r.x) - 0.04, 0.005, 0.005).translate((l.x + r.x) / 2, l.y + 0.006, l.z + 0.03);
  const temples = [l, r].map((eye) => {
    const side = Math.sign(eye.x - (l.x + r.x) / 2);
    return new THREE.BoxGeometry(0.004, 0.006, 0.1).rotateY(side * 0.16).translate(eye.x + side * 0.036, eye.y + 0.006, eye.z - 0.024);
  });
  return mergeGeometries([...lenses, bridge, ...temples]);
}

function glowStick(rig, side) {
  const hand = rig.bindPosition[rig.at(`hand_${side}`)];
  const knuckle = rig.bindPosition[rig.at(`middle_01_${side}`)];
  return new THREE.CapsuleGeometry(0.0085, 0.19, 3, 8).rotateX(Math.PI / 2)
    .translate((hand.x + knuckle.x * 2) / 3, hand.y - 0.024, hand.z + 0.02);
}

function headphones({ eyes, top, x, z, rx }) {
  const r = Math.max(rx * 1.08, 0.082);
  const centreY = top - r * 0.98;
  const band = new THREE.TorusGeometry(r, 0.009, 8, 22, Math.PI).translate(x, centreY, z - 0.005);
  const cups = [-1, 1].map((side) => new THREE.CylinderGeometry(0.04, 0.036, 0.032, 18).rotateZ(Math.PI / 2)
    .translate(x + side * r, Math.min(centreY, eyes.y), z - 0.005));
  return mergeGeometries([band, ...cups]);
}

/** Bind a geometry given in metres to one bone of the scan. */
function attach(geometry, rig, bone) {
  geometry.scale(1 / rig.metresPerUnit, 1 / rig.metresPerUnit, 1 / rig.metresPerUnit);
  geometry.computeVertexNormals();
  geometry.deleteAttribute('uv');
  const { count } = geometry.attributes.position;
  const index = new Uint16Array(count * 4);
  const weight = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) { index[i * 4] = rig.at(bone); weight[i * 4] = 1; }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  return geometry;
}

/**
 * @param {THREE.BufferGeometry} geometry the scan in its T-pose
 * @param {ReturnType<import('./rig.js').createRig>} rig
 * @returns {Record<string, THREE.BufferGeometry>}
 */
export function createAccessories(geometry, rig) {
  const head = measureHead(geometry, rig);
  const sticks = ['l', 'r'].map((side) => attach(glowStick(rig, side), rig, `hand_${side}`));
  return {
    hat: attach(bucketHat(head), rig, 'head'),
    headband: attach(headband(head), rig, 'head'),
    glasses: attach(shades(rig), rig, 'head'),
    glowstick: mergeGeometries(sticks),
    headphones: attach(headphones(head), rig, 'head'),
  };
}
