/**
 * How far each pixel has moved since the last frame, for upscaling and motion blur.
 *
 * three's own node takes the previous position from the mesh as it was modelled. That is wrong for materials
 * that place their vertices themselves, as the props, the ground and the far crowd do: those would smear
 * whenever the camera moves. This one takes them to have stood still in the world, unless the material has a
 * `movedNode`: how far a vertex has moved since the last frame.
 */
import { cameraViewMatrix, modelWorldMatrix, positionLocal, positionPrevious, velocity, vec4 } from 'three/tsl';
import { type Node, type NodeBuilder, type NodeFrame, VelocityNode } from 'three/webgpu';

class SceneVelocity extends VelocityNode {
  static get type(): string {
    return 'SceneVelocity';
  }

  override update(frame: NodeFrame): undefined {
    // The upscaler tells three's node about the camera without its jitter.
    this.projectionMatrix = velocity.projectionMatrix;
    super.update(frame);
  }

  override setup(builder: NodeBuilder): Node {
    const { positionNode, movedNode } = (builder.material ?? {}) as { positionNode?: Node | null; movedNode?: Node<'vec3'> };
    const before = movedNode ? positionLocal.sub(movedNode) : positionNode ? positionLocal : positionPrevious;
    // The same steps in the same order as below. With a ready-made product of the two matrices, things that stand
    // still would seem to creep by a hundredth of a pixel per frame, which blurs them after a while.
    const now = this.currentProjectionMatrix.mul(cameraViewMatrix).mul(modelWorldMatrix).mul(vec4(positionLocal, 1));
    const then = this.previousProjectionMatrix.mul(this.previousCameraViewMatrix).mul(this.previousModelWorldMatrix).mul(vec4(before, 1));
    return now.xy.div(now.w).sub(then.xy.div(then.w));
  }
}

export const sceneVelocity = new SceneVelocity();
