import { $c as mix, Fd as premultiplyAlpha, Ft as NodeUpdateType, Gm as vec3, Im as unpremultiplyAlpha, Km as vec4, Ot as Node, Q as Fn, Qc as min, Rm as uv$1, Wm as vec2, Wp as texture, Xu as outputStruct, bm as uniform, da as context, gd as passTexture, gu as nodeObject, ip as step, jt as NodeMaterial, ma as convertToTexture, qc as max, qf as smoothstep, un as QuadMesh, xm as uniformArray, yn as RendererUtils, yt as Loop } from "./three.nodes-83EPDMqo.js";
import { Is as Vector2, Mn as HalfFloatType, hc as warnOnce, oo as RedFormat, uo as RenderTarget } from "./three.core-DWSKwSa4.js";
import "./three_webgpu.js";
// node_modules/three/examples/jsm/tsl/display/GaussianBlurNode.js
var _quadMesh$1 = /*@__PURE__*/ new QuadMesh();
var _rendererState$1;
/**
* Post processing node for creating a gaussian blur effect.
*
* @augments Node
* @three_import import { gaussianBlur, premultipliedGaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
*/
var GaussianBlurNode = class extends Node {
	static get type() {
		return "GaussianBlurNode";
	}
	/**
	* Constructs a new gaussian blur node.
	*
	* @param {TextureNode} textureNode - The texture node that represents the input of the effect.
	* @param {Node<vec2|float>} directionNode - Defines the direction and radius of the blur.
	* @param {number} sigma - Controls the kernel of the blur filter. Higher values mean a wider blur radius.
	* @param {Object} [options={}] - Additional options for the gaussian blur effect.
	* @param {boolean} [options.premultipliedAlpha=false] - Whether to use premultiplied alpha for the blur effect.
	* @param {number} [options.resolutionScale=1] - The resolution of the effect. 0.5 means half the resolution of the texture node.
	*/
	constructor(textureNode, directionNode = null, sigma = 4, options = {}) {
		super("vec4");
		/**
		* The texture node that represents the input of the effect.
		*
		* @type {TextureNode}
		*/
		this.textureNode = textureNode;
		/**
		* Defines the direction and radius of the blur.
		*
		* @type {Node<vec2|float>}
		*/
		this.directionNode = directionNode;
		/**
		* Controls the kernel of the blur filter. Higher values mean a wider blur radius.
		*
		* @type {number}
		*/
		this.sigma = sigma;
		/**
		* A uniform node holding the inverse resolution value.
		*
		* @private
		* @type {UniformNode<vec2>}
		*/
		this._invSize = uniform(new Vector2());
		/**
		* The render target used for the horizontal pass.
		*
		* @private
		* @type {RenderTarget}
		*/
		this._horizontalRT = new RenderTarget(1, 1, { depthBuffer: false });
		this._horizontalRT.texture.name = "Gaussian Blur / Horizontal";
		/**
		* The render target used for the vertical pass.
		*
		* @private
		* @type {RenderTarget}
		*/
		this._verticalRT = new RenderTarget(1, 1, { depthBuffer: false });
		this._verticalRT.texture.name = "Gaussian Blur / Vertical";
		/**
		* The result of the effect is represented as a separate texture node.
		*
		* @private
		* @type {PassTextureNode}
		*/
		this._textureNode = passTexture(this, this._verticalRT.texture);
		this._textureNode.uvNode = textureNode.uvNode;
		/**
		* The material for the blur pass.
		*
		* @private
		* @type {?NodeMaterial}
		*/
		this._hMaterial = null;
		/**
		* The material for the vertical pass.
		*
		* @private
		* @type {?NodeMaterial}
		*/
		this._vMaterial = null;
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders
		* its effect once per frame in `updateBefore()`.
		*
		* @type {string}
		* @default 'frame'
		*/
		this.updateBeforeType = NodeUpdateType.FRAME;
		/**
		* The resolution scale.
		*
		* @type {number}
		* @default (1)
		*/
		this.resolutionScale = options.resolutionScale || 1;
		/**
		* Whether the effect should use premultiplied alpha or not. Set this to `true`
		* if you are going to blur texture input with transparency.
		*
		* @type {boolean}
		* @default false
		*/
		this.premultipliedAlpha = options.premultipliedAlpha || false;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @default true
		* @readonly
		*/
		this.isGaussianBlurNode = true;
	}
	/**
	* Sets the size of the effect.
	*
	* @param {number} width - The width of the effect.
	* @param {number} height - The height of the effect.
	*/
	setSize(width, height) {
		width = Math.max(Math.round(width * this.resolutionScale), 1);
		height = Math.max(Math.round(height * this.resolutionScale), 1);
		this._invSize.value.set(1 / width, 1 / height);
		this._horizontalRT.setSize(width, height);
		this._verticalRT.setSize(width, height);
	}
	/**
	* This method is used to render the effect once per frame.
	*
	* @param {NodeFrame} frame - The current node frame.
	*/
	updateBefore(frame) {
		const { renderer } = frame;
		_rendererState$1 = RendererUtils.resetRendererState(renderer, _rendererState$1);
		const map = this.textureNode.value;
		_quadMesh$1.material = this._hMaterial;
		this.setSize(map.image.width, map.image.height);
		const textureType = map.type;
		this._horizontalRT.texture.type = textureType;
		this._verticalRT.texture.type = textureType;
		renderer.setRenderTarget(this._horizontalRT);
		_quadMesh$1.name = "Gaussian Blur / Horizontal";
		_quadMesh$1.render(renderer);
		_quadMesh$1.material = this._vMaterial;
		renderer.setRenderTarget(this._verticalRT);
		_quadMesh$1.name = "Gaussian Blur / Vertical";
		_quadMesh$1.render(renderer);
		RendererUtils.restoreRendererState(renderer, _rendererState$1);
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
	* This method is used to setup the effect's TSL code.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {PassTextureNode}
	*/
	setup(builder) {
		const uvNode = uv$1();
		const directionNode = vec2(this.directionNode || 1);
		const blur = Fn(([textureNode, passDirection]) => {
			let sampleTexture, output;
			if (this.premultipliedAlpha) {
				sampleTexture = (uv) => premultiplyAlpha(textureNode.sample(uv));
				output = (color) => unpremultiplyAlpha(color);
			} else {
				sampleTexture = (uv) => textureNode.sample(uv);
				output = (color) => color;
			}
			const kernelSize = 3 + 2 * this.sigma;
			const gaussianCoefficients = this._getCoefficients(kernelSize);
			const uvStep = directionNode.mul(passDirection).mul(this._invSize);
			const diffuseSum = vec4(sampleTexture(uvNode).mul(gaussianCoefficients[0])).toVar();
			const merge = this._canMergeTaps(textureNode.value);
			const taps = this._getTaps(gaussianCoefficients, merge);
			for (const { offset, weight } of taps) {
				const uvOffset = uvStep.mul(offset).toVar();
				const sample1 = sampleTexture(uvNode.add(uvOffset));
				const sample2 = sampleTexture(uvNode.sub(uvOffset));
				diffuseSum.addAssign(sample1.add(sample2).mul(weight));
			}
			return output(diffuseSum);
		});
		const hTextureNode = this.textureNode;
		this._hMaterial = this._hMaterial || new NodeMaterial();
		this._hMaterial.contextNode = context(builder.getSharedContext());
		this._hMaterial.fragmentNode = blur(hTextureNode, vec2(1, 0));
		this._hMaterial.name = "Gaussian_blur_horizontal";
		this._hMaterial.needsUpdate = true;
		const vTextureNode = texture(this._horizontalRT.texture, uv$1());
		this._vMaterial = this._vMaterial || new NodeMaterial();
		this._vMaterial.fragmentNode = blur(vTextureNode, vec2(0, 1));
		this._vMaterial.name = "Gaussian_blur_vertical";
		this._vMaterial.needsUpdate = true;
		const properties = builder.getNodeProperties(this);
		properties.hTextureNode = hTextureNode;
		properties.vTextureNode = vTextureNode;
		return this._textureNode;
	}
	/**
	* Frees internal resources. This method should be called
	* when the effect is no longer required.
	*/
	dispose() {
		this._horizontalRT.dispose();
		this._verticalRT.dispose();
		if (this._hMaterial !== null) {
			this._hMaterial.dispose();
			this._vMaterial.dispose();
			this._hMaterial = null;
			this._vMaterial = null;
		}
		super.dispose();
	}
	/**
	* Computes gaussian coefficients depending on the given kernel radius.
	*
	* @private
	* @param {number} kernelRadius - The kernel radius.
	* @return {Array<number>}
	*/
	_getCoefficients(kernelRadius) {
		const coefficients = [];
		const sigma = kernelRadius / 3;
		let sum = 1;
		coefficients.push(1);
		for (let i = 1; i < kernelRadius; i++) {
			const w = Math.exp(-.5 * i * i / (sigma * sigma));
			coefficients.push(w);
			sum += 2 * w;
		}
		return coefficients.map((c) => c / sum);
	}
	/**
	* Returns whether adjacent taps can be merged into one bilinear fetch when sampling
	* the given texture. Only possible for taps one texel apart and not with premultiplied
	* alpha since lerp runs before multiply.
	*
	* @private
	* @param {Texture} texture - The texture to sample.
	* @return {boolean}
	*/
	_canMergeTaps(texture) {
		return (this.directionNode === null || this.directionNode === 1) && this.resolutionScale === 1 && this.premultipliedAlpha === false && texture.magFilter === 1006 && texture.type !== 1015;
	}
	/**
	* Computes the offsets and weights of the taps on one side of the kernel.
	*
	* @private
	* @param {Array<number>} coefficients - The gaussian coefficients.
	* @param {boolean} merge - Whether to merge adjacent taps or not.
	* @return {Array<Object>}
	*/
	_getTaps(coefficients, merge) {
		const taps = [];
		for (let i = 1; i < coefficients.length; i++) {
			let offset = i;
			let weight = coefficients[i];
			if (merge === true && i + 1 < coefficients.length) {
				const next = coefficients[++i];
				weight += next;
				offset += next / weight;
			}
			taps.push({
				offset,
				weight
			});
		}
		return taps;
	}
	/**
	* The resolution scale.
	*
	* @deprecated
	* @type {Vector2}
	* @default {(1,1)}
	*/
	get resolution() {
		warnOnce("THREE.GaussianBlurNode: The \"resolution\" property has been renamed to \"resolutionScale\" and is now of type `number`.");
		return new Vector2(this.resolutionScale, this.resolutionScale);
	}
	set resolution(value) {
		warnOnce("THREE.GaussianBlurNode: The \"resolution\" property has been renamed to \"resolutionScale\" and is now of type `number`.");
		this.resolutionScale = value.x;
	}
};
/**
* TSL function for creating a gaussian blur node for post processing.
*
* @tsl
* @function
* @param {Node<vec4>} node - The node that represents the input of the effect.
* @param {Node<vec2|float>} directionNode - Defines the direction and radius of the blur.
* @param {number} sigma - Controls the kernel of the blur filter. Higher values mean a wider blur radius.
* @param {Object} [options={}] - Additional options for the gaussian blur effect.
* @param {boolean} [options.premultipliedAlpha=false] - Whether to use premultiplied alpha for the blur effect.
* @param {number} [options.resolutionScale=1] - The resolution of the effect. 0.5 means half the resolution of the texture node.
* @returns {GaussianBlurNode}
*/
var gaussianBlur = (node, directionNode, sigma, options = {}) => new GaussianBlurNode(convertToTexture(node), directionNode, sigma, options);
// node_modules/three/examples/jsm/tsl/display/DepthOfFieldNode.js
var _quadMesh = /*@__PURE__*/ new QuadMesh();
var _rendererState;
/**
* Post processing node for creating depth of field (DOF) effect.
*
* References:
* - {@link https://pixelmischiefblog.wordpress.com/2016/11/25/bokeh-depth-of-field/}
* - {@link https://www.adriancourreges.com/blog/2016/09/09/doom-2016-graphics-study/}
*
* @augments Node
* @three_import import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
*/
var DepthOfFieldNode = class extends Node {
	static get type() {
		return "DepthOfFieldNode";
	}
	/**
	* Constructs a new DOF node.
	*
	* @param {TextureNode} textureNode - The texture node that represents the input of the effect.
	* @param {Node<float>} viewZNode - Represents the viewZ depth values of the scene.
	* @param {Node<float>} focusDistanceNode - Defines the effect's focus which is the distance along the camera's look direction in world units.
	* @param {Node<float>} focalLengthNode - How far an object can be from the focal plane before it goes completely out-of-focus in world units.
	* @param {Node<float>} bokehScaleNode - A unitless value for artistic purposes to adjust the size of the bokeh.
	*/
	constructor(textureNode, viewZNode, focusDistanceNode, focalLengthNode, bokehScaleNode) {
		super("vec4");
		/**
		* The texture node that represents the input of the effect.
		*
		* @type {TextureNode}
		*/
		this.textureNode = textureNode;
		/**
		* Represents the viewZ depth values of the scene.
		*
		* @type {Node<float>}
		*/
		this.viewZNode = viewZNode;
		/**
		* Defines the effect's focus which is the distance along the camera's look direction in world units.
		*
		* @type {Node<float>}
		*/
		this.focusDistanceNode = focusDistanceNode;
		/**
		* How far an object can be from the focal plane before it goes completely out-of-focus in world units.
		*
		* @type {Node<float>}
		*/
		this.focalLengthNode = focalLengthNode;
		/**
		* A unitless value for artistic purposes to adjust the size of the bokeh.
		*
		* @type {Node<float>}
		*/
		this.bokehScaleNode = bokehScaleNode;
		/**
		* The inverse size of the resolution.
		*
		* @private
		* @type {UniformNode<vec2>}
		*/
		this._invSize = uniform(new Vector2());
		/**
		* The render target used for the near and far field.
		*
		* @private
		* @type {RenderTarget}
		*/
		this._CoCRT = new RenderTarget(1, 1, {
			depthBuffer: false,
			type: HalfFloatType,
			format: RedFormat,
			count: 2
		});
		this._CoCRT.textures[0].name = "Depth Of Field / Near Field";
		this._CoCRT.textures[1].name = "Depth Of Field / Far Field";
		/**
		* The render target used for blurring the near field.
		*
		* @private
		* @type {RenderTarget}
		*/
		this._CoCBlurredRT = new RenderTarget(1, 1, {
			depthBuffer: false,
			type: HalfFloatType,
			format: RedFormat
		});
		this._CoCBlurredRT.texture.name = "Depth Of Field / Near Field Blurred";
		/**
		* The render target used for the first blur pass.
		*
		* @private
		* @type {RenderTarget}
		*/
		this._blur64RT = new RenderTarget(1, 1, {
			depthBuffer: false,
			type: HalfFloatType
		});
		this._blur64RT.texture.name = "Depth Of Field / Blur64";
		/**
		* The render target used for the near field's second blur pass.
		*
		* @private
		* @type {RenderTarget}
		*/
		this._blur16NearRT = new RenderTarget(1, 1, {
			depthBuffer: false,
			type: HalfFloatType
		});
		this._blur16NearRT.texture.name = "Depth Of Field / Blur16 / Near";
		/**
		* The render target used for the far field's second blur pass.
		*
		* @private
		* @type {RenderTarget}
		*/
		this._blur16FarRT = new RenderTarget(1, 1, {
			depthBuffer: false,
			type: HalfFloatType
		});
		this._blur16FarRT.texture.name = "Depth Of Field / Blur16 / Far";
		/**
		* The render target used for the composite
		*
		* @private
		* @type {RenderTarget}
		*/
		this._compositeRT = new RenderTarget(1, 1, {
			depthBuffer: false,
			type: HalfFloatType
		});
		this._compositeRT.texture.name = "Depth Of Field / Composite";
		/**
		* The material used for the CoC/near and far fields.
		*
		* @private
		* @type {NodeMaterial}
		*/
		this._CoCMaterial = new NodeMaterial();
		/**
		* The material used for blurring the near field.
		*
		* @private
		* @type {NodeMaterial}
		*/
		this._CoCBlurredMaterial = new NodeMaterial();
		/**
		* The material used for the 64 tap blur.
		*
		* @private
		* @type {NodeMaterial}
		*/
		this._blur64Material = new NodeMaterial();
		/**
		* The material used for the 16 tap blur.
		*
		* @private
		* @type {NodeMaterial}
		*/
		this._blur16Material = new NodeMaterial();
		/**
		* The material used for the final composite.
		*
		* @private
		* @type {NodeMaterial}
		*/
		this._compositeMaterial = new NodeMaterial();
		/**
		* The result of the effect is represented as a separate texture node.
		*
		* @private
		* @type {TextureNode}
		*/
		this._textureNode = texture(this._compositeRT.texture);
		/**
		* The result of the CoC pass as a texture node.
		*
		* @private
		* @type {TextureNode}
		*/
		this._CoCTextureNode = texture(this._CoCRT.texture);
		/**
		* The Gaussian blur node used to blur the near field's circle of confusion.
		*
		* @private
		* @type {GaussianBlurNode}
		*/
		this._CoCBlurNode = gaussianBlur(this._CoCTextureNode, 1, 2);
		/**
		* The result of the blur64 pass as a texture node.
		*
		* @private
		* @type {TextureNode}
		*/
		this._blur64TextureNode = texture(this._blur64RT.texture);
		/**
		* The result of the near field's blur16 pass as a texture node.
		*
		* @private
		* @type {TextureNode}
		*/
		this._blur16NearTextureNode = texture(this._blur16NearRT.texture);
		/**
		* The result of the far field's blur16 pass as a texture node.
		*
		* @private
		* @type {TextureNode}
		*/
		this._blur16FarTextureNode = texture(this._blur16FarRT.texture);
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node updates
		* its internal uniforms once per frame in `updateBefore()`.
		*
		* @type {string}
		* @default 'frame'
		*/
		this.updateBeforeType = NodeUpdateType.FRAME;
	}
	/**
	* Sets the size of the effect.
	*
	* @param {number} width - The width of the effect.
	* @param {number} height - The height of the effect.
	*/
	setSize(width, height) {
		this._invSize.value.set(1 / width, 1 / height);
		this._CoCRT.setSize(width, height);
		this._compositeRT.setSize(width, height);
		const halfResX = Math.round(width / 2);
		const halfResY = Math.round(height / 2);
		this._CoCBlurredRT.setSize(halfResX, halfResY);
		this._blur64RT.setSize(halfResX, halfResY);
		this._blur16NearRT.setSize(halfResX, halfResY);
		this._blur16FarRT.setSize(halfResX, halfResY);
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
	* This method is used to update the effect's uniforms once per frame.
	*
	* @param {NodeFrame} frame - The current node frame.
	*/
	updateBefore(frame) {
		const { renderer } = frame;
		const map = this.textureNode.value;
		this.setSize(map.image.width, map.image.height);
		_rendererState = RendererUtils.resetRendererState(renderer, _rendererState);
		renderer.setClearColor(0, 0);
		_quadMesh.material = this._CoCMaterial;
		renderer.setRenderTarget(this._CoCRT);
		_quadMesh.name = "DOF / CoC";
		_quadMesh.render(renderer);
		this._CoCTextureNode.value = this._CoCRT.textures[0];
		_quadMesh.material = this._CoCBlurredMaterial;
		renderer.setRenderTarget(this._CoCBlurredRT);
		_quadMesh.name = "DOF / CoC Blur";
		_quadMesh.render(renderer);
		this._CoCTextureNode.value = this._CoCBlurredRT.texture;
		_quadMesh.material = this._blur64Material;
		renderer.setRenderTarget(this._blur64RT);
		_quadMesh.name = "DOF / Near / Blur64";
		_quadMesh.render(renderer);
		_quadMesh.material = this._blur16Material;
		renderer.setRenderTarget(this._blur16NearRT);
		_quadMesh.name = "DOF / Near / Blur16";
		_quadMesh.render(renderer);
		this._CoCTextureNode.value = this._CoCRT.textures[1];
		_quadMesh.material = this._blur64Material;
		renderer.setRenderTarget(this._blur64RT);
		_quadMesh.name = "DOF / Far / Blur64";
		_quadMesh.render(renderer);
		_quadMesh.material = this._blur16Material;
		renderer.setRenderTarget(this._blur16FarRT);
		_quadMesh.name = "DOF / Far / Blur16";
		_quadMesh.render(renderer);
		_quadMesh.material = this._compositeMaterial;
		renderer.setRenderTarget(this._compositeRT);
		_quadMesh.name = "DOF / Composite";
		_quadMesh.render(renderer);
		RendererUtils.restoreRendererState(renderer, _rendererState);
	}
	/**
	* This method is used to setup the effect's TSL code.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {ShaderCallNodeInternal}
	*/
	setup(builder) {
		const sharedContext = context(builder.getSharedContext());
		const kernels = this._generateKernels();
		const fields = Fn(() => {
			const signedDist = this.viewZNode.negate().sub(this.focusDistanceNode);
			const CoC = smoothstep(0, this.focalLengthNode, signedDist.abs());
			return vec2(step(signedDist, 0).mul(CoC), step(0, signedDist).mul(CoC));
		})();
		this._CoCMaterial.contextNode = sharedContext;
		this._CoCMaterial.fragmentNode = outputStruct(fields.x, fields.y);
		this._CoCMaterial.needsUpdate = true;
		this._CoCBlurredMaterial.fragmentNode = this._CoCBlurNode;
		this._CoCBlurredMaterial.needsUpdate = true;
		const bokeh64 = uniformArray(kernels.points64);
		const blur64 = Fn(() => {
			const acc = vec3();
			const uvNode = uv$1();
			const CoC = this._CoCTextureNode.sample(uvNode).r;
			const sampleStep = this._invSize.mul(this.bokehScaleNode).mul(CoC);
			Loop(64, ({ i }) => {
				const sUV = uvNode.add(sampleStep.mul(bokeh64.element(i)));
				const tap = this.textureNode.sample(sUV);
				acc.addAssign(tap.rgb);
			});
			acc.divAssign(64);
			return vec4(acc, CoC);
		});
		this._blur64Material.contextNode = sharedContext;
		this._blur64Material.fragmentNode = blur64();
		this._blur64Material.needsUpdate = true;
		const bokeh16 = uniformArray(kernels.points16);
		const blur16 = Fn(() => {
			const uvNode = uv$1();
			const col = this._blur64TextureNode.sample(uvNode).toVar();
			const maxVal = col.rgb;
			const CoC = col.a;
			const sampleStep = this._invSize.mul(this.bokehScaleNode).mul(CoC);
			Loop(16, ({ i }) => {
				const sUV = uvNode.add(sampleStep.mul(bokeh16.element(i)));
				const tap = this._blur64TextureNode.sample(sUV);
				maxVal.assign(max(tap.rgb, maxVal));
			});
			return vec4(maxVal, CoC);
		});
		this._blur16Material.contextNode = sharedContext;
		this._blur16Material.fragmentNode = blur16();
		this._blur16Material.needsUpdate = true;
		const composite = Fn(() => {
			const uvNode = uv$1();
			const near = this._blur16NearTextureNode.sample(uvNode);
			const far = this._blur16FarTextureNode.sample(uvNode);
			const beauty = this.textureNode.sample(uvNode);
			const blendNear = min(near.a, .5).mul(2);
			const blendFar = min(far.a, .5).mul(2);
			const result = vec4(0, 0, 0, 1).toVar();
			result.rgb = mix(beauty.rgb, far.rgb, blendFar);
			result.rgb = mix(result.rgb, near.rgb, blendNear);
			return result;
		});
		this._compositeMaterial.contextNode = sharedContext;
		this._compositeMaterial.fragmentNode = composite();
		this._compositeMaterial.needsUpdate = true;
		const properties = builder.getNodeProperties(this);
		properties.textureNode = this.textureNode;
		return this._textureNode;
	}
	_generateKernels() {
		const GOLDEN_ANGLE = 2.39996323;
		const SAMPLES = 80;
		const points64 = [];
		const points16 = [];
		let idx64 = 0;
		let idx16 = 0;
		for (let i = 0; i < SAMPLES; i++) {
			const theta = i * GOLDEN_ANGLE;
			const r = Math.sqrt(i) / Math.sqrt(SAMPLES);
			const p = new Vector2(r * Math.cos(theta), r * Math.sin(theta));
			if (i % 5 === 0) {
				points16[idx16] = p;
				idx16++;
			} else {
				points64[idx64] = p;
				idx64++;
			}
		}
		return {
			points16,
			points64
		};
	}
	/**
	* Frees internal resources. This method should be called
	* when the effect is no longer required.
	*/
	dispose() {
		super.dispose();
		this._CoCRT.dispose();
		this._CoCBlurredRT.dispose();
		this._blur64RT.dispose();
		this._blur16NearRT.dispose();
		this._blur16FarRT.dispose();
		this._compositeRT.dispose();
		this._CoCMaterial.dispose();
		this._CoCBlurredMaterial.dispose();
		this._blur64Material.dispose();
		this._blur16Material.dispose();
		this._compositeMaterial.dispose();
		this._CoCBlurNode.dispose();
	}
};
/**
* TSL function for creating a depth-of-field effect (DOF) for post processing.
*
* @tsl
* @function
* @param {Node<vec4>} node - The node that represents the input of the effect.
* @param {Node<float>} viewZNode - Represents the viewZ depth values of the scene.
* @param {Node<float> | number} [focusDistance=1] - Defines the effect's focus which is the distance along the camera's look direction in world units.
* @param {Node<float> | number} [focalLength=1] - How far an object can be from the focal plane before it goes completely out-of-focus in world units.
* @param {Node<float> | number} [bokehScale=1] - A unitless value for artistic purposes to adjust the size of the bokeh.
* @returns {DepthOfFieldNode}
*/
var dof = (node, viewZNode, focusDistance = 1, focalLength = 1, bokehScale = 1) => new DepthOfFieldNode(convertToTexture(node), nodeObject(viewZNode), nodeObject(focusDistance), nodeObject(focalLength), nodeObject(bokehScale));
export { DepthOfFieldNode as default, dof };
