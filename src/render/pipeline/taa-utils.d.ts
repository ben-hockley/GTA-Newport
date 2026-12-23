/** `@types/three` does not cover this file yet. */
declare module 'three/addons/tsl/utils/TAAUtils.js' {
  import type { Node, TextureNode } from 'three/webgpu';

  export function clipAABB(current: Node<'vec4'>, history: Node<'vec4'>, low: Node<'vec4'>, high: Node<'vec4'>): Node<'vec4'>;
  export function flickerReduction(current: Node<'vec4'>, history: Node<'vec4'>, currentWeight: Node<'float'>): Node<'vec4'>;
  export function sampleCurrentDepth(depth: TextureNode, texel: Node<'vec2'>, nearFar: Node<'vec2'>): {
    get(name: 'closestDepth' | 'farthestDepth'): Node<'float'>;
    get(name: 'closestPositionTexel'): Node<'vec2'>;
  };
}
