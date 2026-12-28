/** How money on the ground looks: a loose wad of invented banknotes. All of it is one draw call. */
import { CanvasTexture, InstancedMesh, Matrix4, MeshStandardNodeMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, type BufferGeometry, DoubleSide } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../weapons/random.ts';
import type { Cash } from './cash.ts';

/** A little larger than real ones, so that they are found. */
const [LONG, WIDE] = [0.24, 0.125];
/** From the bottom to the top. */
const NOTES = [
  { x: -0.1, z: 0.07, turn: 0.5, kind: 0 },
  { x: 0.11, z: 0.06, turn: -0.7, kind: 1 },
  { x: 0.03, z: -0.09, turn: 2.6, kind: 2 },
  { x: -0.07, z: -0.05, turn: 1.4, kind: 1 },
  { x: 0.06, z: 0, turn: 0.15, kind: 0 },
  { x: -0.01, z: 0.02, turn: -0.35, kind: 2 },
] as const;
const KINDS = [
  { value: '20', paper: '#cdbfe0', ink: '#4f3a86' },
  { value: '10', paper: '#ecc79f', ink: '#96501c' },
  { value: '5', paper: '#aedbd4', ink: '#1d6a69' },
] as const;
const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);

function draw(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the money');
  KINDS.forEach(({ value, paper, ink }, i) => {
    context.save();
    context.translate(0, i * 128);
    context.beginPath();
    context.rect(0, 0, 256, 128);
    context.clip();
    context.fillStyle = paper;
    context.fillRect(0, 0, 256, 128);
    context.strokeStyle = ink;
    context.globalAlpha = 0.35;
    // Fine lines around a medallion, as on any note.
    for (let r = 14; r < 150; r += 7) {
      context.beginPath();
      context.ellipse(176, 64, r, r * 0.72, 0.3, 0, 2 * Math.PI);
      context.stroke();
    }
    context.globalAlpha = 1;
    context.lineWidth = 5;
    context.strokeRect(7, 7, 242, 114);
    context.fillStyle = ink;
    context.font = '700 58px sans-serif';
    context.fillText(`£${value}`, 18, 66);
    context.font = '600 17px sans-serif';
    context.fillText('Banc y Ddraig', 20, 100);
    context.beginPath();
    context.arc(196, 64, 27, 0, 2 * Math.PI);
    context.fill();
    context.restore();
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Every note is bent a little, or they would look like tiles. */
function shape(): BufferGeometry {
  const random = seeded(5);
  const notes = NOTES.map(({ x, z, turn, kind }, i) => {
    const note = new PlaneGeometry(LONG, WIDE, 6, 2).rotateX(-Math.PI / 2);
    const [position, uv] = [note.getAttribute('position'), note.getAttribute('uv')];
    const [curl, phase] = [0.012 + random() * 0.02, random() * 3];
    for (let v = 0; v < position.count; v++) {
      const along = position.getX(v) / LONG;
      position.setY(v, 0.012 + i * 0.011 + curl * (1 - Math.cos(along * 5 + phase)) * 0.6);
      uv.setY(v, (2 - kind + uv.getY(v)) / 3);
    }
    note.rotateY(turn).translate(x, 0, z);
    note.computeVertexNormals();
    return note;
  });
  const merged = mergeGeometries(notes);
  for (const note of notes) note.dispose();
  return merged;
}

export class NotesMesh {
  readonly mesh: InstancedMesh<BufferGeometry, MeshStandardNodeMaterial>;
  readonly #matrix = new Matrix4();
  readonly #place = new Vector3();
  readonly #turn = new Quaternion();

  constructor(most: number) {
    const map = draw();
    // A glow of its own, so that it is seen in the shade and at night.
    const material = new MeshStandardNodeMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16, roughness: 0.75, side: DoubleSide });
    this.mesh = new InstancedMesh(shape(), material, most);
    this.mesh.name = 'money';
    this.mesh.receiveShadow = true;
    // Culling would have to know where all of them are.
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  /** Shows those that are near enough to be seen. */
  show(all: Iterable<Cash>, { x, z }: Readonly<{ x: number; z: number }>, far: number): void {
    const { mesh } = this;
    let i = 0;
    for (const cash of all) {
      if (i >= mesh.instanceMatrix.count) break;
      if (Math.abs(cash.x - x) > far || Math.abs(cash.z - z) > far) continue;
      this.#matrix.compose(this.#place.copy(cash), this.#turn.setFromAxisAngle(UP, cash.turn), ONE);
      mesh.setMatrixAt(i++, this.#matrix);
    }
    mesh.count = i;
    mesh.visible = i > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
