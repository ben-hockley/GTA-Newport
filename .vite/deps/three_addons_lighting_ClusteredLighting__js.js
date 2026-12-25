import { Is as Vector2, Ls as Vector3, Nt as DataTexture, ba as RGBAFormat, pn as FloatType } from "./three.core-DWSKwSa4.js";
import { Lighting, SpotLightNode } from "./three_webgpu.js";
import { Ed as positionView, Es as ivec2, Ft as NodeUpdateType, Gm as vec3, It as NodeUtils, Km as vec4, Os as ivec4, Q as Fn, Qc as min, Qp as textureLoad, Tf as screenCoordinate, Ua as directPointLight, Xa as dot, Ys as log, Zi as clamp, an as PointLightNode, as as instanceIndex, at as If, bm as uniform, jd as pow, os as instancedArray, po as float, qc as max, qf as smoothstep, sf as renderGroup, us as int, v as Break, vt as LightsNode, yt as Loop } from "./three.nodes-83EPDMqo.js";
// node_modules/three/examples/jsm/tsl/lighting/ClusteredLightsNode.js
var _vector3 = /*@__PURE__*/ new Vector3();
var _direction = /*@__PURE__*/ new Vector3();
var _targetPosition = /*@__PURE__*/ new Vector3();
var _size = /*@__PURE__*/ new Vector2();
var POSITION_ROW = 0;
var COLOR_ROW = 1;
var SPOT_ROW = 2;
var BOUNDS_ROW = 3;
var ROWS = 4;
/**
* A custom version of `LightsNode` implementing Forward+ clustered shading:
* the view frustum is subdivided into a 3D grid of clusters (X × Y screen tiles
* times an exponentially-spaced set of Z depth slices), and each cluster holds
* only the point and spot lights whose bounding spheres intersect it. At shading time each fragment
* looks up its cluster and loops over just that cluster's lights. Unlike 2D tiled
* lighting, clustered shading culls lights that share screen pixels but lie at
* different depths — suitable for 3D scenes with real depth complexity.
*
* @augments LightsNode
* @three_import import { clusteredLights } from 'three/addons/tsl/lighting/ClusteredLightsNode.js';
*/
var ClusteredLightsNode = class extends LightsNode {
	static get type() {
		return "ClusteredLightsNode";
	}
	/**
	* Constructs a new clustered lights node.
	*
	* @param {number} [maxLights=1024] - Maximum number of point and spot lights.
	* @param {number} [tileSize=32] - Screen tile size in pixels (cluster XY size).
	* @param {number} [zSlices=24] - Number of exponential depth slices.
	* @param {number} [maxLightsPerCluster=64] - Per-cluster light-list capacity.
	*/
	constructor(maxLights = 1024, tileSize = 32, zSlices = 24, maxLightsPerCluster = 64) {
		super();
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isClusteredLightsNode = true;
		this.materialLights = [];
		this.clusteredLights = [];
		this.maxLights = maxLights;
		this.tileSize = tileSize;
		this.zSlices = zSlices;
		this.maxLightsPerCluster = maxLightsPerCluster;
		this._chunksPerCluster = Math.ceil(maxLightsPerCluster / 4);
		this._bufferSize = null;
		this._isWebGLBackend = false;
		this._needsRebuild = false;
		this._invocationsPerCluster = 1;
		this._lightIndexes = null;
		this._renderer = null;
		this._screenClusterIndex = null;
		this._compute = null;
		const lightsData = new Float32Array(maxLights * 4 * ROWS);
		this._lightsTexture = new DataTexture(lightsData, maxLights, ROWS, RGBAFormat, FloatType);
		this._zSliceRangesData = new Float32Array(zSlices * 4);
		this._zSliceRangesTexture = new DataTexture(this._zSliceRangesData, zSlices, 1, RGBAFormat, FloatType);
		this._lightViewZ = new Float32Array(maxLights);
		this._lightSortOrder = [];
		this._lightsCount = uniform(0, "int");
		this._cameraNear = uniform(0).setName("clusteredCameraNear").setGroup(renderGroup);
		this._cameraFar = uniform(0).setName("clusteredCameraFar").setGroup(renderGroup);
		this._cameraViewMatrix = uniform("mat4").setName("clusteredCameraViewMatrix").setGroup(renderGroup);
		this._cameraProjectionMatrix = uniform("mat4").setName("clusteredCameraProjectionMatrix").setGroup(renderGroup);
		this._gridDimensions = uniform(new Vector2());
		this.updateBeforeType = NodeUpdateType.RENDER;
	}
	/**
	* Overwrites the default {@link LightsNode#customCacheKey} implementation by
	* including the node identity and resource version into the cache key.
	*
	* @return {number} The custom cache key.
	*/
	customCacheKey() {
		return NodeUtils.hash(this.id, this.version, super.customCacheKey());
	}
	/**
	* Updates the light data and the light ranges of the depth slices.
	*
	* @private
	* @param {Camera} camera - The camera.
	*/
	_updateLightsTexture(camera) {
		const { _lightsTexture: lightsTexture, clusteredLights } = this;
		const data = lightsTexture.image.data;
		const lineSize = lightsTexture.image.width * 4;
		const count = Math.min(clusteredLights.length, this.maxLights);
		this._lightsCount.value = count;
		const viewZ = this._lightViewZ;
		const order = this._lightSortOrder;
		for (let i = 0; i < count; i++) {
			this._getBoundingSphereCenter(clusteredLights[i], _vector3);
			_vector3.applyMatrix4(camera.matrixWorldInverse);
			viewZ[i] = _vector3.z;
			order[i] = i;
		}
		order.length = count;
		order.sort((a, b) => viewZ[a] - viewZ[b]);
		for (let i = 0; i < count; i++) {
			const light = clusteredLights[order[i]];
			const offset = i * 4;
			_vector3.setFromMatrixPosition(light.matrixWorld);
			let rowOffset = lineSize * POSITION_ROW + offset;
			data[rowOffset + 0] = _vector3.x;
			data[rowOffset + 1] = _vector3.y;
			data[rowOffset + 2] = _vector3.z;
			data[rowOffset + 3] = light.distance;
			rowOffset = lineSize * COLOR_ROW + offset;
			data[rowOffset + 0] = light.color.r * light.intensity;
			data[rowOffset + 1] = light.color.g * light.intensity;
			data[rowOffset + 2] = light.color.b * light.intensity;
			data[rowOffset + 3] = light.decay;
			rowOffset = lineSize * SPOT_ROW + offset;
			if (light.isSpotLight === true) {
				const coneCos = Math.cos(light.angle);
				const penumbraCos = Math.cos(light.angle * (1 - light.penumbra));
				const scale = 1 / Math.max(penumbraCos - coneCos, 1e-4);
				this._getSpotDirection(light, _direction).multiplyScalar(scale);
				data[rowOffset + 0] = _direction.x;
				data[rowOffset + 1] = _direction.y;
				data[rowOffset + 2] = _direction.z;
				data[rowOffset + 3] = coneCos * scale;
			} else {
				data[rowOffset + 0] = 0;
				data[rowOffset + 1] = 0;
				data[rowOffset + 2] = 0;
				data[rowOffset + 3] = -1;
			}
			this._getBoundingSphereCenter(light, _vector3);
			rowOffset = lineSize * BOUNDS_ROW + offset;
			data[rowOffset + 0] = _vector3.x;
			data[rowOffset + 1] = _vector3.y;
			data[rowOffset + 2] = _vector3.z;
			data[rowOffset + 3] = this._getBoundingSphereRadius(light);
		}
		lightsTexture.needsUpdate = true;
		const zRanges = this._zSliceRangesData;
		const near = camera.near;
		const far = camera.far;
		const NZ = this.zSlices;
		for (let z = 0; z < NZ; z++) {
			const sliceNear = -(near * Math.pow(far / near, z / NZ));
			const sliceFar = -(near * Math.pow(far / near, (z + 1) / NZ));
			let rangeStart = count;
			let rangeEnd = 0;
			for (let i = 0; i < count; i++) {
				const vz = viewZ[order[i]];
				const r = data[lineSize * BOUNDS_ROW + i * 4 + 3];
				const radius = r >= 0 ? r : far;
				if (vz + radius >= sliceFar && vz - radius <= sliceNear) {
					if (i < rangeStart) rangeStart = i;
					if (i + 1 > rangeEnd) rangeEnd = i + 1;
				}
			}
			if (rangeStart >= count) {
				rangeStart = 0;
				rangeEnd = 0;
			}
			zRanges[z * 4] = rangeStart;
			zRanges[z * 4 + 1] = rangeEnd;
		}
		this._zSliceRangesTexture.needsUpdate = true;
	}
	/**
	* Returns the normalized world-space direction pointing from the spot light's
	* target to the spot light.
	*
	* @private
	* @param {SpotLight} light - The spot light.
	* @param {Vector3} target - The target vector.
	* @return {Vector3} The direction.
	*/
	_getSpotDirection(light, target) {
		_targetPosition.setFromMatrixPosition(light.target.matrixWorld);
		return target.setFromMatrixPosition(light.matrixWorld).sub(_targetPosition).normalize();
	}
	/**
	* Returns the world-space center of the light's bounding sphere. For spot lights,
	* this is the center of the smallest sphere enclosing the cone.
	*
	* @private
	* @param {PointLight|SpotLight} light - The light.
	* @param {Vector3} target - The target vector.
	* @return {Vector3} The bounding sphere center.
	*/
	_getBoundingSphereCenter(light, target) {
		target.setFromMatrixPosition(light.matrixWorld);
		if (light.isSpotLight === true && light.distance > 0) {
			const angle = Math.min(light.angle, Math.PI / 2);
			const offset = angle > Math.PI / 4 ? light.distance * Math.cos(angle) : light.distance / (2 * Math.cos(angle));
			target.addScaledVector(this._getSpotDirection(light, _direction), -offset);
		}
		return target;
	}
	/**
	* Returns the radius of the light's bounding sphere.
	*
	* @private
	* @param {PointLight|SpotLight} light - The light.
	* @return {number} The bounding sphere radius. `-1` if the light has no cutoff distance.
	*/
	_getBoundingSphereRadius(light) {
		if (light.distance <= 0) return -1;
		if (light.isSpotLight === true) {
			const angle = Math.min(light.angle, Math.PI / 2);
			return angle > Math.PI / 4 ? light.distance * Math.sin(angle) : light.distance / (2 * Math.cos(angle));
		}
		return light.distance;
	}
	/**
	* Updates the light data and assigns the lights to the clusters.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	updateBefore(frame) {
		const { renderer, camera } = frame;
		this._initGrid(renderer);
		this._updateLightsTexture(camera);
		this._cameraNear.value = camera.near;
		this._cameraFar.value = camera.far;
		this._cameraViewMatrix.value = camera.matrixWorldInverse;
		this._cameraProjectionMatrix.value = camera.projectionMatrix;
		renderer.compute(this._compute);
	}
	/**
	* Configures this node with an array of lights. Point and spot lights without
	* shadows are clustered (except lights with a `colorNode`, spot lights with a
	* projected `map` and light types with their own light node, like `IESSpotLight`
	* or `ProjectorLight`), all other lights use the default lighting.
	*
	* @param {Array<Light>} lights - An array of lights.
	* @return {ClusteredLightsNode} A reference to this node.
	*/
	setLights(lights) {
		const { clusteredLights, materialLights } = this;
		let materialIndex = 0;
		let clusteredIndex = 0;
		for (const light of lights) if (this._isClusteredLight(light)) clusteredLights[clusteredIndex++] = light;
		else materialLights[materialIndex++] = light;
		materialLights.length = materialIndex;
		clusteredLights.length = clusteredIndex;
		return super.setLights(lights);
	}
	/**
	* Returns `true` if the given light can be clustered.
	*
	* @private
	* @param {Light} light - The light.
	* @return {boolean} Whether the light is clustered or not.
	*/
	_isClusteredLight(light) {
		if (light.castShadow === true || light.colorNode) return false;
		if (light._lightNode === PointLightNode) return true;
		return light._lightNode === SpotLightNode && !light.map;
	}
	/**
	* Returns the lights that are not clustered.
	*
	* @return {Array<Light>} The lights using the default lighting.
	*/
	getBuiltinLights() {
		return this.materialLights;
	}
	/**
	* Returns the light index stored at the given slot of the fragment's cluster.
	*
	* @private
	* @param {number|Node<int>} element - The slot.
	* @return {Node<int>} The 1-based light index. `0` marks the end of the list.
	*/
	_getTile(element) {
		element = int(element);
		const stride = int(4);
		const chunkOffset = element.div(stride);
		const idx = this._screenClusterIndex.mul(int(this._chunksPerCluster)).add(chunkOffset);
		return this._lightIndexes.element(idx).element(element.mod(stride));
	}
	/**
	* Returns the number of lights in the fragment's cluster. Useful for debugging.
	*
	* @param {Node<int>} zSliceNode - The depth slice to inspect. A negative value selects the fragment's own cluster.
	* @return {Node<int>} The light count.
	*/
	getClusterLightCount(zSliceNode) {
		return Fn(([zSliceNode]) => {
			const count = int(0).toVar();
			const debugClusterIndex = this._screenClusterIndex.toVar();
			If(zSliceNode.greaterThanEqual(int(0)), () => {
				const tileSize = int(this.tileSize);
				const screenTile = screenCoordinate.div(tileSize).floor();
				const NX = int(this._gridDimensions.x);
				const NY = int(this._gridDimensions.y);
				debugClusterIndex.assign(int(screenTile.x).add(int(screenTile.y).mul(NX)).add(zSliceNode.mul(NX.mul(NY))));
			});
			Loop(this.maxLightsPerCluster, ({ i }) => {
				const element = int(i);
				const stride = int(4);
				const chunkOffset = element.div(stride);
				const idx = debugClusterIndex.mul(int(this._chunksPerCluster)).add(chunkOffset);
				const lightIndex = this._lightIndexes.element(idx).element(element.mod(stride));
				If(lightIndex.equal(int(0)), () => {
					Break();
				});
				count.addAssign(int(1));
			});
			return count;
		})(zSliceNode);
	}
	/**
	* Returns the shading data of the light at the given index.
	*
	* @private
	* @param {number|Node<int>} index - The light index.
	* @return {Object} The light's view position, distance, color, decay, view-space spot direction and spot offset.
	*/
	_getLightData(index) {
		index = int(index);
		const dataA = textureLoad(this._lightsTexture, ivec2(index, POSITION_ROW));
		const dataB = textureLoad(this._lightsTexture, ivec2(index, COLOR_ROW));
		const dataC = textureLoad(this._lightsTexture, ivec2(index, SPOT_ROW));
		return {
			viewPosition: this._cameraViewMatrix.mul(vec4(dataA.xyz, 1)).xyz,
			distance: dataA.w,
			color: dataB.rgb,
			decay: dataB.w,
			spotDirection: this._cameraViewMatrix.mul(vec4(dataC.xyz, 0)).xyz,
			spotOffset: dataC.w
		};
	}
	/**
	* Returns the culling data of the light at the given index.
	*
	* @private
	* @param {number|Node<int>} index - The light index.
	* @return {Object} The view-space center and the radius of the light's bounding sphere. A negative radius marks an unbounded light.
	*/
	_getLightBounds(index) {
		const data = textureLoad(this._lightsTexture, ivec2(int(index), BOUNDS_ROW));
		return {
			center: this._cameraViewMatrix.mul(vec4(data.xyz, 1)).xyz,
			radius: data.w
		};
	}
	/**
	* Sets up the default lights and the clustered point and spot lights.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @param {Array<LightingNode>} lightNodes - An array of lighting nodes.
	*/
	setupLights(builder, lightNodes) {
		this._initGrid(builder.renderer);
		const lightingModel = builder.context.reflectedLight;
		lightingModel.directDiffuse.toStack();
		lightingModel.directSpecular.toStack();
		super.setupLights(builder, lightNodes);
		Fn(() => {
			Loop(this.maxLightsPerCluster, ({ i }) => {
				const lightIndex = this._getTile(i);
				If(lightIndex.equal(int(0)), () => {
					Break();
				});
				const { color, decay, viewPosition, distance, spotDirection, spotOffset } = this._getLightData(lightIndex.sub(1));
				const lightVector = viewPosition.sub(positionView);
				const spotAttenuation = smoothstep(0, 1, dot(lightVector.normalize(), spotDirection).sub(spotOffset)).toVar();
				const inRange = distance.equal(0).or(dot(lightVector, lightVector).lessThanEqual(distance.mul(distance)));
				If(inRange.and(spotAttenuation.greaterThan(0)), () => {
					builder.lightsNode.setupDirectLight(builder, this, directPointLight({
						color: color.mul(spotAttenuation),
						lightVector,
						cutoffDistance: distance,
						decayExponent: decay
					}));
				});
			});
		}, "void")();
	}
	/**
	* Rounds the given size up to a multiple of the tile size.
	*
	* @private
	* @param {number} value - The size.
	* @return {number} The fitted size.
	*/
	_getBufferFitSize(value) {
		const multiple = this.tileSize;
		return Math.ceil(value / multiple) * multiple;
	}
	/**
	* Sets the size of the cluster grid. Must be called outside of rendering. Not required
	* with {@link ClusteredLighting}, which fits the grid at the beginning of each render.
	*
	* @param {number} width - The drawing buffer width.
	* @param {number} height - The drawing buffer height.
	* @return {ClusteredLightsNode} A reference to this node.
	*/
	setSize(width, height) {
		this._resize(this._getBufferFitSize(width), this._getBufferFitSize(height));
		return this;
	}
	/**
	* Fits the cluster grid to the framebuffer of the render that is about to start. Called by
	* {@link ClusteredLighting} before the render objects of the render are prepared. Since each
	* render depth has its own node, no pending command buffer uses the resources of this node at
	* this point, so a rebuild can free the replaced resources immediately.
	*/
	updateSize() {
		if (this._renderer !== null) this._fitToRenderer(this._renderer);
	}
	/**
	* Creates the cluster grid on first use. While rendering, the grid is never rebuilt: the
	* replaced resources could still be used by a command buffer that was not submitted yet.
	*
	* @private
	* @param {Renderer} renderer - The renderer.
	*/
	_initGrid(renderer) {
		this._renderer = renderer;
		if (this._compute === null) this._fitToRenderer(renderer);
	}
	/**
	* Fits the cluster grid to the framebuffer the renderer is rendering to.
	*
	* @private
	* @param {Renderer} renderer - The renderer.
	*/
	_fitToRenderer(renderer) {
		const renderTarget = renderer.getRenderTarget();
		if (renderTarget !== null) _size.set(renderTarget.width, renderTarget.height);
		else renderer.getDrawingBufferSize(_size);
		const isWebGLBackend = renderer.backend.isWebGLBackend === true;
		if (this._compute !== null && this._isWebGLBackend !== isWebGLBackend) this._needsRebuild = true;
		this._isWebGLBackend = isWebGLBackend;
		this._resize(this._getBufferFitSize(_size.width), this._getBufferFitSize(_size.height));
	}
	/**
	* Resizes the cluster grid. The grid dimensions are uniforms, so resizing only updates
	* them and the compute count; the compute and the storage are rebuilt only when the
	* storage has to grow (or the backend changed).
	*
	* @private
	* @param {number} width - The fitted width.
	* @param {number} height - The fitted height.
	*/
	_resize(width, height) {
		if (this._needsRebuild === false && this._bufferSize !== null && this._bufferSize.width === width && this._bufferSize.height === height) return;
		const NX = Math.floor(width / this.tileSize);
		const NY = Math.floor(height / this.tileSize);
		const clusterCount = NX * NY * this.zSlices;
		const requiredElements = clusterCount * this._chunksPerCluster;
		if (this._needsRebuild === true || this._compute === null || this._lightIndexes.value.array.length / 4 < requiredElements) this._create(clusterCount);
		this._gridDimensions.value.set(NX, NY);
		this._compute.count = clusterCount * this._invocationsPerCluster;
		if (this._bufferSize === null) this._bufferSize = new Vector2();
		this._bufferSize.set(width, height);
	}
	/**
	* Creates the light index storage, the compute node and the fragment cluster lookup.
	* The storage is allocated with headroom so that most resizes do not need a rebuild.
	*
	* @private
	* @param {number} clusterCount - The number of clusters of the current grid.
	*/
	_create(clusterCount) {
		const { tileSize, zSlices, _chunksPerCluster: chunksPerCluster } = this;
		const NZ = zSlices;
		const grid = this._gridDimensions;
		const NX = int(grid.x);
		const NY = int(grid.y);
		const requiredElements = clusterCount * chunksPerCluster;
		const previousElements = this._lightIndexes !== null ? this._lightIndexes.value.array.length / 4 : 0;
		const elements = previousElements === 0 ? Math.ceil(requiredElements * 1.5) : Math.max(requiredElements, previousElements * 2);
		if (this._compute !== null) {
			this.needsUpdate = true;
			this._compute.dispose();
			this._lightIndexes.value.dispose();
		}
		const lightIndexes = instancedArray(new Int32Array(elements * 4), "ivec4").setPBO(true).setName("lightIndexes");
		const getClusterBounds = (clusterIndex) => {
			const invFocalX = float(1).div(this._cameraProjectionMatrix.element(0).element(0));
			const invFocalY = float(1).div(this._cameraProjectionMatrix.element(1).element(1));
			const cx = clusterIndex.mod(NX);
			const cy = clusterIndex.div(NX).mod(NY);
			const cz = clusterIndex.div(NX.mul(NY));
			const ndcXmin = float(cx).mul(2).div(grid.x).sub(1);
			const ndcXmax = float(cx.add(int(1))).mul(2).div(grid.x).sub(1);
			const ndcYmax = float(1).sub(float(cy).mul(2).div(grid.y));
			const ndcYmin = float(1).sub(float(cy.add(int(1))).mul(2).div(grid.y));
			const farOverNear = this._cameraFar.div(this._cameraNear);
			const zNearCluster = this._cameraNear.mul(pow(farOverNear, float(cz).mul(1 / NZ))).negate();
			const zFarCluster = this._cameraNear.mul(pow(farOverNear, float(cz.add(int(1))).mul(1 / NZ))).negate();
			const scaleNearX = zNearCluster.negate().mul(invFocalX);
			const scaleFarX = zFarCluster.negate().mul(invFocalX);
			const scaleNearY = zNearCluster.negate().mul(invFocalY);
			const scaleFarY = zFarCluster.negate().mul(invFocalY);
			const xMinNear = ndcXmin.mul(scaleNearX);
			const xMaxNear = ndcXmax.mul(scaleNearX);
			const xMinFar = ndcXmin.mul(scaleFarX);
			const xMaxFar = ndcXmax.mul(scaleFarX);
			const yMinNear = ndcYmin.mul(scaleNearY);
			const yMaxNear = ndcYmax.mul(scaleNearY);
			const yMinFar = ndcYmin.mul(scaleFarY);
			const yMaxFar = ndcYmax.mul(scaleFarY);
			const aabbMinX = min(xMinNear, xMinFar);
			const aabbMaxX = max(xMaxNear, xMaxFar);
			const aabbMinY = min(yMinNear, yMinFar);
			const aabbMaxY = max(yMaxNear, yMaxFar);
			return {
				cz,
				aabbMin: vec3(aabbMinX, aabbMinY, zFarCluster),
				aabbMax: vec3(aabbMaxX, aabbMaxY, zNearCluster)
			};
		};
		const intersectsCluster = (lightIdx, aabbMin, aabbMax) => {
			const { center, radius } = this._getLightBounds(lightIdx);
			const closest = max(aabbMin, min(center, aabbMax));
			const diff = center.sub(closest);
			const distSq = dot(diff, diff);
			return radius.lessThan(0).or(distSq.lessThanEqual(radius.mul(radius)));
		};
		const chunksPerInvocation = this._isWebGLBackend ? 1 : chunksPerCluster;
		const invocationsPerCluster = chunksPerCluster / chunksPerInvocation;
		this._invocationsPerCluster = invocationsPerCluster;
		const compute = Fn(() => {
			const clusterIndex = int(instanceIndex.div(invocationsPerCluster));
			const firstChunk = int(instanceIndex.mod(invocationsPerCluster)).mul(chunksPerInvocation);
			const firstSlot = firstChunk.mul(4);
			const lastSlot = firstSlot.add(chunksPerInvocation * 4);
			const { cz, aabbMin, aabbMax } = getClusterBounds(clusterIndex);
			const chunks = ivec4(0).toArray(chunksPerInvocation).toVar();
			const index = int(0).toVar();
			const zRange = textureLoad(this._zSliceRangesTexture, ivec2(cz, 0));
			const rangeStart = int(zRange.x);
			const rangeEnd = int(zRange.y);
			Loop(this.maxLights, ({ i }) => {
				const lightIdx = rangeStart.add(i);
				If(index.greaterThanEqual(lastSlot).or(lightIdx.greaterThanEqual(rangeEnd)), () => {
					Break();
				});
				If(intersectsCluster(lightIdx, aabbMin, aabbMax), () => {
					If(index.greaterThanEqual(firstSlot), () => {
						const slot = index.sub(firstSlot);
						chunks.element(slot.div(4)).element(slot.mod(4)).assign(lightIdx.add(int(1)));
					});
					index.addAssign(int(1));
				});
			});
			const firstElement = clusterIndex.mul(chunksPerCluster).add(firstChunk);
			const writeChunks = () => {
				Loop(chunksPerInvocation, ({ i }) => {
					lightIndexes.element(firstElement.add(i)).assign(chunks.element(i));
				});
			};
			if (this._isWebGLBackend === true) If(firstElement.lessThan(int(elements)).and(int(this.id).notEqual(int(-1))), writeChunks);
			else writeChunks();
		})().compute(clusterCount * invocationsPerCluster).setName("Clustered Lighting / Update");
		const screenClusterIndex = Fn(() => {
			const screenTile = screenCoordinate.div(tileSize).floor();
			const viewDepth = positionView.z.negate();
			const invLogFarOverNear = float(1).div(log(this._cameraFar.div(this._cameraNear)));
			const sliceFloat = log(viewDepth.div(this._cameraNear)).mul(invLogFarOverNear).mul(float(NZ));
			const zSlice = clamp(sliceFloat.floor(), float(0), float(NZ - 1));
			return int(screenTile.x).add(int(screenTile.y).mul(NX)).add(int(zSlice).mul(NX.mul(NY)));
		})().toVar();
		this._lightIndexes = lightIndexes;
		this._screenClusterIndex = screenClusterIndex;
		this._compute = compute;
		this._needsRebuild = false;
	}
	/**
	* Frees the GPU resources allocated by this node.
	*/
	dispose() {
		if (this._compute !== null) this._compute.dispose();
		if (this._lightIndexes !== null) this._lightIndexes.value.dispose();
		this._lightsTexture.dispose();
		this._zSliceRangesTexture.dispose();
		super.dispose();
	}
};
// node_modules/three/examples/jsm/lighting/ClusteredLighting.js
/**
* A custom lighting implementation based on Forward+ Clustered Shading that
* overwrites the default lighting system in {@link WebGPURenderer}. Suitable
* for 3D scenes with many point and spot lights and real depth complexity — the view
* frustum is partitioned into a 3D cluster grid so only the lights actually
* reaching each fragment are evaluated.
*
* ```js
* const lighting = new ClusteredLighting();
* renderer.lighting = lighting; // set lighting system
* ```
*
* @augments Lighting
* @three_import import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js';
*/
var ClusteredLighting = class extends Lighting {
	/**
	* Constructs a new clustered lighting system.
	*
	* @param {number} [maxLights=1024] - Maximum number of point and spot lights.
	* @param {number} [tileSize=32] - Screen tile size in pixels (cluster XY size).
	* @param {number} [zSlices=24] - Number of exponential depth slices.
	* @param {number} [maxLightsPerCluster=64] - Per-cluster light-list capacity.
	*/
	constructor(maxLights = 1024, tileSize = 32, zSlices = 24, maxLightsPerCluster = 64) {
		super();
		this.maxLights = maxLights;
		this.tileSize = tileSize;
		this.zSlices = zSlices;
		this.maxLightsPerCluster = maxLightsPerCluster;
		/**
		* The number of renders in progress per scene. A scene rendered inside one of its own
		* renders (e.g. by a reflector) has more than one.
		*
		* @private
		* @type {WeakMap<Scene, number>}
		*/
		this._activeRenders = /* @__PURE__ */ new WeakMap();
		/**
		* The lights nodes of nested renders of the same scene, per scene and depth.
		*
		* @private
		* @type {WeakMap<Scene, Array<ClusteredLightsNode>>}
		*/
		this._nestedNodes = /* @__PURE__ */ new WeakMap();
	}
	/**
	* Creates a new clustered lights node for the given array of lights.
	*
	* This method is called internally by the renderer and must be overwritten by
	* all custom lighting implementations.
	*
	* @param {Array<Light>} lights - The lights.
	* @return {ClusteredLightsNode} The clustered lights node.
	*/
	createNode(lights = []) {
		return new ClusteredLightsNode(this.maxLights, this.tileSize, this.zSlices, this.maxLightsPerCluster).setLights(lights);
	}
	/**
	* Returns the lights node of the given scene for the current render depth of that scene.
	* A scene rendered inside one of its own renders uses another node, so it never modifies
	* the cluster data of the outer render, which has not been submitted yet.
	*
	* @param {Scene} scene - The scene.
	* @return {LightsNode} The lights node.
	*/
	getNode(scene) {
		if (scene.isScene !== true && scene.isGroup !== true) return super.getNode(scene);
		const nestedDepth = (this._activeRenders.get(scene) || 0) - 1;
		if (nestedDepth <= 0) return super.getNode(scene);
		let nodes = this._nestedNodes.get(scene);
		if (nodes === void 0) {
			nodes = [];
			this._nestedNodes.set(scene, nodes);
		}
		let node = nodes[nestedDepth - 1];
		if (node === void 0) {
			node = this.createNode();
			nodes[nestedDepth - 1] = node;
			this._track(node);
		}
		return node;
	}
	/**
	* Saves the lights of the scene's lights node and fits its cluster grid to the framebuffer
	* of the render. This happens before any render object of the render is prepared, and the
	* node of this depth is not used by any pending command buffer, so resources replaced by a
	* rebuild are freed immediately.
	*
	* @param {Scene} scene - The scene.
	*/
	beginRender(scene) {
		if (scene.isScene === true || scene.isGroup === true) this._activeRenders.set(scene, (this._activeRenders.get(scene) || 0) + 1);
		super.beginRender(scene);
		const node = this.getNode(scene);
		if (node.isClusteredLightsNode === true) node.updateSize();
	}
	/**
	* Restores the lights of the scene's lights node.
	*
	* @param {Scene} scene - The scene.
	*/
	finishRender(scene) {
		super.finishRender(scene);
		if (scene.isScene === true || scene.isGroup === true) this._activeRenders.set(scene, this._activeRenders.get(scene) - 1);
	}
};
export { ClusteredLighting };
