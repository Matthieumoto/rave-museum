// Reads a dancer's skeleton and dance out of its GLB, without a browser.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { AnimationClip, Matrix4, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { boneName } from '../src/scene/crowd/rig.js';

const TRACKS = { rotation: ['quaternion', QuaternionKeyframeTrack], translation: ['position', VectorKeyframeTrack] };

/** @param {string} name file name without extension */
export async function loadScan(name) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const root = (await io.read(`public/models/${name}.glb`)).getRoot();
  const [skin] = root.listSkins();
  const joints = skin.listJoints();
  const inverse = skin.getInverseBindMatrices();
  const bones = joints.map((joint, i) => ({
    name: boneName(joint.getName()), parent: joints.indexOf(joint.getParentNode()),
    offset: new Vector3(...joint.getTranslation()), inverseBind: new Matrix4().fromArray(inverse.getElement(i, [])),
  }));
  const tracks = root.listAnimations()[0].listChannels().flatMap((channel) => {
    const kind = TRACKS[channel.getTargetPath()];
    if (!kind) return [];
    const [property, Track] = kind;
    const values = channel.getSampler().getOutput();
    const flat = Array.from({ length: values.getCount() }, (_, i) => values.getElement(i, [])).flat();
    return [new Track(`${channel.getTargetNode().getName()}.${property}`, Float32Array.from(channel.getSampler().getInput().getArray()), Float32Array.from(flat))];
  });
  return { bones, clip: new AnimationClip('dance', -1, tracks) };
}
