import { Is as Vector2, Ls as Vector3, Mn as HalfFloatType, uo as RenderTarget } from "./three.core-DWSKwSa4.js";
import { $c as mix, Ft as NodeUpdateType, Km as vec4, Ot as Node, Q as Fn, Qs as luminance, Rm as uv$1, Wp as texture, bm as uniform, da as context, gd as passTexture, gu as nodeObject, jr as array, jt as NodeMaterial, po as float, qf as smoothstep, un as QuadMesh, us as int, xm as uniformArray, yf as safeHalfFloat, yn as RendererUtils, yr as add, yt as Loop } from "./three.nodes-83EPDMqo.js";
import "./three_webgpu.js";
// node_modules/three/examples/jsm/tsl/display/BloomNode.js
var _quadMesh = /*@__PURE__*/ new QuadMesh();
var _size = /*@__PURE__*/ new Vector2();
var _BlurDirectionX = /*@__PURE__*/ new Vector2(1, 0);
var _BlurDirectionY = /*@__PURE__*/ new Vector2(0, 1);
var _rendererState;
var luminosityHighPass = Fn(({ input, threshold, smoothWidth }) => {
	const color = safeHalfFloat(input).toConst();
	const v = luminance(color.rgb).toConst();
	const alpha = smoothstep(threshold, threshold.add(smoothWidth), v).toConst();
	return mix(vec4(0), color, alpha);
});
/**
* Post processing node for creating a bloom effect.
* ```js
* const renderPipeline = new THREE.RenderPipeline( renderer );
*
* const scenePass = pass( scene, camera );
* const scenePassColor = scenePass.getTextureNode( 'output' );
*
* const bloomPass = bloom( scenePassColor );
*
* renderPipeline.outputNode = scenePassColor.add( bloomPass );
* ```
* By default, the node affects the entire image. For a selective bloom,
* use the `emissive` material property to control which objects should
* contribute to bloom or not. This can be achieved via MRT.
* ```js
* const renderPipeline = new THREE.RenderPipeline( renderer );
*
* const scenePass = pass( scene, camera );
* scenePass.setMRT( mrt( {
* 	output,
* 	emissive
* } ) );
*
* const scenePassColor = scenePass.getTextureNode( 'output' );
* const emissivePass = scenePass.getTextureNode( 'emissive' );
*
* const bloomPass = bloom( emissivePass );
* renderPipeline.outputNode = scenePassColor.add( bloomPass );
* ```
* @augments Node
* @three_import import { bloom } from 'three/addons/tsl/display/BloomNode.js';
*/
var BloomNode = class extends Node {
	static get type() {
		return "BloomNode";
	}
	/**
	* Constructs a new bloom node.
	*
	* @param {Node<vec4>} inputNode - The node that represents the input of the effect.
	* @param {number} [strength=1] - The strength of the bloom.
	* @param {number} [radius=0] - The radius of the bloom.
	* @param {number} [threshold=0] - The luminance threshold limits which bright areas contribute to the bloom effect.
	*/
	constructor(inputNode, strength = 1, radius = 0, threshold = 0) {
		super("vec4");
		/**
		* The node that represents the input of the effect.
		*
		* @type {Node<vec4>}
		*/
		this.inputNode = inputNode;
		/**
		* The strength of the bloom.
		*
		* @type {UniformNode<float>}
		*/
		this.strength = strength.isNode ? strength : uniform(strength);
		/**
		* The radius of the bloom. Must be in the range `[0,1]`.
		*
		* @type {UniformNode<float>}
		*/
		this.radius = radius.isNode ? radius : uniform(radius);
		/**
		* The luminance threshold limits which bright areas contribute to the bloom effect.
		*
		* @type {UniformNode<float>}
		*/
		this.threshold = threshold.isNode ? threshold : uniform(threshold);
		/**
		* Can be used to tweak the extracted luminance from the scene.
		*
		* @type {UniformNode<float>}
		*/
		this.smoothWidth = uniform(.01);
		/**
		* A per-mip tint color for the bloom, applied during the composite pass.
		* Defaults to white (no tint) for each of the mips. Mutate the vectors to
		* colorize the bloom (e.g. for a warm or anamorphic look).
		*
		* @type {Array<Vector3>}
		*/
		this.bloomTintColors = [
			new Vector3(1, 1, 1),
			new Vector3(1, 1, 1),
			new Vector3(1, 1, 1),
			new Vector3(1, 1, 1),
			new Vector3(1, 1, 1)
		];
		/**
		* Scale factor for the internal render targets.
		*
		* @private
		* @type {number}
		* @default 0.5
		*/
		this._resolutionScale = .5;
		/**
		* Can be used to inject a custom high pass filter (e.g., for anamorphic effects).
		*
		* @type {Function}
		*/
		this.highPassFn = luminosityHighPass;
		/**
		* An array that holds the render targets for the horizontal blur passes.
		*
		* @private
		* @type {Array<RenderTarget>}
		*/
		this._renderTargetsHorizontal = [];
		/**
		* An array that holds the render targets for the vertical blur passes.
		*
		* @private
		* @type {Array<RenderTarget>}
		*/
		this._renderTargetsVertical = [];
		/**
		* The number if blur mips.
		*
		* @private
		* @type {number}
		*/
		this._nMips = 5;
		/**
		* The render target for the luminance pass.
		*
		* @private
		* @type {RenderTarget}
		*/
		this._renderTargetBright = new RenderTarget(1, 1, {
			depthBuffer: false,
			type: HalfFloatType
		});
		this._renderTargetBright.texture.name = "Unreal Bloom / Bright";
		this._renderTargetBright.texture.generateMipmaps = false;
		for (let i = 0; i < this._nMips; i++) {
			const renderTargetHorizontal = new RenderTarget(1, 1, {
				depthBuffer: false,
				type: HalfFloatType
			});
			renderTargetHorizontal.texture.name = "Unreal Bloom / Horizontal " + i;
			renderTargetHorizontal.texture.generateMipmaps = false;
			this._renderTargetsHorizontal.push(renderTargetHorizontal);
			const renderTargetVertical = new RenderTarget(1, 1, {
				depthBuffer: false,
				type: HalfFloatType
			});
			renderTargetVertical.texture.name = "Unreal Bloom / Vertical " + i;
			renderTargetVertical.texture.generateMipmaps = false;
			this._renderTargetsVertical.push(renderTargetVertical);
		}
		/**
		* The material for the composite pass.
		*
		* @private
		* @type {?NodeMaterial}
		*/
		this._compositeMaterial = null;
		/**
		* The material for the luminance pass.
		*
		* @private
		* @type {?NodeMaterial}
		*/
		this._highPassFilterMaterial = null;
		/**
		* The materials for the blur pass.
		*
		* @private
		* @type {Array<NodeMaterial>}
		*/
		this._separableBlurMaterials = [];
		/**
		* The result of the luminance pass as a texture node for further processing.
		*
		* @private
		* @type {TextureNode}
		*/
		this._textureNodeBright = texture(this._renderTargetBright.texture);
		/**
		* The result of the first blur pass as a texture node for further processing.
		*
		* @private
		* @type {TextureNode}
		*/
		this._textureNodeBlur0 = texture(this._renderTargetsVertical[0].texture);
		/**
		* The result of the second blur pass as a texture node for further processing.
		*
		* @private
		* @type {TextureNode}
		*/
		this._textureNodeBlur1 = texture(this._renderTargetsVertical[1].texture);
		/**
		* The result of the third blur pass as a texture node for further processing.
		*
		* @private
		* @type {TextureNode}
		*/
		this._textureNodeBlur2 = texture(this._renderTargetsVertical[2].texture);
		/**
		* The result of the fourth blur pass as a texture node for further processing.
		*
		* @private
		* @type {TextureNode}
		*/
		this._textureNodeBlur3 = texture(this._renderTargetsVertical[3].texture);
		/**
		* The result of the fifth blur pass as a texture node for further processing.
		*
		* @private
		* @type {TextureNode}
		*/
		this._textureNodeBlur4 = texture(this._renderTargetsVertical[4].texture);
		/**
		* The result of the effect is represented as a separate texture node.
		*
		* @private
		* @type {PassTextureNode}
		*/
		this._textureOutput = passTexture(this, this._renderTargetsHorizontal[0].texture);
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders
		* its effect once per frame in `updateBefore()`.
		*
		* @type {string}
		* @default 'frame'
		*/
		this.updateBeforeType = NodeUpdateType.FRAME;
	}
	/**
	* Returns the result of the effect as a texture node.
	*
	* @return {PassTextureNode} A texture node that represents the result of the effect.
	*/
	getTextureNode() {
		return this._textureOutput;
	}
	/**
	* Sets the resolution scale for the pass.
	* The resolution scale is a factor that is multiplied with the renderer's width and height.
	*
	* @param {number} resolutionScale - The resolution scale to set. A value of `1` means full resolution.
	* @return {BloomNode} A reference to this node.
	*/
	setResolutionScale(resolutionScale) {
		this._resolutionScale = resolutionScale;
		return this;
	}
	/**
	* Gets the current resolution scale of the pass.
	*
	* @return {number} The current resolution scale. A value of `1` means full resolution.
	*/
	getResolutionScale() {
		return this._resolutionScale;
	}
	/**
	* Sets the size of the effect.
	*
	* @param {number} width - The width of the effect.
	* @param {number} height - The height of the effect.
	*/
	setSize(width, height) {
		let resx = Math.floor(width * this._resolutionScale);
		let resy = Math.floor(height * this._resolutionScale);
		this._renderTargetBright.setSize(resx, resy);
		for (let i = 0; i < this._nMips; i++) {
			this._renderTargetsHorizontal[i].setSize(resx, resy);
			this._renderTargetsVertical[i].setSize(resx, resy);
			this._separableBlurMaterials[i].invSize.value.set(1 / resx, 1 / resy);
			resx = Math.floor(resx / 2);
			resy = Math.floor(resy / 2);
		}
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
		renderer.setRenderTarget(this._renderTargetBright);
		_quadMesh.material = this._highPassFilterMaterial;
		_quadMesh.name = "Bloom / High Pass";
		_quadMesh.render(renderer);
		let inputRenderTarget = this._renderTargetBright;
		for (let i = 0; i < this._nMips; i++) {
			_quadMesh.material = this._separableBlurMaterials[i];
			this._separableBlurMaterials[i].colorTexture.value = inputRenderTarget.texture;
			this._separableBlurMaterials[i].direction.value = _BlurDirectionX;
			renderer.setRenderTarget(this._renderTargetsHorizontal[i]);
			_quadMesh.name = `Bloom / Blur / Mip ${i} / Horizontal`;
			_quadMesh.render(renderer);
			this._separableBlurMaterials[i].colorTexture.value = this._renderTargetsHorizontal[i].texture;
			this._separableBlurMaterials[i].direction.value = _BlurDirectionY;
			renderer.setRenderTarget(this._renderTargetsVertical[i]);
			_quadMesh.name = `Bloom / Blur / Mip ${i} / Vertical`;
			_quadMesh.render(renderer);
			inputRenderTarget = this._renderTargetsVertical[i];
		}
		renderer.setRenderTarget(this._renderTargetsHorizontal[0]);
		_quadMesh.material = this._compositeMaterial;
		_quadMesh.name = "Bloom / Composite";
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
		const sharedContext = context(builder.getSharedContext());
		this._highPassFilterMaterial = this._highPassFilterMaterial || new NodeMaterial();
		this._highPassFilterMaterial.contextNode = sharedContext;
		this._highPassFilterMaterial.fragmentNode = this.highPassFn({
			input: this.inputNode,
			threshold: this.threshold,
			smoothWidth: this.smoothWidth
		});
		this._highPassFilterMaterial.name = "Bloom_highPass";
		this._highPassFilterMaterial.needsUpdate = true;
		const kernelSizeArray = [
			6,
			10,
			14,
			18,
			22
		];
		for (let i = 0; i < this._nMips; i++) this._separableBlurMaterials.push(this._getSeparableBlurMaterial(sharedContext, kernelSizeArray[i]));
		const bloomFactors = array([
			1,
			.8,
			.6,
			.4,
			.2
		]);
		const bloomTintColors = uniformArray(this.bloomTintColors);
		const compositePass = Fn(() => {
			const color0 = lerpBloomFactor(bloomFactors.element(0), this.radius).mul(vec4(bloomTintColors.element(0), 1)).mul(this._textureNodeBlur0);
			const color1 = lerpBloomFactor(bloomFactors.element(1), this.radius).mul(vec4(bloomTintColors.element(1), 1)).mul(this._textureNodeBlur1);
			const color2 = lerpBloomFactor(bloomFactors.element(2), this.radius).mul(vec4(bloomTintColors.element(2), 1)).mul(this._textureNodeBlur2);
			const color3 = lerpBloomFactor(bloomFactors.element(3), this.radius).mul(vec4(bloomTintColors.element(3), 1)).mul(this._textureNodeBlur3);
			const color4 = lerpBloomFactor(bloomFactors.element(4), this.radius).mul(vec4(bloomTintColors.element(4), 1)).mul(this._textureNodeBlur4);
			return color0.add(color1).add(color2).add(color3).add(color4).mul(this.strength);
		});
		this._compositeMaterial = this._compositeMaterial || new NodeMaterial();
		this._compositeMaterial.contextNode = sharedContext;
		this._compositeMaterial.fragmentNode = compositePass();
		this._compositeMaterial.name = "Bloom_comp";
		this._compositeMaterial.needsUpdate = true;
		return this._textureOutput;
	}
	/**
	* Frees internal resources. This method should be called
	* when the effect is no longer required.
	*/
	dispose() {
		super.dispose();
		for (let i = 0; i < this._renderTargetsHorizontal.length; i++) this._renderTargetsHorizontal[i].dispose();
		for (let i = 0; i < this._renderTargetsVertical.length; i++) this._renderTargetsVertical[i].dispose();
		this._renderTargetBright.dispose();
		if (this._highPassFilterMaterial !== null) this._highPassFilterMaterial.dispose();
		if (this._compositeMaterial !== null) this._compositeMaterial.dispose();
		for (let i = 0; i < this._separableBlurMaterials.length; i++) this._separableBlurMaterials[i].dispose();
	}
	/**
	* Create a separable blur material for the given kernel radius.
	*
	* @private
	* @param {NodeContext} sharedContext
	* @param {number} kernelRadius - The kernel radius.
	* @return {NodeMaterial}
	*/
	_getSeparableBlurMaterial(sharedContext, kernelRadius) {
		const coefficients = [];
		const sigma = kernelRadius / 3;
		for (let i = 0; i < kernelRadius; i++) coefficients.push(.39894 * Math.exp(-.5 * i * i / (sigma * sigma)) / sigma);
		const centerWeight = coefficients[0];
		const offsets = [];
		const weights = [];
		for (let i = 1; i < kernelRadius; i += 2) {
			const wa = coefficients[i];
			const wb = i + 1 < kernelRadius ? coefficients[i + 1] : 0;
			const w = wa + wb;
			offsets.push((i * wa + (i + 1) * wb) / w);
			weights.push(w);
		}
		const colorTexture = texture(null);
		const gaussianOffsets = array(offsets);
		const gaussianWeights = array(weights);
		const invSize = uniform(new Vector2());
		const direction = uniform(new Vector2(.5, .5));
		const uvNode = uv$1();
		const sampleTexel = (uv) => colorTexture.sample(uv);
		const separableBlurPass = Fn(() => {
			const diffuseSum = sampleTexel(uvNode).rgb.mul(centerWeight).toVar();
			Loop({
				start: int(0),
				end: int(offsets.length),
				type: "int",
				condition: "<"
			}, ({ i }) => {
				const w = gaussianWeights.element(i);
				const uvOffset = direction.mul(invSize).mul(gaussianOffsets.element(i));
				const sample1 = sampleTexel(uvNode.add(uvOffset)).rgb;
				const sample2 = sampleTexel(uvNode.sub(uvOffset)).rgb;
				diffuseSum.addAssign(add(sample1, sample2).mul(w));
			});
			return vec4(diffuseSum, 1);
		});
		const separableBlurMaterial = new NodeMaterial();
		separableBlurMaterial.contextNode = sharedContext;
		separableBlurMaterial.fragmentNode = separableBlurPass();
		separableBlurMaterial.name = "Bloom_separable";
		separableBlurMaterial.needsUpdate = true;
		separableBlurMaterial.colorTexture = colorTexture;
		separableBlurMaterial.direction = direction;
		separableBlurMaterial.invSize = invSize;
		return separableBlurMaterial;
	}
};
var lerpBloomFactor = Fn(({ factor, radius }) => {
	const mirrorFactor = float(1.2).sub(factor);
	return mix(factor, mirrorFactor, radius);
}, {
	factor: "float",
	radius: "float",
	return: "float"
});
/**
* TSL function for creating a bloom effect.
*
* @tsl
* @function
* @param {Node<vec4>} node - The node that represents the input of the effect.
* @param {number} [strength=1] - The strength of the bloom.
* @param {number} [radius=0] - The radius of the bloom.
* @param {number} [threshold=0] - The luminance threshold limits which bright areas contribute to the bloom effect.
* @returns {BloomNode}
*/
var bloom = (node, strength, radius, threshold) => new BloomNode(nodeObject(node), strength, radius, threshold);
export { bloom, BloomNode as default };
