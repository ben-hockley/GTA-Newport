/**
 * Where things are on the Transporter Bridge. Its zero is the middle of the bridge at sea level: x runs east along the
 * boom, z south and y up, as in `tools/blender/landmarks/transporter/`. The sizes come from docs/reference/transporter.md.
 */

/** The bridge's own zero in the world. */
export const AT = [158, 0, 1225] as const;
/** From the middle of the river to the middle of each tower. */
export const TOWER = 98.28;
/** The road on the landings and the deck of the gondola. */
export const DECK = 0.6;
/** The high walkway. */
export const WALK = 51;
/** The lower edge of the boom, and the top of the towers. */
export const SOFFIT = 50.4;
export const TOP = 74.4;
/** From the middle of the river to each end of the boom. */
export const END = 118;
/** From the middle of the boom to each of its girders. */
export const GIRDER = 4;
/** Half the length and half the width of the gondola. */
export const LONG = 5.05;
export const WIDE = 6.1;
/** Half the width of its road, and how high its footways stand above that. */
export const ROAD = 4.27;
export const KERB = 0.12;
/** From the middle of the river to the edge of each landing, when the gondola lies against it. */
export const STOP = TOWER + LONG + 0.12;
/** The trolley under the boom: half its length. */
export const TROLLEY = 15.85;
/** Where ropes are tied to the gondola, in x. */
export const ROPES = [-4.6, -2.3, 0, 2.3, 4.6] as const;
/** The driver's cabin and the control desk on the gondola, in x and z. */
export const CABIN = [1.7, -5.15] as const;
export const DESK = [-0.6, -4.62] as const;
/** One leaf of a gate. */
export const LEAF = 4.1;
/** Where the back stays are held: x, y and z, west and east. */
export const CHAMBERS = [[-201.2, 7.2, 4], [228.9, 7.2, 3]] as const;
/** The call posts on the landings, in x and z. */
export const CALLS = [[-STOP - 1.4, 5.3], [STOP + 1.4, -5.3]] as const;
