import { Is as Vector2, Mn as HalfFloatType, Vt as DepthTexture, Yr as Matrix4, uo as RenderTarget } from "./three.core-DWSKwSa4.js";
import { $c as mix, Bt as OnAfterRenderPipeline, Es as ivec2, Ft as NodeUpdateType, Id as projectionDepth, Jm as velocity, Km as vec4, Ot as Node, Q as Fn, Qs as luminance, Rm as uv$1, Ro as getViewPosition, Wm as vec2, Wp as texture, Wt as OnBeforeRenderPipeline, bm as uniform, da as context, gd as passTexture, jt as NodeMaterial, ma as convertToTexture, nh as viewZToPerspectiveDepth, po as float, th as viewZToOrthographicDepth, un as QuadMesh, yf as safeHalfFloat, yn as RendererUtils } from "./three.nodes-83EPDMqo.js";
import "./three_webgpu.js";
import { clipAABB, flickerReduction, sampleCurrentDepth } from "./three_addons_tsl_utils_TAAUtils__js.js";
// node_modules/three/examples/jsm/math/Halton.js
/** @module Halton */
/**
* Returns an element of the Halton low-discrepancy sequence: the radical inverse of an index in a base.
*
* @param {number} index - The index, from 1.
* @param {number} base - The base, a prime.
* @return {number} The element, in [0, 1).
*/
function halton(index, base) {
	let fraction = 1;
	let result = 0;
	while (index > 0) {
		fraction /= base;
		result += fraction * (index % base);
		index = Math.floor(index / base);
	}
	return result;
}
/**
* Returns the first elements of a two dimensional Halton sequence, e.g. Halton(2, 3) as sub-pixel jitter offsets.
*
* @param {number} baseX - The base of the first dimension, a prime.
* @param {number} baseY - The base of the second dimension, a prime.
* @param {number} length - The number of elements.
* @return {Array<Array<number>>} The elements, two values in [0, 1) each.
*/
function haltonSequence(baseX, baseY, length) {
	return Array.from({ length }, (_, index) => [halton(index + 1, baseX), halton(index + 1, baseY)]);
}
// node_modules/three/examples/jsm/utils/Reprojection.js
/**
* Maps the current frame to the previous one, for effects that reuse data of the
* previous frame like temporal anti-aliasing, denoising or reflections.
*
* It holds the previous frame's depth and camera matrices for validating the history.
*
* Note: This class can only be used with `WebGPURenderer`.
*
* @private
*/
var Reprojection = class {
	/**
	* Constructs a new reprojection.
	*
	* @param {TextureNode} depthNode - The scene's depth.
	* @param {TextureNode} velocityNode - The scene's velocity.
	* @param {Camera} camera - The camera the scene is rendered with.
	*/
	constructor(depthNode, velocityNode, camera) {
		/**
		* The scene's depth.
		*
		* @type {TextureNode}
		*/
		this.depthNode = depthNode;
		/**
		* The scene's velocity.
		*
		* @type {TextureNode}
		*/
		this.velocityNode = velocityNode;
		/**
		* The camera the scene is rendered with.
		*
		* @type {Camera}
		*/
		this.camera = camera;
		/**
		* The render target that holds the depth of the previous frame.
		*
		* @private
		* @type {RenderTarget}
		*/
		this._previousDepthRenderTarget = new RenderTarget(1, 1, {
			depthBuffer: false,
			depthTexture: new DepthTexture(),
			count: 0
		});
		this._previousDepthRenderTarget.depthTexture.name = "Reprojection / Previous Depth";
		/**
		* The previous frame's depth.
		*
		* @type {TextureNode}
		*/
		this.previousDepthNode = texture(this._previousDepthRenderTarget.depthTexture);
		/**
		* The camera's world matrix.
		*
		* @type {UniformNode<mat4>}
		*/
		this.cameraWorldMatrix = uniform(camera.matrixWorld);
		/**
		* The camera's view matrix.
		*
		* @type {UniformNode<mat4>}
		*/
		this.cameraViewMatrix = uniform(camera.matrixWorldInverse);
		/**
		* The camera's projection matrix inverse.
		*
		* @type {UniformNode<mat4>}
		*/
		this.cameraProjectionMatrixInverse = uniform(camera.projectionMatrixInverse);
		/**
		* The previous frame's camera world matrix.
		*
		* @type {UniformNode<mat4>}
		*/
		this.previousCameraWorldMatrix = uniform(camera.matrixWorld.clone());
		/**
		* The previous frame's camera view matrix.
		*
		* @type {UniformNode<mat4>}
		*/
		this.previousCameraViewMatrix = uniform(camera.matrixWorldInverse.clone());
		/**
		* The previous frame's camera projection matrix.
		*
		* @type {UniformNode<mat4>}
		*/
		this.previousCameraProjectionMatrix = uniform(camera.projectionMatrix.clone());
		/**
		* The previous frame's camera projection matrix inverse.
		*
		* @type {UniformNode<mat4>}
		*/
		this.previousCameraProjectionMatrixInverse = uniform(camera.projectionMatrixInverse.clone());
	}
	/**
	* Returns the UV the surface at the given UV had in the previous frame.
	*
	* @param {Node<vec2>} uvNode - The UV in the current frame.
	* @param {Node<ivec2>} texel - The texel to load the velocity from.
	* @return {Node<vec2>} The UV in the previous frame.
	*/
	getHistoryUV(uvNode, texel) {
		const velocity = this.velocityNode.load(texel);
		return uvNode.sub(velocity.xy.mul(vec2(.5, -.5)));
	}
	/**
	* Samples the previous frame's depth at the given UV and reprojects it into the current view.
	*
	* @param {Node<vec2>} uvNode - The UV in the previous frame.
	* @param {Node<vec2>} cameraNearFar - The camera's near and far.
	* @return {Node<float>} The reprojected depth.
	*/
	getPreviousDepth(uvNode, cameraNearFar) {
		const depth = projectionDepth(this.previousDepthNode.sample(uvNode).r, cameraNearFar.x, cameraNearFar.y);
		const positionView = getViewPosition(uvNode, depth, this.previousCameraProjectionMatrixInverse);
		const positionWorld = this.previousCameraWorldMatrix.mul(vec4(positionView, 1)).xyz;
		const viewZ = this.cameraViewMatrix.mul(vec4(positionWorld, 1)).z;
		return this.camera.isOrthographicCamera ? viewZToOrthographicDepth(viewZ, cameraNearFar.x, cameraNearFar.y) : viewZToPerspectiveDepth(viewZ, cameraNearFar.x, cameraNearFar.y);
	}
	/**
	* Returns whether the stored depth has a different size, format or type from
	* the current depth. Check before rendering to restart incompatible history.
	*
	* @return {boolean} Whether the history needs to be reset.
	*/
	needsHistoryReset() {
		const depth = this.depthNode.value;
		const previousDepth = this.previousDepthNode.value;
		return previousDepth.image.width !== depth.image.width || previousDepth.image.height !== depth.image.height || previousDepth.format !== depth.format || previousDepth.type !== depth.type;
	}
	/**
	* Stores the scene's depth and the camera matrices for the next frame. Call it
	* once per frame after the effect has rendered.
	*
	* @param {Renderer} renderer - The renderer.
	*/
	update(renderer) {
		const depth = this.depthNode.value;
		const previousDepth = this._previousDepthRenderTarget.depthTexture;
		const { width, height } = depth.image;
		if (this.needsHistoryReset()) {
			previousDepth.image.width = width;
			previousDepth.image.height = height;
			previousDepth.format = depth.format;
			previousDepth.type = depth.type;
			previousDepth.needsUpdate = true;
		}
		renderer.copyTextureToTexture(depth, previousDepth);
		this.previousCameraWorldMatrix.value.copy(this.camera.matrixWorld);
		this.previousCameraViewMatrix.value.copy(this.camera.matrixWorldInverse);
		this.previousCameraProjectionMatrix.value.copy(this.camera.projectionMatrix);
		this.previousCameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse);
	}
	/**
	* Frees internal resources. This method should be called
	* when the reprojection is no longer required.
	*/
	dispose() {
		this._previousDepthRenderTarget.dispose();
	}
};
// node_modules/three/examples/jsm/tsl/display/TAAUNode.js
var _quadMesh = /*@__PURE__*/ new QuadMesh();
var _size = /*@__PURE__*/ new Vector2();
var _jitterMatrix = /*@__PURE__*/ new Matrix4();
var _rendererState;
/**
* A special node that performs Temporal Anti-Aliasing Upscaling (TAAU).
*
* Like TRAA, the node accumulates jittered samples over multiple frames and
* reprojects history with motion vectors. Unlike TRAA, the input buffers
* (beauty, depth, velocity) are expected to be rendered at a lower resolution
* than the renderer's drawing buffer — typically by lowering the upstream
* pass's resolution via {@link PassNode#setResolutionScale} — and the resolve
* pass reconstructs an output-resolution image using a 9-tap Lanczos2
* filter over the jittered input samples. The result
* is an alternative to FSR2/3 that does anti-aliasing and upscaling in a
* single pass.
*
* References:
* - Karis, "High Quality Temporal Supersampling", SIGGRAPH 2014, {@link https://advances.realtimerendering.com/s2014/}
* - Riley/Arcila, FidelityFX Super Resolution 2, GDC 2022, {@link https://gpuopen.com/download/GDC_FidelityFX_Super_Resolution_2_0.pdf}
*
* Note: MSAA must be disabled when TAAU is in use.
*
* @augments Node
* @three_import import { taau } from 'three/addons/tsl/display/TAAUNode.js';
*/
var TAAUNode = class extends Node {
	static get type() {
		return "TAAUNode";
	}
	/**
	* Constructs a new TAAU node.
	*
	* @param {TextureNode} beautyNode - The texture node that represents the input of the effect.
	* @param {TextureNode} depthNode - A node that represents the scene's depth.
	* @param {TextureNode} velocityNode - A node that represents the scene's velocity.
	* @param {Camera} camera - The camera the scene is rendered with.
	*/
	constructor(beautyNode, depthNode, velocityNode, camera) {
		super("vec4");
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isTAAUNode = true;
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders
		* its effect once per frame in `updateBefore()`.
		*
		* @type {string}
		* @default 'frame'
		*/
		this.updateBeforeType = NodeUpdateType.FRAME;
		/**
		* The texture node that represents the input of the effect.
		*
		* @type {TextureNode}
		*/
		this.beautyNode = beautyNode;
		/**
		* A node that represents the scene's depth.
		*
		* @type {TextureNode}
		*/
		this.depthNode = depthNode;
		/**
		* A node that represents the scene's velocity.
		*
		* @type {TextureNode}
		*/
		this.velocityNode = velocityNode;
		/**
		* The camera the scene is rendered with.
		*
		* @type {Camera}
		*/
		this.camera = camera;
		/**
		* When the difference between the current and previous depth goes above this threshold,
		* the history is considered invalid.
		*
		* @type {number}
		* @default 0.0005
		*/
		this.depthThreshold = 5e-4;
		/**
		* The depth difference within the 3×3 neighborhood to consider a pixel as an edge.
		*
		* @type {number}
		* @default 0.001
		*/
		this.edgeDepthDiff = .001;
		/**
		* The history becomes invalid as the pixel length of the velocity approaches this value.
		*
		* @type {number}
		* @default 128
		*/
		this.maxVelocityLength = 128;
		/**
		* Baseline weight applied to the current frame in the resolve. Lower
		* values produce smoother results with longer accumulation but slower
		* convergence on disoccluded regions; the motion factor is added on
		* top, so fast-moving pixels still respond quickly.
		*
		* @type {number}
		* @default 0.025
		*/
		this.currentFrameWeight = .025;
		/**
		* The jitter index selects the current camera offset value.
		*
		* @private
		* @type {number}
		* @default 0
		*/
		this._jitterIndex = 0;
		/**
		* A uniform node holding the current jitter offset in input-pixel
		* units. The shader needs this to know where each input sample was
		* actually rendered when computing per-tap reconstruction weights.
		*
		* @private
		* @type {UniformNode<vec2>}
		*/
		this._jitterOffset = uniform(new Vector2());
		/**
		* The render target that represents the history of frame data.
		* Sized to the renderer's drawing buffer (the output resolution).
		*
		* @private
		* @type {?RenderTarget}
		*/
		this._historyRenderTarget = new RenderTarget(1, 1, {
			depthBuffer: false,
			type: HalfFloatType
		});
		this._historyRenderTarget.texture.name = "TAAU / History";
		/**
		* The render target for the resolve. Sized to the renderer's drawing
		* buffer (the output resolution).
		*
		* @private
		* @type {?RenderTarget}
		*/
		this._resolveRenderTarget = new RenderTarget(1, 1, {
			depthBuffer: false,
			type: HalfFloatType
		});
		this._resolveRenderTarget.texture.name = "TAAU / Resolve";
		/**
		* Material used for the resolve step.
		*
		* @private
		* @type {NodeMaterial}
		*/
		this._resolveMaterial = new NodeMaterial();
		this._resolveMaterial.name = "TAAU.resolve";
		/**
		* Material used to seed the history render target on resize. It
		* performs a bilinear upscale of the current beauty buffer into the
		* output-sized history target so that the first frames after a
		* resize do not fade in from black.
		*
		* @private
		* @type {NodeMaterial}
		*/
		this._seedMaterial = new NodeMaterial();
		this._seedMaterial.name = "TAAU.seed";
		/**
		* The result of the effect is represented as a separate texture node.
		*
		* @private
		* @type {PassTextureNode}
		*/
		this._textureNode = passTexture(this, this._resolveRenderTarget.texture);
		/**
		* Used to save the original/unjittered projection matrix.
		*
		* @private
		* @type {Matrix4}
		*/
		this._originalProjectionMatrix = new Matrix4();
		/**
		* Whether the jitter is currently applied to the camera.
		*
		* @private
		* @type {boolean}
		* @default false
		*/
		this._viewOffsetEnabled = false;
		/**
		* A uniform node holding the camera's near and far.
		*
		* @private
		* @type {UniformNode<vec2>}
		*/
		this._cameraNearFar = uniform(new Vector2());
		/**
		* A texture node for the history.
		*
		* @private
		* @type {TextureNode}
		*/
		this._historyTextureNode = texture(this._historyRenderTarget.texture);
		/**
		* Maps the current frame to the previous one.
		*
		* @private
		* @type {Reprojection}
		*/
		this._reprojection = new Reprojection(depthNode, velocityNode, camera);
		this._reprojection.previousDepthNode.value.name = "TAAU / Previous Depth";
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
	* Sets the output size of the effect (history and resolve targets). The
	* previous-depth texture is sized independently in `updateBefore()` to
	* track the scene's current depth texture.
	*
	* @param {number} outputWidth - The output width (drawing buffer width).
	* @param {number} outputHeight - The output height (drawing buffer height).
	*/
	setSize(outputWidth, outputHeight) {
		this._historyRenderTarget.setSize(outputWidth, outputHeight);
		this._resolveRenderTarget.setSize(outputWidth, outputHeight);
	}
	/**
	* Applies the TAAU's current jitter to the projection matrix of the
	* scene's camera. The jitter is shrunk to one *output* pixel (rather than one
	* input pixel) so that the halton sequence gradually fills the output
	* sub-pixel grid over multiple frames.
	*
	* @param {number} inputWidth - The width of the input buffers the camera renders into.
	* @param {number} inputHeight - The height of the input buffers the camera renders into.
	*/
	setViewOffset(inputWidth, inputHeight) {
		this._originalProjectionMatrix.copy(this.camera.projectionMatrix);
		this._viewOffsetEnabled = true;
		velocity.setProjectionMatrix(this._originalProjectionMatrix);
		const haltonOffset = _haltonOffsets[this._jitterIndex];
		const jitterX = haltonOffset[0] - .5;
		const jitterY = haltonOffset[1] - .5;
		this._jitterOffset.value.set(jitterX, jitterY);
		this.camera.projectionMatrix.premultiply(_jitterMatrix.makeTranslation(-2 * jitterX / inputWidth, 2 * jitterY / inputHeight, 0));
		this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
	}
	/**
	* Restores the original projection matrix of the scene's camera.
	*/
	clearViewOffset() {
		if (this._viewOffsetEnabled === false) return;
		this._viewOffsetEnabled = false;
		this.camera.projectionMatrix.copy(this._originalProjectionMatrix);
		this.camera.projectionMatrixInverse.copy(this._originalProjectionMatrix).invert();
		velocity.setProjectionMatrix(null);
		this._jitterIndex++;
		this._jitterIndex = this._jitterIndex % _haltonOffsets.length;
	}
	/**
	* This method is used to render the effect once per frame.
	*
	* @param {NodeFrame} frame - The current node frame.
	*/
	updateBefore(frame) {
		const { renderer } = frame;
		this._cameraNearFar.value.set(this.camera.near, this.camera.far);
		const drawingBufferSize = renderer.getDrawingBufferSize(_size);
		const outputWidth = drawingBufferSize.width;
		const outputHeight = drawingBufferSize.height;
		_rendererState = RendererUtils.resetRendererState(renderer, _rendererState);
		const needsRestart = this._reprojection.needsHistoryReset() || this._historyRenderTarget.width !== outputWidth || this._historyRenderTarget.height !== outputHeight;
		this.setSize(outputWidth, outputHeight);
		const historyRenderTarget = this._historyRenderTarget;
		this._historyRenderTarget = this._resolveRenderTarget;
		this._resolveRenderTarget = historyRenderTarget;
		this._historyTextureNode.value = this._historyRenderTarget.texture;
		this._textureNode.value = this._resolveRenderTarget.texture;
		if (needsRestart === true) {
			renderer.setRenderTarget(this._historyRenderTarget);
			_quadMesh.material = this._seedMaterial;
			_quadMesh.name = "TAAU / Seed";
			_quadMesh.render(renderer);
			renderer.setRenderTarget(null);
		}
		renderer.setRenderTarget(this._resolveRenderTarget);
		_quadMesh.material = this._resolveMaterial;
		_quadMesh.name = "TAAU";
		_quadMesh.render(renderer);
		renderer.setRenderTarget(null);
		this._reprojection.update(renderer);
		RendererUtils.restoreRendererState(renderer, _rendererState);
	}
	/**
	* This method is used to setup the effect's render targets and TSL code.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {PassTextureNode}
	*/
	setup(builder) {
		this.depthNode.build(builder);
		this.velocityNode.build(builder);
		this.beautyNode.build(builder);
		if (builder.renderPipeline && !builder.context.renderPipelineState.viewOffsetOwner) {
			builder.context.renderPipelineState.viewOffsetOwner = this;
			OnBeforeRenderPipeline(() => {
				const beautyRenderTarget = this.beautyNode.isRTTNode ? this.beautyNode.renderTarget : this.beautyNode.passNode.renderTarget;
				const inputWidth = beautyRenderTarget.texture.width;
				const inputHeight = beautyRenderTarget.texture.height;
				this.setViewOffset(inputWidth, inputHeight);
			});
			OnAfterRenderPipeline(() => {
				this.clearViewOffset();
			});
		}
		const historyNode = this._historyTextureNode;
		const resolve = Fn(() => {
			const uvNode = uv$1();
			const inputSize = this.beautyNode.size();
			const inputSizeF = vec2(inputSize);
			const pIn = uvNode.mul(inputSizeF);
			const closestTapF = pIn.sub(vec2(.5).add(this._jitterOffset)).round();
			const closestTap = ivec2(closestTapF);
			const currentDepth = sampleCurrentDepth(this.depthNode, closestTapF, this._cameraNearFar);
			const closestDepth = currentDepth.get("closestDepth");
			const closestPositionTexel = currentDepth.get("closestPositionTexel");
			const farthestDepth = currentDepth.get("farthestDepth");
			const historyUV = this._reprojection.getHistoryUV(uvNode, closestPositionTexel).toConst();
			const previousDepth = this._reprojection.getPreviousDepth(historyUV, this._cameraNearFar);
			const isValidUV = historyUV.greaterThanEqual(0).all().and(historyUV.lessThanEqual(1).all());
			const isEdge = farthestDepth.sub(closestDepth).greaterThan(this.edgeDepthDiff);
			const isDisocclusion = closestDepth.sub(previousDepth).greaterThan(this.depthThreshold);
			const hasValidHistory = isValidUV.and(isEdge.or(isDisocclusion.not()));
			let centerColor, sampleMin, sampleMax;
			const sumColor = vec4(0).toVar();
			const sumWeight = float(0).toVar();
			const moment1 = vec4(0).toVar();
			const moment2 = vec4(0).toVar();
			const kernelScale = hasValidHistory.select(vec2(historyNode.size()).div(inputSizeF).min(1.99), vec2(1)).toConst();
			const offsets = [
				[0, 0],
				[-1, -1],
				[0, -1],
				[1, -1],
				[-1, 0],
				[1, 0],
				[-1, 1],
				[0, 1],
				[1, 1]
			];
			for (const [x, y] of offsets) {
				const tap = closestTap.add(ivec2(x, y));
				const tapCenter = vec2(tap).add(vec2(.5).add(this._jitterOffset));
				const delta = pIn.sub(tapCenter).mul(kernelScale);
				const d2 = delta.dot(delta);
				const taper = d2.mul(.25).oneMinus().max(0);
				const w = d2.oneMinus().mul(taper.pow2()).mul(taper);
				const c = safeHalfFloat(this.beautyNode.load(tap.clamp(ivec2(0), ivec2(inputSize).sub(1))));
				if (x === 0 && y === 0) {
					centerColor = c;
					sampleMin = c;
					sampleMax = c;
				} else {
					sampleMin = sampleMin.min(c);
					sampleMax = sampleMax.max(c);
				}
				sumColor.addAssign(c.mul(w));
				sumWeight.addAssign(w);
				moment1.addAssign(c);
				moment2.addAssign(c.pow2());
			}
			const hasCoverage = sumWeight.greaterThan(1e-5);
			const filtered = sumColor.div(sumWeight.max(1e-5)).clamp(sampleMin, sampleMax);
			const currentColor = hasCoverage.select(filtered, centerColor);
			const N = float(offsets.length);
			const mean = moment1.div(N);
			const motionFactor = uvNode.sub(historyUV).mul(inputSizeF).length().div(this.maxVelocityLength).saturate();
			const varianceGamma = mix(.5, 1, motionFactor.oneMinus().pow2());
			const variance = moment2.div(N).sub(mean.pow2()).max(0).sqrt().mul(varianceGamma);
			const minColor = mean.sub(variance);
			const maxColor = mean.add(variance);
			const historyColor = safeHalfFloat(historyNode.sample(historyUV));
			const clippedHistoryColor = clipAABB(mean.clamp(minColor, maxColor), historyColor, minColor, maxColor);
			const currentLuma = luminance(currentColor.rgb);
			const meanLuma = luminance(mean.rgb).toConst();
			const thinFeature = currentLuma.sub(meanLuma).abs().div(meanLuma).smoothstep(0, .2);
			const isDepthChanged = closestDepth.sub(previousDepth).abs().greaterThan(this.depthThreshold);
			const lock = isValidUV.and(isDepthChanged.not()).select(thinFeature, float(0));
			const lockedHistoryColor = mix(clippedHistoryColor, historyColor, lock);
			const currentWeight = hasCoverage.select(sumWeight.mul(kernelScale.x.mul(kernelScale.y)), 0).mul(this.currentFrameWeight).toVar();
			currentWeight.assign(hasValidHistory.select(currentWeight.add(motionFactor).saturate(), 1));
			return flickerReduction(currentColor, lockedHistoryColor, currentWeight);
		});
		const sharedContext = context(builder.getSharedContext());
		this._resolveMaterial.contextNode = sharedContext;
		this._resolveMaterial.fragmentNode = resolve();
		this._seedMaterial.contextNode = sharedContext;
		this._seedMaterial.fragmentNode = this.beautyNode.sample(uv$1());
		return this._textureNode;
	}
	/**
	* Frees internal resources. This method should be called
	* when the effect is no longer required.
	*/
	dispose() {
		super.dispose();
		this._historyRenderTarget.dispose();
		this._resolveRenderTarget.dispose();
		this._reprojection.dispose();
		this._resolveMaterial.dispose();
		this._seedMaterial.dispose();
	}
};
var _haltonOffsets = /*@__PURE__*/ haltonSequence(2, 3, 32);
/**
* TSL function for creating a TAAU node for Temporal Anti-Aliasing Upscaling.
*
* @tsl
* @function
* @param {TextureNode} beautyNode - The texture node that represents the input of the effect.
* @param {TextureNode} depthNode - A node that represents the scene's depth.
* @param {TextureNode} velocityNode - A node that represents the scene's velocity.
* @param {Camera} camera - The camera the scene is rendered with.
* @returns {TAAUNode}
*/
var taau = (beautyNode, depthNode, velocityNode, camera) => new TAAUNode(convertToTexture(beautyNode), depthNode, velocityNode, camera);
export { TAAUNode as default, taau };
