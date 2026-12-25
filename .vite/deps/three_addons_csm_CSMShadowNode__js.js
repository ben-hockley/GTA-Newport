import { I as Box3, Is as Vector2, Kr as MathUtils, Ls as Vector3, Pi as Object3D, Ws as WebGLCoordinateSystem, Yr as Matrix4 } from "./three.core-DWSKwSa4.js";
import { Ed as positionView, En as ShadowBaseNode, Km as vec4, Nf as shadow, Q as Fn, Qc as min, Wm as vec2, at as If, bm as uniform, po as float, qd as reference, sf as renderGroup, th as viewZToOrthographicDepth } from "./three.nodes-83EPDMqo.js";
import "./three_webgpu.js";
// node_modules/three/examples/jsm/csm/CSMFrustum.js
var inverseProjectionMatrix = new Matrix4();
/**
* Represents the frustum of a CSM instance.
*
* @three_import import { CSMFrustum } from 'three/addons/csm/CSMFrustum.js';
*/
var CSMFrustum = class CSMFrustum {
	/**
	* Constructs a new CSM frustum.
	*
	* @param {CSMFrustum~Data} [data] - The CSM data.
	*/
	constructor(data) {
		data = data || {};
		/**
		* The zNear value. This value depends on whether the CSM
		* is used with WebGL or WebGPU. Both API use different
		* conventions for their projection matrices.
		*
		* @type {number}
		*/
		this.zNear = data.webGL === true ? -1 : 0;
		/**
		* The zFar value.
		*
		* @type {number}
		*/
		this.zFar = 1;
		/**
		* An object representing the vertices of the near and
		* far plane in view space.
		*
		* @type {Object}
		*/
		this.vertices = {
			near: [
				new Vector3(),
				new Vector3(),
				new Vector3(),
				new Vector3()
			],
			far: [
				new Vector3(),
				new Vector3(),
				new Vector3(),
				new Vector3()
			]
		};
		if (data.projectionMatrix !== void 0) this.setFromProjectionMatrix(data.projectionMatrix, data.maxFar || 1e4);
		if (data.reversedDepth === true) {
			this.zNear = 1;
			this.zFar = 0;
		}
	}
	/**
	* Setups this CSM frustum from the given projection matrix and max far value.
	*
	* @param {Matrix4} projectionMatrix - The projection matrix, usually of the scene's camera.
	* @param {number} maxFar - The maximum far value.
	* @returns {Object} An object representing the vertices of the near and far plane in view space.
	*/
	setFromProjectionMatrix(projectionMatrix, maxFar) {
		const zNear = this.zNear;
		const zFar = this.zFar;
		const isOrthographic = projectionMatrix.elements[11] === 0;
		inverseProjectionMatrix.copy(projectionMatrix).invert();
		this.vertices.near[0].set(1, 1, zNear);
		this.vertices.near[1].set(1, -1, zNear);
		this.vertices.near[2].set(-1, -1, zNear);
		this.vertices.near[3].set(-1, 1, zNear);
		this.vertices.near.forEach(function(v) {
			v.applyMatrix4(inverseProjectionMatrix);
		});
		this.vertices.far[0].set(1, 1, zFar);
		this.vertices.far[1].set(1, -1, zFar);
		this.vertices.far[2].set(-1, -1, zFar);
		this.vertices.far[3].set(-1, 1, zFar);
		this.vertices.far.forEach(function(v) {
			v.applyMatrix4(inverseProjectionMatrix);
			const absZ = Math.abs(v.z);
			if (isOrthographic) v.z *= Math.min(maxFar / absZ, 1);
			else v.multiplyScalar(Math.min(maxFar / absZ, 1));
		});
		return this.vertices;
	}
	/**
	* Splits the CSM frustum by the given array. The new CSM frustum are pushed into the given
	* target array.
	*
	* @param {Array<number>} breaks - An array of numbers in the range `[0,1]` the defines how the
	* CSM frustum should be split up.
	* @param {Array<CSMFrustum>} target - The target array that holds the new CSM frustums.
	*/
	split(breaks, target) {
		while (breaks.length > target.length) target.push(new CSMFrustum());
		target.length = breaks.length;
		const near = this.vertices.near[0].z;
		const far = this.vertices.far[0].z;
		for (let i = 0; i < breaks.length; i++) {
			const cascade = target[i];
			if (i === 0) for (let j = 0; j < 4; j++) cascade.vertices.near[j].copy(this.vertices.near[j]);
			else {
				const alpha = (breaks[i - 1] * far - near) / (far - near);
				for (let j = 0; j < 4; j++) cascade.vertices.near[j].lerpVectors(this.vertices.near[j], this.vertices.far[j], alpha);
			}
			if (i === breaks.length - 1) for (let j = 0; j < 4; j++) cascade.vertices.far[j].copy(this.vertices.far[j]);
			else {
				const alpha = (breaks[i] * far - near) / (far - near);
				for (let j = 0; j < 4; j++) cascade.vertices.far[j].lerpVectors(this.vertices.near[j], this.vertices.far[j], alpha);
			}
		}
	}
	/**
	* Transforms the given target CSM frustum into the different coordinate system defined by the
	* given camera matrix.
	*
	* @param {Matrix4} cameraMatrix - The matrix that defines the new coordinate system.
	* @param {CSMFrustum} target - The CSM to convert.
	*/
	toSpace(cameraMatrix, target) {
		for (let i = 0; i < 4; i++) {
			target.vertices.near[i].copy(this.vertices.near[i]).applyMatrix4(cameraMatrix);
			target.vertices.far[i].copy(this.vertices.far[i]).applyMatrix4(cameraMatrix);
		}
	}
};
// node_modules/three/examples/jsm/csm/CSMShadowNode.js
var _cameraToLightMatrix = new Matrix4();
var _lightSpaceFrustum = new CSMFrustum();
var _center = new Vector3();
var _bbox = new Box3();
var _uniformArray = [];
var _logArray = [];
var _lightDirection = new Vector3();
var _lightOrientationMatrix = new Matrix4();
var _lightOrientationMatrixInverse = new Matrix4();
var _up = new Vector3(0, 1, 0);
var LwLight = class extends Object3D {
	constructor() {
		super();
		this.target = new Object3D();
	}
};
/**
* An implementation of Cascade Shadow Maps (CSM).
*
* This module can only be used with {@link WebGPURenderer}. When using {@link WebGLRenderer},
* use {@link CSM} instead.
*
* @augments ShadowBaseNode
* @three_import import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
*/
var CSMShadowNode = class extends ShadowBaseNode {
	/**
	* Constructs a new CSM shadow node.
	*
	* @param {DirectionalLight} light - The CSM light.
	* @param {CSMShadowNode~Data} [data={}] - The CSM data.
	*/
	constructor(light, data = {}) {
		super(light);
		/**
		* The scene's camera.
		*
		* @type {?Camera}
		* @default null
		*/
		this.camera = null;
		/**
		* The number of cascades.
		*
		* @type {number}
		* @default 3
		*/
		this.cascades = data.cascades || 3;
		/**
		* The maximum far value.
		*
		* @type {number}
		* @default 100000
		*/
		this.maxFar = data.maxFar || 1e5;
		/**
		* The frustum split mode.
		*
		* @type {('practical'|'uniform'|'logarithmic'|'custom')}
		* @default 'practical'
		*/
		this.mode = data.mode || "practical";
		/**
		* The light margin.
		*
		* @type {number}
		* @default 200
		*/
		this.lightMargin = data.lightMargin || 200;
		/**
		* Custom split callback when using `mode='custom'`.
		*
		* @type {Function}
		*/
		this.customSplitsCallback = data.customSplitsCallback;
		/**
		* Whether to fade between cascades or not.
		*
		* @type {boolean}
		* @default false
		*/
		this.fade = false;
		/**
		* An array of numbers in the range `[0,1]` the defines how the
		* mainCSM frustum should be split up.
		*
		* @type {Array<number>}
		*/
		this.breaks = [];
		this._cascades = [];
		/**
		* The main frustum.
		*
		* @type {?CSMFrustum}
		* @default null
		*/
		this.mainFrustum = null;
		/**
		* An array of frustums representing the cascades.
		*
		* @type {Array<CSMFrustum>}
		*/
		this.frustums = [];
		/**
		* An array of directional lights which cast the shadows for
		* the different cascades. There is one directional light for each
		* cascade.
		*
		* @type {Array<DirectionalLight>}
		*/
		this.lights = [];
		this._shadowNodes = [];
	}
	/**
	* Inits the CSM shadow node.
	*
	* @private
	* @param {NodeBuilder} builder - The node builder.
	*/
	_init({ camera, renderer }) {
		this.camera = camera;
		const data = {
			webGL: renderer.coordinateSystem === WebGLCoordinateSystem,
			reversedDepth: renderer.reversedDepthBuffer
		};
		this.mainFrustum = new CSMFrustum(data);
		for (let i = 0; i < this.cascades; i++) {
			const lwLight = new LwLight();
			lwLight.castShadow = true;
			const lShadow = this.shadow.clone();
			lShadow.bias = lShadow.bias * (i + 1);
			this.lights.push(lwLight);
			lwLight.shadow = lShadow;
			this._shadowNodes.push(shadow(lwLight, lShadow));
			this._cascades.push(new Vector2());
		}
		this.updateFrustums();
	}
	/**
	* Inits the cascades according to the scene's camera and breaks configuration.
	*
	* @private
	*/
	_initCascades() {
		const camera = this.camera;
		camera.updateProjectionMatrix();
		this.mainFrustum.setFromProjectionMatrix(camera.projectionMatrix, this.maxFar);
		this.mainFrustum.split(this.breaks, this.frustums);
	}
	/**
	* Computes the breaks of this CSM instance based on the scene's camera, number of cascades
	* and the selected split mode.
	*
	* @private
	*/
	_getBreaks() {
		const camera = this.camera;
		const far = Math.min(camera.far, this.maxFar);
		this.breaks.length = 0;
		switch (this.mode) {
			case "uniform":
				uniformSplit(this.cascades, camera.near, far, this.breaks);
				break;
			case "logarithmic":
				logarithmicSplit(this.cascades, camera.near, far, this.breaks);
				break;
			case "practical":
				practicalSplit(this.cascades, camera.near, far, .5, this.breaks);
				break;
			case "custom":
				if (this.customSplitsCallback === void 0) console.error("CSM: Custom split scheme callback not defined.");
				this.customSplitsCallback(this.cascades, camera.near, far, this.breaks);
		}
		function uniformSplit(amount, near, far, target) {
			for (let i = 1; i < amount; i++) target.push((near + (far - near) * i / amount) / far);
			target.push(1);
		}
		function logarithmicSplit(amount, near, far, target) {
			for (let i = 1; i < amount; i++) target.push(near * (far / near) ** (i / amount) / far);
			target.push(1);
		}
		function practicalSplit(amount, near, far, lambda, target) {
			_uniformArray.length = 0;
			_logArray.length = 0;
			logarithmicSplit(amount, near, far, _logArray);
			uniformSplit(amount, near, far, _uniformArray);
			for (let i = 1; i < amount; i++) target.push(MathUtils.lerp(_uniformArray[i - 1], _logArray[i - 1], lambda));
			target.push(1);
		}
	}
	/**
	* Sets the light breaks.
	*
	* @private
	*/
	_setLightBreaks() {
		for (let i = 0, l = this.cascades; i < l; i++) {
			const amount = this.breaks[i];
			const prev = this.breaks[i - 1] || 0;
			this._cascades[i].set(prev, amount);
		}
	}
	/**
	* Updates the shadow bounds of this CSM instance.
	*
	* @private
	*/
	_updateShadowBounds() {
		const frustums = this.frustums;
		for (let i = 0; i < frustums.length; i++) {
			const shadowCam = this.lights[i].shadow.camera;
			const frustum = this.frustums[i];
			const nearVerts = frustum.vertices.near;
			const farVerts = frustum.vertices.far;
			const point1 = farVerts[0];
			let point2;
			if (point1.distanceTo(farVerts[2]) > point1.distanceTo(nearVerts[2])) point2 = farVerts[2];
			else point2 = nearVerts[2];
			let squaredBBWidth = point1.distanceTo(point2);
			if (this.fade) {
				const camera = this.camera;
				const far = Math.min(camera.far, this.maxFar);
				const linearDepth = frustum.vertices.far[0].z / (far - camera.near);
				const margin = .25 * Math.pow(linearDepth, 2) * (far - camera.near);
				squaredBBWidth += margin;
			}
			shadowCam.left = -squaredBBWidth / 2;
			shadowCam.right = squaredBBWidth / 2;
			shadowCam.top = squaredBBWidth / 2;
			shadowCam.bottom = -squaredBBWidth / 2;
			shadowCam.updateProjectionMatrix();
		}
	}
	/**
	* Applications must call this method every time they change camera or CSM settings.
	*/
	updateFrustums() {
		if (this.mainFrustum === null) return;
		this._getBreaks();
		this._initCascades();
		this._updateShadowBounds();
		this._setLightBreaks();
	}
	/**
	* Setups the TSL when using fading.
	*
	* @private
	* @return {ShaderCallNodeInternal}
	*/
	_setupFade() {
		const cameraNear = reference("camera.near", "float", this).setGroup(renderGroup);
		const cascades = reference("_cascades", "vec2", this).setGroup(renderGroup).setName("cascades");
		const shadowFar = uniform("float").setGroup(renderGroup).setName("shadowFar").onRenderUpdate(() => Math.min(this.maxFar, this.camera.far));
		const linearDepth = viewZToOrthographicDepth(positionView.z, cameraNear, shadowFar).toVar("linearDepth");
		const lastCascade = this.cascades - 1;
		return Fn((builder) => {
			this.setupShadowPosition(builder);
			const ret = vec4(1, 1, 1, 1).toVar("shadowValue");
			const cascade = vec2().toVar("cascade");
			const cascadeCenter = float().toVar("cascadeCenter");
			const margin = float().toVar("margin");
			const csmX = float().toVar("csmX");
			const csmY = float().toVar("csmY");
			for (let i = 0; i < this.cascades; i++) {
				const isLastCascade = i === lastCascade;
				cascade.assign(cascades.element(i));
				cascadeCenter.assign(cascade.x.add(cascade.y).div(2));
				const closestEdge = linearDepth.lessThan(cascadeCenter).select(cascade.x, cascade.y);
				margin.assign(float(.25).mul(closestEdge.pow(2)));
				csmX.assign(cascade.x.sub(margin.div(2)));
				if (isLastCascade) csmY.assign(cascade.y);
				else csmY.assign(cascade.y.add(margin.div(2)));
				const inRange = linearDepth.greaterThanEqual(csmX).and(linearDepth.lessThanEqual(csmY));
				If(inRange, () => {
					let ratio = min(linearDepth.sub(csmX), csmY.sub(linearDepth)).toVar().div(margin).clamp(0, 1);
					if (i === 0) ratio = linearDepth.greaterThan(cascadeCenter).select(ratio, 1);
					ret.subAssign(this._shadowNodes[i].oneMinus().mul(ratio));
				});
			}
			return ret;
		})();
	}
	/**
	* Setups the TSL when no fading (default).
	*
	* @private
	* @return {ShaderCallNodeInternal}
	*/
	_setupStandard() {
		const cameraNear = reference("camera.near", "float", this).setGroup(renderGroup);
		const cascades = reference("_cascades", "vec2", this).setGroup(renderGroup).setName("cascades");
		const shadowFar = uniform("float").setGroup(renderGroup).setName("shadowFar").onRenderUpdate(() => Math.min(this.maxFar, this.camera.far));
		const linearDepth = viewZToOrthographicDepth(positionView.z, cameraNear, shadowFar).toVar("linearDepth");
		return Fn((builder) => {
			this.setupShadowPosition(builder);
			const ret = vec4(1, 1, 1, 1).toVar("shadowValue");
			const cascade = vec2().toVar("cascade");
			for (let i = 0; i < this.cascades; i++) {
				cascade.assign(cascades.element(i));
				If(linearDepth.greaterThanEqual(cascade.x).and(linearDepth.lessThanEqual(cascade.y)), () => {
					ret.assign(this._shadowNodes[i]);
				});
			}
			return ret;
		})();
	}
	build(builder) {
		builder.addSequentialNode(this);
		return super.build(builder);
	}
	setup(builder) {
		if (this.camera === null) this._init(builder);
		return this.fade === true ? this._setupFade() : this._setupStandard();
	}
	updateBefore() {
		const light = this.light;
		const parent = light.parent;
		const camera = this.camera;
		const frustums = this.frustums;
		for (let i = 0; i < this.lights.length; i++) {
			const lwLight = this.lights[i];
			if (lwLight.parent === null) {
				parent.add(lwLight.target);
				parent.add(lwLight);
			}
		}
		_lightDirection.subVectors(light.target.position, light.position).normalize();
		_lightOrientationMatrix.lookAt(light.position, light.target.position, _up);
		_lightOrientationMatrixInverse.copy(_lightOrientationMatrix).invert();
		for (let i = 0; i < frustums.length; i++) {
			const lwLight = this.lights[i];
			const shadow = lwLight.shadow;
			const shadowCam = shadow.camera;
			const texelWidth = (shadowCam.right - shadowCam.left) / shadow.mapSize.width;
			const texelHeight = (shadowCam.top - shadowCam.bottom) / shadow.mapSize.height;
			_cameraToLightMatrix.multiplyMatrices(_lightOrientationMatrixInverse, camera.matrixWorld);
			frustums[i].toSpace(_cameraToLightMatrix, _lightSpaceFrustum);
			const nearVerts = _lightSpaceFrustum.vertices.near;
			const farVerts = _lightSpaceFrustum.vertices.far;
			_bbox.makeEmpty();
			for (let j = 0; j < 4; j++) {
				_bbox.expandByPoint(nearVerts[j]);
				_bbox.expandByPoint(farVerts[j]);
			}
			_bbox.getCenter(_center);
			_center.z = _bbox.max.z + this.lightMargin;
			_center.x = Math.floor(_center.x / texelWidth) * texelWidth;
			_center.y = Math.floor(_center.y / texelHeight) * texelHeight;
			_center.applyMatrix4(_lightOrientationMatrix);
			lwLight.position.copy(_center);
			lwLight.target.position.copy(_center);
			lwLight.target.position.add(_lightDirection);
			lwLight.updateMatrixWorld();
			lwLight.target.updateMatrixWorld();
		}
	}
	/**
	* Frees the GPU-related resources allocated by this instance. Call this
	* method whenever this instance is no longer used in your app.
	*/
	dispose() {
		for (let i = 0; i < this.lights.length; i++) {
			const light = this.lights[i];
			const parent = light.parent;
			if (parent !== null) {
				parent.remove(light.target);
				parent.remove(light);
			}
		}
		super.dispose();
	}
};
export { CSMShadowNode };
