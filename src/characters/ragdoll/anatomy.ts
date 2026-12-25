/** What a ragdoll is made of: eleven solid parts, and how far each joint between them bends. */
import type { BodyPart } from '../../engine/contracts.ts';
import { bone } from '../animation/pose.ts';

/** Radians about the person's own axes at rest: x to the right, y up and z backwards. */
export type Range = readonly [least: number, most: number];

interface Shape {
  /** The capsule goes from one joint to another, or to a point beside the first one, in metres. */
  readonly from: number;
  readonly to: number | readonly [x: number, y: number, z: number];
  /** Metres added at the far end. */
  readonly beyond?: number;
  readonly radius: number;
  readonly mass: number;
}

export interface Part {
  readonly name: string;
  /** The bone that turns with it, and the joint that it hangs from. */
  readonly bone: number;
  readonly joint: number;
  readonly parent: number;
  readonly hit: BodyPart;
  readonly shapes: readonly Shape[];
  /** How far a joint turns about each axis. Knees and elbows are hinges instead. */
  readonly bends?: readonly [Range, Range, Range];
  readonly hinge?: 'knee' | 'elbow';
}

const limb = (side: 'Left' | 'Right', mirror: 1 | -1): Part[] => {
  const [thigh, shin, foot, toe] = [bone(`${side}UpLeg`), bone(`${side}Leg`), bone(`${side}Foot`), bone(`${side}ToeBase`)];
  const [arm, forearm, hand] = [bone(`${side}Arm`), bone(`${side}ForeArm`), bone(`${side}Hand`)];
  /** The same movement on both sides of the body turns the other way about y and z. */
  const both = ([least, most]: Range): Range => (mirror > 0 ? [least, most] : [-most, -least]);
  const first = mirror > 0 ? 3 : 7;
  return [
    { name: `${side} arm`, bone: arm, joint: arm, parent: 1, hit: 'arm', shapes: [{ from: arm, to: forearm, radius: 0.045, mass: 2.2 }], bends: [[-1.2, 1.5], both([-1.1, 0.7]), both([-1.5, 0.75])] },
    { name: `${side} forearm`, bone: forearm, joint: forearm, parent: first, hit: 'arm', shapes: [{ from: forearm, to: hand, beyond: 0.1, radius: 0.038, mass: 1.8 }], hinge: 'elbow' },
    { name: `${side} thigh`, bone: thigh, joint: thigh, parent: 0, hit: 'leg', shapes: [{ from: thigh, to: shin, radius: 0.072, mass: 8 }], bends: [[-0.4, 1.3], both([-0.45, 0.45]), both([-0.6, 0.2])] },
    {
      name: `${side} shin`, bone: shin, joint: shin, parent: first + 2, hit: 'leg', hinge: 'knee',
      shapes: [{ from: shin, to: foot, radius: 0.052, mass: 3.4 }, { from: foot, to: toe, beyond: 0.03, radius: 0.036, mass: 0.6 }],
    },
  ];
};

const [HIPS, SPINE1, SPINE2, NECK, HEAD] = [bone('Hips'), bone('Spine1'), bone('Spine2'), bone('Neck'), bone('Head')];

/** Parents come first. */
export const PARTS: readonly Part[] = [
  { name: 'pelvis', bone: HIPS, joint: HIPS, parent: -1, hit: 'torso', shapes: [{ from: bone('LeftUpLeg'), to: bone('RightUpLeg'), beyond: -0.04, radius: 0.105, mass: 12 }] },
  {
    name: 'chest', bone: SPINE2, joint: SPINE1, parent: 0, hit: 'torso',
    shapes: [{ from: SPINE2, to: [0, 0.13, -0.03], radius: 0.125, mass: 20 }, { from: SPINE1, to: [0, 0.03, -0.02], radius: 0.112, mass: 6 }],
    bends: [[-0.95, 0.35], [-0.5, 0.5], [-0.4, 0.4]],
  },
  { name: 'head', bone: HEAD, joint: NECK, parent: 1, hit: 'head', shapes: [{ from: HEAD, to: [0, 0.13, -0.02], radius: 0.088, mass: 5 }], bends: [[-0.6, 0.6], [-0.9, 0.9], [-0.45, 0.45]] },
  ...limb('Left', 1),
  ...limb('Right', -1),
];

/** Radians that a hinge bends, from straight. */
export const HINGES: Readonly<Record<'knee' | 'elbow', Range>> = { knee: [0.02, 2.3], elbow: [0.02, 2.4] };
