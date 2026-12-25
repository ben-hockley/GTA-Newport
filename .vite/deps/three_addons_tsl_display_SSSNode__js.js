import { Ds as UnsignedByteType, Is as Vector2, oo as RedFormat, uo as RenderTarget } from "./three.core-DWSKwSa4.js";
import { $c as mix, Cs as isBackgroundDepth, Fs as lightPosition, Ft as NodeUpdateType, Gm as vec3, Id as projectionDepth, La as depthToViewZ, No as getScreenPositionAndDepth, Ot as Node, Q as Fn, Rm as uv$1, Ro as getViewPosition, Tf as screenCoordinate, Ud as rand, Wm as vec2, at as If, bm as uniform, da as context, fs as interleavedGradientNoise, gd as passTexture, jt as NodeMaterial, po as float, qd as reference, un as QuadMesh, us as int, v as Break, vo as fract, ws as isDepthInFront, xi as bool, yn as RendererUtils, yt as Loop, zs as lightTargetPosition } from "./three.nodes-83EPDMqo.js";
import "./three_webgpu.js";
// node_modules/three/examples/jsm/tsl/utils/traceLinear.js
/**
* Marches a screen-space ray through the depth one sample at a time, inside the calling TSL function.
*
* @param {TextureNode} depthNode - The depth of the scene being traced.
* @param {Node<vec3>} origin - Start UV and projected depth.
* @param {Node<vec3>} end - End UV and projected depth.
* @param {Object} options - Traversal configuration.
* @param {Node<int>} options.steps - The number of samples.
* @param {Function} options.parameter - Returns the ray parameter of a sample index.
* @param {Node<float>} options.near - The camera's near value.
* @param {Node<float>} options.far - The camera's far value.
* @param {Function} [options.acceptHit] - TSL predicate accepting (UV, parameter, raw depth). With `refine` it also
* receives the parameter of the previous sample, to widen its tolerance to the step, and tests the refined hit without it.
* @param {boolean} [options.refine=false] - Whether a hit is bisected towards the sample before it, where the ray was in front.
* @param {Function} [options.refineHit] - TSL predicate (UV, parameter, raw depth): whether the ray can hit the surface it is behind at a bisection sample.
* @return {Object} Hit flag, UV, raw depth and parameter.
*/
function traceLinear(depthNode, origin, end, { steps, parameter, near, far, acceptHit = () => bool(true), refine = false, refineHit = () => bool(true) }) {
	const delta = end.sub(origin).toConst();
	const hit = bool(false).toVar();
	const hitUV = vec2(0).toVar();
	const hitDepth = float(0).toVar();
	const hitS = float(0).toVar();
	const hitPreviousS = float(0).toVar();
	const hitPreviousInFront = bool(false).toVar();
	const previousS = float(0).toVar();
	const previousInFront = bool(true).toVar();
	const inFrontAt = (s, raw) => isDepthInFront(origin.z.add(delta.z.mul(s)), projectionDepth(raw, near, far));
	Loop(steps, ({ i }) => {
		const s = parameter(float(i)).toConst();
		const sampleUV = origin.xy.add(delta.xy.mul(s)).toConst();
		If(s.greaterThan(1).or(sampleUV.lessThan(vec2(0)).any()).or(sampleUV.greaterThan(vec2(1)).any()), () => {
			Break();
		});
		const raw = depthNode.sample(sampleUV).r.toConst();
		const inFront = inFrontAt(s, raw).toConst();
		const lastS = previousS.toConst();
		const lastInFront = previousInFront.toConst();
		previousS.assign(s);
		previousInFront.assign(inFront);
		If(inFront.not().and(refine ? acceptHit(sampleUV, s, raw, lastS) : acceptHit(sampleUV, s, raw)), () => {
			hit.assign(true);
			hitUV.assign(sampleUV);
			hitDepth.assign(raw);
			hitS.assign(s);
			hitPreviousS.assign(lastS);
			hitPreviousInFront.assign(lastInFront);
			Break();
		});
	});
	if (refine) {
		If(hit.and(hitPreviousInFront), () => {
			Loop({
				start: int(0),
				end: int(8),
				type: "int",
				condition: "<"
			}, () => {
				const s = hitPreviousS.add(hitS).mul(.5).toConst();
				const sampleUV = origin.xy.add(delta.xy.mul(s)).toConst();
				const raw = depthNode.sample(sampleUV).r.toConst();
				If(inFrontAt(s, raw).not().and(refineHit(sampleUV, s, raw)), () => {
					hitS.assign(s);
				}).Else(() => {
					hitPreviousS.assign(s);
				});
			});
			hitUV.assign(origin.xy.add(delta.xy.mul(hitS)));
			hitDepth.assign(depthNode.sample(hitUV).r);
		});
		If(hit, () => {
			hit.assign(acceptHit(hitUV, hitS, hitDepth));
		});
	}
	return {
		hit,
		uv: hitUV,
		depth: hitDepth,
		parameter: hitS
	};
}
// node_modules/three/examples/jsm/tsl/display/SSSNode.js
var _quadMesh = /*@__PURE__*/ new QuadMesh();
var _size = /*@__PURE__*/ new Vector2();
var _spatialOffsets = [
	0,
	.5,
	.25,
	.75
];
var _rendererState;
/**
* Post processing node for applying Screen-Space Shadows (SSS) to a scene.
*
* Screen-Space Shadows (also known as Contact Shadows) should ideally be used to complement
* traditional shadow maps. They are best suited for rendering detailed shadows of smaller
* objects at a closer scale like intricate shadowing on highly detailed models. In other words:
* Use Shadow Maps for the foundation and Screen-Space Shadows for the details.
*
* The shadows produced by this implementation might have too hard edges for certain use cases.
* Use a box, gaussian or hash blur to soften the edges before doing the composite with the
* beauty pass. Code example:
*
* ```js
* const sssPass = sss( scenePassDepth, camera, mainLight );
*
* const sssBlur = boxBlur( sssPass.r, { size: 2, separation: 1 } ); // optional blur
* ```
*
* Limitations:
*
* - Ideally the maximum shadow length should not exceed `1` meter. Otherwise the effect gets
* computationally very expensive since more samples during the ray marching process are evaluated.
* You can mitigate this issue by reducing the `quality` parameter.
* - The effect can only be used with a single directional light, the main light of your scene.
* This main light usually represents the sun or daylight.
* - Like other Screen-Space techniques SSS can only honor objects in the shadowing computation that
* are currently visible within the camera's view.
*
* References:
* - {@link https://panoskarabelas.com/blog/posts/screen_space_shadows/}.
* - {@link https://www.bendstudio.com/blog/inside-bend-screen-space-shadows/}.
*
* @augments Node
* @three_import import { sss } from 'three/addons/tsl/display/SSSNode.js';
*/
var SSSNode = class extends Node {
	static get type() {
		return "SSSNode";
	}
	/**
	* Constructs a new SSS node.
	*
	* @param {TextureNode} depthNode - A texture node that represents the scene's depth.
	* @param {Camera} camera - The camera the scene is rendered with.
	* @param {DirectionalLight} mainLight - The main directional light of the scene.
	*/
	constructor(depthNode, camera, mainLight) {
		super("float");
		/**
		* A node that represents the beauty pass's depth.
		*
		* @type {TextureNode}
		*/
		this.depthNode = depthNode;
		/**
		* Maximum shadow length in world units. Longer shadows result in more computational
		* overhead.
		*
		* @type {UniformNode<float>}
		* @default 0.1
		*/
		this.maxDistance = uniform(.1, "float");
		/**
		* Depth testing thickness.
		*
		* @type {UniformNode<float>}
		* @default 0.01
		*/
		this.thickness = uniform(.01, "float");
		/**
		* Shadow intensity. Must be in the range `[0, 1]`.
		*
		* @type {UniformNode<float>}
		* @default 1.0
		*/
		this.shadowIntensity = uniform(1, "float");
		/**
		* This parameter controls how detailed the raymarching process works.
		* The value ranges is `[0,1]` where `1` means best quality (the maximum number
		* of raymarching iterations/samples) and `0` means no samples at all.
		*
		* A quality of `0.5` is usually sufficient for most use cases. Try to keep
		* this parameter as low as possible. Larger values result in noticeable more
		* overhead.
		*
		* @type {UniformNode<float>}
		* @default 0.5
		*/
		this.quality = uniform(.5);
		/**
		* The resolution scale. Valid values are in the range
		* `[0,1]`. `1` means best quality but also results in
		* more computational overhead. Setting to `0.5` means
		* the effect is computed in half-resolution.
		*
		* @type {number}
		* @default 1
		*/
		this.resolutionScale = 1;
		/**
		* Whether to use temporal filtering or not. Setting this property to
		* `true` requires the usage of `TRAANode`. This will help to reduce noise
		* although it introduces typical TAA artifacts like ghosting and temporal
		* instabilities.
		*
		* @type {boolean}
		* @default false
		*/
		this.useTemporalFiltering = false;
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders
		* its effect once per frame in `updateBefore()`.
		*
		* @type {string}
		* @default 'frame'
		*/
		this.updateBeforeType = NodeUpdateType.FRAME;
		/**
		* Represents the view matrix of the scene's camera.
		*
		* @private
		* @type {UniformNode<mat4>}
		*/
		this._cameraViewMatrix = uniform(camera.matrixWorldInverse);
		/**
		* Represents the projection matrix of the scene's camera.
		*
		* @private
		* @type {UniformNode<mat4>}
		*/
		this._cameraProjectionMatrix = uniform(camera.projectionMatrix);
		/**
		* Represents the inverse projection matrix of the scene's camera.
		*
		* @private
		* @type {UniformNode<mat4>}
		*/
		this._cameraProjectionMatrixInverse = uniform(camera.projectionMatrixInverse);
		/**
		* Represents the near value of the scene's camera.
		*
		* @private
		* @type {ReferenceNode<float>}
		*/
		this._cameraNear = reference("near", "float", camera);
		/**
		* Represents the far value of the scene's camera.
		*
		* @private
		* @type {ReferenceNode<float>}
		*/
		this._cameraFar = reference("far", "float", camera);
		/**
		* The resolution of the pass.
		*
		* @private
		* @type {UniformNode<vec2>}
		*/
		this._resolution = uniform(new Vector2());
		/**
		* Temporal offset added to the initial ray step.
		*
		* @private
		* @type {UniformNode<float>}
		*/
		this._temporalOffset = uniform(0);
		/**
		* The frame ID use when temporal filtering is enabled.
		*
		* @private
		* @type {UniformNode<uint>}
		*/
		this._frameId = uniform(0);
		/**
		* A reference to the scene's main light.
		*
		* @private
		* @type {DirectionalLight}
		*/
		this._mainLight = mainLight;
		/**
		* The camera the scene is rendered with.
		*
		* @private
		* @type {Camera}
		*/
		this._camera = camera;
		/**
		* The render target the SSS is rendered into.
		*
		* @private
		* @type {RenderTarget}
		*/
		this._sssRenderTarget = new RenderTarget(1, 1, {
			depthBuffer: false,
			format: RedFormat,
			type: UnsignedByteType
		});
		this._sssRenderTarget.texture.name = "SSS";
		/**
		* The material that is used to render the effect.
		*
		* @private
		* @type {NodeMaterial}
		*/
		this._material = new NodeMaterial();
		this._material.name = "SSS";
		/**
		* The result of the effect is represented as a separate texture node.
		*
		* @private
		* @type {PassTextureNode}
		*/
		this._textureNode = passTexture(this, this._sssRenderTarget.texture);
	}
	/**
	* Returns the result of the effect as a texture node.
	*
	* @return {PassTextureNode} A texture node that represents the result of the effect.
	*/
	getTextureNode() {
		return this._textureNode;
	}
	/**
	* Sets the size of the effect.
	*
	* @param {number} width - The width of the effect.
	* @param {number} height - The height of the effect.
	*/
	setSize(width, height) {
		width = Math.round(this.resolutionScale * width);
		height = Math.round(this.resolutionScale * height);
		this._resolution.value.set(width, height);
		this._sssRenderTarget.setSize(width, height);
	}
	/**
	* This method is used to render the effect once per frame.
	*
	* @param {NodeFrame} frame - The current node frame.
	*/
	updateBefore(frame) {
		const { renderer } = frame;
		_rendererState = RendererUtils.resetRendererState(renderer, _rendererState);
		const size = renderer.getDrawingBufferSize(_size);
		this.setSize(size.width, size.height);
		if (this.useTemporalFiltering === true) {
			const frameId = frame.frameId;
			this._temporalOffset.value = _spatialOffsets[frameId % 4];
			this._frameId = frame.frameId;
		} else {
			this._temporalOffset.value = 0;
			this._frameId = 0;
		}
		_quadMesh.material = this._material;
		_quadMesh.name = "SSS";
		renderer.setClearColor(0xffffff, 1);
		renderer.setRenderTarget(this._sssRenderTarget);
		_quadMesh.render(renderer);
		RendererUtils.restoreRendererState(renderer, _rendererState);
	}
	/**
	* This method is used to setup the effect's TSL code.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {PassTextureNode}
	*/
	setup(builder) {
		const uvNode = uv$1();
		const sampleDepth = (uv) => projectionDepth(this.depthNode.sample(uv).r, this._cameraNear, this._cameraFar);
		const sss = Fn(() => {
			const depth = sampleDepth(uvNode).toVar();
			isBackgroundDepth(depth).discard();
			const rayStartPosition = getViewPosition(uvNode, depth, this._cameraProjectionMatrixInverse).toVar("rayStartPosition");
			const rayDirection = this._cameraViewMatrix.transformDirection(lightPosition(this._mainLight).sub(lightTargetPosition(this._mainLight))).toConst("rayDirection");
			const rayEndPosition = rayStartPosition.add(rayDirection.mul(this.maxDistance)).toConst("rayEndPosition");
			const origin = vec3(uvNode, depth).toConst();
			const end = getScreenPositionAndDepth(rayEndPosition, this._cameraProjectionMatrix).toConst();
			const rayZ = (s) => getViewPosition(mix(origin.xy, end.xy, s), mix(origin.z, end.z, s), this._cameraProjectionMatrixInverse).z;
			const noise = interleavedGradientNoise(screenCoordinate);
			const offset = fract(noise.add(this._temporalOffset)).add(rand(uvNode.add(this._frameId))).toConst("offset");
			const pixels = end.xy.sub(uvNode).mul(this._resolution).abs();
			const steps = int(pixels.x.max(pixels.y).mul(this.quality.clamp())).toConst();
			return traceLinear(this.depthNode, origin, end, {
				steps,
				parameter: (index) => index.add(offset).div(float(steps)),
				near: this._cameraNear,
				far: this._cameraFar,
				acceptHit: (uv, s, raw) => depthToViewZ(raw, this._cameraNear, this._cameraFar, this._camera).sub(rayZ(s)).lessThan(this.thickness)
			}).hit.select(this.shadowIntensity, 0).oneMinus();
		});
		this._material.contextNode = context(builder.getSharedContext());
		this._material.fragmentNode = sss();
		this._material.needsUpdate = true;
		return this._textureNode;
	}
	/**
	* Frees internal resources. This method should be called
	* when the effect is no longer required.
	*/
	dispose() {
		super.dispose();
		this._sssRenderTarget.dispose();
		this._material.dispose();
	}
};
/**
* TSL function for creating a SSS effect.
*
* @tsl
* @function
* @param {TextureNode} depthNode - A texture node that represents the scene's depth.
* @param {Camera} camera - The camera the scene is rendered with.
* @param {DirectionalLight} mainLight - The main directional light of the scene.
* @returns {SSSNode}
*/
var sss = (depthNode, camera, mainLight) => new SSSNode(depthNode, camera, mainLight);
export { SSSNode as default, sss };
