import { B as BufferAttribute, Bt as DepthStencilFormat, Dr as LinearFilter, Fo as Sphere, Gi as OrthographicCamera, Is as Vector2, Jo as StaticDrawUsage, Jr as Matrix3, Ks as WebGPUCoordinateSystem, Ls as Vector3, Mn as HalfFloatType, Mt as DataArrayTexture, Nr as LinearSRGBColorSpace, Nt as DataTexture, Pi as Object3D, Q as ClampToEdgeWrapping, Rs as Vector4, Ur as Material, V as BufferGeometry, Vn as InstancedBufferAttribute, Vt as DepthTexture, Ws as WebGLCoordinateSystem, Xi as Plane, Xn as InterleavedBufferAttribute, Yn as InterleavedBuffer, Yr as Matrix4, Zr as Mesh, Zt as DynamicDrawUsage, ac as generateUUID, ba as RGBAFormat, eo as RGFormat, et as Color, fn as Float32BufferAttribute, gn as FramebufferTexture, gt as CubeTexture, hc as warnOnce, jr as LinearMipmapLinearFilter, kr as LinearMipMapLinearFilter, ks as UnsignedInt248Type, lo as RenderObjectRefreshType, mc as warn, nt as ColorManagement, os as Texture, pi as NearestFilter, pn as FloatType, pt as CubeDepthTexture, qr as Matrix2, rc as error, rt as Compatibility, sn as EventDispatcher, uc as log$1, uo as RenderTarget } from "./three.core-DWSKwSa4.js";
// node_modules/three/build/three.nodes.js
/**
* @license
* Copyright 2010-2026 Three.js Authors
* SPDX-License-Identifier: MIT
*/
/**
* Possible shader stages.
*
* @property {string} VERTEX The vertex shader stage.
* @property {string} FRAGMENT The fragment shader stage.
*/
var NodeShaderStage = {
	VERTEX: "vertex",
	FRAGMENT: "fragment"
};
/**
* Update types of a node.
*
* @property {string} NONE The update method is not executed.
* @property {string} FRAME The update method is executed per frame.
* @property {string} RENDER The update method is executed per render. A frame might be produced by multiple render calls so this value allows more detailed updates than FRAME.
* @property {string} OBJECT The update method is executed per {@link Object3D} that uses the node for rendering.
*/
var NodeUpdateType = {
	NONE: "none",
	FRAME: "frame",
	RENDER: "render",
	OBJECT: "object"
};
/**
* Data types of a node.
*
* @property {string} BOOLEAN Boolean type.
* @property {string} INTEGER Integer type.
* @property {string} FLOAT Float type.
* @property {string} VECTOR2 Two-dimensional vector type.
* @property {string} VECTOR3 Three-dimensional vector type.
* @property {string} VECTOR4 Four-dimensional vector type.
* @property {string} MATRIX2 2x2 matrix type.
* @property {string} MATRIX3 3x3 matrix type.
* @property {string} MATRIX4 4x4 matrix type.
*/
var NodeType = {
	BOOLEAN: "bool",
	INTEGER: "int",
	FLOAT: "float",
	VECTOR2: "vec2",
	VECTOR3: "vec3",
	VECTOR4: "vec4",
	MATRIX2: "mat2",
	MATRIX3: "mat3",
	MATRIX4: "mat4"
};
/**
* Access types of a node. These are relevant for compute and storage usage.
*
* @property {string} READ_ONLY Read-only access
* @property {string} WRITE_ONLY Write-only access.
* @property {string} READ_WRITE Read and write access.
*/
var NodeAccess = {
	READ_ONLY: "readOnly",
	WRITE_ONLY: "writeOnly",
	READ_WRITE: "readWrite"
};
var defaultShaderStages = ["fragment", "vertex"];
var defaultBuildStages = [
	"setup",
	"analyze",
	"generate"
];
var shaderStages = [...defaultShaderStages, "compute"];
var vectorComponents = [
	"x",
	"y",
	"z",
	"w"
];
var IGNORED_FILES = [
	/^StackTrace\.js$/,
	/^TSLCore\.js$/,
	/^.*Node\.js$/,
	/^three\.webgpu.*\.js$/
];
/**
* Parses the stack trace and filters out ignored files.
* Returns an array with function name, file, line, and column.
*/
function getFilteredStack(stack) {
	const regex = /(?:at\s+(.+?)\s+\()?(?:(.+?)@)?([^@\s()]+):(\d+):(\d+)/;
	return stack.split("\n").map((line) => {
		const match = line.match(regex);
		if (!match) return null;
		const fn = match[1] || match[2] || "";
		const file = match[3].split("?")[0];
		const lineNum = parseInt(match[4], 10);
		const column = parseInt(match[5], 10);
		return {
			fn,
			file: file.split("/").pop(),
			line: lineNum,
			column
		};
	}).filter((frame) => {
		return frame && !IGNORED_FILES.some((regex) => regex.test(frame.file));
	});
}
/**
* Class representing a stack trace for debugging purposes.
*/
var StackTrace = class {
	/**
	* Creates a StackTrace instance by capturing and filtering the current stack trace.
	*
	* @param {Error|string|null} stackMessage - An optional stack trace to use instead of capturing a new one.
	*/
	constructor(stackMessage = null) {
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isStackTrace = true;
		/**
		* The stack trace.
		*
		* @type {Array<{fn: string, file: string, line: number, column: number}>}
		*/
		this.stack = getFilteredStack(stackMessage ? stackMessage : (/* @__PURE__ */ new Error()).stack);
	}
	/**
	* Returns a formatted location string of the top stack frame.
	*
	* @returns {string} The formatted stack trace message.
	*/
	getLocation() {
		if (this.stack.length === 0) return "[Unknown location]";
		const mainStack = this.stack[0];
		const fn = mainStack.fn;
		return `${fn ? `"${fn}()" at ` : ""}"${mainStack.file}:${mainStack.line}"`;
	}
	/**
	* Returns the full error message including the stack trace.
	*
	* @param {string} message - The error message.
	* @returns {string} The full error message with stack trace.
	*/
	getError(message) {
		if (this.stack.length === 0) return message;
		return `${message}\n${this.stack.map((frame) => {
			const location = `${frame.file}:${frame.line}:${frame.column}`;
			if (frame.fn) return `    at ${frame.fn} (${location})`;
			return `    at ${location}`;
		}).join("\n")}`;
	}
};
function cyrb53(value, seed = 0) {
	let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
	if (Array.isArray(value)) for (let i = 0, val; i < value.length; i++) {
		val = value[i];
		h1 = Math.imul(h1 ^ val, 0x9e3779b1);
		h2 = Math.imul(h2 ^ val, 0x5f356495);
	}
	else for (let i = 0, ch; i < value.length; i++) {
		ch = value.charCodeAt(i);
		h1 = Math.imul(h1 ^ ch, 0x9e3779b1);
		h2 = Math.imul(h2 ^ ch, 0x5f356495);
	}
	h1 = Math.imul(h1 ^ h1 >>> 16, 0x85ebca6b);
	h1 ^= Math.imul(h2 ^ h2 >>> 13, 0xc2b2ae35);
	h2 = Math.imul(h2 ^ h2 >>> 16, 0x85ebca6b);
	h2 ^= Math.imul(h1 ^ h1 >>> 13, 0xc2b2ae35);
	return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
/**
* Computes a hash for the given string.
*
* @private
* @method
* @param {string} str - The string to be hashed.
* @return {number} The hash.
*/
var hashString = (str) => cyrb53(str);
/**
* Computes a hash for the given array.
*
* @private
* @method
* @param {Array<number>} array - The array to be hashed.
* @return {number} The hash.
*/
var hashArray = (array) => cyrb53(array);
/**
* Computes a hash for the given list of parameters.
*
* @private
* @method
* @param {...number} params - A list of parameters.
* @return {number} The hash.
*/
var hash$1 = (...params) => cyrb53(params);
var typeFromLength = /*@__PURE__*/ new Map([
	[1, "float"],
	[2, "vec2"],
	[3, "vec3"],
	[4, "vec4"],
	[9, "mat3"],
	[16, "mat4"]
]);
var dataFromObject = /*@__PURE__*/ new WeakMap();
/**
* Returns the data type for the given the length.
*
* @private
* @method
* @param {number} length - The length.
* @return {string} The data type.
*/
function getTypeFromLength(length) {
	return typeFromLength.get(length);
}
/**
* Returns the typed array for the given data type.
*
* @private
* @method
* @param {string} type - The data type.
* @return {TypedArray} The typed array.
*/
function getTypedArrayFromType(type) {
	if (/[iu]?vec\d/.test(type)) {
		if (type.startsWith("ivec")) return Int32Array;
		if (type.startsWith("uvec")) return Uint32Array;
		return Float32Array;
	}
	if (/mat\d/.test(type)) return Float32Array;
	if (/float/.test(type)) return Float32Array;
	if (/uint/.test(type)) return Uint32Array;
	if (/int/.test(type)) return Int32Array;
	throw new Error(`THREE.NodeUtils: Unsupported type: ${type}`);
}
/**
* Returns the length for the given data type.
*
* @private
* @method
* @param {string} type - The data type.
* @return {number} The length.
*/
function getLengthFromType(type) {
	if (/float|int|uint|bool/.test(type)) return 1;
	if (/vec2/.test(type)) return 2;
	if (/vec3/.test(type)) return 3;
	if (/vec4/.test(type)) return 4;
	if (/mat2/.test(type)) return 4;
	if (/mat3/.test(type)) return 9;
	if (/mat4/.test(type)) return 16;
	error(`TSL: Unsupported type: ${type}`, new StackTrace());
}
/**
* Returns the gpu memory length for the given data type in 4-byte elements.
*
* @private
* @method
* @param {string} type - The data type.
* @return {number} The memory length in 4-byte elements.
*/
function getMemoryLengthFromType(type) {
	if (/float|int|uint|bool/.test(type)) return 1;
	if (/vec2/.test(type)) return 2;
	if (/vec3/.test(type)) return 3;
	if (/vec4/.test(type)) return 4;
	if (/mat2/.test(type)) return 4;
	if (/mat3/.test(type)) return 12;
	if (/mat4/.test(type)) return 16;
	error(`TSL: Unsupported type: ${type}`, new StackTrace());
}
/**
* Returns the alignment requirement for the given data type in 4-byte elements.
*
* @private
* @method
* @param {string} type - The data type.
* @return {number} The alignment requirement in 4-byte elements.
*/
function getAlignmentFromType(type) {
	if (/float|int|uint|bool/.test(type)) return 1;
	if (/vec2/.test(type)) return 2;
	if (/vec3/.test(type)) return 4;
	if (/vec4/.test(type)) return 4;
	if (/mat2/.test(type)) return 2;
	if (/mat3/.test(type)) return 4;
	if (/mat4/.test(type)) return 4;
	error(`TSL: Unsupported type: ${type}`, new StackTrace());
}
/**
* Returns the data type for the given value.
*
* @private
* @method
* @param {any} value - The value.
* @return {?string} The data type.
*/
function getValueType(value) {
	if (value === void 0 || value === null) return null;
	const typeOf = typeof value;
	if (value.isNode === true) return "node";
	else if (typeOf === "number") return "float";
	else if (typeOf === "boolean") return "bool";
	else if (typeOf === "string") return "string";
	else if (typeOf === "function") return "shader";
	else if (value.isVector2 === true) return "vec2";
	else if (value.isVector3 === true) return "vec3";
	else if (value.isVector4 === true) return "vec4";
	else if (value.isMatrix2 === true) return "mat2";
	else if (value.isMatrix3 === true) return "mat3";
	else if (value.isMatrix4 === true) return "mat4";
	else if (value.isColor === true) return "color";
	else if (value instanceof ArrayBuffer) return "ArrayBuffer";
	return null;
}
/**
* Returns the node data type for the given texture.
*
* @private
* @method
* @param {Texture} texture - The texture.
* @return {string} The data type.
*/
function getTextureType(texture) {
	if (texture.isDepthTexture === true) return "float";
	const format = texture.format;
	let length;
	if (format === 1028 || format === 1029 || format === 1026 || format === 1027 || format === 1021) length = 1;
	else if (format === 1030 || format === 1031) length = 2;
	else if (format === 1022 || format === 1032) length = 3;
	else length = 4;
	let componentType;
	if (texture.type === 1014) componentType = "uint";
	else if (texture.type === 1013) componentType = "int";
	else componentType = "float";
	if (length === 1) return componentType;
	let baseType = getTypeFromLength(length);
	if (componentType !== "float") baseType = componentType[0] + baseType;
	return baseType;
}
/**
* Returns the value/object for the given data type and parameters.
*
* @private
* @method
* @param {string} type - The given type.
* @param {...any} params - A parameter list.
* @return {any} The value/object.
*/
function getValueFromType(type, ...params) {
	const last4 = type ? type.slice(-4) : void 0;
	if (params.length === 1) {
		if (last4 === "vec2") params = [params[0], params[0]];
		else if (last4 === "vec3") params = [
			params[0],
			params[0],
			params[0]
		];
		else if (last4 === "vec4") params = [
			params[0],
			params[0],
			params[0],
			params[0]
		];
	}
	if (type === "color") return new Color(...params);
	else if (last4 === "vec2") return new Vector2(...params);
	else if (last4 === "vec3") return new Vector3(...params);
	else if (last4 === "vec4") return new Vector4(...params);
	else if (last4 === "mat2") return new Matrix2(...params);
	else if (last4 === "mat3") return new Matrix3(...params);
	else if (last4 === "mat4") return new Matrix4(...params);
	else if (type === "bool") return params[0] || false;
	else if (type === "float" || type === "int" || type === "uint") return params[0] || 0;
	else if (type === "string") return params[0] || "";
	else if (type === "ArrayBuffer") return base64ToArrayBuffer(params[0]);
	return null;
}
/**
* Returns the value of the given node. If the node contains a constant node,
* the value of the constant node is returned instead. Values that are not
* nodes are returned as they are.
*
* @private
* @method
* @param {any} value - The value or node.
* @return {any} The value.
*/
function getValueFromParameter(value) {
	if (value && value.isNode === true) {
		let v = value.value;
		value.traverse((n) => {
			if (n.isConstNode === true) v = n.value;
		});
		return v;
	}
	return value;
}
/**
* Gets the object data that can be shared between different rendering steps.
*
* @private
* @param {Object} object - The object to get the data for.
* @return {Object} The object data.
*/
function getDataFromObject(object) {
	let data = dataFromObject.get(object);
	if (data === void 0) {
		data = {};
		dataFromObject.set(object, data);
	}
	return data;
}
/**
* Converts the given array buffer to a Base64 string.
*
* @private
* @method
* @param {ArrayBuffer} arrayBuffer - The array buffer.
* @return {string} The Base64 string.
*/
function arrayBufferToBase64(arrayBuffer) {
	let chars = "";
	const array = new Uint8Array(arrayBuffer);
	for (let i = 0; i < array.length; i++) chars += String.fromCharCode(array[i]);
	return btoa(chars);
}
/**
* Merges the given node build contexts into a new context, the data of the source context takes precedence.
* The node overrides of both contexts are merged as well, so the overrides of the target context still
* apply unless the source context overrides the same node.
*
* @private
* @method
* @param {Object} target - The context to merge into, e.g. the outer context.
* @param {Object} source - The context to merge, e.g. the inner context.
* @return {Object} The merged context.
*/
function mergeContext(target, source) {
	const context = {
		...target,
		...source
	};
	if (target.overrideNodes !== void 0 && source.overrideNodes !== void 0 && target.overrideNodes !== source.overrideNodes) context.overrideNodes = new Map([...target.overrideNodes, ...source.overrideNodes]);
	return context;
}
/**
* Converts the given Base64 string to an array buffer.
*
* @private
* @method
* @param {string} base64 - The Base64 string.
* @return {ArrayBuffer} The array buffer.
*/
function base64ToArrayBuffer(base64) {
	return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer;
}
function isArrayAsParameter(params) {
	return params[0] !== void 0 && params[0] !== null && (params[0].isNode || Object.getPrototypeOf(params[0]) !== Object.prototype);
}
var NodeUtils = /*#__PURE__*/ Object.freeze({
	__proto__: null,
	arrayBufferToBase64,
	base64ToArrayBuffer,
	getAlignmentFromType,
	getDataFromObject,
	getLengthFromType,
	getMemoryLengthFromType,
	getTextureType,
	getTypeFromLength,
	getTypedArrayFromType,
	getValueFromParameter,
	getValueFromType,
	getValueType,
	hash: hash$1,
	hashArray,
	hashString,
	isArrayAsParameter,
	mergeContext
});
var _parentBuildStage = {
	analyze: "setup",
	generate: "analyze"
};
var _nodeId = 0;
/**
* Base class for all nodes.
*
* @augments EventDispatcher
*/
var Node = class Node extends EventDispatcher {
	static get type() {
		return "Node";
	}
	/**
	* Constructs a new node.
	*
	* @param {?string} nodeType - The node type.
	*/
	constructor(nodeType = null) {
		super();
		/**
		* The node type. This represents the result type of the node (e.g. `float` or `vec3`).
		*
		* @type {?string}
		* @default null
		*/
		this.nodeType = nodeType;
		/**
		* The update type of the node's {@link Node#update} method. Possible values are listed in {@link NodeUpdateType}.
		*
		* @type {string}
		* @default 'none'
		*/
		this.updateType = NodeUpdateType.NONE;
		/**
		* The update type of the node's {@link Node#updateBefore} method. Possible values are listed in {@link NodeUpdateType}.
		*
		* @type {string}
		* @default 'none'
		*/
		this.updateBeforeType = NodeUpdateType.NONE;
		/**
		* The update type of the node's {@link Node#updateAfter} method. Possible values are listed in {@link NodeUpdateType}.
		*
		* @type {string}
		* @default 'none'
		*/
		this.updateAfterType = NodeUpdateType.NONE;
		/**
		* The version of the node. The version automatically is increased when {@link Node#needsUpdate} is set to `true`.
		*
		* @type {number}
		* @readonly
		* @default 0
		*/
		this.version = 0;
		/**
		* The name of the node.
		*
		* @type {string}
		* @default ''
		*/
		this.name = "";
		/**
		* Whether this node is global or not. This property is relevant for the internal
		* node caching system. All nodes which should be declared just once should
		* set this flag to `true` (a typical example is {@link AttributeNode}).
		*
		* @type {boolean}
		* @default false
		*/
		this.global = false;
		/**
		* Create a list of parents for this node during the build process.
		*
		* @type {boolean}
		* @default false
		*/
		this.parents = false;
		/**
		* Whether this node can be assigned. It is generated as an expression,
		* unless it is assigned, in which case it is declared as a variable where it was created.
		*
		* @type {boolean}
		* @default false
		*/
		this.assignable = false;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isNode = true;
		this._inspectorNode = null;
		/**
		* The cache key of this node.
		*
		* @private
		* @type {?number}
		* @default null
		*/
		this._cacheKey = null;
		/**
		* The UUID of the node.
		*
		* @type {string}
		* @default null
		* @private
		*/
		this._uuid = null;
		/**
		* The cache key's version.
		*
		* @private
		* @type {number}
		* @default 0
		*/
		this._cacheKeyVersion = 0;
		/**
		* The unique ID of the node.
		*
		* @type {number}
		* @readonly
		*/
		this.id = _nodeId++;
		/**
		* The stack trace of the node for debugging purposes.
		*
		* @type {?string}
		* @default null
		*/
		this.stackTrace = null;
		if (Node.captureStackTrace === true) this.stackTrace = new StackTrace();
	}
	/**
	* Whether this node allows caching its result in a temporary variable.
	* Caching is enabled by default. Override this method to disable it.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether temporary caching is allowed.
	*/
	isCacheable() {
		return true;
	}
	/**
	* Whether this node is dead code, e.g. an assignment to a variable that is never read.
	* Dead code is not analyzed, generated nor updated.
	* Nodes are not dead code by default, since they can have side effects.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether this node is dead code.
	*/
	isDeadCode() {
		return false;
	}
	/**
	* Makes this node assignable and adds it to the current stack,
	* so it can be declared where it was created if it is assigned later.
	* Only use it with nodes that are not shared, see {@link Node#assignable}.
	*
	* @return {Node} A reference to this node.
	*/
	toAssignable() {
		this.assignable = true;
		return this.toStack();
	}
	/**
	* Checks if this node is assignable without a forced declaration.
	*
	* @param {NodeBuilder} builder - The node builder.
	* @returns {boolean} Whether this node is assignable without a forced declaration.
	*/
	isAssignable(builder) {
		if (builder.getDataFromNode(this).forceDeclaration === true) return false;
		return this.assignable;
	}
	/**
	* Checks if this node is the target of an assignment.
	*
	* @param {NodeBuilder} builder - The node builder.
	* @returns {boolean} Whether this node is assigned.
	*/
	isAssign(builder) {
		return builder.getDataFromNode(this).assign;
	}
	/**
	* Declares the assignable node before the loops where it is used if it has no stack, and
	* decides if a value that cannot be cached must be evaluated once at its declaration.
	*
	* @private
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Object} data - The node data.
	* @param {Node} [valueNode=this] - The node that defines the value of the assignable node.
	*/
	_updateAssignable(builder, data, valueNode = this) {
		const nodeLoop = builder.context.nodeLoop;
		if (data.stack === void 0 && builder.buildStage === "setup") data.stack = builder.declareBeforeBlock(this);
		else if (this.assignable === true && nodeLoop && builder.buildStage === "analyze") {
			if (valueNode.isCacheable(builder) === false && builder.isDeterministic(valueNode) === false) {
				const declarationIndex = builder.activeStacks.indexOf(data.stack);
				const loopIndex = builder.activeStacks.indexOf(builder.getDataFromNode(nodeLoop).stack);
				if (declarationIndex !== -1 && loopIndex >= declarationIndex) data.forceDeclaration = true;
			}
		}
	}
	/**
	* Whether `build()` declares this assignable node as a variable when it is assigned.
	* Nodes that wrap an assignable value, like {@link VarNode}, declare it themselves.
	*
	* @private
	* @return {boolean} Whether `build()` declares the assignable node.
	*/
	_declaresAssignable() {
		return true;
	}
	/**
	* Declares a variable for this node in the current flow, initialized with the given snippet.
	*
	* @private
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} snippet - The initial value.
	* @param {string} type - The variable type.
	* @param {boolean} readOnly - Whether the variable is read-only.
	* @param {string} property - The node data property that holds the variable.
	* @return {string} The property name of the variable.
	*/
	_declareVariable(builder, snippet, type, readOnly, property) {
		const nodeVar = builder.getVarFromNode(this, null, type, void 0, readOnly, true, property);
		const propertyName = builder.getPropertyName(nodeVar);
		const declarationPrefix = readOnly ? builder.generateLetStatement(nodeVar.type, propertyName, nodeVar.count) : builder.generateVarStatement(nodeVar.type, propertyName, nodeVar.count);
		builder.addLineFlowCode(`${declarationPrefix} = ${snippet}`, this);
		return propertyName;
	}
	/**
	* Whether this assignable node must be declared as a variable, because it is assigned
	* or must be evaluated once at its declaration.
	*
	* @private
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Object} nodeData - The node data.
	* @return {boolean} Whether the assignable node is a variable.
	*/
	_isVariable(builder, nodeData) {
		return (nodeData.assign === true || nodeData.forceDeclaration === true) && this.getNodeType(builder) !== "void";
	}
	/**
	* Generates an assignable node as a variable. The variable is declared the first
	* time it is generated, which is its stack position, and then referenced by name.
	*
	* @private
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Object} nodeData - The node data.
	* @param {?string} output - The output type.
	* @return {string} The generated shader string.
	*/
	_buildVariable(builder, nodeData, output) {
		const nodeType = this.getNodeType(builder);
		const type = builder.getVectorType(nodeType);
		if (nodeData.propertyName === void 0) {
			const snippet = this.generate.length < 2 ? builder.format(this.generate(builder) || "", nodeType, type) : this.generate(builder, type) || "";
			nodeData.propertyName = this._declareVariable(builder, snippet, type, false, "variable");
		}
		return builder.format(nodeData.propertyName, type, output);
	}
	/**
	* Whether the generated value is a variable declared in the scope of the function,
	* so it keeps its value after the block where it was generated, e.g. a {@link VarNode}.
	*
	* @private
	* @return {boolean} Whether the generated value is a variable of the function scope.
	*/
	_isFunctionScope() {
		return false;
	}
	/**
	* A generated value is only visible in the block where it was declared and in its inner blocks.
	* A variable of the function scope is also visible in a later block of the same parent and guard,
	* e.g. a second `if ( c )` of an immutable condition `c`, since that block only runs if its block ran.
	* This method discards the generated value if it is not visible in the current block.
	*
	* @private
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Object} nodeData - The node data.
	*/
	_checkFlowBlock(builder, nodeData) {
		if (nodeData.flowBlock !== void 0) {
			const { guard, parent } = nodeData.flowBlock;
			const isFunctionScope = guard !== void 0 && this._isFunctionScope();
			let flowBlock = builder.flowBlock;
			while (flowBlock !== null && flowBlock !== nodeData.flowBlock) {
				if (isFunctionScope && flowBlock.guard === guard && flowBlock.parent === parent) break;
				flowBlock = flowBlock.parent;
			}
			if (flowBlock === null) {
				nodeData.flowBlock = void 0;
				nodeData.propertyName = void 0;
				nodeData.snippet = void 0;
				nodeData.generated = void 0;
			}
		}
	}
	/**
	* Keeps the block where a value was generated, so it is only reused where it is visible.
	* A global node is a declaration visible in any block, unless it emitted code in this block.
	*
	* @private
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Object} nodeData - The node data.
	* @param {boolean} isCached - Whether the value was generated before.
	* @param {number} flowCodeLength - The length of the flow code before the value was generated.
	*/
	_setFlowBlock(builder, nodeData, isCached, flowCodeLength) {
		const isLocal = this.isGlobal(builder) === false || builder.flow.code.length !== flowCodeLength;
		if (isCached === false && (nodeData.propertyName !== void 0 || nodeData.snippet !== void 0) && isLocal && builder.flowBlock !== null) nodeData.flowBlock = builder.flowBlock;
	}
	/**
	* Set this property to `true` when the node should be regenerated.
	*
	* @type {boolean}
	* @default false
	* @param {boolean} value
	*/
	set needsUpdate(value) {
		if (value === true) this.version++;
	}
	/**
	* The UUID of the node.
	*
	* @type {string}
	* @readonly
	*/
	get uuid() {
		if (this._uuid === null) this._uuid = generateUUID();
		return this._uuid;
	}
	/**
	* The type of the class. The value is usually the constructor name.
	*
	* @type {string}
	* @readonly
	*/
	get type() {
		return this.constructor.type;
	}
	/**
	* Convenient method for defining {@link Node#update}.
	*
	* @param {Function} callback - The update method.
	* @param {string} updateType - The update type.
	* @return {Node} A reference to this node.
	*/
	onUpdate(callback, updateType) {
		this.updateType = updateType;
		this.update = callback.bind(this);
		return this;
	}
	/**
	* Convenient method for defining {@link Node#update}. Similar to {@link Node#onUpdate}, but
	* this method automatically sets the update type to `FRAME`.
	*
	* @param {Function} callback - The update method.
	* @return {Node} A reference to this node.
	*/
	onFrameUpdate(callback) {
		return this.onUpdate(callback, NodeUpdateType.FRAME);
	}
	/**
	* Convenient method for defining {@link Node#update}. Similar to {@link Node#onUpdate}, but
	* this method automatically sets the update type to `RENDER`.
	*
	* @param {Function} callback - The update method.
	* @return {Node} A reference to this node.
	*/
	onRenderUpdate(callback) {
		return this.onUpdate(callback, NodeUpdateType.RENDER);
	}
	/**
	* Convenient method for defining {@link Node#update}. Similar to {@link Node#onUpdate}, but
	* this method automatically sets the update type to `OBJECT`.
	*
	* @param {Function} callback - The update method.
	* @return {Node} A reference to this node.
	*/
	onObjectUpdate(callback) {
		return this.onUpdate(callback, NodeUpdateType.OBJECT);
	}
	/**
	* Convenient method for defining {@link Node#updateReference}.
	*
	* @param {Function} callback - The update method.
	* @return {Node} A reference to this node.
	*/
	onReference(callback) {
		this.updateReference = callback.bind(this);
		return this;
	}
	/**
	* Nodes might refer to other objects like materials. This method allows to dynamically update the reference
	* to such objects based on a given state (e.g. the current node frame or builder).
	*
	* @param {any} state - This method can be invocated in different contexts so `state` can refer to any object type.
	* @return {any} The updated reference.
	*/
	updateReference() {
		return this;
	}
	/**
	* By default this method returns the value of the {@link Node#global} flag. This method
	* can be overwritten in derived classes if an analytical way is required to determine the
	* global cache referring to the current shader-stage.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether this node is global or not.
	*/
	isGlobal() {
		return this.global;
	}
	/**
	* Returns the child nodes of this node.
	*
	* @return {Array<Node>} The child nodes.
	*/
	getChildren() {
		const children = this._getChildren();
		const nodes = [];
		for (let i = 0; i < children.length; i++) nodes.push(children[i].childNode);
		return nodes;
	}
	/**
	* Calling this method dispatches the `dispose` event. This event can be used
	* to register event listeners for clean up tasks.
	*/
	dispose() {
		this.dispatchEvent({ type: "dispose" });
	}
	/**
	* Callback for {@link Node#traverse}.
	*
	* @callback traverseCallback
	* @param {Node} node - The current node.
	*/
	/**
	* Can be used to traverse through the node's hierarchy.
	*
	* @param {traverseCallback} callback - A callback that is executed per node.
	* @param {Set<Node>} [visited=new Set()] - The nodes already visited, to avoid circular references.
	*/
	traverse(callback, visited = /* @__PURE__ */ new Set()) {
		if (visited.has(this)) return;
		visited.add(this);
		callback(this);
		for (const childNode of this.getChildren()) childNode.traverse(callback, visited);
	}
	/**
	* Returns the child nodes of this node.
	*
	* @private
	* @param {Set<Node>} [ignores=new Set()] - A set of nodes to ignore during the search to avoid circular references.
	* @returns {Array<Object>} An array of objects describing the child nodes.
	*/
	_getChildren(ignores = /* @__PURE__ */ new Set()) {
		const children = [];
		ignores.add(this);
		const properties = Object.getOwnPropertyNames(this);
		for (let p = 0; p < properties.length; p++) {
			const property = properties[p];
			if (property.charCodeAt(0) === 95) continue;
			const object = this[property];
			if (object === null || typeof object !== "object" && typeof object !== "function" || ignores.has(object)) continue;
			if (Array.isArray(object) === true) for (let i = 0; i < object.length; i++) {
				const child = object[i];
				if (child && child.isNode === true) children.push({
					property,
					index: i,
					childNode: child
				});
			}
			else if (object && object.isNode === true) children.push({
				property,
				childNode: object
			});
			else if (object && Object.getPrototypeOf(object) === Object.prototype) for (const subProperty in object) {
				if (subProperty.startsWith("_") === true) continue;
				const child = object[subProperty];
				if (child && child.isNode === true) children.push({
					property,
					index: subProperty,
					childNode: child
				});
			}
		}
		return children;
	}
	/**
	* Returns the cache key for this node.
	*
	* @param {boolean} [force=false] - When set to `true`, a recomputation of the cache key is forced.
	* @param {Set<Node>} [ignores=null] - A set of nodes to ignore during the computation of the cache key.
	* @return {number} The cache key of the node.
	*/
	getCacheKey(force = false, ignores = null) {
		force = force || this.version !== this._cacheKeyVersion;
		if (force === true || this._cacheKey === null) {
			if (ignores === null) ignores = /* @__PURE__ */ new Set();
			const values = [];
			for (const { property, childNode } of this._getChildren(ignores)) values.push(hashString(property.slice(0, -4)), childNode.getCacheKey(force, ignores));
			this._cacheKey = hash$1(hashArray(values), this.customCacheKey());
			this._cacheKeyVersion = this.version;
		}
		return this._cacheKey;
	}
	/**
	* Generate a custom cache key for this node.
	*
	* @return {number} The cache key of the node.
	*/
	customCacheKey() {
		return this.id;
	}
	/**
	* Returns the hash of the node which is used to identify the node. By default it's
	* the {@link Node#uuid} however derived node classes might have to overwrite this method
	* depending on their implementation.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {number|string} The hash.
	*/
	getHash() {
		return this.id;
	}
	/**
	* Returns the update type of {@link Node#update}.
	*
	* @param {NodeFrame} [frame] - The current node frame.
	* @return {NodeUpdateType} The update type.
	*/
	getUpdateType() {
		return this.updateType;
	}
	/**
	* Returns the update type of {@link Node#updateBefore}.
	*
	* @param {NodeFrame} [frame] - The current node frame.
	* @return {NodeUpdateType} The update type.
	*/
	getUpdateBeforeType() {
		return this.updateBeforeType;
	}
	/**
	* Returns the update type of {@link Node#updateAfter}.
	*
	* @param {NodeFrame} [frame] - The current node frame.
	* @return {NodeUpdateType} The update type.
	*/
	getUpdateAfterType() {
		return this.updateAfterType;
	}
	/**
	* Certain types are composed of multiple elements. For example a `vec3`
	* is composed of three `float` values. This method returns the type of
	* these elements.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The type of the node.
	*/
	getElementType(builder) {
		const type = this.getNodeType(builder);
		return builder.getElementType(type);
	}
	/**
	* Returns the node member type for the given name.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} name - The name of the member.
	* @return {string} The type of the node.
	*/
	getMemberType() {
		return "void";
	}
	/**
	* Returns the node's type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} [output=null] - The output of the node.
	* @return {string} The type of the node.
	*/
	getNodeType(builder, output = null) {
		const nodeData = builder.getDataFromNode(this);
		let type;
		if (output !== null) {
			nodeData.typeFromOutput = nodeData.typeFromOutput || {};
			type = nodeData.typeFromOutput[output];
			if (type === void 0) {
				type = this.generateNodeType(builder, output);
				nodeData.typeFromOutput[output] = type;
			}
		} else {
			type = nodeData.type;
			if (type === void 0) {
				type = this.generateNodeType(builder);
				nodeData.type = type;
			}
		}
		return type;
	}
	/**
	* Returns the node's type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} [output=null] - The output of the node.
	* @return {string} The type of the node.
	*/
	generateNodeType(builder, output = null) {
		const nodeProperties = builder.getNodeProperties(this);
		if (nodeProperties.outputNode) return nodeProperties.outputNode.getNodeType(builder, output);
		return this.nodeType;
	}
	/**
	* This method is used during the build process of a node and ensures
	* equal nodes are not built multiple times but just once. For example if
	* `attribute( 'uv' )` is used multiple times by the user, the build
	* process makes sure to process just the first node. It also handles
	* node overrides if an override context is set.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node} The shared node if possible. Otherwise `this` is returned.
	*/
	getShared(builder) {
		const hash = this.getHash(builder);
		const nodeFromHash = builder.getNodeFromHash(hash);
		let sharedNode = null;
		if (nodeFromHash && nodeFromHash !== this) sharedNode = nodeFromHash;
		else if (builder.context.overrideNodes) {
			const callback = builder.context.overrideNodes.get(this);
			if (callback) {
				const nodeData = builder.getDataFromNode(this);
				const overrides = nodeData.overrides || (nodeData.overrides = /* @__PURE__ */ new Map());
				if (overrides.has(callback) === false) {
					overrides.set(callback, null);
					sharedNode = callback(builder).overrideNode(this, null);
					overrides.set(callback, sharedNode);
				} else sharedNode = overrides.get(callback);
			}
		}
		return sharedNode || this;
	}
	/**
	* Returns the number of elements in the node array.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {?number} The number of elements in the node array.
	*/
	getArrayCount() {
		return null;
	}
	/**
	* Represents the setup stage which is the first step of the build process, see {@link Node#build} method.
	* This method is often overwritten in derived modules to prepare the node which is used as a node's output/result.
	* If an output node is prepared, then it must be returned in the `return` statement of the derived module's setup function.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {?Node} The output node.
	*/
	setup(builder) {
		const nodeProperties = builder.getNodeProperties(this);
		let index = 0;
		for (const childNode of this.getChildren()) nodeProperties["node" + index++] = childNode;
		return nodeProperties.outputNode || null;
	}
	/**
	* Represents the analyze stage which is the second step of the build process, see {@link Node#build} method.
	* This stage analyzes the node hierarchy and ensures descendent nodes are built.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {?Node} output - The target output node.
	*/
	analyze(builder, output = null) {
		const usageCount = builder.increaseUsage(this);
		if (this.parents === true) {
			const nodeData = builder.getDataFromNode(this, "any");
			nodeData.stages = nodeData.stages || {};
			nodeData.stages[builder.shaderStage] = nodeData.stages[builder.shaderStage] || [];
			nodeData.stages[builder.shaderStage].push(output);
		}
		if (usageCount === 1) {
			const nodeProperties = builder.getNodeProperties(this);
			for (const childNode of Object.values(nodeProperties)) if (childNode && childNode.isNode === true) childNode.build(builder, this);
		}
	}
	/**
	* Represents the generate stage which is the third step of the build process, see {@link Node#build} method.
	* This state builds the output node and returns the resulting shader string.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {?string} [output] - Can be used to define the output type.
	* @return {?string} The generated shader string.
	*/
	generate(builder, output) {
		const { outputNode } = builder.getNodeProperties(this);
		if (outputNode && outputNode.isNode === true) return outputNode.build(builder, output);
	}
	/**
	* The method can be implemented to update the node's internal state before it is used to render an object.
	* The {@link Node#updateBeforeType} property defines how often the update is executed.
	*
	* @abstract
	* @param {NodeFrame} frame - A reference to the current node frame.
	* @return {?boolean} An optional bool that indicates whether the implementation actually performed an update or not (e.g. due to caching).
	*/
	updateBefore() {
		warn("Abstract function.");
	}
	/**
	* The method can be implemented to update the node's internal state after it was used to render an object.
	* The {@link Node#updateAfterType} property defines how often the update is executed.
	*
	* @abstract
	* @param {NodeFrame} frame - A reference to the current node frame.
	* @return {?boolean} An optional bool that indicates whether the implementation actually performed an update or not (e.g. due to caching).
	*/
	updateAfter() {
		warn("Abstract function.");
	}
	/**
	* The method can be implemented to update the node's internal state when it is used to render an object.
	* The {@link Node#updateType} property defines how often the update is executed.
	*
	* @abstract
	* @param {NodeFrame} frame - A reference to the current node frame.
	* @return {?boolean} An optional bool that indicates whether the implementation actually performed an update or not (e.g. due to caching).
	*/
	update() {
		warn("Abstract function.");
	}
	/**
	* Registers the inspector node added with `toInspector()` in the builder, so it is updated every frame.
	* Nodes that override `build()` without always calling `super.build()` must call this method.
	*
	* @private
	* @param {NodeBuilder} builder - The current node builder.
	*/
	_setupInspector(builder) {
		if (this._inspectorNode !== null && builder.buildStage === "setup") builder.addNode(this._inspectorNode);
	}
	/**
	* This method performs the build of a node. The behavior and return value depend on the current build stage:
	* - **setup**: Prepares the node and its children for the build process. This process can also create new nodes. Returns the node itself or a variant.
	* - **analyze**: Analyzes the node hierarchy for optimizations in the code generation stage. Returns `null`.
	* - **generate**: Generates the shader code for the node. Returns the generated shader string.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {?(string|Node)} [output=null] - Can be used to define the output type.
	* @return {?(Node|string)} The result of the build process, depending on the build stage.
	*/
	build(builder, output = null) {
		this._setupInspector(builder);
		const refNode = this.getShared(builder);
		if (this !== refNode) return refNode.build(builder, output);
		const nodeData = builder.getDataFromNode(this);
		if (this.assignable === true && this._declaresAssignable()) this._updateAssignable(builder, nodeData);
		nodeData.buildStages = nodeData.buildStages || {
			setup: false,
			analyze: false,
			generate: false
		};
		nodeData.buildStages[builder.buildStage] = true;
		const parentBuildStage = _parentBuildStage[builder.buildStage];
		if (parentBuildStage && nodeData.buildStages[parentBuildStage] !== true) {
			const previousBuildStage = builder.getBuildStage();
			builder.setBuildStage(parentBuildStage);
			this.build(builder);
			builder.setBuildStage(previousBuildStage);
		}
		builder.addChain(this);
		let result = null;
		const buildStage = builder.getBuildStage();
		if (buildStage === "setup") {
			builder.addNode(this);
			this.updateReference(builder);
			const properties = builder.getNodeProperties(this);
			if (properties.initialized !== true) {
				properties.initialized = true;
				properties.outputNode = this.setup(builder) || properties.outputNode || null;
				for (const childNode of Object.values(properties)) if (childNode && childNode.isNode === true) {
					if (childNode.parents === true) {
						const childProperties = builder.getNodeProperties(childNode);
						childProperties.parents = childProperties.parents || [];
						childProperties.parents.push(this);
					}
					childNode.build(builder);
				}
				builder.addSequentialNode(this);
			}
			result = properties.outputNode;
		} else if (buildStage === "analyze") this.analyze(builder, output);
		else if (buildStage === "generate") {
			this._checkFlowBlock(builder, nodeData);
			const isCached = nodeData.propertyName !== void 0 || nodeData.snippet !== void 0;
			const flowCodeLength = builder.flow.code.length;
			const allowedCache = this.isCacheable(builder) && builder.isReference(output) === false;
			const type = allowedCache ? builder.getVectorType(this.getNodeType(builder, output)) : null;
			const cacheResult = allowedCache && type !== "void" && output !== "void" && nodeData.usageCount > 1;
			const generateOutput = cacheResult ? type : output;
			if (this.assignable === true && this._declaresAssignable() && this._isVariable(builder, nodeData)) result = this._buildVariable(builder, nodeData, output);
			else if (allowedCache && nodeData.propertyName !== void 0) result = builder.format(nodeData.propertyName, type, output);
			else {
				if (this.generate.length < 2) {
					const type = this.getNodeType(builder);
					result = nodeData.snippet;
					if (result === void 0) {
						if (nodeData.generated === void 0) {
							nodeData.generated = true;
							result = this.generate(builder) || "";
							nodeData.snippet = result;
						} else {
							warn("Node: Recursion detected.", this);
							result = "/* Recursion detected. */";
						}
					}
					result = builder.format(result, type, generateOutput);
				} else result = this.generate(builder, generateOutput) || "";
				if (result === "" && generateOutput !== null && generateOutput !== "void" && generateOutput !== "OutputType") {
					error(`TSL: Invalid generated code, expected a "${generateOutput}".`);
					result = builder.generateConst(generateOutput);
				}
				if (cacheResult) {
					const propertyName = this._declareVariable(builder, result, type, nodeData.assign !== true, "cacheVariable");
					nodeData.snippet = result;
					nodeData.propertyName = propertyName;
					result = builder.format(propertyName, type, output);
				}
			}
			this._setFlowBlock(builder, nodeData, isCached, flowCodeLength);
		}
		builder.removeChain(this);
		return result;
	}
	/**
	* Returns the child nodes as a JSON object.
	*
	* @return {Generator<Object>} An iterable list of serialized child objects as JSON.
	*/
	getSerializeChildren() {
		return this._getChildren();
	}
	/**
	* Serializes the node to JSON.
	*
	* @param {Object} json - The output JSON object.
	*/
	serialize(json) {
		const nodeChildren = this.getSerializeChildren();
		const inputNodes = {};
		for (const { property, index, childNode } of nodeChildren) if (index !== void 0) {
			if (inputNodes[property] === void 0) inputNodes[property] = Number.isInteger(index) ? [] : {};
			inputNodes[property][index] = childNode.toJSON(json.meta).uuid;
		} else inputNodes[property] = childNode.toJSON(json.meta).uuid;
		if (Object.keys(inputNodes).length > 0) json.inputNodes = inputNodes;
	}
	/**
	* Deserializes the node from the given JSON.
	*
	* @param {Object} json - The JSON object.
	*/
	deserialize(json) {
		if (json.inputNodes !== void 0) {
			const nodes = json.meta.nodes;
			for (const property in json.inputNodes) if (Array.isArray(json.inputNodes[property])) {
				const inputArray = [];
				for (const uuid of json.inputNodes[property]) inputArray.push(nodes[uuid]);
				this[property] = inputArray;
			} else if (typeof json.inputNodes[property] === "object") {
				const inputObject = {};
				for (const subProperty in json.inputNodes[property]) inputObject[subProperty] = nodes[json.inputNodes[property][subProperty]];
				this[property] = inputObject;
			} else {
				const uuid = json.inputNodes[property];
				this[property] = nodes[uuid];
			}
		}
	}
	/**
	* Serializes the node into the three.js JSON Object/Scene format.
	*
	* @param {?Object} meta - An optional JSON object that already holds serialized data from other scene objects.
	* @return {Object} The serialized node.
	*/
	toJSON(meta) {
		const { uuid, type } = this;
		const isRoot = meta === void 0 || typeof meta === "string";
		if (isRoot) meta = {
			textures: {},
			images: {},
			nodes: {}
		};
		let data = meta.nodes[uuid];
		if (data === void 0) {
			data = {
				uuid,
				type,
				meta,
				metadata: {
					version: 4.7,
					type: "Node",
					generator: "Node.toJSON"
				}
			};
			if (isRoot !== true) meta.nodes[data.uuid] = data;
			this.serialize(data);
			delete data.meta;
		}
		function extractFromCache(cache) {
			const values = [];
			for (const key in cache) {
				const data = cache[key];
				delete data.metadata;
				values.push(data);
			}
			return values;
		}
		if (isRoot) {
			const textures = extractFromCache(meta.textures);
			const images = extractFromCache(meta.images);
			const nodes = extractFromCache(meta.nodes);
			if (textures.length > 0) data.textures = textures;
			if (images.length > 0) data.images = images;
			if (nodes.length > 0) data.nodes = nodes;
		}
		return data;
	}
};
/**
* Enables or disables the automatic capturing of stack traces for nodes.
*
* @type {boolean}
* @default false
*/
Node.captureStackTrace = false;
/**
* Whether the given node is an array-like node with its own element access,
* e.g. a storage buffer read from a PBO in WebGL or a uniform array with padded elements.
*
* @private
* @param {Node} node - The node to check.
* @return {boolean} Whether the node is a buffer-like array.
*/
var isBufferArray = (node) => node.isBufferNode === true || node.isWorkgroupInfoNode === true;
/**
* Represents the element access on array-like nodes, e.g. vectors, matrices,
* arrays, uniform arrays, storage buffers and workgroup arrays.
*
* @augments Node
*/
var ArrayElementNode = class ArrayElementNode extends Node {
	static get type() {
		return "ArrayElementNode";
	}
	/**
	* Constructs an array element node.
	*
	* @param {Node} node - The array-like node.
	* @param {Node} indexNode - The index node that defines the element access.
	*/
	constructor(node, indexNode) {
		super();
		/**
		* The array-like node.
		*
		* @type {Node}
		*/
		this.node = node;
		/**
		* The index node that defines the element access.
		*
		* @type {Node}
		*/
		this.indexNode = indexNode;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isArrayElementNode = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* This method is overwritten since the node type is inferred from the array-like node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		const outputNode = this.getOutputNode(builder);
		if (outputNode !== null) return outputNode.getNodeType(builder);
		return this.node.getElementType(builder);
	}
	/**
	* This method is overwritten since the member type is inferred from the array-like node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} name - The member name.
	* @return {string} The member type.
	*/
	getMemberType(builder, name) {
		const outputNode = this.getOutputNode(builder);
		if (outputNode !== null) return outputNode.getMemberType(builder, name);
		return this.node.getMemberType(builder, name);
	}
	/**
	* A buffer-like array can be known only in the build, e.g. a storage buffer returned by a function
	* or the buffer of a reference node. The access is then redirected to an element of that array.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {?Node} The redirected element, or `null` if the access is not redirected.
	*/
	getOutputNode(builder) {
		const properties = builder.getNodeProperties(this);
		if (properties.redirectedNode === void 0) {
			if (builder.getBuildStage() !== "setup") return null;
			let redirectedNode = null;
			if (isBufferArray(this.node) === false) {
				const createElement = (bufferNode) => new ArrayElementNode(bufferNode, this.indexNode);
				redirectedNode = builder.resolveNode(this.node, isBufferArray, createElement);
			}
			properties.redirectedNode = redirectedNode;
		}
		return properties.redirectedNode;
	}
	setup(builder) {
		const outputNode = this.getOutputNode(builder);
		if (outputNode !== null) return outputNode;
		const arrayNode = this.node;
		if (arrayNode.isStorageBufferNode === true && arrayNode.isPBO === true && builder.isAvailable("storageBuffer") === false) builder.setupPBO(arrayNode);
		return super.setup(builder);
	}
	/**
	* Generates the element access with an index, e.g. `array[ index ]`.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The generated code snippet.
	*/
	generateAccess(builder) {
		const indexType = this.indexNode.getNodeType(builder);
		return `${this.node.build(builder)}[ ${this.indexNode.build(builder, !builder.isVector(indexType) && builder.isInteger(indexType) ? indexType : "uint")} ]`;
	}
	/**
	* Generates the element access of a uniform array, whose elements are stored with a padded type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The generated code snippet.
	*/
	generateUniformArrayAccess(builder) {
		return builder.format(this.generateAccess(builder), this.node.getPaddedType(builder), this.getNodeType(builder));
	}
	/**
	* Generates the element access of a storage buffer without storage buffer support (WebGL).
	* The element is read from a PBO, otherwise the attribute of the buffer is used.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The generated code snippet.
	*/
	generateStorageAccess(builder) {
		const storageNode = this.node;
		return storageNode.isPBO === true && builder.isContextAssign() !== true && (storageNode.value.isInstancedBufferAttribute || builder.shaderStage !== "compute") ? builder.generatePBO(this) : storageNode.build(builder);
	}
	generate(builder, output) {
		const outputNode = this.getOutputNode(builder);
		if (outputNode !== null) return outputNode.build(builder, output);
		const arrayNode = this.node;
		const isAssignContext = builder.isContextAssign();
		let snippet;
		if (arrayNode.isStorageBufferNode === true && builder.isAvailable("storageBuffer") === false) snippet = this.generateStorageAccess(builder);
		else if (arrayNode.isArrayBufferNode === true) snippet = this.generateUniformArrayAccess(builder);
		else snippet = this.generateAccess(builder);
		if (isAssignContext === true) return snippet;
		return builder.format(snippet, this.getNodeType(builder), output);
	}
};
/**
* This module is part of the TSL core and usually not used in app level code.
* It represents a convert operation during the shader generation process
* meaning it converts the data type of a node to a target data type.
*
* @augments Node
*/
var ConvertNode = class extends Node {
	static get type() {
		return "ConvertNode";
	}
	/**
	* Constructs a new convert node.
	*
	* @param {Node} node - The node which type should be converted.
	* @param {string} convertTo - The target node type. Multiple types can be defined by separating them with a `|` sign.
	*/
	constructor(node, convertTo) {
		super();
		/**
		* The node which type should be converted.
		*
		* @type {Node}
		*/
		this.node = node;
		/**
		* The target node type. Multiple types can be defined by separating them with a `|` sign.
		*
		* @type {string}
		*/
		this.convertTo = convertTo;
	}
	/**
	* This method is overwritten since the implementation tries to infer the best
	* matching type from the {@link ConvertNode#convertTo} property.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		const requestType = this.node.getNodeType(builder);
		let convertTo = null;
		for (const overloadingType of this.convertTo.split("|")) if (convertTo === null || builder.getTypeLength(requestType) === builder.getTypeLength(overloadingType)) convertTo = overloadingType;
		return convertTo;
	}
	serialize(data) {
		super.serialize(data);
		data.convertTo = this.convertTo;
	}
	deserialize(data) {
		super.deserialize(data);
		this.convertTo = data.convertTo;
	}
	generate(builder, output) {
		const node = this.node;
		const type = this.getNodeType(builder);
		const snippet = node.build(builder, type);
		return builder.format(snippet, type, output);
	}
};
/**
* This module is part of the TSL core and usually not used in app level code.
* It represents a join operation during the shader generation process.
* For example in can compose/join two single floats into a `vec2` type.
*
* @augments Node
*/
var JoinNode = class extends Node {
	static get type() {
		return "JoinNode";
	}
	/**
	* Constructs a new join node.
	*
	* @param {Array<Node>} nodes - An array of nodes that should be joined.
	* @param {?string} [nodeType=null] - The node type.
	*/
	constructor(nodes = [], nodeType = null) {
		super(nodeType);
		/**
		* An array of nodes that should be joined.
		*
		* @type {Array<Node>}
		*/
		this.nodes = nodes;
	}
	/**
	* This method is overwritten since the node type must be inferred from the
	* joined data length if not explicitly defined.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		if (this.nodeType !== null) return builder.getVectorType(this.nodeType);
		return builder.getTypeFromLength(this.nodes.reduce((count, cur) => count + builder.getTypeLength(cur.getNodeType(builder)), 0));
	}
	generate(builder, output) {
		const type = this.getNodeType(builder);
		const maxLength = builder.getTypeLength(type);
		const nodes = this.nodes;
		const primitiveType = builder.getComponentType(type);
		const snippetValues = [];
		let length = 0;
		for (const input of nodes) {
			if (length >= maxLength) {
				error(`TSL: Length of parameters exceeds maximum length of function '${type}()' type.`, this.stackTrace);
				break;
			}
			let inputType = input.getNodeType(builder);
			let inputTypeLength = builder.getTypeLength(inputType);
			let inputSnippet;
			if (length + inputTypeLength > maxLength) {
				error(`TSL: Length of '${type}()' data exceeds maximum length of output type.`, this.stackTrace);
				inputTypeLength = maxLength - length;
				inputType = builder.getTypeFromLength(inputTypeLength);
			}
			length += inputTypeLength;
			inputSnippet = input.build(builder, inputType);
			if (builder.getComponentType(inputType) !== primitiveType) {
				const targetType = builder.getTypeFromLength(inputTypeLength, primitiveType);
				inputSnippet = builder.format(inputSnippet, inputType, targetType);
			}
			snippetValues.push(inputSnippet);
		}
		const snippet = `${builder.getType(type)}( ${snippetValues.join(", ")} )`;
		return builder.format(snippet, type, output);
	}
};
var _stringVectorComponents = vectorComponents.join("");
/**
* This module is part of the TSL core and usually not used in app level code.
* `SplitNode` represents a property access operation which means it is
* used to implement any `.xyzw`, `.rgba` and `stpq` usage on node objects.
* For example:
* ```js
* const redValue = color.r;
* ```
*
* @augments Node
*/
var SplitNode = class extends Node {
	static get type() {
		return "SplitNode";
	}
	/**
	* Constructs a new split node.
	*
	* @param {Node} node - The node that should be accessed.
	* @param {string} [components='x'] - The components that should be accessed.
	*/
	constructor(node, components = "x") {
		super();
		/**
		* The node that should be accessed.
		*
		* @type {Node}
		*/
		this.node = node;
		/**
		* The components that should be accessed.
		*
		* @type {string}
		*/
		this.components = components;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isSplitNode = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* Returns the vector length which is computed based on the requested components.
	*
	* @return {number} The vector length.
	*/
	getVectorLength() {
		let vectorLength = this.components.length;
		for (const c of this.components) vectorLength = Math.max(vectorComponents.indexOf(c) + 1, vectorLength);
		return vectorLength;
	}
	/**
	* Returns the component type of the node's type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The component type.
	*/
	getComponentType(builder) {
		return builder.getComponentType(this.node.getNodeType(builder));
	}
	/**
	* This method is overwritten since the node type is inferred from requested components.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		return builder.getTypeFromLength(this.components.length, this.getComponentType(builder));
	}
	generate(builder, output) {
		const node = this.node;
		const nodeTypeLength = builder.getTypeLength(node.getNodeType(builder));
		let snippet = null;
		if (nodeTypeLength > 1) {
			let type = null;
			if (this.getVectorLength() >= nodeTypeLength) type = builder.getTypeFromLength(this.getVectorLength(), this.getComponentType(builder));
			const nodeSnippet = node.build(builder, type);
			if (this.components.length === nodeTypeLength && this.components === _stringVectorComponents.slice(0, this.components.length)) snippet = builder.format(nodeSnippet, type, output);
			else snippet = builder.format(`${nodeSnippet}.${this.components}`, this.getNodeType(builder), output);
		} else snippet = node.build(builder, output || this.getNodeType(builder));
		return snippet;
	}
	serialize(data) {
		super.serialize(data);
		data.components = this.components;
	}
	deserialize(data) {
		super.deserialize(data);
		this.components = data.components;
	}
};
/**
* This module is part of the TSL core and usually not used in app level code.
* `SetNode` represents a set operation which means it is used to implement any
* `setXYZW()`, `setRGBA()` and `setSTPQ()` method invocations on node objects.
* For example:
* ```js
* materialLine.colorNode = color( 0, 0, 0 ).setR( float( 1 ) );
* ```
*
* @augments Node
*/
var SetNode = class extends Node {
	static get type() {
		return "SetNode";
	}
	/**
	* Constructs a new set node.
	*
	* @param {Node} sourceNode - The node that should be updated.
	* @param {string} components - The components that should be updated.
	* @param {Node} targetNode - The value node.
	*/
	constructor(sourceNode, components, targetNode) {
		super();
		/**
		* The node that should be updated.
		*
		* @type {Node}
		*/
		this.sourceNode = sourceNode;
		/**
		* The components that should be updated.
		*
		* @type {string}
		*/
		this.components = components;
		/**
		* The value node.
		*
		* @type {Node}
		*/
		this.targetNode = targetNode;
	}
	/**
	* This method is overwritten since the node type is inferred from {@link SetNode#sourceNode}.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		return this.sourceNode.getNodeType(builder);
	}
	generate(builder) {
		const { sourceNode, components, targetNode } = this;
		const sourceType = this.getNodeType(builder);
		const componentType = builder.getComponentType(targetNode.getNodeType(builder));
		const targetType = builder.getTypeFromLength(components.length, componentType);
		const targetSnippet = targetNode.build(builder, targetType);
		const sourceSnippet = sourceNode.build(builder, sourceType);
		const length = builder.getTypeLength(sourceType);
		const snippetValues = [];
		for (let i = 0; i < length; i++) {
			const component = vectorComponents[i];
			if (component === components[0]) {
				snippetValues.push(targetSnippet);
				i += components.length - 1;
			} else snippetValues.push(sourceSnippet + "." + component);
		}
		return `${builder.getType(sourceType)}( ${snippetValues.join(", ")} )`;
	}
};
/**
* This module is part of the TSL core and usually not used in app level code.
* It represents a flip operation during the shader generation process
* meaning it flips normalized values with the following formula:
* ```
* x = 1 - x;
* ```
* `FlipNode` is internally used to implement any `flipXYZW()`, `flipRGBA()` and
* `flipSTPQ()` method invocations on node objects. For example:
* ```js
* uvNode = uvNode.flipY();
* ```
*
* @augments Node
*/
var FlipNode = class extends Node {
	static get type() {
		return "FlipNode";
	}
	/**
	* Constructs a new flip node.
	*
	* @param {Node} sourceNode - The node which component(s) should be flipped.
	* @param {string} components - The components that should be flipped e.g. `'x'` or `'xy'`.
	*/
	constructor(sourceNode, components) {
		super();
		/**
		* The node which component(s) should be flipped.
		*
		* @type {Node}
		*/
		this.sourceNode = sourceNode;
		/**
		* The components that should be flipped e.g. `'x'` or `'xy'`.
		*
		* @type {string}
		*/
		this.components = components;
	}
	/**
	* This method is overwritten since the node type is inferred from the source node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		return this.sourceNode.getNodeType(builder);
	}
	generate(builder) {
		const { components, sourceNode } = this;
		const sourceType = this.getNodeType(builder);
		const sourceSnippet = sourceNode.build(builder);
		const sourceCache = builder.getVarFromNode(this);
		const sourceProperty = builder.getPropertyName(sourceCache);
		builder.addLineFlowCode(sourceProperty + " = " + sourceSnippet, this);
		const length = builder.getTypeLength(sourceType);
		const snippetValues = [];
		let componentIndex = 0;
		for (let i = 0; i < length; i++) {
			const component = vectorComponents[i];
			if (component === components[componentIndex]) {
				snippetValues.push("1.0 - " + (sourceProperty + "." + component));
				componentIndex++;
			} else snippetValues.push(sourceProperty + "." + component);
		}
		return `${builder.getType(sourceType)}( ${snippetValues.join(", ")} )`;
	}
};
/**
* Base class for representing data input nodes.
*
* @augments Node
*/
var InputNode = class extends Node {
	static get type() {
		return "InputNode";
	}
	/**
	* Constructs a new input node.
	*
	* @param {any} value - The value of this node. This can be any JS primitive, functions, array buffers or even three.js objects (vector, matrices, colors).
	* @param {?string} nodeType - The node type. If no explicit type is defined, the node tries to derive the type from its value.
	*/
	constructor(value, nodeType = null) {
		super(nodeType);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isInputNode = true;
		/**
		* The value of this node. This can be any JS primitive, functions, array buffers or even three.js objects (vector, matrices, colors).
		*
		* @type {any}
		*/
		this.value = value;
		/**
		* The precision of the value in the shader.
		*
		* @type {?('low'|'medium'|'high')}
		* @default null
		*/
		this.precision = null;
	}
	isCacheable() {
		return false;
	}
	generateNodeType() {
		if (this.nodeType === null) return getValueType(this.value);
		return this.nodeType;
	}
	/**
	* Returns the input type of the node which is by default the node type. Derived modules
	* might overwrite this method and use a fixed type or compute one analytically.
	*
	* A typical example for different input and node types are textures. The input type of a
	* normal RGBA texture is `texture` whereas its node type is `vec4`.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType(builder) {
		return this.getNodeType(builder);
	}
	/**
	* Sets the precision to the given value. The method can be
	* overwritten in derived classes if the final precision must be computed
	* analytically.
	*
	* @param {('low'|'medium'|'high')} precision - The precision of the input value in the shader.
	* @return {InputNode} A reference to this node.
	*/
	setPrecision(precision) {
		this.precision = precision;
		return this;
	}
	serialize(data) {
		super.serialize(data);
		data.value = this.value;
		if (this.value && this.value.toArray) data.value = this.value.toArray();
		data.valueType = getValueType(this.value);
		data.nodeType = this.nodeType;
		if (data.valueType === "ArrayBuffer") data.value = arrayBufferToBase64(data.value);
		data.precision = this.precision;
	}
	deserialize(data) {
		super.deserialize(data);
		this.nodeType = data.nodeType;
		this.value = Array.isArray(data.value) ? getValueFromType(data.valueType, ...data.value) : data.value;
		this.precision = data.precision || null;
		if (this.value && this.value.fromArray) this.value = this.value.fromArray(data.value);
	}
	generate() {
		warn("Abstract function.");
	}
};
var _regNum = /float|u?int/;
/**
* Class for representing a constant value in the shader.
*
* @augments InputNode
*/
var ConstNode = class extends InputNode {
	static get type() {
		return "ConstNode";
	}
	/**
	* Constructs a new const node.
	*
	* @param {any} value - The value of this node. Usually a JS primitive or three.js object (vector, matrix, color).
	* @param {?string} nodeType - The node type. If no explicit type is defined, the node tries to derive the type from its value.
	*/
	constructor(value, nodeType = null) {
		super(value, nodeType);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isConstNode = true;
		/**
		* Whether this constant is an implicit number whose type can adapt to other operands.
		*
		* @type {boolean}
		* @default false
		*/
		this.isWeak = false;
	}
	/**
	* Generates the shader string of the value with the current node builder.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The generated value as a shader string.
	*/
	generateConst(builder) {
		return builder.generateConst(this.getNodeType(builder), this.value);
	}
	generate(builder, output) {
		const type = this.getNodeType(builder);
		if (_regNum.test(type) && _regNum.test(output)) {
			let value = this.value;
			if (type === "int") value = Math.trunc(value);
			else if (type === "uint") value = value >= 0 ? Math.trunc(value) : 0;
			return builder.generateConst(output, value);
		}
		return builder.format(this.generateConst(builder), type, output);
	}
	serialize(data) {
		super.serialize(data);
		data.isWeak = this.isWeak;
	}
	deserialize(data) {
		super.deserialize(data);
		this.isWeak = data.isWeak === true;
	}
};
/**
* Base class for representing member access on an object-like
* node data structures.
*
* @augments Node
*/
var MemberNode = class extends Node {
	static get type() {
		return "MemberNode";
	}
	/**
	* Constructs a member node.
	*
	* @param {Node} structNode - The struct node.
	* @param {string} property - The property name.
	*/
	constructor(structNode, property) {
		super();
		/**
		* The struct node.
		*
		* @type {Node}
		*/
		this.structNode = structNode;
		/**
		* The property name.
		*
		* @type {Node}
		*/
		this.property = property;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isMemberNode = true;
	}
	isCacheable() {
		return false;
	}
	hasMember(builder) {
		if (this.structNode.isMemberNode) {
			if (this.structNode.hasMember(builder) === false) return false;
		}
		return this.structNode.getMemberType(builder, this.property) !== "void";
	}
	generateNodeType(builder) {
		if (this.hasMember(builder) === false) return "float";
		return this.structNode.getMemberType(builder, this.property);
	}
	getMemberType(builder, name) {
		if (this.hasMember(builder) === false) return "float";
		const type = this.getNodeType(builder);
		return builder.getStructTypeNode(type).getMemberType(builder, name);
	}
	generate(builder) {
		if (this.hasMember(builder) === false) {
			warn(`TSL: Member "${this.property}" does not exist in struct.`, this.stackTrace);
			const type = this.getNodeType(builder);
			return builder.generateConst(type);
		}
		return this.structNode.build(builder) + "." + this.property;
	}
};
var currentStack = null;
var currentFunctionStack = null;
var _secureNodeBuilders = /* @__PURE__ */ new WeakMap();
var NodeElements = /* @__PURE__ */ new Map();
var NodeChaining = Object.create(Object.getPrototypeOf(Node.prototype));
Object.setPrototypeOf(Node.prototype, NodeChaining);
function addMethodChaining(name, nodeElement) {
	if (NodeElements.has(name)) {
		warn(`TSL: Redefinition of method chaining '${name}'.`);
		return;
	}
	if (typeof nodeElement !== "function") throw new Error(`THREE.TSL: Node element ${name} is not a function`);
	NodeElements.set(name, nodeElement);
	if (name !== "assign") {
		NodeChaining[name] = function(...params) {
			return this.isStackNode ? this.addToStack(nodeElement(...params)) : nodeElement(this, ...params);
		};
		NodeChaining[name + "Assign"] = function(...params) {
			return this.isStackNode ? this.assign(params[0], nodeElement(...params)) : this.assign(nodeElement(this, ...params));
		};
	}
}
var parseSwizzle = (props) => props.replace(/r|s/g, "x").replace(/g|t/g, "y").replace(/b|p/g, "z").replace(/a|q/g, "w");
var parseSwizzleAndSort = (props) => parseSwizzle(props).split("").sort().join("");
NodeChaining.assign = function(...params) {
	if (this.isStackNode !== true) {
		if (currentStack !== null) currentStack.assign(this, ...params);
		else error("TSL: No stack defined for assign operation. Make sure the assign is inside a Fn().", new StackTrace());
		return this;
	} else {
		const nodeElement = NodeElements.get("assign");
		return this.addToStack(nodeElement(...params));
	}
};
NodeChaining.get = function(value) {
	return new MemberNode(this, value);
};
var proto = {};
var _swizzleCache = /* @__PURE__ */ new WeakMap();
function getSwizzleCache(node) {
	let cache = _swizzleCache.get(node);
	if (cache === void 0) {
		cache = {};
		_swizzleCache.set(node, cache);
	}
	return cache;
}
function setProtoSwizzle(property, altA, altB) {
	proto[property] = proto[altA] = proto[altB] = {
		get() {
			const cache = getSwizzleCache(this);
			let split = cache[property];
			if (split === void 0) {
				split = new SplitNode(this, property);
				cache[property] = split;
			}
			return split;
		},
		set(value) {
			this[property].assign(nodeObject(value));
		}
	};
	const propUpper = property.toUpperCase();
	const altAUpper = altA.toUpperCase();
	const altBUpper = altB.toUpperCase();
	NodeChaining["set" + propUpper] = NodeChaining["set" + altAUpper] = NodeChaining["set" + altBUpper] = function(value) {
		const swizzle = parseSwizzleAndSort(property);
		return new SetNode(this, swizzle, nodeObject(value));
	};
	NodeChaining["flip" + propUpper] = NodeChaining["flip" + altAUpper] = NodeChaining["flip" + altBUpper] = function() {
		const swizzle = parseSwizzleAndSort(property);
		return new FlipNode(this, swizzle);
	};
}
var swizzleA = [
	"x",
	"y",
	"z",
	"w"
];
var swizzleB = [
	"r",
	"g",
	"b",
	"a"
];
var swizzleC = [
	"s",
	"t",
	"p",
	"q"
];
for (let a = 0; a < 4; a++) {
	let prop = swizzleA[a];
	let altA = swizzleB[a];
	let altB = swizzleC[a];
	setProtoSwizzle(prop, altA, altB);
	for (let b = 0; b < 4; b++) {
		prop = swizzleA[a] + swizzleA[b];
		altA = swizzleB[a] + swizzleB[b];
		altB = swizzleC[a] + swizzleC[b];
		setProtoSwizzle(prop, altA, altB);
		for (let c = 0; c < 4; c++) {
			prop = swizzleA[a] + swizzleA[b] + swizzleA[c];
			altA = swizzleB[a] + swizzleB[b] + swizzleB[c];
			altB = swizzleC[a] + swizzleC[b] + swizzleC[c];
			setProtoSwizzle(prop, altA, altB);
			for (let d = 0; d < 4; d++) {
				prop = swizzleA[a] + swizzleA[b] + swizzleA[c] + swizzleA[d];
				altA = swizzleB[a] + swizzleB[b] + swizzleB[c] + swizzleB[d];
				altB = swizzleC[a] + swizzleC[b] + swizzleC[c] + swizzleC[d];
				setProtoSwizzle(prop, altA, altB);
			}
		}
	}
}
for (let i = 0; i < 32; i++) proto[i] = {
	get() {
		const cache = getSwizzleCache(this);
		let element = cache[i];
		if (element === void 0) {
			element = new ArrayElementNode(this, new ConstNode(i, "uint"));
			cache[i] = element;
		}
		return element;
	},
	set(value) {
		this[i].assign(nodeObject(value));
	}
};
Object.defineProperties(NodeChaining, proto);
var ShaderNodeObject = function(obj, altType = null) {
	const type = getValueType(obj);
	if (type === "node") {
		if (currentFunctionStack !== null && currentFunctionStack.unusedCalls !== null && obj.assignable === true) currentFunctionStack.unusedCalls.delete(obj);
		return obj;
	} else if (altType === null && (type === "float" || type === "boolean") || type && type !== "shader" && type !== "string") return getConstNode(obj, altType);
	else if (type === "shader") return obj.isFn ? obj : Fn(obj);
	return obj;
};
var ShaderNodeObjects = function(objects, altType = null) {
	for (const name in objects) objects[name] = nodeObject(objects[name], altType);
	return objects;
};
var ShaderNodeArray = function(array, altType = null) {
	const len = array.length;
	for (let i = 0; i < len; i++) array[i] = nodeObject(array[i], altType);
	return array;
};
var ShaderNodeProxy = function(NodeClass, scope = null, factor = null, settings = null) {
	function assignNode(node) {
		if (settings !== null) {
			Object.assign(node, settings);
			if (settings.assignable === true) node = node.toAssignable();
		}
		return node;
	}
	let fn, name = scope, minParams, maxParams;
	function verifyParamsLimit(params) {
		let tslName;
		if (name) tslName = /[a-z]/i.test(name) ? name + "()" : name;
		else tslName = NodeClass.type;
		if (minParams !== void 0 && params.length < minParams) {
			error(`TSL: "${tslName}" parameter length is less than minimum required.`, new StackTrace());
			return params.concat(new Array(minParams - params.length).fill(0));
		} else if (maxParams !== void 0 && params.length > maxParams) {
			error(`TSL: "${tslName}" parameter length exceeds limit.`, new StackTrace());
			return params.slice(0, maxParams);
		}
		return params;
	}
	if (scope === null) fn = (...params) => {
		return assignNode(new NodeClass(...nodeArray(verifyParamsLimit(params))));
	};
	else if (factor !== null) {
		factor = nodeObject(factor);
		fn = (...params) => {
			return assignNode(new NodeClass(scope, ...nodeArray(verifyParamsLimit(params)), factor));
		};
	} else fn = (...params) => {
		return assignNode(new NodeClass(scope, ...nodeArray(verifyParamsLimit(params))));
	};
	fn.setParameterLength = (...params) => {
		if (params.length === 1) minParams = maxParams = params[0];
		else if (params.length === 2) [minParams, maxParams] = params;
		return fn;
	};
	fn.setName = (value) => {
		name = value;
		return fn;
	};
	return fn;
};
var ShaderNodeImmutable = function(NodeClass, ...params) {
	return new NodeClass(...nodeArray(params));
};
var ShaderCallNodeInternal = class extends Node {
	constructor(shaderNode, rawInputs) {
		super();
		this.shaderNode = shaderNode;
		this.rawInputs = rawInputs;
		this.isShaderCallNodeInternal = true;
	}
	isCacheable(builder) {
		return this.getOutputNode(builder).nodes.length === 0;
	}
	generateNodeType(builder) {
		return this.shaderNode.nodeType || this.getOutputNode(builder).getNodeType(builder);
	}
	getElementType(builder) {
		return this.getOutputNode(builder).getElementType(builder);
	}
	getMemberType(builder, name) {
		return this.getOutputNode(builder).getMemberType(builder, name);
	}
	call(builder) {
		const { shaderNode, rawInputs } = this;
		const properties = builder.getNodeProperties(shaderNode);
		const subBuild = builder.getClosestSubBuild(shaderNode.subBuilds) || "";
		const subBuildProperty = subBuild || "default";
		if (properties[subBuildProperty]) return properties[subBuildProperty];
		const previousSubBuildFn = builder.subBuildFn;
		const previousFnCall = builder.fnCall;
		builder.subBuildFn = subBuild;
		builder.fnCall = this;
		let result = null;
		const layoutInputs = shaderNode.layout ? builder._getLayoutInputs(shaderNode, rawInputs) : null;
		if (layoutInputs !== null) {
			const layoutParameters = shaderNode.layout.inputs;
			if (isArrayAsParameter(layoutInputs)) {
				const rawArrayParameters = layoutInputs;
				for (let i = 0; i < layoutParameters.length; i++) {
					const rawParameter = rawArrayParameters[i];
					if (rawParameter && rawParameter.isNode) rawParameter.build(builder);
				}
			} else {
				const rawObjectParameters = layoutInputs[0];
				for (const param of layoutParameters) {
					const rawParameter = rawObjectParameters[param.name];
					if (rawParameter && rawParameter.isNode) rawParameter.build(builder);
				}
			}
			const functionNode = builder.buildFunctionNode(shaderNode);
			builder.addInclude(functionNode);
			const inputs = builder._getLayoutCallParameters(shaderNode.layout, getLayoutParameters(layoutInputs));
			result = functionNode.call(inputs);
		} else {
			let secureNodeBuilder = _secureNodeBuilders.get(builder);
			if (secureNodeBuilder === void 0) {
				secureNodeBuilder = new Proxy(builder, { get: (target, property, receiver) => {
					let value;
					if (Symbol.iterator === property) value = function* () {
						yield void 0;
					};
					else value = Reflect.get(target, property, receiver);
					return value;
				} });
				_secureNodeBuilders.set(builder, secureNodeBuilder);
			}
			const inputs = rawInputs ? getProxyParameters(rawInputs) : null;
			const hasParameters = Array.isArray(rawInputs) ? rawInputs.length > 0 : rawInputs !== null;
			const jsFunc = shaderNode.jsFunc;
			const previousFunctionStack = currentFunctionStack;
			currentFunctionStack = shaderNode.isCode === true ? currentStack : null;
			const outputNode = hasParameters || jsFunc.length > 1 ? jsFunc(inputs, secureNodeBuilder) : jsFunc(secureNodeBuilder);
			currentFunctionStack = previousFunctionStack;
			result = nodeObject(outputNode);
		}
		builder.subBuildFn = previousSubBuildFn;
		builder.fnCall = previousFnCall;
		if (shaderNode.once) properties[subBuildProperty] = result;
		return result;
	}
	setupOutput(builder) {
		builder.addStack();
		builder.stack.outputNode = this.call(builder);
		return builder.removeStack();
	}
	getOutputNode(builder) {
		const properties = builder.getNodeProperties(this);
		const subBuildOutput = builder.getSubBuildOutput(this);
		properties[subBuildOutput] = properties[subBuildOutput] || this.setupOutput(builder);
		properties[subBuildOutput].subBuild = builder.getClosestSubBuild(this);
		return properties[subBuildOutput];
	}
	isDeadCode(builder) {
		return this.getOutputNode(builder).isDeadCode(builder);
	}
	/**
	* Whether the called function is pure, see {@link StackNode#isPure}. The code of the function
	* is analyzed the first time, after the setup of the call.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether the called function is pure.
	*/
	isPure(builder) {
		const properties = builder.getNodeProperties(this);
		if (properties.pure === void 0) properties.pure = this.getOutputNode(builder).isPure(builder);
		return properties.pure;
	}
	/**
	* Whether this call has been set up in the current build.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether this call has been set up.
	*/
	isSetup(builder) {
		return builder.getNodeProperties(this)[builder.getSubBuildProperty("initialized", this)] === true;
	}
	generate(builder, output) {
		return this.getOutputNode(builder).build(builder, output) || "";
	}
	build(builder, output = null) {
		this._setupInspector(builder);
		const refNode = this.getShared(builder);
		if (this !== refNode) return refNode.build(builder, output);
		let result = null;
		const buildStage = builder.getBuildStage();
		const properties = builder.getNodeProperties(this);
		const nodeData = this.assignable === true ? builder.getDataFromNode(this) : null;
		if (nodeData !== null) this._updateAssignable(builder, nodeData);
		const subBuildOutput = builder.getSubBuildOutput(this);
		const outputNode = this.getOutputNode(builder);
		const previousFnCall = builder.fnCall;
		builder.fnCall = this;
		if (buildStage === "setup") {
			const subBuildInitialized = builder.getSubBuildProperty("initialized", this);
			if (properties[subBuildInitialized] !== true) {
				properties[subBuildInitialized] = true;
				properties[subBuildOutput] = this.getOutputNode(builder);
				properties[subBuildOutput].build(builder);
				if (this.shaderNode.subBuilds) for (const node of builder.chaining) {
					const nodeData = builder.getDataFromNode(node, "any");
					nodeData.subBuilds = nodeData.subBuilds || /* @__PURE__ */ new Set();
					for (const subBuild of this.shaderNode.subBuilds) nodeData.subBuilds.add(subBuild);
				}
			}
			const stack = builder.getActiveStack();
			if (stack !== void 0 && stack._currentNode !== null && this.shaderNode.layout === null && outputNode.outputNode && this.isPure(builder) === false) builder.getNodeProperties(stack._currentNode).callsFunction = true;
			result = properties[subBuildOutput];
		} else if (buildStage === "analyze") {
			if (nodeData === null || this._isVariable(builder, nodeData) === false || builder.increaseUsage(this) === 1) outputNode.build(builder, output);
		} else if (buildStage === "generate") {
			if (nodeData !== null && this._isVariable(builder, nodeData)) {
				this._checkFlowBlock(builder, nodeData);
				const isCached = nodeData.propertyName !== void 0;
				const flowCodeLength = builder.flow.code.length;
				result = this._buildVariable(builder, nodeData, output);
				this._setFlowBlock(builder, nodeData, isCached, flowCodeLength);
			} else result = outputNode.build(builder, output) || "";
		}
		builder.fnCall = previousFnCall;
		return result;
	}
};
function getLayoutParameters(params) {
	let output;
	nodeObjects(params);
	if (isArrayAsParameter(params)) output = [...params];
	else output = params[0];
	return output;
}
function getProxyParameters(params) {
	let index = 0;
	nodeObjects(params);
	return new Proxy(params, { get: (target, property, receiver) => {
		let value;
		if (property === "length") {
			value = params.length;
			return value;
		}
		if (Symbol.iterator === property) value = function* () {
			for (const inputNode of params) yield inputNode;
		};
		else {
			if (params.length > 0) {
				if (Object.getPrototypeOf(params[0]) === Object.prototype) {
					const objectTarget = params[0];
					if (objectTarget[property] === void 0) value = objectTarget[index++];
					else value = Reflect.get(objectTarget, property, receiver);
				} else if (params[0] instanceof Node) {
					if (params[property] === void 0) value = params[index++];
					else value = Reflect.get(params, property, receiver);
				}
			} else value = Reflect.get(target, property, receiver);
			value = nodeObject(value);
		}
		return value;
	} });
}
var ShaderNodeInternal = class extends Node {
	constructor(jsFunc, nodeType) {
		super(nodeType);
		this.jsFunc = jsFunc;
		this.layout = null;
		this.global = true;
		this.once = false;
		this.isCode = currentStack === null || currentStack === currentFunctionStack;
	}
	isCacheable() {
		return false;
	}
	setLayout(layout) {
		this.layout = layout;
		return this;
	}
	getLayout() {
		return this.layout;
	}
	call(rawInputs = null) {
		return new ShaderCallNodeInternal(this, rawInputs);
	}
	isDeadCode(builder) {
		const { outputNode } = builder.getNodeProperties(this);
		return outputNode !== null && outputNode.isDeadCode(builder);
	}
	setup() {
		return this.call();
	}
};
var bools = [false, true];
var uints = [
	0,
	1,
	2,
	3
];
var ints = [-1, -2];
var floats = [
	.5,
	1.5,
	1 / 3,
	1e-6,
	1e6,
	Math.PI,
	Math.PI * 2,
	1 / Math.PI,
	2 / Math.PI,
	1 / (Math.PI * 2),
	Math.PI / 2
];
var boolsCacheMap = /* @__PURE__ */ new Map();
for (const bool of bools) boolsCacheMap.set(bool, new ConstNode(bool));
var uintsCacheMap = /* @__PURE__ */ new Map();
for (const uint of uints) uintsCacheMap.set(uint, new ConstNode(uint, "uint"));
var intsCacheMap = /* @__PURE__ */ new Map();
for (const value of uintsCacheMap.keys()) intsCacheMap.set(value, new ConstNode(value, "int"));
for (const int of ints) intsCacheMap.set(int, new ConstNode(int, "int"));
var floatsCacheMap = /* @__PURE__ */ new Map();
for (const value of intsCacheMap.keys()) floatsCacheMap.set(value, new ConstNode(value));
for (const float of floats) floatsCacheMap.set(float, new ConstNode(float));
for (const float of floats) floatsCacheMap.set(-float, new ConstNode(-float));
var cacheMaps = {
	bool: boolsCacheMap,
	uint: uintsCacheMap,
	ints: intsCacheMap,
	float: floatsCacheMap
};
var constNodesCacheMap = new Map(boolsCacheMap);
var getConstNode = (value, type) => {
	if (constNodesCacheMap.has(value)) return constNodesCacheMap.get(value);
	else if (value.isNode === true) return value;
	else {
		const node = new ConstNode(value, type);
		node.isWeak = !type && typeof value === "number";
		return node;
	}
};
for (const value of floatsCacheMap.keys()) constNodesCacheMap.set(value, getConstNode(value));
var ConvertType = function(type, cacheMap = null) {
	return (...params) => {
		for (const param of params) if (param === void 0) {
			error(`TSL: Invalid parameter for the type "${type}".`, new StackTrace());
			return new ConstNode(0, type);
		}
		if (params.length === 0 || ![
			"bool",
			"float",
			"int",
			"uint"
		].includes(type) && params.every((param) => {
			const paramType = typeof param;
			return paramType !== "object" && paramType !== "function";
		})) params = [getValueFromType(type, ...params)];
		if (params.length === 1 && cacheMap !== null && cacheMap.has(params[0])) {
			const cached = cacheMap.get(params[0]);
			return new ConstNode(cached.value, cached.nodeType).toAssignable();
		}
		if (params.length === 1) {
			const param = params[0];
			const node = getConstNode(param, type);
			if (node.nodeType === type) {
				if (node === param) return new ConvertNode(node, type).toAssignable();
				if (constNodesCacheMap.get(param) === node) return new ConstNode(node.value, node.nodeType).toAssignable();
				return node.toAssignable();
			}
			return new ConvertNode(node, type).toAssignable();
		}
		return new JoinNode(params.map((param) => getConstNode(param)), type).toAssignable();
	};
};
function defined(value) {
	if (value && value.isNode) value.traverse((node) => {
		if (node.isConstNode) value = node.value;
	});
	return Boolean(value);
}
var getConstNodeType = (value) => value !== void 0 && value !== null ? value.nodeType || value.convertTo || (typeof value === "string" ? value : null) : null;
function ShaderNode(jsFunc, nodeType) {
	return new ShaderNodeInternal(jsFunc, nodeType);
}
var nodeObject = (val, altType = null) => ShaderNodeObject(val, altType);
var nodeObjectAssignable = (val, altType = null) => {
	let node = nodeObject(val, altType);
	if (node.isConstNode === true && constNodesCacheMap.get(node.value) === node) {
		const copy = new ConstNode(node.value, node.nodeType);
		copy.isWeak = node.isWeak;
		node = copy;
	}
	return node.toAssignable();
};
var nodeObjects = (val, altType = null) => new ShaderNodeObjects(val, altType);
var nodeArray = (val, altType = null) => new ShaderNodeArray(val, altType);
var nodeProxy = (NodeClass, scope = null, factor = null, settings = null) => new ShaderNodeProxy(NodeClass, scope, factor, settings);
var nodeImmutable = (NodeClass, ...params) => new ShaderNodeImmutable(NodeClass, ...params);
var nodeProxyAssignable = (NodeClass, scope = null, factor = null, settings = {}) => new ShaderNodeProxy(NodeClass, scope, factor, {
	...settings,
	assignable: true
});
var nodeProxyConstructor = (constructorFunction, nodeInstance) => {
	return new Proxy(constructorFunction, {
		get(target, prop, receiver) {
			return Reflect.get(nodeInstance, prop, receiver);
		},
		set(target, prop, value) {
			return Reflect.set(nodeInstance, prop, value);
		}
	});
};
var fnId = 0;
var FnNode = class extends Node {
	constructor(jsFunc, layout = null) {
		super();
		let nodeType = null;
		if (layout !== null) {
			if (typeof layout === "object") nodeType = layout.return;
			else {
				if (typeof layout === "string") nodeType = layout;
				else error("TSL: Invalid layout type.", new StackTrace());
				layout = null;
			}
		}
		this.shaderNode = new ShaderNode(jsFunc, nodeType);
		if (layout !== null) this.setLayout(layout);
		this.isFn = true;
	}
	isCacheable() {
		return false;
	}
	setLayout(layout) {
		const nodeType = this.shaderNode.nodeType;
		if (typeof layout.inputs !== "object") {
			const fullLayout = {
				name: "fn" + fnId++,
				type: nodeType,
				inputs: []
			};
			for (const name in layout) {
				if (name === "return") continue;
				fullLayout.inputs.push({
					name,
					type: layout[name]
				});
			}
			layout = fullLayout;
		}
		this.shaderNode.setLayout(layout);
		return this;
	}
	generateNodeType(builder) {
		return this.shaderNode.getNodeType(builder) || "float";
	}
	call(...params) {
		const fnCall = this.shaderNode.call(params);
		if (this.shaderNode.nodeType === "void") return fnCall.toStack();
		return fnCall.toAssignable();
	}
	once(subBuilds = null) {
		this.shaderNode.once = true;
		this.shaderNode.subBuilds = subBuilds;
		return this;
	}
	generate(builder) {
		const type = this.getNodeType(builder);
		error("TSL: \"Fn()\" was declared but not invoked. Try calling it like \"Fn()( ...params )\".", this.stackTrace);
		return builder.generateConst(type);
	}
};
function Fn(jsFunc, layout = null) {
	const instance = new FnNode(jsFunc, layout);
	return new Proxy(() => {}, {
		apply(target, thisArg, params) {
			return instance.call(...params);
		},
		get(target, prop, receiver) {
			return Reflect.get(instance, prop, receiver);
		},
		set(target, prop, value, receiver) {
			return Reflect.set(instance, prop, value, receiver);
		}
	});
}
var setCurrentStack = (stack) => {
	currentStack = stack;
};
var getCurrentStack = () => currentStack;
/**
* Represent a conditional node using if/else statements.
*
* ```js
* If( condition, function )
* 	.ElseIf( condition, function )
* 	.Else( function )
* ```
* @tsl
* @function
* @param {...any} params - The parameters for the conditional node.
* @returns {StackNode} The conditional node.
*/
var If = (...params) => currentStack.If(...params);
/**
* Represent a conditional node using switch/case statements.
*
* ```js
* Switch( value )
* 	.Case( 1, function )
* 	.Case( 2, 3, 4, function )
* 	.Default( function )
* ```
* @tsl
* @function
* @param {...any} params - The parameters for the conditional node.
* @returns {StackNode} The conditional node.
*/
var Switch = (...params) => currentStack.Switch(...params);
/**
* Add the given node to the current stack.
*
* @param {Node} node - The node to add.
* @returns {Node} The node that was added to the stack.
*/
function Stack(node) {
	if (currentStack) {
		if (currentStack === currentFunctionStack && node.assignable === true && (node.isShaderCallNodeInternal === true || node.isFunctionCallNode === true)) {
			if (currentStack.unusedCalls === null) currentStack.unusedCalls = /* @__PURE__ */ new Set();
			currentStack.unusedCalls.add(node);
		}
		currentStack.addToStack(node);
	}
	return node;
}
addMethodChaining("toStack", Stack);
var color = new ConvertType("color");
var float = new ConvertType("float", cacheMaps.float);
var int = new ConvertType("int", cacheMaps.ints);
var uint = new ConvertType("uint", cacheMaps.uint);
var bool = new ConvertType("bool", cacheMaps.bool);
var vec2 = new ConvertType("vec2");
var ivec2 = new ConvertType("ivec2");
var uvec2 = new ConvertType("uvec2");
var bvec2 = new ConvertType("bvec2");
var vec3 = new ConvertType("vec3");
var ivec3 = new ConvertType("ivec3");
var uvec3 = new ConvertType("uvec3");
var bvec3 = new ConvertType("bvec3");
var vec4 = new ConvertType("vec4");
var ivec4 = new ConvertType("ivec4");
var uvec4 = new ConvertType("uvec4");
var bvec4 = new ConvertType("bvec4");
var mat2 = new ConvertType("mat2");
var mat3 = new ConvertType("mat3");
var mat4 = new ConvertType("mat4");
addMethodChaining("toColor", color);
addMethodChaining("toFloat", float);
addMethodChaining("toInt", int);
addMethodChaining("toUint", uint);
addMethodChaining("toBool", bool);
addMethodChaining("toVec2", vec2);
addMethodChaining("toIVec2", ivec2);
addMethodChaining("toUVec2", uvec2);
addMethodChaining("toBVec2", bvec2);
addMethodChaining("toVec3", vec3);
addMethodChaining("toIVec3", ivec3);
addMethodChaining("toUVec3", uvec3);
addMethodChaining("toBVec3", bvec3);
addMethodChaining("toVec4", vec4);
addMethodChaining("toIVec4", ivec4);
addMethodChaining("toUVec4", uvec4);
addMethodChaining("toBVec4", bvec4);
addMethodChaining("toMat2", mat2);
addMethodChaining("toMat3", mat3);
addMethodChaining("toMat4", mat4);
var element = /*@__PURE__*/ nodeProxy(ArrayElementNode).setParameterLength(2);
var convert = (node, types) => new ConvertNode(nodeObject(node), types);
var split = (node, channels) => new SplitNode(nodeObject(node), channels);
addMethodChaining("element", element);
addMethodChaining("convert", convert);
/**
* Returns the node whose value is changed by an assignment to the given target node,
* e.g. the variable of `value.x`, `struct.get( 'member' )` or `array.element( index )`.
* The node is marked as assigned, so it is declared as a variable.
*
* @private
* @param {NodeBuilder} builder - The current node builder.
* @param {Node} node - The target node of the assignment.
* @return {Node} The scope of the assignment.
*/
function getScope(builder, node) {
	while (true) if (node.isContextNode === true || node.isSplitNode === true) node = node.node;
	else if (node.isMemberNode === true) node = node.structNode;
	else if (node.isStackNode === true) node = node.outputNode;
	else if (node.isArrayElementNode === true) node = node.getOutputNode(builder) || node.node;
	else return node;
}
/**
* These node represents an assign operation. Meaning a node is assigned
* to another node.
*
* @augments Node
*/
var AssignNode = class extends Node {
	static get type() {
		return "AssignNode";
	}
	/**
	* Constructs a new assign node.
	*
	* @param {Node} targetNode - The target node.
	* @param {Node} sourceNode - The source type.
	*/
	constructor(targetNode, sourceNode) {
		super();
		/**
		* The target node.
		*
		* @type {Node}
		*/
		this.targetNode = targetNode;
		/**
		* The source node.
		*
		* @type {Node}
		*/
		this.sourceNode = sourceNode;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isAssignNode = true;
	}
	isDeadCode(builder) {
		return getScope(builder, this.targetNode).isDeadCode(builder);
	}
	/**
	* Assignments must not be cached in temporary variables.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Always `false`.
	*/
	isCacheable() {
		return false;
	}
	generateNodeType(builder, output) {
		return output !== "void" ? this.targetNode.getNodeType(builder) : "void";
	}
	/**
	* Whether a split is required when assigning source to target. This can happen when the component length of
	* target and source data type does not match.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether a split is required when assigning source to target.
	*/
	needsSplitAssign(builder) {
		const { targetNode } = this;
		if (builder.isAvailable("swizzleAssign") === false && targetNode.isSplitNode && targetNode.components.length > 1) {
			const targetLength = builder.getTypeLength(targetNode.node.getNodeType(builder));
			return vectorComponents.join("").slice(0, targetLength) !== targetNode.components;
		}
		return false;
	}
	setup(builder) {
		const { targetNode, sourceNode } = this;
		const scope = getScope(builder, targetNode);
		const scopeData = builder.getDataFromNode(scope);
		scopeData.assign = true;
		const properties = builder.getNodeProperties(this);
		properties.sourceNode = sourceNode;
		properties.targetNode = targetNode.context({ assign: true });
	}
	generate(builder, output) {
		const { targetNode, sourceNode } = builder.getNodeProperties(this);
		const needsSplitAssign = this.needsSplitAssign(builder);
		const target = targetNode.build(builder);
		const targetType = targetNode.getNodeType(builder);
		const source = sourceNode.build(builder, targetType);
		const sourceType = sourceNode.getNodeType(builder);
		const nodeData = builder.getDataFromNode(this);
		let snippet;
		if (nodeData.propertyName !== void 0) {
			if (output !== "void") snippet = target;
		} else if (needsSplitAssign) {
			const sourceVar = builder.getVarFromNode(this, null, targetType);
			const sourceProperty = builder.getPropertyName(sourceVar);
			builder.addLineFlowCode(`${sourceProperty} = ${source}`, this);
			const splitNode = targetNode.node;
			const targetRoot = splitNode.node.context({ assign: true }).build(builder);
			for (let i = 0; i < splitNode.components.length; i++) {
				const component = splitNode.components[i];
				builder.addLineFlowCode(`${targetRoot}.${component} = ${sourceProperty}[ ${i} ]`, this);
			}
			if (output !== "void") snippet = target;
		} else {
			snippet = `${target} = ${source}`;
			if (output === "void" || sourceType === "void") {
				builder.addLineFlowCode(snippet, this);
				if (output !== "void") snippet = target;
			}
		}
		nodeData.propertyName = target;
		return builder.format(snippet, targetType, output);
	}
};
/**
* TSL function for creating an assign node.
*
* @tsl
* @function
* @param {Node} targetNode - The target node.
* @param {Node} sourceNode - The source type.
* @returns {AssignNode}
*/
var assign = /*@__PURE__*/ nodeProxy(AssignNode).setParameterLength(2);
addMethodChaining("assign", assign);
/**
* ArrayNode represents a collection of nodes, typically created using the {@link array} function.
* ```js
* const colors = array( [
* 	vec3( 1, 0, 0 ),
* 	vec3( 0, 1, 0 ),
* 	vec3( 0, 0, 1 )
* ] );
*
* const redColor = colors.element( 0 );
* ```
*
* @augments Node
*/
var ArrayNode = class extends Node {
	static get type() {
		return "ArrayNode";
	}
	/**
	* Constructs a new array node.
	*
	* @param {?string} nodeType - The data type of the elements.
	* @param {number} count - Size of the array.
	* @param {?Array<Node>} [values=null] - Array default values.
	*/
	constructor(nodeType, count, values = null) {
		super(nodeType);
		/**
		* Array size.
		*
		* @type {number}
		*/
		this.count = count;
		/**
		* Array default values.
		*
		* @type {?Array<Node>}
		*/
		this.values = values;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isArrayNode = true;
	}
	/**
	* Returns the number of elements in the node array.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {number} The number of elements in the node array.
	*/
	getArrayCount() {
		return this.count;
	}
	/**
	* Returns the node's type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The type of the node.
	*/
	generateNodeType(builder) {
		if (this.nodeType === null) return this.values[0].getNodeType(builder);
		return this.nodeType;
	}
	/**
	* Returns the node's type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The type of the node.
	*/
	getElementType(builder) {
		return this.getNodeType(builder);
	}
	/**
	* Returns the type of a member variable.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} name - The name of the member variable.
	* @return {string} The type of the member variable.
	*/
	getMemberType(builder, name) {
		if (this.nodeType === null) return this.values[0].getMemberType(builder, name);
		return super.getMemberType(builder, name);
	}
	/**
	* This method builds the output node and returns the resulting array as a shader string.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The generated shader string.
	*/
	generate(builder) {
		const type = this.getNodeType(builder);
		return builder.generateArray(type, this.count, this.values);
	}
};
/**
* TSL function for creating an array node.
*
* @tsl
* @function
* @param {string|Array<Node>} nodeTypeOrValues - A string representing the element type (e.g., 'vec3')
* or an array containing the default values (e.g., [ vec3() ]).
* @param {?number} [count] - Size of the array.
* @returns {ArrayNode}
*/
var array = (...params) => {
	let node;
	if (params.length === 1) {
		const values = params[0].map((value) => nodeObject(value));
		node = new ArrayNode(null, values.length, values);
	} else node = new ArrayNode(params[0], params[1]);
	return node;
};
addMethodChaining("toArray", (node, count) => array(Array(count).fill(node)));
/**
* This node can be used to group single instances of {@link UniformNode}
* and manage them as a uniform buffer.
*
* In most cases, the predefined nodes `objectGroup`, `renderGroup` and `frameGroup`
* will be used when defining the {@link UniformNode#groupNode} property.
*
* - `objectGroup`: Uniform buffer per object.
* - `renderGroup`: Shared uniform buffer, updated once per render call.
* - `frameGroup`: Shared uniform buffer, updated once per frame.
*
* @augments Node
*/
var UniformGroupNode = class extends Node {
	static get type() {
		return "UniformGroupNode";
	}
	/**
	* Constructs a new uniform group node.
	*
	* @param {string} name - The name of the uniform group node.
	* @param {boolean} [shared=false] - Whether this uniform group node is shared or not.
	* @param {number} [order=1] - Influences the internal sorting.
	* @param {string|null} [updateType=null] - The update type of the uniform group node.
	*/
	constructor(name, shared = false, order = 1, updateType = null) {
		super("string");
		/**
		* The name of the uniform group node.
		*
		* @type {string}
		*/
		this.name = name;
		/**
		* Whether this uniform group node is shared or not.
		*
		* @type {boolean}
		* @default false
		*/
		this.shared = shared;
		/**
		* The sort key that determines the order of this group relative to other
		* uniform groups. Groups with a lower order are placed first. Shared groups
		* typically use a lower order so they precede regular per-object groups.
		*
		* @type {number}
		* @default 1
		*/
		this.order = order;
		/**
		* The update type of the uniform group node.
		*
		* @type {string|null}
		* @default null
		*/
		this.updateType = updateType;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isUniformGroup = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* Marks the uniform group node as needing an update.
	* This will trigger the necessary updates in the rendering process.
	*/
	update() {
		this.needsUpdate = true;
	}
	/**
	* Serializes the uniform group node to a JSON object.
	*
	* @param {Object} data - The object to store the serialized data.
	*/
	serialize(data) {
		super.serialize(data);
		data.name = this.name;
		data.version = this.version;
		data.shared = this.shared;
	}
	/**
	* Deserializes the uniform group node from a JSON object.
	*
	* @param {Object} data - The object containing the serialized data.
	*/
	deserialize(data) {
		super.deserialize(data);
		this.name = data.name;
		this.version = data.version;
		this.shared = data.shared;
	}
};
/**
* TSL function for creating a uniform group node with the given name.
*
* @tsl
* @function
* @param {string} name - The name of the uniform group node.
* @param {number} [order=1] - Influences the internal sorting.
* @param {string|null} [updateType=null] - The update type of the uniform group node.
* @returns {UniformGroupNode}
*/
var uniformGroup = (name, order = 1, updateType = null) => new UniformGroupNode(name, false, order, updateType);
/**
* TSL function for creating a shared uniform group node with the given name and order.
*
* @tsl
* @function
* @param {string} name - The name of the uniform group node.
* @param {number} [order=0] - Influences the internal sorting.
* @param {string|null} [updateType=null] - The update type of the uniform group node.
* @returns {UniformGroupNode}
*/
var sharedUniformGroup = (name, order = 0, updateType = null) => new UniformGroupNode(name, true, order, updateType);
/**
* TSL object that represents a shared uniform group node which is updated once per frame.
*
* @tsl
* @type {UniformGroupNode}
*/
var frameGroup = /*@__PURE__*/ sharedUniformGroup("frame", 0, NodeUpdateType.FRAME);
/**
* TSL object that represents a shared uniform group node which is updated once per render.
*
* @tsl
* @type {UniformGroupNode}
*/
var renderGroup = /*@__PURE__*/ sharedUniformGroup("render", 0, NodeUpdateType.RENDER);
/**
* TSL object that represents a uniform group node which is updated once per object.
*
* @tsl
* @type {UniformGroupNode}
*/
var objectGroup = /*@__PURE__*/ uniformGroup("object", 1, NodeUpdateType.OBJECT);
/**
* Class for representing a uniform.
*
* @augments InputNode
*/
var UniformNode = class extends InputNode {
	static get type() {
		return "UniformNode";
	}
	/**
	* Constructs a new uniform node.
	*
	* @param {any} value - The value of this node. Usually a JS primitive or three.js object (vector, matrix, color, texture).
	* @param {?string} nodeType - The node type. If no explicit type is defined, the node tries to derive the type from its value.
	*/
	constructor(value, nodeType = null) {
		super(value, nodeType);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isUniformNode = true;
		/**
		* The name or label of the uniform.
		*
		* @type {string}
		* @default ''
		*/
		this.name = "";
		/**
		* The uniform group of this uniform. By default, uniforms are
		* managed per object but they might belong to a shared group
		* which is updated per frame or render call.
		*
		* @type {UniformGroupNode}
		*/
		this.groupNode = objectGroup;
	}
	/**
	* Sets the {@link UniformNode#name} property.
	*
	* @param {string} name - The name of the uniform.
	* @return {UniformNode} A reference to this node.
	*/
	setName(name) {
		this.name = name;
		return this;
	}
	/**
	* Sets the {@link UniformNode#name} property.
	*
	* @deprecated
	* @param {string} name - The name of the uniform.
	* @return {UniformNode} A reference to this node.
	*/
	label(name) {
		warn("TSL: \"label()\" has been deprecated. Use \"setName()\" instead.", new StackTrace());
		return this.setName(name);
	}
	/**
	* Sets the {@link UniformNode#groupNode} property.
	*
	* @param {UniformGroupNode} group - The uniform group.
	* @return {UniformNode} A reference to this node.
	*/
	setGroup(group) {
		this.groupNode = group;
		return this;
	}
	/**
	* Returns the {@link UniformNode#groupNode}.
	*
	* @return {UniformGroupNode} The uniform group.
	*/
	getGroup() {
		return this.groupNode;
	}
	/**
	* By default, this method returns the result of {@link Node#getHash} but derived
	* classes might overwrite this method with a different implementation.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {number|string} The uniform hash.
	*/
	getUniformHash(builder) {
		return this.getHash(builder);
	}
	/**
	* Uniform nodes with the same hash share a single uniform. This method returns the node
	* the shared uniform refers to which is the first node registered for the hash.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {UniformNode} The node the shared uniform refers to.
	*/
	getSharedNode(builder) {
		const hash = this.getUniformHash(builder);
		let sharedNode = builder.getNodeFromHash(hash);
		if (sharedNode === void 0) {
			builder.setHashNode(this, hash);
			sharedNode = this;
		}
		return sharedNode;
	}
	onUpdate(callback, updateType) {
		callback = callback.bind(this);
		return super.onUpdate((frame) => {
			const value = callback(frame, this);
			if (value !== void 0) this.value = value;
		}, updateType);
	}
	getInputType(builder) {
		let type = super.getInputType(builder);
		if (type === "bool") type = "uint";
		return type;
	}
	generate(builder, output) {
		const type = this.getNodeType(builder);
		const sharedNode = this.getSharedNode(builder);
		const sharedNodeType = sharedNode.getInputType(builder);
		const nodeUniform = builder.getUniformFromNode(sharedNode, sharedNodeType, builder.shaderStage, this.name || builder.context.nodeName);
		const uniformName = builder.getPropertyName(nodeUniform);
		if (builder.context.nodeName !== void 0) delete builder.context.nodeName;
		let snippet = uniformName;
		if (type === "bool") {
			const nodeData = builder.getDataFromNode(this);
			let propertyName = nodeData.propertyName;
			if (propertyName === void 0) {
				const nodeVar = builder.getVarFromNode(this, null, "bool");
				propertyName = builder.getPropertyName(nodeVar);
				nodeData.propertyName = propertyName;
				snippet = builder.format(uniformName, sharedNodeType, type);
				builder.addLineFlowCode(`${propertyName} = ${snippet}`, this);
			}
			snippet = propertyName;
		}
		return builder.format(snippet, type, output);
	}
};
/**
* TSL function for creating a uniform node.
*
* @tsl
* @function
* @param {any|string} value - The value of this uniform or your type. Usually a JS primitive or three.js object (vector, matrix, color, texture).
* @param {string} [type] - The node type. If no explicit type is defined, the node tries to derive the type from its value.
* @returns {UniformNode}
*/
var uniform = (value, type) => {
	const nodeType = getConstNodeType(type || value);
	if (nodeType === value) value = getValueFromType(nodeType);
	value = getValueFromParameter(value);
	return new UniformNode(value, nodeType);
};
/**
* This class represents a shader property. It can be used
* to explicitly define a property and assign a value to it.
*
* ```js
* const threshold = property( 'float', 'threshold' ).assign( THRESHOLD );
*```
* `PropertyNode` is used by the engine to predefined common material properties
* for TSL code.
*
* @augments Node
*/
var PropertyNode = class extends Node {
	static get type() {
		return "PropertyNode";
	}
	/**
	* Constructs a new property node.
	*
	* @param {string} nodeType - The type of the node.
	* @param {?string} [name=null] - The name of the property in the shader.
	* @param {boolean} [varying=false] - Whether this property is a varying or not.
	* @param {?Node} [placeholderNode=null] - The placeholder node if not assigned.
	*/
	constructor(nodeType, name = null, varying = false, placeholderNode = null) {
		super(nodeType);
		/**
		* The name of the property in the shader. If no name is defined,
		* the node system auto-generates one.
		*
		* @type {?string}
		* @default null
		*/
		this.name = name;
		/**
		* Whether this property is a varying or not.
		*
		* @type {boolean}
		* @default false
		*/
		this.varying = varying;
		/**
		* The placeholder node of the property if it is not assigned.
		*
		* @type {?Node}
		* @default null
		*/
		this.placeholderNode = nodeObject(placeholderNode);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isPropertyNode = true;
		/**
		* This flag is used for global cache.
		*
		* @type {boolean}
		* @default true
		*/
		this.global = true;
	}
	isDeadCode(builder) {
		return this.varying === false && builder.hasReadUsage(this) === false;
	}
	isCacheable() {
		return false;
	}
	getNodeType(builder) {
		const nodeType = super.getNodeType(builder);
		if (nodeType === "output") return builder.getOutputType();
		return nodeType;
	}
	customCacheKey() {
		return hashString(this.type + ":" + (this.name || "") + ":" + (this.varying ? "1" : "0"));
	}
	getHash(builder) {
		return this.name || super.getHash(builder);
	}
	generate(builder) {
		let nodeVar;
		if (this.varying === true) {
			nodeVar = builder.getVaryingFromNode(this, this.name);
			nodeVar.needsInterpolation = true;
		} else {
			nodeVar = builder.getVarFromNode(this, this.name);
			if (this.placeholderNode !== null) {
				if (builder.hasWriteUsage(this) === false) {
					const snippet = this.placeholderNode.build(builder, this.getNodeType(builder));
					builder.addLineFlowCode(`${builder.getPropertyName(nodeVar)} = ${snippet}`, this);
				}
			}
		}
		return builder.getPropertyName(nodeVar);
	}
};
/**
* TSL function for creating a property node.
*
* @tsl
* @function
* @param {string} type - The type of the node.
* @param {?string} [name=null] - The name of the property in the shader.
* @param {?Node} [placeholderNode=null] - The placeholder node if not assigned.
* @returns {PropertyNode}
*/
var property = (type, name, placeholderNode = null) => new PropertyNode(type, name, false, placeholderNode);
/**
* TSL function for creating a varying property node.
*
* @tsl
* @function
* @param {string} type - The type of the node.
* @param {?string} [name=null] - The name of the varying in the shader.
* @param {?Node} [placeholderNode=null] - The placeholder node if not assigned.
* @returns {PropertyNode}
*/
var varyingProperty = (type, name, placeholderNode = null) => new PropertyNode(type, name, true, placeholderNode);
/**
* TSL object that represents the shader variable `DiffuseColor`.
*
* @tsl
* @type {PropertyNode<vec4>}
*/
var diffuseColor = /*@__PURE__*/ nodeImmutable(PropertyNode, "vec4", "DiffuseColor");
/**
* TSL object that represents the shader variable `DiffuseContribution`.
*
* @tsl
* @type {PropertyNode<vec3>}
*/
var diffuseContribution = /*@__PURE__*/ nodeImmutable(PropertyNode, "vec3", "DiffuseContribution");
/**
* TSL object that represents the shader variable `DiffuseRoughness`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var diffuseRoughness = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "DiffuseRoughness");
/**
* TSL object that represents the shader variable `EmissiveColor`.
*
* @tsl
* @type {PropertyNode<vec3>}
*/
var emissive = /*@__PURE__*/ nodeImmutable(PropertyNode, "vec3", "EmissiveColor");
/**
* TSL object that represents the shader variable `Roughness`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var roughness = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "Roughness");
/**
* TSL object that represents the shader variable `Metalness`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var metalness = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "Metalness");
/**
* TSL object that represents the shader variable `Clearcoat`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var clearcoat = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "Clearcoat");
/**
* TSL object that represents the shader variable `ClearcoatRoughness`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var clearcoatRoughness = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "ClearcoatRoughness");
/**
* TSL object that represents the shader variable `Sheen`.
*
* @tsl
* @type {PropertyNode<vec3>}
*/
var sheen = /*@__PURE__*/ nodeImmutable(PropertyNode, "vec3", "Sheen");
/**
* TSL object that represents the shader variable `SheenRoughness`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var sheenRoughness = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "SheenRoughness");
/**
* TSL object that represents the shader variable `Iridescence`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var iridescence = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "Iridescence");
/**
* TSL object that represents the shader variable `IridescenceIOR`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var iridescenceIOR = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "IridescenceIOR");
/**
* TSL object that represents the shader variable `IridescenceThickness`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var iridescenceThickness = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "IridescenceThickness");
/**
* TSL object that represents the shader variable `AlphaT`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var alphaT = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "AlphaT");
/**
* TSL object that represents the shader variable `Anisotropy`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var anisotropy = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "Anisotropy");
/**
* TSL object that represents the shader variable `AnisotropyT`.
*
* @tsl
* @type {PropertyNode<vec3>}
*/
var anisotropyT = /*@__PURE__*/ nodeImmutable(PropertyNode, "vec3", "AnisotropyT");
/**
* TSL object that represents the shader variable `AnisotropyB`.
*
* @tsl
* @type {PropertyNode<vec3>}
*/
var anisotropyB = /*@__PURE__*/ nodeImmutable(PropertyNode, "vec3", "AnisotropyB");
/**
* TSL object that represents the shader variable `SpecularColor`.
*
* @tsl
* @type {PropertyNode<color>}
*/
var specularColor = /*@__PURE__*/ nodeImmutable(PropertyNode, "color", "SpecularColor");
/**
* TSL object that represents the shader variable `SpecularColorBlended`.
*
* @tsl
* @type {PropertyNode<color>}
*/
var specularColorBlended = /*@__PURE__*/ nodeImmutable(PropertyNode, "color", "SpecularColorBlended");
/**
* TSL object that represents the shader variable `SpecularF90`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var specularF90 = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "SpecularF90");
/**
* TSL object that represents the shader variable `Shininess`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var shininess = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "Shininess");
/**
* TSL object that represents the shader variable `Output`.
*
* @tsl
* @type {PropertyNode<vec4>}
*/
var output = /*@__PURE__*/ nodeImmutable(PropertyNode, "output", "Output");
/**
* TSL object that represents the shader variable `dashSize`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var dashSize = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "dashSize");
/**
* TSL object that represents the shader variable `gapSize`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var gapSize = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "gapSize");
/**
* TSL object that represents the shader variable `pointWidth`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var pointWidth = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "pointWidth");
/**
* TSL object that represents the shader variable `IOR`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var ior = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "IOR");
/**
* TSL object that represents the shader variable `Transmission`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var transmission = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "Transmission");
/**
* TSL object that represents the shader variable `Thickness`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var thickness = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "Thickness");
/**
* TSL object that represents the shader variable `AttenuationDistance`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var attenuationDistance = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "AttenuationDistance");
/**
* TSL object that represents the shader variable `AttenuationColor`.
*
* @tsl
* @type {PropertyNode<color>}
*/
var attenuationColor = /*@__PURE__*/ nodeImmutable(PropertyNode, "color", "AttenuationColor");
/**
* TSL object that represents the shader variable `Dispersion`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var dispersion = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "Dispersion");
/**
* TSL object that represents the shader variable `Retroreflectivity`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var retroreflectivity = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "Retroreflectivity");
/**
* TSL object that represents the shader variable `AmbientOcclusion`.
* If no value is assigned to this property, it defaults to a placeholder value of `1.0`.
*
* @tsl
* @type {PropertyNode<float>}
*/
var ambientOcclusion = /*@__PURE__*/ nodeImmutable(PropertyNode, "float", "AmbientOcclusion", false, 1);
/**
* This module represents the call of a {@link FunctionNode}. Developers are usually not confronted
* with this module since they use the predefined TSL syntax `wgslFn` and `glslFn` which encapsulate
* this logic.
*
* @augments Node
*/
var FunctionCallNode = class extends Node {
	static get type() {
		return "FunctionCallNode";
	}
	/**
	* Constructs a new function call node.
	*
	* @param {?FunctionNode} functionNode - The function node.
	* @param {Object<string, Node>} [parameters={}] - The parameters for the function call.
	*/
	constructor(functionNode = null, parameters = {}) {
		super();
		/**
		* The function node.
		*
		* @type {?FunctionNode}
		* @default null
		*/
		this.functionNode = functionNode;
		/**
		* The parameters of the function call.
		*
		* @type {Object<string, Node>}
		* @default {}
		*/
		this.parameters = parameters;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isFunctionCallNode = true;
	}
	/**
	* Whether this call has been set up in the current build.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether this call has been set up.
	*/
	isSetup(builder) {
		return builder.getNodeProperties(this).initialized === true;
	}
	/**
	* Whether the called function is pure, see {@link FunctionNode#isPure}.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether the called function is pure.
	*/
	isPure(builder) {
		return this.functionNode.isPure(builder);
	}
	setup(builder) {
		if (this.isPure(builder) === false) builder.getNodeProperties(this).callsFunction = true;
		return super.setup(builder);
	}
	/**
	* Sets the parameters of the function call node.
	*
	* @param {Object<string, Node>} parameters - The parameters to set.
	* @return {FunctionCallNode} A reference to this node.
	*/
	setParameters(parameters) {
		this.parameters = parameters;
		return this;
	}
	/**
	* Returns the parameters of the function call node.
	*
	* @return {Object<string, Node>} The parameters of this node.
	*/
	getParameters() {
		return this.parameters;
	}
	/**
	* Returns the type of this function call node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @returns {string} The type of this node.
	*/
	generateNodeType(builder) {
		return this.functionNode.getNodeType(builder);
	}
	/**
	* Returns the function node of this function call node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} [name] - The name of the member.
	* @returns {string} The type of the member.
	*/
	getMemberType(builder, name) {
		return this.functionNode.getMemberType(builder, name);
	}
	generate(builder, output) {
		const type = this.getNodeType(builder);
		const isStatement = output === "void" || type === "void";
		const nodeData = builder.getDataFromNode(this);
		if (isStatement && nodeData.statementGenerated === true) return "";
		const params = [];
		const functionNode = builder.getFunctionNode(this.functionNode);
		const inputs = functionNode.getInputs(builder);
		const parameters = this.parameters;
		const generateInput = (node, inputNode) => {
			const type = inputNode.type;
			const pointer = type === "pointer";
			let output;
			if (pointer) output = "&" + node.build(builder);
			else output = node.build(builder, type);
			return output;
		};
		if (Array.isArray(parameters)) {
			if (parameters.length > inputs.length) {
				error("TSL: The number of provided parameters exceeds the expected number of inputs in 'Fn()'.");
				parameters.length = inputs.length;
			} else if (parameters.length < inputs.length) {
				error("TSL: The number of provided parameters is less than the expected number of inputs in 'Fn()'.");
				while (parameters.length < inputs.length) parameters.push(float(0));
			}
			for (let i = 0; i < parameters.length; i++) params.push(generateInput(parameters[i], inputs[i]));
		} else for (const inputNode of inputs) {
			const node = parameters[inputNode.name];
			if (node !== void 0) params.push(generateInput(node, inputNode));
			else {
				error(`TSL: Input '${inputNode.name}' not found in \'Fn()\'.`);
				params.push(generateInput(float(0), inputNode));
			}
		}
		const snippet = `${functionNode.build(builder, "property")}( ${params.join(", ")} )`;
		if (isStatement) {
			builder.addFlowCode(`\n${builder.tab}${snippet};\n\n`);
			nodeData.statementGenerated = true;
			return "";
		}
		return builder.format(snippet, type, output);
	}
};
var call = (func, ...params) => {
	params = params.length > 1 || params[0] && params[0].isNode === true ? nodeArray(params) : nodeObjects(params[0]);
	return new FunctionCallNode(nodeObject(func), params);
};
addMethodChaining("call", call);
var _vectorOperators = {
	"==": "equal",
	"!=": "notEqual",
	"<": "lessThan",
	">": "greaterThan",
	"<=": "lessThanEqual",
	">=": "greaterThanEqual",
	"%": "mod"
};
/**
* This node represents basic mathematical and logical operations like addition,
* subtraction or comparisons (e.g. `equal()`).
*
* @augments Node
*/
var OperatorNode = class OperatorNode extends Node {
	static get type() {
		return "OperatorNode";
	}
	/**
	* Constructs a new operator node.
	*
	* @param {string} op - The operator.
	* @param {Node} aNode - The first input.
	* @param {Node} bNode - The second input.
	* @param {...Node} params - Additional input parameters.
	*/
	constructor(op, aNode, bNode, ...params) {
		super();
		if (params.length > 0) {
			let finalOp = new OperatorNode(op, aNode, bNode);
			for (let i = 0; i < params.length - 1; i++) finalOp = new OperatorNode(op, finalOp, params[i]);
			aNode = finalOp;
			bNode = params[params.length - 1];
		}
		/**
		* The operator.
		*
		* @type {string}
		*/
		this.op = op;
		/**
		* The first input.
		*
		* @type {Node}
		*/
		this.aNode = aNode;
		/**
		* The second input.
		*
		* @type {Node}
		*/
		this.bNode = bNode;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isOperatorNode = true;
	}
	/**
	* Returns the operator method name.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} output - The output type.
	* @returns {string} The operator method name.
	*/
	getOperatorMethod(builder, output) {
		return builder.getMethod(_vectorOperators[this.op], output);
	}
	/**
	* This method is overwritten since the node type is inferred from the operator
	* and the input node types.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {?string} [output=null] - The output type.
	* @return {string} The node type.
	*/
	generateNodeType(builder, output = null) {
		const op = this.op;
		const aNode = this.aNode;
		const bNode = this.bNode;
		const typeA = aNode.getNodeType(builder);
		const typeB = bNode ? bNode.getNodeType(builder) : null;
		if (typeA === "void" || typeB === "void") return output || "void";
		else if (op === "~" || op === "&" || op === "|" || op === "^" || op === ">>" || op === "<<") return builder.getIntegerType(typeA);
		else if (op === "&&" || op === "||" || op === "^^") return "bool";
		else if (op === "!") {
			const typeLength = builder.getTypeLength(typeA);
			return typeLength > 1 ? `bvec${typeLength}` : "bool";
		} else if (op === "==" || op === "!=" || op === "<" || op === ">" || op === "<=" || op === ">=") {
			const typeLength = Math.max(builder.getTypeLength(typeA), builder.getTypeLength(typeB));
			return typeLength > 1 ? `bvec${typeLength}` : "bool";
		} else if (typeB === null) return typeA;
		else {
			if (builder.isMatrix(typeA)) {
				if (builder.isScalar(typeB)) return typeA;
				else if (builder.isVector(typeB)) return builder.getVectorFromMatrix(typeA);
				else if (builder.isMatrix(typeB)) return typeA;
			} else if (builder.isMatrix(typeB)) {
				if (builder.isScalar(typeA)) return typeB;
				else if (builder.isVector(typeA)) return builder.getVectorFromMatrix(typeB);
			}
			const type = builder.getTypeLength(typeB) > builder.getTypeLength(typeA) ? typeB : typeA;
			const promotedType = builder.getPromotedComponentType(aNode, bNode);
			return builder.changeComponentType(type, promotedType);
		}
	}
	generate(builder, output) {
		const op = this.op;
		const { aNode, bNode } = this;
		const type = this.getNodeType(builder, output);
		let typeA = null;
		let typeB = null;
		if (type !== "void") {
			typeA = aNode.getNodeType(builder);
			typeB = bNode ? bNode.getNodeType(builder) : null;
			if (op === "<" || op === ">" || op === "<=" || op === ">=" || op === "==" || op === "!=") {
				const length = Math.max(builder.getTypeLength(typeA), builder.getTypeLength(typeB));
				typeA = typeB = builder.getTypeFromLength(length, builder.getPromotedComponentType(aNode, bNode));
			} else if (op === ">>" || op === "<<") {
				typeA = type;
				typeB = builder.changeComponentType(typeB, "uint");
			} else if (builder.isMatrix(typeA)) {
				if (builder.isScalar(typeB)) typeB = "float";
				else if (builder.isVector(typeB)) typeB = builder.getVectorFromMatrix(typeA);
				else if (builder.isMatrix(typeB));
				else typeA = typeB = type;
			} else if (builder.isMatrix(typeB)) {
				if (builder.isScalar(typeA)) typeA = "float";
				else if (builder.isVector(typeA)) typeA = builder.getVectorFromMatrix(typeB);
				else typeA = typeB = type;
			} else typeA = typeB = type;
		} else typeA = typeB = type;
		const a = aNode.build(builder, typeA);
		const b = bNode ? bNode.build(builder, typeB) : null;
		const fnOpSnippet = builder.getFunctionOperator(op);
		if (output !== "void") {
			const isGLSL = builder.renderer.coordinateSystem === WebGLCoordinateSystem;
			if (op === "==" || op === "!=" || op === "<" || op === ">" || op === "<=" || op === ">=") {
				if (isGLSL) {
					if (builder.isVector(typeA)) return builder.format(`${this.getOperatorMethod(builder, output)}( ${a}, ${b} )`, type, output);
					else return builder.format(`( ${a} ${op} ${b} )`, type, output);
				} else return builder.format(`( ${a} ${op} ${b} )`, type, output);
			} else if (op === "%") {
				if (builder.isInteger(typeB)) return builder.format(`( ${a} % ${b} )`, type, output);
				else return builder.format(`${this.getOperatorMethod(builder, type)}( ${a}, ${b} )`, type, output);
			} else if (op === "!") {
				if (isGLSL && builder.isVector(typeA)) return builder.format(`not( ${a} )`, output);
				else return builder.format(`( ${op} ${a} )`, typeA, output);
			} else if (op === "~") return builder.format(`( ${op} ${a} )`, typeA, output);
			else if (fnOpSnippet) return builder.format(`${fnOpSnippet}( ${a}, ${b} )`, type, output);
			else if (builder.isMatrix(typeA) && builder.isScalar(typeB)) return builder.format(`( ${b} ${op} ${a} )`, type, output);
			else if (builder.isScalar(typeA) && builder.isMatrix(typeB)) return builder.format(`${a} ${op} ${b}`, type, output);
			else {
				let snippet = `( ${a} ${op} ${b} )`;
				if (!isGLSL && type === "bool" && builder.isVector(typeA) && builder.isVector(typeB)) snippet = `all${snippet}`;
				return builder.format(snippet, type, output);
			}
		} else if (typeA !== "void") {
			if (fnOpSnippet) return builder.format(`${fnOpSnippet}( ${a}, ${b} )`, type, output);
			else if (builder.isMatrix(typeA) && builder.isScalar(typeB)) return builder.format(`${b} ${op} ${a}`, type, output);
			else return builder.format(`${a} ${op} ${b}`, type, output);
		}
	}
	serialize(data) {
		super.serialize(data);
		data.op = this.op;
	}
	deserialize(data) {
		super.deserialize(data);
		this.op = data.op;
	}
};
/**
* Returns the addition of two or more value.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @param {...Node} params - Additional input parameters.
* @returns {OperatorNode}
*/
var add = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "+").setParameterLength(2, 1e400).setName("add");
/**
* Returns the subtraction of two or more value.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @param {...Node} params - Additional input parameters.
* @returns {OperatorNode}
*/
var sub = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "-").setParameterLength(2, 1e400).setName("sub");
/**
* Returns the multiplication of two or more value.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @param {...Node} params - Additional input parameters.
* @returns {OperatorNode}
*/
var mul = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "*").setParameterLength(2, 1e400).setName("mul");
/**
* Returns the division of two or more value.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @param {...Node} params - Additional input parameters.
* @returns {OperatorNode}
*/
var div = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "/").setParameterLength(2, 1e400).setName("div");
/**
* Computes the remainder of dividing the first node by the second one. Float operands
* use floored modulo (`a - b * floor( a / b )`, the result has the sign of `b`), integer
* operands use the `%` operator (truncated remainder with WebGPU, undefined for negative
* operands with WebGL).
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var mod = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "%").setParameterLength(2).setName("mod");
/**
* Checks if two nodes are equal.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var equal = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "==").setParameterLength(2).setName("equal");
/**
* Checks if two nodes are not equal.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var notEqual = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "!=").setParameterLength(2).setName("notEqual");
/**
* Checks if the first node is less than the second.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var lessThan = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "<").setParameterLength(2).setName("lessThan");
/**
* Checks if the first node is greater than the second.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var greaterThan = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, ">").setParameterLength(2).setName("greaterThan");
/**
* Checks if the first node is less than or equal to the second.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var lessThanEqual = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "<=").setParameterLength(2).setName("lessThanEqual");
/**
* Checks if the first node is greater than or equal to the second.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var greaterThanEqual = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, ">=").setParameterLength(2).setName("greaterThanEqual");
/**
* Performs a logical AND operation on multiple nodes.
*
* @tsl
* @function
* @param {...Node} nodes - The input nodes to be combined using AND.
* @returns {OperatorNode}
*/
var and = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "&&").setParameterLength(2, 1e400).setName("and");
/**
* Performs a logical OR operation on multiple nodes.
*
* @tsl
* @function
* @param {...Node} nodes - The input nodes to be combined using OR.
* @returns {OperatorNode}
*/
var or = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "||").setParameterLength(2, 1e400).setName("or");
/**
* Performs logical NOT on a node.
*
* @tsl
* @function
* @param {Node} value - The value.
* @returns {OperatorNode}
*/
var not = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "!").setParameterLength(1).setName("not");
/**
* Performs logical XOR on two nodes.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var xor = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "^^").setParameterLength(2).setName("xor");
/**
* Performs bitwise AND on two nodes.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var bitAnd = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "&").setParameterLength(2).setName("bitAnd");
/**
* Performs bitwise NOT on a node.
*
* @tsl
* @function
* @param {Node} a - The input value.
* @returns {OperatorNode}
*/
var bitNot = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "~").setParameterLength(1).setName("bitNot");
/**
* Performs bitwise OR on two nodes.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var bitOr = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "|").setParameterLength(2).setName("bitOr");
/**
* Performs bitwise XOR on two nodes.
*
* @tsl
* @function
* @param {Node} a - The first input.
* @param {Node} b - The second input.
* @returns {OperatorNode}
*/
var bitXor = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "^").setParameterLength(2).setName("bitXor");
/**
* Shifts a node to the left.
*
* @tsl
* @function
* @param {Node} a - The node to shift.
* @param {Node} b - The value to shift.
* @returns {OperatorNode}
*/
var shiftLeft = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, "<<").setParameterLength(2).setName("shiftLeft");
/**
* Shifts a node to the right.
*
* @tsl
* @function
* @param {Node} a - The node to shift.
* @param {Node} b - The value to shift.
* @returns {OperatorNode}
*/
var shiftRight = /*@__PURE__*/ nodeProxyAssignable(OperatorNode, ">>").setParameterLength(2).setName("shiftRight");
/**
* Increments a node by 1.
*
* @tsl
* @function
* @param {Node} a - The node to increment.
* @returns {OperatorNode}
*/
var incrementBefore = /*@__PURE__*/ Fn(([a]) => {
	a.addAssign(1);
	return a;
});
/**
* Decrements a node by 1.
*
* @tsl
* @function
* @param {Node} a - The node to decrement.
* @returns {OperatorNode}
*/
var decrementBefore = /*@__PURE__*/ Fn(([a]) => {
	a.subAssign(1);
	return a;
});
/**
* Increments a node by 1 and returns the previous value.
*
* @tsl
* @function
* @param {Node} a - The node to increment.
* @returns {OperatorNode}
*/
var increment = /*@__PURE__*/ Fn(([a]) => {
	const temp = int(a).toConst();
	a.addAssign(1);
	return temp;
});
/**
* Decrements a node by 1 and returns the previous value.
*
* @tsl
* @function
* @param {Node} a - The node to decrement.
* @returns {OperatorNode}
*/
var decrement = /*@__PURE__*/ Fn(([a]) => {
	const temp = int(a).toConst();
	a.subAssign(1);
	return temp;
});
addMethodChaining("add", add);
addMethodChaining("sub", sub);
addMethodChaining("mul", mul);
addMethodChaining("div", div);
addMethodChaining("mod", mod);
addMethodChaining("equal", equal);
addMethodChaining("notEqual", notEqual);
addMethodChaining("lessThan", lessThan);
addMethodChaining("greaterThan", greaterThan);
addMethodChaining("lessThanEqual", lessThanEqual);
addMethodChaining("greaterThanEqual", greaterThanEqual);
addMethodChaining("and", and);
addMethodChaining("or", or);
addMethodChaining("not", not);
addMethodChaining("xor", xor);
addMethodChaining("bitAnd", bitAnd);
addMethodChaining("bitNot", bitNot);
addMethodChaining("bitOr", bitOr);
addMethodChaining("bitXor", bitXor);
addMethodChaining("shiftLeft", shiftLeft);
addMethodChaining("shiftRight", shiftRight);
addMethodChaining("incrementBefore", incrementBefore);
addMethodChaining("decrementBefore", decrementBefore);
addMethodChaining("increment", increment);
addMethodChaining("decrement", decrement);
/**
* This node represents a variety of mathematical methods available in shaders.
* They are divided into three categories:
*
* - Methods with one input like `sin`, `cos` or `normalize`.
* - Methods with two inputs like `dot`, `cross` or `pow`.
* - Methods with three inputs like `mix`, `clamp` or `smoothstep`.
*
* @augments Node
*/
var MathNode = class MathNode extends Node {
	static get type() {
		return "MathNode";
	}
	/**
	* Constructs a new math node.
	*
	* @param {string} method - The method name.
	* @param {Node} aNode - The first input.
	* @param {?Node} [bNode=null] - The second input.
	* @param {?Node} [cNode=null] - The third input.
	*/
	constructor(method, aNode, bNode = null, cNode = null) {
		super();
		if ((method === MathNode.MAX || method === MathNode.MIN) && arguments.length > 3) {
			let finalOp = new MathNode(method, aNode, bNode);
			for (let i = 3; i < arguments.length - 1; i++) finalOp = new MathNode(method, finalOp, arguments[i]);
			aNode = finalOp;
			bNode = arguments[arguments.length - 1];
			cNode = null;
		}
		/**
		* The method name.
		*
		* @type {string}
		*/
		this.method = method;
		/**
		* The first input.
		*
		* @type {Node}
		*/
		this.aNode = aNode;
		/**
		* The second input.
		*
		* @type {?Node}
		* @default null
		*/
		this.bNode = bNode;
		/**
		* The third input.
		*
		* @type {?Node}
		* @default null
		*/
		this.cNode = cNode;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isMathNode = true;
	}
	/**
	* The input type is inferred from the node types of the input nodes.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType(builder) {
		const aType = this.aNode.getNodeType(builder);
		const bType = this.bNode ? this.bNode.getNodeType(builder) : null;
		const cType = this.cNode ? this.cNode.getNodeType(builder) : null;
		const aLen = builder.isMatrix(aType) ? 0 : builder.getTypeLength(aType);
		const bLen = builder.isMatrix(bType) ? 0 : builder.getTypeLength(bType);
		const cLen = builder.isMatrix(cType) ? 0 : builder.getTypeLength(cType);
		let type;
		if (aLen > bLen && aLen > cLen) type = aType;
		else if (bLen > cLen) type = bType;
		else if (cLen > aLen) type = cType;
		else type = aType;
		if (builder.isMatrix(type)) return type;
		const promotedType = _floatMethods.has(this.method) ? "float" : builder.getPromotedComponentType(this.aNode, this.bNode, this.cNode);
		return builder.changeComponentType(type, promotedType);
	}
	/**
	* The selected method as well as the input type determine the node type of this node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		const method = this.method;
		if (method === MathNode.LENGTH || method === MathNode.DISTANCE || method === MathNode.DOT || method === MathNode.DETERMINANT) return "float";
		else if (method === MathNode.CROSS) return "vec3";
		else if (method === MathNode.ALL || method === MathNode.ANY) return "bool";
		else if (method === MathNode.EQUALS) return builder.changeComponentType(this.aNode.getNodeType(builder), "bool");
		else return this.getInputType(builder);
	}
	setup(builder) {
		const { aNode, bNode, method } = this;
		let outputNode = null;
		if (method === MathNode.ONE_MINUS) outputNode = sub(1, aNode);
		else if (method === MathNode.RECIPROCAL) outputNode = div(float(1), aNode);
		else if (method === MathNode.DIFFERENCE) outputNode = abs(sub(aNode, bNode));
		else if (method === MathNode.TRANSFORM_DIRECTION) {
			let matrixNode, directionNode;
			if (builder.isMatrix(aNode.getNodeType(builder))) {
				matrixNode = aNode;
				directionNode = bNode;
			} else {
				matrixNode = bNode;
				directionNode = aNode;
			}
			outputNode = normalize(mul(matrixNode, vec4(vec3(directionNode), 0)).xyz);
		}
		if (outputNode !== null) return outputNode;
		else return super.setup(builder);
	}
	generate(builder, output) {
		if (builder.getNodeProperties(this).outputNode) return super.generate(builder, output);
		let method = this.method;
		const type = this.getNodeType(builder);
		const inputType = this.getInputType(builder);
		const a = this.aNode;
		const b = this.bNode;
		const c = this.cNode;
		const coordinateSystem = builder.renderer.coordinateSystem;
		if (method === MathNode.NEGATE) return builder.format("( - " + a.build(builder, inputType) + " )", type, output);
		else {
			const params = [];
			if (method === MathNode.CROSS) params.push(a.build(builder, type), b.build(builder, type));
			else if (coordinateSystem === 2e3 && method === MathNode.STEP) params.push(a.build(builder, builder.getTypeLength(a.getNodeType(builder)) === 1 ? "float" : inputType), b.build(builder, inputType));
			else if (coordinateSystem === 2e3 && (method === MathNode.MIN || method === MathNode.MAX)) params.push(a.build(builder, inputType), b.build(builder, builder.getTypeLength(b.getNodeType(builder)) === 1 ? builder.getComponentType(inputType) : inputType));
			else if (method === MathNode.REFRACT) params.push(a.build(builder, inputType), b.build(builder, inputType), c.build(builder, "float"));
			else if (method === MathNode.MIX) params.push(a.build(builder, inputType), b.build(builder, inputType), c.build(builder, builder.getTypeLength(c.getNodeType(builder)) === 1 ? "float" : inputType));
			else {
				if (coordinateSystem === 2001 && method === MathNode.ATAN && b !== null) method = "atan2";
				if (builder.shaderStage !== "fragment" && (method === MathNode.DFDX || method === MathNode.DFDY)) {
					error(`TSL: '${method}' is not supported in the ${builder.shaderStage} stage.`, this.stackTrace);
					method = "/*" + method + "*/";
				}
				params.push(a.build(builder, inputType));
				if (b !== null) params.push(b.build(builder, inputType));
				if (c !== null) params.push(c.build(builder, inputType));
			}
			return builder.format(`${builder.getMethod(method, type)}( ${params.join(", ")} )`, type, output);
		}
	}
	serialize(data) {
		super.serialize(data);
		data.method = this.method;
	}
	deserialize(data) {
		super.deserialize(data);
		this.method = data.method;
	}
};
MathNode.ALL = "all";
MathNode.ANY = "any";
MathNode.RADIANS = "radians";
MathNode.DEGREES = "degrees";
MathNode.EXP = "exp";
MathNode.EXP2 = "exp2";
MathNode.LOG = "log";
MathNode.LOG2 = "log2";
MathNode.SQRT = "sqrt";
MathNode.INVERSE_SQRT = "inversesqrt";
MathNode.FLOOR = "floor";
MathNode.CEIL = "ceil";
MathNode.NORMALIZE = "normalize";
MathNode.FRACT = "fract";
MathNode.SIN = "sin";
MathNode.SINH = "sinh";
MathNode.COS = "cos";
MathNode.COSH = "cosh";
MathNode.TAN = "tan";
MathNode.TANH = "tanh";
MathNode.ASIN = "asin";
MathNode.ASINH = "asinh";
MathNode.ACOS = "acos";
MathNode.ACOSH = "acosh";
MathNode.ATAN = "atan";
MathNode.ATANH = "atanh";
MathNode.ABS = "abs";
MathNode.SIGN = "sign";
MathNode.LENGTH = "length";
MathNode.NEGATE = "negate";
MathNode.ONE_MINUS = "oneMinus";
MathNode.DFDX = "dFdx";
MathNode.DFDY = "dFdy";
MathNode.ROUND = "round";
MathNode.RECIPROCAL = "reciprocal";
MathNode.TRUNC = "trunc";
MathNode.FWIDTH = "fwidth";
MathNode.TRANSPOSE = "transpose";
MathNode.DETERMINANT = "determinant";
MathNode.INVERSE = "inverse";
MathNode.EQUALS = "equals";
MathNode.MIN = "min";
MathNode.MAX = "max";
MathNode.STEP = "step";
MathNode.REFLECT = "reflect";
MathNode.DISTANCE = "distance";
MathNode.DIFFERENCE = "difference";
MathNode.DOT = "dot";
MathNode.CROSS = "cross";
MathNode.POW = "pow";
MathNode.TRANSFORM_DIRECTION = "transformDirection";
MathNode.MIX = "mix";
MathNode.CLAMP = "clamp";
MathNode.REFRACT = "refract";
MathNode.SMOOTHSTEP = "smoothstep";
MathNode.FACEFORWARD = "faceforward";
var _floatMethods = /* @__PURE__ */ new Set([
	MathNode.RADIANS,
	MathNode.DEGREES,
	MathNode.EXP,
	MathNode.EXP2,
	MathNode.LOG,
	MathNode.LOG2,
	MathNode.SQRT,
	MathNode.INVERSE_SQRT,
	MathNode.FLOOR,
	MathNode.CEIL,
	MathNode.NORMALIZE,
	MathNode.FRACT,
	MathNode.SIN,
	MathNode.SINH,
	MathNode.COS,
	MathNode.COSH,
	MathNode.TAN,
	MathNode.TANH,
	MathNode.ASIN,
	MathNode.ASINH,
	MathNode.ACOS,
	MathNode.ACOSH,
	MathNode.ATAN,
	MathNode.ATANH,
	MathNode.LENGTH,
	MathNode.DFDX,
	MathNode.DFDY,
	MathNode.ROUND,
	MathNode.TRUNC,
	MathNode.FWIDTH,
	MathNode.RECIPROCAL,
	MathNode.STEP,
	MathNode.REFLECT,
	MathNode.DISTANCE,
	MathNode.DOT,
	MathNode.CROSS,
	MathNode.POW,
	MathNode.MIX,
	MathNode.REFRACT,
	MathNode.SMOOTHSTEP,
	MathNode.FACEFORWARD
]);
/**
* A small value used to handle floating-point precision errors.
*
* @tsl
* @type {Node<float>}
*/
var EPSILON = /*@__PURE__*/ float(1e-6);
/**
* A large finite value (`1e6`) used as a stand-in for infinity.
*
* @tsl
* @type {Node<float>}
*/
var INFINITY = /*@__PURE__*/ float(1e6);
/**
* Represents PI.
*
* @tsl
* @type {Node<float>}
*/
var PI = /*@__PURE__*/ float(Math.PI);
/**
* Represents PI * 2. Please use the non-deprecated version `TWO_PI`.
*
* @tsl
* @deprecated
* @type {Node<float>}
*/
var PI2 = /*@__PURE__*/ float(Math.PI * 2);
/**
* Represents PI * 2.
*
* @tsl
* @type {Node<float>}
*/
var TWO_PI = /*@__PURE__*/ float(Math.PI * 2);
/**
* Represents PI / 2.
*
* @tsl
* @type {Node<float>}
*/
var HALF_PI = /*@__PURE__*/ float(Math.PI * .5);
/**
* Returns `true` if all components of `x` are `true`.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node<bool>}
*/
var all = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ALL).setParameterLength(1);
/**
* Returns `true` if any components of `x` are `true`.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node<bool>}
*/
var any = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ANY).setParameterLength(1);
/**
* Converts a quantity in degrees to radians.
*
* @tsl
* @function
* @param {Node | number} x - The input in degrees.
* @returns {Node}
*/
var radians = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.RADIANS).setParameterLength(1);
/**
* Convert a quantity in radians to degrees.
*
* @tsl
* @function
* @param {Node | number} x - The input in radians.
* @returns {Node}
*/
var degrees = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.DEGREES).setParameterLength(1);
/**
* Returns the natural exponentiation of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var exp = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.EXP).setParameterLength(1);
/**
* Returns 2 raised to the power of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var exp2 = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.EXP2).setParameterLength(1);
/**
* Returns the natural logarithm of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var log = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.LOG).setParameterLength(1);
/**
* Returns the base 2 logarithm of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var log2 = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.LOG2).setParameterLength(1);
/**
* Returns the square root of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var sqrt = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.SQRT).setParameterLength(1);
/**
* Returns the inverse of the square root of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var inverseSqrt = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.INVERSE_SQRT).setParameterLength(1);
/**
* Finds the nearest integer less than or equal to the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var floor = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.FLOOR).setParameterLength(1);
/**
* Finds the nearest integer that is greater than or equal to the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var ceil = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.CEIL).setParameterLength(1);
/**
* Calculates the unit vector in the same direction as the original vector.
*
* @tsl
* @function
* @param {Node} x - The input vector.
* @returns {Node}
*/
var normalize = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.NORMALIZE).setParameterLength(1);
/**
* Computes the fractional part of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var fract = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.FRACT).setParameterLength(1);
/**
* Returns the sine of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var sin = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.SIN).setParameterLength(1);
/**
* Returns the hyperbolic sine of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var sinh = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.SINH).setParameterLength(1);
/**
* Returns the cosine of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var cos = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.COS).setParameterLength(1);
/**
* Returns the hyperbolic cosine of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var cosh = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.COSH).setParameterLength(1);
/**
* Returns the tangent of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var tan = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.TAN).setParameterLength(1);
/**
* Returns the hyperbolic tangent of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var tanh = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.TANH).setParameterLength(1);
/**
* Returns the arcsine of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var asin = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ASIN).setParameterLength(1);
/**
* Returns the inverse hyperbolic sine of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var asinh = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ASINH).setParameterLength(1);
/**
* Returns the arccosine of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var acos = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ACOS).setParameterLength(1);
/**
* Returns the inverse hyperbolic cosine of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var acosh = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ACOSH).setParameterLength(1);
/**
* Returns the arc-tangent of the parameter.
* If two parameters are provided, the result is `atan2( y, x )`.
*
* @tsl
* @function
* @param {Node | number} y - The y parameter.
* @param {?(Node | number)} [x] - The x parameter.
* @returns {Node}
*/
var atan = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ATAN).setParameterLength(1, 2);
/**
* Returns the inverse hyperbolic tangent of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var atanh = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ATANH).setParameterLength(1);
/**
* Returns the absolute value of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var abs = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ABS).setParameterLength(1);
/**
* Extracts the sign of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var sign = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.SIGN).setParameterLength(1);
/**
* Calculates the length of a vector.
*
* @tsl
* @function
* @param {Node} x - The parameter.
* @returns {Node<float>}
*/
var length = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.LENGTH).setParameterLength(1);
/**
* Negates the value of the parameter (-x).
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var negate = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.NEGATE).setParameterLength(1);
/**
* Return `1` minus the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var oneMinus = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ONE_MINUS).setParameterLength(1);
/**
* Returns the partial derivative of the parameter with respect to x.
* Only available in the fragment stage.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var dFdx = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.DFDX).setParameterLength(1);
/**
* Returns the partial derivative of the parameter with respect to y.
* Only available in the fragment stage.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var dFdy = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.DFDY).setParameterLength(1);
/**
* Rounds the parameter to the nearest integer.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var round = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.ROUND).setParameterLength(1);
/**
* Returns the reciprocal of the parameter `(1/x)`.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var reciprocal = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.RECIPROCAL).setParameterLength(1);
/**
* Truncates the parameter, removing the fractional part.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var trunc = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.TRUNC).setParameterLength(1);
/**
* Returns the sum of the absolute derivatives in x and y.
* Only available in the fragment stage.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @returns {Node}
*/
var fwidth = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.FWIDTH).setParameterLength(1);
/**
* Returns the transpose of a matrix.
*
* @tsl
* @function
* @param {Node<mat2|mat3|mat4>} x - The parameter.
* @returns {Node}
*/
var transpose = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.TRANSPOSE).setParameterLength(1);
/**
* Returns the determinant of a matrix.
*
* @tsl
* @function
* @param {Node<mat2|mat3|mat4>} x - The parameter.
* @returns {Node<float>}
*/
var determinant = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.DETERMINANT).setParameterLength(1);
/**
* Returns the inverse of a matrix.
*
* @tsl
* @function
* @param {Node<mat2|mat3|mat4>} x - The parameter.
* @returns {Node<mat2|mat3|mat4>}
*/
var inverse = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.INVERSE).setParameterLength(1);
/**
* Returns the least of the given values.
*
* @tsl
* @function
* @param {...(Node | number)} values - The values to compare.
* @returns {Node}
*/
var min = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.MIN).setParameterLength(2, 1e400);
/**
* Returns the greatest of the given values.
*
* @tsl
* @function
* @param {...(Node | number)} values - The values to compare.
* @returns {Node}
*/
var max = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.MAX).setParameterLength(2, 1e400);
/**
* Generate a step function by comparing two values. Returns `0` if `x < edge`,
* otherwise `1`. When method chained, the receiver is `x`: `x.step( edge )`.
*
* @tsl
* @function
* @param {Node | number} edge - The edge value.
* @param {Node | number} x - The value to compare.
* @returns {Node}
*/
var step = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.STEP).setParameterLength(2);
/**
* Calculates the reflection direction for an incident vector.
*
* @tsl
* @function
* @param {Node<vec2|vec3|vec4>} I - The incident vector.
* @param {Node<vec2|vec3|vec4>} N - The normal vector.
* @returns {Node<vec2|vec3|vec4>}
*/
var reflect = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.REFLECT).setParameterLength(2);
/**
* Calculates the distance between two points.
*
* @tsl
* @function
* @param {Node<vec2|vec3|vec4>} x - The first point.
* @param {Node<vec2|vec3|vec4>} y - The second point.
* @returns {Node<float>}
*/
var distance = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.DISTANCE).setParameterLength(2);
/**
* Calculates the absolute difference between two values.
*
* @tsl
* @function
* @param {Node | number} x - The first parameter.
* @param {Node | number} y - The second parameter.
* @returns {Node}
*/
var difference = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.DIFFERENCE).setParameterLength(2);
/**
* Calculates the dot product of two vectors.
*
* @tsl
* @function
* @param {Node<vec2|vec3|vec4>} x - The first vector.
* @param {Node<vec2|vec3|vec4>} y - The second vector.
* @returns {Node<float>}
*/
var dot = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.DOT).setParameterLength(2);
/**
* Calculates the cross product of two vectors.
*
* @tsl
* @function
* @param {Node<vec3>} x - The first vector.
* @param {Node<vec3>} y - The second vector.
* @returns {Node<vec3>}
*/
var cross = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.CROSS).setParameterLength(2);
/**
* Return the value of the first parameter raised to the power of the second one.
*
* @tsl
* @function
* @param {Node | number} x - The first parameter.
* @param {Node | number} y - The second parameter.
* @returns {Node}
*/
var pow = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.POW).setParameterLength(2);
/**
* Returns the square of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The first parameter.
* @returns {Node}
*/
var pow2 = (x) => mul(x, x);
/**
* Returns the cube of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The first parameter.
* @returns {Node}
*/
var pow3 = (x) => mul(x, x, x);
/**
* Returns the fourth power of the parameter.
*
* @tsl
* @function
* @param {Node | number} x - The first parameter.
* @returns {Node}
*/
var pow4 = (x) => mul(x, x, x, x);
/**
* Transforms the direction of a vector by a matrix and then normalizes the result.
*
* @tsl
* @function
* @param {Node<vec2|vec3|vec4>} direction - The direction vector.
* @param {Node<mat2|mat3|mat4>} matrix - The transformation matrix.
* @returns {Node}
*/
var transformDirection = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.TRANSFORM_DIRECTION).setParameterLength(2);
/**
* Transforms a normal vector by the view matrix and then normalizes the result.
*
* The upper-left 3x3 of the view matrix is assumed to be orthonormal, so the
* normal can be transformed directly without involving the normal matrix.
*
* @tsl
* @function
* @param {Node<vec3>} normal - The normal vector, given in world space.
* @param {Node<mat3|mat4>} viewMatrix - The view matrix.
* @returns {Node<vec3>} The normal vector in view space.
*/
var transformNormalByViewMatrix = (normal, viewMatrix) => normalize(mul(viewMatrix, vec4(vec3(normal), 0)).xyz);
/**
* Transforms a normal vector by the inverse of the view matrix and then normalizes the result.
*
* The upper-left 3x3 of the view matrix is assumed to be orthonormal, so post-multiplying
* by the view matrix is equivalent to pre-multiplying by its inverse.
*
* @tsl
* @function
* @param {Node<vec3>} normal - The normal vector, given in view space.
* @param {Node<mat3|mat4>} viewMatrix - The view matrix.
* @returns {Node<vec3>} The normal vector in world space.
*/
var transformNormalByInverseViewMatrix = (normal, viewMatrix) => normalize(vec4(vec3(normal), 0).mul(viewMatrix).xyz);
/**
* Returns the cube root of a number.
*
* @tsl
* @function
* @param {Node | number} a - The first parameter.
* @returns {Node}
*/
var cbrt = (a) => mul(sign(a), pow(abs(a), 1 / 3));
/**
* Calculate the squared length of a vector.
*
* @tsl
* @function
* @param {Node<vec2|vec3|vec4>} a - The vector.
* @returns {Node<float>}
*/
var lengthSq = (a) => dot(a, a);
/**
* Linearly interpolates between two values: `a * ( 1 - t ) + b * t`.
* When method chained, the receiver is the interpolation value: `t.mix( a, b )`.
*
* @tsl
* @function
* @param {Node | number} a - The first parameter.
* @param {Node | number} b - The second parameter.
* @param {Node | number} t - The interpolation value.
* @returns {Node}
*/
var mix = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.MIX).setParameterLength(3);
/**
* Constrains a value to lie between two further values.
*
* @tsl
* @function
* @param {Node | number} value - The value to constrain.
* @param {Node | number} [low=0] - The lower bound.
* @param {Node | number} [high=1] - The upper bound.
* @returns {Node}
*/
var clamp = (value, low = 0, high = 1) => new MathNode(MathNode.CLAMP, nodeObject(value), nodeObject(low), nodeObject(high));
/**
* Constrains a value between `0` and `1`.
*
* @tsl
* @function
* @param {Node | number} value - The value to constrain.
* @returns {Node}
*/
var saturate = (value) => clamp(value);
/**
* Calculates the refraction direction for an incident vector.
*
* @tsl
* @function
* @param {Node<vec2|vec3|vec4>} I - The incident vector.
* @param {Node<vec2|vec3|vec4>} N - The normal vector.
* @param {Node<float>} eta - The ratio of indices of refraction.
* @returns {Node<vec2|vec3|vec4>}
*/
var refract = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.REFRACT).setParameterLength(3);
/**
* Performs a Hermite interpolation between two values.
*
* @tsl
* @function
* @param {Node | number} low - The value of the lower edge of the Hermite function.
* @param {Node | number} high - The value of the upper edge of the Hermite function.
* @param {Node | number} x - The source value for interpolation.
* @returns {Node}
*/
var smoothstep = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.SMOOTHSTEP).setParameterLength(3);
/**
* Returns `N` if `dot( Nref, I ) < 0`, otherwise `-N`. With `Nref = N`, the result faces
* against the incident vector.
*
* @tsl
* @function
* @param {Node<vec2|vec3|vec4>} N - The vector to orient.
* @param {Node<vec2|vec3|vec4>} I - The incident vector.
* @param {Node<vec2|vec3|vec4>} Nref - The reference vector.
* @returns {Node<vec2|vec3|vec4>}
*/
var faceForward = /*@__PURE__*/ nodeProxyAssignable(MathNode, MathNode.FACEFORWARD).setParameterLength(3);
/**
* Returns a random value for the given uv.
*
* @tsl
* @function
* @param {Node<vec2>} uv - The uv node.
* @returns {Node<float>}
*/
var rand = /*@__PURE__*/ Fn(([uv]) => {
	return fract(sin(mod(dot(uv.xy, vec2(12.9898, 78.233)), PI)).mul(43758.5453));
}, {
	uv: "vec2",
	return: "float"
});
/**
* Alias for `mix()` with a different parameter order.
*
* @tsl
* @function
* @param {Node | number} t - The interpolation value.
* @param {Node | number} e1 - The first parameter.
* @param {Node | number} e2 - The second parameter.
* @returns {Node}
*/
var mixElement = (t, e1, e2) => mix(e1, e2, t);
/**
* Alias for `smoothstep()` with a different parameter order.
*
* @tsl
* @function
* @param {Node | number} x - The source value for interpolation.
* @param {Node | number} low - The value of the lower edge of the Hermite function.
* @param {Node | number} high - The value of the upper edge of the Hermite function.
* @returns {Node}
*/
var smoothstepElement = (x, low, high) => smoothstep(low, high, x);
/**
* Alias for `step()` with a different parameter order.
*
* @tsl
* @function
* @param {Node | number} x - The source value for interpolation.
* @param {Node | number} edge - The edge value.
* @returns {Node}
*/
var stepElement = (x, edge) => step(edge, x);
var faceforward = faceForward;
var inversesqrt = inverseSqrt;
addMethodChaining("all", all);
addMethodChaining("any", any);
addMethodChaining("radians", radians);
addMethodChaining("degrees", degrees);
addMethodChaining("exp", exp);
addMethodChaining("exp2", exp2);
addMethodChaining("log", log);
addMethodChaining("log2", log2);
addMethodChaining("sqrt", sqrt);
addMethodChaining("inverseSqrt", inverseSqrt);
addMethodChaining("floor", floor);
addMethodChaining("ceil", ceil);
addMethodChaining("normalize", normalize);
addMethodChaining("fract", fract);
addMethodChaining("sin", sin);
addMethodChaining("sinh", sinh);
addMethodChaining("cos", cos);
addMethodChaining("cosh", cosh);
addMethodChaining("tan", tan);
addMethodChaining("tanh", tanh);
addMethodChaining("asin", asin);
addMethodChaining("asinh", asinh);
addMethodChaining("acos", acos);
addMethodChaining("acosh", acosh);
addMethodChaining("atan", atan);
addMethodChaining("atanh", atanh);
addMethodChaining("abs", abs);
addMethodChaining("sign", sign);
addMethodChaining("length", length);
addMethodChaining("lengthSq", lengthSq);
addMethodChaining("negate", negate);
addMethodChaining("oneMinus", oneMinus);
addMethodChaining("dFdx", dFdx);
addMethodChaining("dFdy", dFdy);
addMethodChaining("round", round);
addMethodChaining("reciprocal", reciprocal);
addMethodChaining("trunc", trunc);
addMethodChaining("fwidth", fwidth);
addMethodChaining("min", min);
addMethodChaining("max", max);
addMethodChaining("step", stepElement);
addMethodChaining("reflect", reflect);
addMethodChaining("distance", distance);
addMethodChaining("dot", dot);
addMethodChaining("cross", cross);
addMethodChaining("pow", pow);
addMethodChaining("pow2", pow2);
addMethodChaining("pow3", pow3);
addMethodChaining("pow4", pow4);
addMethodChaining("transformDirection", transformDirection);
addMethodChaining("transformNormalByViewMatrix", transformNormalByViewMatrix);
addMethodChaining("transformNormalByInverseViewMatrix", transformNormalByInverseViewMatrix);
addMethodChaining("mix", mixElement);
addMethodChaining("clamp", clamp);
addMethodChaining("refract", refract);
addMethodChaining("smoothstep", smoothstepElement);
addMethodChaining("faceForward", faceForward);
addMethodChaining("difference", difference);
addMethodChaining("saturate", saturate);
addMethodChaining("cbrt", cbrt);
addMethodChaining("transpose", transpose);
addMethodChaining("determinant", determinant);
addMethodChaining("inverse", inverse);
addMethodChaining("rand", rand);
/**
* Custom error class for node-related errors, including stack trace information.
*/
var NodeError = class extends Error {
	constructor(message, stackTrace = null) {
		super(message);
		/**
		* The name of the error.
		*
		* @type {string}
		*/
		this.name = "NodeError";
		/**
		* The stack trace associated with the error.
		*
		* @type {?StackTrace}
		*/
		this.stackTrace = stackTrace;
	}
};
/**
* Represents a logical `if/else` statement. Can be used as an alternative
* to the `If()`/`Else()` syntax.
*
* The `select()` method is called in a chaining fashion on a condition. The parameter nodes of `select()`
* determine the outcome of the entire statement.
*
* ```js
* velocity = position.greaterThanEqual( limit ).select( velocity.negate(), velocity );
* ```
*
* When the condition is itself a vector (e.g. the `bvec4` produced by
* `someVec4.greaterThanEqual( someOtherVec4 )`), `select()` resolves
* per-component - each output lane picks independently based on its own
* condition component, the same way WGSL's native `select()` and GLSL's
* `mix( x, y, bvecN )` do - rather than picking one branch for the whole
* vector. The condition and values are converted to the largest vector width,
* with the condition converted to boolean components. Scalar values are broadcast.
*
* ```js
* // per-component: each channel picks independently
* const clamped = value.greaterThan( vec3( 1.0 ) ).select( vec3( 1.0 ), value );
* ```
*
* @augments Node
*/
var ConditionalNode = class extends Node {
	static get type() {
		return "ConditionalNode";
	}
	/**
	* Constructs a new conditional node.
	*
	* @param {Node} condNode - The node that defines the condition.
	* @param {Node} ifNode - The node that is evaluate when the condition ends up `true`.
	* @param {?Node} [elseNode=null] - The node that is evaluate when the condition ends up `false`.
	*/
	constructor(condNode, ifNode, elseNode = null) {
		super();
		/**
		* The node that defines the condition.
		*
		* @type {Node}
		*/
		this.condNode = condNode;
		/**
		* The node that is evaluate when the condition ends up `true`.
		*
		* @type {Node}
		*/
		this.ifNode = ifNode;
		/**
		* The node that is evaluate when the condition ends up `false`.
		*
		* @type {?Node}
		* @default null
		*/
		this.elseNode = elseNode;
	}
	isDeadCode(builder) {
		const { ifNode, elseNode } = builder.getNodeProperties(this);
		return ifNode !== void 0 && ifNode.isDeadCode(builder) && (elseNode === null || elseNode.isDeadCode(builder));
	}
	isCacheable() {
		return false;
	}
	/**
	* This method is overwritten since the node type is inferred from the if/else
	* nodes.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		const { condNode, ifNode, elseNode } = builder.getNodeProperties(this);
		if (ifNode === void 0) {
			builder.flowBuildStage(this, "setup");
			return this.getNodeType(builder);
		}
		let type = ifNode.getNodeType(builder);
		if (elseNode !== null) {
			const elseType = elseNode.getNodeType(builder);
			if (builder.getTypeLength(elseType) > builder.getTypeLength(type)) type = elseType;
		}
		const condLength = builder.getTypeLength(condNode.getNodeType(builder));
		if (condLength > 1 && !builder.isReference(type) && (builder.getTypeLength(type) === 1 || builder.isVector(builder.getVectorType(type)))) type = builder.getTypeFromLength(Math.max(condLength, builder.getTypeLength(type)), builder.getComponentType(type));
		return type;
	}
	setup(builder) {
		const { condNode, ifNode, elseNode } = this;
		const properties = builder.getNodeProperties(this);
		properties.condNode = condNode;
		properties.ifNode = ifNode;
		properties.elseNode = elseNode;
	}
	generate(builder, output) {
		const type = this.getNodeType(builder);
		const nodeData = builder.getDataFromNode(this);
		if (nodeData.propertyName !== void 0) return builder.format(nodeData.propertyName, type, output);
		const { condNode, ifNode, elseNode } = builder.getNodeProperties(this);
		const functionNode = builder.currentFunctionNode;
		const needsOutput = output !== "void";
		const nodeProperty = needsOutput ? property(type).build(builder) : "";
		nodeData.propertyName = nodeProperty;
		const condType = condNode.getNodeType(builder);
		if (builder.getTypeLength(condType) > 1) {
			const vectorType = builder.getVectorType(type);
			if (builder.isReference(type) || !builder.isVector(vectorType)) throw new NodeError(`TSL: select() with a vector condition ("${condType}") requires scalar or vector values, received "${type}".`, this.stackTrace);
			let elseSnippet;
			if (elseNode !== null) elseSnippet = elseNode.build(builder, type);
			else elseSnippet = builder.generateConst(type);
			const boolType = builder.changeComponentType(type, "bool");
			const condSnippet = condNode.build(builder, boolType);
			const ifSnippet = ifNode.build(builder, type);
			const mathSnippet = builder.getVectorSelect(condSnippet, ifSnippet, elseSnippet, type);
			if (!needsOutput) return "";
			builder.addFlowCode(`\n${builder.tab}${nodeProperty} = ${mathSnippet};\n\n`);
			return builder.format(nodeProperty, type, output);
		}
		const nodeSnippet = condNode.build(builder, "bool");
		if (builder.context.uniformFlow && elseNode !== null) {
			const ifSnippet = ifNode.build(builder, type);
			const elseSnippet = elseNode.build(builder, type);
			const mathSnippet = builder.getTernary(nodeSnippet, ifSnippet, elseSnippet);
			return builder.format(mathSnippet, type, output);
		}
		if (this.isDeadCode(builder)) return "";
		const negate = ifNode.isDeadCode(builder);
		builder.addFlowCode(`\n${builder.tab}if ( ${negate ? `!( ${nodeSnippet} )` : nodeSnippet} ) {\n\n`).addFlowTab();
		const condData = builder.getDataFromNode(condNode);
		const guard = condData.propertyName === nodeSnippet && condData.assign !== true ? nodeSnippet : void 0;
		const flowBlock = builder.flowBlock;
		builder.flowBlock = {
			parent: flowBlock,
			guard: negate && guard !== void 0 ? "!" + guard : guard
		};
		let ifSnippet = (negate ? elseNode : ifNode).build(builder, type);
		builder.flowBlock = flowBlock;
		if (ifSnippet) {
			if (needsOutput) ifSnippet = nodeProperty + " = " + ifSnippet + ";";
			else {
				ifSnippet = "return " + ifSnippet + ";";
				if (functionNode === null) {
					warn("TSL: Return statement used in an inline 'Fn()'. Define a layout struct to allow return values.", this.stackTrace);
					ifSnippet = "// " + ifSnippet;
				}
			}
		}
		builder.removeFlowTab().addFlowCode(builder.tab + "	" + ifSnippet + "\n\n" + builder.tab + "}");
		if (negate === false && elseNode !== null && elseNode.isDeadCode(builder) === false) {
			builder.addFlowCode(" else {\n\n").addFlowTab();
			builder.flowBlock = {
				parent: flowBlock,
				guard: guard !== void 0 ? "!" + guard : void 0
			};
			let elseSnippet = elseNode.build(builder, type);
			builder.flowBlock = flowBlock;
			if (elseSnippet) {
				if (needsOutput) elseSnippet = nodeProperty + " = " + elseSnippet + ";";
				else {
					elseSnippet = "return " + elseSnippet + ";";
					if (functionNode === null) {
						warn("TSL: Return statement used in an inline 'Fn()'. Define a layout struct to allow return values.", this.stackTrace);
						elseSnippet = "// " + elseSnippet;
					}
				}
			}
			builder.removeFlowTab().addFlowCode(builder.tab + "	" + elseSnippet + "\n\n" + builder.tab + "}\n\n");
		} else builder.addFlowCode("\n\n");
		return builder.format(nodeProperty, type, output);
	}
};
/**
* TSL function for creating a conditional node.
*
* @tsl
* @function
* @param {Node} condNode - The node that defines the condition.
* @param {Node} ifNode - The node that is evaluate when the condition ends up `true`.
* @param {?Node} [elseNode=null] - The node that is evaluate when the condition ends up `false`.
* @returns {ConditionalNode}
*/
var select = /*@__PURE__*/ nodeProxy(ConditionalNode).setParameterLength(2, 3);
addMethodChaining("select", select);
/**
* This node can be used as a context management component for another node.
* {@link NodeBuilder} performs its node building process in a specific context and
* this node allows the modify the context. A typical use case is to overwrite `getUV()` e.g.:
*
* ```js
*node.context( { getUV: () => customCoord } );
*\// or
*material.contextNode = context( { getUV: () => customCoord } );
*\// or
*renderer.contextNode = context( { getUV: () => customCoord } );
*\// or
*scenePass.contextNode = context( { getUV: () => customCoord } );
*```
* @augments Node
*/
var ContextNode = class extends Node {
	static get type() {
		return "ContextNode";
	}
	/**
	* Constructs a new context node.
	*
	* @param {Node} node - The node whose context should be modified.
	* @param {Object} [value={}] - The modified context data.
	*/
	constructor(node = null, value = {}) {
		super();
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isContextNode = true;
		/**
		* The node whose context should be modified.
		*
		* @type {Node}
		*/
		this.node = node;
		/**
		* The modified context data.
		*
		* @type {Object}
		* @default {}
		*/
		this.value = value;
	}
	isCacheable() {
		return false;
	}
	/**
	* This method is overwritten to ensure it returns whether {@link ContextNode#node} is dead code.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether the node is dead code.
	*/
	isDeadCode(builder) {
		return this.node.isDeadCode(builder);
	}
	/**
	* This method is overwritten to ensure it returns the type of {@link ContextNode#node}.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		return this.node.getNodeType(builder);
	}
	/**
	* Gathers the context data from this node and the context nodes it wraps.
	*
	* @return {Object} The gathered context data.
	*/
	getFlowContextData() {
		let data = {};
		let node = this;
		while (node !== null && node.isContextNode === true) {
			data = mergeContext(data, node.value);
			node = node.node;
		}
		return data;
	}
	/**
	* This method is overwritten to ensure it returns the member type of {@link ContextNode#node}.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} name - The member name.
	* @returns {string} The member type.
	*/
	getMemberType(builder, name) {
		return this.node.getMemberType(builder, name);
	}
	analyze(builder) {
		if (builder.increaseUsage(this) === 1) {
			const previousContext = builder.addContext(this.value);
			this.node.build(builder, this);
			builder.setContext(previousContext);
		}
	}
	setup(builder) {
		const previousContext = builder.addContext(this.value);
		this.node.build(builder);
		builder.setContext(previousContext);
	}
	generate(builder, output) {
		const previousContext = builder.addContext(this.value);
		const snippet = this.node.build(builder, output);
		builder.setContext(previousContext);
		return snippet;
	}
};
/**
* TSL function for creating a context node.
*
* @tsl
* @function
* @param {Node|Object} [nodeOrValue={}] - The node whose context should be modified or the modified context data.
* @param {Object} [value={}] - The modified context data.
* @returns {ContextNode}
*/
var context = (nodeOrValue = null, value = {}) => {
	let node = nodeOrValue;
	if (node === null || node.isNode !== true) {
		value = node || value;
		node = null;
	}
	return new ContextNode(node, value);
};
/**
* TSL function for defining a uniformFlow context value for a given node.
*
* @tsl
* @function
* @param {Node} node - The node whose dependencies should all execute within a uniform control-flow path.
* @returns {ContextNode}
*/
var uniformFlow = (node) => context(node, { uniformFlow: true });
/**
* TSL function for defining a name for the context value for a given node.
*
* @tsl
* @function
* @param {Node} node - The node whose context should be modified.
* @param {string} name - The name to set.
* @returns {ContextNode}
*/
var setName = (node, name) => context(node, { nodeName: name });
/**
* TSL function for defining a built-in shadow context for a given node.
*
* @tsl
* @function
* @param {ShadowNode} shadowNode - The shadow node representing the light's shadow.
* @param {Light} light - The light associated with the shadow.
* @param {Node} [node=null] - The node whose context should be modified.
* @returns {ContextNode}
*/
function builtinShadowContext(shadowNode, light, node = null) {
	return context(node, {
		shadow: shadowNode,
		shadowLight: light
	});
}
/**
* TSL function for defining a built-in ambient occlusion context for a given node.
*
* @tsl
* @function
* @param {Node} aoNode - The ambient occlusion value node to apply.
* @param {Node} [node=null] - The node whose context should be modified.
* @returns {ContextNode}
*/
function builtinAOContext(aoNode, node = null) {
	return context(node, { ao: aoNode });
}
/**
* TSL function for defining a built-in indirect diffuse context for a given node. The node holds
* irradiance in RGB and coverage in alpha, e.g. global illumination. The materials add the irradiance
* as is, without applying occlusion, and scale their own occluded irradiance by one minus the coverage.
* The context skips materials with `transparent` enabled.
*
* @tsl
* @function
* @param {Node<vec4>} diffuseNode - The indirect diffuse irradiance and coverage node to apply.
* @param {Node} [node=null] - The node whose context should be modified.
* @returns {ContextNode}
*/
function builtinIndirectDiffuseContext(diffuseNode, node = null) {
	return context(node, { indirectDiffuse: diffuseNode });
}
/**
* TSL function for defining a built-in indirect specular context for a given node. The node holds
* radiance in RGB and coverage in alpha, e.g. screen space reflections. The materials add the radiance
* as is and scale their own radiance by one minus the coverage, then shade the sum with their BRDF.
* The context skips materials with `transparent` enabled.
*
* @tsl
* @function
* @param {Node<vec4>} specularNode - The indirect specular radiance and coverage node to apply.
* @param {Node} [node=null] - The node whose context should be modified.
* @returns {ContextNode}
*/
function builtinIndirectSpecularContext(specularNode, node = null) {
	return context(node, { indirectSpecular: specularNode });
}
/**
* TSL function for defining a label context value for a given node.
*
* @tsl
* @function
* @deprecated
* @param {Node} node - The node whose context should be modified.
* @param {string} name - The name/label to set.
* @returns {ContextNode}
*/
function label(node, name) {
	warn("TSL: \"label()\" has been deprecated. Use \"setName()\" instead.");
	return setName(node, name);
}
addMethodChaining("context", context);
addMethodChaining("label", label);
addMethodChaining("uniformFlow", uniformFlow);
addMethodChaining("setName", setName);
addMethodChaining("builtinShadowContext", (node, shadowNode, light) => builtinShadowContext(shadowNode, light, node));
addMethodChaining("builtinAOContext", (node, aoValue) => builtinAOContext(aoValue, node));
addMethodChaining("builtinIndirectDiffuseContext", (node, diffuseValue) => builtinIndirectDiffuseContext(diffuseValue, node));
addMethodChaining("builtinIndirectSpecularContext", (node, specularValue) => builtinIndirectSpecularContext(specularValue, node));
/**
* Class for representing shader variables as nodes. Variables are created from
* existing nodes like the following:
*
* ```js
* const depth = sampleDepth( uvNode ).toVar( 'depth' );
* ```
*
* @augments Node
*/
var VarNode = class extends Node {
	static get type() {
		return "VarNode";
	}
	/**
	* Constructs a new variable node.
	*
	* @param {Node} node - The node for which a variable should be created.
	* @param {?string} [name=null] - The name of the variable in the shader.
	* @param {boolean} [readOnly=false] - The read-only flag.
	* @param {?('private')} [addressSpace=null] - The address space of the variable.
	*/
	constructor(node, name = null, readOnly = false, addressSpace = null) {
		super();
		if (addressSpace !== null && addressSpace !== "private") throw new Error(`THREE.TSL: Address space "${addressSpace}" is not supported by ".toVar()".`);
		/**
		* The node for which a variable should be created.
		*
		* @type {Node}
		*/
		this.node = node;
		/**
		* The name of the variable in the shader. If no name is defined,
		* the node system auto-generates one.
		*
		* @type {?string}
		* @default null
		*/
		this.name = name;
		/**
		* `VarNode` sets this property to `true` by default.
		*
		* @type {boolean}
		* @default true
		*/
		this.global = true;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isVarNode = true;
		/**
		*
		* The read-only flag.
		*
		* @type {boolean}
		* @default false
		*/
		this.readOnly = readOnly;
		/**
		*
		* Add this flag to the node system to indicate that this node require parents.
		*
		* @type {boolean}
		* @default true
		*/
		this.parents = true;
		/**
		* Whether this node can be generated as an expression until it is assigned.
		*
		* @type {boolean}
		* @default false
		*/
		this.assignable = false;
		/**
		* The address space of the variable. A `'private'` variable is declared in module scope.
		* By default the node system defines where the variable is declared.
		*
		* @type {?('private')}
		* @default null
		*/
		this.addressSpace = addressSpace;
	}
	isDeadCode(builder) {
		return builder.isGlobalVariable(this) === false && builder.hasReadUsage(this) === false;
	}
	isCacheable() {
		return false;
	}
	/**
	* Sets the assignable flag for this node.
	*
	* An assignable node is generated as an expression until it is assigned,
	* at which point it is declared as a variable.
	*
	* @param {boolean} value - The value to set for the assignable flag.
	* @returns {VarNode} This node.
	*/
	setAssignable(value) {
		this.assignable = value;
		return this;
	}
	/**
	* Returns the assignable flag of this node.
	*
	* @return {boolean} The assignable flag.
	*/
	getAssignable() {
		return this.assignable;
	}
	getMemberType(builder, name) {
		return this.node.getMemberType(builder, name);
	}
	getElementType(builder) {
		return this.node.getElementType(builder);
	}
	generateNodeType(builder) {
		return this.node.getNodeType(builder);
	}
	getArrayCount(builder) {
		return this.node.getArrayCount(builder);
	}
	_declaresAssignable() {
		return false;
	}
	_isFunctionScope() {
		return this.readOnly === false && this.assignable === false;
	}
	build(builder, output = null) {
		this._setupInspector(builder);
		const refNode = this.getShared(builder);
		if (this !== refNode) return refNode.build(builder, output);
		const data = builder.getDataFromNode(this);
		this._updateAssignable(builder, data, this.node);
		if (this.assignable && data.forceDeclaration !== true && data.assign !== true) return this.node.build(builder, output);
		if (builder.buildStage === "generate" && builder.isGlobalVariable(this)) {
			const type = builder.getVectorType(this.getNodeType(builder));
			const nodeVar = builder.getVarFromNode(this, this.name, type, void 0, false, false, void 0, this.addressSpace);
			return builder.format(builder.getPropertyName(nodeVar), type, output);
		}
		return super.build(builder, output);
	}
	generate(builder) {
		const { node, name, readOnly, addressSpace } = this;
		const nodeType = this.getNodeType(builder);
		if (nodeType == "void") {
			if (this.isAssignable(builder) !== true) error("TSL: \".toVar()\" can not be used with void type.", this.stackTrace);
			return node.build(builder);
		}
		const vectorType = builder.getVectorType(nodeType);
		const snippet = node.build(builder, vectorType);
		const nodeVar = builder.getVarFromNode(this, name, vectorType, void 0, readOnly, this.assignable, void 0, addressSpace);
		const propertyName = builder.getPropertyName(nodeVar);
		let declarationPrefix = propertyName;
		if (nodeVar.readOnly) {
			const count = node.getArrayCount(builder);
			declarationPrefix = builder.isDeterministic(node) ? builder.generateConstStatement(nodeVar.type, propertyName, count) : builder.generateLetStatement(nodeVar.type, propertyName, count);
		} else if (nodeVar.local) declarationPrefix = builder.generateVarStatement(nodeVar.type, propertyName, nodeVar.count);
		builder.addLineFlowCode(`${declarationPrefix} = ${snippet}`, this);
		return propertyName;
	}
};
/**
* TSL function for creating a var node.
*
* @tsl
* @function
* @param {Node} node - The node for which a variable should be created.
* @param {?string} name - The name of the variable in the shader.
* @returns {VarNode}
*/
var createVar = /*@__PURE__*/ nodeProxy(VarNode);
/**
* TSL function for creating a var node.
*
* @tsl
* @function
* @param {Node} node - The node for which a variable should be created.
* @param {?string} [name=null] - The name of the variable in the shader.
* @param {?('private')} [addressSpace=null] - The address space of the variable. A `'private'` variable is declared in module scope.
* @returns {VarNode}
*/
var Var = (node, name = null, addressSpace = null) => createVar(node, name, void 0, addressSpace).toStack();
/**
* TSL function for creating a const node.
*
* @tsl
* @function
* @param {Node} node - The node for which a constant should be created.
* @param {?string} [name=null] - The name of the constant in the shader.
* @returns {VarNode}
*/
var Const = (node, name = null) => createVar(node, name, true).toStack();
addMethodChaining("toVar", Var);
addMethodChaining("toConst", Const);
/**
* This node is used to build a sub-build in the node system.
*
* @augments Node
* @param {Node} node - The node to be built in the sub-build.
* @param {string} name - The name of the sub-build.
* @param {?string} [nodeType=null] - The type of the node, if known.
*/
var SubBuildNode = class extends Node {
	static get type() {
		return "SubBuild";
	}
	constructor(node, name, nodeType = null) {
		super(nodeType);
		/**
		* The node to be built in the sub-build.
		*
		* @type {Node}
		*/
		this.node = node;
		/**
		* The name of the sub-build.
		*
		* @type {string}
		*/
		this.name = name;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isSubBuildNode = true;
	}
	isCacheable() {
		return false;
	}
	generateNodeType(builder) {
		if (this.nodeType !== null) return this.nodeType;
		builder.addSubBuild(this.name);
		const nodeType = this.node.getNodeType(builder);
		builder.removeSubBuild();
		return nodeType;
	}
	build(builder, ...params) {
		this._setupInspector(builder);
		builder.addSubBuild(this.name);
		const data = this.node.build(builder, ...params);
		builder.removeSubBuild();
		return data;
	}
};
/**
* Creates a new sub-build node.
*
* @tsl
* @function
* @param {Node} node - The node to be built in the sub-build.
* @param {string} name - The name of the sub-build.
* @param {?string} [type=null] - The type of the node, if known.
* @returns {Node} A node object wrapping the SubBuildNode instance.
*/
var subBuild = (node, name, type = null) => new SubBuildNode(nodeObject(node), name, type);
/**
* Class for representing shader varyings as nodes. Varyings are create from
* existing nodes like the following:
*
* ```js
* const positionLocal = positionGeometry.toVarying( 'vPositionLocal' );
* ```
*
* @augments Node
*/
var VaryingNode = class extends Node {
	static get type() {
		return "VaryingNode";
	}
	/**
	* Constructs a new varying node.
	*
	* @param {Node} node - The node for which a varying should be created.
	* @param {?string} name - The name of the varying in the shader.
	*/
	constructor(node, name = null) {
		super();
		/**
		* The node for which a varying should be created.
		*
		* @type {Node}
		*/
		this.node = subBuild(node, "VERTEX");
		/**
		* The name of the varying in the shader. If no name is defined,
		* the node system auto-generates one.
		*
		* @type {?string}
		* @default null
		*/
		this.name = name;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isVaryingNode = true;
		/**
		* The interpolation type of the varying data.
		*
		* @type {?string}
		* @default null
		*/
		this.interpolationType = null;
		/**
		* The interpolation sampling type of varying data.
		*
		* @type {?string}
		* @default null
		*/
		this.interpolationSampling = null;
		/**
		* This flag is used for global cache.
		*
		* @type {boolean}
		* @default true
		*/
		this.global = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* Defines the interpolation type of the varying.
	*
	* @param {string} type - The interpolation type.
	* @param {?string} sampling - The interpolation sampling type
	* @return {VaryingNode} A reference to this node.
	*/
	setInterpolation(type, sampling = null) {
		this.interpolationType = type;
		this.interpolationSampling = sampling;
		return this;
	}
	getHash(builder) {
		return this.name || super.getHash(builder);
	}
	generateNodeType(builder) {
		return this.node.getNodeType(builder);
	}
	/**
	* This method performs the setup of a varying node with the current node builder.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {NodeVarying} The node varying from the node builder.
	*/
	setupVarying(builder) {
		const properties = builder.getNodeProperties(this);
		let varying = properties.varying;
		if (varying === void 0) {
			const name = this.name;
			const type = this.getNodeType(builder);
			const interpolationType = this.interpolationType;
			const interpolationSampling = this.interpolationSampling;
			properties.varying = varying = builder.getVaryingFromNode(this, name, type, interpolationType, interpolationSampling);
			properties.node = subBuild(this.node, "VERTEX");
			properties.vertexAnalyzed = false;
		}
		varying.needsInterpolation || (varying.needsInterpolation = builder.shaderStage === "fragment");
		return varying;
	}
	setup(builder) {
		if (builder.context.inlineVaryings === true && builder.shaderStage === "fragment") {
			let node = this.node;
			while (node.isSubBuildNode === true) node = node.node;
			if (node.isIndexNode !== true && (node.isAttributeNode !== true || node.getContextAttribute(builder))) return this.node;
		}
		builder.flowNodeFromShaderStage(NodeShaderStage.VERTEX, this.node);
	}
	analyze(builder) {
		const properties = builder.getNodeProperties(this);
		if (properties.outputNode) return super.analyze(builder);
		this.setupVarying(builder);
		if (properties.vertexAnalyzed === false) {
			properties.vertexAnalyzed = true;
			builder.flowNodeFromShaderStage(NodeShaderStage.VERTEX, this.node);
		}
	}
	generate(builder) {
		const { outputNode } = builder.getNodeProperties(this);
		if (outputNode) return outputNode.build(builder, this.getNodeType(builder));
		const propertyKey = builder.getSubBuildProperty("property", builder.currentStack);
		const properties = builder.getNodeProperties(this);
		const varying = this.setupVarying(builder);
		const flowBlock = builder.shaderStage === NodeShaderStage.VERTEX ? builder.flowBlock : null;
		if (properties[propertyKey] !== flowBlock) {
			const type = this.getNodeType(builder);
			const propertyName = builder.getPropertyName(varying, NodeShaderStage.VERTEX);
			if (builder.shaderStage === NodeShaderStage.VERTEX) {
				const snippet = properties.node.build(builder, type);
				builder.addLineFlowCode(`${propertyName} = ${snippet}`, this);
			} else builder.flowNodeFromShaderStage(NodeShaderStage.VERTEX, properties.node, type, propertyName);
			properties[propertyKey] = flowBlock;
		}
		return builder.getPropertyName(varying);
	}
};
/**
* TSL function for creating a varying node.
*
* @tsl
* @function
* @param {Node} node - The node for which a varying should be created.
* @param {?string} [name=null] - The name of the varying in the shader.
* @returns {VaryingNode}
*/
var varying = /*@__PURE__*/ nodeProxy(VaryingNode).setParameterLength(1, 2);
/**
* Computes a node in the vertex stage.
*
* @tsl
* @function
* @param {Node} node - The node which should be executed in the vertex stage.
* @returns {VaryingNode}
*/
var vertexStage = (node) => varying(node);
addMethodChaining("toVarying", varying);
addMethodChaining("toVertexStage", vertexStage);
/**
* Converts the given color value from sRGB to linear-sRGB color space.
*
* @tsl
* @function
* @param {Node<vec3>} color - The sRGB color.
* @return {Node<vec3>} The linear-sRGB color.
*/
var sRGBTransferEOTF = /*@__PURE__*/ Fn(([color]) => {
	return mix(color.mul(.9478672986).add(.0521327014).pow(2.4), color.mul(.0773993808), color.lessThanEqual(.04045));
}, {
	color: "vec3",
	return: "vec3"
});
/**
* Converts the given color value from linear-sRGB to sRGB color space.
*
* @tsl
* @function
* @param {Node<vec3>} color - The linear-sRGB color.
* @return {Node<vec3>} The sRGB color.
*/
var sRGBTransferOETF = /*@__PURE__*/ Fn(([color]) => {
	return mix(color.pow(.41666).mul(1.055).sub(.055), color.mul(12.92), color.lessThanEqual(.0031308));
}, {
	color: "vec3",
	return: "vec3"
});
var WORKING_COLOR_SPACE = "WorkingColorSpace";
var OUTPUT_COLOR_SPACE = "OutputColorSpace";
/**
* This node represents a color space conversion. Meaning it converts
* a color value from a source to a target color space.
*
* @augments Node
*/
var ColorSpaceNode = class extends Node {
	static get type() {
		return "ColorSpaceNode";
	}
	/**
	* Constructs a new color space node.
	*
	* @param {Node} colorNode - Represents the color to convert.
	* @param {string} source - The source color space.
	* @param {string} target - The target color space.
	*/
	constructor(colorNode, source, target) {
		super("vec4");
		/**
		* Represents the color to convert.
		*
		* @type {Node}
		*/
		this.colorNode = colorNode;
		/**
		* The source color space.
		*
		* @type {string}
		*/
		this.source = source;
		/**
		* The target color space.
		*
		* @type {string}
		*/
		this.target = target;
	}
	/**
	* This method resolves the constants `WORKING_COLOR_SPACE` and
	* `OUTPUT_COLOR_SPACE` based on the current configuration of the
	* color management and renderer.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} colorSpace - The color space to resolve.
	* @return {string} The resolved color space.
	*/
	resolveColorSpace(builder, colorSpace) {
		if (colorSpace === WORKING_COLOR_SPACE) return ColorManagement.workingColorSpace;
		else if (colorSpace === OUTPUT_COLOR_SPACE) return builder.context.outputColorSpace || builder.renderer.outputColorSpace;
		return colorSpace;
	}
	setup(builder) {
		const { colorNode } = this;
		const source = this.resolveColorSpace(builder, this.source);
		const target = this.resolveColorSpace(builder, this.target);
		let outputNode = colorNode;
		if (ColorManagement.enabled === false || source === target || !source || !target) return outputNode;
		if (ColorManagement.getTransfer(source) === "srgb") outputNode = vec4(sRGBTransferEOTF(outputNode.rgb), outputNode.a);
		if (ColorManagement.getPrimaries(source) !== ColorManagement.getPrimaries(target)) outputNode = vec4(mat3(ColorManagement._getMatrix(new Matrix3(), source, target)).mul(outputNode.rgb), outputNode.a);
		if (ColorManagement.getTransfer(target) === "srgb") outputNode = vec4(sRGBTransferOETF(outputNode.rgb), outputNode.a);
		return outputNode;
	}
};
/**
* TSL function for converting a given color node from the current working color space to the given color space.
*
* @tsl
* @function
* @param {Node} node - Represents the node to convert.
* @param {string} targetColorSpace - The target color space.
* @returns {ColorSpaceNode}
*/
var workingToColorSpace = (node, targetColorSpace) => new ColorSpaceNode(nodeObject(node), WORKING_COLOR_SPACE, targetColorSpace);
/**
* TSL function for converting a given color node from the given color space to the current working color space.
*
* @tsl
* @function
* @param {Node} node - Represents the node to convert.
* @param {string} sourceColorSpace - The source color space.
* @returns {ColorSpaceNode}
*/
var colorSpaceToWorking = (node, sourceColorSpace) => new ColorSpaceNode(nodeObject(node), sourceColorSpace, WORKING_COLOR_SPACE);
/**
* TSL function for converting a given color node from one color space to another one.
*
* @tsl
* @function
* @param {Node} node - Represents the node to convert.
* @param {string} sourceColorSpace - The source color space.
* @param {string} targetColorSpace - The target color space.
* @returns {ColorSpaceNode}
*/
var convertColorSpace = (node, sourceColorSpace, targetColorSpace) => new ColorSpaceNode(nodeObject(node), sourceColorSpace, targetColorSpace);
addMethodChaining("workingToColorSpace", workingToColorSpace);
addMethodChaining("colorSpaceToWorking", colorSpaceToWorking);
/**
* Base class for nodes which establishes a reference to a property of another object.
* In this way, the value of the node is automatically linked to the value of
* referenced object. Reference nodes internally represent the linked value
* as a uniform.
*
* @augments Node
*/
var ReferenceBaseNode = class extends Node {
	static get type() {
		return "ReferenceBaseNode";
	}
	/**
	* Constructs a new reference base node.
	*
	* @param {string} property - The name of the property the node refers to.
	* @param {string} uniformType - The uniform type that should be used to represent the property value.
	* @param {?Object} [object=null] - The object the property belongs to.
	* @param {?number} [count=null] - When the linked property is an array-like, this parameter defines its length.
	*/
	constructor(property, uniformType, object = null, count = null) {
		super();
		/**
		* The name of the property the node refers to.
		*
		* @type {string}
		*/
		this.property = property;
		/**
		* The uniform type that should be used to represent the property value.
		*
		* @type {string}
		*/
		this.uniformType = uniformType;
		/**
		* The object the property belongs to.
		*
		* @type {?Object}
		* @default null
		*/
		this.object = object;
		/**
		* When the linked property is an array, this parameter defines its length.
		*
		* @type {?number}
		* @default null
		*/
		this.count = count;
		/**
		* The property name might have dots so nested properties can be referred.
		* The hierarchy of the names is stored inside this array.
		*
		* @type {Array<string>}
		*/
		this.properties = property.split(".");
		/**
		* Points to the current referred object. This property exists next to {@link ReferenceNode#object}
		* since the final reference might be updated from calling code.
		*
		* @type {?Object}
		* @default null
		*/
		this.reference = object;
		/**
		* The uniform node that holds the value of the reference node.
		*
		* @type {UniformNode}
		* @default null
		*/
		this.node = null;
		/**
		* The uniform group of the internal uniform.
		*
		* @type {UniformGroupNode}
		* @default null
		*/
		this.group = null;
		/**
		* Overwritten since reference nodes are updated per object.
		*
		* @type {string}
		* @default 'object'
		*/
		this.updateType = NodeUpdateType.OBJECT;
	}
	isCacheable() {
		return false;
	}
	/**
	* Sets the uniform group for this reference node.
	*
	* @param {UniformGroupNode} group - The uniform group to set.
	* @return {ReferenceBaseNode} A reference to this node.
	*/
	setGroup(group) {
		this.group = group;
		return this;
	}
	/**
	* Sets the node type which automatically defines the internal
	* uniform type.
	*
	* @param {string} uniformType - The type to set.
	*/
	setNodeType(uniformType) {
		const node = uniform(null, uniformType);
		if (this.group !== null) node.setGroup(this.group);
		this.node = node;
	}
	/**
	* This method is overwritten since the node type is inferred from
	* the type of the reference node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		if (this.node === null) {
			this.updateReference(builder);
			this.updateValue();
		}
		return this.node.getNodeType(builder);
	}
	/**
	* Returns the property value from the given referred object.
	*
	* @param {Object} [object=this.reference] - The object to retrieve the property value from.
	* @return {any} The value.
	*/
	getValueFromReference(object = this.reference) {
		const { properties } = this;
		let value = object[properties[0]];
		for (let i = 1; i < properties.length; i++) value = value[properties[i]];
		return value;
	}
	/**
	* Allows to update the reference based on the given state. The state is only
	* evaluated {@link ReferenceBaseNode#object} is not set.
	*
	* @param {(NodeFrame|NodeBuilder)} state - The current state.
	* @return {Object} The updated reference.
	*/
	updateReference(state) {
		this.reference = this.object !== null ? this.object : state.object;
		return this.reference;
	}
	/**
	* The output of the reference node is the internal uniform node.
	*
	* @return {UniformNode} The output node.
	*/
	setup() {
		this.updateValue();
		return this.node;
	}
	/**
	* Overwritten to update the internal uniform value.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	update() {
		this.updateValue();
	}
	/**
	* Retrieves the value from the referred object property and uses it
	* to updated the internal uniform.
	*/
	updateValue() {
		if (this.node === null) this.setNodeType(this.uniformType);
		const value = this.getValueFromReference();
		if (Array.isArray(value)) this.node.array = value;
		else this.node.value = value;
	}
};
/**
* TSL function for creating a reference base node.
*
* @tsl
* @function
* @param {string} name - The name of the property the node refers to.
* @param {string} type - The uniform type that should be used to represent the property value.
* @param {Object} object - The object the property belongs to.
* @returns {ReferenceBaseNode}
*/
var reference$1 = (name, type, object) => new ReferenceBaseNode(name, type, object);
/**
* This node is a special type of reference node which is intended
* for linking renderer properties with node values.
* ```js
* const exposureNode = rendererReference( 'toneMappingExposure', 'float', renderer );
* ```
* When changing `renderer.toneMappingExposure`, the node value of `exposureNode` will
* automatically be updated.
*
* @augments ReferenceBaseNode
*/
var RendererReferenceNode = class extends ReferenceBaseNode {
	static get type() {
		return "RendererReferenceNode";
	}
	/**
	* Constructs a new renderer reference node.
	*
	* @param {string} property - The name of the property the node refers to.
	* @param {string} inputType - The uniform type that should be used to represent the property value.
	* @param {?Renderer} [renderer=null] - The renderer the property belongs to. When no renderer is set,
	* the node refers to the renderer of the current state.
	*/
	constructor(property, inputType, renderer = null) {
		super(property, inputType, renderer);
		/**
		* The renderer the property belongs to. When no renderer is set,
		* the node refers to the renderer of the current state.
		*
		* @type {?Renderer}
		* @default null
		*/
		this.renderer = renderer;
		this.setGroup(renderGroup);
	}
	/**
	* Updates the reference based on the given state. The state is only evaluated
	* {@link RendererReferenceNode#renderer} is not set.
	*
	* @param {(NodeFrame|NodeBuilder)} state - The current state.
	* @return {Object} The updated reference.
	*/
	updateReference(state) {
		this.reference = this.renderer !== null ? this.renderer : state.renderer;
		return this.reference;
	}
};
/**
* TSL function for creating a renderer reference node.
*
* @tsl
* @function
* @param {string} name - The name of the property the node refers to.
* @param {string} type - The uniform type that should be used to represent the property value.
* @param {?Renderer} [renderer=null] - The renderer the property belongs to. When no renderer is set,
* the node refers to the renderer of the current state.
* @returns {RendererReferenceNode}
*/
var rendererReference = (name, type, renderer = null) => new RendererReferenceNode(name, type, renderer);
/**
* This node represents a tone mapping operation.
*
* @augments Node
*/
var ToneMappingNode = class extends Node {
	static get type() {
		return "ToneMappingNode";
	}
	/**
	* Constructs a new tone mapping node.
	*
	* @param {number} toneMapping - The tone mapping type.
	* @param {Node} exposureNode - The tone mapping exposure.
	* @param {Node} [colorNode=null] - The color node to process.
	*/
	constructor(toneMapping, exposureNode = toneMappingExposure, colorNode = null) {
		super("vec3");
		/**
		* The tone mapping type.
		*
		* @private
		* @type {number}
		*/
		this._toneMapping = toneMapping;
		/**
		* The tone mapping exposure.
		*
		* @type {Node}
		* @default toneMappingExposure
		*/
		this.exposureNode = exposureNode;
		/**
		* Represents the color to process.
		*
		* @type {?Node}
		* @default null
		*/
		this.colorNode = colorNode;
	}
	/**
	* Overwrites the default `customCacheKey()` implementation by including the tone
	* mapping type into the cache key.
	*
	* @return {number} The hash.
	*/
	customCacheKey() {
		return hash$1(this._toneMapping);
	}
	/**
	* Sets the tone mapping type.
	*
	* @param {number} value - The tone mapping type.
	* @return {ToneMappingNode} A reference to this node.
	*/
	setToneMapping(value) {
		this._toneMapping = value;
		return this;
	}
	/**
	* Gets the tone mapping type.
	*
	* @returns {number} The tone mapping type.
	*/
	getToneMapping() {
		return this._toneMapping;
	}
	setup(builder) {
		const colorNode = this.colorNode || builder.context.color;
		const toneMapping = this._toneMapping;
		if (toneMapping === 0) return colorNode;
		let outputNode = null;
		const toneMappingFn = builder.renderer.library.getToneMappingFunction(toneMapping);
		if (toneMappingFn !== null) outputNode = vec4(toneMappingFn(colorNode.rgb, this.exposureNode), colorNode.a);
		else {
			error("ToneMappingNode: Unsupported Tone Mapping configuration.", toneMapping);
			outputNode = colorNode;
		}
		return outputNode;
	}
};
/**
* TSL function for creating a tone mapping node.
*
* @tsl
* @function
* @param {number} mapping - The tone mapping type.
* @param {Node<float> | number} [exposure=toneMappingExposure] - The tone mapping exposure.
* @param {Node<vec3> | Color} [color] - The color node to process. Defaults to the current context color.
* @returns {ToneMappingNode<vec3>}
*/
var toneMapping = (mapping, exposure, color) => new ToneMappingNode(mapping, nodeObject(exposure), nodeObject(color));
/**
* TSL object that represents the global tone mapping exposure of the renderer.
*
* @tsl
* @type {RendererReferenceNode<float>}
*/
var toneMappingExposure = /*@__PURE__*/ rendererReference("toneMappingExposure", "float");
addMethodChaining("toneMapping", (color, mapping, exposure) => toneMapping(mapping, exposure, color));
/**
* Internal buffer attribute library.
*
* @private
* @type {WeakMap<TypedArray, InterleavedBuffer>}
*/
var _bufferLib = /* @__PURE__ */ new WeakMap();
/**
* Internal method for retrieving or creating interleaved buffers.
*
* @private
* @param {TypedArray} value - The attribute data.
* @param {number} itemSize - The attribute item size.
* @returns {InterleavedBuffer} The interleaved buffer.
*/
function _getBufferAttribute(value, itemSize) {
	let buffer = _bufferLib.get(value);
	if (buffer === void 0) {
		buffer = new InterleavedBuffer(value, itemSize);
		_bufferLib.set(value, buffer);
	}
	return buffer;
}
/**
* In earlier `three.js` versions it was only possible to define attribute data
* on geometry level. With `BufferAttributeNode`, it is also possible to do this
* on the node level.
* ```js
* const geometry = new THREE.PlaneGeometry();
* const positionAttribute = geometry.getAttribute( 'position' );
*
* const colors = [];
* for ( let i = 0; i < positionAttribute.count; i ++ ) {
* 	colors.push( 1, 0, 0 );
* }
*
* material.colorNode = bufferAttribute( new THREE.Float32BufferAttribute( colors, 3 ) );
* ```
* This new approach is especially interesting when geometry data are generated via
* compute shaders. The below line converts a storage buffer into an attribute node.
* ```js
* material.positionNode = positionBuffer.toAttribute();
* ```
* @augments InputNode
*/
var BufferAttributeNode = class extends InputNode {
	static get type() {
		return "BufferAttributeNode";
	}
	/**
	* Constructs a new buffer attribute node.
	*
	* @param {BufferAttribute|InterleavedBufferAttribute|InterleavedBuffer|TypedArray} value - The attribute data.
	* @param {?string} [bufferType=null] - The buffer type (e.g. `'vec3'`).
	* @param {number} [bufferStride=0] - The buffer stride.
	* @param {number} [bufferOffset=0] - The buffer offset.
	*/
	constructor(value, bufferType = null, bufferStride = 0, bufferOffset = 0) {
		super(value, bufferType);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isBufferNode = true;
		/**
		* The buffer type (e.g. `'vec3'`).
		*
		* @type {?string}
		* @default null
		*/
		this.bufferType = bufferType;
		/**
		* The buffer stride.
		*
		* @type {number}
		* @default 0
		*/
		this.bufferStride = bufferStride;
		/**
		* The buffer offset.
		*
		* @type {number}
		* @default 0
		*/
		this.bufferOffset = bufferOffset;
		/**
		* The usage property. Set this to `THREE.DynamicDrawUsage` via `.setUsage()`,
		* if you are planning to update the attribute data per frame.
		*
		* @type {number}
		* @default StaticDrawUsage
		*/
		this.usage = StaticDrawUsage;
		/**
		* Whether the attribute is instanced or not.
		*
		* @type {boolean}
		* @default false
		*/
		this.instanced = false;
		/**
		* A reference to the buffer attribute.
		*
		* @type {?BufferAttribute}
		* @default null
		*/
		this.attribute = null;
		/**
		* `BufferAttributeNode` sets this property to `true` by default.
		*
		* @type {boolean}
		* @default true
		*/
		this.global = true;
		if (value && value.isBufferAttribute === true && value.itemSize <= 4) {
			this.attribute = value;
			this.usage = value.usage;
			this.instanced = value.isInstancedBufferAttribute;
		} else if (value && value.isInterleavedBufferAttribute === true) {
			this.attribute = value;
			this.usage = value.data.usage;
		}
	}
	/**
	* This method is overwritten since the attribute data might be shared
	* and thus the hash should be shared as well.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {number} The hash.
	*/
	getHash(builder) {
		let id;
		if (this.bufferStride === 0 && this.bufferOffset === 0) {
			let bufferData = builder.globalCache.getData(this.value);
			if (bufferData === void 0) {
				bufferData = { node: this };
				builder.globalCache.setData(this.value, bufferData);
			}
			id = bufferData.node.id;
		} else id = this.id;
		return id;
	}
	/**
	* This method is overwritten since the node type is inferred from
	* the buffer attribute.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		if (this.bufferType === null) this.bufferType = builder.getTypeFromAttribute(this.attribute);
		return this.bufferType;
	}
	/**
	* Depending on which value was passed to the node, `setup()` behaves
	* differently. If no instance of `BufferAttribute` was passed, the method
	* creates an internal attribute and configures it respectively.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	setup(builder) {
		if (this.attribute !== null) return;
		const type = this.getNodeType(builder);
		const itemSize = builder.getTypeLength(type);
		const value = this.value;
		const stride = this.bufferStride || itemSize;
		const offset = this.bufferOffset;
		let buffer;
		if (value.isInterleavedBuffer === true) buffer = value;
		else if (value.isBufferAttribute === true) buffer = _getBufferAttribute(value.array, stride);
		else buffer = _getBufferAttribute(value, stride);
		const bufferAttribute = new InterleavedBufferAttribute(buffer, itemSize, offset);
		buffer.setUsage(this.usage);
		this.attribute = bufferAttribute;
		this.attribute.isInstancedBufferAttribute = this.instanced;
	}
	/**
	* Generates the code snippet of the buffer attribute node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The generated code snippet.
	*/
	generate(builder) {
		const nodeType = this.getNodeType(builder);
		const nodeName = builder.context.nodeName;
		if (nodeName !== void 0) delete builder.context.nodeName;
		const nodeAttribute = builder.getBufferAttributeFromNode(this, nodeType, nodeName);
		const propertyName = builder.getPropertyName(nodeAttribute);
		let output = null;
		if (builder.shaderStage === "vertex" || builder.shaderStage === "compute") {
			this.name = propertyName;
			output = propertyName;
		} else {
			let varyingName;
			if (nodeName) varyingName = nodeName + "Varying";
			output = varying(this, varyingName).build(builder, nodeType);
		}
		return output;
	}
	/**
	* Overwrites the default implementation to return a fixed value `'bufferAttribute'`.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType() {
		return "bufferAttribute";
	}
	/**
	* Sets the `usage` property to the given value.
	*
	* @param {number} value - The usage to set.
	* @return {BufferAttributeNode} A reference to this node.
	*/
	setUsage(value) {
		this.usage = value;
		if (this.attribute && this.attribute.isBufferAttribute === true) this.attribute.usage = value;
		return this;
	}
	/**
	* Sets the `instanced` property to the given value.
	*
	* @param {boolean} value - The value to set.
	* @return {BufferAttributeNode} A reference to this node.
	*/
	setInstanced(value) {
		this.instanced = value;
		return this;
	}
	/**
	* Returns the buffer attribute to bind when rendering the given object. Nodes that
	* bind attributes of the rendered object, like {@link ReferenceAttributeNode}, overwrite it.
	*
	* @param {Object3D} object - The rendered object.
	* @return {?(BufferAttribute|InterleavedBufferAttribute)} The buffer attribute.
	*/
	getObjectAttribute() {
		return this.attribute;
	}
};
/**
* Internal method for creating buffer attribute nodes.
*
* @private
* @param {BufferAttribute|InterleavedBuffer|TypedArray} array - The attribute data.
* @param {?string} [type=null] - The buffer type (e.g. `'vec3'`).
* @param {number} [stride=0] - The buffer stride.
* @param {number} [offset=0] - The buffer offset.
* @param {number} [usage=StaticDrawUsage] - The buffer usage.
* @param {boolean} [instanced=false] - Whether the buffer is instanced.
* @returns {BufferAttributeNode|Node} The buffer attribute node.
*/
function createBufferAttribute(array, type = null, stride = 0, offset = 0, usage = StaticDrawUsage, instanced = false) {
	if (type === "mat3" || type === null && array.itemSize === 9) return mat3(new BufferAttributeNode(array, "vec3", 9, 0).setUsage(usage).setInstanced(instanced), new BufferAttributeNode(array, "vec3", 9, 3).setUsage(usage).setInstanced(instanced), new BufferAttributeNode(array, "vec3", 9, 6).setUsage(usage).setInstanced(instanced));
	else if (type === "mat4" || type === null && array.itemSize === 16) return mat4(new BufferAttributeNode(array, "vec4", 16, 0).setUsage(usage).setInstanced(instanced), new BufferAttributeNode(array, "vec4", 16, 4).setUsage(usage).setInstanced(instanced), new BufferAttributeNode(array, "vec4", 16, 8).setUsage(usage).setInstanced(instanced), new BufferAttributeNode(array, "vec4", 16, 12).setUsage(usage).setInstanced(instanced));
	return new BufferAttributeNode(array, type, stride, offset).setUsage(usage);
}
/**
* TSL function for creating a buffer attribute node.
*
* @tsl
* @function
* @param {BufferAttribute|InterleavedBuffer|TypedArray} array - The attribute data.
* @param {?string} [type=null] - The buffer type (e.g. `'vec3'`).
* @param {number} [stride=0] - The buffer stride.
* @param {number} [offset=0] - The buffer offset.
* @returns {BufferAttributeNode|Node}
*/
var bufferAttribute = (array, type = null, stride = 0, offset = 0) => createBufferAttribute(array, type, stride, offset);
/**
* TSL function for creating a buffer attribute node but with dynamic draw usage.
* Use this function if attribute data are updated per frame.
*
* @tsl
* @function
* @param {BufferAttribute|InterleavedBuffer|TypedArray} array - The attribute data.
* @param {?string} [type=null] - The buffer type (e.g. `'vec3'`).
* @param {number} [stride=0] - The buffer stride.
* @param {number} [offset=0] - The buffer offset.
* @returns {BufferAttributeNode|Node}
*/
var dynamicBufferAttribute = (array, type = null, stride = 0, offset = 0) => createBufferAttribute(array, type, stride, offset, DynamicDrawUsage);
/**
* TSL function for creating a buffer attribute node but with enabled instancing
*
* @tsl
* @function
* @param {BufferAttribute|InterleavedBuffer|TypedArray} array - The attribute data.
* @param {?string} [type=null] - The buffer type (e.g. `'vec3'`).
* @param {number} [stride=0] - The buffer stride.
* @param {number} [offset=0] - The buffer offset.
* @returns {BufferAttributeNode|Node}
*/
var instancedBufferAttribute = (array, type = null, stride = 0, offset = 0) => createBufferAttribute(array, type, stride, offset, StaticDrawUsage, true);
/**
* TSL function for creating a buffer attribute node but with dynamic draw usage and enabled instancing
*
* @tsl
* @function
* @param {BufferAttribute|InterleavedBuffer|TypedArray} array - The attribute data.
* @param {?string} [type=null] - The buffer type (e.g. `'vec3'`).
* @param {number} [stride=0] - The buffer stride.
* @param {number} [offset=0] - The buffer offset.
* @returns {BufferAttributeNode|Node}
*/
var instancedDynamicBufferAttribute = (array, type = null, stride = 0, offset = 0) => createBufferAttribute(array, type, stride, offset, DynamicDrawUsage, true);
addMethodChaining("toAttribute", (bufferNode) => bufferAttribute(bufferNode.value, bufferNode.bufferType));
/**
* This class represents shader indices of different types. The following predefined node
* objects cover frequent use cases:
*
* - `vertexIndex`: The index of a vertex within a mesh.
* - `instanceIndex`: The index of either a mesh instance or an invocation of a compute shader.
* - `drawIndex`: The index of a draw call.
* - `invocationLocalIndex`: The index of a compute invocation within the scope of a workgroup.
* - `invocationSubgroupIndex`: The index of a compute invocation within the scope of a subgroup.
* - `subgroupIndex`: The index of a compute invocation's subgroup within its workgroup.
*
* @augments Node
*/
var IndexNode = class IndexNode extends Node {
	static get type() {
		return "IndexNode";
	}
	/**
	* Constructs a new index node.
	*
	* @param {('vertex'|'instance'|'subgroup'|'invocationLocal'|'invocationSubgroup'|'draw')} scope - The scope of the index node.
	*/
	constructor(scope) {
		super("uint");
		/**
		* The scope of the index node.
		*
		* @type {string}
		*/
		this.scope = scope;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isIndexNode = true;
	}
	isCacheable() {
		return false;
	}
	generate(builder) {
		const nodeType = this.getNodeType(builder);
		const scope = this.scope;
		let propertyName;
		if (scope === IndexNode.VERTEX) propertyName = builder.getVertexIndex();
		else if (scope === IndexNode.INSTANCE) propertyName = builder.getInstanceIndex();
		else if (scope === IndexNode.DRAW) propertyName = builder.getDrawIndex();
		else if (scope === IndexNode.INVOCATION_LOCAL) propertyName = builder.getInvocationLocalIndex();
		else if (scope === IndexNode.INVOCATION_SUBGROUP) propertyName = builder.getInvocationSubgroupIndex();
		else if (scope === IndexNode.SUBGROUP) propertyName = builder.getSubgroupIndex();
		else throw new Error("THREE.IndexNode: Unknown scope: " + scope);
		let output;
		if (builder.shaderStage === "vertex" || builder.shaderStage === "compute") output = propertyName;
		else output = varying(this).build(builder, nodeType);
		return output;
	}
};
IndexNode.VERTEX = "vertex";
IndexNode.INSTANCE = "instance";
IndexNode.SUBGROUP = "subgroup";
IndexNode.INVOCATION_LOCAL = "invocationLocal";
IndexNode.INVOCATION_SUBGROUP = "invocationSubgroup";
IndexNode.DRAW = "draw";
/**
* TSL object that represents the index of a vertex within a mesh.
*
* @tsl
* @type {IndexNode}
*/
var vertexIndex = /*@__PURE__*/ nodeImmutable(IndexNode, IndexNode.VERTEX);
/**
* TSL object that contextually represents specific index data depending on the shader stage.
*
* Within the vertex and fragment stages, `instanceIndex` will represent the index of the current mesh instance being evaluated by the shader.
* In these stages, use `instanceIndex` to modify a mesh based on its instance or to select per-instance data.
*
* ```js
* // instanceIndex will equal the current mesh's instance index between 0-499
* const material = new THREE.MeshBasicNodeMaterial();
* material.positionNode = vec3( instanceIndex.mod( 10 ), instanceIndex.div( 10 ), 0 );
* const mesh = new THREE.InstancedMesh( geometry, material, 500 );
* ```
*
* Within the compute stage, `instanceIndex` will represent the global index of a compute invocation within the 3-dimensional compute workgroup load.
* In this stage, use `instanceIndex` to modify or select data at a given index within a buffer, or derive values from the index itself.
*
* ```js
* // instanceIndex will equal value between 0 - 255
* const computeFn = Fn( () => {
*
* 	storageBuffer.element( instanceIndex ).assign( instanceIndex );
*
* } )().compute( 256 )
* ```
*
* @tsl
* @type {IndexNode}
*/
var instanceIndex = /*@__PURE__*/ nodeImmutable(IndexNode, IndexNode.INSTANCE);
/**
* TSL object that represents the index of the subgroup the current compute invocation belongs to.
* Subgroup indices are local to the workgroups to which they belong.
*
* ```js
* // Execute 12 compute threads with a workgroup size of 9. Example assumes a subgroup size of 3.
* const computeFn = Fn( () => {
*
* 	storageBufferOne.element( instanceIndex ).assign( subgroupIndex );
* 	storageBufferTwo.element( instanceIndex ).assign( workgroupId.x );
*
* } )().compute( 12, [ 9 ] );
*
* // instanceIndex =  [ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 ];
* // Buffer One ( Subgroup Index ) =  [ 0, 0, 0, 1, 1, 1, 2, 2, 2, 0, 0, 0 ];
* // Buffer Two ( Workgroup ID )   =  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1 ];
* ```
*
* @tsl
* @type {IndexNode}
*/
var subgroupIndex = /*@__PURE__*/ nodeImmutable(IndexNode, IndexNode.SUBGROUP);
/**
* TSL object that represents the index of a compute invocation within the scope of a subgroup.
*
* ```js
* // Execute 12 compute threads with a workgroup size of 12. Example assumes a subgroup size of 3.
* const computeFn = Fn( () => {
*
* 	storageBufferOne.element( instanceIndex ).assign( invocationSubgroupIndex );
* 	storageBufferTwo.element( instanceIndex ).assign( subgroupIndex );
*
* } )().compute( 12, [ 12 ] );
*
* // instanceIndex =  [ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 ];
* // Buffer One ( Invocation Subgroup Index ) =  [ 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2 ];
* // Buffer Two ( Subgroup Index )            =  [ 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3 ];
* ```
*
* @tsl
* @type {IndexNode}
*/
var invocationSubgroupIndex = /*@__PURE__*/ nodeImmutable(IndexNode, IndexNode.INVOCATION_SUBGROUP);
/**
* TSL object that represents the index of a compute invocation within the scope of a workgroup.
*
* ```js
* // Execute 12 compute threads with a workgroup size of 4.
* const computeFn = Fn( () => {
*
* 	storageBufferOne.element( instanceIndex ).assign( invocationLocalIndex );
* 	storageBufferTwo.element( instanceIndex ).assign( workgroupId.x );
*
* } )().compute( 12, [ 4 ] );
*
* // instanceIndex =  [ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 ];
* // Buffer One ( Invocation Local Index ) =     [ 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3 ];
* // Buffer Two ( Workgroup ID )           =     [ 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2 ];
* ```
*
* @tsl
* @type {IndexNode}
*/
var invocationLocalIndex = /*@__PURE__*/ nodeImmutable(IndexNode, IndexNode.INVOCATION_LOCAL);
/**
* TSL object that represents the index of a draw call.
*
* @tsl
* @type {IndexNode}
*/
var drawIndex = /*@__PURE__*/ nodeImmutable(IndexNode, IndexNode.DRAW);
/**
* Represents a compute shader node.
*
* @augments Node
*/
var ComputeNode = class extends Node {
	static get type() {
		return "ComputeNode";
	}
	/**
	* Constructs a new compute node.
	*
	* @param {Node} computeNode - The node that defines the compute shader logic.
	* @param {Array<number>} workgroupSize - An array defining the X, Y, and Z dimensions of the workgroup for compute shader execution.
	*/
	constructor(computeNode, workgroupSize) {
		super("void");
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isComputeNode = true;
		/**
		* The node that defines the compute shader logic.
		*
		* @type {Node}
		*/
		this.computeNode = computeNode;
		/**
		* An array defining the X, Y, and Z dimensions of the workgroup for compute shader execution.
		*
		* @type {Array<number>}
		* @default [ 64 ]
		*/
		this.workgroupSize = workgroupSize;
		/**
		* The total number of threads (invocations) to execute. If it is a number, it will be used
		* to automatically generate bounds checking against `instanceIndex`.
		*
		* @type {number|Array<number>}
		*/
		this.count = null;
		/**
		* The dispatch size for workgroups on X, Y, and Z axes.
		* Used directly if `count` is not provided.
		*
		* @type {number|Array<number>|IndirectStorageBufferAttribute}
		*/
		this.dispatchSize = null;
		/**
		* The version of the node.
		*
		* @type {number}
		*/
		this.version = 1;
		/**
		* The name or label of the uniform.
		*
		* @type {string}
		* @default ''
		*/
		this.name = "";
		/**
		* A callback executed when the compute node finishes initialization.
		*
		* @type {?Function}
		*/
		this.onInitFunction = null;
		/**
		* A uniform node holding the dispatch count for bounds checking.
		* Created automatically when `count` is a number.
		*
		* @type {?UniformNode}
		*/
		this.countNode = null;
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node computes
		* once per frame.
		*
		* @type {string}
		* @default 'frame'
		*/
		this.updateBeforeType = NodeUpdateType.FRAME;
	}
	isCacheable() {
		return false;
	}
	/**
	* Sets the {@link ComputeNode#name} property.
	*
	* @param {string} name - The name of the uniform.
	* @return {ComputeNode} A reference to this node.
	*/
	setName(name) {
		this.name = name;
		return this;
	}
	/**
	* Sets the {@link ComputeNode#name} property.
	*
	* @deprecated
	* @param {string} name - The name of the uniform.
	* @return {ComputeNode} A reference to this node.
	*/
	label(name) {
		warn("TSL: \"label()\" has been deprecated. Use \"setName()\" instead.", new StackTrace());
		return this.setName(name);
	}
	/**
	* Sets the callback to run during initialization.
	*
	* @param {Function} callback - The callback function.
	* @return {ComputeNode} A reference to this node.
	*/
	onInit(callback) {
		this.onInitFunction = callback;
		return this;
	}
	/**
	* Returns the update type of {@link Node#updateBefore}.
	*
	* @param {NodeFrame} [frame] - The current node frame.
	* @return {NodeUpdateType} The update type.
	*/
	getUpdateBeforeType(frame) {
		return frame.compute !== this ? this.updateBeforeType : NodeUpdateType.NONE;
	}
	/**
	* The method execute the compute for this node.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	updateBefore({ renderer }) {
		renderer.compute(this);
	}
	setup(builder) {
		if (this.count !== null && this.countNode === null) this.countNode = uniform(this.count, "uint").onObjectUpdate(() => this.count);
		const result = this.computeNode.build(builder);
		if (result) {
			const properties = builder.getNodeProperties(this);
			properties.outputComputeNode = result.outputNode;
			result.outputNode = null;
		}
		return result;
	}
	generate(builder, output) {
		const { shaderStage } = builder;
		if (shaderStage === "compute") {
			const snippet = this.computeNode.build(builder, "void");
			if (snippet !== "") builder.addLineFlowCode(snippet, this);
			if (this.count !== null && builder.allowEarlyReturns === true) {
				const countSnippet = this.countNode.build(builder, "uint");
				const indexSnippet = instanceIndex.build(builder, "uint");
				builder.flow.code = `${builder.tab}if ( ${indexSnippet} >= ${countSnippet} ) { return; }\n\n${builder.flow.code}`;
			}
		} else {
			const outputComputeNode = builder.getNodeProperties(this).outputComputeNode;
			if (outputComputeNode) return outputComputeNode.build(builder, output);
		}
	}
};
/**
* TSL function for creating a compute kernel node.
*
* @tsl
* @function
* @param {Node} node - The TSL logic for the compute shader.
* @param {Array<number>} [workgroupSize=[64]] - The workgroup size.
* @returns {ComputeNode}
*/
var computeKernel = (node, workgroupSize = [64]) => {
	if (workgroupSize.length === 0 || workgroupSize.length > 3) error("TSL: compute() workgroupSize must have 1, 2, or 3 elements", new StackTrace());
	for (let i = 0; i < workgroupSize.length; i++) {
		const val = workgroupSize[i];
		if (typeof val !== "number" || val <= 0 || !Number.isInteger(val)) error(`TSL: compute() workgroupSize element at index [ ${i} ] must be a positive integer`, new StackTrace());
	}
	while (workgroupSize.length < 3) workgroupSize.push(1);
	return new ComputeNode(nodeObject(node), workgroupSize);
};
/**
* TSL function for creating a compute node.
*
* @tsl
* @function
* @param {Node} node - The TSL logic for the compute shader.
* @param {number|Array<number>|IndirectStorageBufferAttribute} count - The compute count or dispatch size.
* A number defines the total number of invocations. An array [x, y, z] defines the number of
* workgroups per dimension, each executing `workgroupSize` invocations. An `IndirectStorageBufferAttribute`
* defines the workgroup grid via its first three values. Arrays and indirect dispatches require the WebGPU backend.
* @param {Array<number>} [workgroupSize=[64]] - The workgroup size.
* @returns {ComputeNode}
*/
var compute = (node, count, workgroupSize) => {
	const computeNode = computeKernel(node, workgroupSize);
	if (typeof count === "number") computeNode.count = count;
	else computeNode.dispatchSize = count;
	return computeNode;
};
addMethodChaining("compute", compute);
addMethodChaining("computeKernel", computeKernel);
/**
* This node can be used as a cache management component for another node.
* Caching is in general used by default in {@link NodeBuilder} but this node
* allows the usage of a shared parent cache during the build process.
*
* @augments Node
*/
var IsolateNode = class extends Node {
	static get type() {
		return "IsolateNode";
	}
	/**
	* Constructs a new isolate node.
	*
	* @param {Node} node - The node that should be cached.
	* @param {boolean} [parent=true] - Whether this node refers to a shared parent cache or not.
	*/
	constructor(node, parent = true) {
		super();
		/**
		* The node that should be cached.
		*
		* @type {Node}
		*/
		this.node = node;
		/**
		* Whether this node refers to a shared parent cache or not.
		*
		* @type {boolean}
		* @default true
		*/
		this.parent = parent;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isIsolateNode = true;
	}
	isCacheable() {
		return false;
	}
	generateNodeType(builder) {
		const previousCache = builder.getCache();
		const cache = builder.getCacheFromNode(this, this.parent);
		builder.setCache(cache);
		const nodeType = this.node.getNodeType(builder);
		builder.setCache(previousCache);
		return nodeType;
	}
	build(builder, ...params) {
		this._setupInspector(builder);
		const previousCache = builder.getCache();
		const cache = builder.getCacheFromNode(this, this.parent);
		builder.setCache(cache);
		const data = this.node.build(builder, ...params);
		builder.setCache(previousCache);
		return data;
	}
	setParent(parent) {
		this.parent = parent;
		return this;
	}
	getParent() {
		return this.parent;
	}
};
/**
* TSL function for building a node in isolation. Nodes built inside it are not
* reused by the rest of the shader, while nodes already built outside it are still shared.
*
* @tsl
* @function
* @param {Node} node - The node to build in isolation.
* @returns {IsolateNode}
*/
var isolate = (node) => new IsolateNode(nodeObject(node));
/**
* TSL function for creating a cache node.
*
* @tsl
* @function
* @deprecated
* @param {Node} node - The node that should be cached.
* @param {boolean} [parent=true] - Whether this node refers to a shared parent cache or not.
* @returns {IsolateNode}
*/
function cache(node, parent = true) {
	warn("TSL: \"cache()\" has been deprecated. Use \"isolate()\" instead.");
	return isolate(node).setParent(parent);
}
addMethodChaining("cache", cache);
addMethodChaining("isolate", isolate);
/**
* The class generates the code of a given node but returns another node in the output.
* This can be used to call a method or node that does not return a value, i.e.
* type `void` on an input where returning a value is required. Example:
*
* ```js
* material.colorNode = myColor.bypass( runVoidFn() )
*```
*
* @augments Node
*/
var BypassNode = class extends Node {
	static get type() {
		return "BypassNode";
	}
	/**
	* Constructs a new bypass node.
	*
	* @param {Node} outputNode - The output node.
	* @param {Node} callNode - The call node.
	*/
	constructor(outputNode, callNode) {
		super();
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isBypassNode = true;
		/**
		* The output node.
		*
		* @type {Node}
		*/
		this.outputNode = outputNode;
		/**
		* The call node.
		*
		* @type {Node}
		*/
		this.callNode = callNode;
	}
	isCacheable() {
		return false;
	}
	generateNodeType(builder) {
		return this.outputNode.getNodeType(builder);
	}
	generate(builder) {
		const snippet = this.callNode.build(builder, "void");
		if (snippet !== "") builder.addLineFlowCode(snippet, this);
		return this.outputNode.build(builder);
	}
};
/**
* TSL function for creating a bypass node.
*
* @tsl
* @function
* @param {Node} outputNode - The output node.
* @param {Node} callNode - The call node.
* @returns {BypassNode}
*/
var bypass = /*@__PURE__*/ nodeProxy(BypassNode).setParameterLength(2);
addMethodChaining("bypass", bypass);
/**
* This node allows to remap a node value from one range into another. E.g a value of
* `0.4` in the range `[ 0.3, 0.5 ]` should be remapped into the normalized range `[ 0, 1 ]`.
* `remap` takes care of that and converts the original value of `0.4` to `0.5`.
*
* @tsl
* @function
* @param {Node} node - The node that should be remapped.
* @param {Node} inLowNode - The source or current lower bound of the range.
* @param {Node} inHighNode - The source or current upper bound of the range.
* @param {?Node} [outLowNode=float(0)] - The target lower bound of the range.
* @param {?Node} [outHighNode=float(1)] - The target upper bound of the range.
* @returns {Node}
*/
var remap = /*@__PURE__*/ Fn(([node, inLowNode, inHighNode, outLowNode = float(0), outHighNode = float(1), doClamp = bool(false)]) => {
	let t = node.sub(inLowNode).div(inHighNode.sub(inLowNode));
	if (defined(doClamp)) t = t.clamp();
	return t.mul(outHighNode.sub(outLowNode)).add(outLowNode);
});
/**
* This node allows to remap a node value from one range into another but with enabled clamping. E.g a value of
* `0.4` in the range `[ 0.3, 0.5 ]` should be remapped into the normalized range `[ 0, 1 ]`.
* `remapClamp` takes care of that and converts the original value of `0.4` to `0.5`.
*
* @tsl
* @function
* @param {Node} node - The node that should be remapped.
* @param {Node} inLowNode - The source or current lower bound of the range.
* @param {Node} inHighNode - The source or current upper bound of the range.
* @param {?Node} [outLowNode=float(0)] - The target lower bound of the range.
* @param {?Node} [outHighNode=float(1)] - The target upper bound of the range.
* @returns {Node}
*/
function remapClamp(node, inLowNode, inHighNode, outLowNode = float(0), outHighNode = float(1)) {
	return remap(node, inLowNode, inHighNode, outLowNode, outHighNode, true);
}
addMethodChaining("remap", remap);
addMethodChaining("remapClamp", remapClamp);
/**
* This class can be used to implement basic expressions in shader code.
* Basic examples for that are `return`, `continue` or `discard` statements.
*
* @augments Node
*/
var ExpressionNode = class extends Node {
	static get type() {
		return "ExpressionNode";
	}
	/**
	* Constructs a new expression node.
	*
	* @param {string} [snippet=''] - The native code snippet.
	* @param {string} [nodeType='void'] - The node type.
	*/
	constructor(snippet = "", nodeType = "void") {
		super(nodeType);
		/**
		* The native code snippet.
		*
		* @type {string}
		* @default ''
		*/
		this.snippet = snippet;
	}
	isCacheable() {
		return false;
	}
	generate(builder, output) {
		const type = this.getNodeType(builder);
		const snippet = this.snippet;
		if (type === "void") builder.addLineFlowCode(snippet, this);
		else return builder.format(snippet, type, output);
	}
};
/**
* TSL function for creating an expression node.
*
* @tsl
* @function
* @param {string} [snippet] - The native code snippet.
* @param {?string} [nodeType='void'] - The node type.
* @returns {ExpressionNode}
*/
var expression = /*@__PURE__*/ nodeProxy(ExpressionNode).setParameterLength(1, 2);
/**
* Represents a `discard` shader operation in TSL.
*
* @tsl
* @function
* @param {?ConditionalNode} conditional - An optional conditional node. It allows to decide whether the discard should be executed or not.
* @return {Node} The `discard` expression.
*/
var Discard = (conditional) => (conditional ? select(conditional, expression("discard")) : expression("discard")).toStack();
/**
* Represents a `return` shader operation in TSL.
*
* @tsl
* @function
* @return {ExpressionNode} The `return` expression.
*/
var Return = () => expression("return").toStack();
addMethodChaining("discard", Discard);
/**
* Premultiplies the RGB channels of a color by its alpha channel.
*
* This function is useful for converting a non-premultiplied alpha color
* into a premultiplied alpha format, where the RGB values are scaled
* by the alpha value. Premultiplied alpha is often used in graphics
* rendering for certain operations, such as compositing and image processing.
*
* @tsl
* @function
* @param {Node<vec4>} color - The input color with non-premultiplied alpha.
* @return {Node<vec4>} The color with premultiplied alpha.
*/
var premultiplyAlpha = /*@__PURE__*/ Fn(([color]) => {
	return vec4(color.rgb.mul(color.a), color.a);
}, {
	color: "vec4",
	return: "vec4"
});
/**
* Unpremultiplies the RGB channels of a color by its alpha channel.
*
* This function is useful for converting a premultiplied alpha color
* back into a non-premultiplied alpha format, where the RGB values are
* divided by the alpha value. Unpremultiplied alpha is often used in graphics
* rendering for certain operations, such as compositing and image processing.
*
* @tsl
* @function
* @param {Node<vec4>} color - The input color with premultiplied alpha.
* @return {Node<vec4>} The color with non-premultiplied alpha.
*/
var unpremultiplyAlpha = /*@__PURE__*/ Fn(([color]) => {
	return color.a.equal(0).select(vec4(0), vec4(color.rgb.div(color.a), color.a));
}, {
	color: "vec4",
	return: "vec4"
});
/**
* Adds a small amount of screen-space noise to the given color to remove
* the appearance of banding. The noise is in the range of ±0.5/255 and should
* be applied to the final color right before it is written to an 8-bit target.
*
* Based on Iestyn's RGB dither from {@link https://alex.vlachos.com/graphics/Alex_Vlachos_Advanced_VR_Rendering_GDC2015.pdf}.
*
* @tsl
* @function
* @param {Node<vec4>} color - The input color.
* @return {Node<vec4>} The dithered color.
*/
var dither = /*@__PURE__*/ Fn(([color], builder) => {
	const fragCoord = expression(builder.getFragCoord(), "vec2");
	const noise = fract(dot(vec2(171, 231), fragCoord).div(vec3(103, 71, 97))).sub(.5).div(255);
	return vec4(color.rgb.add(noise), color.a);
});
/**
* Normally, tone mapping and color conversion happens automatically just
* before outputting a pixel to the default (screen) framebuffer. In certain
* post processing setups this is too late because some effects such as FXAA
* require e.g. sRGB input. For such scenarios, `RenderOutputNode` can be used
* to apply tone mapping and color space conversion at an arbitrary point
* in the effect chain.
*
* When applying tone mapping and color space conversion manually with this node,
* you have to set {@link RenderPipeline#outputColorTransform} to `false`.
*
* ```js
* const postProcessing = new RenderPipeline( renderer );
* postProcessing.outputColorTransform = false;
*
* const scenePass = pass( scene, camera );
* const outputPass = renderOutput( scenePass );
*
* postProcessing.outputNode = outputPass;
* ```
*
* @augments Node
*/
var RenderOutputNode = class extends Node {
	static get type() {
		return "RenderOutputNode";
	}
	/**
	* Constructs a new render output node.
	*
	* @param {Node} colorNode - The color node to process.
	* @param {?number} toneMapping - The tone mapping type.
	* @param {?string} outputColorSpace - The output color space.
	* @param {?boolean} [dithering=null] - Whether to apply dithering or not.
	*/
	constructor(colorNode, toneMapping, outputColorSpace, dithering = null) {
		super("vec4");
		/**
		* The color node to process.
		*
		* @type {Node}
		*/
		this.colorNode = colorNode;
		/**
		* The tone mapping type.
		*
		* @private
		* @type {?number}
		*/
		this._toneMapping = toneMapping;
		/**
		* The output color space.
		*
		* @type {?string}
		*/
		this.outputColorSpace = outputColorSpace;
		/**
		* Whether to apply dithering or not.
		*
		* @type {?boolean}
		* @default null
		*/
		this.dithering = dithering;
		/**
		* Whether the color node uses premultiplied alpha. The output
		* uses the same alpha mode.
		*
		* @type {boolean}
		* @default true
		*/
		this.premultipliedAlpha = true;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isRenderOutputNode = true;
	}
	/**
	* Sets the tone mapping type.
	*
	* @param {number} value - The tone mapping type.
	* @return {RenderOutputNode} A reference to this node.
	*/
	setToneMapping(value) {
		this._toneMapping = value;
		return this;
	}
	/**
	* Gets the tone mapping type.
	*
	* @returns {number} The tone mapping type.
	*/
	getToneMapping() {
		return this._toneMapping;
	}
	setup({ context }) {
		let outputNode = this.colorNode || context.color;
		outputNode = vec4(outputNode.rgb, outputNode.a.clamp(0, 1));
		if (this.premultipliedAlpha === true) outputNode = unpremultiplyAlpha(outputNode);
		const toneMapping = (this._toneMapping !== null ? this._toneMapping : context.toneMapping) || 0;
		const outputColorSpace = (this.outputColorSpace !== null ? this.outputColorSpace : context.outputColorSpace) || "";
		const dithering = (this.dithering !== null ? this.dithering : context.dithering) || false;
		if (toneMapping !== 0) outputNode = outputNode.toneMapping(toneMapping);
		if (outputColorSpace !== "" && outputColorSpace !== ColorManagement.workingColorSpace) outputNode = outputNode.workingToColorSpace(outputColorSpace);
		if (this.premultipliedAlpha === true) outputNode = premultiplyAlpha(outputNode);
		if (dithering === true) {
			outputNode = dither(outputNode);
			if (this.premultipliedAlpha === true) outputNode = vec4(min(outputNode.rgb, outputNode.a), outputNode.a);
		}
		return outputNode;
	}
};
/**
* TSL function for creating a render output node.
*
* @tsl
* @function
* @param {Node} color - The color node to process.
* @param {?number} [toneMapping=null] - The tone mapping type.
* @param {?string} [outputColorSpace=null] - The output color space.
* @param {?boolean} [dithering=null] - Whether to apply dithering or not.
* @returns {RenderOutputNode}
*/
var renderOutput = (color, toneMapping = null, outputColorSpace = null, dithering = null) => new RenderOutputNode(nodeObject(color), toneMapping, outputColorSpace, dithering);
addMethodChaining("renderOutput", renderOutput);
var DebugNode = class extends Node {
	static get type() {
		return "DebugNode";
	}
	constructor(node, callback = null) {
		super();
		this.node = node;
		this.callback = callback;
	}
	generateNodeType(builder) {
		return this.node.getNodeType(builder);
	}
	setup(builder) {
		return this.node.build(builder);
	}
	analyze(builder) {
		return this.node.build(builder);
	}
	generate(builder) {
		const callback = this.callback;
		const snippet = this.node.build(builder);
		if (callback !== null) callback(builder, snippet);
		else {
			const title = "--- TSL debug - " + builder.shaderStage + " shader ---";
			const border = "-".repeat(title.length);
			let code = "";
			code += "// #" + title + "#\n";
			code += builder.flow.code.replace(/^\t/gm, "") + "\n";
			code += "/* ... */ " + snippet + " /* ... */\n";
			code += "// #" + border + "#\n";
			log$1(code);
		}
		return snippet;
	}
};
/**
* TSL function for creating a debug node.
*
* @tsl
* @function
* @param {Node} node - The node to debug.
* @param {?Function} [callback=null] - Optional callback function to handle the debug output.
* @returns {DebugNode}
*/
var debug = (node, callback = null) => new DebugNode(nodeObject(node), callback).toStack();
addMethodChaining("debug", debug);
/**
* InspectorBase is the base class for all inspectors. Can only be used with {@link WebGPURenderer}.
*
* @augments EventDispatcher
*/
var InspectorBase = class extends EventDispatcher {
	/**
	* Creates a new InspectorBase.
	*/
	constructor() {
		super();
		/**
		* The renderer associated with this inspector.
		*
		* @type {Renderer}
		* @private
		*/
		this._renderer = null;
		/**
		* The current frame being processed.
		*
		* @type {Object}
		*/
		this.currentFrame = null;
		/**
		* Indicates whether the inspector is running.
		*
		* @type {boolean}
		* @default false
		*/
		this.isRunning = false;
		/**
		* Indicates whether the inspector is enabled.
		*
		* @type {boolean}
		* @default true
		*/
		this.enabled = true;
	}
	/**
	* Returns the node frame for the current renderer.
	*
	* @return {Object} The node frame.
	*/
	get nodeFrame() {
		return this._renderer._nodes.nodeFrame;
	}
	/**
	* Sets the renderer for this inspector.
	*
	* @param {Renderer} renderer - The renderer to associate with this inspector.
	* @return {InspectorBase} This inspector instance.
	*/
	setRenderer(renderer) {
		this._renderer = renderer;
		return this;
	}
	/**
	* Returns the renderer associated with this inspector.
	*
	* @return {Renderer} The associated renderer.
	*/
	getRenderer() {
		return this._renderer;
	}
	/**
	* Called when a frame begins.
	*/
	begin() {
		this.isRunning = true;
	}
	/**
	* Called when a frame ends.
	*/
	finish() {
		this.isRunning = false;
	}
	/**
	* Inspects a node.
	*
	* @param {Node} node - The node to inspect.
	*/
	inspect() {}
	/**
	* When a compute operation is performed.
	*
	* @param {ComputeNode} computeNode - The compute node being executed.
	* @param {number|Array<number>|IndirectStorageBufferAttribute} dispatchSizeOrCount - The dispatch size or count.
	*/
	computeAsync() {}
	/**
	* Called when a compute operation begins.
	*
	* @param {string} uid - A unique identifier for the render context.
	* @param {ComputeNode} computeNode - The compute node being executed.
	*/
	beginCompute() {}
	/**
	* Called when a compute operation ends.
	*
	* @param {string} uid - A unique identifier for the render context.
	*/
	finishCompute() {}
	/**
	* Called when a render operation begins.
	*
	* @param {string} uid - A unique identifier for the render context.
	* @param {Scene} scene - The scene being rendered.
	* @param {Camera} camera - The camera being used for rendering.
	* @param {?RenderTarget} renderTarget - The render target, if any.
	*/
	beginRender() {}
	/**
	* Called when a render operation ends.
	*
	* @param {string} uid - A unique identifier for the render context.
	*/
	finishRender() {}
	/**
	* Called when a texture copy operation is performed.
	*
	* @param {Texture} srcTexture - The source texture.
	* @param {Texture} dstTexture - The destination texture.
	*/
	copyTextureToTexture() {}
	/**
	* Called when a framebuffer copy operation is performed.
	*
	* @param {Texture} framebufferTexture - The texture associated with the framebuffer.
	*/
	copyFramebufferToTexture() {}
	/**
	* Frees all internal resources of the inspector.
	*/
	dispose() {
		if (this.isRunning === true) this.finish();
		this.dispatchEvent({ type: "dispose" });
	}
};
/**
* InspectorNode is a wrapper node that allows inspection of node values during rendering.
* It can be used to debug or analyze node outputs in the rendering pipeline.
*
* The inspector node is registered by the inspected node when it is built, see {@link Node#_setupInspector}.
*
* @augments Node
*/
var InspectorNode = class extends Node {
	/**
	* Returns the type of the node.
	*
	* @returns {string}
	*/
	static get type() {
		return "InspectorNode";
	}
	/**
	* Creates an InspectorNode.
	*
	* @param {Node} node - The node to inspect.
	* @param {string} [name=''] - Optional name for the inspector node.
	* @param {Function|null} [callback=null] - Optional callback to modify the node presented by the inspector.
	*/
	constructor(node, name = "", callback = null) {
		super();
		this.node = node;
		this.name = name;
		this.callback = callback;
		this.updateType = NodeUpdateType.FRAME;
		this.isInspectorNode = true;
	}
	/**
	* Returns the name of the inspector node.
	*
	* @returns {string}
	*/
	getName() {
		return this.name || this.node.name;
	}
	/**
	* Updates the inspector node, allowing inspection of the wrapped node.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	update(frame) {
		const { renderer } = frame;
		if (renderer.backend.isWebGPUBackend !== true && renderer.inspector.constructor !== InspectorBase) warnOnce("TSL: \".toInspector()\" is only available with WebGPU.");
		renderer.inspector.inspect(this);
	}
	/**
	* Returns the type of the wrapped node.
	*
	* @param {NodeBuilder} builder - The node builder.
	* @returns {string}
	*/
	generateNodeType(builder) {
		return this.node.getNodeType(builder);
	}
};
/**
* Creates an inspector node to wrap around a given node for inspection purposes.
*
* @tsl
* @param {Node} node - The node to inspect.
* @param {string} [name=''] - Optional name for the inspector node.
* @param {Function|null} [callback=null] - Optional callback to modify the node presented by the inspector.
* @returns {Node} The inspected node.
*/
function inspect(node, name = "", callback = null) {
	node = nodeObject(node);
	node._inspectorNode = new InspectorNode(node, name, callback);
	return node;
}
addMethodChaining("toInspector", inspect);
function addNodeElement(name) {
	warn("TSL: AddNodeElement has been removed in favor of tree-shaking. Trying add", name);
}
/**
* Base class for representing shader attributes as nodes.
*
* @augments Node
*/
var AttributeNode = class extends Node {
	static get type() {
		return "AttributeNode";
	}
	/**
	* Constructs a new attribute node.
	*
	* @param {string} attributeName - The name of the attribute.
	* @param {?string} nodeType - The node type.
	*/
	constructor(attributeName, nodeType = null) {
		super(nodeType);
		/**
		* `AttributeNode` sets this property to `true` by default.
		*
		* @type {boolean}
		* @default true
		*/
		this.global = true;
		this._attributeName = attributeName;
	}
	isCacheable() {
		return false;
	}
	getHash(builder) {
		return this.getAttributeName(builder);
	}
	/**
	* Returns the node which provides the value of this attribute in the current context, if any.
	* The context can provide attributes with a `getAttribute( name, builder )` function, e.g. if the
	* vertices are pulled from a storage buffer or the surface is reconstructed per fragment. The
	* function should return the same node for the same attribute.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {?Node} The node providing the value of the attribute.
	*/
	getContextAttribute(builder) {
		const getAttribute = builder.context.getAttribute;
		return getAttribute ? getAttribute(this.getAttributeName(builder), builder) : null;
	}
	/**
	* An attribute provided by the context is replaced by the provided node, like an override.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node} The shared node if possible. Otherwise `this` is returned.
	*/
	getShared(builder) {
		return this.getContextAttribute(builder) || super.getShared(builder);
	}
	generateNodeType(builder) {
		const contextAttribute = this.getContextAttribute(builder);
		if (contextAttribute) return contextAttribute.getNodeType(builder);
		let nodeType = this.nodeType;
		if (nodeType === null) {
			const attributeName = this.getAttributeName(builder);
			if (builder.hasGeometryAttribute(attributeName)) {
				const attribute = builder.geometry.getAttribute(attributeName);
				nodeType = builder.getTypeFromAttribute(attribute);
			} else nodeType = "float";
		}
		return nodeType;
	}
	/**
	* Sets the attribute name to the given value. The method can be
	* overwritten in derived classes if the final name must be computed
	* analytically.
	*
	* @param {string} attributeName - The name of the attribute.
	* @return {AttributeNode} A reference to this node.
	*/
	setAttributeName(attributeName) {
		this._attributeName = attributeName;
		return this;
	}
	/**
	* Returns the attribute name of this node. The method can be
	* overwritten in derived classes if the final name must be computed
	* analytically.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The attribute name.
	*/
	getAttributeName() {
		return this._attributeName;
	}
	generate(builder) {
		const attributeName = this.getAttributeName(builder);
		const nodeType = this.getNodeType(builder);
		if (builder.hasGeometryAttribute(attributeName) === true) {
			const attribute = builder.geometry.getAttribute(attributeName);
			const attributeType = builder.getTypeFromAttribute(attribute);
			const nodeAttribute = builder.getAttribute(attributeName, attributeType);
			if (builder.shaderStage === "vertex") return builder.format(nodeAttribute.name, attributeType, nodeType);
			else return varying(this).build(builder, nodeType);
		} else {
			warn(`AttributeNode: Vertex attribute "${attributeName}" not found on geometry.`);
			return builder.generateConst(nodeType);
		}
	}
	serialize(data) {
		super.serialize(data);
		data.global = this.global;
		data._attributeName = this._attributeName;
	}
	deserialize(data) {
		super.deserialize(data);
		this.global = data.global;
		this._attributeName = data._attributeName;
	}
};
/**
* TSL function for creating an attribute node.
*
* @tsl
* @function
* @param {string} name - The name of the attribute.
* @param {?string} [nodeType=null] - The node type.
* @returns {AttributeNode}
*/
var attribute = (name, nodeType = null) => new AttributeNode(name, nodeType);
/**
* A specialized context node designed to override specific target nodes within a
* node sub-graph or flow. This allows replacing specific inputs (e.g., normal
* and position vectors) dynamically during compilation for a specific flow node,
* without having to reconstruct or duplicate the source nodes.
*
* ```js
* // Method chaining example:
* node.overrideNode( positionLocal, () => positionLocal.add( vec3( 1, 0, 0 ) ) );
*
* // Context assignment example:
* material.contextNode = overrideNode( positionLocal, () => positionLocal.add( vec3( 1, 0, 0 ) ) );
* ```
*
* @augments ContextNode
*/
var OverrideContextNode = class extends ContextNode {
	/**
	* Returns the type of the node.
	*
	* @type {string}
	* @readonly
	* @static
	*/
	static get type() {
		return "OverrideContextNode";
	}
	/**
	* Constructs a new override context node.
	*
	* @param {Map<Node, Function>} overrideNodes - A map mapping target nodes to their respective override callback functions.
	* @param {Node|null} [flowNode=null] - The node whose context should be modified.
	* @param {?string} [shaderStage=null] - The shader stage the overrides apply to, all stages by default.
	*/
	constructor(overrideNodes, flowNode = null, shaderStage = null) {
		const value = { overrideNodes };
		if (shaderStage === "fragment") value.inlineVaryings = true;
		super(flowNode, value);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isOverrideContextNode = true;
	}
};
/**
* TSL function for creating an `OverrideContextNode` to override a single target node.
*
* ```js
* material.contextNode = overrideNode( positionLocal, ( builder ) => positionLocal.add( vec3( 1, 0, 0 ) ) );
* ```
*
* @tsl
* @function
* @param {Node} targetNode - The target node that should be overridden.
* @param {Function|Node|null} [callback=null] - A callback function returning the overriding node (which receives the builder as its argument), or the overriding node itself.
* @param {Node|null} [flowNode=null] - The node whose context should be modified.
* @return {OverrideContextNode} The created override context node.
*/
function overrideNode(targetNode, callback = null, flowNode = null) {
	if (callback && callback.isNode) {
		const node = callback;
		callback = () => node;
	}
	return new OverrideContextNode(/* @__PURE__ */ new Map([[targetNode, callback]]), flowNode);
}
addMethodChaining("overrideNode", (flowNode, node, callback) => overrideNode(node, callback, flowNode));
/**
* TSL function for creating an `OverrideContextNode` to override multiple target nodes.
*
* ```js
* material.contextNode = overrideNodes( [
* 	[ positionView, customPositionView ],
* 	[ positionViewDirection, ( builder ) => customPositionViewDirection ]
* ] );
* ```
*
* @tsl
* @function
* @param {Map<Node, (Function|Node)>|Array<Array<Node|Function|Node>>} overrides - The overrides mapping target nodes to callback functions or overriding nodes.
* @param {Node|null} [flowNode=null] - The node whose context should be modified.
* @param {?string} [shaderStage=null] - The shader stage the overrides apply to, all stages by default. With fragment overrides,
* all varyings of the context are evaluated in the fragment stage, e.g. if the surface is reconstructed per fragment.
* @return {OverrideContextNode} The created override context node.
*/
function overrideNodes(overrides, flowNode = null, shaderStage = null) {
	const overrideNodesMap = /* @__PURE__ */ new Map();
	for (const [node, value] of overrides) {
		let callback = null;
		if (value !== null) {
			callback = typeof value === "function" ? value : () => value;
			if (shaderStage !== null) callback = getStageCallback(node, callback, shaderStage);
		}
		overrideNodesMap.set(node, callback);
	}
	return new OverrideContextNode(overrideNodesMap, flowNode, shaderStage);
}
addMethodChaining("overrideNodes", (flowNode, overrides, shaderStage) => overrideNodes(overrides, flowNode, shaderStage));
/**
* Returns an override callback which only overrides the node in the given shader stage.
*
* @private
* @param {Node} node - The target node.
* @param {Function} callback - The override callback.
* @param {string} shaderStage - The shader stage.
* @return {Function} The override callback of the shader stage.
*/
function getStageCallback(node, callback, shaderStage) {
	return (builder) => builder.shaderStage === shaderStage ? callback(builder) : node;
}
/**
* Special version of {@link PropertyNode} which is used for parameters.
*
* @augments PropertyNode
*/
var ParameterNode = class extends PropertyNode {
	static get type() {
		return "ParameterNode";
	}
	/**
	* Constructs a new parameter node.
	*
	* @param {string} nodeType - The type of the node.
	* @param {?string} [name=null] - The name of the parameter in the shader.
	*/
	constructor(nodeType, name = null) {
		super(nodeType, name);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isParameterNode = true;
	}
	/**
	* Gets the type of a member variable in the parameter node.
	*
	* @param {NodeBuilder} builder - The node builder.
	* @param {string} name - The name of the member variable.
	* @returns {string}
	*/
	getMemberType(builder, name) {
		const type = this.getNodeType(builder);
		const struct = builder.getStructTypeNode(type);
		let memberType;
		if (struct !== null) memberType = struct.getMemberType(builder, name);
		else {
			error(`TSL: Member "${name}" not found in struct "${type}".`, new StackTrace());
			memberType = "float";
		}
		return memberType;
	}
	getHash() {
		return this.id;
	}
	isDeadCode() {
		return false;
	}
	getInputType(builder) {
		return this.getNodeType(builder);
	}
	generate() {
		return this.name;
	}
};
/**
* TSL function for creating a parameter node.
*
* @tsl
* @function
* @param {string} type - The type of the node.
* @param {?string} name - The name of the parameter in the shader.
* @returns {ParameterNode}
*/
var parameter = (type, name) => new ParameterNode(type, name);
/**
* Whether the given node is assignable but has not been assigned. It is just
* an expression, which is generated where it is used instead of in the stack.
*
* @private
* @param {NodeBuilder} builder - The current node builder.
* @param {Node} node - The node to check.
* @return {boolean} Whether the assignable node can be generated as an expression.
*/
var isAssignableExpression = (builder, node) => {
	if (node.assignable !== true) return false;
	const data = builder.getDataFromNode(node);
	return data.forceDeclaration !== true && data.assign !== true && data.statement !== true;
};
/**
* Whether the given node of a stack calls a function that is not pure: the node is marked by the call
* of the function, or it is the call itself, e.g. the call that a function returns.
*
* @private
* @param {NodeBuilder} builder - The current node builder.
* @param {Node} node - The node of the stack.
* @return {boolean} Whether the node calls a function that is not pure.
*/
var callsFunction = (builder, node) => {
	if (builder.getNodeProperties(node).callsFunction === true) return true;
	return node.isShaderCallNodeInternal === true && node.isSetup(builder) && node.isPure(builder) === false;
};
/**
* Whether the given node of a stack is dead code, see {@link Node#isDeadCode}. A node that calls a function
* which is not pure is kept, since the function can assign values which are read, see {@link StackNode#isPure}.
*
* @private
* @param {NodeBuilder} builder - The current node builder.
* @param {Node} node - The node to check.
* @return {boolean} Whether the node is dead code.
*/
var isDeadNode = (builder, node) => builder.getNodeProperties(node).callsFunction !== true && node.isDeadCode(builder);
/**
* Whether the dead code of the given stack is removed in the analyze stage. A value can be read in the next iteration
* of a loop before it is assigned, so the outermost loop body analyzes its nodes until no node is added, but the nodes
* of the blocks in it, e.g. the branches of an `If()`, are all analyzed, since they are not analyzed again.
*
* @private
* @param {NodeBuilder} builder - The current node builder.
* @param {StackNode} parentStack - The active stack where the stack is built.
* @return {boolean} Whether the dead code of the stack is removed.
*/
var removesDeadCode = (builder, parentStack) => {
	const block = builder.context.nodeBlock;
	if (block === void 0) return true;
	return block.parent === null && parentStack !== void 0 && block.stack === parentStack && block.node === parentStack._currentNode;
};
/**
* Stack is a helper for Nodes that need to produce stack-based code instead of continuous flow.
* They are usually needed in cases like `If`, `Else`.
*
* @augments Node
*/
var StackNode = class extends Node {
	static get type() {
		return "StackNode";
	}
	/**
	* Constructs a new stack node.
	*
	* @param {?StackNode} [parent=null] - The parent stack node.
	*/
	constructor(parent = null) {
		super();
		/**
		* List of nodes.
		*
		* @type {Array<Node>}
		*/
		this.nodes = [];
		/**
		* The output node.
		*
		* @type {?Node}
		* @default null
		*/
		this.outputNode = null;
		/**
		* The parent stack node.
		*
		* @type {?StackNode}
		* @default null
		*/
		this.parent = parent;
		/**
		* The function calls of the code of this stack whose values are not used yet, e.g. `fn()`.
		* A call is used when it is converted by `nodeObject()`, e.g. as parameter of another node.
		* The call of a function that is not pure is a statement, otherwise it is dead code.
		*
		* @type {?Set<Node>}
		* @default null
		*/
		this.unusedCalls = null;
		/**
		* The current conditional node.
		*
		* @private
		* @type {ConditionalNode}
		* @default null
		*/
		this._currentCond = null;
		/**
		* The number of nodes of the stack after the last `If()`, so `ElseIf()`
		* knows the nodes that its condition added to the stack.
		*
		* @private
		* @type {number}
		* @default 0
		*/
		this._condStackLength = 0;
		/**
		* The expression node. Only
		* relevant for Switch/Case.
		*
		* @private
		* @type {Node}
		* @default null
		*/
		this._expressionNode = null;
		/**
		* The current node being processed.
		*
		* @private
		* @type {Node}
		* @default null
		*/
		this._currentNode = null;
		/**
		* Stores additional data for nodes that are added to the stack.
		*
		* @private
		* @type {Map<Node, {delta: number}>}
		*/
		this._nodeDataLibrary = /* @__PURE__ */ new Map();
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isStackNode = true;
	}
	isCacheable() {
		return false;
	}
	getElementType(builder) {
		return this.outputNode ? this.outputNode.getElementType(builder) : "void";
	}
	generateNodeType(builder) {
		return this.outputNode ? this.outputNode.getNodeType(builder) : "void";
	}
	getMemberType(builder, name) {
		return this.outputNode ? this.outputNode.getMemberType(builder, name) : "void";
	}
	/**
	* Adds a node to this stack.
	*
	* @param {Node} node - The node to add.
	* @param {number} [index=-1] - The index of the node. If not specified, the node will be added to the end of the stack.
	* @return {StackNode} A reference to this stack node.
	*/
	addToStack(node, index = -1) {
		if (node.isNode !== true) {
			error("TSL: Invalid node added to stack.", new StackTrace());
			return this;
		}
		if (index === -1) {
			if (this._currentNode) {
				let nodeData = this._nodeDataLibrary.get(this._currentNode);
				if (nodeData === void 0) {
					nodeData = { delta: 0 };
					this._nodeDataLibrary.set(this._currentNode, nodeData);
				}
				nodeData.delta++;
				index = this.nodes.indexOf(this._currentNode) + nodeData.delta;
			} else index = this.nodes.length;
		}
		this.nodes.splice(index, 0, node);
		return this;
	}
	/**
	* Adds a node to the stack before the given node, by default the current node.
	*
	* @param {Node} node - The node to add.
	* @param {?Node} [beforeNode=this._currentNode] - The node of the stack that the node is added before.
	* @return {StackNode} A reference to this stack node.
	*/
	addToStackBefore(node, beforeNode = this._currentNode) {
		const index = beforeNode ? this.nodes.indexOf(beforeNode) : 0;
		return this.addToStack(node, index);
	}
	/**
	* Removes the last nodes added to the stack with {@link StackNode#addToStack}.
	*
	* @private
	* @param {number} count - The number of nodes to remove.
	* @return {Array<Node>} The removed nodes.
	*/
	_removeLastNodes(count) {
		let index = this.nodes.length - count;
		if (this._currentNode && count > 0) {
			const nodeData = this._nodeDataLibrary.get(this._currentNode);
			nodeData.delta -= count;
			index = this.nodes.indexOf(this._currentNode) + nodeData.delta + 1;
		}
		return this.nodes.splice(index, count);
	}
	/**
	* Represent an `if` statement in TSL.
	*
	* @param {Node} boolNode - Represents the condition.
	* @param {Function} method - TSL code which is executed if the condition evaluates to `true`.
	* @return {StackNode} A reference to this stack node.
	*/
	If(boolNode, method) {
		const methodNode = new ShaderNode(method);
		this._currentCond = select(boolNode, methodNode);
		this.addToStack(this._currentCond);
		this._condStackLength = this.nodes.length;
		return this;
	}
	/**
	* Represent an `elseif` statement in TSL.
	*
	* @param {Node} boolNode - Represents the condition.
	* @param {Function} method - TSL code which is executed if the condition evaluates to `true`.
	* @return {StackNode} A reference to this stack node.
	*/
	ElseIf(boolNode, method) {
		const ifNode = select(boolNode, new ShaderNode(method));
		const condNodes = this._removeLastNodes(this.nodes.length - this._condStackLength);
		if (condNodes.length > 0) this.Else(() => {
			const stack = getCurrentStack();
			for (const node of condNodes) stack.addToStack(node);
			return ifNode;
		});
		else this._currentCond.elseNode = ifNode;
		this._currentCond = ifNode;
		return this;
	}
	/**
	* Represent an `else` statement in TSL.
	*
	* @param {Function} method - TSL code which is executed in the `else` case.
	* @return {StackNode} A reference to this stack node.
	*/
	Else(method) {
		this._currentCond.elseNode = new ShaderNode(method);
		return this;
	}
	/**
	* Represents a `switch` statement in TSL.
	*
	* @param {any} expression - Represents the expression.
	* @return {StackNode} A reference to this stack node.
	*/
	Switch(expression) {
		this._expressionNode = nodeObject(expression);
		return this;
	}
	/**
	* Represents a `case` statement in TSL. The TSL version accepts an arbitrary numbers of values.
	* The last parameter must be the callback method that should be executed in the `true` case.
	*
	* @param {...any} params - The values of the `Case()` statement as well as the callback method.
	* @return {StackNode} A reference to this stack node.
	*/
	Case(...params) {
		const caseNodes = [];
		if (params.length >= 2) for (let i = 0; i < params.length - 1; i++) caseNodes.push(this._expressionNode.equal(nodeObject(params[i])));
		else error("TSL: Invalid parameter length. Case() requires at least two parameters.", new StackTrace());
		const methodNode = new ShaderNode(params[params.length - 1]);
		let caseNode = caseNodes[0];
		for (let i = 1; i < caseNodes.length; i++) caseNode = caseNode.or(caseNodes[i]);
		const condNode = select(caseNode, methodNode);
		if (this._currentCond === null) {
			this._currentCond = condNode;
			return this.addToStack(this._currentCond);
		} else {
			this._currentCond.elseNode = condNode;
			this._currentCond = condNode;
			return this;
		}
	}
	/**
	* Represents the default code block of a Switch/Case statement.
	*
	* @param {Function} method - TSL code which is executed in the `else` case.
	* @return {StackNode} A reference to this stack node.
	*/
	Default(method) {
		this.Else(method);
		return this;
	}
	setup(builder) {
		const nodeProperties = builder.getNodeProperties(this);
		let index = 0;
		for (const childNode of this.getChildren()) {
			if (isAssignableExpression(builder, childNode)) continue;
			nodeProperties["node" + index++] = childNode;
		}
		return nodeProperties.outputNode || null;
	}
	/**
	* Whether the nodes of this stack only declare variables and compute values, e.g. the body of a function
	* which does not assign a value or call a function that is not pure.
	* The output can be the call itself, e.g. of a function with layout.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether the stack is pure.
	*/
	isPure(builder) {
		if (this.outputNode && callsFunction(builder, this.outputNode)) return false;
		return this.nodes.every((node) => (node.isVarNode === true || isAssignableExpression(builder, node)) && callsFunction(builder, node) === false);
	}
	isDeadCode(builder) {
		return !this.outputNode && this.nodes.every((node) => isAssignableExpression(builder, node) || isDeadNode(builder, node));
	}
	analyze(builder) {
		builder.increaseUsage(this);
	}
	build(builder, ...params) {
		this._setupInspector(builder);
		const previousStack = getCurrentStack();
		const parentStack = builder.getActiveStack();
		const buildStage = builder.buildStage;
		setCurrentStack(this);
		builder.setActiveStack(this);
		const isContextAssign = builder.isContextAssign();
		let result;
		if (buildStage === "analyze") {
			if (this.outputNode) this.outputNode.build(builder, ...params);
			const previousContext = isContextAssign ? builder.addContext({ assign: false }) : null;
			this._analyzeNodes(builder, removesDeadCode(builder, parentStack));
			if (previousContext !== null) builder.setContext(previousContext);
		} else {
			const previousContext = isContextAssign ? builder.addContext({ assign: false }) : null;
			for (let i = 0; i < this.nodes.length; i++) {
				const node = this.nodes[i];
				if (isAssignableExpression(builder, node)) continue;
				if (buildStage === "setup") this._buildNode(builder, node);
				else if (buildStage === "generate") {
					if (isDeadNode(builder, node)) continue;
					const stages = builder.getDataFromNode(node, "any").stages;
					const parents = stages && stages[builder.shaderStage];
					if (node.isVarNode && parents && parents.length === 1 && parents[0] && parents[0].isStackNode) continue;
					this._buildNode(builder, node, "void");
				}
			}
			if (previousContext !== null) builder.setContext(previousContext);
			if (this.outputNode) {
				const buildResult = this.outputNode.build(builder, ...params);
				if (buildStage !== "generate" || this.outputNode.getNodeType(builder) !== "void") result = buildResult;
			}
			if (buildStage === "setup" && this.unusedCalls !== null) this._setupUnusedCalls(builder);
		}
		if (!this.outputNode) result = super.build(builder, ...params);
		setCurrentStack(previousStack);
		builder.removeActiveStack(this);
		return result;
	}
	/**
	* Analyzes the nodes in reverse order, so the reads of a value are counted before its
	* assignments and the dead code is not analyzed, see {@link Node#isDeadCode}. The nodes
	* are analyzed again until no node is added, e.g. a value read in a loop before it is assigned.
	*
	* @private
	* @param {NodeBuilder} builder - The current node builder.
	* @param {boolean} removeDeadCode - Whether the dead code is not analyzed.
	*/
	_analyzeNodes(builder, removeDeadCode) {
		const analyzedNodes = /* @__PURE__ */ new Set();
		let analyzed = true;
		while (analyzed === true) {
			analyzed = false;
			for (let i = this.nodes.length - 1; i >= 0; i--) {
				const node = this.nodes[i];
				if (analyzedNodes.has(node) || isAssignableExpression(builder, node) || removeDeadCode && isDeadNode(builder, node)) continue;
				analyzedNodes.add(node);
				analyzed = true;
				this._buildNode(builder, node, this);
			}
		}
	}
	/**
	* Sets up the function calls of the code of this stack whose values are not used, see {@link StackNode#unusedCalls}.
	* The call of a function that is not pure is a statement, since it can assign values, otherwise it is dead code.
	*
	* @private
	* @param {NodeBuilder} builder - The current node builder.
	*/
	_setupUnusedCalls(builder) {
		for (const node of this.unusedCalls) {
			if (node.isSetup(builder)) continue;
			this._buildNode(builder, node);
			if (node.isPure(builder) === false) builder.getDataFromNode(node).statement = true;
		}
	}
	/**
	* Builds a node of the stack as the current node, so the nodes added
	* to the stack during its build are added after it.
	*
	* @private
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node} node - The node to build.
	* @param {?(string|Node)} [output] - The output of the build.
	*/
	_buildNode(builder, node, output) {
		const previousNode = this._currentNode;
		this._currentNode = node;
		node.build(builder, output);
		this._currentNode = previousNode;
	}
};
/**
* TSL function for creating a stack node.
*
* @tsl
* @function
* @param {?StackNode} [parent=null] - The parent stack node.
* @returns {StackNode}
*/
var stack = /*@__PURE__*/ nodeProxy(StackNode).setParameterLength(0, 1);
/**
* Generates a layout for struct members.
* This function takes an object representing struct members and returns an array of member layouts.
* Each member layout includes the member's name, type, and whether it is atomic.
*
* @param {Object.<string, string|Object>} members - An object where keys are member names and values are either types (as strings) or objects with type and atomic properties.
* @returns {Array.<{name: string, type: string, atomic: boolean}>} An array of member layouts.
*/
function getMembersLayout(members) {
	return Object.entries(members).map(([name, value]) => {
		if (typeof value === "string") return {
			name,
			type: value,
			atomic: false
		};
		return {
			name,
			type: value.type,
			atomic: value.atomic || false
		};
	});
}
/**
* Represents a struct type node in the node-based system.
* This class is used to define and manage the layout and types of struct members.
* It extends the base Node class and provides methods to get the length of the struct,
* retrieve member types, and generate the struct type for a builder.
*
* @augments Node
*/
var StructTypeNode = class extends Node {
	static get type() {
		return "StructTypeNode";
	}
	/**
	* Creates an instance of StructTypeNode.
	*
	* @param {Object} membersLayout - The layout of the members for the struct.
	* @param {?string} [name=null] - The optional name of the struct.
	*/
	constructor(membersLayout, name = null) {
		super("struct");
		/**
		* The layout of the members for the struct
		*
		* @type {Array.<{name: string, type: string, atomic: boolean}>}
		*/
		this.membersLayout = getMembersLayout(membersLayout);
		/**
		* The name of the struct.
		*
		* @type {?string}
		* @default null
		*/
		this.name = name;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isStructTypeNode = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* Returns the length of the struct in 4-byte elements (e.g. float or int components).
	* The length is calculated by summing the lengths of the struct's members, accounting for memory alignment.
	* To get the size in bytes, multiply the returned value by 4.
	*
	* @returns {number} The length of the struct in 4-byte elements.
	*/
	getLength() {
		let maxAlignment = 1;
		let offset = 0;
		for (const member of this.membersLayout) {
			const type = member.type;
			const itemSize = getMemoryLengthFromType(type);
			const alignment = getAlignmentFromType(type);
			maxAlignment = Math.max(maxAlignment, alignment);
			const overhang = offset % maxAlignment % alignment;
			if (overhang !== 0) offset += alignment - overhang;
			offset += itemSize;
		}
		return Math.ceil(offset / maxAlignment) * maxAlignment;
	}
	getMemberType(builder, name) {
		const member = this.membersLayout.find((m) => m.name === name);
		return member ? member.type : "void";
	}
	generateNodeType(builder) {
		return builder.getStructTypeFromNode(this, this.membersLayout, this.name).name;
	}
	setup(builder) {
		builder.getStructTypeFromNode(this, this.membersLayout, this.name);
		builder.addInclude(this);
	}
	generate(builder) {
		return this.getNodeType(builder);
	}
};
/**
* StructNode allows to create custom structures with multiple members.
* This can also be used to define structures in attribute and uniform data.
*
* ```js
* // Define a custom struct
* const BoundingBox = struct( { min: 'vec3', max: 'vec3' } );
*
* // Create a new instance of the struct
* const bb = BoundingBox( vec3( 0 ), vec3( 1 ) ); // style 1
* const bb = BoundingBox( { min: vec3( 0 ), max: vec3( 1 ) } ); // style 2
*
* // Access the struct members
* const min = bb.get( 'min' );
*
* // Assign a new value to a member
* min.assign( vec3() );
* ```
* @augments Node
*/
var StructNode = class extends Node {
	static get type() {
		return "StructNode";
	}
	constructor(structTypeNode, values) {
		super("vec3");
		this.structTypeNode = structTypeNode;
		this.values = values;
		this.isStructNode = true;
	}
	isCacheable() {
		return false;
	}
	generateNodeType(builder) {
		return this.structTypeNode.getNodeType(builder);
	}
	getMemberType(builder, name) {
		return this.structTypeNode.getMemberType(builder, name);
	}
	_getChildren() {
		const children = super._getChildren();
		const structTypeProperty = children.find((child) => child.childNode === this.structTypeNode);
		children.splice(children.indexOf(structTypeProperty), 1);
		children.push(structTypeProperty);
		return children;
	}
	generate(builder) {
		const nodeVar = builder.getVarFromNode(this);
		const structType = nodeVar.type;
		const propertyName = builder.getPropertyName(nodeVar);
		builder.addLineFlowCode(`${propertyName} = ${builder.generateStruct(structType, this.structTypeNode.membersLayout, this.values)}`, this);
		return nodeVar.name;
	}
};
/**
* TSL function for creating a struct node.
*
* @tsl
* @function
* @param {Object} membersLayout - The layout of the struct members.
* @param {?string} [name=null] - The name of the struct.
* @returns {Function} The struct function.
*/
var struct = (membersLayout, name = null) => {
	const structType = new StructTypeNode(membersLayout, name);
	const struct = (...params) => {
		let values = null;
		if (params.length > 0) {
			if (isArrayAsParameter(params)) {
				values = {};
				const names = Object.keys(membersLayout);
				for (let i = 0; i < params.length; i++) values[names[i]] = nodeObject(params[i]);
			} else values = params[0];
		}
		return new StructNode(structType, values);
	};
	return nodeProxyConstructor(struct, structType);
};
/**
* This node can be used to define multiple outputs in a shader programs.
*
* @augments Node
*/
var OutputStructNode = class extends Node {
	static get type() {
		return "OutputStructNode";
	}
	/**
	* Constructs a new output struct node. The constructor can be invoked with an
	* arbitrary number of nodes representing the members.
	*
	* @param {...Node} members - A parameter list of nodes.
	*/
	constructor(...members) {
		super();
		/**
		* An array of nodes which defines the output.
		*
		* @type {Array<Node>}
		*/
		this.members = members;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isOutputStructNode = true;
	}
	isCacheable() {
		return false;
	}
	generateNodeType() {
		return "OutputType";
	}
	generate(builder) {
		const nodeData = builder.getDataFromNode(this);
		if (nodeData.membersLayout === void 0) {
			const members = this.members;
			const membersLayout = [];
			for (let i = 0; i < members.length; i++) {
				const name = "m" + i;
				const type = members[i].getNodeType(builder);
				membersLayout.push({
					name,
					type,
					index: i
				});
			}
			nodeData.membersLayout = membersLayout;
			nodeData.structType = builder.getOutputStructTypeFromNode(this, nodeData.membersLayout);
		}
		const propertyName = builder.getOutputStructName();
		const members = this.members;
		const structPrefix = propertyName !== "" ? propertyName + "." : "";
		for (let i = 0; i < members.length; i++) {
			const snippet = members[i].build(builder, nodeData.membersLayout[i].type);
			builder.addLineFlowCode(`${structPrefix}m${i} = ${snippet}`, this);
		}
		return propertyName;
	}
};
/**
* TSL function for creating an output struct node.
*
* @tsl
* @function
* @param {...Node} members - A parameter list of nodes.
* @returns {OutputStructNode}
*/
var outputStruct = /*@__PURE__*/ nodeProxy(OutputStructNode);
/**
* Represents blending configuration.
*
* This class encapsulates all blending-related properties that control how
* a material's colors are combined with the colors already in the frame buffer.
*/
var BlendMode = class {
	/**
	* Constructs a new blending configuration.
	*
	* @param {(NoBlending|NormalBlending|AdditiveBlending|SubtractiveBlending|MultiplyBlending|CustomBlending|MaterialBlending)} [blending=NormalBlending] - The blending mode.
	*/
	constructor(blending = 1) {
		/**
		* Defines the blending type.
		*
		* It must be set to `CustomBlending` if custom blending properties like
		* {@link BlendMode#blendSrc}, {@link BlendMode#blendDst} or {@link BlendMode#blendEquation}
		* should have any effect.
		*
		* @type {(NoBlending|NormalBlending|AdditiveBlending|SubtractiveBlending|MultiplyBlending|CustomBlending|MaterialBlending)}
		* @default NormalBlending
		*/
		this.blending = blending;
		/**
		* Defines the blending source factor.
		*
		* This determines how the source (incoming) fragment color is factored before being added
		* to the destination (existing) fragment color in the frame buffer.
		*
		* @type {(ZeroFactor|OneFactor|SrcColorFactor|OneMinusSrcColorFactor|SrcAlphaFactor|OneMinusSrcAlphaFactor|DstAlphaFactor|OneMinusDstAlphaFactor|DstColorFactor|OneMinusDstColorFactor|SrcAlphaSaturateFactor|ConstantColorFactor|OneMinusConstantColorFactor|ConstantAlphaFactor|OneMinusConstantAlphaFactor)}
		* @default SrcAlphaFactor
		*/
		this.blendSrc = 204;
		/**
		* Defines the blending destination factor.
		*
		* This determines how the destination (existing) fragment color in the frame buffer
		* is factored before being combined with the source (incoming) fragment color.
		*
		* @type {(ZeroFactor|OneFactor|SrcColorFactor|OneMinusSrcColorFactor|SrcAlphaFactor|OneMinusSrcAlphaFactor|DstAlphaFactor|OneMinusDstAlphaFactor|DstColorFactor|OneMinusDstColorFactor|SrcAlphaSaturateFactor|ConstantColorFactor|OneMinusConstantColorFactor|ConstantAlphaFactor|OneMinusConstantAlphaFactor)}
		* @default OneMinusSrcAlphaFactor
		*/
		this.blendDst = 205;
		/**
		* Defines the blending equation.
		*
		* This determines how the source and destination colors are combined.
		*
		* @type {(AddEquation|SubtractEquation|ReverseSubtractEquation|MinEquation|MaxEquation)}
		* @default AddEquation
		*/
		this.blendEquation = 100;
		/**
		* Defines the blending source alpha factor.
		*
		* When set, this allows separate control of the alpha channel's source blending factor.
		* If `null`, {@link BlendMode#blendSrc} is used for the alpha channel as well.
		*
		* @type {?(ZeroFactor|OneFactor|SrcColorFactor|OneMinusSrcColorFactor|SrcAlphaFactor|OneMinusSrcAlphaFactor|DstAlphaFactor|OneMinusDstAlphaFactor|DstColorFactor|OneMinusDstColorFactor|SrcAlphaSaturateFactor|ConstantColorFactor|OneMinusConstantColorFactor|ConstantAlphaFactor|OneMinusConstantAlphaFactor)}
		* @default null
		*/
		this.blendSrcAlpha = null;
		/**
		* Defines the blending destination alpha factor.
		*
		* When set, this allows separate control of the alpha channel's destination blending factor.
		* If `null`, {@link BlendMode#blendDst} is used for the alpha channel as well.
		*
		* @type {?(ZeroFactor|OneFactor|SrcColorFactor|OneMinusSrcColorFactor|SrcAlphaFactor|OneMinusSrcAlphaFactor|DstAlphaFactor|OneMinusDstAlphaFactor|DstColorFactor|OneMinusDstColorFactor|SrcAlphaSaturateFactor|ConstantColorFactor|OneMinusConstantColorFactor|ConstantAlphaFactor|OneMinusConstantAlphaFactor)}
		* @default null
		*/
		this.blendDstAlpha = null;
		/**
		* Defines the blending equation of the alpha channel.
		*
		* When set, this allows separate control of the alpha channel's blending equation.
		* If `null`, {@link BlendMode#blendEquation} is used for the alpha channel as well.
		*
		* @type {?(AddEquation|SubtractEquation|ReverseSubtractEquation|MinEquation|MaxEquation)}
		* @default null
		*/
		this.blendEquationAlpha = null;
		/**
		* Defines whether to premultiply the alpha (transparency) value.
		*
		* If `true`, the RGB color of the texture or material is multiplied by its alpha value.
		* This is useful for transparent textures/materials where the color data
		* should already include the transparency information.
		*
		* @type {boolean}
		* @default false
		*/
		this.premultiplyAlpha = false;
	}
	/**
	* Copies the blending properties from the given source to this instance.
	*
	* @param {BlendMode} source - The blending configuration to copy from.
	* @return {BlendMode} A reference to this instance.
	*/
	copy(source) {
		this.blending = source.blending;
		this.blendSrc = source.blendSrc;
		this.blendDst = source.blendDst;
		this.blendEquation = source.blendEquation;
		this.blendSrcAlpha = source.blendSrcAlpha;
		this.blendDstAlpha = source.blendDstAlpha;
		this.blendEquationAlpha = source.blendEquationAlpha;
		this.premultiplyAlpha = source.premultiplyAlpha;
		return this;
	}
	/**
	* Returns a clone of this blending configuration.
	*
	* @return {BlendMode} A new Blending instance with the same properties.
	*/
	clone() {
		return new this.constructor().copy(this);
	}
};
/**
* A four-component version of {@link Color} which is internally
* used by the renderer to represents clear color with alpha as
* one object.
*
* @private
* @augments Color
*/
var Color4 = class extends Color {
	/**
	* Constructs a new four-component color.
	* You can also pass a single THREE.Color, hex or
	* string argument to this constructor.
	*
	* @param {number|string} [r=1] - The red value.
	* @param {number} [g=1] - The green value.
	* @param {number} [b=1] - The blue value.
	* @param {number} [a=1] - The alpha value.
	*/
	constructor(r, g, b, a = 1) {
		super(r, g, b);
		this.a = a;
	}
	/**
	* Overwrites the default to honor alpha.
	* You can also pass a single THREE.Color, hex or
	* string argument to this method.
	*
	* @param {number|string|Color} r - The red value.
	* @param {number} [g] - The green value.
	* @param {number} [b] - The blue value.
	* @param {number} [a=1] - The alpha value.
	* @return {Color4} A reference to this object.
	*/
	set(r, g, b, a = 1) {
		this.a = a;
		return super.set(r, g, b);
	}
	/**
	* Overwrites the default to honor alpha.
	*
	* @param {Color4} color - The color to copy.
	* @return {Color4} A reference to this object.
	*/
	copy(color) {
		if (color.a !== void 0) this.a = color.a;
		return super.copy(color);
	}
	/**
	* Overwrites the default to honor alpha.
	*
	* @return {Color4} The cloned color.
	*/
	clone() {
		return new this.constructor(this.r, this.g, this.b, this.a);
	}
	*[Symbol.iterator]() {
		yield this.r;
		yield this.g;
		yield this.b;
		yield this.a;
	}
};
var _noBlending = new BlendMode(0);
var _materialBlending = new BlendMode(6);
/**
* This node can be used setup a MRT context for rendering. A typical MRT setup for
* post-processing is shown below:
* ```js
* const mrtNode = mrt( {
*   output: output,
*   normal: normalView
* } ) ;
* ```
* The MRT output is defined as a dictionary.
*
* @augments OutputStructNode
*/
var MRTNode = class extends OutputStructNode {
	static get type() {
		return "MRTNode";
	}
	/**
	* Constructs a new MRT node.
	*
	* @param {Object<string, Node>} outputNodes - The MRT outputs.
	*/
	constructor(outputNodes) {
		super();
		/**
		* A dictionary representing the MRT outputs. The key
		* is the name of the output, the value the node which produces
		* the output result.
		*
		* @type {Object<string, Node>}
		*/
		this.outputNodes = outputNodes;
		/**
		* A dictionary storing the blend modes for each output.
		*
		* @type {Object<string, BlendMode>}
		*/
		this.blendModes = { output: _materialBlending };
		/**
		* A dictionary storing the clear colors for each output.
		*
		* @type {Object<string, Color4>}
		*/
		this.clearColors = {};
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isMRTNode = true;
	}
	/**
	* Sets the blend mode for the given output name.
	*
	* @param {string} name - The name of the output.
	* @param {BlendMode} blend - The blending mode.
	* @return {MRTNode} The current MRT node.
	*/
	setBlendMode(name, blend) {
		this.blendModes[name] = blend;
		return this;
	}
	/**
	* Returns the blend mode for the given output name.
	*
	* @param {string} name - The name of the output.
	* @return {BlendMode} The blend mode.
	*/
	getBlendMode(name) {
		return this.blendModes[name] || _noBlending;
	}
	/**
	* Sets the clear color for the given output name.
	*
	* @param {string} name - The name of the output.
	* @param {number|string|Color} color - The clear color.
	* @param {number} [alpha=1] - The clear alpha.
	* @return {MRTNode} The current MRT node.
	*/
	setClearColor(name, color, alpha = 1) {
		const clearColor = this.clearColors[name] || (this.clearColors[name] = new Color4());
		clearColor.set(color);
		clearColor.a = alpha;
		return this;
	}
	/**
	* Returns the clear color for the given output name.
	*
	* @param {string} name - The name of the output.
	* @return {?Color4} The clear color. Returns `null` if no clear color is defined
	* which means the renderer's default clear policy is applied.
	*/
	getClearColor(name) {
		return this.clearColors[name] || null;
	}
	/**
	* Returns `true` if the MRT node has an output with the given name.
	*
	* @param {string} name - The name of the output.
	* @return {boolean} Whether the MRT node has an output for the given name or not.
	*/
	has(name) {
		return this.outputNodes[name] !== void 0;
	}
	/**
	* Returns the output node for the given name.
	*
	* @param {string} name - The name of the output.
	* @return {Node} The output node.
	*/
	get(name) {
		return this.outputNodes[name];
	}
	/**
	* Merges the outputs of the given MRT node with the outputs of this node.
	*
	* @param {MRTNode} mrtNode - The MRT to merge.
	* @return {MRTNode} A new MRT node with merged outputs..
	*/
	merge(mrtNode) {
		const outputs = {
			...this.outputNodes,
			...mrtNode.outputNodes
		};
		const blendModes = {
			...this.blendModes,
			...mrtNode.blendModes
		};
		const clearColors = {
			...this.clearColors,
			...mrtNode.clearColors
		};
		const mrtTarget = mrt(outputs);
		mrtTarget.blendModes = blendModes;
		mrtTarget.clearColors = clearColors;
		return mrtTarget;
	}
	setup(builder) {
		const outputNodes = this.outputNodes;
		const textures = builder.renderer.getRenderTarget().textures;
		const members = [];
		for (let i = 0; i < textures.length; i++) {
			const outputNode = outputNodes[textures[i].name] || vec4(0);
			members[i] = outputNode.convert(builder.getOutputType(i));
		}
		this.members = members;
		return super.setup(builder);
	}
};
/**
* TSL function for creating a MRT node.
*
* @tsl
* @function
* @param {Object<string, Node>} outputNodes - The MRT outputs.
* @returns {MRTNode}
*/
var mrt = /*@__PURE__*/ nodeProxy(MRTNode);
/**
* This node represents an operation that reinterprets the bit representation of a value
* in one type as a value in another type.
*
* @augments Node
*/
var BitcastNode = class extends Node {
	static get type() {
		return "BitcastNode";
	}
	/**
	* Constructs a new bitcast node.
	*
	* @param {Node} valueNode - The value to convert.
	* @param {string} conversionType - The type to convert to.
	* @param {?string} [inputType = null] - The expected input data type of the bitcast operation.
	*/
	constructor(valueNode, conversionType, inputType = null) {
		super();
		/**
		* The data to bitcast to a new type.
		*
		* @type {Node}
		*/
		this.valueNode = valueNode;
		/**
		* The type the value will be converted to.
		*
		* @type {string}
		*/
		this.conversionType = conversionType;
		/**
		* The expected input data type of the bitcast operation.
		*
		*
		* @type {string}
		* @default null
		*/
		this.inputType = inputType;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isBitcastNode = true;
	}
	generateNodeType(builder) {
		if (this.inputType !== null) {
			const valueType = this.valueNode.getNodeType(builder);
			const valueLength = builder.getTypeLength(valueType);
			return builder.getTypeFromLength(valueLength, this.conversionType);
		}
		return this.conversionType;
	}
	generate(builder) {
		const type = this.getNodeType(builder);
		let inputType = "";
		if (this.inputType !== null) {
			const valueType = this.valueNode.getNodeType(builder);
			inputType = builder.getTypeLength(valueType) === 1 ? this.inputType : builder.changeComponentType(valueType, this.inputType);
		} else inputType = this.valueNode.getNodeType(builder);
		return `${builder.getBitcastMethod(type, inputType)}( ${this.valueNode.build(builder, inputType)} )`;
	}
};
/**
* Reinterpret the bit representation of a value in one type as a value in another type.
*
* @tsl
* @function
* @param {Node | number} x - The parameter.
* @param {string} y - The new type.
* @returns {Node}
*/
var bitcast = /*@__PURE__*/ nodeProxyAssignable(BitcastNode).setParameterLength(2);
/**
* Bitcasts a float or a vector of floats to a corresponding integer type with the same element size.
*
* @tsl
* @function
* @param {Node<float>} value - The float or vector of floats to bitcast.
* @returns {BitcastNode}
*/
var floatBitsToInt = (value) => new BitcastNode(value, "int", "float");
/**
* Bitcasts a float or a vector of floats to a corresponding unsigned integer type with the same element size.
*
* @tsl
* @function
* @param {Node<float>} value - The float or vector of floats to bitcast.
* @returns {BitcastNode}
*/
var floatBitsToUint = (value) => new BitcastNode(value, "uint", "float");
/**
* Bitcasts an integer or a vector of integers to a corresponding float type with the same element size.
*
* @tsl
* @function
* @param {Node<int>} value - The integer or vector of integers to bitcast.
* @returns {BitcastNode}
*/
var intBitsToFloat = (value) => new BitcastNode(value, "float", "int");
/**
* Bitcast an unsigned integer or a vector of unsigned integers to a corresponding float type with the same element size.
*
* @tsl
* @function
* @param {Node<uint>} value - The unsigned integer or vector of unsigned integers to bitcast.
* @returns {BitcastNode}
*/
var uintBitsToFloat = (value) => new BitcastNode(value, "float", "uint");
var registeredBitcountFunctions = {};
/**
* This node represents an operation that counts the bits of a piece of shader data.
*
* @augments MathNode
*/
var BitcountNode = class BitcountNode extends MathNode {
	static get type() {
		return "BitcountNode";
	}
	/**
	* Constructs a new bitcount node.
	*
	* @param {'countTrailingZeros'|'countLeadingZeros'|'countOneBits'} method - The method name.
	* @param {Node} aNode - The first input.
	*/
	constructor(method, aNode) {
		super(method, aNode);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isBitcountNode = true;
	}
	/**
	* Casts the input value of the function to an integer if necessary.
	*
	* @private
	* @param {Node<uint>|Node<int>} inputNode - The input value.
	* @param {Node<uint>} outputNode - The output value.
	* @param {string} elementType - The type of the input value.
	*/
	_resolveElementType(inputNode, outputNode, elementType) {
		if (elementType === "int") outputNode.assign(bitcast(inputNode, "uint"));
		else outputNode.assign(inputNode);
	}
	_returnDataNode(inputType) {
		switch (inputType) {
			case "uint": return uint;
			case "int": return int;
			case "uvec2": return uvec2;
			case "uvec3": return uvec3;
			case "uvec4": return uvec4;
			case "ivec2": return ivec2;
			case "ivec3": return ivec3;
			case "ivec4": return ivec4;
		}
	}
	/**
	* Creates and registers a reusable GLSL function that emulates the behavior of countTrailingZeros.
	*
	* @private
	* @param {string} elementType - The type of the input value.
	* @returns {Function} - The generated function
	*/
	_createTrailingZerosBaseLayout(elementType) {
		const outputConvertNode = this._returnDataNode(elementType);
		return Fn(([value]) => {
			If(value.equal(uint(0)), () => {
				return outputConvertNode(32);
			});
			const v = uint(0);
			this._resolveElementType(value, v, elementType);
			const numTrailingZeros = floatBitsToUint(float(v.bitAnd(negate(v)))).shiftRight(23).sub(127);
			return outputConvertNode(numTrailingZeros);
		}, {
			value: elementType,
			return: elementType
		});
	}
	/**
	* Creates and registers a reusable GLSL function that emulates the behavior of countLeadingZeros.
	*
	* @private
	* @param {string} elementType - The type of the input value.
	* @returns {Function} - The generated function
	*/
	_createLeadingZerosBaseLayout(elementType) {
		const outputConvertNode = this._returnDataNode(elementType);
		return Fn(([value]) => {
			If(value.equal(uint(0)), () => {
				return outputConvertNode(32);
			});
			const v = uint(0);
			const n = uint(0);
			this._resolveElementType(value, v, elementType);
			If(v.shiftRight(16).equal(0), () => {
				n.addAssign(16);
				v.shiftLeftAssign(16);
			});
			If(v.shiftRight(24).equal(0), () => {
				n.addAssign(8);
				v.shiftLeftAssign(8);
			});
			If(v.shiftRight(28).equal(0), () => {
				n.addAssign(4);
				v.shiftLeftAssign(4);
			});
			If(v.shiftRight(30).equal(0), () => {
				n.addAssign(2);
				v.shiftLeftAssign(2);
			});
			If(v.shiftRight(31).equal(0), () => {
				n.addAssign(1);
			});
			return outputConvertNode(n);
		}, {
			value: elementType,
			return: elementType
		});
	}
	/**
	* Creates and registers a reusable GLSL function that emulates the behavior of countOneBits.
	*
	* @private
	* @param {string} elementType - The type of the input value.
	* @returns {Function} - The generated function
	*/
	_createOneBitsBaseLayout(elementType) {
		const outputConvertNode = this._returnDataNode(elementType);
		return Fn(([value]) => {
			const v = uint(0);
			this._resolveElementType(value, v, elementType);
			v.assign(v.sub(v.shiftRight(uint(1)).bitAnd(uint(0x55555555))));
			v.assign(v.bitAnd(uint(858993459)).add(v.shiftRight(uint(2)).bitAnd(uint(858993459))));
			const numBits = v.add(v.shiftRight(uint(4))).bitAnd(uint(0xf0f0f0f)).mul(uint(16843009)).shiftRight(uint(24));
			return outputConvertNode(numBits);
		}, {
			value: elementType,
			return: elementType
		});
	}
	/**
	* Creates and registers a reusable GLSL function that emulates the behavior of the specified bitcount function.
	* including considerations for component-wise bitcounts on vector type inputs.
	*
	* @private
	* @param {string} inputType - The type of the input value.
	* @param {number} typeLength - The vec length of the input value.
	* @param {Function} baseFn - The base function that operates on an individual component of the vector.
	* @returns {Function} - The alias function for the specified bitcount method.
	*/
	_createMainLayout(inputType, typeLength, baseFn) {
		const outputConvertNode = this._returnDataNode(inputType);
		return Fn(([value]) => {
			if (typeLength === 1) return outputConvertNode(baseFn(value));
			else {
				const vec = outputConvertNode(0);
				const components = [
					"x",
					"y",
					"z",
					"w"
				];
				for (let i = 0; i < typeLength; i++) {
					const component = components[i];
					vec[component].assign(baseFn(value[component]));
				}
				return vec;
			}
		}, {
			value: inputType,
			return: inputType
		});
	}
	setup(builder) {
		const { method, aNode } = this;
		const { renderer } = builder;
		if (renderer.backend.isWebGPUBackend) return super.setup(builder);
		const inputType = this.getInputType(builder);
		const elementType = builder.getElementType(inputType);
		const typeLength = builder.getTypeLength(inputType);
		const baseMethod = `${method}_base_${elementType}`;
		const newMethod = `${method}_${inputType}`;
		let baseFn = registeredBitcountFunctions[baseMethod];
		if (baseFn === void 0) {
			switch (method) {
				case BitcountNode.COUNT_LEADING_ZEROS:
					baseFn = this._createLeadingZerosBaseLayout(elementType);
					break;
				case BitcountNode.COUNT_TRAILING_ZEROS:
					baseFn = this._createTrailingZerosBaseLayout(elementType);
					break;
				case BitcountNode.COUNT_ONE_BITS: baseFn = this._createOneBitsBaseLayout(elementType);
			}
			registeredBitcountFunctions[baseMethod] = baseFn;
		}
		let fn = registeredBitcountFunctions[newMethod];
		if (fn === void 0) {
			fn = this._createMainLayout(inputType, typeLength, baseFn);
			registeredBitcountFunctions[newMethod] = fn;
		}
		return Fn(() => {
			return fn(aNode);
		})();
	}
	static get COUNT_TRAILING_ZEROS() {
		return "countTrailingZeros";
	}
	static get COUNT_LEADING_ZEROS() {
		return "countLeadingZeros";
	}
	static get COUNT_ONE_BITS() {
		return "countOneBits";
	}
};
/**
* Finds the number of consecutive 0 bits from the least significant bit of the input value,
* which is also the index of the least significant bit of the input value.
*
* Can only be used with {@link WebGPURenderer}. The WebGL 2 backend uses an emulated implementation.
*
* @tsl
* @function
* @param {Node | number} x - The input value.
* @returns {Node}
*/
var countTrailingZeros = /*@__PURE__*/ nodeProxyAssignable(BitcountNode, BitcountNode.COUNT_TRAILING_ZEROS).setParameterLength(1);
/**
* Finds the number of consecutive 0 bits starting from the most significant bit of the input value.
*
* Can only be used with {@link WebGPURenderer}. The WebGL 2 backend uses an emulated implementation.
*
* @tsl
* @function
* @param {Node | number} x - The input value.
* @returns {Node}
*/
var countLeadingZeros = /*@__PURE__*/ nodeProxyAssignable(BitcountNode, BitcountNode.COUNT_LEADING_ZEROS).setParameterLength(1);
/**
* Finds the number of '1' bits set in the input value
*
* Can only be used with {@link WebGPURenderer}. The WebGL 2 backend uses an emulated implementation.
*
* @tsl
* @function
* @param {Node | number} x - The input value.
* @returns {Node}
*/
var countOneBits = /*@__PURE__*/ nodeProxyAssignable(BitcountNode, BitcountNode.COUNT_ONE_BITS).setParameterLength(1);
/**
* Generates a hash value in the range `[0, 1]` from the given seed. The seed is
* converted to `uint`, so the fractional part of a float seed is discarded.
*
* @tsl
* @function
* @param {Node<uint>} seed - The seed.
* @return {Node<float>} The hash value.
*/
var hash = /*@__PURE__*/ Fn(([seed]) => {
	const state = seed.toUint().mul(747796405).add(0xac564b05);
	const word = state.shiftRight(state.shiftRight(28).add(4)).bitXor(state).mul(277803737);
	return word.shiftRight(22).bitXor(word).toFloat().mul(1 / 2 ** 32);
}, {
	seed: "uint",
	return: "float"
});
/**
* A function that remaps the `[0,1]` interval into the `[0,1]` interval.
* The corners are mapped to `0` and the center to `1`.
* Reference: {@link https://iquilezles.org/articles/functions/}.
*
* @tsl
* @function
* @param {Node<float>} x - The value to remap.
* @param {Node<float>} k - Allows to control the remapping functions shape by rising the parabola to a power `k`.
* @return {Node<float>} The remapped value.
*/
var parabola = /*@__PURE__*/ Fn(([x, k]) => {
	return pow(mul(4, x.mul(sub(1, x))), k);
}, {
	x: "float",
	k: "float",
	return: "float"
});
/**
* A function that remaps the `[0,1]` interval into the `[0,1]` interval.
* Expands the sides and compresses the center, and keeps `0.5` mapped to `0.5`.
* Reference: {@link https://iquilezles.org/articles/functions/}.
*
* @tsl
* @function
* @param {Node<float>} x - The value to remap.
* @param {Node<float>} k - `k=1` is the identity curve,`k<1` produces the classic `gain()` shape, and `k>1` produces "s" shaped curves.
* @return {Node<float>} The remapped value.
*/
var gain = /*@__PURE__*/ Fn(([x, k]) => {
	return select(x.lessThan(.5), pow(mul(2, x), k).mul(.5), sub(1, pow(mul(2, sub(1, x)), k).mul(.5)));
}, {
	x: "float",
	k: "float",
	return: "float"
});
/**
* A function that remaps the `[0,1]` interval into the `[0,1]` interval.
* A generalization of the `parabola()`. Keeps the corners mapped to 0 but allows the control of the shape one either side of the curve.
* Reference: {@link https://iquilezles.org/articles/functions/}.
*
* @tsl
* @function
* @param {Node<float>} x - The value to remap.
* @param {Node<float>} a - First control parameter.
* @param {Node<float>} b - Second control parameter.
* @return {Node<float>} The remapped value.
*/
var pcurve = /*@__PURE__*/ Fn(([x, a, b]) => {
	return pow(div(pow(x, a), add(pow(x, a), pow(sub(1, x), b))), div(1, a));
}, {
	x: "float",
	a: "float",
	b: "float",
	return: "float"
});
/**
* A phase shifted sinus curve that starts at zero and ends at zero, with bouncing behavior.
* Reference: {@link https://iquilezles.org/articles/functions/}.
*
* @tsl
* @function
* @param {Node<float>} x - The value to compute the sin for.
* @param {Node<float>} k - Controls the amount of bounces.
* @return {Node<float>} The result value.
*/
var sinc = /*@__PURE__*/ Fn(([x, k]) => {
	const arg = abs(PI.mul(k.mul(x).sub(1))).max(EPSILON).toConst();
	return sin(arg).div(arg);
}, {
	x: "float",
	k: "float",
	return: "float"
});
/**
* Returns a right-handed orthonormal basis around the normal.
*
* @tsl
* @function
* @param {Node<vec3>} normal - The unit vector.
* @return {Node<mat3>} The tangent, the bitangent and the normal as columns.
*/
var orthonormalBasis = /*@__PURE__*/ Fn(([normal]) => {
	const signZ = select(normal.z.greaterThanEqual(0), float(1), float(-1)).toConst();
	const a = float(-1).div(signZ.add(normal.z)).toConst();
	const b = normal.x.mul(normal.y).mul(a).toConst();
	return mat3(vec3(normal.x.mul(normal.x).mul(a).mul(signZ).add(1), b.mul(signZ), normal.x.mul(signZ).negate()).toConst(), vec3(b, normal.y.mul(normal.y).mul(a).add(signZ), normal.y.negate()).toConst(), normal);
}, {
	normal: "vec3",
	return: "mat3"
});
/**
* This node represents an operation that packs floating-point values of a vector into an unsigned 32-bit integer
*
* @augments Node
*/
var PackFloatNode = class extends Node {
	static get type() {
		return "PackFloatNode";
	}
	/**
	*
	* @param {'snorm' | 'unorm' | 'float16'} encoding - The numeric encoding that describes how the float values are mapped to the integer range.
	* @param {Node} vectorNode - The vector node to be packed
	*/
	constructor(encoding, vectorNode) {
		super();
		/**
		* The vector to be packed.
		*
		* @type {Node}
		*/
		this.vectorNode = vectorNode;
		/**
		* The numeric encoding.
		*
		* @type {string}
		*/
		this.encoding = encoding;
		/**
		* The component layout of the packed integer.
		*
		* @type {'2x16' | '4x8'}
		* @default '2x16'
		*/
		this.layout = "2x16";
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isPackFloatNode = true;
	}
	generateNodeType() {
		return "uint";
	}
	generate(builder) {
		const inputType = this.vectorNode.getNodeType(builder);
		return `${builder.getFloatPackingMethod(this.encoding, this.layout)}(${this.vectorNode.build(builder, inputType)})`;
	}
};
/**
* Converts each component of the normalized float to 16-bit integer values. The results are packed into a single unsigned integer.
* round(clamp(c, -1, +1) * 32767.0)
*
* @tsl
* @function
* @param {Node<vec2>} value - The 2-component vector to be packed
* @returns {Node}
*/
var packSnorm2x16 = /*@__PURE__*/ nodeProxyAssignable(PackFloatNode, "snorm").setParameterLength(1);
/**
* Converts each component of the normalized float to 16-bit integer values. The results are packed into a single unsigned integer.
* round(clamp(c, 0, +1) * 65535.0)
*
* @tsl
* @function
* @param {Node<vec2>} value - The 2-component vector to be packed
* @returns {Node}
*/
var packUnorm2x16 = /*@__PURE__*/ nodeProxyAssignable(PackFloatNode, "unorm").setParameterLength(1);
/**
* Converts each component of the vec2 to 16-bit floating-point values. The results are packed into a single unsigned integer.
*
* @tsl
* @function
* @param {Node<vec2>} value - The 2-component vector to be packed
* @returns {Node}
*/
var packHalf2x16 = /*@__PURE__*/ nodeProxyAssignable(PackFloatNode, "float16").setParameterLength(1);
/**
* Converts each component of the normalized float to 8-bit integer values. The results are packed into a single unsigned integer.
*
* @tsl
* @function
* @param {Node<vec4>} value - The 4-component vector to be packed
* @returns {Node}
*/
var packSnorm4x8 = /*@__PURE__*/ nodeProxyAssignable(PackFloatNode, "snorm", null, { layout: "4x8" }).setParameterLength(1);
/**
* Converts each component of the normalized float to 8-bit integer values. The results are packed into a single unsigned integer.
*
* @tsl
* @function
* @param {Node<vec4>} value - The 4-component vector to be packed
* @returns {Node}
*/
var packUnorm4x8 = /*@__PURE__*/ nodeProxyAssignable(PackFloatNode, "unorm", null, { layout: "4x8" }).setParameterLength(1);
/**
* Represents one of the built-in functions of WGSL's `packed_4x8_integer_dot_product`
* language extension. If the extension is not available, the node falls back to an
* emulation with plain integer bit operations.
*
* @augments Node
*/
var Packed4x8IntegerNode = class Packed4x8IntegerNode extends Node {
	static get type() {
		return "Packed4x8IntegerNode";
	}
	/**
	* Constructs a packed 4x8 integer function node.
	*
	* @param {string} method - The WGSL built-in function name.
	* @param {Node} aNode - The first argument.
	* @param {?Node} [bNode=null] - The optional second argument.
	*/
	constructor(method, aNode, bNode = null) {
		super();
		/**
		* The WGSL built-in function name.
		*
		* @type {string}
		*/
		this.method = method;
		/**
		* The first argument.
		*
		* @type {Node}
		*/
		this.aNode = aNode;
		/**
		* The optional second argument.
		*
		* @type {?Node}
		*/
		this.bNode = bNode;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isPacked4x8IntegerNode = true;
	}
	getInputType() {
		const method = this.method;
		if (method === Packed4x8IntegerNode.PACK4X_I8 || method === Packed4x8IntegerNode.PACK4X_I8_CLAMP) return "ivec4";
		else if (method === Packed4x8IntegerNode.PACK4X_U8 || method === Packed4x8IntegerNode.PACK4X_U8_CLAMP) return "uvec4";
		return "uint";
	}
	generateNodeType() {
		const method = this.method;
		if (method === Packed4x8IntegerNode.DOT4_I8_PACKED) return "int";
		else if (method === Packed4x8IntegerNode.UNPACK4X_I8) return "ivec4";
		else if (method === Packed4x8IntegerNode.UNPACK4X_U8) return "uvec4";
		return "uint";
	}
	/**
	* Returns the reusable `Fn()` definition that emulates this node's method.
	*
	* @private
	* @returns {Function} The emulation function.
	*/
	_getEmulatedFn() {
		switch (this.method) {
			case Packed4x8IntegerNode.DOT4_U8_PACKED: return emulatedDot4U8Packed;
			case Packed4x8IntegerNode.DOT4_I8_PACKED: return emulatedDot4I8Packed;
			case Packed4x8IntegerNode.PACK4X_I8: return emulatedPack4xI8;
			case Packed4x8IntegerNode.PACK4X_U8: return emulatedPack4xU8;
			case Packed4x8IntegerNode.PACK4X_I8_CLAMP: return emulatedPack4xI8Clamp;
			case Packed4x8IntegerNode.PACK4X_U8_CLAMP: return emulatedPack4xU8Clamp;
			case Packed4x8IntegerNode.UNPACK4X_I8: return emulatedUnpack4xI8;
			case Packed4x8IntegerNode.UNPACK4X_U8: return emulatedUnpack4xU8;
		}
	}
	setup(builder) {
		if (builder.renderer.backend.isWebGPUBackend === true && typeof navigator !== "undefined" && navigator.gpu !== void 0 && navigator.gpu.wgslLanguageFeatures !== void 0 && navigator.gpu.wgslLanguageFeatures.has("packed_4x8_integer_dot_product")) return super.setup(builder);
		const { aNode, bNode } = this;
		const fn = this._getEmulatedFn();
		return bNode !== null ? fn(aNode, bNode) : fn(aNode);
	}
	generate(builder, output) {
		if (builder.getNodeProperties(this).outputNode) return super.generate(builder, output);
		const type = this.getNodeType(builder);
		const inputType = this.getInputType();
		const params = [this.aNode.build(builder, inputType)];
		if (this.bNode !== null) params.push(this.bNode.build(builder, inputType));
		return builder.format(`${this.method}( ${params.join(", ")} )`, type, output);
	}
	serialize(data) {
		super.serialize(data);
		data.method = this.method;
	}
	deserialize(data) {
		super.deserialize(data);
		this.method = data.method;
	}
	static get DOT4_U8_PACKED() {
		return "dot4U8Packed";
	}
	static get DOT4_I8_PACKED() {
		return "dot4I8Packed";
	}
	static get PACK4X_I8() {
		return "pack4xI8";
	}
	static get PACK4X_U8() {
		return "pack4xU8";
	}
	static get PACK4X_I8_CLAMP() {
		return "pack4xI8Clamp";
	}
	static get PACK4X_U8_CLAMP() {
		return "pack4xU8Clamp";
	}
	static get UNPACK4X_I8() {
		return "unpack4xI8";
	}
	static get UNPACK4X_U8() {
		return "unpack4xU8";
	}
};
var emulatedPack4xU8 = /*@__PURE__*/ Fn(([v]) => {
	const x = v.x.bitAnd(uint(255));
	const y = v.y.bitAnd(uint(255));
	const z = v.z.bitAnd(uint(255));
	const w = v.w.bitAnd(uint(255));
	return x.bitOr(y.shiftLeft(uint(8))).bitOr(z.shiftLeft(uint(16))).bitOr(w.shiftLeft(uint(24)));
}, {
	v: "uvec4",
	return: "uint"
});
var emulatedPack4xI8 = /*@__PURE__*/ Fn(([v]) => {
	return emulatedPack4xU8(uvec4(v));
}, {
	v: "ivec4",
	return: "uint"
});
var emulatedPack4xU8Clamp = /*@__PURE__*/ Fn(([v]) => {
	return emulatedPack4xU8(clamp(v, uvec4(0), uvec4(255)));
}, {
	v: "uvec4",
	return: "uint"
});
var emulatedPack4xI8Clamp = /*@__PURE__*/ Fn(([v]) => {
	return emulatedPack4xI8(clamp(v, ivec4(-128), ivec4(127)));
}, {
	v: "ivec4",
	return: "uint"
});
var emulatedUnpack4xU8 = /*@__PURE__*/ Fn(([v]) => {
	return uvec4(v.bitAnd(uint(255)), v.shiftRight(uint(8)).bitAnd(uint(255)), v.shiftRight(uint(16)).bitAnd(uint(255)), v.shiftRight(uint(24)).bitAnd(uint(255)));
}, {
	v: "uint",
	return: "uvec4"
});
function signExtendByte(v, byteShift) {
	return int(v.shiftLeft(uint(24 - byteShift))).shiftRight(int(24));
}
var emulatedUnpack4xI8 = /*@__PURE__*/ Fn(([v]) => {
	return ivec4(signExtendByte(v, 0), signExtendByte(v, 8), signExtendByte(v, 16), signExtendByte(v, 24));
}, {
	v: "uint",
	return: "ivec4"
});
var emulatedDot4U8Packed = /*@__PURE__*/ Fn(([a, b]) => {
	const ua = emulatedUnpack4xU8(a);
	const ub = emulatedUnpack4xU8(b);
	return ua.x.mul(ub.x).add(ua.y.mul(ub.y)).add(ua.z.mul(ub.z)).add(ua.w.mul(ub.w));
}, {
	a: "uint",
	b: "uint",
	return: "uint"
});
var emulatedDot4I8Packed = /*@__PURE__*/ Fn(([a, b]) => {
	const ia = emulatedUnpack4xI8(a);
	const ib = emulatedUnpack4xI8(b);
	return ia.x.mul(ib.x).add(ia.y.mul(ib.y)).add(ia.z.mul(ib.z)).add(ia.w.mul(ib.w));
}, {
	a: "uint",
	b: "uint",
	return: "int"
});
/**
* Computes the dot product of four unsigned 8-bit integer components packed
* into each input.
*
* @tsl
* @function
* @param {Node<uint>} a - The first packed unsigned integer vector.
* @param {Node<uint>} b - The second packed unsigned integer vector.
* @returns {Node<uint>} The dot product.
*/
var dot4U8Packed = /*@__PURE__*/ nodeProxyAssignable(Packed4x8IntegerNode, Packed4x8IntegerNode.DOT4_U8_PACKED).setParameterLength(2);
/**
* Computes the dot product of four signed 8-bit integer components packed
* into each input.
*
* @tsl
* @function
* @param {Node<uint>} a - The first packed signed integer vector.
* @param {Node<uint>} b - The second packed signed integer vector.
* @returns {Node<int>} The dot product.
*/
var dot4I8Packed = /*@__PURE__*/ nodeProxyAssignable(Packed4x8IntegerNode, Packed4x8IntegerNode.DOT4_I8_PACKED).setParameterLength(2);
/**
* Packs the least significant 8 bits of four signed integers into a `uint`.
*
* @tsl
* @function
* @param {Node<ivec4>} value - The signed integer vector to pack.
* @returns {Node<uint>} The packed value.
*/
var pack4xI8 = /*@__PURE__*/ nodeProxyAssignable(Packed4x8IntegerNode, Packed4x8IntegerNode.PACK4X_I8).setParameterLength(1);
/**
* Packs the least significant 8 bits of four unsigned integers into a `uint`.
*
* @tsl
* @function
* @param {Node<uvec4>} value - The unsigned integer vector to pack.
* @returns {Node<uint>} The packed value.
*/
var pack4xU8 = /*@__PURE__*/ nodeProxyAssignable(Packed4x8IntegerNode, Packed4x8IntegerNode.PACK4X_U8).setParameterLength(1);
/**
* Clamps four signed integers to the signed 8-bit range and packs them into a
* `uint`.
*
* @tsl
* @function
* @param {Node<ivec4>} value - The signed integer vector to clamp and pack.
* @returns {Node<uint>} The packed value.
*/
var pack4xI8Clamp = /*@__PURE__*/ nodeProxyAssignable(Packed4x8IntegerNode, Packed4x8IntegerNode.PACK4X_I8_CLAMP).setParameterLength(1);
/**
* Clamps four unsigned integers to the unsigned 8-bit range and packs them
* into a `uint`.
*
* @tsl
* @function
* @param {Node<uvec4>} value - The unsigned integer vector to clamp and pack.
* @returns {Node<uint>} The packed value.
*/
var pack4xU8Clamp = /*@__PURE__*/ nodeProxyAssignable(Packed4x8IntegerNode, Packed4x8IntegerNode.PACK4X_U8_CLAMP).setParameterLength(1);
/**
* Unpacks a `uint` into four sign-extended signed 8-bit integer components.
*
* @tsl
* @function
* @param {Node<uint>} value - The packed value.
* @returns {Node<ivec4>} The unpacked signed integer vector.
*/
var unpack4xI8 = /*@__PURE__*/ nodeProxyAssignable(Packed4x8IntegerNode, Packed4x8IntegerNode.UNPACK4X_I8).setParameterLength(1);
/**
* Unpacks a `uint` into four zero-extended unsigned 8-bit integer components.
*
* @tsl
* @function
* @param {Node<uint>} value - The packed value.
* @returns {Node<uvec4>} The unpacked unsigned integer vector.
*/
var unpack4xU8 = /*@__PURE__*/ nodeProxyAssignable(Packed4x8IntegerNode, Packed4x8IntegerNode.UNPACK4X_U8).setParameterLength(1);
/**
* This node represents an operation that unpacks values from a 32-bit unsigned integer, reinterpreting the results as a floating-point vector
*
* @augments Node
*/
var UnpackFloatNode = class extends Node {
	static get type() {
		return "UnpackFloatNode";
	}
	/**
	*
	* @param {'snorm' | 'unorm' | 'float16'} encoding - The numeric encoding that describes how the integer values are mapped to the float range
	* @param {Node} uintNode - The uint node to be unpacked
	*/
	constructor(encoding, uintNode) {
		super();
		/**
		* The unsigned integer to be unpacked.
		*
		* @type {Node}
		*/
		this.uintNode = uintNode;
		/**
		* The numeric encoding.
		*
		* @type {string}
		*/
		this.encoding = encoding;
		/**
		* The component layout of the packed integer.
		*
		* @type {'2x16' | '4x8'}
		* @default '2x16'
		*/
		this.layout = "2x16";
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isUnpackFloatNode = true;
	}
	generateNodeType() {
		return this.layout === "4x8" ? "vec4" : "vec2";
	}
	generate(builder) {
		const inputType = this.uintNode.getNodeType(builder);
		return `${builder.getFloatUnpackingMethod(this.encoding, this.layout)}(${this.uintNode.build(builder, inputType)})`;
	}
};
/**
* Unpacks a 32-bit unsigned integer into two 16-bit values, interpreted as normalized signed integers. Returns a vec2 with both values.
*
* @tsl
* @function
* @param {Node<uint>} value - The unsigned integer to be unpacked
* @returns {Node}
*/
var unpackSnorm2x16 = /*@__PURE__*/ nodeProxyAssignable(UnpackFloatNode, "snorm").setParameterLength(1);
/**
* Unpacks a 32-bit unsigned integer into two 16-bit values, interpreted as normalized unsigned integers. Returns a vec2 with both values.
*
* @tsl
* @function
* @param {Node<uint>} value - The unsigned integer to be unpacked
* @returns {Node}
*/
var unpackUnorm2x16 = /*@__PURE__*/ nodeProxyAssignable(UnpackFloatNode, "unorm").setParameterLength(1);
/**
* Unpacks a 32-bit unsigned integer into two 16-bit values, interpreted as 16-bit floating-point numbers. Returns a vec2 with both values.
*
* @tsl
* @function
* @param {Node<uint>} value - The unsigned integer to be unpacked
* @returns {Node}
*/
var unpackHalf2x16 = /*@__PURE__*/ nodeProxyAssignable(UnpackFloatNode, "float16").setParameterLength(1);
/**
* Unpacks a 32-bit unsigned integer into four 8-bit values, interpreted as normalized signed integers. Returns a vec4 with all values.
*
* @tsl
* @function
* @param {Node<uint>} value - The unsigned integer to be unpacked
* @returns {Node}
*/
var unpackSnorm4x8 = /*@__PURE__*/ nodeProxyAssignable(UnpackFloatNode, "snorm", null, { layout: "4x8" }).setParameterLength(1);
/**
* Unpacks a 32-bit unsigned integer into four 8-bit values, interpreted as normalized unsigned integers. Returns a vec4 with all values.
*
* @tsl
* @function
* @param {Node<uint>} value - The unsigned integer to be unpacked
* @returns {Node}
*/
var unpackUnorm4x8 = /*@__PURE__*/ nodeProxyAssignable(UnpackFloatNode, "unorm", null, { layout: "4x8" }).setParameterLength(1);
/**
* This module offers a variety of ways to implement loops in TSL. In it's basic form it's:
* ```js
* Loop( count, ( { i } ) => {
*
* } );
* ```
* However, it is also possible to define a start and end ranges, data types and loop conditions:
* ```js
* Loop( { start: int( 0 ), end: int( 10 ), type: 'int', condition: '<' }, ( { i } ) => {
*
* } );
*```
* Nested loops can be defined in a compacted form:
* ```js
* Loop( 10, 5, ( { i, j } ) => {
*
* } );
* ```
* Loops that should run backwards can be defined like so:
* ```js
* Loop( { start: 10 }, () => {} );
* ```
* It is possible to execute with boolean values, similar to the `while` syntax.
* ```js
* const value = float( 0 ).toVar();
*
* Loop( value.lessThan( 10 ), () => {
*
* 	value.addAssign( 1 );
*
* } );
* ```
* The module also provides `Break()` and `Continue()` TSL expressions for loop control.
* @augments Node
*/
var LoopNode = class extends Node {
	static get type() {
		return "LoopNode";
	}
	/**
	* Constructs a new loop node.
	*
	* @param {Array<LoopNode~Params|loopBodyCallback>} params - Any number of loop parameters followed by the loop body.
	*/
	constructor(params = []) {
		super("void");
		this.params = params;
	}
	isDeadCode(builder) {
		const { returnsNode, stackNode } = this.getProperties(builder);
		return returnsNode.isDeadCode(builder) && stackNode.isDeadCode(builder);
	}
	isCacheable() {
		return false;
	}
	/**
	* Returns a loop variable name based on an index. The pattern is
	* `0` = `i`, `1`= `j`, `2`= `k` and so on.
	*
	* @param {number} index - The index.
	* @return {string} The loop variable name.
	*/
	getVarName(index) {
		return String.fromCharCode("i".charCodeAt(0) + index);
	}
	/**
	* Returns properties about this node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Object} The node properties.
	*/
	getProperties(builder) {
		const properties = builder.getNodeProperties(this);
		if (properties.stackNode !== void 0) return properties;
		const inputs = {};
		const params = this._getInternalParams();
		for (let i = 0, l = params.length - 1; i < l; i++) {
			const param = params[i];
			for (const [key, node] of Object.entries(param.isNode ? { param } : param)) if (node && node.isNode === true) properties[key + i] = node;
			const name = param.isNode !== true && param.name || this.getVarName(i);
			inputs[name] = expression(name, param.isNode !== true && param.type || "int");
		}
		const stack = builder.addStack();
		properties.returnsNode = params[params.length - 1](inputs).context({
			nodeLoop: this,
			nodeBlock: builder.createBlock()
		});
		properties.stackNode = stack;
		const baseParam = params[0];
		if (baseParam.isNode !== true && typeof baseParam.update === "function") properties.updateNode = Fn(baseParam.update)(inputs).context({ nodeLoop: this });
		builder.removeStack();
		return properties;
	}
	_getInternalParams() {
		const params = this.params;
		if (typeof params[0] === "function") return [bool(true), params[0]];
		return params;
	}
	setup(builder) {
		this.getProperties(builder);
	}
	generate(builder) {
		const properties = this.getProperties(builder);
		const params = this._getInternalParams();
		const stackNode = properties.stackNode;
		for (let i = 0, l = params.length - 1; i < l; i++) {
			const param = params[i];
			let isWhile = false, start = null, end = null, name = null, type = null, condition = null, update = null;
			if (param.isNode) {
				if (param.getNodeType(builder) === "bool") {
					isWhile = true;
					type = "bool";
					end = param.build(builder, type);
				} else {
					type = "int";
					name = this.getVarName(i);
					start = "0";
					end = param.build(builder, type);
					condition = "<";
				}
			} else {
				type = param.type || "int";
				name = param.name || this.getVarName(i);
				start = param.start;
				end = param.end;
				condition = param.condition;
				update = param.update;
				if (typeof start === "number") start = builder.generateConst(type, start);
				else if (start && start.isNode) start = start.build(builder, type);
				if (typeof end === "number") end = builder.generateConst(type, end);
				else if (end && end.isNode) end = end.build(builder, type);
				if (start !== void 0 && end === void 0) {
					start = start + " - 1";
					end = "0";
					condition = ">=";
				} else if (end !== void 0 && start === void 0) {
					start = "0";
					condition = "<";
				}
				if (condition === void 0) {
					if (Number(start) > Number(end)) condition = ">=";
					else condition = "<";
				}
			}
			let loopSnippet;
			if (isWhile) loopSnippet = `while ( ${end} )`;
			else {
				const internalParam = {
					start,
					end
				};
				const startSnippet = internalParam.start;
				const endSnippet = internalParam.end;
				let updateSnippet;
				const deltaOperator = () => condition.includes("<") ? "+=" : "-=";
				if (update !== void 0 && update !== null) switch (typeof update) {
					case "function":
						updateSnippet = builder.flowStagesNode(properties.updateNode, "void").code.replace(/\t|;/g, "");
						break;
					case "number":
						updateSnippet = name + " " + deltaOperator() + " " + builder.generateConst(type, update);
						break;
					case "string":
						updateSnippet = name + " " + update;
						break;
					default: if (update.isNode) updateSnippet = name + " " + deltaOperator() + " " + update.build(builder);
					else {
						error("TSL: 'Loop( { update: ... } )' is not a function, string or number.", this.stackTrace);
						updateSnippet = "break /* invalid update */";
					}
				}
				else {
					if (type === "int" || type === "uint") update = condition.includes("<") ? "++" : "--";
					else update = deltaOperator() + " 1.";
					updateSnippet = name + " " + update;
				}
				loopSnippet = `for ( ${builder.getVar(type, name) + " = " + startSnippet}; ${name + " " + condition + " " + endSnippet}; ${updateSnippet} )`;
			}
			builder.addFlowCode((i === 0 ? "\n" : "") + builder.tab + loopSnippet + " {\n\n").addFlowTab();
		}
		const flowBlock = builder.flowBlock;
		builder.flowBlock = { parent: flowBlock };
		const stackSnippet = stackNode.build(builder, "void");
		properties.returnsNode.build(builder, "void");
		builder.flowBlock = flowBlock;
		builder.removeFlowTab().addFlowCode("\n" + builder.tab + stackSnippet);
		for (let i = 0, l = params.length - 1; i < l; i++) builder.addFlowCode((i === 0 ? "" : builder.tab) + "}\n\n").removeFlowTab();
		builder.addFlowTab();
	}
};
/**
* TSL function for creating a loop node.
*
* @tsl
* @function
* @param {...(LoopNode~Params|loopBodyCallback)} params - Any number of loop parameters followed by the loop body.
* @returns {LoopNode}
*/
var Loop = (...params) => new LoopNode(nodeArray(params, "int")).toStack();
/**
* TSL function for inserting a `continue` expression into the shader.
*
* @tsl
* @function
* @returns {ExpressionNode}
*/
var Continue = () => expression("continue").toStack();
/**
* TSL function for inserting a `break` expression into the shader.
*
* @tsl
* @function
* @returns {ExpressionNode}
*/
var Break = () => expression("break").toStack();
/**
* The parameters of a loop. A number or int/uint node defines the loop's end value,
* a bool node defines a `while` loop and an object allows a more detailed configuration.
*
* @typedef {number|Node<int>|Node<uint>|Node<bool>|LoopNode~ObjectParams} LoopNode~Params
*/
/**
* A detailed loop configuration.
*
* @typedef {Object} LoopNode~ObjectParams
* @property {number|Node<int>|Node<uint>} [start=0] - The initial value of the loop variable.
* @property {number|Node<int>|Node<uint>} [end] - The value the loop variable is compared against. If omitted, the loop counts down from `start - 1` to `0`.
* @property {string} [name] - The name of the loop variable. Defaults to `i`, `j`, `k` and so on.
* @property {string} [type='int'] - The data type of the loop variable.
* @property {('<'|'<='|'>'|'>=')} [condition] - The comparison operator. The loop runs as long as the comparison is true. Inferred from `start` and `end` if not set.
* @property {string|number|Function|Node} [update] - Defines how the loop variable is updated after each iteration. Inferred from `condition` and `type` if not set.
*/
/**
* The loop body.
*
* @callback loopBodyCallback
* @param {Object<string, Node>} inputs - The loop variables of the current `Loop()` call, keyed by their name.
*/
var tri = /*@__PURE__*/ Fn(([x]) => {
	return x.fract().sub(.5).abs();
}, {
	x: "float",
	return: "float"
});
var tri3 = /*@__PURE__*/ Fn(([p]) => {
	return vec3(tri(p.z.add(tri(p.y.mul(1)))), tri(p.z.add(tri(p.x.mul(1)))), tri(p.y.add(tri(p.x.mul(1)))));
}, {
	p: "vec3",
	return: "vec3"
});
/**
* Generates a noise value from the given position, speed and time parameters.
*
* @tsl
* @function
* @param {Node<vec3>} position - The position.
* @param {Node<float>} speed - The speed.
* @param {Node<float>} time - The time.
* @return {Node<float>} The generated noise.
*/
var triNoise3D = /*@__PURE__*/ Fn(([position, speed, time]) => {
	const p = vec3(position).toVar();
	const z = float(1.4).toVar();
	const rz = float(0).toVar();
	const bp = vec3(p).toVar();
	Loop({
		start: float(0),
		end: float(3),
		type: "float",
		condition: "<="
	}, () => {
		const dg = vec3(tri3(bp.mul(2))).toVar();
		p.addAssign(dg.add(time.mul(float(.1).mul(speed))));
		bp.mulAssign(1.8);
		z.mulAssign(1.5);
		p.mulAssign(1.2);
		const t = float(tri(p.z.add(tri(p.x.add(tri(p.y)))))).toVar();
		rz.addAssign(t.div(z));
		bp.addAssign(.14);
	});
	return rz;
}, {
	position: "vec3",
	speed: "float",
	time: "float",
	return: "float"
});
var _sphere = /*@__PURE__*/ new Sphere();
/**
* This node can be used to access transformation related metrics of 3D objects.
* Depending on the selected scope, a different metric is represented as a uniform
* in the shader. The following scopes are supported:
*
* - `POSITION`: The object's position in world space.
* - `VIEW_POSITION`: The object's position in view/camera space.
* - `DIRECTION`: The object's direction in world space.
* - `SCALE`: The object's scale in world space.
* - `WORLD_MATRIX`: The object's matrix in world space.
*
* @augments Node
*/
var Object3DNode = class Object3DNode extends Node {
	static get type() {
		return "Object3DNode";
	}
	/**
	* Constructs a new object 3D node.
	*
	* @param {('position'|'viewPosition'|'direction'|'scale'|'worldMatrix')} scope - The node represents a different type of transformation depending on the scope.
	* @param {?Object3D} [object3d=null] - The 3D object.
	*/
	constructor(scope, object3d = null) {
		super();
		/**
		* The node reports a different type of transformation depending on the scope.
		*
		* @type {('position'|'viewPosition'|'direction'|'scale'|'worldMatrix')}
		*/
		this.scope = scope;
		/**
		* The 3D object.
		*
		* @type {?Object3D}
		* @default null
		*/
		this.object3d = object3d;
		/**
		* Overwritten since this type of node is updated per object.
		*
		* @type {string}
		* @default 'object'
		*/
		this.updateType = NodeUpdateType.OBJECT;
		/**
		* Holds the value of the node as a uniform.
		*
		* @type {UniformNode}
		*/
		this.uniformNode = new UniformNode(null);
	}
	isCacheable() {
		return false;
	}
	/**
	* Overwritten since the node type is inferred from the scope.
	*
	* @return {('mat4'|'vec3'|'float')} The node type.
	*/
	generateNodeType() {
		const scope = this.scope;
		if (scope === Object3DNode.WORLD_MATRIX) return "mat4";
		else if (scope === Object3DNode.POSITION || scope === Object3DNode.VIEW_POSITION || scope === Object3DNode.DIRECTION || scope === Object3DNode.SCALE) return "vec3";
		else if (scope === Object3DNode.RADIUS) return "float";
	}
	/**
	* Updates the uniform value depending on the scope.
	*
	* @param {NodeFrame} frame - The current node frame.
	*/
	update(frame) {
		const object = this.object3d;
		const uniformNode = this.uniformNode;
		const scope = this.scope;
		if (scope === Object3DNode.WORLD_MATRIX) uniformNode.value = object.matrixWorld;
		else if (scope === Object3DNode.POSITION) {
			uniformNode.value = uniformNode.value || new Vector3();
			uniformNode.value.setFromMatrixPosition(object.matrixWorld);
		} else if (scope === Object3DNode.SCALE) {
			uniformNode.value = uniformNode.value || new Vector3();
			uniformNode.value.setFromMatrixScale(object.matrixWorld);
		} else if (scope === Object3DNode.DIRECTION) {
			uniformNode.value = uniformNode.value || new Vector3();
			object.getWorldDirection(uniformNode.value);
		} else if (scope === Object3DNode.VIEW_POSITION) {
			const camera = frame.camera;
			uniformNode.value = uniformNode.value || new Vector3();
			uniformNode.value.setFromMatrixPosition(object.matrixWorld);
			uniformNode.value.applyMatrix4(camera.matrixWorldInverse);
		} else if (scope === Object3DNode.RADIUS) {
			const geometry = frame.object.geometry;
			if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
			_sphere.copy(geometry.boundingSphere).applyMatrix4(object.matrixWorld);
			uniformNode.value = _sphere.radius;
		}
	}
	/**
	* Generates the code snippet of the uniform node. The node type of the uniform
	* node also depends on the selected scope.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The generated code snippet.
	*/
	generate(builder) {
		const scope = this.scope;
		if (scope === Object3DNode.WORLD_MATRIX) this.uniformNode.nodeType = "mat4";
		else if (scope === Object3DNode.POSITION || scope === Object3DNode.VIEW_POSITION || scope === Object3DNode.DIRECTION || scope === Object3DNode.SCALE) this.uniformNode.nodeType = "vec3";
		else if (scope === Object3DNode.RADIUS) this.uniformNode.nodeType = "float";
		return this.uniformNode.build(builder);
	}
	serialize(data) {
		super.serialize(data);
		data.scope = this.scope;
	}
	deserialize(data) {
		super.deserialize(data);
		this.scope = data.scope;
	}
};
Object3DNode.WORLD_MATRIX = "worldMatrix";
Object3DNode.POSITION = "position";
Object3DNode.SCALE = "scale";
Object3DNode.VIEW_POSITION = "viewPosition";
Object3DNode.DIRECTION = "direction";
Object3DNode.RADIUS = "radius";
/**
* TSL function for creating an object 3D node that represents the object's direction in world space.
*
* @tsl
* @function
* @param {?Object3D} [object3d] - The 3D object.
* @returns {Object3DNode<vec3>}
*/
var objectDirection = /*@__PURE__*/ nodeProxy(Object3DNode, Object3DNode.DIRECTION).setParameterLength(1);
/**
* TSL function for creating an object 3D node that represents the object's world matrix.
*
* @tsl
* @function
* @param {?Object3D} [object3d] - The 3D object.
* @returns {Object3DNode<mat4>}
*/
var objectWorldMatrix = /*@__PURE__*/ nodeProxy(Object3DNode, Object3DNode.WORLD_MATRIX).setParameterLength(1);
/**
* TSL function for creating an object 3D node that represents the object's position in world space.
*
* @tsl
* @function
* @param {?Object3D} [object3d] - The 3D object.
* @returns {Object3DNode<vec3>}
*/
var objectPosition = /*@__PURE__*/ nodeProxy(Object3DNode, Object3DNode.POSITION).setParameterLength(1);
/**
* TSL function for creating an object 3D node that represents the object's scale in world space.
*
* @tsl
* @function
* @param {?Object3D} [object3d] - The 3D object.
* @returns {Object3DNode<vec3>}
*/
var objectScale = /*@__PURE__*/ nodeProxy(Object3DNode, Object3DNode.SCALE).setParameterLength(1);
/**
* TSL function for creating an object 3D node that represents the object's position in view/camera space.
*
* @tsl
* @function
* @param {?Object3D} [object3d] - The 3D object.
* @returns {Object3DNode<vec3>}
*/
var objectViewPosition = /*@__PURE__*/ nodeProxy(Object3DNode, Object3DNode.VIEW_POSITION).setParameterLength(1);
/**
* TSL function for creating an object 3D node that represents the object's radius.
*
* @tsl
* @function
* @param {?Object3D} [object3d] - The 3D object.
* @returns {Object3DNode<float>}
*/
var objectRadius = /*@__PURE__*/ nodeProxy(Object3DNode, Object3DNode.RADIUS).setParameterLength(1);
/**
* The node allows to set values for built-in shader variables. That is
* required for features like hardware-accelerated vertex clipping.
*
* @augments Node
*/
var BuiltinNode = class extends Node {
	/**
	* Constructs a new builtin node.
	*
	* @param {string} name - The name of the built-in shader variable.
	*/
	constructor(name) {
		super("float");
		/**
		* The name of the built-in shader variable.
		*
		* @type {string}
		*/
		this.name = name;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isBuiltinNode = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* Generates the code snippet of the builtin node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The generated code snippet.
	*/
	generate() {
		return this.name;
	}
};
/**
* TSL function for creating a builtin node.
*
* @tsl
* @function
* @param {string} name - The name of the built-in shader variable.
* @returns {BuiltinNode}
*/
var builtin = /*@__PURE__*/ nodeProxy(BuiltinNode).setParameterLength(1);
/**
* A special type of uniform node which represents array-like data
* as uniform buffers. The access usually happens via `element()`
* which returns an instance of {@link ArrayElementNode}. For example:
*
* ```js
* const bufferNode = buffer( array, 'mat4', count );
* const matrixNode = bufferNode.element( index ); // access a matrix from the buffer
* ```
* In general, it is recommended to use the more managed {@link UniformArrayNode}
* since it handles more input types and automatically cares about buffer paddings.
*
* @augments UniformNode
*/
var BufferNode = class extends UniformNode {
	static get type() {
		return "BufferNode";
	}
	/**
	* Constructs a new buffer node.
	*
	* @param {Array<number>} value - Array-like buffer data.
	* @param {string} bufferType - The data type of the buffer.
	* @param {number} [bufferCount=0] - The count of buffer elements.
	*/
	constructor(value, bufferType, bufferCount = 0) {
		super(value, bufferType);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isBufferNode = true;
		/**
		* The data type of the buffer.
		*
		* @type {string}
		*/
		this.bufferType = bufferType;
		/**
		* The uniform node that holds the value of the reference node.
		*
		* @type {number}
		* @default 0
		*/
		this.bufferCount = bufferCount;
		/**
		* An array of update ranges.
		*
		* @type {Array<{start: number, count: number}>}
		*/
		this.updateRanges = [];
	}
	/**
	* Adds a range of data in the data array to be updated on the GPU.
	*
	* @param {number} start - Position at which to start update.
	* @param {number} count - The number of components to update.
	*/
	addUpdateRange(start, count) {
		this.updateRanges.push({
			start,
			count
		});
	}
	/**
	* Clears the update ranges.
	*/
	clearUpdateRanges() {
		this.updateRanges.length = 0;
	}
	/**
	* The data type of the buffer elements.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The element type.
	*/
	getElementType(builder) {
		return this.getNodeType(builder);
	}
	/**
	* Overwrites the default implementation to return a fixed value `'buffer'`.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType() {
		return "buffer";
	}
};
/**
* TSL function for creating a buffer node.
*
* @tsl
* @function
* @param {Array<number>} value - Array-like buffer data.
* @param {string} type - The data type of a buffer element.
* @param {number} count - The count of buffer elements.
* @returns {BufferNode}
*/
var buffer = (value, type, count) => new BufferNode(value, type, count);
/**
* Similar to {@link BufferNode} this module represents array-like data as
* uniform buffers. Unlike {@link BufferNode}, it can handle more common
* data types in the array (e.g `three.js` primitives) and automatically
* manage buffer padding. It should be the first choice when working with
* uniforms buffers.
* ```js
* const tintColors = uniformArray( [
* 	new Color( 1, 0, 0 ),
* 	new Color( 0, 1, 0 ),
* 	new Color( 0, 0, 1 )
* ], 'color' );
*
* const redColor = tintColors.element( 0 );
*
* @augments BufferNode
*/
var UniformArrayNode = class extends BufferNode {
	static get type() {
		return "UniformArrayNode";
	}
	/**
	* Constructs a new uniform array node.
	*
	* @param {?Array<any>} value - Array holding the buffer data.
	* @param {?string} [elementType=null] - The data type of a buffer element.
	*/
	constructor(value, elementType = null) {
		super(null);
		/**
		* Array holding the buffer data. Unlike {@link BufferNode}, the array can
		* hold number primitives as well as three.js objects like vectors, matrices
		* or colors.
		*
		* @type {?Array<any>}
		*/
		this.array = value;
		/**
		* The data type of an array element.
		*
		* @type {string}
		*/
		this.elementType = elementType === null ? getValueType(value[0]) : elementType;
		/**
		* Overwritten since uniform array nodes are updated per render.
		*
		* @type {string}
		* @default 'render'
		*/
		this.updateType = NodeUpdateType.RENDER;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isArrayBufferNode = true;
	}
	/**
	* This method is overwritten since the node type is inferred from the
	* padded type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		return this.getPaddedType(builder);
	}
	/**
	* The data type of the array elements.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The element type.
	*/
	getElementType() {
		return this.elementType;
	}
	/**
	* Returns the padded type based on the element type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The padded type.
	*/
	getPaddedType(builder) {
		const elementType = this.elementType;
		let paddedType = "vec4";
		if (elementType === "mat2") paddedType = builder.renderer.backend.isWebGLBackend === true ? "vec4" : "mat2";
		else if (/mat/.test(elementType) === true) paddedType = "mat4";
		else if (elementType.charAt(0) === "i") paddedType = "ivec4";
		else if (elementType.charAt(0) === "u") paddedType = "uvec4";
		return paddedType;
	}
	update() {
		this.updateBuffer();
	}
	/**
	* Composes a user-defined update with the buffer transfer.
	*
	* @param {Function} callback - The update function.
	* @param {string} updateType - The update type.
	* @return {UniformArrayNode} A reference to this node.
	*/
	onUpdate(callback, updateType) {
		callback = callback.bind(this);
		return super.onUpdate((frame, self) => {
			callback(frame, self);
			this.updateBuffer();
		}, updateType);
	}
	/**
	* The method makes sure to correctly transfer the data from the (complex) objects
	* in the array to the internal, correctly padded value buffer.
	*/
	updateBuffer() {
		const { array, value } = this;
		const elementType = this.elementType;
		if (elementType === "float" || elementType === "int" || elementType === "uint") for (let i = 0; i < array.length; i++) {
			const index = i * 4;
			value[index] = array[i];
		}
		else if (elementType === "color") for (let i = 0; i < array.length; i++) {
			const index = i * 4;
			const vector = array[i];
			value[index] = vector.r;
			value[index + 1] = vector.g;
			value[index + 2] = vector.b || 0;
		}
		else if (elementType === "mat2") for (let i = 0; i < array.length; i++) {
			const index = i * 4;
			const matrix = array[i];
			value[index] = matrix.elements[0];
			value[index + 1] = matrix.elements[1];
			value[index + 2] = matrix.elements[2];
			value[index + 3] = matrix.elements[3];
		}
		else if (elementType === "mat3") for (let i = 0; i < array.length; i++) {
			const index = i * 16;
			const matrix = array[i];
			value[index] = matrix.elements[0];
			value[index + 1] = matrix.elements[1];
			value[index + 2] = matrix.elements[2];
			value[index + 4] = matrix.elements[3];
			value[index + 5] = matrix.elements[4];
			value[index + 6] = matrix.elements[5];
			value[index + 8] = matrix.elements[6];
			value[index + 9] = matrix.elements[7];
			value[index + 10] = matrix.elements[8];
			value[index + 15] = 1;
		}
		else if (elementType === "mat4") for (let i = 0; i < array.length; i++) {
			const index = i * 16;
			const matrix = array[i];
			for (let i = 0; i < matrix.elements.length; i++) value[index + i] = matrix.elements[i];
		}
		else for (let i = 0; i < array.length; i++) {
			const index = i * 4;
			const vector = array[i];
			value[index] = vector.x;
			value[index + 1] = vector.y;
			value[index + 2] = vector.z || 0;
			value[index + 3] = vector.w || 0;
		}
	}
	/**
	* Implement the value buffer creation based on the array data.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @return {null}
	*/
	setup(builder) {
		const length = this.array.length;
		const elementType = this.elementType;
		let arrayType = Float32Array;
		const paddedType = this.getPaddedType(builder);
		const paddedElementLength = builder.getTypeLength(paddedType);
		if (elementType.charAt(0) === "i") arrayType = Int32Array;
		if (elementType.charAt(0) === "u") arrayType = Uint32Array;
		this.value = new arrayType(length * paddedElementLength);
		this.bufferCount = length;
		this.bufferType = paddedType;
		this.updateBuffer();
		return super.setup(builder);
	}
};
/**
* TSL function for creating an uniform array node.
*
* @tsl
* @function
* @param {?Array<any>} values - Array-like data.
* @param {?string} [nodeType] - The data type of the array elements.
* @returns {UniformArrayNode}
*/
var uniformArray = (values, nodeType) => {
	if (values !== null) for (let i = 0; i < values.length; i++) values[i] = getValueFromParameter(values[i]);
	return new UniformArrayNode(values, nodeType);
};
/**
* TSL object that represents the current DPR.
*
* @tsl
* @type {UniformNode<float>}
*/
var screenDPR = /*@__PURE__*/ uniform(1).setGroup(renderGroup).onRenderUpdate(({ renderer }) => renderer.getPixelRatio());
/**
* TSL object that represents the screen resolution in physical pixel units.
*
* @tsl
* @type {UniformNode<vec2>}
*/
var screenSize = /*@__PURE__*/ uniform(new Vector2()).setGroup(renderGroup).onRenderUpdate(({ renderer }, self) => {
	const renderTarget = renderer.getRenderTarget();
	if (renderTarget !== null) self.value.set(renderTarget.width, renderTarget.height);
	else renderer.getDrawingBufferSize(self.value);
});
/**
* TSL object that represents the current `x`/`y` pixel position on the screen in physical pixel units.
* The coordinates are window-relative according to WebGPU standards.
*
* @tsl
* @type {Node<vec2>}
*/
var screenCoordinate = /*@__PURE__*/ Fn((builder) => {
	const coord = expression(builder.getFragCoord(), "vec2");
	if (builder.isFlipY()) return vec2(coord.x, screenSize.y.sub(coord.y));
	return coord;
}, "vec2").once()();
/**
* TSL object that represents normalized screen coordinates, unitless in `[0, 1]`.
*
* @tsl
* @type {Node<vec2>}
*/
var screenUV = /*@__PURE__*/ screenCoordinate.div(screenSize);
/**
* TSL object that represents the viewport rectangle as `x`, `y`, `width` and `height` in physical pixel units.
*
* @tsl
* @type {UniformNode<vec4>}
*/
var viewport = /*@__PURE__*/ uniform(new Vector4()).setGroup(renderGroup).onRenderUpdate(({ renderer }, self) => {
	const renderTarget = renderer.getRenderTarget();
	if (renderTarget !== null) self.value.copy(renderTarget.viewport);
	else renderer.getViewport(self.value).multiplyScalar(renderer.getPixelRatio());
});
/**
* TSL object that represents the viewport resolution in physical pixel units.
*
* @tsl
* @type {Node<vec2>}
*/
var viewportSize = viewport.zw;
/**
* TSL object that represents the current `x`/`y` pixel position on the viewport in physical pixel units.
*
* @tsl
* @type {Node<vec2>}
*/
var viewportCoordinate = /*@__PURE__*/ screenCoordinate.sub(viewport.xy);
/**
* TSL object that represents normalized viewport coordinates, unitless in `[0, 1]`.
*
* @tsl
* @type {Node<vec2>}
*/
var viewportUV = /*@__PURE__*/ viewportCoordinate.div(viewportSize);
var _cameraArrays = /*@__PURE__*/ new WeakMap();
function getCameraArray(renderer, camera, name, create) {
	let arrays = _cameraArrays.get(renderer);
	if (arrays === void 0) {
		arrays = /* @__PURE__ */ new Map();
		_cameraArrays.set(renderer, arrays);
	}
	const key = name + ":" + camera.cameras.length;
	let array = arrays.get(key);
	if (array === void 0) {
		array = create(camera);
		arrays.set(key, array);
	}
	return array;
}
var _cameraProjectionMatrixBase = null;
var _cameraProjectionMatrixInverseBase = null;
var _cameraViewMatrixBase = null;
var _cameraWorldMatrixBase = null;
var _cameraNormalMatrixBase = null;
var _cameraPositionBase = null;
var _cameraViewportBase = null;
/**
* TSL object that represents the current `index` value of the camera if used ArrayCamera.
*
* @tsl
* @type {UniformNode<uint>}
*/
var cameraIndex = /*@__PURE__*/ uniform(0, "uint").setName("u_cameraIndex").setGroup(sharedUniformGroup("cameraIndex")).toVarying("v_cameraIndex");
/**
* TSL object that represents the `near` value of the camera used for the current render.
*
* @tsl
* @type {UniformNode<float>}
*/
var cameraNear = /*@__PURE__*/ uniform("float").setName("cameraNear").setGroup(renderGroup).onRenderUpdate(({ camera }) => camera.near);
/**
* TSL object that represents the `far` value of the camera used for the current render.
*
* @tsl
* @type {UniformNode<float>}
*/
var cameraFar = /*@__PURE__*/ uniform("float").setName("cameraFar").setGroup(renderGroup).onRenderUpdate(({ camera }) => camera.far);
/**
* TSL object that represents the projection matrix of the camera used for the current render.
*
* @tsl
* @type {UniformNode<mat4>}
*/
var cameraProjectionMatrix = /*@__PURE__*/ Fn(({ camera, renderer }) => {
	let cameraProjectionMatrix;
	if (camera.isArrayCamera && camera.cameras.length > 0) cameraProjectionMatrix = getCameraArray(renderer, camera, "cameraProjectionMatrices", (camera) => {
		return uniformArray(camera.cameras.map((subCamera) => subCamera.projectionMatrix)).setGroup(renderGroup).setName("cameraProjectionMatrices").onRenderUpdate(({ camera }, self) => {
			for (let i = 0; i < camera.cameras.length; i++) self.array[i] = camera.cameras[i].projectionMatrix;
		});
	}).element(camera.isMultiViewCamera ? builtin("gl_ViewID_OVR") : cameraIndex);
	else {
		if (_cameraProjectionMatrixBase === null) _cameraProjectionMatrixBase = uniform(camera.projectionMatrix).setName("cameraProjectionMatrix").setGroup(renderGroup).onRenderUpdate(({ camera }) => camera.projectionMatrix);
		cameraProjectionMatrix = _cameraProjectionMatrixBase;
	}
	return cameraProjectionMatrix;
}).once()();
/**
* TSL object that represents the inverse projection matrix of the camera used for the current render.
*
* @tsl
* @type {UniformNode<mat4>}
*/
var cameraProjectionMatrixInverse = /*@__PURE__*/ Fn(({ camera, renderer }) => {
	let cameraProjectionMatrixInverse;
	if (camera.isArrayCamera && camera.cameras.length > 0) cameraProjectionMatrixInverse = getCameraArray(renderer, camera, "cameraProjectionMatricesInverse", (camera) => {
		return uniformArray(camera.cameras.map((subCamera) => subCamera.projectionMatrixInverse)).setGroup(renderGroup).setName("cameraProjectionMatricesInverse").onRenderUpdate(({ camera }, self) => {
			for (let i = 0; i < camera.cameras.length; i++) self.array[i] = camera.cameras[i].projectionMatrixInverse;
		});
	}).element(camera.isMultiViewCamera ? builtin("gl_ViewID_OVR") : cameraIndex);
	else {
		if (_cameraProjectionMatrixInverseBase === null) _cameraProjectionMatrixInverseBase = uniform(camera.projectionMatrixInverse).setName("cameraProjectionMatrixInverse").setGroup(renderGroup).onRenderUpdate(({ camera }) => camera.projectionMatrixInverse);
		cameraProjectionMatrixInverse = _cameraProjectionMatrixInverseBase;
	}
	return cameraProjectionMatrixInverse;
}).once()();
/**
* TSL object that represents the view matrix of the camera used for the current render.
*
* @tsl
* @type {UniformNode<mat4>}
*/
var cameraViewMatrix = /*@__PURE__*/ Fn(({ camera, renderer }) => {
	let cameraViewMatrix;
	if (camera.isArrayCamera && camera.cameras.length > 0) cameraViewMatrix = getCameraArray(renderer, camera, "cameraViewMatrices", (camera) => {
		return uniformArray(camera.cameras.map((subCamera) => subCamera.matrixWorldInverse)).setGroup(renderGroup).setName("cameraViewMatrices").onRenderUpdate(({ camera }, self) => {
			for (let i = 0; i < camera.cameras.length; i++) self.array[i] = camera.cameras[i].matrixWorldInverse;
		});
	}).element(camera.isMultiViewCamera ? builtin("gl_ViewID_OVR") : cameraIndex);
	else {
		if (_cameraViewMatrixBase === null) _cameraViewMatrixBase = uniform(camera.matrixWorldInverse).setName("cameraViewMatrix").setGroup(renderGroup).onRenderUpdate(({ camera }) => camera.matrixWorldInverse);
		cameraViewMatrix = _cameraViewMatrixBase;
	}
	return cameraViewMatrix;
}).once()();
/**
* TSL object that represents the world matrix of the camera used for the current render.
*
* @tsl
* @type {UniformNode<mat4>}
*/
var cameraWorldMatrix = /*@__PURE__*/ Fn(({ camera, renderer }) => {
	let cameraWorldMatrix;
	if (camera.isArrayCamera && camera.cameras.length > 0) cameraWorldMatrix = getCameraArray(renderer, camera, "cameraWorldMatrices", (camera) => {
		return uniformArray(camera.cameras.map((subCamera) => subCamera.matrixWorld)).setGroup(renderGroup).setName("cameraWorldMatrices").onRenderUpdate(({ camera }, self) => {
			for (let i = 0; i < camera.cameras.length; i++) self.array[i] = camera.cameras[i].matrixWorld;
		});
	}).element(camera.isMultiViewCamera ? builtin("gl_ViewID_OVR") : cameraIndex);
	else {
		if (_cameraWorldMatrixBase === null) _cameraWorldMatrixBase = uniform(camera.matrixWorld).setName("cameraWorldMatrix").setGroup(renderGroup).onRenderUpdate(({ camera }) => camera.matrixWorld);
		cameraWorldMatrix = _cameraWorldMatrixBase;
	}
	return cameraWorldMatrix;
}).once()();
/**
* TSL object that represents the normal matrix of the camera used for the current render.
*
* @tsl
* @type {UniformNode<mat3>}
*/
var cameraNormalMatrix = /*@__PURE__*/ Fn(({ camera, renderer }) => {
	let cameraNormalMatrix;
	if (camera.isArrayCamera && camera.cameras.length > 0) cameraNormalMatrix = getCameraArray(renderer, camera, "cameraNormalMatrices", (camera) => {
		return uniformArray(camera.cameras.map((subCamera) => subCamera.normalMatrix)).setGroup(renderGroup).setName("cameraNormalMatrices").onRenderUpdate(({ camera }, self) => {
			for (let i = 0; i < camera.cameras.length; i++) self.array[i] = camera.cameras[i].normalMatrix;
		});
	}).element(camera.isMultiViewCamera ? builtin("gl_ViewID_OVR") : cameraIndex);
	else {
		if (_cameraNormalMatrixBase === null) _cameraNormalMatrixBase = uniform(camera.normalMatrix).setName("cameraNormalMatrix").setGroup(renderGroup).onRenderUpdate(({ camera }) => camera.normalMatrix);
		cameraNormalMatrix = _cameraNormalMatrixBase;
	}
	return cameraNormalMatrix;
}).once()();
/**
* TSL object that represents the position in world space of the camera used for the current render.
*
* @tsl
* @type {UniformNode<vec3>}
*/
var cameraPosition = /*@__PURE__*/ Fn(({ camera, renderer }) => {
	let cameraPosition;
	if (camera.isArrayCamera && camera.cameras.length > 0) cameraPosition = getCameraArray(renderer, camera, "cameraPositions", (camera) => {
		const positions = [];
		for (let i = 0, l = camera.cameras.length; i < l; i++) positions.push(new Vector3());
		return uniformArray(positions).setGroup(renderGroup).setName("cameraPositions").onRenderUpdate(({ camera }, self) => {
			const subCameras = camera.cameras;
			const array = self.array;
			for (let i = 0, l = subCameras.length; i < l; i++) array[i].setFromMatrixPosition(subCameras[i].matrixWorld);
		});
	}).element(camera.isMultiViewCamera ? builtin("gl_ViewID_OVR") : cameraIndex);
	else {
		if (_cameraPositionBase === null) _cameraPositionBase = uniform(new Vector3()).setName("cameraPosition").setGroup(renderGroup).onRenderUpdate(({ camera }, self) => self.value.setFromMatrixPosition(camera.matrixWorld));
		cameraPosition = _cameraPositionBase;
	}
	return cameraPosition;
}).once()();
/**
* TSL object that represents the viewport of the camera used for the current render.
*
* @tsl
* @type {UniformNode<vec4>}
*/
var cameraViewport = /*@__PURE__*/ Fn(({ camera, renderer }) => {
	let cameraViewport;
	if (camera.isArrayCamera && camera.cameras.length > 0) cameraViewport = getCameraArray(renderer, camera, "cameraViewports", (camera) => {
		return uniformArray(camera.cameras.map((subCamera) => subCamera.viewport), "vec4").setGroup(renderGroup).setName("cameraViewports").onRenderUpdate(({ camera }, self) => {
			for (let i = 0; i < camera.cameras.length; i++) self.array[i] = camera.cameras[i].viewport;
		});
	}).element(cameraIndex);
	else {
		if (_cameraViewportBase === null) _cameraViewportBase = vec4(0, 0, screenSize.x, screenSize.y).toConst("cameraViewport");
		cameraViewport = _cameraViewportBase;
	}
	return cameraViewport;
}).once()();
var _modelViewMatrix = /*@__PURE__*/ new Matrix4();
/**
* This type of node is a specialized version of `Object3DNode`
* with larger set of model related metrics. Unlike `Object3DNode`,
* `ModelNode` extracts the reference to the 3D object from the
* current node frame state.
*
* @augments Object3DNode
*/
var ModelNode = class extends Object3DNode {
	static get type() {
		return "ModelNode";
	}
	/**
	* Constructs a new object model node.
	*
	* @param {('position'|'viewPosition'|'direction'|'scale'|'worldMatrix')} scope - The node represents a different type of transformation depending on the scope.
	*/
	constructor(scope) {
		super(scope);
	}
	/**
	* Extracts the model reference from the frame state and then
	* updates the uniform value depending on the scope.
	*
	* @param {NodeFrame} frame - The current node frame.
	*/
	update(frame) {
		this.object3d = frame.object;
		super.update(frame);
	}
};
/**
* TSL object that represents the object's direction in world space.
*
* @tsl
* @type {ModelNode<vec3>}
*/
var modelDirection = /*@__PURE__*/ nodeImmutable(ModelNode, ModelNode.DIRECTION);
/**
* TSL object that represents the object's world matrix.
*
* @tsl
* @type {ModelNode<mat4>}
*/
var modelWorldMatrix = /*@__PURE__*/ nodeImmutable(ModelNode, ModelNode.WORLD_MATRIX);
/**
* TSL object that represents the object's position in world space.
*
* @tsl
* @type {ModelNode<vec3>}
*/
var modelPosition = /*@__PURE__*/ nodeImmutable(ModelNode, ModelNode.POSITION);
/**
* TSL object that represents the object's scale in world space.
*
* @tsl
* @type {ModelNode<vec3>}
*/
var modelScale = /*@__PURE__*/ nodeImmutable(ModelNode, ModelNode.SCALE);
/**
* TSL object that represents the object's position in view/camera space.
*
* @tsl
* @type {ModelNode<vec3>}
*/
var modelViewPosition = /*@__PURE__*/ nodeImmutable(ModelNode, ModelNode.VIEW_POSITION);
/**
* TSL object that represents the object's radius.
*
* @tsl
* @type {ModelNode<float>}
*/
var modelRadius = /*@__PURE__*/ nodeImmutable(ModelNode, ModelNode.RADIUS);
/**
* TSL object that represents the normal matrix of the object's world matrix. It transforms
* normals from local to world space. Unlike {@link Object3D#normalMatrix}, it does not
* include the camera's view matrix.
*
* @tsl
* @type {UniformNode<mat3>}
*/
var modelNormalMatrix = /*@__PURE__*/ uniform(new Matrix3()).onObjectUpdate(({ object }, self) => self.value.getNormalMatrix(object.matrixWorld));
/**
* TSL object that represents the object's inverse world matrix.
*
* @tsl
* @type {UniformNode<mat4>}
*/
var modelWorldMatrixInverse = /*@__PURE__*/ uniform(new Matrix4()).onObjectUpdate(({ object }, self) => self.value.copy(object.matrixWorld).invert());
/**
* TSL object that represents the object's model view matrix.
*
* @tsl
* @type {Node<mat4>}
*/
var modelViewMatrix = /*@__PURE__*/ Fn((builder) => {
	return builder.context.modelViewMatrix || mediumpModelViewMatrix;
}).once()().toVar("modelViewMatrix");
/**
* TSL object that represents the object's model view in `mediump` precision.
*
* @tsl
* @type {Node<mat4>}
*/
var mediumpModelViewMatrix = /*@__PURE__*/ cameraViewMatrix.mul(modelWorldMatrix);
/**
* TSL object that represents the object's model view in `highp` precision
* which is achieved by computing the matrix in JS and not in the shader.
*
* @tsl
* @type {Node<mat4>}
*/
var highpModelViewMatrix = /*@__PURE__*/ Fn((builder) => {
	builder.context.isHighPrecisionModelViewMatrix = true;
	const camera = builder.camera;
	let highpModelViewMatrix;
	if (camera.isArrayCamera && camera.cameras.length > 0) {
		const matrices = [];
		for (let i = 0; i < camera.cameras.length; i++) matrices.push(new Matrix4());
		highpModelViewMatrix = uniformArray(matrices).onObjectUpdate(({ object, camera }, self) => {
			const subCameras = camera.cameras;
			const array = self.array;
			for (let i = 0, l = subCameras.length; i < l; i++) array[i].multiplyMatrices(subCameras[i].matrixWorldInverse, object.matrixWorld);
		}).element(camera.isMultiViewCamera ? builtin("gl_ViewID_OVR") : cameraIndex);
	} else highpModelViewMatrix = uniform("mat4").onObjectUpdate(({ object, camera }) => {
		return object.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
	});
	return highpModelViewMatrix;
}).once()().toVar("highpModelViewMatrix");
/**
* TSL object that represents the object's model normal view in `highp` precision
* which is achieved by computing the matrix in JS and not in the shader.
*
* @tsl
* @type {Node<mat3>}
*/
var highpModelNormalViewMatrix = /*@__PURE__*/ Fn((builder) => {
	const isHighPrecisionModelViewMatrix = builder.context.isHighPrecisionModelViewMatrix;
	const camera = builder.camera;
	let highpModelNormalViewMatrix;
	if (camera.isArrayCamera && camera.cameras.length > 0) {
		const matrices = [];
		for (let i = 0; i < camera.cameras.length; i++) matrices.push(new Matrix3());
		highpModelNormalViewMatrix = uniformArray(matrices).onObjectUpdate(({ object, camera }, self) => {
			const subCameras = camera.cameras;
			const array = self.array;
			for (let i = 0, l = subCameras.length; i < l; i++) {
				_modelViewMatrix.multiplyMatrices(subCameras[i].matrixWorldInverse, object.matrixWorld);
				array[i].getNormalMatrix(_modelViewMatrix);
			}
		}).element(camera.isMultiViewCamera ? builtin("gl_ViewID_OVR") : cameraIndex);
	} else highpModelNormalViewMatrix = uniform("mat3").onObjectUpdate(({ object, camera }) => {
		if (isHighPrecisionModelViewMatrix !== true) object.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
		return object.normalMatrix.getNormalMatrix(object.modelViewMatrix);
	});
	return highpModelNormalViewMatrix;
}).once()().toVar("highpModelNormalViewMatrix");
/**
* TSL object that represents the clip space position of the current rendered object.
*
* @tsl
* @type {VaryingNode<vec4>}
*/
var clipSpace = /*@__PURE__*/ Fn((builder) => {
	if (builder.shaderStage !== "fragment") {
		warnOnce("TSL: `clipSpace` is only available in fragment stage.");
		return vec4();
	}
	return builder.context.clipSpace.toVarying("v_clipSpace");
}).once()();
/**
* TSL object that represents the position attribute of the current rendered object.
*
* @tsl
* @type {AttributeNode<vec3>}
*/
var positionGeometry = /*@__PURE__*/ attribute("position", "vec3");
/**
* TSL object that represents the transformed vertex position in local space of the current rendered object.
*
* The term "transformed" indicates that an object or material's properties, such as skinning, batch,
* instancing, or displacement mapping, will change the vertex position of the node when present.
* To use the pre-transformed local space position of the object, use {@link positionGeometry}.
*
* @tsl
* @type {AttributeNode<vec3>}
*/
var positionLocal = /*@__PURE__*/ positionGeometry.toVarying("positionLocal");
/**
* TSL object that represents the previous vertex position in local space of the current rendered object.
* Used in context of {@link VelocityNode} for rendering motion vectors.
*
* @tsl
* @type {AttributeNode<vec3>}
*/
var positionPrevious = /*@__PURE__*/ positionGeometry.toVarying("positionPrevious");
/**
* TSL object that represents the vertex position in world space of the current rendered object.
*
* @tsl
* @type {VaryingNode<vec3>}
*/
var positionWorld = /*@__PURE__*/ Fn((builder) => {
	return modelWorldMatrix.mul(positionLocal).xyz.toVarying(builder.getSubBuildProperty("v_positionWorld"));
}, "vec3").once(["POSITION"])();
/**
* TSL object that represents the normalized direction from the origin of the current rendered
* object to the vertex in world space. The rotation and scale of the world matrix are applied,
* the translation is ignored.
*
* @tsl
* @type {Node<vec3>}
*/
var positionWorldDirection = /*@__PURE__*/ Fn(() => {
	return positionLocal.transformDirection(modelWorldMatrix).toVarying("v_positionWorldDirection").normalize().toVar("positionWorldDirection");
}, "vec3").once(["POSITION"])();
/**
* TSL object that represents the vertex position in view space of the current rendered object.
*
* @tsl
* @type {VaryingNode<vec3>}
*/
var positionView = /*@__PURE__*/ Fn((builder) => {
	if (builder.shaderStage === "fragment" && builder.material.vertexNode) {
		const viewPos = cameraProjectionMatrixInverse.mul(clipSpace);
		return viewPos.xyz.div(viewPos.w).toVar("positionView");
	}
	return builder.context.setupPositionView().toVarying("v_positionView");
}, "vec3").once(["POSITION", "VERTEX"])();
/**
* TSL object that represents the normalized direction from the fragment toward the camera
* in view space. For orthographic cameras, the value is `( 0, 0, 1 )`.
*
* @tsl
* @type {VaryingNode<vec3>}
*/
var positionViewDirection = /*@__PURE__*/ Fn((builder) => {
	let output;
	if (builder.camera.isOrthographicCamera) output = vec3(0, 0, 1);
	else output = positionView.negate().toVarying("v_positionViewDirection").normalize();
	return output.toVar("positionViewDirection");
}, "vec3").once(["POSITION"])();
/**
* TSL function for creating an uv attribute node with the given index.
*
* @tsl
* @function
* @param {number} [index=0] - The uv index.
* @return {AttributeNode<vec2>} The uv attribute node.
*/
var uv$1 = (index = 0) => attribute("uv" + (index > 0 ? index : ""), "vec2");
/**
* TSL function for creating an equirect uv node.
*
* Can be used to compute texture coordinates for projecting an
* equirectangular texture onto a mesh for using it as the scene's
* background.
*
* ```js
* scene.backgroundNode = texture( equirectTexture, equirectUV() );
* ```
*
* @tsl
* @function
* @param {?Node<vec3>} [direction=positionWorldDirection] - A direction vector for sampling which is by default `positionWorldDirection`.
* @returns {Node<vec2>}
*/
var equirectUV = /*@__PURE__*/ Fn(([direction = positionWorldDirection]) => {
	return vec2(direction.z.atan(direction.x).mul(1 / (Math.PI * 2)).add(.5), direction.y.clamp(-1, 1).asin().mul(1 / Math.PI).add(.5));
});
/**
* TSL function for creating an equirect direction node.
*
* Can be used to compute a direction vector from the given equirectangular
* UV coordinates.
*
* @tsl
* @function
* @param {?Node<vec2>} [uv=UV()] - The equirectangular UV coordinates.
* @returns {Node<vec3>} The computed direction vector.
*/
var equirectDirection = /*@__PURE__*/ Fn(([uv = uv$1()]) => {
	const theta = uv.x.sub(.5).mul(Math.PI * 2);
	const phi = uv.y.sub(.5).mul(Math.PI);
	const cosPhi = phi.cos();
	return vec3(cosPhi.mul(theta.cos()), phi.sin(), cosPhi.mul(theta.sin()));
});
/**
* This class allows to define multiple overloaded versions
* of the same function. Depending on the parameters of the function
* call, the node picks the best-fit overloaded version.
*
* @augments Node
*/
var FunctionOverloadingNode = class extends Node {
	static get type() {
		return "FunctionOverloadingNode";
	}
	/**
	* Constructs a new function overloading node.
	*
	* @param {Array<Function>} functionNodes - Array of `Fn` function definitions.
	* @param {...Node} parametersNodes - A list of parameter nodes.
	*/
	constructor(functionNodes = [], ...parametersNodes) {
		super();
		/**
		* Array of `Fn` function definitions.
		*
		* @type {Array<Function>}
		*/
		this.functionNodes = functionNodes;
		/**
		* A list of parameter nodes.
		*
		* @type {Array<Node>}
		*/
		this.parametersNodes = parametersNodes;
		/**
		* The selected overloaded function call.
		*
		* @private
		* @type {ShaderCallNodeInternal}
		*/
		this._candidateFn = null;
		/**
		* This node is marked as global.
		*
		* @type {boolean}
		* @default true
		*/
		this.global = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* This method is overwritten since the node type is inferred from
	* the function's return type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		return this.getCandidateFn(builder).shaderNode.layout.type;
	}
	/**
	* Returns the candidate function for the current parameters.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {FunctionNode} The candidate function.
	*/
	getCandidateFn(builder) {
		const params = this.parametersNodes;
		let candidateFn = this._candidateFn;
		if (candidateFn === null) {
			let bestCandidateFn = null;
			let bestScore = -1;
			for (const functionNode of this.functionNodes) {
				const layout = functionNode.shaderNode.layout;
				if (layout === null) throw new Error("THREE.FunctionOverloadingNode: FunctionNode must be a layout.");
				const inputs = layout.inputs;
				if (params.length === inputs.length) {
					let currentScore = 0;
					for (let i = 0; i < params.length; i++) {
						const param = params[i];
						const input = inputs[i];
						if (builder.getVectorType(param.getNodeType(builder)) === input.type) currentScore++;
					}
					if (currentScore > bestScore) {
						bestCandidateFn = functionNode;
						bestScore = currentScore;
					}
				}
			}
			this._candidateFn = candidateFn = bestCandidateFn;
		}
		return candidateFn;
	}
	/**
	* Sets up the node for the current parameters.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node} The setup node.
	*/
	setup(builder) {
		return this.getCandidateFn(builder)(...this.parametersNodes);
	}
};
var overloadingBaseFn = /*@__PURE__*/ nodeProxy(FunctionOverloadingNode);
/**
* TSL function for creating a function overloading node.
*
* @tsl
* @function
* @param {Array<Function>} functionNodes - Array of `Fn` function definitions.
* @returns {FunctionOverloadingNode}
*/
var overloadingFn = (functionNodes) => (...params) => overloadingBaseFn(functionNodes, ...params);
/**
* This node can be used to evaluate whether a primitive is front or back facing.
*
* @augments Node
*/
var FrontFacingNode = class extends Node {
	static get type() {
		return "FrontFacingNode";
	}
	/**
	* Constructs a new front facing node.
	*/
	constructor() {
		super("bool");
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isFrontFacingNode = true;
	}
	isCacheable() {
		return false;
	}
	generate(builder) {
		if (builder.shaderStage !== "fragment") return "true";
		const { material } = builder;
		if (material.side === 1) return "false";
		return builder.getFrontFacing();
	}
};
/**
* TSL object that represents whether a primitive is front or back facing
*
* @tsl
* @type {FrontFacingNode<bool>}
*/
var frontFacing = /*@__PURE__*/ nodeImmutable(FrontFacingNode);
/**
* TSL object that represents the front facing status as a number instead of a bool.
* `1` means front facing, `-1` means back facing.
*
* @tsl
* @type {Node<float>}
*/
var faceDirection = /*@__PURE__*/ float(frontFacing).mul(2).sub(1);
/**
* Negates a vector if the rendering occurs on the back side of a face,
* based on the material's side configuration.
*
* - If the material's side is `BackSide`, the vector is inverted (negated).
* - If the material's side is `DoubleSide`, the vector is multiplied by `faceDirection`
*   (negated only for back-facing fragments).
* - If the material's side is `FrontSide` (default), the vector remains unchanged.
*
* @tsl
* @function
* @param {Node<vec3>} vector - The vector to process.
* @returns {Node<vec3>} The processed vector.
*/
var negateOnBackSide = /*@__PURE__*/ Fn(([vector], { material }) => {
	const side = material.side;
	if (side === 1) vector = vector.mul(-1);
	else if (side === 2) vector = vector.mul(faceDirection);
	return vector;
});
/**
* Negates a vector if the rendering occurs on the back side of a face,
* based on the material's side configuration.
*
* - If the material's side is `BackSide`, the vector is inverted (negated).
* - If the material's side is `DoubleSide`, the vector is multiplied by `faceDirection`
*   (negated only for back-facing fragments).
* - If the material's side is `FrontSide` (default), the vector remains unchanged.
*
* @tsl
* @function
* @deprecated since r185. Use {@link negateOnBackSide} instead.
* @param {Node<vec3>} vector - The vector to convert.
* @returns {Node<vec3>} The converted vector.
*/
var directionToFaceDirection = (vector) => {
	warnOnce("TSL: \"directionToFaceDirection()\" has been renamed to \"negateOnBackSide()\".");
	return negateOnBackSide(vector);
};
/**
* TSL object that represents the normal attribute of the current rendered object in local space.
*
* @tsl
* @type {Node<vec3>}
*/
var normalGeometry = /*@__PURE__*/ attribute("normal", "vec3");
/**
* TSL object that represents the vertex normal of the current rendered object in local space.
*
* @tsl
* @type {Node<vec3>}
*/
var normalLocal = /*@__PURE__*/ Fn((builder) => {
	if (builder.geometry.hasAttribute("normal") === false) {
		warn("TSL: Vertex attribute \"normal\" not found on geometry.");
		return vec3(0, 1, 0);
	}
	return normalGeometry;
}, "vec3").once()().toVar("normalLocal");
/**
* TSL object that represents the flat vertex normal of the current rendered object in view space.
*
* @tsl
* @type {Node<vec3>}
*/
var normalFlat = /*@__PURE__*/ positionView.dFdx().cross(positionView.dFdy()).normalize().toVar("normalFlat");
/**
* TSL object that represents the vertex normal of the current rendered object in view space.
*
* @tsl
* @type {Node<vec3>}
*/
var normalViewGeometry = /*@__PURE__*/ Fn((builder) => {
	let node;
	if (builder.isFlatShading()) node = normalFlat;
	else node = transformNormalToView(normalLocal).toVarying("v_normalViewGeometry").normalize();
	return node;
}, "vec3").once()().toVar("normalViewGeometry");
/**
* TSL object that represents the vertex normal of the current rendered object in world space.
*
* @tsl
* @type {Node<vec3>}
*/
var normalWorldGeometry = /*@__PURE__*/ Fn((builder) => {
	let normal = normalViewGeometry.transformNormalByInverseViewMatrix(cameraViewMatrix);
	if (builder.isFlatShading() !== true) normal = normal.toVarying("v_normalWorldGeometry");
	return normal.normalize().toVar("normalWorldGeometry");
}, "vec3").once()();
/**
* TSL object that represents the shading normal of the current rendered object in view space.
* In the fragment stage, the value is the material's `normalNode` if set, otherwise the
* normal with the material's normal or bump mapping applied, flipped on back faces
* (`MeshBasicNodeMaterial` always uses the vertex normal). Use {@link normalViewGeometry}
* for the unperturbed vertex normal.
*
* @tsl
* @type {Node<vec3>}
*/
var normalView = /*@__PURE__*/ Fn((builder) => {
	let node;
	if (builder.subBuildFn === "NORMAL" || builder.subBuildFn === "VERTEX") {
		node = normalViewGeometry;
		if (builder.isFlatShading() !== true) node = negateOnBackSide(node);
	} else node = builder.context.setupNormal().context({
		getUV: null,
		getTextureLevel: null
	});
	return node;
}, "vec3").once(["NORMAL", "VERTEX"])().toVar("normalView");
/**
* TSL object that represents the shading normal of the current rendered object in world space.
* It is derived from {@link normalView}, so it includes normal or bump mapping. Use
* {@link normalWorldGeometry} for the unperturbed vertex normal.
*
* @tsl
* @type {Node<vec3>}
*/
var normalWorld = /*@__PURE__*/ normalView.transformNormalByInverseViewMatrix(cameraViewMatrix).toVar("normalWorld");
/**
* TSL object that represents the clearcoat normal of the current rendered object in view space.
* In the fragment stage, the value includes the material's `clearcoatNormalMap` (or `clearcoatNormalNode`).
*
* @tsl
* @type {Node<vec3>}
*/
var clearcoatNormalView = /*@__PURE__*/ Fn(({ subBuildFn, context }) => {
	let node;
	if (subBuildFn === "NORMAL" || subBuildFn === "VERTEX") node = normalView;
	else node = context.setupClearcoatNormal().context({
		getUV: null,
		getTextureLevel: null
	});
	return node;
}, "vec3").once(["NORMAL", "VERTEX"])().toVar("clearcoatNormalView");
/**
* Transforms the normal by the normal matrix of the given matrix and then normalizes the result.
*
* @tsl
* @function
* @param {Node<vec3>} normal - The normal.
* @param {Node<mat3|mat4>} [matrix=modelWorldMatrix] - The matrix.
* @return {Node<vec3>} The transformed normal.
*/
var transformNormal = /*@__PURE__*/ Fn(([normal, matrix = modelWorldMatrix]) => {
	return mat3(matrix).inverse().transpose().mul(normal).normalize();
});
addMethodChaining("transformNormal", transformNormal);
/**
* Transforms the given normal from local to view space.
*
* @tsl
* @function
* @param {Node<vec3>} normal - The normal.
* @return {Node<vec3>} The transformed normal.
*/
var transformNormalToView = /*@__PURE__*/ Fn(([normal], builder) => {
	const modelNormalViewMatrix = builder.context.modelNormalViewMatrix;
	if (modelNormalViewMatrix) return normal.transformNormalByViewMatrix(modelNormalViewMatrix);
	return modelNormalMatrix.mul(normal).transformNormalByViewMatrix(cameraViewMatrix);
});
/**
* TSL object that represents the matcap uv coordinates.
*
* Can be used to compute texture coordinates for projecting a
* matcap onto a mesh. Used by {@link MeshMatcapNodeMaterial}.
*
* @tsl
* @type {Node<vec2>}
*/
var matcapUV = /*@__PURE__*/ Fn(() => {
	const x = vec3(positionViewDirection.z, 0, positionViewDirection.x.negate()).normalize();
	const y = positionViewDirection.cross(x);
	return vec2(x.dot(normalView), y.dot(normalView)).mul(.495).add(.5);
}).once(["NORMAL", "VERTEX"])().toVar("matcapUV");
/**
* A special type of uniform node that computes the
* maximum mipmap level for a given texture node.
*
* ```js
* const level = maxMipLevel( textureNode );
* ```
*
* @augments UniformNode
*/
var MaxMipLevelNode = class extends UniformNode {
	static get type() {
		return "MaxMipLevelNode";
	}
	/**
	* Constructs a new max mip level node.
	*
	* @param {TextureNode} textureNode - The texture node to compute the max mip level for.
	*/
	constructor(textureNode) {
		super(0);
		/**
		* The texture node to compute the max mip level for.
		*
		* @private
		* @type {TextureNode}
		*/
		this._textureNode = textureNode;
		/**
		* The `updateType` is set to `NodeUpdateType.FRAME` since the node updates
		* the texture once per frame in its {@link MaxMipLevelNode#update} method.
		*
		* @type {string}
		* @default 'frame'
		*/
		this.updateType = NodeUpdateType.FRAME;
	}
	/**
	* The texture node to compute the max mip level for.
	*
	* @readonly
	* @type {TextureNode}
	*/
	get textureNode() {
		return this._textureNode;
	}
	/**
	* The texture.
	*
	* @readonly
	* @type {Texture}
	*/
	get texture() {
		return this._textureNode.value;
	}
	update() {
		const texture = this.texture;
		const images = texture.images;
		const image = images && images.length > 0 ? images[0] && images[0].image || images[0] : texture.image;
		if (image && image.width !== void 0) {
			const { width, height } = image;
			this.value = Math.log2(Math.max(width, height));
		}
	}
};
/**
* TSL function for creating a max mip level node.
*
* @tsl
* @function
* @param {TextureNode} textureNode - The texture node to compute the max mip level for.
* @returns {MaxMipLevelNode}
*/
var maxMipLevel = /*@__PURE__*/ nodeProxy(MaxMipLevelNode).setParameterLength(1);
/**
* Represents the elapsed time in seconds.
*
* @tsl
* @type {UniformNode<float>}
*/
var time = /*@__PURE__*/ uniform(0).setGroup(renderGroup).onRenderUpdate((frame) => frame.time);
/**
* Represents the delta time in seconds.
*
* @tsl
* @type {UniformNode<float>}
*/
var deltaTime = /*@__PURE__*/ uniform(0).setGroup(renderGroup).onRenderUpdate((frame) => frame.deltaTime);
/**
* Represents the current frame ID.
*
* @tsl
* @type {UniformNode<uint>}
*/
var frameId = /*@__PURE__*/ uniform(0, "uint").setGroup(renderGroup).onRenderUpdate((frame) => frame.frameId);
/**
* Generates a sine wave oscillation based on a timer.
*
* @tsl
* @function
* @param {Node<float>} [t=time] - The timer to generate the oscillation with.
* @return {Node<float>} The oscillation node.
*/
var oscSine = (t = time) => t.add(.75).mul(Math.PI * 2).sin().mul(.5).add(.5);
/**
* Generates a square wave oscillation based on a timer.
*
* @tsl
* @function
* @param {Node<float>} [t=time] - The timer to generate the oscillation with.
* @return {Node<float>} The oscillation node.
*/
var oscSquare = (t = time) => t.fract().round();
/**
* Generates a triangle wave oscillation based on a timer.
*
* @tsl
* @function
* @param {Node<float>} [t=time] - The timer to generate the oscillation with.
* @return {Node<float>} The oscillation node.
*/
var oscTriangle = (t = time) => t.add(.5).fract().mul(2).sub(1).abs();
/**
* Generates a sawtooth wave oscillation based on a timer.
*
* @tsl
* @function
* @param {Node<float>} [t=time] - The timer to generate the oscillation with.
* @return {Node<float>} The oscillation node.
*/
var oscSawtooth = (t = time) => t.fract();
/**
* Packs a normal vector into a color value.
*
* @tsl
* @function
* @param {Node<vec3>} node - The direction to pack.
* @return {Node<vec3>} The color.
*/
var packNormalToRGB = (node) => nodeObject(node).mul(.5).add(.5);
/**
* Unpacks a color value into a normal vector.
*
* @tsl
* @function
* @param {Node<vec3>} node - The color to unpack.
* @return {Node<vec3>} The direction.
*/
var unpackRGBToNormal = (node) => nodeObject(node).mul(2).sub(1);
/**
* Encodes a nonzero direction as signed octahedral coordinates in `[-1, 1]`
* (Cigolle et al., {@link https://jcgt.org/published/0003/02/01/ A Survey of Efficient Representations for Independent Unit Vectors}, 2014).
* Store the result in a signed two-channel format such as RG16F or RG16 snorm. The input does not need to be normalized.
*
* @tsl
* @function
* @param {Node<vec3>} normal - The nonzero direction to encode.
* @return {Node<vec2>} The signed octahedral coordinates.
*/
var packNormalToOctahedral = /*@__PURE__*/ Fn(([normal]) => {
	const p = normal.xy.div(normal.x.abs().add(normal.y.abs()).add(normal.z.abs())).toVar();
	const signNotZero = vec2(p.x.greaterThanEqual(0).select(1, -1), p.y.greaterThanEqual(0).select(1, -1));
	return normal.z.lessThan(0).select(p.yx.abs().oneMinus().mul(signNotZero), p);
}, {
	normal: "vec3",
	return: "vec2"
});
/**
* Decodes signed octahedral coordinates into a unit direction.
*
* @tsl
* @function
* @param {Node<vec2>} encoded - The signed octahedral coordinates in `[-1, 1]`.
* @return {Node<vec3>} The normalized direction.
*/
var unpackOctahedralToNormal = /*@__PURE__*/ Fn(([encoded]) => {
	const normal = vec3(encoded, float(1).sub(encoded.x.abs()).sub(encoded.y.abs())).toVar();
	const t = normal.z.negate().max(0).toVar();
	normal.x.addAssign(normal.x.greaterThanEqual(0).select(t.negate(), t));
	normal.y.addAssign(normal.y.greaterThanEqual(0).select(t.negate(), t));
	return normal.normalize();
}, {
	encoded: "vec2",
	return: "vec3"
});
/**
* Unpacks a tangent space normal, reconstructing the Z component by projecting the X,Y coordinates onto the hemisphere.
* The X,Y coordinates are expected to be in the [-1, 1] range.
*
* @tsl
* @function
* @param {Node<vec2>} xy - The X,Y coordinates of the normal.
* @return {Node<vec3>} The resulting normal.
*/
var unpackNormal = (xy) => vec3(xy, sqrt(saturate(float(1).sub(dot(xy, xy)))));
/**
* @tsl
* @function
* @deprecated since r185. Use {@link packNormalToRGB} instead.
* @param {Node<vec3>} node - The direction to pack.
* @returns {Node<vec3>}
*/
var directionToColor = (node) => {
	warnOnce("TSL: \"directionToColor()\" has been renamed to \"packNormalToRGB()\".");
	return packNormalToRGB(node);
};
/**
* @tsl
* @function
* @deprecated since r185. Use {@link unpackRGBToNormal} instead.
* @param {Node<vec3>} node - The color to unpack.
* @returns {Node<vec3>}
*/
var colorToDirection = (node) => {
	warnOnce("TSL: \"colorToDirection()\" has been renamed to \"unpackRGBToNormal()\".");
	return unpackRGBToNormal(node);
};
/**
* Applies a rotation to the given position node.
*
* @augments Node
*/
var RotateNode = class extends Node {
	static get type() {
		return "RotateNode";
	}
	/**
	* Constructs a new rotate node.
	*
	* @param {Node} positionNode - The position node.
	* @param {Node} rotationNode - Represents the rotation that is applied to the position node. Depending
	* on whether the position data are 2D or 3D, the rotation is expressed a single float value or an Euler value.
	* @param {string} [order='XYZ'] - The Euler rotation order. Only used for 3D rotation.
	*/
	constructor(positionNode, rotationNode, order = "XYZ") {
		super();
		/**
		* The position node.
		*
		* @type {Node}
		*/
		this.positionNode = positionNode;
		/**
		* Represents the rotation that is applied to the position node.
		* Depending on whether the position data are 2D or 3D, the rotation is expressed a single float value or an Euler value.
		*
		* @type {Node}
		*/
		this.rotationNode = rotationNode;
		/**
		* The Euler rotation order.
		*
		* @private
		* @type {string}
		* @default 'XYZ'
		*/
		this._order = order;
	}
	/**
	* Overwrites the default `customCacheKey()` implementation by including the
	* Euler order into the cache key.
	*
	* @return {number} The hash.
	*/
	customCacheKey() {
		return hashString(this._order);
	}
	/**
	* Sets the Euler rotation order.
	*
	* @param {string} value - The Euler rotation order.
	* @return {RotateNode} A reference to this node.
	*/
	setOrder(value) {
		this._order = value;
		return this;
	}
	/**
	* Gets the Euler rotation order.
	*
	* @return {string} The Euler rotation order.
	*/
	getOrder() {
		return this._order;
	}
	/**
	* The type of the {@link RotateNode#positionNode} defines the node's type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node's type.
	*/
	generateNodeType(builder) {
		return this.positionNode.getNodeType(builder);
	}
	setup(builder) {
		const { rotationNode, positionNode } = this;
		if (this.getNodeType(builder) === "vec2") {
			const cosAngle = rotationNode.cos();
			const sinAngle = rotationNode.sin();
			return mat2(cosAngle, sinAngle, sinAngle.negate(), cosAngle).mul(positionNode);
		} else {
			const rotation = rotationNode;
			const order = this._order;
			const matrixMap = {
				"X": mat4(vec4(1, 0, 0, 0), vec4(0, cos(rotation.x), sin(rotation.x), 0), vec4(0, sin(rotation.x).negate(), cos(rotation.x), 0), vec4(0, 0, 0, 1)),
				"Y": mat4(vec4(cos(rotation.y), 0, sin(rotation.y).negate(), 0), vec4(0, 1, 0, 0), vec4(sin(rotation.y), 0, cos(rotation.y), 0), vec4(0, 0, 0, 1)),
				"Z": mat4(vec4(cos(rotation.z), sin(rotation.z), 0, 0), vec4(sin(rotation.z).negate(), cos(rotation.z), 0, 0), vec4(0, 0, 1, 0), vec4(0, 0, 0, 1))
			};
			return matrixMap[order.charAt(0)].mul(matrixMap[order.charAt(1)]).mul(matrixMap[order.charAt(2)]).mul(vec4(positionNode, 1)).xyz;
		}
	}
	serialize(data) {
		super.serialize(data);
		data.order = this._order;
	}
	deserialize(data) {
		super.deserialize(data);
		this._order = data.order;
	}
};
/**
* TSL function for creating a rotate node.
*
* @tsl
* @function
* @param {Node} positionNode - The position node.
* @param {Node} rotationNode - Represents the rotation that is applied to the position node. Depending
* on whether the position data are 2D or 3D, the rotation is expressed a single float value or an Euler value.
* @param {string} [order='XYZ'] - The Euler rotation order. Only used for 3D rotation.
* @returns {RotateNode}
*/
var rotate = /*@__PURE__*/ nodeProxy(RotateNode).setParameterLength(2, 3);
/**
* Replaces the default UV coordinates used in texture lookups.
*
* ```js
*material.contextNode = replaceDefaultUV( ( textureNode ) => {
*
*	// ...
*	return customUVCoordinates;
*
*} );
*```
*
* @tsl
* @function
* @param {function(Node):Node<vec2>|Node<vec2>} callback - A callback that receives the texture node
* and must return the new uv coordinates.
* @param {Node} [node=null] - An optional node to which the context will be applied.
* @return {ContextNode} A context node that replaces the default UV coordinates.
*/
function replaceDefaultUV(callback, node = null) {
	return context(node, { getUV: typeof callback === "function" ? callback : () => callback });
}
/**
* Rotates the given uv coordinates around a center point
*
* @tsl
* @function
* @param {Node<vec2>} uv - The uv coordinates.
* @param {Node<float>} rotation - The rotation defined in radians.
* @param {Node<vec2>} [center=vec2(0.5)] - The center of rotation
* @return {Node<vec2>} The rotated uv coordinates.
*/
var rotateUV = /*@__PURE__*/ Fn(([uv, rotation, center = vec2(.5)]) => {
	return rotate(uv.sub(center), rotation).add(center);
}, {
	uv: "vec2",
	rotation: "float",
	center: "vec2",
	return: "vec2"
});
/**
* Applies a spherical warping effect to the given uv coordinates.
*
* @tsl
* @function
* @param {Node<vec2>} uv - The uv coordinates.
* @param {Node<float>} strength - The strength of the effect.
* @param {Node<vec2>} [center=vec2(0.5)] - The center point
* @return {Node<vec2>} The updated uv coordinates.
*/
var spherizeUV = /*@__PURE__*/ Fn(([uv, strength, center = vec2(.5)]) => {
	const delta = uv.sub(center);
	const delta2 = delta.dot(delta);
	const deltaOffset = delta2.mul(delta2).mul(strength);
	return uv.add(delta.mul(deltaOffset));
}, {
	uv: "vec2",
	strength: "float",
	center: "vec2",
	return: "vec2"
});
/**
* This can be used to achieve a billboarding behavior for flat meshes. That means they are
* oriented always towards the camera.
*
* ```js
* material.vertexNode = billboarding();
* ```
*
* @tsl
* @function
* @param {Object} config - The configuration object.
* @param {?Node<vec3>} [config.position=null] - Can be used to define the billboard center position directly.
* When null, the center is derived automatically from `positionWorld`.
* @param {boolean} [config.horizontal=true] - Whether to follow the camera rotation horizontally or not.
* @param {boolean} [config.vertical=false] - Whether to follow the camera rotation vertically or not.
* @param {boolean} [config.horizontalRotation=false] - Whether to rotate around the Y axis to face the camera.
* @return {Node<vec4>} The updated vertex position in clip space.
*/
var billboarding = /*@__PURE__*/ Fn(({ position = null, horizontal = true, vertical = false, horizontalRotation = false }) => {
	let center;
	if (position !== null) center = nodeObject(position);
	else center = positionWorld.sub(modelWorldMatrix.mul(vec4(positionGeometry, 0)).xyz);
	const worldMatrix = modelWorldMatrix.toVar();
	worldMatrix[3][0] = center.x;
	worldMatrix[3][1] = center.y;
	worldMatrix[3][2] = center.z;
	const modelViewMatrix = cameraViewMatrix.mul(worldMatrix);
	const scaleX = modelWorldMatrix[0].length();
	const scaleY = modelWorldMatrix[1].length();
	const scaleZ = modelWorldMatrix[2].length();
	let right, up, forward;
	if (defined(horizontalRotation)) {
		const worldPosition = worldMatrix[3].xyz;
		const look = cameraPosition.sub(worldPosition);
		const lookXZ = vec3(look.x, 0, look.z).normalize();
		const right_w = vec3(lookXZ.z, 0, lookXZ.x.negate());
		right = cameraViewMatrix.mul(vec4(right_w, 0)).xyz.mul(scaleX);
		up = cameraViewMatrix[1].xyz.mul(scaleY);
		forward = cameraViewMatrix.mul(vec4(lookXZ, 0)).xyz.mul(scaleZ);
	} else {
		if (defined(horizontal)) right = vec3(scaleX, 0, 0);
		if (defined(vertical)) up = vec3(0, scaleY, 0);
		forward = vec3(0, 0, 1);
	}
	if (right) {
		modelViewMatrix[0][0] = right.x;
		modelViewMatrix[0][1] = right.y;
		modelViewMatrix[0][2] = right.z;
	}
	if (up) {
		modelViewMatrix[1][0] = up.x;
		modelViewMatrix[1][1] = up.y;
		modelViewMatrix[1][2] = up.z;
	}
	if (forward) {
		modelViewMatrix[2][0] = forward.x;
		modelViewMatrix[2][1] = forward.y;
		modelViewMatrix[2][2] = forward.z;
	}
	return cameraProjectionMatrix.mul(modelViewMatrix).mul(positionGeometry);
});
/**
* A node that represents the dimensions of a texture. The texture size is
* retrieved in the shader via built-in shader functions like `textureDimensions()`
* or `textureSize()`.
*
* @augments Node
*/
var TextureSizeNode = class extends Node {
	static get type() {
		return "TextureSizeNode";
	}
	/**
	* Constructs a new texture size node.
	*
	* @param {TextureNode} textureNode - A texture node which size should be retrieved.
	* @param {?Node<int>} [levelNode=null] - A level node which defines the requested mip.
	*/
	constructor(textureNode, levelNode = null) {
		super("uvec2");
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isTextureSizeNode = true;
		/**
		* A texture node which size should be retrieved.
		*
		* @type {TextureNode}
		*/
		this.textureNode = textureNode;
		/**
		* A level node which defines the requested mip.
		*
		* @type {Node<int>}
		* @default null
		*/
		this.levelNode = levelNode;
	}
	isCacheable() {
		return false;
	}
	generate(builder) {
		const textureProperty = this.textureNode.build(builder, "property");
		const level = this.levelNode === null ? "0" : this.levelNode.build(builder, "int");
		const snippet = builder.generateTextureSize(this.textureNode.value, textureProperty, level);
		return builder.format(snippet, this.getNodeType(builder));
	}
};
/**
* TSL function for creating a texture size node.
*
* @tsl
* @function
* @param {TextureNode} textureNode - A texture node which size should be retrieved.
* @param {?Node<int>} [levelNode=null] - A level node which defines the requested mip.
* @returns {TextureSizeNode}
*/
var textureSize = /*@__PURE__*/ nodeProxy(TextureSizeNode).setParameterLength(1, 2);
/**
* Calls a method of the node that the given node resolves to during the build.
* This makes it possible to call methods of a node that is only known in the build,
* e.g. `getMap().sample( uv() )` for a TSL function that returns a texture node.
*
* @augments Node
*/
var DeferredNode = class extends Node {
	static get type() {
		return "DeferredNode";
	}
	/**
	* Constructs a new deferred node.
	*
	* @param {Node} node - The node whose resolved node receives the call.
	* @param {string} name - The method name.
	* @param {Array<any>} params - The method parameters.
	*/
	constructor(node, name, params) {
		super();
		/**
		* The node whose resolved node receives the call.
		*
		* @type {Node}
		*/
		this.node = node;
		/**
		* The method name.
		*
		* @type {string}
		*/
		this.name = name;
		/**
		* The method parameters.
		*
		* @type {Array<any>}
		*/
		this.params = params;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isDeferredNode = true;
	}
	isCacheable() {
		return false;
	}
	generateNodeType(builder, output = null) {
		return this.getOutputNode(builder).getNodeType(builder, output);
	}
	getElementType(builder) {
		return this.getOutputNode(builder).getElementType(builder);
	}
	getMemberType(builder, name) {
		return this.getOutputNode(builder).getMemberType(builder, name);
	}
	/**
	* Returns the result of the call. It can be requested before the setup of this node,
	* e.g. by a varying that needs the type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node} The result of the call.
	*/
	getOutputNode(builder) {
		const properties = builder.getNodeProperties(this);
		if (properties.outputNode === null) {
			const { name, params } = this;
			const implementsMethod = (node) => typeof node[name] === "function" && node[name] !== Node.prototype[name];
			const callMethod = (node) => node[name](...params);
			properties.outputNode = builder.resolveNode(this.node, implementsMethod, callMethod);
			if (properties.outputNode === null) {
				error(`TSL: Method "${name}()" is not available in the resolved node.`, this.stackTrace);
				properties.outputNode = this.node;
			}
		}
		return properties.outputNode;
	}
	setup(builder) {
		return this.getOutputNode(builder);
	}
};
/**
* Adds a method to all nodes that is deferred to the node they resolve to during the build.
* Nodes that implement the method are not affected.
*
* @param {string} name - The method name.
*/
function addDeferredMethod(name) {
	if (Node.prototype[name] !== void 0) {
		warn(`TSL: Redefinition of method '${name}'.`);
		return;
	}
	Node.prototype[name] = function(...params) {
		return new DeferredNode(this, name, params);
	};
}
var EmptyTexture$1 = /*@__PURE__*/ new Texture();
var _uvMatrices = /*@__PURE__*/ new WeakMap();
/**
* This type of uniform node represents a 2D texture.
*
* @augments UniformNode
*/
var TextureNode = class extends UniformNode {
	static get type() {
		return "TextureNode";
	}
	/**
	* Constructs a new texture node.
	*
	* @param {Texture} [value=EmptyTexture] - The texture.
	* @param {?Node<vec2|vec3>} [uvNode=null] - The uv node.
	* @param {?Node<int>} [levelNode=null] - The level node.
	* @param {?Node<float>} [biasNode=null] - The bias node.
	*/
	constructor(value = EmptyTexture$1, uvNode = null, levelNode = null, biasNode = null) {
		super(value);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isTextureNode = true;
		/**
		* Represents the texture coordinates.
		*
		* @type {?Node<vec2|vec3>}
		* @default null
		*/
		this.uvNode = uvNode;
		/**
		* Represents the mip level that should be selected.
		*
		* @type {?Node<int>}
		* @default null
		*/
		this.levelNode = levelNode;
		/**
		* Represents the bias to be applied during level-of-detail computation.
		*
		* @type {?Node<float>}
		* @default null
		*/
		this.biasNode = biasNode;
		/**
		* Represents a reference value a texture sample is compared to.
		*
		* @type {?Node<float>}
		* @default null
		*/
		this.compareNode = null;
		/**
		* When using texture arrays, the depth node defines the layer to select.
		*
		* @type {?Node<int>}
		* @default null
		*/
		this.depthNode = null;
		/**
		* When defined, a texture is sampled using explicit gradients.
		*
		* @type {?Array<Node<vec2>>}
		* @default null
		*/
		this.gradNode = null;
		/**
		* Represents the optional index constant of the channel to gather.
		* This must be in range [0, 3] and a compile-time constant.
		*
		* @type {?Node<int>}
		* @default null
		*/
		this.gatherNode = null;
		/**
		* Represents the optional texel offset applied to the unnormalized texture
		* coordinate before sampling the texture.
		*
		* @type {?Node<ivec2|ivec3>}
		* @default null
		*/
		this.offsetNode = null;
		/**
		* Whether texture values should be sampled or fetched.
		*
		* @type {boolean}
		* @default true
		*/
		this.sampler = true;
		/**
		* The reference node.
		*
		* @type {?Node}
		* @default null
		*/
		this.referenceNode = null;
		/**
		* The mergeable value is stored in a private property.
		*
		* @private
		* @type {boolean}
		* @default true
		*/
		this._mergeable = true;
		/**
		* The texture value is stored in a private property.
		*
		* @private
		* @type {Texture}
		*/
		this._value = value;
		/**
		* The uniform node that represents the y-flip. Only required for WebGL.
		*
		* @private
		* @type {?UniformNode<bool>}
		* @default null
		*/
		this._flipYUniform = null;
		/**
		* Whether the node is used as a comparison sampler, e.g. via `samplerComparison()`.
		*
		* @private
		* @type {boolean}
		* @default false
		*/
		this._samplerComparison = false;
	}
	set mergeable(value) {
		if (this.referenceNode) this.referenceNode.mergeable = value;
		else this._mergeable = value;
	}
	/**
	* Whether the uniform may be merged with other uniforms at compile-time.
	*
	* @type {boolean}
	* @default true
	*/
	get mergeable() {
		return this.referenceNode ? this.referenceNode.mergeable : this._mergeable;
	}
	set value(value) {
		if (this.referenceNode) this.referenceNode.value = value;
		else this._value = value;
	}
	/**
	* The texture value.
	*
	* @type {Texture}
	*/
	get value() {
		return this.referenceNode ? this.referenceNode.value : this._value;
	}
	/**
	* Overwritten since the uniform hash is defined by the texture's UUID - if mergeable - and the hash of its reference node otherwise.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {number|string} The uniform hash.
	*/
	getUniformHash(builder) {
		if (this.referenceNode && !this.referenceNode.mergeable) return this.referenceNode.getHash(builder);
		if (!this._mergeable) return this.getHash(builder);
		return this.value.uuid;
	}
	/**
	* Overwritten since the texture's type and filters influence the generated shader code.
	*
	* @return {number} The custom cache key.
	*/
	customCacheKey() {
		const { type, minFilter, magFilter } = this.value;
		return hash$1(this.id, type, minFilter, magFilter);
	}
	/**
	* Overwritten since the node type is inferred from the texture type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType() {
		if (this.gatherNode !== null) return "vec4";
		return getTextureType(this.value);
	}
	/**
	* Overwrites the default implementation to return a fixed value `'texture'`.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType() {
		return "texture";
	}
	/**
	* Returns a default uvs based on the current texture's channel.
	*
	* @return {AttributeNode<vec2>} The default uvs.
	*/
	getDefaultUV() {
		return uv$1(this.value.channel);
	}
	/**
	* Overwritten to always return the texture reference of the node.
	*
	* @param {any} state - This method can be invocated in different contexts so `state` can refer to any object type.
	* @return {Texture} The texture reference.
	*/
	updateReference() {
		return this.value;
	}
	/**
	* Transforms the given uv node with the texture transformation matrix.
	*
	* @param {Node} uvNode - The uv node to transform.
	* @return {Node} The transformed uv node.
	*/
	getTransformedUV(uvNode) {
		return textureMatrix(this).mul(vec3(uvNode, 1)).xy;
	}
	/**
	* Whether the UV transformation matrix should be applied. By default, it is used with the default UVs.
	* Use {@link textureMatrix} to apply the matrix to custom UVs.
	*
	* @type {boolean}
	* @readonly
	*/
	get updateMatrix() {
		return this.uvNode === null;
	}
	/**
	* This method has no effect.
	*
	* @deprecated Use {@link textureMatrix} to transform explicit UVs instead.
	* @param {boolean} value - The previous UV matrix setting.
	* @return {TextureNode} A reference to this node.
	*/
	setUpdateMatrix() {
		warnOnce("TSL: \"TextureNode.setUpdateMatrix()\" is deprecated and has no effect. Use \"textureMatrix()\" to transform explicit UVs instead.");
		return this;
	}
	/**
	* Setups the uv node. Depending on the backend as well as texture's image and type, it might be necessary
	* to modify the uv node for correct sampling.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node} uvNode - The uv node to setup.
	* @return {Node} The updated uv node.
	*/
	setupUV(builder, uvNode) {
		if (builder.isFlipY()) {
			const flipYUniform = this._getFlipYUniform();
			uvNode = uvNode.toVar();
			if (this.sampler) uvNode = flipYUniform.select(uvNode.flipY(), uvNode);
			else uvNode = flipYUniform.select(uvNode.setY(int(textureSize(this, this.levelNode).y).sub(int(uvNode.y)).sub(1)), uvNode);
		}
		return uvNode;
	}
	/**
	* Returns the uniform that defines whether the texture is flipped on the y-axis.
	* Only required for WebGL, see {@link NodeBuilder#isFlipY}.
	*
	* @private
	* @return {UniformNode<bool>} The y-flip uniform.
	*/
	_getFlipYUniform() {
		const baseNode = this.getBase();
		if (baseNode._flipYUniform === null) baseNode._flipYUniform = uniform(false).onObjectUpdate(() => {
			const texture = baseNode.value;
			return texture.image instanceof ImageBitmap && texture.flipY === true || texture.isRenderTargetTexture === true || texture.isFramebufferTexture === true || texture.isDepthTexture === true;
		});
		return baseNode._flipYUniform;
	}
	/**
	* Setups texture node by preparing the internal nodes for code generation.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	setup(builder) {
		const properties = builder.getNodeProperties(this);
		properties.referenceNode = this.referenceNode;
		const texture = this.value;
		if (!texture || texture.isTexture !== true) throw new NodeError("THREE.TSL: `texture( value )` function expects a valid instance of THREE.Texture().", this.stackTrace);
		const uvNode = Fn(() => {
			let uvNode = this.uvNode;
			if ((uvNode === null || builder.context.forceUVContext === true) && builder.context.getUV) uvNode = builder.context.getUV(this, builder);
			if (!uvNode) uvNode = this.getDefaultUV();
			if (this.updateMatrix === true) uvNode = this.getTransformedUV(uvNode);
			uvNode = this.setupUV(builder, uvNode);
			return uvNode;
		})();
		let levelNode = this.levelNode;
		if (levelNode === null && builder.context.getTextureLevel) levelNode = builder.context.getTextureLevel(this);
		let compareNode = null;
		let compareStepNode = null;
		if (this.compareNode !== null) {
			if (builder.renderer.hasCompatibility(Compatibility.TEXTURE_COMPARE)) compareNode = this.compareNode;
			else {
				const compareFunction = texture.compareFunction;
				if (compareFunction === null || compareFunction === 513 || compareFunction === 515 || compareFunction === 516 || compareFunction === 518) compareStepNode = this.compareNode;
				else {
					compareNode = this.compareNode;
					warnOnce("TSL: Only \"LessCompare\", \"LessEqualCompare\", \"GreaterCompare\" and \"GreaterEqualCompare\" are supported for depth texture comparison fallback.");
				}
			}
		}
		let gradNode = this.gradNode;
		if (gradNode === null && this.uvNode === null && levelNode === null && this.biasNode === null && this.sampler === true && builder.context.getTextureGradient) {
			const gradient = builder.context.getTextureGradient(this, builder);
			if (gradient) gradNode = this.updateMatrix === true ? gradient.map((node) => textureMatrix(this).mul(vec3(node, 0)).xy) : gradient;
		}
		if (this.gatherNode !== null) builder.addSamplerNode(this);
		properties.uvNode = uvNode;
		properties.levelNode = levelNode;
		properties.biasNode = this.biasNode;
		properties.compareNode = compareNode;
		properties.compareStepNode = compareStepNode;
		properties.gradNodeX = gradNode !== null ? gradNode[0] : null;
		properties.gradNodeY = gradNode !== null ? gradNode[1] : null;
		properties.gatherNode = this.gatherNode;
		properties.depthNode = this.depthNode;
		properties.offsetNode = this.offsetNode;
	}
	/**
	* Generates the uv code snippet.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node} uvNode - The uv node to generate code for.
	* @return {string} The generated code snippet.
	*/
	generateUV(builder, uvNode) {
		return uvNode.build(builder, this.sampler === true ? "vec2" : "ivec2");
	}
	/**
	* Generates the offset code snippet.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node} offsetNode - The offset node to generate code for.
	* @return {string} The generated code snippet.
	*/
	generateOffset(builder, offsetNode) {
		return offsetNode.build(builder, "ivec2");
	}
	/**
	* Generates the snippet for the texture sampling.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} textureProperty - The texture property.
	* @param {string} uvSnippet - The uv snippet.
	* @param {?string} levelSnippet - The level snippet.
	* @param {?string} biasSnippet - The bias snippet.
	* @param {?string} depthSnippet - The depth snippet.
	* @param {?string} compareSnippet - The compare snippet.
	* @param {?Array<string>} gradSnippet - The grad snippet.
	* @param {?string} gatherSnippet - The gather snippet.
	* @param {?string} offsetSnippet - The offset snippet.
	* @param {?string} flipYSnippet - The y-flip snippet. Only used for WebGL.
	* @return {string} The generated code snippet.
	*/
	generateSnippet(builder, textureProperty, uvSnippet, levelSnippet, biasSnippet, depthSnippet, compareSnippet, gradSnippet, gatherSnippet, offsetSnippet, flipYSnippet) {
		const texture = this.value;
		let snippet;
		if (biasSnippet) snippet = builder.generateTextureBias(texture, textureProperty, uvSnippet, biasSnippet, depthSnippet, offsetSnippet);
		else if (gradSnippet) snippet = builder.generateTextureGrad(texture, textureProperty, uvSnippet, gradSnippet, depthSnippet, offsetSnippet);
		else if (gatherSnippet) {
			if (compareSnippet) snippet = builder.generateTextureGatherCompare(texture, textureProperty, uvSnippet, compareSnippet, depthSnippet, offsetSnippet, flipYSnippet);
			else snippet = builder.generateTextureGather(texture, textureProperty, uvSnippet, gatherSnippet, depthSnippet, offsetSnippet, flipYSnippet);
		} else if (compareSnippet) snippet = builder.generateTextureCompare(texture, textureProperty, uvSnippet, compareSnippet, depthSnippet, offsetSnippet);
		else if (this.sampler === false) snippet = builder.generateTextureLoad(texture, textureProperty, uvSnippet, levelSnippet, depthSnippet, offsetSnippet);
		else if (levelSnippet) snippet = builder.generateTextureLevel(texture, textureProperty, uvSnippet, levelSnippet, depthSnippet, offsetSnippet);
		else snippet = builder.generateTexture(texture, textureProperty, uvSnippet, depthSnippet, offsetSnippet);
		return snippet;
	}
	/**
	* Generates the code snippet of the texture node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} output - The current output.
	* @return {string} The generated code snippet.
	*/
	generate(builder, output) {
		const texture = this.value;
		const properties = builder.getNodeProperties(this);
		const textureProperty = super.generate(builder, "property");
		if (output === "samplerComparison" || properties.compareNode !== null) this.getSharedNode(builder)._samplerComparison = true;
		if (/^sampler/.test(output)) return textureProperty + "_sampler";
		else if (builder.isReference(output)) return textureProperty;
		else {
			const nodeData = builder.getDataFromNode(this);
			const nodeType = this.getNodeType(builder);
			let propertyName = nodeData.propertyName;
			if (propertyName === void 0) {
				const { uvNode, levelNode, biasNode, compareNode, compareStepNode, depthNode, gradNodeX, gradNodeY, gatherNode, offsetNode } = properties;
				const uvSnippet = this.generateUV(builder, uvNode);
				const levelSnippet = levelNode ? levelNode.build(builder, "float") : null;
				const biasSnippet = biasNode ? biasNode.build(builder, "float") : null;
				const depthSnippet = depthNode ? depthNode.build(builder, "int") : null;
				const compareSnippet = compareNode ? compareNode.build(builder, "float") : null;
				const compareStepSnippet = compareStepNode ? compareStepNode.build(builder, "float") : null;
				const gradSnippet = gradNodeX ? [gradNodeX.build(builder, "vec2"), gradNodeY.build(builder, "vec2")] : null;
				const gatherSnippet = gatherNode ? gatherNode.build(builder, "int") : null;
				const offsetSnippet = offsetNode ? this.generateOffset(builder, offsetNode) : null;
				const flipYUniform = this.getBase()._flipYUniform;
				const flipYSnippet = flipYUniform ? flipYUniform.build(builder, "bool") : null;
				let finalDepthSnippet = depthSnippet;
				if (finalDepthSnippet === null && texture.isArrayTexture && this.isTexture3DNode !== true) finalDepthSnippet = "0";
				const nodeVar = builder.getVarFromNode(this);
				propertyName = builder.getPropertyName(nodeVar);
				let snippet = this.generateSnippet(builder, textureProperty, uvSnippet, levelSnippet, biasSnippet, finalDepthSnippet, compareSnippet, gradSnippet, gatherSnippet, offsetSnippet, flipYSnippet);
				let snippetType;
				if (texture.isDepthTexture === true && gatherSnippet === null) snippetType = "float";
				else snippetType = texture.type === 1014 ? "uvec4" : texture.type === 1013 ? "ivec4" : "vec4";
				snippet = builder.format(snippet, snippetType, nodeType);
				if (compareStepSnippet !== null) {
					const compareFunction = texture.compareFunction;
					if (compareFunction === 516 || compareFunction === 518) snippet = step(expression(snippet, nodeType), expression(compareStepSnippet, "float")).build(builder, nodeType);
					else snippet = step(expression(compareStepSnippet, "float"), expression(snippet, nodeType)).build(builder, nodeType);
				}
				builder.addLineFlowCode(`${propertyName} = ${snippet}`, this);
				nodeData.snippet = snippet;
				nodeData.propertyName = propertyName;
			}
			let snippet = propertyName;
			if (builder.needsToWorkingColorSpace(texture)) snippet = colorSpaceToWorking(expression(snippet, nodeType), texture.colorSpace).setup(builder).build(builder, nodeType);
			return builder.format(snippet, nodeType, output);
		}
	}
	/**
	* Sets the sampler value.
	*
	* @param {boolean} value - The sampler value to set.
	* @return {TextureNode} A reference to this texture node.
	*/
	setSampler(value) {
		this.sampler = value;
		return this;
	}
	/**
	* Returns the sampler value.
	*
	* @return {boolean} The sampler value.
	*/
	getSampler() {
		return this.sampler;
	}
	/**
	* Samples the texture with the given uv node.
	*
	* @param {Node} uvNode - The uv node.
	* @return {TextureNode} A texture node representing the texture sample.
	*/
	sample(uvNode) {
		const textureNode = this.clone();
		textureNode.uvNode = nodeObject(uvNode);
		textureNode.referenceNode = this.getBase();
		return textureNode;
	}
	/**
	* TSL function for creating a texture node that fetches/loads texels without interpolation.
	*
	* @param {Node<uvec2>} uvNode - The integer texel coordinates (not normalized uvs).
	* @returns {TextureNode} A texture node representing the texture load.
	*/
	load(uvNode) {
		return this.sample(uvNode).setSampler(false);
	}
	/**
	* Samples a blurred version of the texture by defining an internal bias.
	*
	* @param {Node<float>} amountNode - How blurred the texture should be.
	* @return {TextureNode} A texture node representing the texture sample.
	*/
	blur(amountNode) {
		const textureNode = this.clone();
		textureNode.biasNode = nodeObject(amountNode).mul(maxMipLevel(textureNode));
		textureNode.referenceNode = this.getBase();
		const map = textureNode.value;
		if (textureNode.generateMipmaps === false && (map && map.generateMipmaps === false || map.minFilter === 1003 || map.magFilter === 1003)) {
			warn("TSL: texture().blur() requires mipmaps and sampling. Use .generateMipmaps=true and .minFilter/.magFilter=THREE.LinearFilter in the Texture.");
			textureNode.biasNode = null;
		}
		return textureNode;
	}
	/**
	* Samples a specific mip of the texture.
	*
	* @param {Node<int>} levelNode - The mip level to sample.
	* @return {TextureNode} A texture node representing the texture sample.
	*/
	level(levelNode) {
		const textureNode = this.clone();
		textureNode.levelNode = nodeObject(levelNode);
		textureNode.referenceNode = this.getBase();
		return textureNode;
	}
	/**
	* Returns the texture size of the requested level.
	*
	* @param {Node<int>} levelNode - The level to compute the size for.
	* @return {TextureSizeNode} The texture size.
	*/
	size(levelNode) {
		return textureSize(this, levelNode);
	}
	/**
	* Samples the texture with the given bias.
	*
	* @param {Node<float>} biasNode - The bias node.
	* @return {TextureNode} A texture node representing the texture sample.
	*/
	bias(biasNode) {
		const textureNode = this.clone();
		textureNode.biasNode = nodeObject(biasNode);
		textureNode.referenceNode = this.getBase();
		return textureNode;
	}
	/**
	* Returns the base texture of this node.
	* @return {TextureNode} The base texture node.
	*/
	getBase() {
		return this.referenceNode ? this.referenceNode.getBase() : this;
	}
	/**
	* Samples the texture by executing a compare operation.
	*
	* @param {Node<float>} compareNode - The node that defines the compare value.
	* @return {TextureNode} A texture node representing the texture sample.
	*/
	compare(compareNode) {
		const textureNode = this.clone();
		textureNode.compareNode = nodeObject(compareNode);
		textureNode.referenceNode = this.getBase();
		return textureNode;
	}
	/**
	* Samples the texture using an explicit gradient.
	*
	* @param {Node<vec2>} gradNodeX - The gradX node.
	* @param {Node<vec2>} gradNodeY - The gradY node.
	* @return {TextureNode} A texture node representing the texture sample.
	*/
	grad(gradNodeX, gradNodeY) {
		const textureNode = this.clone();
		textureNode.gradNode = [nodeObject(gradNodeX), nodeObject(gradNodeY)];
		textureNode.referenceNode = this.getBase();
		return textureNode;
	}
	/**
	* Gathers four texels from the texture.
	*
	* @param {Node<int>} gatherNode - The index of the channel to read. This must be in range [0, 3] and a compile-time constant.
	* @return {TextureNode} A texture node representing the texture sample.
	*/
	gather(gatherNode = 0) {
		const textureNode = this.clone();
		textureNode.gatherNode = nodeObject(gatherNode);
		textureNode.referenceNode = this.getBase();
		return textureNode;
	}
	/**
	* Returns `true` if the texture is sampled with a depth comparison,
	* meaning the node must be bound with a comparison sampler.
	*
	* @return {boolean} Whether comparison sampling is used or not.
	*/
	isSampleCompare() {
		return this.compareNode !== null || this._samplerComparison === true;
	}
	/**
	* Samples the texture by defining a depth node.
	*
	* @param {Node<int>} depthNode - The depth node.
	* @return {TextureNode} A texture node representing the texture sample.
	*/
	depth(depthNode) {
		const textureNode = this.clone();
		textureNode.depthNode = nodeObject(depthNode);
		textureNode.referenceNode = this.getBase();
		return textureNode;
	}
	/**
	* Samples the texture by defining an offset node.
	*
	* @param {Node<ivec2>} offsetNode - The offset node.
	* @return {TextureNode} A texture node representing the texture sample.
	*/
	offset(offsetNode) {
		const textureNode = this.clone();
		textureNode.offsetNode = nodeObject(offsetNode);
		textureNode.referenceNode = this.getBase();
		return textureNode;
	}
	serialize(data) {
		super.serialize(data);
		data.value = this.value.toJSON(data.meta).uuid;
		data.sampler = this.sampler;
	}
	deserialize(data) {
		super.deserialize(data);
		this.value = data.meta.textures[data.value];
		this.sampler = data.sampler;
	}
	/**
	* Clones the texture node.
	*
	* @return {TextureNode} The cloned texture node.
	*/
	clone() {
		const newNode = new this.constructor();
		newNode.value = this.value;
		newNode.uvNode = this.uvNode;
		newNode.levelNode = this.levelNode;
		newNode.biasNode = this.biasNode;
		newNode.sampler = this.sampler;
		newNode.depthNode = this.depthNode;
		newNode.compareNode = this.compareNode;
		newNode.gradNode = this.gradNode;
		newNode.gatherNode = this.gatherNode;
		newNode.offsetNode = this.offsetNode;
		return newNode;
	}
};
for (const name of [
	"sample",
	"load",
	"blur",
	"level",
	"size",
	"bias",
	"compare",
	"grad",
	"gather",
	"depth",
	"offset"
]) addDeferredMethod(name);
/**
* TSL function for creating a texture node.
*
* @tsl
* @function
* @param {?Texture} value - The texture.
* @param {?Node<vec2|vec3>} [uvNode=null] - The uv node.
* @param {?Node<int>} [levelNode=null] - The level node.
* @param {?Node<float>} [biasNode=null] - The bias node.
* @returns {TextureNode}
*/
var textureBase = /*@__PURE__*/ nodeProxy(TextureNode).setParameterLength(1, 4).setName("texture");
/**
* TSL function for creating a texture node or sample a texture node already existing.
*
* @tsl
* @function
* @param {?(Texture|TextureNode)} [value=EmptyTexture] - The texture.
* @param {?Node<vec2|vec3>} [uvNode=null] - The uv node.
* @param {?Node<int>} [levelNode=null] - The level node.
* @param {?Node<float>} [biasNode=null] - The bias node.
* @returns {TextureNode}
*/
var texture = (value = EmptyTexture$1, uvNode = null, levelNode = null, biasNode = null) => {
	let textureNode;
	if (value && value.isTextureNode === true) {
		textureNode = value.clone();
		textureNode.referenceNode = value.getBase();
		if (uvNode !== null) textureNode.uvNode = nodeObject(uvNode);
		if (levelNode !== null) textureNode.levelNode = nodeObject(levelNode);
		if (biasNode !== null) textureNode.biasNode = nodeObject(biasNode);
	} else textureNode = textureBase(value, uvNode, levelNode, biasNode);
	return textureNode;
};
/**
* Returns a uniform node for the texture's UV transformation matrix.
*
* If a texture node is given, the matrix follows the node's current texture,
* e.g. when a material reference swaps the map without rebuilding the shader.
*
* @tsl
* @function
* @param {Texture|TextureNode} value - The texture or texture node that provides the matrix.
* @return {UniformNode<mat3>} The texture's UV transformation matrix.
*/
var textureMatrix = (value) => {
	if (value?.isTextureNode === true) value = value.getBase();
	else if (value?.isTexture !== true) throw new TypeError("THREE.TSL: \"textureMatrix()\" expects a Texture or a TextureNode.");
	let matrix = _uvMatrices.get(value);
	if (matrix === void 0) {
		const getTexture = value.isTextureNode === true ? () => value.value : () => value;
		matrix = uniform(getTexture().matrix).onObjectUpdate(() => {
			const texture = getTexture();
			if (texture.matrixAutoUpdate === true) texture.updateMatrix();
			return texture.matrix;
		});
		_uvMatrices.set(value, matrix);
	}
	return matrix;
};
/**
* TSL function for creating a non-mergeable uniform texture node.
*
* @tsl
* @function
* @param {?Texture} [value=EmptyTexture] - The texture.
* @returns {TextureNode}
*/
var uniformTexture = (value = EmptyTexture$1) => {
	const textureNode = texture(value);
	textureNode.mergeable = false;
	return textureNode;
};
/**
* TSL function for creating a texture node that fetches/loads texels without interpolation.
*
* @tsl
* @function
* @param {?(Texture|TextureNode)} [value=EmptyTexture] - The texture.
* @param {?Node<ivec2|uvec2>} [uvNode=null] - The integer texel coordinates (not normalized uvs).
* @param {?Node<int>} [levelNode=null] - The level node.
* @returns {TextureNode}
*/
var textureLoad = (...params) => texture(...params).setSampler(false);
var textureLevel = (value, uv, level) => texture(value, uv).level(level);
/**
* Converts a texture or texture node to a sampler.
*
* @tsl
* @function
* @param {TextureNode|Texture} value - The texture or texture node to convert.
* @returns {Node}
*/
var sampler = (value) => (value.isNode === true ? value : texture(value)).convert("sampler");
/**
* Converts a texture or texture node to a sampler comparison.
*
* @tsl
* @function
* @param {TextureNode|Texture} value - The texture or texture node to convert.
* @returns {Node}
*/
var samplerComparison = (value) => (value.isNode === true ? value : texture(value)).convert("samplerComparison");
var _size$3 = /*@__PURE__*/ new Vector2();
/**
* A special type of texture node which represents the data of the current viewport
* as a texture. The module extracts data from the current bound framebuffer with
* a copy operation so no extra render pass is required to produce the texture data
* (which is good for performance). `ViewportTextureNode` can be used as an input for a
* variety of effects like refractive or transmissive materials.
*
* @augments TextureNode
*/
var ViewportTextureNode = class extends TextureNode {
	static get type() {
		return "ViewportTextureNode";
	}
	/**
	* Constructs a new viewport texture node.
	*
	* @param {Node} [uvNode=screenUV] - The uv node.
	* @param {?Node} [levelNode=null] - The level node.
	* @param {?Texture} [framebufferTexture=null] - A framebuffer texture holding the viewport data. If not provided, a framebuffer texture is created automatically.
	*/
	constructor(uvNode = screenUV, levelNode = null, framebufferTexture = null) {
		let defaultFramebuffer = null;
		if (framebufferTexture === null) {
			defaultFramebuffer = new FramebufferTexture();
			defaultFramebuffer.minFilter = LinearMipmapLinearFilter;
			framebufferTexture = defaultFramebuffer;
		} else defaultFramebuffer = framebufferTexture;
		super(framebufferTexture, uvNode, levelNode);
		/**
		* Whether to generate mipmaps or not.
		*
		* @type {boolean}
		* @default false
		*/
		this.generateMipmaps = false;
		/**
		* The reference framebuffer texture. This is used to store the framebuffer texture
		* for the current render target. If the render target changes, a new framebuffer texture
		* is created automatically.
		*
		* @type {FramebufferTexture}
		* @default null
		*/
		this.defaultFramebuffer = defaultFramebuffer;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isOutputTextureNode = true;
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.RENDER` since the node should extract
		* the current contents of the bound framebuffer for each render call.
		*
		* @type {string}
		* @default 'render'
		*/
		this.updateBeforeType = NodeUpdateType.RENDER;
		/**
		* The framebuffer texture for the current renderer context.
		*
		* @type {Map<(RenderTarget|CanvasTarget), FramebufferTexture>}
		* @private
		*/
		this._cacheTextures = /* @__PURE__ */ new Map();
		/**
		* Disposes the framebuffer texture of a disposed render target or canvas target.
		*
		* @type {Function}
		* @private
		*/
		this._onReferenceDispose = (event) => {
			const reference = event.target;
			reference.removeEventListener("dispose", this._onReferenceDispose);
			this._cacheTextures.get(reference).dispose();
			this._cacheTextures.delete(reference);
		};
	}
	/**
	* This methods returns a texture for the given render target or canvas target reference.
	*
	* To avoid rendering errors, `ViewportTextureNode` must use unique framebuffer textures
	* for different render contexts.
	*
	* @param {?(RenderTarget|CanvasTarget)} [reference=null] - The render target or canvas target reference.
	* @return {Texture} The framebuffer texture.
	*/
	getTextureForReference(reference = null) {
		const node = this.referenceNode ? this.referenceNode : this;
		if (reference === null) return node.defaultFramebuffer;
		let framebufferTexture = node._cacheTextures.get(reference);
		if (framebufferTexture === void 0) {
			framebufferTexture = node.defaultFramebuffer.clone();
			node._cacheTextures.set(reference, framebufferTexture);
			reference.addEventListener("dispose", node._onReferenceDispose);
		}
		return framebufferTexture;
	}
	updateReference(frame) {
		const renderer = frame.renderer;
		const renderTarget = renderer.getRenderTarget();
		const canvasTarget = renderer.getCanvasTarget();
		const reference = renderTarget ? renderTarget : canvasTarget;
		this.value = this.getTextureForReference(reference);
		return this.value;
	}
	updateBefore(frame) {
		const renderer = frame.renderer;
		if (renderer._precompilationState !== null) return false;
		const renderTarget = renderer.getRenderTarget();
		const canvasTarget = renderer.getCanvasTarget();
		const reference = renderTarget ? renderTarget : canvasTarget;
		if (reference === null) renderer.getDrawingBufferSize(_size$3);
		else if (reference.getDrawingBufferSize) reference.getDrawingBufferSize(_size$3);
		else _size$3.set(reference.width, reference.height);
		const framebufferTexture = this.getTextureForReference(reference);
		if (framebufferTexture.image.width !== _size$3.width || framebufferTexture.image.height !== _size$3.height) {
			framebufferTexture.image.width = _size$3.width;
			framebufferTexture.image.height = _size$3.height;
			framebufferTexture.needsUpdate = true;
		}
		const currentGenerateMipmaps = framebufferTexture.generateMipmaps;
		framebufferTexture.generateMipmaps = this.generateMipmaps;
		renderer.copyFramebufferToTexture(framebufferTexture);
		framebufferTexture.generateMipmaps = currentGenerateMipmaps;
	}
	/**
	* Frees internal resources. Should be called when the node is no longer in use.
	*/
	dispose() {
		super.dispose();
		for (const [reference, framebufferTexture] of this._cacheTextures) {
			reference.removeEventListener("dispose", this._onReferenceDispose);
			framebufferTexture.dispose();
		}
		this._cacheTextures.clear();
	}
	clone() {
		const newNode = super.clone();
		newNode.defaultFramebuffer = this.defaultFramebuffer;
		newNode.generateMipmaps = this.generateMipmaps;
		return newNode;
	}
};
/**
* TSL function for creating a viewport texture node.
*
* @tsl
* @function
* @param {?Node} [uvNode=screenUV] - The uv node.
* @param {?Node} [levelNode=null] - The level node.
* @param {?Texture} [framebufferTexture=null] - A framebuffer texture holding the viewport data. If not provided, a framebuffer texture is created automatically.
* @returns {ViewportTextureNode}
*/
var viewportTexture = /*@__PURE__*/ nodeProxy(ViewportTextureNode).setParameterLength(0, 3);
/**
* TSL function for creating a viewport texture node with enabled mipmap generation.
*
* @tsl
* @function
* @param {?Node} [uvNode=screenUV] - The uv node.
* @param {?Node} [levelNode=null] - The level node.
* @param {?Texture} [framebufferTexture=null] - A framebuffer texture holding the viewport data. If not provided, a framebuffer texture is created automatically.
* @returns {ViewportTextureNode}
*/
var viewportMipTexture = /*@__PURE__*/ nodeProxy(ViewportTextureNode, null, null, { generateMipmaps: true }).setParameterLength(0, 3);
var _singletonOpaqueViewportTextureNode = /*@__PURE__*/ viewportMipTexture();
/**
* TSL function for creating a viewport texture node with enabled mipmap generation.
* The texture should only contain the opaque rendering objects.
*
* This should be used just in transparent or transmissive materials.
*
* @tsl
* @function
* @param {?Node} [uv=screenUV] - The uv node.
* @param {?Node} [level=null] - The level node.
* @returns {ViewportTextureNode}
*/
var viewportOpaqueMipTexture = (uv = screenUV, level = null) => _singletonOpaqueViewportTextureNode.sample(uv, level);
var _sharedDepthbuffer = null;
/**
* Represents the depth of the current viewport as a texture. This module
* can be used in combination with viewport texture to achieve effects
* that require depth evaluation.
*
* @augments ViewportTextureNode
*/
var ViewportDepthTextureNode = class extends ViewportTextureNode {
	static get type() {
		return "ViewportDepthTextureNode";
	}
	/**
	* Constructs a new viewport depth texture node.
	*
	* @param {Node} [uvNode=screenUV] - The uv node.
	* @param {?Node} [levelNode=null] - The level node.
	* @param {?DepthTexture} [depthTexture=null] - A depth texture. If not provided, uses a shared depth texture.
	*/
	constructor(uvNode = screenUV, levelNode = null, depthTexture = null) {
		if (depthTexture === null) {
			if (_sharedDepthbuffer === null) _sharedDepthbuffer = new DepthTexture();
			depthTexture = _sharedDepthbuffer;
		}
		super(uvNode, levelNode, depthTexture);
	}
};
/**
* TSL function for a viewport depth texture node.
*
* @tsl
* @function
* @param {?Node} [uvNode=screenUV] - The uv node.
* @param {?Node} [levelNode=null] - The level node.
* @param {?DepthTexture} [depthTexture=null] - A depth texture. If not provided, a depth texture is created automatically.
* @returns {ViewportDepthTextureNode}
*/
var viewportDepthTexture = /*@__PURE__*/ nodeProxy(ViewportDepthTextureNode).setParameterLength(0, 3);
/**
* This node offers a collection of features in context of the depth logic in the fragment shader.
* Depending on {@link ViewportDepthNode#scope}, it can be used to define a depth value for the current
* fragment or for depth evaluation purposes.
*
* @augments Node
*/
var ViewportDepthNode = class ViewportDepthNode extends Node {
	static get type() {
		return "ViewportDepthNode";
	}
	/**
	* Constructs a new viewport depth node.
	*
	* @param {('depth'|'depthBase'|'linearDepth')} scope - The node's scope.
	* @param {?Node} [valueNode=null] - The value node.
	*/
	constructor(scope, valueNode = null) {
		super("float");
		/**
		* The node behaves differently depending on which scope is selected.
		*
		* - `ViewportDepthNode.DEPTH_BASE`: Allows to define a value for the current fragment's depth.
		* - `ViewportDepthNode.DEPTH`: Represents the depth value for the current fragment (`valueNode` is ignored).
		* - `ViewportDepthNode.LINEAR_DEPTH`: Represents the linear (orthographic) depth value of the current fragment.
		* If a `valueNode` is set, the scope can be used to convert a depth buffer value (perspective, orthographic
		* or logarithmic) to linear depth.
		*
		* @type {('depth'|'depthBase'|'linearDepth')}
		*/
		this.scope = scope;
		/**
		* Can be used to define a custom depth value.
		* The property is ignored in the `ViewportDepthNode.DEPTH` scope.
		*
		* @type {?Node}
		* @default null
		*/
		this.valueNode = valueNode;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isViewportDepthNode = true;
	}
	isCacheable() {
		return false;
	}
	generate(builder) {
		const { scope } = this;
		if (scope === ViewportDepthNode.DEPTH_BASE) return builder.getFragDepth();
		return super.generate(builder);
	}
	setup({ camera }) {
		const { scope } = this;
		const value = this.valueNode;
		let node = null;
		if (scope === ViewportDepthNode.DEPTH_BASE) {
			if (value !== null) node = depthBase().assign(value);
		} else if (scope === ViewportDepthNode.DEPTH) {
			if (camera.isOrthographicCamera !== true) node = viewZToPerspectiveDepth(positionView.z, cameraNear, cameraFar);
			else node = viewZToOrthographicDepth(positionView.z, cameraNear, cameraFar);
		} else if (scope === ViewportDepthNode.LINEAR_DEPTH) {
			if (value !== null) node = viewZToOrthographicDepth(depthToViewZ(value, cameraNear, cameraFar, camera), cameraNear, cameraFar);
			else node = viewZToOrthographicDepth(positionView.z, cameraNear, cameraFar);
		}
		return node;
	}
};
ViewportDepthNode.DEPTH_BASE = "depthBase";
ViewportDepthNode.DEPTH = "depth";
ViewportDepthNode.LINEAR_DEPTH = "linearDepth";
/**
* TSL function for converting a viewZ value to an orthographic depth value.
*
* @tsl
* @function
* @param {Node<float>} viewZ - The viewZ node.
* @param {Node<float>} near - The camera's near value.
* @param {Node<float>} far - The camera's far value.
* @returns {Node<float>}
*/
var viewZToOrthographicDepth = (viewZ, near, far) => viewZ.add(near).div(near.sub(far));
/**
* TSL function for converting a viewZ value to a reversed orthographic depth value.
*
* @tsl
* @function
* @param {Node<float>} viewZ - The viewZ node.
* @param {Node<float>} near - The camera's near value.
* @param {Node<float>} far - The camera's far value.
* @returns {Node<float>}
*/
var viewZToReversedOrthographicDepth = (viewZ, near, far) => viewZ.add(far).div(far.sub(near));
/**
* TSL function for converting an orthographic depth value to a viewZ value.
*
* @tsl
* @function
* @param {Node<float>} depth - The orthographic depth.
* @param {Node<float>} near - The camera's near value.
* @param {Node<float>} far - The camera's far value.
* @returns {Node<float>}
*/
var orthographicDepthToViewZ = /*@__PURE__*/ Fn(([depth, near, far], builder) => {
	if (builder.renderer.reversedDepthBuffer === true) return far.sub(near).mul(depth).sub(far);
	else return near.sub(far).mul(depth).sub(near);
});
/**
* TSL function for converting a viewZ value to a perspective depth value.
*
* Note: {link https://twitter.com/gonnavis/status/1377183786949959682}.
*
* @tsl
* @function
* @param {Node<float>} viewZ - The viewZ node.
* @param {Node<float>} near - The camera's near value.
* @param {Node<float>} far - The camera's far value.
* @returns {Node<float>}
*/
var viewZToPerspectiveDepth = (viewZ, near, far) => near.add(viewZ).mul(far).div(far.sub(near).mul(viewZ));
/**
* TSL function for converting a viewZ value to a reversed perspective depth value.
*
* @tsl
* @function
* @param {Node<float>} viewZ - The viewZ node.
* @param {Node<float>} near - The camera's near value.
* @param {Node<float>} far - The camera's far value.
* @returns {Node<float>}
*/
var viewZToReversedPerspectiveDepth = (viewZ, near, far) => near.mul(viewZ.add(far)).div(viewZ.mul(near.sub(far)));
/**
* TSL function for converting a perspective depth value to a viewZ value.
*
* @tsl
* @function
* @param {Node<float>} depth - The perspective depth.
* @param {Node<float>} near - The camera's near value.
* @param {Node<float>} far - The camera's far value.
* @returns {Node<float>}
*/
var perspectiveDepthToViewZ = /*@__PURE__*/ Fn(([depth, near, far], builder) => {
	if (builder.renderer.reversedDepthBuffer === true) return near.mul(far).div(near.sub(far).mul(depth).sub(near));
	else return near.mul(far).div(far.sub(near).mul(depth).sub(far));
});
/**
* TSL function for converting a viewZ value to a logarithmic depth value.
*
* @tsl
* @function
* @param {Node<float>} viewZ - The viewZ node.
* @param {Node<float>} near - The camera's near value.
* @param {Node<float>} far - The camera's far value.
* @returns {Node<float>}
*/
var viewZToLogarithmicDepth = (viewZ, near, far) => {
	near = near.max(EPSILON).toVar();
	const numerator = log2(viewZ.negate().div(near));
	const denominator = log2(far.div(near));
	return numerator.div(denominator);
};
/**
* TSL function for converting a logarithmic depth value to a viewZ value.
*
* @tsl
* @function
* @param {Node<float>} depth - The logarithmic depth.
* @param {Node<float>} near - The camera's near value.
* @param {Node<float>} far - The camera's far value.
* @returns {Node<float>}
*/
var logarithmicDepthToViewZ = (depth, near, far) => {
	const exponent = depth.mul(log(far.div(near)));
	return float(Math.E).pow(exponent).mul(near).negate();
};
/**
* TSL function for retrieving the depth value as produced by the camera's projection matrix.
*
* @tsl
* @function
* @param {Node<float>} depth - The depth value.
* @param {Node<float>} near - The camera's near value.
* @param {Node<float>} far - The camera's far value.
* @returns {Node<float>}
*/
var projectionDepth = /*@__PURE__*/ Fn(([depth, near, far], builder) => {
	if (builder.renderer.logarithmicDepthBuffer === true) return viewZToPerspectiveDepth(logarithmicDepthToViewZ(depth, near, far), near, far);
	return depth;
});
/**
* TSL function for converting a depth value to a viewZ value.
*
* It supports perspective and orthographic cameras and any depth buffer type.
*
* @tsl
* @function
* @param {Node<float>} depth - The depth value.
* @param {Node<float>} near - The camera's near value.
* @param {Node<float>} far - The camera's far value.
* @param {Camera} camera - The camera that produced the depth value.
* @returns {Node<float>}
*/
var depthToViewZ = /*@__PURE__*/ Fn(([depth, near, far, camera], builder) => {
	if (camera.isOrthographicCamera === true) return orthographicDepthToViewZ(depth, near, far);
	if (builder.renderer.logarithmicDepthBuffer === true) return logarithmicDepthToViewZ(depth, near, far);
	return perspectiveDepthToViewZ(depth, near, far);
});
/**
* TSL function for defining a value for the current fragment's depth.
*
* @tsl
* @function
* @param {Node<float>} value - The depth value to set.
* @returns {ViewportDepthNode<float>}
*/
var depthBase = /*@__PURE__*/ nodeProxy(ViewportDepthNode, ViewportDepthNode.DEPTH_BASE);
/**
* TSL object that represents the depth value for the current fragment.
*
* @tsl
* @type {ViewportDepthNode}
*/
var depth = /*@__PURE__*/ nodeImmutable(ViewportDepthNode, ViewportDepthNode.DEPTH);
/**
* TSL function for converting a depth buffer value to linear depth in the `[0, 1]` range (near to far).
* Perspective, orthographic and logarithmic depth are handled according to the camera and renderer.
*
* @tsl
* @function
* @param {?Node<float>} [value=null] - The depth buffer value. If `null` is provided, the current fragment's depth is used.
* @returns {ViewportDepthNode<float>}
*/
var linearDepth = /*@__PURE__*/ nodeProxy(ViewportDepthNode, ViewportDepthNode.LINEAR_DEPTH).setParameterLength(0, 1);
/**
* TSL object that represents the linear (orthographic) depth stored in the viewport depth texture
* at the current fragment's screen position, i.e. the depth of the geometry behind the fragment.
* Use `linearDepth()` for the depth of the current fragment itself.
*
* @tsl
* @type {ViewportDepthNode}
*/
var viewportLinearDepth = /*@__PURE__*/ linearDepth(viewportDepthTexture());
depth.assign = (value) => depthBase(value);
/**
* A special version of a screen uv function that involves a depth comparison
* when computing the final uvs. The function mitigates visual errors when
* using viewport texture nodes for refraction purposes. Without this function
* objects in front of a refractive surface might appear on the refractive surface
* which is incorrect.
*
* @tsl
* @function
* @param {?Node<vec2>} uv - Optional uv coordinates. By default `screenUV` is used.
* @return {Node<vec2>} The update uv coordinates.
*/
var viewportSafeUV = /*@__PURE__*/ Fn(([uv = null]) => {
	const depth = linearDepth();
	return linearDepth(viewportDepthTexture(uv)).sub(depth).lessThan(0).select(screenUV, uv);
});
/**
* TSL function for computing texture coordinates for animated sprite sheets.
*
* ```js
* const uvNode = spritesheetUV( vec2( 6, 6 ), uv(), time.mul( animationSpeed ) );
*
* material.colorNode = texture( spriteSheet, uvNode );
* ```
*
* @tsl
* @function
* @param {Node<vec2>} countNode - The node that defines the number of sprites in the x and y direction (e.g 6x6).
* @param {?Node<vec2>} [uvNode=uv()] - The uv node.
* @param {?Node<float>} [frameNode=float(0)] - The node that defines the current frame/sprite.
* @returns {Node<vec2>}
*/
var spritesheetUV = /*@__PURE__*/ Fn(([countNode, uvNode = uv$1(), frameNode = float(0)]) => {
	const width = countNode.x;
	const height = countNode.y;
	const frameNum = frameNode.mod(width.mul(height)).floor();
	const column = frameNum.mod(width);
	const row = height.sub(frameNum.add(1).div(width).ceil());
	const scale = countNode.reciprocal();
	const uvFrameOffset = vec2(column, row);
	return uvNode.add(uvFrameOffset).mul(scale);
});
/**
* TSL function for creating a triplanar textures node.
*
* Can be used for triplanar texture mapping.
*
* ```js
* material.colorNode = triplanarTexture( texture( diffuseMap ) );
* ```
*
* @tsl
* @function
* @param {Node} textureXNode - First texture node.
* @param {?Node} [textureYNode=null] - Second texture node. When not set, the shader will sample from `textureXNode` instead.
* @param {?Node} [textureZNode=null] - Third texture node. When not set, the shader will sample from `textureXNode` instead.
* @param {?Node<float>} [scaleNode=float(1)] - The scale node.
* @param {?Node<vec3>} [positionNode=positionLocal] - Vertex positions in local space.
* @param {?Node<vec3>} [normalNode=normalLocal] - Normals in local space.
* @returns {Node<vec4>}
*/
var triplanarTextures = /*@__PURE__*/ Fn(([textureXNode, textureYNode = null, textureZNode = null, scaleNode = float(1), positionNode = positionLocal, normalNode = normalLocal]) => {
	let bf = normalNode.abs().normalize();
	bf = bf.div(bf.dot(vec3(1)));
	const tx = positionNode.yz.mul(scaleNode);
	const ty = positionNode.zx.mul(scaleNode);
	const tz = positionNode.xy.mul(scaleNode);
	const textureX = textureXNode.value;
	const textureY = textureYNode !== null ? textureYNode.value : textureX;
	const textureZ = textureZNode !== null ? textureZNode.value : textureX;
	return add(texture(textureX, tx).mul(bf.x), texture(textureY, ty).mul(bf.y), texture(textureZ, tz).mul(bf.z));
});
/**
* TSL function for creating a triplanar textures node.
*
* @tsl
* @function
* @param {Node} textureXNode - First texture node.
* @param {?Node} [textureYNode=null] - Second texture node. When not set, the shader will sample from `textureXNode` instead.
* @param {?Node} [textureZNode=null] - Third texture node. When not set, the shader will sample from `textureXNode` instead.
* @param {?Node<float>} [scaleNode=float(1)] - The scale node.
* @param {?Node<vec3>} [positionNode=positionLocal] - Vertex positions in local space.
* @param {?Node<vec3>} [normalNode=normalLocal] - Normals in local space.
* @returns {Node<vec4>}
*/
var triplanarTexture = (...params) => triplanarTextures(...params);
/**
* Saves the state of the given renderer and stores it into the given state object.
*
* If not state object is provided, the function creates one.
*
* @private
* @function
* @param {Renderer} renderer - The renderer.
* @param {Object} [state={}] - The state.
* @return {Object} The state.
*/
function saveRendererState(renderer, state = {}) {
	state.toneMapping = renderer.toneMapping;
	state.toneMappingExposure = renderer.toneMappingExposure;
	state.outputColorSpace = renderer.outputColorSpace;
	state.dithering = renderer.dithering;
	state.renderTarget = renderer.getRenderTarget();
	state.activeCubeFace = renderer.getActiveCubeFace();
	state.activeMipmapLevel = renderer.getActiveMipmapLevel();
	state.renderObjectFunction = renderer.getRenderObjectFunction();
	state.pixelRatio = renderer.getPixelRatio();
	state.mrt = renderer.getMRT();
	state.clearColor = renderer.getClearColor(state.clearColor || new Color());
	state.clearAlpha = renderer.getClearAlpha();
	state.autoClear = renderer.autoClear;
	state.autoClearColor = renderer.autoClearColor;
	state.autoClearDepth = renderer.autoClearDepth;
	state.autoClearStencil = renderer.autoClearStencil;
	state.opaque = renderer.opaque;
	state.transparent = renderer.transparent;
	state.scissorTest = renderer.getScissorTest();
	return state;
}
/**
* Saves the state of the given renderer and stores it into the given state object.
* Besides, the function also resets the state of the renderer to its default values.
*
* If not state object is provided, the function creates one.
*
* @private
* @function
* @param {Renderer} renderer - The renderer.
* @param {Object} [state={}] - The state.
* @return {Object} The state.
*/
function resetRendererState(renderer, state) {
	state = saveRendererState(renderer, state);
	renderer.setMRT(null);
	renderer.setRenderObjectFunction(null);
	renderer.setClearColor(0, 1);
	renderer.autoClear = true;
	renderer.autoClearColor = true;
	renderer.autoClearDepth = true;
	renderer.autoClearStencil = true;
	renderer.opaque = true;
	renderer.transparent = true;
	return state;
}
/**
* Restores the state of the given renderer from the given state object.
*
* @private
* @function
* @param {Renderer} renderer - The renderer.
* @param {Object} state - The state to restore.
*/
function restoreRendererState(renderer, state) {
	renderer.toneMapping = state.toneMapping;
	renderer.toneMappingExposure = state.toneMappingExposure;
	renderer.outputColorSpace = state.outputColorSpace;
	renderer.dithering = state.dithering;
	renderer.setRenderTarget(state.renderTarget, state.activeCubeFace, state.activeMipmapLevel);
	renderer.setRenderObjectFunction(state.renderObjectFunction);
	renderer.setPixelRatio(state.pixelRatio);
	renderer.setMRT(state.mrt);
	renderer.setClearColor(state.clearColor, state.clearAlpha);
	renderer.autoClear = state.autoClear;
	renderer.autoClearColor = state.autoClearColor;
	renderer.autoClearDepth = state.autoClearDepth;
	renderer.autoClearStencil = state.autoClearStencil;
	renderer.opaque = state.opaque;
	renderer.transparent = state.transparent;
	renderer.setScissorTest(state.scissorTest);
}
/**
* Saves the state of the given scene and stores it into the given state object.
*
* If not state object is provided, the function creates one.
*
* @private
* @function
* @param {Scene} scene - The scene.
* @param {Object} [state={}] - The state.
* @return {Object} The state.
*/
function saveSceneState(scene, state = {}) {
	state.background = scene.background;
	state.backgroundNode = scene.backgroundNode;
	state.overrideMaterial = scene.overrideMaterial;
	return state;
}
/**
* Saves the state of the given scene and stores it into the given state object.
* Besides, the function also resets the state of the scene to its default values.
*
* If not state object is provided, the function creates one.
*
* @private
* @function
* @param {Scene} scene - The scene.
* @param {Object} [state={}] - The state.
* @return {Object} The state.
*/
function resetSceneState(scene, state) {
	state = saveSceneState(scene, state);
	scene.background = null;
	scene.backgroundNode = null;
	scene.overrideMaterial = null;
	return state;
}
/**
* Restores the state of the given scene from the given state object.
*
* @private
* @function
* @param {Scene} scene - The scene.
* @param {Object} state - The state to restore.
*/
function restoreSceneState(scene, state) {
	scene.background = state.background;
	scene.backgroundNode = state.backgroundNode;
	scene.overrideMaterial = state.overrideMaterial;
}
/**
* Saves the state of the given renderer and scene and stores it into the given state object.
*
* If not state object is provided, the function creates one.
*
* @private
* @function
* @param {Renderer} renderer - The renderer.
* @param {Scene} scene - The scene.
* @param {Object} [state={}] - The state.
* @return {Object} The state.
*/
function saveRendererAndSceneState(renderer, scene, state = {}) {
	state = saveRendererState(renderer, state);
	state = saveSceneState(scene, state);
	return state;
}
/**
* Saves the state of the given renderer and scene and stores it into the given state object.
* Besides, the function also resets the state of the renderer and scene to its default values.
*
* If not state object is provided, the function creates one.
*
* @private
* @function
* @param {Renderer} renderer - The renderer.
* @param {Scene} scene - The scene.
* @param {Object} [state={}] - The state.
* @return {Object} The state.
*/
function resetRendererAndSceneState(renderer, scene, state) {
	state = resetRendererState(renderer, state);
	state = resetSceneState(scene, state);
	return state;
}
/**
* Restores the state of the given renderer and scene from the given state object.
*
* @private
* @function
* @param {Renderer} renderer - The renderer.
* @param {Scene} scene - The scene.
* @param {Object} state - The state to restore.
*/
function restoreRendererAndSceneState(renderer, scene, state) {
	restoreRendererState(renderer, state);
	restoreSceneState(scene, state);
}
var RendererUtils = /*#__PURE__*/ Object.freeze({
	__proto__: null,
	resetRendererAndSceneState,
	resetRendererState,
	resetSceneState,
	restoreRendererAndSceneState,
	restoreRendererState,
	restoreSceneState,
	saveRendererAndSceneState,
	saveRendererState,
	saveSceneState
});
var _reflectorPlane = new Plane();
var _normal = new Vector3();
var _reflectorWorldPosition = new Vector3();
var _cameraWorldPosition = new Vector3();
var _rotationMatrix = new Matrix4();
var _lookAtPosition = new Vector3(0, 0, -1);
var clipPlane = new Vector4();
var _view = new Vector3();
var _target = new Vector3();
var _q = new Vector4();
var _size$2 = new Vector2();
var _defaultRT = new RenderTarget();
var _defaultUV = screenUV.flipX();
_defaultRT.depthTexture = new DepthTexture(1, 1);
var _inReflector = false;
/**
* This node can be used to implement mirror-like flat reflective surfaces.
*
* ```js
* const groundReflector = reflector();
* material.colorNode = groundReflector;
*
* const plane = new Mesh( geometry, material );
* plane.add( groundReflector.target );
* ```
*
* @augments TextureNode
*/
var ReflectorNode = class ReflectorNode extends TextureNode {
	static get type() {
		return "ReflectorNode";
	}
	/**
	* Constructs a new reflector node.
	*
	* @param {?Object} [parameters=null] - An object holding configuration parameters.
	* @param {Object3D} [parameters.target=new Object3D()] - The 3D object the reflector is linked to.
	* @param {number} [parameters.resolutionScale=1] - The resolution scale.
	* @param {boolean} [parameters.generateMipmaps=false] - Whether mipmaps should be generated or not.
	* @param {boolean} [parameters.bounces=true] - Whether reflectors can render other reflector nodes or not.
	* @param {boolean} [parameters.depth=false] - Whether depth data should be generated or not.
	* @param {number} [parameters.samples] - Anti-Aliasing samples of the internal render-target.
	* @param {Texture} [parameters.defaultTexture] - The default texture.
	* @param {ReflectorBaseNode} [parameters.reflector] - The reflector base node.
	*/
	constructor(parameters = null) {
		super(parameters?.defaultTexture || _defaultRT.texture, _defaultUV);
		/**
		* A reference to the internal reflector base node which holds the actual implementation.
		*
		* @private
		* @type {?ReflectorBaseNode}
		* @default ReflectorBaseNode
		*/
		this._reflectorBaseNode = parameters !== null ? parameters.reflector || new ReflectorBaseNode(this, parameters) : null;
		/**
		* A reference to the internal depth node.
		*
		* @private
		* @type {?Node}
		* @default null
		*/
		this._depthNode = null;
	}
	/**
	* Returns `false` because the reflection is sampled using screen-space UVs.
	*
	* @type {boolean}
	* @readonly
	*/
	get updateMatrix() {
		return false;
	}
	/**
	* A reference to the internal reflector node.
	*
	* @type {ReflectorBaseNode}
	*/
	get reflector() {
		return this._reflectorBaseNode;
	}
	/**
	* A reference to 3D object the reflector is linked to.
	*
	* @type {Object3D}
	*/
	get target() {
		return this._reflectorBaseNode.target;
	}
	/**
	* Returns a node representing the mirror's depth. That can be used
	* to implement more advanced reflection effects like distance attenuation.
	*
	* @return {Node} The depth node.
	*/
	getDepthNode() {
		if (this._depthNode === null) {
			if (this._reflectorBaseNode.depth !== true) throw new Error("THREE.ReflectorNode: Depth node can only be requested when the reflector is created with { depth: true }. ");
			this._depthNode = new ReflectorNode({
				defaultTexture: _defaultRT.depthTexture,
				reflector: this._reflectorBaseNode
			});
		}
		return this._depthNode;
	}
	setup(builder) {
		if (!builder.object.isQuadMesh) this._reflectorBaseNode.build(builder);
		return super.setup(builder);
	}
	clone() {
		const newNode = super.clone();
		newNode._reflectorBaseNode = this._reflectorBaseNode;
		return newNode;
	}
	/**
	* Frees internal resources. Should be called when the node is no longer in use.
	*/
	dispose() {
		super.dispose();
		this._reflectorBaseNode.dispose();
	}
};
/**
* Holds the actual implementation of the reflector (virtual cameras, render
* targets and the reflection rendering).
*
* This logic is kept separate from {@link ReflectorNode} because the latter is
* a {@link TextureNode} representing a single texture view. A reflector can be
* sampled by multiple texture nodes at once - e.g. one for color and one for
* depth (see {@link ReflectorNode#getDepthNode}) - which all reference the same
* base node so the reflection is rendered only once.
*
* @private
* @augments Node
*/
var ReflectorBaseNode = class extends Node {
	static get type() {
		return "ReflectorBaseNode";
	}
	/**
	* Constructs a new reflector base node.
	*
	* @param {TextureNode} textureNode - Represents the rendered reflections as a texture node.
	* @param {Object} [parameters={}] - An object holding configuration parameters.
	* @param {Object3D} [parameters.target=new Object3D()] - The 3D object the reflector is linked to.
	* @param {number} [parameters.resolutionScale=1] - The resolution scale.
	* @param {boolean} [parameters.generateMipmaps=false] - Whether mipmaps should be generated or not.
	* @param {boolean} [parameters.bounces=true] - Whether reflectors can render other reflector nodes or not.
	* @param {boolean} [parameters.depth=false] - Whether depth data should be generated or not.
	* @param {number} [parameters.samples] - Anti-Aliasing samples of the internal render-target.
	*/
	constructor(textureNode, parameters = {}) {
		super();
		const { target = new Object3D(), resolutionScale = 1, generateMipmaps = false, bounces = true, depth = false, samples = 0 } = parameters;
		/**
		* Represents the rendered reflections as a texture node.
		*
		* @type {TextureNode}
		*/
		this.textureNode = textureNode;
		/**
		* The 3D object the reflector is linked to.
		*
		* @type {Object3D}
		* @default {new Object3D()}
		*/
		this.target = target;
		/**
		* The resolution scale.
		*
		* @type {number}
		* @default {1}
		*/
		this.resolutionScale = resolutionScale;
		if (parameters.resolution !== void 0) {
			warnOnce("ReflectorNode: The \"resolution\" parameter has been renamed to \"resolutionScale\".");
			this.resolutionScale = parameters.resolution;
		}
		/**
		* Whether mipmaps should be generated or not.
		*
		* @type {boolean}
		* @default {false}
		*/
		this.generateMipmaps = generateMipmaps;
		/**
		* Whether reflectors can render other reflector nodes or not.
		*
		* @type {boolean}
		* @default {true}
		*/
		this.bounces = bounces;
		/**
		* Whether depth data should be generated or not.
		*
		* @type {boolean}
		* @default {false}
		*/
		this.depth = depth;
		/**
		* The number of anti-aliasing samples for the render-target
		*
		* @type {number}
		* @default {0}
		*/
		this.samples = samples;
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.RENDER` when {@link ReflectorBaseNode#bounces}
		* is `true`. Otherwise it's `NodeUpdateType.FRAME`.
		*
		* @type {string}
		* @default 'render'
		*/
		this.updateBeforeType = bounces ? NodeUpdateType.RENDER : NodeUpdateType.FRAME;
		/**
		* Weak map for managing virtual cameras.
		*
		* @type {WeakMap<Camera, Camera>}
		*/
		this.virtualCameras = /* @__PURE__ */ new WeakMap();
		/**
		* Weak map for managing render targets.
		*
		* @type {Map<Camera, RenderTarget>}
		*/
		this.renderTargets = /* @__PURE__ */ new Map();
		/**
		* Force render even if reflector is facing away from camera.
		*
		* @type {boolean}
		* @default {false}
		*/
		this.forceUpdate = false;
		/**
		* Whether the reflector has been rendered or not.
		*
		* When the reflector is facing away from the camera,
		* this flag is set to `false` and the texture will be empty(black).
		*
		* @type {boolean}
		* @default {false}
		*/
		this.hasOutput = false;
		/**
		* The renderer state saved and restored around the reflector render.
		*
		* @private
		* @type {Object}
		*/
		this._rendererState = {};
	}
	isCacheable() {
		return false;
	}
	/**
	* Updates the resolution of the internal render target.
	*
	* @private
	* @param {RenderTarget} renderTarget - The render target to resize.
	* @param {Renderer} renderer - The renderer that is used to determine the new size.
	*/
	_updateResolution(renderTarget, renderer) {
		const resolution = this.resolutionScale;
		renderer.getDrawingBufferSize(_size$2);
		renderTarget.setSize(Math.round(_size$2.width * resolution), Math.round(_size$2.height * resolution));
	}
	setup(builder) {
		this._updateResolution(_defaultRT, builder.renderer);
		return super.setup(builder);
	}
	/**
	* Frees internal resources. Should be called when the node is no longer in use.
	*/
	dispose() {
		super.dispose();
		for (const renderTarget of this.renderTargets.values()) renderTarget.dispose();
	}
	/**
	* Returns a virtual camera for the given camera. The virtual camera is used to
	* render the scene from the reflector's view so correct reflections can be produced.
	*
	* @param {Camera} camera - The scene's camera.
	* @return {Camera} The corresponding virtual camera.
	*/
	getVirtualCamera(camera) {
		let virtualCamera = this.virtualCameras.get(camera);
		if (virtualCamera === void 0) {
			virtualCamera = camera.clone();
			this.virtualCameras.set(camera, virtualCamera);
		}
		return virtualCamera;
	}
	/**
	* Returns a render target for the given camera. The reflections are rendered
	* into this render target.
	*
	* @param {Camera} camera - The scene's camera.
	* @return {RenderTarget} The render target.
	*/
	getRenderTarget(camera) {
		let renderTarget = this.renderTargets.get(camera);
		if (renderTarget === void 0) {
			renderTarget = new RenderTarget(1, 1, {
				type: HalfFloatType,
				samples: this.samples
			});
			renderTarget.texture.name = "Reflector";
			if (this.generateMipmaps === true) {
				renderTarget.texture.minFilter = LinearMipMapLinearFilter;
				renderTarget.texture.generateMipmaps = true;
			}
			if (this.depth === true) renderTarget.depthTexture = new DepthTexture();
			this.renderTargets.set(camera, renderTarget);
		}
		return renderTarget;
	}
	/**
	* Uses the virtual camera of the current camera as the update reference so
	* the reflection is updated for each camera that renders the reflector.
	*
	* @param {(NodeFrame|NodeBuilder)} state - The current state.
	* @return {Camera} The virtual camera.
	*/
	updateReference(state) {
		return this.getVirtualCamera(state.camera);
	}
	updateBefore(frame) {
		if (this.bounces === false && _inReflector) return false;
		_inReflector = true;
		const { scene, camera, renderer, material } = frame;
		const { target } = this;
		const virtualCamera = this.getVirtualCamera(camera);
		const renderTarget = this.getRenderTarget(virtualCamera);
		renderer.getDrawingBufferSize(_size$2);
		this._updateResolution(renderTarget, renderer);
		_reflectorWorldPosition.setFromMatrixPosition(target.matrixWorld);
		_cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
		_rotationMatrix.extractRotation(target.matrixWorld);
		_normal.set(0, 0, 1);
		_normal.applyMatrix4(_rotationMatrix);
		_view.subVectors(_reflectorWorldPosition, _cameraWorldPosition);
		const isFacingAway = _view.dot(_normal) > 0;
		let needsClear = false;
		if (isFacingAway === true && this.forceUpdate === false) {
			if (this.hasOutput === false) {
				_inReflector = false;
				return;
			}
			needsClear = true;
		}
		_view.reflect(_normal).negate();
		_view.add(_reflectorWorldPosition);
		_rotationMatrix.extractRotation(camera.matrixWorld);
		_lookAtPosition.set(0, 0, -1);
		_lookAtPosition.applyMatrix4(_rotationMatrix);
		_lookAtPosition.add(_cameraWorldPosition);
		_target.subVectors(_reflectorWorldPosition, _lookAtPosition);
		_target.reflect(_normal).negate();
		_target.add(_reflectorWorldPosition);
		virtualCamera.coordinateSystem = camera.coordinateSystem;
		virtualCamera.position.copy(_view);
		virtualCamera.up.set(0, 1, 0);
		virtualCamera.up.applyMatrix4(_rotationMatrix);
		virtualCamera.up.reflect(_normal);
		virtualCamera.lookAt(_target);
		virtualCamera.near = camera.near;
		virtualCamera.far = camera.far;
		virtualCamera.updateMatrixWorld();
		virtualCamera.projectionMatrix.copy(camera.projectionMatrix);
		virtualCamera.projectionMatrix.elements[8] *= -1;
		virtualCamera.projectionMatrix.elements[12] *= -1;
		_reflectorPlane.setFromNormalAndCoplanarPoint(_normal, _reflectorWorldPosition);
		_reflectorPlane.applyMatrix4(virtualCamera.matrixWorldInverse);
		clipPlane.set(_reflectorPlane.normal.x, _reflectorPlane.normal.y, _reflectorPlane.normal.z, _reflectorPlane.constant);
		const projectionMatrix = virtualCamera.projectionMatrix;
		_q.x = (Math.sign(clipPlane.x) + projectionMatrix.elements[8]) / projectionMatrix.elements[0];
		_q.y = (Math.sign(clipPlane.y) + projectionMatrix.elements[9]) / projectionMatrix.elements[5];
		_q.z = -1;
		_q.w = (1 + projectionMatrix.elements[10]) / projectionMatrix.elements[14];
		clipPlane.multiplyScalar(1 / clipPlane.dot(_q));
		const clipBias = 0;
		projectionMatrix.elements[2] = clipPlane.x;
		projectionMatrix.elements[6] = clipPlane.y;
		projectionMatrix.elements[10] = renderer.coordinateSystem === 2001 ? clipPlane.z - clipBias : clipPlane.z + 1 - clipBias;
		projectionMatrix.elements[14] = clipPlane.w;
		this.textureNode.value = renderTarget.texture;
		if (this.depth === true) this.textureNode.getDepthNode().value = renderTarget.depthTexture;
		material.visible = false;
		resetRendererState(renderer, this._rendererState);
		renderer.setClearColor(this._rendererState.clearColor, this._rendererState.clearAlpha);
		renderer.setRenderTarget(renderTarget);
		const previousName = scene.name;
		scene.name = (scene.name || "Scene") + " / Reflector";
		if (needsClear) {
			renderer.clear();
			this.hasOutput = false;
		} else {
			renderer.render(scene, virtualCamera);
			this.hasOutput = true;
		}
		scene.name = previousName;
		restoreRendererState(renderer, this._rendererState);
		material.visible = true;
		_inReflector = false;
		this.forceUpdate = false;
	}
	/**
	* The resolution scale.
	*
	* @deprecated
	* @type {number}
	* @default {1}
	*/
	get resolution() {
		warnOnce("ReflectorNode: The \"resolution\" property has been renamed to \"resolutionScale\".");
		return this.resolutionScale;
	}
	set resolution(value) {
		warnOnce("ReflectorNode: The \"resolution\" property has been renamed to \"resolutionScale\".");
		this.resolutionScale = value;
	}
};
/**
* TSL function for creating a reflector node.
*
* @tsl
* @function
* @param {Object} [parameters={}] - An object holding configuration parameters.
* @param {Object3D} [parameters.target=new Object3D()] - The 3D object the reflector is linked to.
* @param {number} [parameters.resolutionScale=1] - The resolution scale.
* @param {boolean} [parameters.generateMipmaps=false] - Whether mipmaps should be generated or not.
* @param {boolean} [parameters.bounces=true] - Whether reflectors can render other reflector nodes or not.
* @param {boolean} [parameters.depth=false] - Whether depth data should be generated or not.
* @param {number} [parameters.samples] - Anti-Aliasing samples of the internal render-target.
* @param {Texture} [parameters.defaultTexture] - The default texture.
* @param {ReflectorBaseNode} [parameters.reflector] - The reflector base node.
* @returns {ReflectorNode}
*/
var reflector = (parameters = {}) => new ReflectorNode(parameters);
var _m1$1 = /*@__PURE__*/ new Matrix4();
/**
* TSL object that represents the refraction ratio of the material used for rendering the current object.
*
* @tsl
* @type {UniformNode<float>}
*/
var materialRefractionRatio = /*@__PURE__*/ uniform(0).onReference(({ material }) => material).onObjectUpdate(({ material }) => material.refractionRatio);
/**
* TSL object that represents the intensity of environment maps of PBR materials.
* When `material.envMap` is set, the value is `material.envMapIntensity` otherwise `scene.environmentIntensity`.
*
* @tsl
* @type {Node<float>}
*/
var materialEnvIntensity = /*@__PURE__*/ uniform(1).onReference(({ material }) => material).onObjectUpdate(function({ material, scene }) {
	return material.envMap ? material.envMapIntensity : scene.environmentIntensity;
});
/**
* TSL object that represents the rotation of environment maps.
* When `material.envMap` is set, the value is `material.envMapRotation`.
* `scene.environmentRotation` controls the rotation of `scene.environment` or `scene.environmentNode` instead.
*
* @tsl
* @type {Node<mat4>}
*/
var materialEnvRotation = /*@__PURE__*/ uniform(new Matrix4()).onReference(function(frame) {
	return frame.material;
}).onObjectUpdate(function({ material, scene }) {
	const rotation = (scene.environment !== null || scene.environmentNode && scene.environmentNode.isNode) && material.envMap === null ? scene.environmentRotation : material.envMapRotation;
	if (rotation) _m1$1.makeRotationFromEuler(rotation).transpose();
	else _m1$1.identity();
	return _m1$1;
});
/**
* The reflect vector in view space.
*
* @tsl
* @type {Node<vec3>}
*/
var reflectView = /*@__PURE__*/ positionViewDirection.negate().reflect(normalView);
/**
* The refract vector in view space.
*
* @tsl
* @type {Node<vec3>}
*/
var refractView = /*@__PURE__*/ positionViewDirection.negate().refract(normalView, materialRefractionRatio);
/**
* Used for sampling cube maps when using cube reflection mapping.
*
* @tsl
* @type {Node<vec3>}
*/
var reflectVector = /*@__PURE__*/ reflectView.transformDirection(cameraWorldMatrix).toVar("reflectVector");
/**
* Used for sampling cube maps when using cube refraction mapping.
*
* @tsl
* @type {Node<vec3>}
*/
var refractVector = /*@__PURE__*/ refractView.transformDirection(cameraWorldMatrix).toVar("refractVector");
var EmptyTexture = /*@__PURE__*/ new CubeTexture();
/**
* This type of uniform node represents a cube texture.
*
* @augments TextureNode
*/
var CubeTextureNode = class extends TextureNode {
	static get type() {
		return "CubeTextureNode";
	}
	/**
	* Constructs a new cube texture node.
	*
	* @param {CubeTexture} value - The cube texture.
	* @param {?Node<vec3>} [uvNode=null] - The uv node.
	* @param {?Node<int>} [levelNode=null] - The level node.
	* @param {?Node<float>} [biasNode=null] - The bias node.
	*/
	constructor(value, uvNode = null, levelNode = null, biasNode = null) {
		super(value, uvNode, levelNode, biasNode);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isCubeTextureNode = true;
	}
	/**
	* Returns `false` because cube textures are sampled using 3D direction vectors.
	*
	* @type {boolean}
	* @readonly
	*/
	get updateMatrix() {
		return false;
	}
	/**
	* Overwrites the default implementation to return the appropriate cube texture type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType() {
		if (this.value.isDepthTexture === true) return "cubeDepthTexture";
		return "cubeTexture";
	}
	/**
	* Returns a default uvs based on the mapping type of the cube texture.
	*
	* @return {Node<vec3>} The default uv attribute.
	*/
	getDefaultUV() {
		const texture = this.value;
		if (texture.mapping === 301) return reflectVector;
		else if (texture.mapping === 302) return refractVector;
		else {
			error("CubeTextureNode: Mapping \"%s\" not supported.", texture.mapping);
			return vec3(0, 0, 0);
		}
	}
	/**
	* Setups the uv node. Depending on the backend as well as the texture type, it might be necessary
	* to modify the uv node for correct sampling.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node} uvNode - The uv node to setup.
	* @return {Node} The updated uv node.
	*/
	setupUV(builder, uvNode) {
		const texture = this.value;
		if (builder.renderer.coordinateSystem === 2001 || !texture.isRenderTargetTexture && !texture.isDepthTexture) uvNode = vec3(uvNode.x.negate(), uvNode.yz);
		return uvNode;
	}
	/**
	* Generates the uv code snippet.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node} cubeUV - The uv node to generate code for.
	* @return {string} The generated code snippet.
	*/
	generateUV(builder, cubeUV) {
		return cubeUV.build(builder, this.sampler === true ? "vec3" : "ivec3");
	}
};
/**
* TSL function for creating a cube texture node.
*
* @tsl
* @function
* @param {CubeTexture} value - The cube texture.
* @param {?Node<vec3>} [uvNode=null] - The uv node.
* @param {?Node<int>} [levelNode=null] - The level node.
* @param {?Node<float>} [biasNode=null] - The bias node.
* @returns {CubeTextureNode}
*/
var cubeTextureBase = /*@__PURE__*/ nodeProxy(CubeTextureNode).setParameterLength(1, 4).setName("cubeTexture");
/**
* TSL function for creating a cube texture uniform node.
*
* @tsl
* @function
* @param {?(CubeTexture|CubeTextureNode)} [value=EmptyTexture] - The cube texture.
* @param {?Node<vec3>} [uvNode=null] - The uv node.
* @param {?Node<int>} [levelNode=null] - The level node.
* @param {?Node<float>} [biasNode=null] - The bias node.
* @returns {CubeTextureNode}
*/
var cubeTexture = (value = EmptyTexture, uvNode = null, levelNode = null, biasNode = null) => {
	let textureNode;
	if (value && value.isCubeTextureNode === true) {
		textureNode = value.clone();
		textureNode.referenceNode = value;
		if (uvNode !== null) textureNode.uvNode = nodeObject(uvNode);
		if (levelNode !== null) textureNode.levelNode = nodeObject(levelNode);
		if (biasNode !== null) textureNode.biasNode = nodeObject(biasNode);
	} else textureNode = cubeTextureBase(value, uvNode, levelNode, biasNode);
	return textureNode;
};
/**
* TSL function for creating a non-mergeable uniform cube texture node.
*
* @tsl
* @function
* @param {?CubeTexture} [value=EmptyTexture] - The cube texture.
* @returns {CubeTextureNode}
*/
var uniformCubeTexture = (value = EmptyTexture) => {
	const textureNode = cubeTextureBase(value);
	textureNode.mergeable = false;
	return textureNode;
};
/**
* This type of node establishes a reference to a property of another object.
* In this way, the value of the node is automatically linked to the value of
* referenced object. Reference nodes internally represent the linked value
* as a uniform.
*
* @augments Node
*/
var ReferenceNode = class extends Node {
	static get type() {
		return "ReferenceNode";
	}
	/**
	* Constructs a new reference node.
	*
	* @param {string} property - The name of the property the node refers to.
	* @param {string} uniformType - The uniform type that should be used to represent the property value.
	* @param {?Object} [object=null] - The object the property belongs to.
	* @param {?number} [count=null] - When the linked property is an array-like, this parameter defines its length.
	*/
	constructor(property, uniformType, object = null, count = null) {
		super();
		/**
		* The name of the property the node refers to.
		*
		* @type {string}
		*/
		this.property = property;
		/**
		* The uniform type that should be used to represent the property value.
		*
		* @type {string}
		*/
		this.uniformType = uniformType;
		/**
		* The object the property belongs to.
		*
		* @type {?Object}
		* @default null
		*/
		this.object = object;
		/**
		* When the linked property is an array, this parameter defines its length.
		*
		* @type {?number}
		* @default null
		*/
		this.count = count;
		/**
		* The property name might have dots so nested properties can be referred.
		* The hierarchy of the names is stored inside this array.
		*
		* @type {Array<string>}
		*/
		this.properties = property.split(".");
		/**
		* Points to the current referred object. This property exists next to {@link ReferenceNode#object}
		* since the final reference might be updated from calling code.
		*
		* @type {?Object}
		* @default null
		*/
		this.reference = object;
		/**
		* The uniform node that holds the value of the reference node.
		*
		* @type {UniformNode}
		* @default null
		*/
		this.node = null;
		/**
		* The uniform group of the internal uniform.
		*
		* @type {UniformGroupNode}
		* @default null
		*/
		this.group = null;
		/**
		* An optional label of the internal uniform node.
		*
		* @type {?string}
		* @default null
		*/
		this.name = null;
		/**
		* Overwritten since reference nodes are updated per object.
		*
		* @type {string}
		* @default 'object'
		*/
		this.updateType = NodeUpdateType.OBJECT;
	}
	isCacheable() {
		return false;
	}
	/**
	* Sets the uniform group for this reference node.
	*
	* @param {UniformGroupNode} group - The uniform group to set.
	* @return {ReferenceNode} A reference to this node.
	*/
	setGroup(group) {
		this.group = group;
		return this;
	}
	/**
	* Sets the name for the internal uniform.
	*
	* @param {string} name - The label to set.
	* @return {ReferenceNode} A reference to this node.
	*/
	setName(name) {
		this.name = name;
		return this;
	}
	/**
	* Sets the label for the internal uniform.
	*
	* @deprecated
	* @param {string} name - The label to set.
	* @return {ReferenceNode} A reference to this node.
	*/
	label(name) {
		warn("TSL: \"label()\" has been deprecated. Use \"setName()\" instead.");
		return this.setName(name);
	}
	/**
	* Sets the node type which automatically defines the internal
	* uniform type.
	*
	* @param {string} uniformType - The type to set.
	*/
	setNodeType(uniformType) {
		let node = null;
		if (this.count !== null) node = buffer(null, uniformType, this.count);
		else if (Array.isArray(this.getValueFromReference())) {
			node = uniformArray(null, uniformType);
			node.updateType = NodeUpdateType.OBJECT;
		} else if (uniformType === "texture") node = uniformTexture(null);
		else if (uniformType === "cubeTexture") node = uniformCubeTexture(null);
		else node = uniform(null, uniformType);
		if (this.group !== null) node.setGroup(this.group);
		if (this.name !== null) node.setName(this.name);
		this.node = node;
	}
	/**
	* This method is overwritten since the node type is inferred from
	* the type of the reference node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		if (this.node === null) {
			this.updateReference(builder);
			this.updateValue();
		}
		return this.node.getNodeType(builder);
	}
	/**
	* Returns the property value from the given referred object.
	*
	* @param {Object} [object=this.reference] - The object to retrieve the property value from.
	* @return {any} The value.
	*/
	getValueFromReference(object = this.reference) {
		const { properties } = this;
		let value = object[properties[0]];
		for (let i = 1; i < properties.length; i++) value = value[properties[i]];
		return value;
	}
	/**
	* Allows to update the reference based on the given state. The state is only
	* evaluated {@link ReferenceNode#object} is not set.
	*
	* @param {(NodeFrame|NodeBuilder)} state - The current state.
	* @return {Object} The updated reference.
	*/
	updateReference(state) {
		this.reference = this.object !== null ? this.object : state.object;
		return this.reference;
	}
	/**
	* The output of the reference node is the internal uniform node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {UniformNode} The output node.
	*/
	setup() {
		this.updateValue();
		return this.node;
	}
	/**
	* Overwritten to update the internal uniform value.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	update() {
		this.updateValue();
	}
	/**
	* Retrieves the value from the referred object property and uses it
	* to updated the internal uniform.
	*/
	updateValue() {
		if (this.node === null) this.setNodeType(this.uniformType);
		const value = this.getValueFromReference();
		if (Array.isArray(value)) this.node.array = value;
		else this.node.value = value;
	}
};
/**
* TSL function for creating a reference node.
*
* @tsl
* @function
* @param {string} name - The name of the property the node refers to.
* @param {string} type - The uniform type that should be used to represent the property value.
* @param {?Object} [object] - The object the property belongs to.
* @returns {ReferenceNode}
*/
var reference = (name, type, object) => new ReferenceNode(name, type, object);
/**
* TSL function for creating a reference node. Use this function if you want need a reference
* to an array-like property that should be represented as a uniform buffer.
*
* @tsl
* @function
* @param {string} name - The name of the property the node refers to.
* @param {string} type - The uniform type that should be used to represent the property value.
* @param {number} count - The number of value inside the array-like object.
* @param {Object} object - An array-like object the property belongs to.
* @returns {ReferenceNode}
*/
var referenceBuffer = (name, type, count, object) => new ReferenceNode(name, type, object, count);
/**
* This node is a special type of reference node which is intended
* for linking material properties with node values.
* ```js
* const opacityNode = materialReference( 'opacity', 'float', material );
* ```
* When changing `material.opacity`, the node value of `opacityNode` will
* automatically be updated.
*
* @augments ReferenceNode
*/
var MaterialReferenceNode = class extends ReferenceNode {
	static get type() {
		return "MaterialReferenceNode";
	}
	/**
	* Constructs a new material reference node.
	*
	* @param {string} property - The name of the property the node refers to.
	* @param {string} inputType - The uniform type that should be used to represent the property value.
	* @param {?Material} [material=null] - The material the property belongs to. When no material is set,
	* the node refers to the material of the current rendered object.
	*/
	constructor(property, inputType, material = null) {
		super(property, inputType, material);
		/**
		* The material the property belongs to. When no material is set,
		* the node refers to the material of the current rendered object.
		*
		* @type {?Material}
		* @default null
		*/
		this.material = material;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isMaterialReferenceNode = true;
	}
	/**
	* Updates the reference based on the given state. The state is only evaluated
	* {@link MaterialReferenceNode#material} is not set.
	*
	* @param {(NodeFrame|NodeBuilder)} state - The current state.
	* @return {Object} The updated reference.
	*/
	updateReference(state) {
		this.reference = this.material !== null ? this.material : state.material;
		return this.reference;
	}
};
/**
* TSL function for creating a material reference node.
*
* @tsl
* @function
* @param {string} name - The name of the property the node refers to.
* @param {string} type - The uniform type that should be used to represent the property value.
* @param {?Material} [material=null] - The material the property belongs to.
* When no material is set, the node refers to the material of the current rendered object.
* @returns {MaterialReferenceNode}
*/
var materialReference = (name, type, material = null) => new MaterialReferenceNode(name, type, material);
var uv = uv$1();
var q0 = positionView.dFdx();
var q1 = positionView.dFdy();
var st0 = uv.dFdx();
var st1 = uv.dFdy();
var N = normalView;
var q1perp = q1.cross(N);
var q0perp = N.cross(q0);
var T = q1perp.mul(st0.x).add(q0perp.mul(st1.x));
var B = q1perp.mul(st0.y).add(q0perp.mul(st1.y));
var det = T.dot(T).max(B.dot(B));
var scale = det.equal(0).select(0, det.inverseSqrt());
/**
* Tangent vector in view space, computed dynamically from geometry and UV derivatives.
* Useful for normal mapping without precomputed tangents.
*
* Reference: http://www.thetenthplanet.de/archives/1180
*
* @tsl
* @type {Node<vec3>}
*/
var tangentViewFrame = /*@__PURE__*/ T.mul(scale).toVar("tangentViewFrame");
/**
* Bitangent vector in view space, computed dynamically from geometry and UV derivatives.
* Complements the tangentViewFrame for constructing the tangent space basis.
*
* Reference: http://www.thetenthplanet.de/archives/1180
*
* @tsl
* @type {Node<vec3>}
*/
var bitangentViewFrame = /*@__PURE__*/ B.mul(scale).toVar("bitangentViewFrame");
/**
* TSL object that represents the tangent attribute of the current rendered object.
*
* @tsl
* @type {Node<vec4>}
*/
var tangentGeometry = /*@__PURE__*/ attribute("tangent", "vec4");
/**
* TSL object that represents the vertex tangent in local space of the current rendered object.
*
* @tsl
* @type {Node<vec3>}
*/
var tangentLocal = /*@__PURE__*/ tangentGeometry.xyz.toVar("tangentLocal");
/**
* TSL object that represents the vertex tangent in view space of the current rendered object.
*
* @tsl
* @type {Node<vec3>}
*/
var tangentView = /*@__PURE__*/ Fn((builder) => {
	let node;
	if (builder.subBuildFn === "VERTEX" || builder.geometry.hasAttribute("tangent")) node = modelViewMatrix.mul(vec4(tangentLocal, 0)).xyz.toVarying("v_tangentView").normalize();
	else node = tangentViewFrame;
	if (builder.isFlatShading() !== true) node = negateOnBackSide(node);
	return node;
}, "vec3").once(["NORMAL", "VERTEX"])().toVar("tangentView");
/**
* TSL object that represents the vertex tangent in world space of the current rendered object.
*
* @tsl
* @type {Node<vec3>}
*/
var tangentWorld = /*@__PURE__*/ tangentView.transformDirection(cameraWorldMatrix).toVarying("v_tangentWorld").normalize().toVar("tangentWorld");
/**
* Returns the bitangent node and assigns it to a varying if the material is not flat shaded.
*
* @tsl
* @private
* @param {Node<vec3>} crossNormalTangent - The cross product of the normal and tangent vectors.
* @param {string} varyingName - The name of the varying to assign the bitangent to.
* @returns {Node<vec3>} The bitangent node.
*/
var getBitangent = /*@__PURE__*/ Fn(([crossNormalTangent, varyingName], builder) => {
	let bitangent = crossNormalTangent.mul(tangentGeometry.w).xyz;
	if (builder.subBuildFn === "NORMAL" && builder.isFlatShading() !== true) bitangent = bitangent.toVarying(varyingName);
	return bitangent;
}).once(["NORMAL"]);
/**
* TSL object that represents the bitangent attribute of the current rendered object.
*
* @tsl
* @type {Node<vec3>}
*/
var bitangentGeometry = /*@__PURE__*/ getBitangent(normalGeometry.cross(tangentGeometry), "v_bitangentGeometry").normalize().toVar("bitangentGeometry");
/**
* TSL object that represents the vertex bitangent in local space of the current rendered object.
*
* @tsl
* @type {Node<vec3>}
*/
var bitangentLocal = /*@__PURE__*/ getBitangent(normalLocal.cross(tangentLocal), "v_bitangentLocal").normalize().toVar("bitangentLocal");
/**
* TSL object that represents the bitangent in view space of the current rendered object.
* In the fragment stage, it is derived from the shading normal {@link normalView}, so it
* follows normal or bump mapping.
*
* @tsl
* @type {Node<vec3>}
*/
var bitangentView = /*@__PURE__*/ Fn((builder) => {
	let node;
	if (builder.subBuildFn === "VERTEX" || builder.geometry.hasAttribute("tangent")) node = getBitangent(normalView.cross(tangentView), "v_bitangentView").normalize();
	else node = bitangentViewFrame;
	if (builder.isFlatShading() !== true) node = negateOnBackSide(node);
	return node;
}, "vec3").once(["NORMAL", "VERTEX"])().toVar("bitangentView");
/**
* TSL object that represents the bitangent in world space of the current rendered object.
* In the fragment stage, it is derived from the shading normal {@link normalWorld}, so it
* follows normal or bump mapping.
*
* @tsl
* @type {Node<vec3>}
*/
var bitangentWorld = /*@__PURE__*/ getBitangent(normalWorld.cross(tangentWorld), "v_bitangentWorld").normalize().toVar("bitangentWorld");
/**
* TSL object that represents the TBN matrix in view space.
*
* @tsl
* @type {Node<mat3>}
*/
var TBNViewMatrix = /*@__PURE__*/ mat3(tangentView, bitangentView, normalView).toVar("TBNViewMatrix");
/**
* TSL object that represents the parallax direction, which is the surface-to-camera
* direction in tangent space.
*
* @tsl
* @type {Node<vec3>}
*/
var parallaxDirection = /*@__PURE__*/ positionViewDirection.mul(TBNViewMatrix);
/**
* TSL function for computing parallax uv coordinates.
*
* @tsl
* @function
* @param {Node<vec2>} uv - A uv node.
* @param {Node<vec2>} scale - A scale node.
* @returns {Node<vec2>} Parallax uv coordinates.
*/
var parallaxUV = (uv, scale) => uv.sub(parallaxDirection.mul(scale));
/**
* TSL object that represents the bent normal in view space, used for
* anisotropic image-based lighting.
*
* @tsl
* @type {Node<vec3>}
*/
var bentNormalView = /*@__PURE__*/ Fn(() => {
	let bentNormal = anisotropyB.cross(positionViewDirection);
	bentNormal = bentNormal.cross(anisotropyB).normalize();
	bentNormal = mix(bentNormal, normalView, anisotropy.mul(roughness.oneMinus()).oneMinus().pow2().pow2()).normalize();
	return bentNormal;
}).once()();
/**
* This class can be used for applying normals maps to materials.
*
* ```js
* material.normalNode = normalMap( texture( normalTex ) );
* ```
*
* @augments Node
*/
var NormalMapNode = class extends Node {
	static get type() {
		return "NormalMapNode";
	}
	/**
	* Constructs a new normal map node.
	*
	* @param {Node<vec3>} node - Represents the normal map data.
	* @param {?Node<vec2>} [scaleNode=null] - Controls the intensity of the effect. Only affects tangent space normal maps.
	*/
	constructor(node, scaleNode = null) {
		super("vec3");
		/**
		* Represents the normal map data.
		*
		* @type {Node<vec3>}
		*/
		this.node = node;
		/**
		* Controls the intensity of the effect. Only affects tangent space normal maps.
		*
		* @type {?Node<vec2>}
		* @default null
		*/
		this.scaleNode = scaleNode;
		/**
		* The normal map type.
		*
		* @type {(TangentSpaceNormalMap|ObjectSpaceNormalMap)}
		* @default TangentSpaceNormalMap
		*/
		this.normalMapType = 0;
		/**
		* Controls how to unpack the sampled normal map values.
		*
		* @type {string}
		* @default NoNormalPacking
		*/
		this.unpackNormalMode = "";
	}
	setup(builder) {
		const { normalMapType, scaleNode, unpackNormalMode } = this;
		let normalMap = this.node.mul(2).sub(1);
		if (normalMapType === 0) {
			if (unpackNormalMode === "rg") normalMap = unpackNormal(normalMap.xy);
			else if (unpackNormalMode === "ga") normalMap = unpackNormal(normalMap.yw);
			else if (unpackNormalMode !== "") error(`THREE.NodeMaterial: Unexpected unpack normal mode: ${unpackNormalMode}`);
			if (scaleNode !== null) {
				let scale = scaleNode;
				if (builder.isFlatShading() === true) scale = negateOnBackSide(scale);
				normalMap = vec3(normalMap.xy.mul(scale), normalMap.z);
			}
		} else if (unpackNormalMode !== "") error(`THREE.NodeMaterial: Normal map type '${normalMapType}' is not compatible with unpack normal mode '${unpackNormalMode}'`);
		let output = null;
		if (normalMapType === 1) output = transformNormalToView(negateOnBackSide(normalMap));
		else if (normalMapType === 0) output = TBNViewMatrix.mul(normalMap).normalize();
		else {
			error(`NodeMaterial: Unsupported normal map type: ${normalMapType}`);
			output = normalView;
		}
		return output;
	}
};
/**
* TSL function for creating a normal map node.
*
* @tsl
* @function
* @param {Node<vec3>} node - Represents the normal map data.
* @param {?Node<vec2>} [scaleNode=null] - Controls the intensity of the effect. Only affects tangent space normal maps.
* @returns {NormalMapNode}
*/
var normalMap = /*@__PURE__*/ nodeProxy(NormalMapNode).setParameterLength(1, 2);
var dHdxy_fwd = /*@__PURE__*/ Fn(({ textureNode, bumpScale }) => {
	const sampleTexture = (callback) => textureNode.isolate().context({
		getUV: (texNode) => callback(texNode.uvNode || uv$1()),
		forceUVContext: true
	});
	const Hll = float(sampleTexture((uvNode) => uvNode));
	return vec2(float(sampleTexture((uvNode) => uvNode.add(uvNode.dFdx()))).sub(Hll), float(sampleTexture((uvNode) => uvNode.add(uvNode.dFdy()))).sub(Hll)).mul(bumpScale);
});
var perturbNormalArb = /*@__PURE__*/ Fn((inputs) => {
	const { surf_pos, surf_norm, dHdxy } = inputs;
	const vSigmaX = surf_pos.dFdx().normalize();
	const vSigmaY = surf_pos.dFdy().normalize();
	const vN = surf_norm;
	const R1 = vSigmaY.cross(vN);
	const R2 = vN.cross(vSigmaX);
	const fDet = vSigmaX.dot(R1).mul(faceDirection);
	const vGrad = fDet.sign().mul(dHdxy.x.mul(R1).add(dHdxy.y.mul(R2)));
	return fDet.abs().mul(surf_norm).sub(vGrad).normalize();
});
/**
* This class can be used for applying bump maps to materials.
*
* ```js
* material.normalNode = bumpMap( texture( bumpTex ) );
* ```
*
* @augments Node
*/
var BumpMapNode = class extends Node {
	static get type() {
		return "BumpMapNode";
	}
	/**
	* Constructs a new bump map node.
	*
	* @param {Node<float>} textureNode - Represents the bump map data.
	* @param {?Node<float>} [scaleNode=null] - Controls the intensity of the bump effect.
	* @param {Node<vec3>} [normalNode=normalView] - The view-space normal to perturb.
	*/
	constructor(textureNode, scaleNode = null, normalNode = normalView) {
		super("vec3");
		/**
		* Represents the bump map data.
		*
		* @type {Node<float>}
		*/
		this.textureNode = textureNode;
		/**
		* Controls the intensity of the bump effect.
		*
		* @type {?Node<float>}
		* @default null
		*/
		this.scaleNode = scaleNode;
		/**
		* The view-space normal to perturb.
		*
		* @type {Node<vec3>}
		* @default normalView
		*/
		this.normalNode = normalNode;
	}
	setup(builder) {
		if (builder.material.wireframe === true) return this.normalNode;
		const bumpScale = this.scaleNode !== null ? this.scaleNode : 1;
		const dHdxy = dHdxy_fwd({
			textureNode: this.textureNode,
			bumpScale
		});
		return perturbNormalArb({
			surf_pos: positionView,
			surf_norm: this.normalNode,
			dHdxy
		});
	}
};
/**
* TSL function for creating a bump map node.
*
* @tsl
* @function
* @param {Node<float>} textureNode - Represents the bump map data.
* @param {?Node<float>} [scaleNode=null] - Controls the intensity of the bump effect.
* @param {Node<vec3>} [normalNode=normalView] - The view-space normal to perturb.
* @returns {BumpMapNode}
*/
var bumpMap = /*@__PURE__*/ nodeProxy(BumpMapNode).setParameterLength(1, 3);
var _propertyCache = /* @__PURE__ */ new Map();
/**
* This class should simplify the node access to material properties.
* It internal uses reference nodes to make sure  changes to material
* properties are automatically reflected to predefined TSL objects
* like e.g. `materialColor`.
*
* @augments Node
*/
var MaterialNode = class MaterialNode extends Node {
	static get type() {
		return "MaterialNode";
	}
	/**
	* Constructs a new material node.
	*
	* @param {string} scope - The scope defines what kind of material property is referred by the node.
	*/
	constructor(scope) {
		super();
		/**
		* The scope defines what material property is referred by the node.
		*
		* @type {string}
		*/
		this.scope = scope;
	}
	isCacheable() {
		return false;
	}
	/**
	* Returns a cached reference node for the given property and type.
	*
	* @param {string} property - The name of the material property.
	* @param {string} type - The uniform type of the property.
	* @return {MaterialReferenceNode} A material reference node representing the property access.
	*/
	getCache(property, type) {
		let node = _propertyCache.get(property);
		if (node === void 0) {
			node = materialReference(property, type);
			_propertyCache.set(property, node);
		}
		return node;
	}
	/**
	* Returns a float-typed material reference node for the given property name.
	*
	* @param {string} property - The name of the material property.
	* @return {MaterialReferenceNode<float>} A material reference node representing the property access.
	*/
	getFloat(property) {
		return this.getCache(property, "float");
	}
	/**
	* Returns a color-typed material reference node for the given property name.
	*
	* @param {string} property - The name of the material property.
	* @return {MaterialReferenceNode<color>} A material reference node representing the property access.
	*/
	getColor(property) {
		return this.getCache(property, "color");
	}
	/**
	* Returns a texture-typed material reference node for the given property name.
	*
	* @param {string} property - The name of the material property.
	* @return {MaterialReferenceNode} A material reference node representing the property access.
	*/
	getTexture(property) {
		return this.getCache(property === "map" ? "map" : property + "Map", "texture");
	}
	/**
	* The node setup is done depending on the selected scope. Multiple material properties
	* might be grouped into a single node composition if they logically belong together.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node} The node representing the selected scope.
	*/
	setup(builder) {
		const material = builder.context.material;
		const scope = this.scope;
		let node = null;
		if (scope === MaterialNode.COLOR) {
			const colorNode = material.color !== void 0 ? this.getColor(scope) : vec3();
			if (material.map && material.map.isTexture === true) node = colorNode.mul(this.getTexture("map"));
			else node = colorNode;
		} else if (scope === MaterialNode.OPACITY) {
			const opacityNode = this.getFloat(scope);
			if (material.alphaMap && material.alphaMap.isTexture === true) node = opacityNode.mul(this.getTexture("alpha"));
			else node = opacityNode;
		} else if (scope === MaterialNode.SPECULAR_STRENGTH) {
			if (material.specularMap && material.specularMap.isTexture === true) node = this.getTexture("specular").r;
			else node = float(1);
		} else if (scope === MaterialNode.SPECULAR_INTENSITY) {
			const specularIntensityNode = this.getFloat(scope);
			if (material.specularIntensityMap && material.specularIntensityMap.isTexture === true) node = specularIntensityNode.mul(this.getTexture(scope).a);
			else node = specularIntensityNode;
		} else if (scope === MaterialNode.SPECULAR_COLOR) {
			const specularColorNode = this.getColor(scope);
			if (material.specularColorMap && material.specularColorMap.isTexture === true) node = specularColorNode.mul(this.getTexture(scope).rgb);
			else node = specularColorNode;
		} else if (scope === MaterialNode.ROUGHNESS) {
			const roughnessNode = material.roughness !== void 0 ? this.getFloat(scope) : float(0);
			if (material.roughnessMap && material.roughnessMap.isTexture === true) node = roughnessNode.mul(this.getTexture(scope).g);
			else node = roughnessNode;
		} else if (scope === MaterialNode.DIFFUSE_ROUGHNESS) {
			const diffuseRoughnessNode = this.getFloat(scope);
			if (material.diffuseRoughnessMap && material.diffuseRoughnessMap.isTexture === true) node = diffuseRoughnessNode.mul(this.getTexture(scope).r);
			else node = diffuseRoughnessNode;
		} else if (scope === MaterialNode.METALNESS) {
			const metalnessNode = material.metalness !== void 0 ? this.getFloat(scope) : float(0);
			if (material.metalnessMap && material.metalnessMap.isTexture === true) node = metalnessNode.mul(this.getTexture(scope).b);
			else node = metalnessNode;
		} else if (scope === MaterialNode.EMISSIVE) {
			const emissiveIntensityNode = this.getFloat("emissiveIntensity");
			const emissiveNode = this.getColor(scope).mul(emissiveIntensityNode);
			if (material.emissiveMap && material.emissiveMap.isTexture === true) node = emissiveNode.mul(this.getTexture(scope));
			else node = emissiveNode;
		} else if (scope === MaterialNode.NORMAL) {
			if (material.normalMap) {
				node = normalMap(this.getTexture("normal"), this.getCache("normalScale", "vec2"));
				node.normalMapType = material.normalMapType;
				if (material.normalMap.format == 1030 || material.normalMap.format == 36285 || material.normalMap.format == 37490) node.unpackNormalMode = "rg";
			} else if (material.bumpMap) node = bumpMap(this.getTexture("bump").r, this.getFloat("bumpScale"));
			else node = normalView;
		} else if (scope === MaterialNode.CLEARCOAT) {
			const clearcoatNode = this.getFloat(scope);
			if (material.clearcoatMap && material.clearcoatMap.isTexture === true) node = clearcoatNode.mul(this.getTexture(scope).r);
			else node = clearcoatNode;
		} else if (scope === MaterialNode.CLEARCOAT_ROUGHNESS) {
			const clearcoatRoughnessNode = this.getFloat(scope);
			if (material.clearcoatRoughnessMap && material.clearcoatRoughnessMap.isTexture === true) node = clearcoatRoughnessNode.mul(this.getTexture(scope).g);
			else node = clearcoatRoughnessNode;
		} else if (scope === MaterialNode.CLEARCOAT_NORMAL) {
			if (material.clearcoatNormalMap) node = normalMap(this.getTexture(scope), this.getCache(scope + "Scale", "vec2"));
			else node = normalView;
		} else if (scope === MaterialNode.SHEEN) {
			const sheenNode = this.getColor("sheenColor").mul(this.getFloat("sheen"));
			if (material.sheenColorMap && material.sheenColorMap.isTexture === true) node = sheenNode.mul(this.getTexture("sheenColor").rgb);
			else node = sheenNode;
		} else if (scope === MaterialNode.SHEEN_ROUGHNESS) {
			const sheenRoughnessNode = this.getFloat(scope);
			if (material.sheenRoughnessMap && material.sheenRoughnessMap.isTexture === true) node = sheenRoughnessNode.mul(this.getTexture(scope).a);
			else node = sheenRoughnessNode;
			node = node.clamp(1e-4, 1);
		} else if (scope === MaterialNode.ANISOTROPY) {
			if (material.anisotropyMap && material.anisotropyMap.isTexture === true) {
				const anisotropyPolar = this.getTexture(scope);
				node = mat2(materialAnisotropyVector.x, materialAnisotropyVector.y, materialAnisotropyVector.y.negate(), materialAnisotropyVector.x).mul(anisotropyPolar.rg.mul(2).sub(vec2(1)).normalize().mul(anisotropyPolar.b));
			} else node = materialAnisotropyVector;
		} else if (scope === MaterialNode.IRIDESCENCE_THICKNESS) {
			const iridescenceThicknessMaximum = this.getFloat("iridescenceThicknessMaximum");
			if (material.iridescenceThicknessMap) {
				const iridescenceThicknessMinimum = this.getFloat("iridescenceThicknessMinimum");
				node = iridescenceThicknessMaximum.sub(iridescenceThicknessMinimum).mul(this.getTexture(scope).g).add(iridescenceThicknessMinimum);
			} else node = iridescenceThicknessMaximum;
		} else if (scope === MaterialNode.TRANSMISSION) {
			const transmissionNode = this.getFloat(scope);
			if (material.transmissionMap) node = transmissionNode.mul(this.getTexture(scope).r);
			else node = transmissionNode;
		} else if (scope === MaterialNode.THICKNESS) {
			const thicknessNode = this.getFloat(scope);
			if (material.thicknessMap) node = thicknessNode.mul(this.getTexture(scope).g);
			else node = thicknessNode;
		} else if (scope === MaterialNode.IOR) node = this.getFloat(scope);
		else if (scope === MaterialNode.LIGHT_MAP) {
			if (material.lightMap) node = this.getTexture(scope).rgb.mul(this.getFloat("lightMapIntensity"));
			else node = vec3(0);
		} else if (scope === MaterialNode.AO) {
			if (material.aoMap) node = this.getTexture(scope).r.sub(1).mul(this.getFloat("aoMapIntensity")).add(1);
			else node = float(1);
		} else if (scope === MaterialNode.LINE_DASH_OFFSET) node = material.dashOffset ? this.getFloat(scope) : float(0);
		else {
			const outputType = this.getNodeType(builder);
			node = this.getCache(scope, outputType);
		}
		return node;
	}
};
MaterialNode.ALPHA_TEST = "alphaTest";
MaterialNode.COLOR = "color";
MaterialNode.OPACITY = "opacity";
MaterialNode.SHININESS = "shininess";
MaterialNode.SPECULAR = "specular";
MaterialNode.SPECULAR_STRENGTH = "specularStrength";
MaterialNode.SPECULAR_INTENSITY = "specularIntensity";
MaterialNode.SPECULAR_COLOR = "specularColor";
MaterialNode.REFLECTIVITY = "reflectivity";
MaterialNode.ROUGHNESS = "roughness";
MaterialNode.DIFFUSE_ROUGHNESS = "diffuseRoughness";
MaterialNode.METALNESS = "metalness";
MaterialNode.NORMAL = "normal";
MaterialNode.CLEARCOAT = "clearcoat";
MaterialNode.CLEARCOAT_ROUGHNESS = "clearcoatRoughness";
MaterialNode.CLEARCOAT_NORMAL = "clearcoatNormal";
MaterialNode.EMISSIVE = "emissive";
MaterialNode.ROTATION = "rotation";
MaterialNode.SHEEN = "sheen";
MaterialNode.SHEEN_ROUGHNESS = "sheenRoughness";
MaterialNode.ANISOTROPY = "anisotropy";
MaterialNode.IRIDESCENCE = "iridescence";
MaterialNode.IRIDESCENCE_IOR = "iridescenceIOR";
MaterialNode.IRIDESCENCE_THICKNESS = "iridescenceThickness";
MaterialNode.IOR = "ior";
MaterialNode.TRANSMISSION = "transmission";
MaterialNode.THICKNESS = "thickness";
MaterialNode.ATTENUATION_DISTANCE = "attenuationDistance";
MaterialNode.ATTENUATION_COLOR = "attenuationColor";
MaterialNode.LINE_SCALE = "scale";
MaterialNode.LINE_DASH_SIZE = "dashSize";
MaterialNode.LINE_GAP_SIZE = "gapSize";
MaterialNode.LINE_WIDTH = "linewidth";
MaterialNode.LINE_DASH_OFFSET = "dashOffset";
MaterialNode.POINT_SIZE = "size";
MaterialNode.DISPERSION = "dispersion";
MaterialNode.RETROREFLECTIVITY = "retroreflectivity";
MaterialNode.LIGHT_MAP = "light";
MaterialNode.AO = "ao";
/**
* TSL object that represents alpha test of the current material.
*
* @tsl
* @type {Node<float>}
*/
var materialAlphaTest = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.ALPHA_TEST);
/**
* TSL object that represents the diffuse color of the current material.
* The value is composed via `color` * `map`.
*
* @tsl
* @type {Node<vec3>}
*/
var materialColor = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.COLOR);
/**
* TSL object that represents the shininess of the current material.
*
* @tsl
* @type {Node<float>}
*/
var materialShininess = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.SHININESS);
/**
* TSL object that represents the emissive color of the current material.
* The value is composed via `emissive` * `emissiveIntensity` * `emissiveMap`.
*
* @tsl
* @type {Node<vec3>}
*/
var materialEmissive = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.EMISSIVE);
/**
* TSL object that represents the opacity of the current material.
* The value is composed via `opacity` * `alphaMap`.
*
* @tsl
* @type {Node<float>}
*/
var materialOpacity = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.OPACITY);
/**
* TSL object that represents the specular of the current material.
*
* @tsl
* @type {Node<vec3>}
*/
var materialSpecular = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.SPECULAR);
/**
* TSL object that represents the specular intensity of the current material.
* The value is composed via `specularIntensity` * `specularIntensityMap.a`.
*
* @tsl
* @type {Node<float>}
*/
var materialSpecularIntensity = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.SPECULAR_INTENSITY);
/**
* TSL object that represents the specular color of the current material.
* The value is composed via `specularColor` * `specularColorMap.rgb`.
*
* @tsl
* @type {Node<vec3>}
*/
var materialSpecularColor = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.SPECULAR_COLOR);
/**
* TSL object that represents the specular strength of the current material.
* The value is composed via `specularMap.r`.
*
* @tsl
* @type {Node<float>}
*/
var materialSpecularStrength = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.SPECULAR_STRENGTH);
/**
* TSL object that represents the reflectivity of the current material.
*
* @tsl
* @type {Node<float>}
*/
var materialReflectivity = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.REFLECTIVITY);
/**
* TSL object that represents the roughness of the current material.
* The value is composed via `roughness` * `roughnessMap.g`.
*
* @tsl
* @type {Node<float>}
*/
var materialRoughness = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.ROUGHNESS);
/**
* TSL object that represents the diffuse roughness of the current material.
* The value is composed via `diffuseRoughness` * `diffuseRoughnessMap.r`.
*
* @tsl
* @type {Node<float>}
*/
var materialDiffuseRoughness = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.DIFFUSE_ROUGHNESS);
/**
* TSL object that represents the metalness of the current material.
* The value is composed via `metalness` * `metalnessMap.b`.
*
* @tsl
* @type {Node<float>}
*/
var materialMetalness = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.METALNESS);
/**
* TSL object that represents the normal of the current material in view space.
* The value will be either the normal perturbed by `normalMap` (scaled by `normalScale`),
* the normal perturbed by `bumpMap` (scaled by `bumpScale`) or `normalView`.
*
* @tsl
* @type {Node<vec3>}
*/
var materialNormal = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.NORMAL);
/**
* TSL object that represents the clearcoat of the current material.
* The value is composed via `clearcoat` * `clearcoatMap.r`
*
* @tsl
* @type {Node<float>}
*/
var materialClearcoat = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.CLEARCOAT);
/**
* TSL object that represents the clearcoat roughness of the current material.
* The value is composed via `clearcoatRoughness` * `clearcoatRoughnessMap.g`.
*
* @tsl
* @type {Node<float>}
*/
var materialClearcoatRoughness = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.CLEARCOAT_ROUGHNESS);
/**
* TSL object that represents the clearcoat normal of the current material.
* The value will be either the normal perturbed by `clearcoatNormalMap` (scaled by
* `clearcoatNormalScale`) or `normalView`.
*
* @tsl
* @type {Node<vec3>}
*/
var materialClearcoatNormal = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.CLEARCOAT_NORMAL);
/**
* TSL object that represents the rotation of the current sprite material.
*
* @tsl
* @type {Node<float>}
*/
var materialRotation = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.ROTATION);
/**
* TSL object that represents the sheen color of the current material.
* The value is composed via `sheen` * `sheenColor` * `sheenColorMap`.
*
* @tsl
* @type {Node<vec3>}
*/
var materialSheen = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.SHEEN);
/**
* TSL object that represents the sheen roughness of the current material.
* The value is composed via `sheenRoughness` * `sheenRoughnessMap.a`.
*
* @tsl
* @type {Node<float>}
*/
var materialSheenRoughness = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.SHEEN_ROUGHNESS);
/**
* TSL object that represents the anisotropy of the current material.
*
* @tsl
* @type {Node<vec2>}
*/
var materialAnisotropy = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.ANISOTROPY);
/**
* TSL object that represents the iridescence of the current material.
*
* @tsl
* @type {Node<float>}
*/
var materialIridescence = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.IRIDESCENCE);
/**
* TSL object that represents the iridescence IOR of the current material.
*
* @tsl
* @type {Node<float>}
*/
var materialIridescenceIOR = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.IRIDESCENCE_IOR);
/**
* TSL object that represents the iridescence thickness of the current material.
*
* @tsl
* @type {Node<float>}
*/
var materialIridescenceThickness = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.IRIDESCENCE_THICKNESS);
/**
* TSL object that represents the transmission of the current material.
* The value is composed via `transmission` * `transmissionMap.r`.
*
* @tsl
* @type {Node<float>}
*/
var materialTransmission = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.TRANSMISSION);
/**
* TSL object that represents the thickness of the current material.
* The value is composed via `thickness` * `thicknessMap.g`.
*
* @tsl
* @type {Node<float>}
*/
var materialThickness = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.THICKNESS);
/**
* TSL object that represents the IOR of the current material.
*
* @tsl
* @type {Node<float>}
*/
var materialIOR = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.IOR);
/**
* TSL object that represents the attenuation distance of the current material.
*
* @tsl
* @type {Node<float>}
*/
var materialAttenuationDistance = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.ATTENUATION_DISTANCE);
/**
* TSL object that represents the attenuation color of the current material.
*
* @tsl
* @type {Node<vec3>}
*/
var materialAttenuationColor = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.ATTENUATION_COLOR);
/**
* TSL object that represents the scale of the current dashed line material.
*
* @tsl
* @type {Node<float>}
*/
var materialLineScale = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.LINE_SCALE);
/**
* TSL object that represents the dash size of the current dashed line material.
*
* @tsl
* @type {Node<float>}
*/
var materialLineDashSize = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.LINE_DASH_SIZE);
/**
* TSL object that represents the gap size of the current dashed line material.
*
* @tsl
* @type {Node<float>}
*/
var materialLineGapSize = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.LINE_GAP_SIZE);
/**
* TSL object that represents the line width of the current line material.
*
* @tsl
* @type {Node<float>}
*/
var materialLineWidth = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.LINE_WIDTH);
/**
* TSL object that represents the dash offset of the current line material.
*
* @tsl
* @type {Node<float>}
*/
var materialLineDashOffset = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.LINE_DASH_OFFSET);
/**
* TSL object that represents the point size of the current points material.
*
* @tsl
* @type {Node<float>}
*/
var materialPointSize = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.POINT_SIZE);
/**
* TSL object that represents the dispersion of the current material.
*
* @tsl
* @type {Node<float>}
*/
var materialDispersion = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.DISPERSION);
/**
* TSL object that represents the retroreflective strength of the current material.
*
* @tsl
* @type {Node<float>}
*/
var materialRetroreflectivity = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.RETROREFLECTIVITY);
/**
* TSL object that represents the light map of the current material.
* The value is composed via `lightMapIntensity` * `lightMap.rgb`.
*
* @tsl
* @type {Node<vec3>}
*/
var materialLightMap = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.LIGHT_MAP);
/**
* TSL object that represents the ambient occlusion map of the current material.
* The value is composed via ( `aoMap.r` - 1 ) * `aoMapIntensity` + 1.
*
* @tsl
* @type {Node<float>}
*/
var materialAO = /*@__PURE__*/ nodeImmutable(MaterialNode, MaterialNode.AO);
/**
* TSL object that represents the anisotropy vector of the current material.
*
* @tsl
* @type {Node<vec2>}
*/
var materialAnisotropyVector = /*@__PURE__*/ uniform(new Vector2()).onReference(function(frame) {
	return frame.material;
}).onRenderUpdate(function({ material }) {
	this.value.set(material.anisotropy * Math.cos(material.anisotropyRotation), material.anisotropy * Math.sin(material.anisotropyRotation));
});
/**
* TSL object that represents the position in clip space after the model-view-projection transform of the current rendered object.
*
* @tsl
* @type {VaryingNode<vec4>}
*/
var modelViewProjection = /*@__PURE__*/ Fn((builder) => {
	return builder.context.setupModelViewProjection();
}, "vec4").once()().toVarying("v_modelViewProjection");
/**
* EventNode is a node that executes a callback during specific update phases.
*
* @augments Node
*/
var EventNode = class EventNode extends Node {
	static get type() {
		return "EventNode";
	}
	/**
	* Creates an EventNode.
	*
	* @param {string} eventType - The type of event
	* @param {Function} callback - The callback to execute on update.
	*/
	constructor(eventType, callback) {
		super("void");
		this.eventType = eventType;
		this.callback = callback;
		if (eventType === EventNode.OBJECT) this.updateType = NodeUpdateType.OBJECT;
		else if (eventType === EventNode.MATERIAL) this.updateType = NodeUpdateType.RENDER;
		else if (eventType === EventNode.FRAME) this.updateType = NodeUpdateType.FRAME;
		else if (eventType === EventNode.AFTER_OBJECT) this.updateAfterType = NodeUpdateType.OBJECT;
		else if (eventType === EventNode.BEFORE_OBJECT) this.updateBeforeType = NodeUpdateType.OBJECT;
		else if (eventType === EventNode.BEFORE_MATERIAL) this.updateBeforeType = NodeUpdateType.RENDER;
		else if (eventType === EventNode.BEFORE_FRAME) this.updateBeforeType = NodeUpdateType.FRAME;
	}
	isCacheable() {
		return false;
	}
	setup(builder) {
		const { eventType, callback } = this;
		if (eventType === EventNode.BEFORE_RENDER_PIPELINE) {
			const callbacks = builder.context.onBeforePipelineCallbacks;
			if (callbacks) callbacks.push(callback);
		} else if (eventType === EventNode.AFTER_RENDER_PIPELINE) {
			const callbacks = builder.context.onAfterPipelineCallbacks;
			if (callbacks) callbacks.push(callback);
		}
		return super.setup(builder);
	}
	update(frame) {
		this.callback(frame);
	}
	updateBefore(frame) {
		this.callback(frame);
	}
	updateAfter(frame) {
		this.callback(frame);
	}
};
EventNode.OBJECT = "object";
EventNode.MATERIAL = "material";
EventNode.FRAME = "frame";
EventNode.AFTER_OBJECT = "afterObject";
EventNode.BEFORE_OBJECT = "beforeObject";
EventNode.BEFORE_MATERIAL = "beforeMaterial";
EventNode.BEFORE_FRAME = "beforeFrame";
EventNode.BEFORE_RENDER_PIPELINE = "beforeRenderPipeline";
EventNode.AFTER_RENDER_PIPELINE = "afterRenderPipeline";
/**
* Helper to create an EventNode and add it to the stack.
*
* @param {string} type - The event type.
* @param {Function} callback - The callback function.
* @returns {EventNode}
*/
var createEvent = (type, callback) => new EventNode(type, callback).toStack();
/**
* Creates an event that triggers a function every time an object (Mesh|Sprite) is rendered.
*
* The event will be bound to the declared TSL function `Fn()`; it must be declared within a `Fn()` or the JS function call must be inherited from one.
*
* @param {Function} callback - The callback function.
* @returns {EventNode}
*/
var OnObjectUpdate = (callback) => createEvent(EventNode.OBJECT, callback);
/**
* Creates an event that triggers a function when the first object that uses the material is rendered.
*
* The event will be bound to the declared TSL function `Fn()`; it must be declared within a `Fn()` or the JS function call must be inherited from one.
*
* @param {Function} callback - The callback function.
* @returns {EventNode}
*/
var OnMaterialUpdate = (callback) => createEvent(EventNode.MATERIAL, callback);
/**
* Creates an event that triggers a function every frame.
*
* The event will be bound to the declared TSL function `Fn()`; it must be declared within a `Fn()` or the JS function call must be inherited from one.
*
* @param {Function} callback - The callback function.
* @returns {EventNode}
*/
var OnFrameUpdate = (callback) => createEvent(EventNode.FRAME, callback);
/**
* Creates an event that triggers a function every time an object (Mesh|Sprite) has been rendered.
*
* The event will be bound to the declared TSL function `Fn()`; it must be declared within a `Fn()` or the JS function call must be inherited from one.
*
* @param {Function} callback - The callback function.
* @returns {EventNode}
*/
var OnAfterObjectUpdate = (callback) => createEvent(EventNode.AFTER_OBJECT, callback);
/**
* Creates an event that triggers a function before an object (Mesh|Sprite) is updated.
*
* The event will be bound to the declared TSL function `Fn()`; it must be declared within a `Fn()` or the JS function call must be inherited from one.
*
* @param {Function} callback - The callback function.
* @returns {EventNode}
*/
var OnBeforeObjectUpdate = (callback) => createEvent(EventNode.BEFORE_OBJECT, callback);
/**
* Creates an event that triggers a function before the material is updated.
*
* The event will be bound to the declared TSL function `Fn()`; it must be declared within a `Fn()` or the JS function call must be inherited from one.
*
* @param {Function} callback - The callback function.
* @returns {EventNode}
*/
var OnBeforeMaterialUpdate = (callback) => createEvent(EventNode.BEFORE_MATERIAL, callback);
/**
* Creates an event that triggers a function before every frame.
*
* The event will be bound to the declared TSL function `Fn()`; it must be declared within a `Fn()` or the JS function call must be inherited from one.
*
* @param {Function} callback - The callback function.
* @returns {EventNode}
*/
var OnBeforeFrameUpdate = (callback) => createEvent(EventNode.BEFORE_FRAME, callback);
/**
* Creates an event that triggers a function before the render pipeline is rendered.
*
* The node must be part of a node chain that is used as the output of a `RenderPipeline`,
* otherwise the event is ignored.
*
* @param {Function} callback - The callback function.
* @returns {EventNode}
*/
var OnBeforeRenderPipeline = (callback) => createEvent(EventNode.BEFORE_RENDER_PIPELINE, callback);
/**
* Creates an event that triggers a function after the render pipeline is rendered.
*
* The node must be part of a node chain that is used as the output of a `RenderPipeline`,
* otherwise the event is ignored.
*
* @param {Function} callback - The callback function.
* @returns {EventNode}
*/
var OnAfterRenderPipeline = (callback) => createEvent(EventNode.AFTER_RENDER_PIPELINE, callback);
/**
* This node is used in context of compute shaders and allows to define a
* storage buffer for data. A typical workflow is to create instances of
* this node with the convenience functions `attributeArray()` or `instancedArray()`,
* setup up a compute shader that writes into the buffers and then convert
* the storage buffers to attribute nodes for rendering.
*
* ```js
* const positionBuffer = instancedArray( particleCount, 'vec3' ); // the storage buffer node
*
* const computeInit = Fn( () => { // the compute shader
*
* 	const position = positionBuffer.element( instanceIndex );
*
* 	// compute position data
*
* 	position.x = 1;
* 	position.y = 1;
* 	position.z = 1;
*
* } )().compute( particleCount );
*
* const particleMaterial = new THREE.SpriteNodeMaterial();
* particleMaterial.positionNode = positionBuffer.toAttribute();
*
* renderer.computeAsync( computeInit );
*
* ```
*
* @augments BufferNode
*/
var StorageBufferNode = class extends BufferNode {
	static get type() {
		return "StorageBufferNode";
	}
	/**
	* Constructs a new storage buffer node.
	*
	* @param {StorageBufferAttribute|StorageInstancedBufferAttribute|BufferAttribute} value - The buffer data.
	* @param {?(string|Struct)} [bufferType=null] - The buffer type (e.g. `'vec3'`).
	*/
	constructor(value, bufferType = null) {
		let nodeType, structTypeNode = null;
		if (bufferType && bufferType.isStructTypeNode) {
			nodeType = "struct";
			structTypeNode = bufferType;
		} else if (bufferType === null && (value.isStorageBufferAttribute || value.isStorageInstancedBufferAttribute)) nodeType = getTypeFromLength(value.itemSize);
		else nodeType = bufferType;
		super(value, nodeType);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isStorageBufferNode = true;
		/**
		* The buffer struct type.
		*
		* @type {?StructTypeNode}
		* @default null
		*/
		this.structTypeNode = structTypeNode;
		/**
		* The access type of the texture node.
		*
		* @type {string}
		* @default 'readWrite'
		*/
		this.access = NodeAccess.READ_WRITE;
		/**
		* Whether the node is atomic or not.
		*
		* @type {boolean}
		* @default false
		*/
		this.isAtomic = false;
		/**
		* Whether the node represents a PBO or not.
		* Only relevant for WebGL.
		*
		* @type {boolean}
		* @default false
		*/
		this.isPBO = false;
		/**
		* A reference to the internal buffer attribute node.
		*
		* @private
		* @type {?BufferAttributeNode}
		* @default null
		*/
		this._attribute = null;
		/**
		* A reference to the internal varying node.
		*
		* @private
		* @type {?VaryingNode}
		* @default null
		*/
		this._varying = null;
		/**
		* `StorageBufferNode` sets this property to `true` by default.
		*
		* @type {boolean}
		* @default true
		*/
		this.global = true;
		if (value.isStorageBufferAttribute !== true && value.isStorageInstancedBufferAttribute !== true) {
			if (value.isInstancedBufferAttribute) value.isStorageInstancedBufferAttribute = true;
			else value.isStorageBufferAttribute = true;
		}
	}
	/**
	* Overwrites the default implementation to return a fixed value `'indirectStorageBuffer'` or `'storageBuffer'`.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType() {
		return this.value.isIndirectStorageBufferAttribute ? "indirectStorageBuffer" : "storageBuffer";
	}
	/**
	* Defines whether this node is a PBO or not. Only relevant for WebGL.
	*
	* @param {boolean} value - The value so set.
	* @return {StorageBufferNode} A reference to this node.
	*/
	setPBO(value) {
		this.isPBO = value;
		return this;
	}
	/**
	* Returns the `isPBO` value.
	*
	* @return {boolean} Whether the node represents a PBO or not.
	*/
	getPBO() {
		return this.isPBO;
	}
	/**
	* Defines the node access.
	*
	* @param {string} value - The node access.
	* @return {StorageBufferNode} A reference to this node.
	*/
	setAccess(value) {
		this.access = value;
		return this;
	}
	/**
	* Convenience method for configuring a read-only node access.
	*
	* @return {StorageBufferNode} A reference to this node.
	*/
	toReadOnly() {
		return this.setAccess(NodeAccess.READ_ONLY);
	}
	/**
	* Defines whether the node is atomic or not.
	*
	* @param {boolean} value - The atomic flag.
	* @return {StorageBufferNode} A reference to this node.
	*/
	setAtomic(value) {
		this.isAtomic = value;
		return this;
	}
	/**
	* Convenience method for making this node atomic.
	*
	* @return {StorageBufferNode} A reference to this node.
	*/
	toAtomic() {
		return this.setAtomic(true);
	}
	/**
	* Returns attribute data for this storage buffer node.
	*
	* @return {{attribute: BufferAttributeNode, varying: VaryingNode}} The attribute data.
	*/
	getAttributeData() {
		if (this._attribute === null) {
			this._attribute = bufferAttribute(this.value);
			this._varying = varying(this._attribute);
		}
		return {
			attribute: this._attribute,
			varying: this._varying
		};
	}
	/**
	* This method is overwritten since the node type is inferred from the struct type if present.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		if (this.structTypeNode !== null) return this.structTypeNode.getNodeType(builder);
		return super.generateNodeType(builder);
	}
	/**
	* Returns the type of a member of the struct.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} name - The name of the member.
	* @return {string} The type of the member.
	*/
	getMemberType(builder, name) {
		if (this.structTypeNode !== null) return this.structTypeNode.getMemberType(builder, name);
		return "void";
	}
	/**
	* Generates the code snippet of the storage buffer node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The generated code snippet.
	*/
	generate(builder) {
		if (this.structTypeNode !== null) this.structTypeNode.build(builder);
		if (builder.isAvailable("storageBuffer") || builder.isAvailable("indirectStorageBuffer")) return super.generate(builder);
		const { attribute, varying } = this.getAttributeData();
		const output = varying.build(builder);
		builder.registerTransform(output, attribute);
		return builder.format(output, attribute.getNodeType(builder), this.getNodeType(builder));
	}
};
/**
* TSL function for creating a storage buffer node.
*
* @tsl
* @function
* @param {StorageBufferAttribute|StorageInstancedBufferAttribute|BufferAttribute} value - The buffer data.
* @param {?(string|Struct)} [type=null] - The buffer type (e.g. `'vec3'`).
* @returns {StorageBufferNode}
*/
var storage = (value, type = null) => new StorageBufferNode(value, type);
var _columns = /*@__PURE__*/ new WeakMap();
/**
* Returns a column of the given buffer attribute, like a column of the matrices of an
* instanced mesh. The column views the attribute itself, so both share the same GPU buffer.
*
* @private
* @param {BufferAttribute} attribute - The buffer attribute.
* @param {string} type - The type of the column (e.g. `'vec4'`).
* @param {number} offset - The offset of the column.
* @return {InterleavedBufferAttribute} The column.
*/
function getAttributeColumn(attribute, type, offset) {
	let columns = _columns.get(attribute);
	if (columns === void 0) {
		columns = [];
		_columns.set(attribute, columns);
	}
	return columns[offset] || (columns[offset] = new InterleavedBufferAttribute(attribute, getLengthFromType(type), offset));
}
/**
* A buffer attribute node that binds the attribute of the rendered object
* referred to by a {@link ReferenceAttributeNode}.
*
* @private
* @augments BufferAttributeNode
*/
var ReferenceBufferAttributeNode = class extends BufferAttributeNode {
	static get type() {
		return "ReferenceBufferAttributeNode";
	}
	/**
	* Constructs a new reference buffer attribute node.
	*
	* @param {ReferenceAttributeNode} referenceNode - The reference attribute node.
	* @param {string} bufferType - The buffer type (e.g. `'vec3'`).
	* @param {number} [bufferStride=0] - The buffer stride, when binding a column of the attribute.
	* @param {number} [bufferOffset=0] - The buffer offset, when binding a column of the attribute.
	*/
	constructor(referenceNode, bufferType, bufferStride = 0, bufferOffset = 0) {
		super(null, bufferType, bufferStride, bufferOffset);
		/**
		* The reference attribute node.
		*
		* @type {ReferenceAttributeNode}
		*/
		this.referenceNode = referenceNode;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isReferenceBufferAttributeNode = true;
	}
	/**
	* Overwritten since the node has no attribute data of its own.
	*
	* @return {number} The hash.
	*/
	getHash() {
		return this.id;
	}
	/**
	* Returns the referred attribute of the given object, or its column.
	*
	* @param {Object3D} object - The rendered object.
	* @return {?(BufferAttribute|InterleavedBufferAttribute)} The buffer attribute.
	*/
	getObjectAttribute(object) {
		const attribute = this.referenceNode.getAttribute(object);
		if (!attribute || this.bufferStride === 0) return attribute;
		return getAttributeColumn(attribute, this.bufferType, this.bufferOffset);
	}
	/**
	* The attribute of the object the program is built for defines the layout.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	setup(builder) {
		this.attribute = this.getObjectAttribute(builder.object);
	}
};
/**
* This node binds a buffer attribute that is a property of the rendered object, like the
* matrices of an instanced mesh. Unlike {@link BufferAttributeNode}, the attribute isn't part
* of the program: each object binds its own attribute, so objects can share a program.
* ```js
* const matrix = referenceAttribute( 'instanceMatrix', 'mat4' );
* const color = referenceAttribute( 'instanceColor' );
* ```
* Matrices are bound as columns. Storage buffer attributes are bound as storage buffers.
*
* @augments Node
*/
var ReferenceAttributeNode = class extends Node {
	static get type() {
		return "ReferenceAttributeNode";
	}
	/**
	* Constructs a new reference attribute node.
	*
	* @param {string} property - The name of the property the node refers to.
	* @param {?string} [nodeType=null] - The node type. Inferred from the attribute if not set.
	* @param {?Object} [object=null] - The object the property belongs to. The rendered object if not set.
	*/
	constructor(property, nodeType = null, object = null) {
		super(nodeType);
		/**
		* The name of the property the node refers to.
		*
		* @type {string}
		*/
		this.property = property;
		/**
		* The property name might have dots so nested properties can be referred.
		* The hierarchy of the names is stored inside this array.
		*
		* @type {Array<string>}
		*/
		this.properties = property.split(".");
		/**
		* The object the property belongs to. If `null`, the rendered object is used.
		*
		* @type {?Object}
		* @default null
		*/
		this.object = object;
	}
	/**
	* Returns the value of the referred property of the given object.
	*
	* @param {Object} object - The object.
	* @return {?(BufferAttribute|InterleavedBufferAttribute)} The value of the referred property.
	*/
	getValueFromReference(object) {
		let value = object;
		for (const property of this.properties) {
			if (value === void 0 || value === null) break;
			value = value[property];
		}
		return value;
	}
	/**
	* Returns the attribute the node binds when rendering the given object.
	*
	* @param {Object3D} object - The rendered object.
	* @return {?(BufferAttribute|InterleavedBufferAttribute)} The buffer attribute.
	*/
	getAttribute(object) {
		return this.getValueFromReference(this.object !== null ? this.object : object);
	}
	/**
	* Returns the node type, inferred from the attribute if not set.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		if (this.nodeType !== null) return this.nodeType;
		const attribute = this.getAttribute(builder.object);
		return attribute ? builder.getTypeFromAttribute(attribute) : "float";
	}
	/**
	* Sets up the attribute nodes.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node} The attribute node.
	*/
	setup(builder) {
		const attribute = this.getAttribute(builder.object);
		if (!attribute) throw new Error(`THREE.ReferenceAttributeNode: Attribute "${this.property}" not found.`);
		const type = this.getNodeType(builder);
		if (attribute.isStorageBufferAttribute === true || attribute.isStorageInstancedBufferAttribute === true) {
			const index = attribute.isStorageInstancedBufferAttribute === true ? instanceIndex : vertexIndex;
			return storage(attribute, type).onObjectUpdate(({ object }) => this.getAttribute(object)).element(index);
		}
		if (type === "mat4") return mat4(...[
			0,
			4,
			8,
			12
		].map((offset) => new ReferenceBufferAttributeNode(this, "vec4", 16, offset)));
		else if (type === "mat3") return mat3(...[
			0,
			3,
			6
		].map((offset) => new ReferenceBufferAttributeNode(this, "vec3", 9, offset)));
		return new ReferenceBufferAttributeNode(this, type);
	}
};
/**
* TSL function for creating a reference attribute node.
*
* @tsl
* @function
* @param {string} name - The name of the property the node refers to.
* @param {?string} [type=null] - The node type. Inferred from the attribute if not set.
* @param {?Object} [object=null] - The object the property belongs to. The rendered object if not set.
* @returns {ReferenceAttributeNode}
*/
var referenceAttribute = (name, type = null, object = null) => new ReferenceAttributeNode(name, type, object);
var _previousInstanceMatrices = /*@__PURE__*/ new WeakMap();
var _previousMatrices = /*@__PURE__*/ new WeakMap();
var MAX_VERTEX_BUFFERS = 8;
/**
* Creates the appropriate node for instanced matrix transformations.
* Depending on buffer limits and storage capability, returns either a storage, buffer, or instanced interleaved attribute node.
*
* @param {NodeBuilder} builder - The current node builder.
* @param {InstancedBufferAttribute|StorageInstancedBufferAttribute} instanceMatrix - The matrix buffer attribute.
* @returns {Node} The matrix node.
*/
function createInstanceMatrixNode(builder, instanceMatrix) {
	let instanceMatrixNode;
	const matrixCount = Math.max(instanceMatrix.count, 1);
	if (instanceMatrix.isStorageInstancedBufferAttribute === true) instanceMatrixNode = storage(instanceMatrix, "mat4").element(instanceIndex);
	else if (matrixCount * 16 * 4 <= builder.getUniformBufferLimit()) instanceMatrixNode = buffer(instanceMatrix.array, "mat4", matrixCount).element(instanceIndex);
	else {
		const bufferFn = instanceMatrix.usage === 35048 ? instancedDynamicBufferAttribute : instancedBufferAttribute;
		instanceMatrixNode = mat4(...[
			0,
			4,
			8,
			12
		].map((offset) => bufferFn(new InterleavedBufferAttribute(instanceMatrix, 4, offset))));
	}
	return instanceMatrixNode;
}
/**
* Retrieves or initializes the previous frame instance matrix node for motion vectors.
* Uses a WeakMap to cache previous frame instance matrices and their TSL nodes.
*
* @param {InstancedMesh} instancedMesh - The instanced mesh object.
* @param {InstancedBufferAttribute|StorageInstancedBufferAttribute} instanceMatrix - The current matrix buffer attribute.
* @param {NodeBuilder} builder - The current node builder.
* @returns {Node} The previous frame instance matrix node.
*/
function getPreviousInstance(instancedMesh, instanceMatrix, builder) {
	let data = _previousInstanceMatrices.get(instancedMesh);
	if (data === void 0) {
		const previousInstanceMatrix = instanceMatrix.clone();
		data = {
			previousInstanceMatrix,
			node: createInstanceMatrixNode(builder, previousInstanceMatrix)
		};
		_previousInstanceMatrices.set(instancedMesh, data);
		instancedMesh.addEventListener("dispose", onPreviousInstanceDispose);
	}
	return data.node;
}
/**
* Frees the GPU buffer of the previous frame instance matrices when the mesh is disposed.
* The matrices are kept since the node refers to them, rendering the mesh again re-creates the buffer.
*
* @param {Object} event - The dispose event.
*/
function onPreviousInstanceDispose({ target: object }) {
	_previousInstanceMatrices.get(object).previousInstanceMatrix.dispose();
}
/**
* Returns the instance matrices of the previous frame of the given mesh, for motion vectors.
*
* @param {InstancedMesh} object - The instanced mesh.
* @returns {InstancedBufferAttribute} The matrices of the previous frame.
*/
function getPreviousMatrix(object) {
	const matrices = object.instanceMatrix;
	let previous = _previousMatrices.get(object);
	if (previous === void 0 || previous.count !== matrices.count) {
		if (previous === void 0) object.addEventListener("dispose", onPreviousMatrixDispose);
		else previous.dispose();
		previous = matrices.clone();
		_previousMatrices.set(object, previous);
	}
	return previous;
}
/**
* Disposes the instance matrices of the previous frame when the mesh is disposed.
*
* @param {Object} event - The dispose event.
*/
function onPreviousMatrixDispose({ target: object }) {
	object.removeEventListener("dispose", onPreviousMatrixDispose);
	_previousMatrices.get(object).dispose();
	_previousMatrices.delete(object);
}
/**
* Binds the instance matrices of the previous frame of the rendered mesh.
*
* @private
* @augments ReferenceAttributeNode
*/
var PreviousInstanceMatrixNode = class extends ReferenceAttributeNode {
	static get type() {
		return "PreviousInstanceMatrixNode";
	}
	/**
	* Constructs a new previous instance matrix node.
	*/
	constructor() {
		super("previousInstanceMatrix", "mat4");
	}
	/**
	* Returns the instance matrices of the previous frame of the given mesh.
	*
	* @param {InstancedMesh} object - The instanced mesh.
	* @return {InstancedBufferAttribute} The matrices of the previous frame.
	*/
	getValueFromReference(object) {
		return getPreviousMatrix(object);
	}
};
/**
* Returns `true` if the build can bind the instance data of the rendered mesh, so it can
* be shared between instanced meshes.
*
* @param {InstancedMesh} object - The instanced mesh.
* @param {NodeBuilder} builder - The current node builder.
* @returns {boolean} Whether the build can bind the instance data of the rendered mesh.
*/
function canReferenceInstanceData(object, builder) {
	if (builder.renderer.isRenderer !== true) return false;
	const instanceBuffers = 1 + (object.instanceColor !== null ? 1 : 0) + (builder.needsPreviousData() ? 1 : 0);
	return Object.keys(object.geometry.attributes).length + instanceBuffers <= MAX_VERTEX_BUFFERS;
}
/**
* Transforms the position, the previous position, the normal and the tangent with the given instance matrices.
*
* @param {NodeBuilder} builder - The current node builder.
* @param {Node<mat4>} instanceMatrixNode - The instance matrix.
* @param {?Node<mat4>} previousMatrixNode - The instance matrix of the previous frame, if motion vectors are needed.
*/
function transformInstance(builder, instanceMatrixNode, previousMatrixNode) {
	const instancePosition = instanceMatrixNode.mul(positionLocal).xyz;
	positionLocal.assign(instancePosition);
	if (previousMatrixNode !== null) positionPrevious.assign(previousMatrixNode.mul(positionPrevious).xyz);
	if (builder.hasGeometryAttribute("normal")) {
		const instanceNormal = transformNormal(normalLocal, instanceMatrixNode);
		normalLocal.assign(instanceNormal);
	}
	if (builder.hasGeometryAttribute("tangent")) {
		const instanceTangent = mat3(instanceMatrixNode).mul(tangentLocal);
		tangentLocal.assign(instanceTangent);
	}
}
/**
* TSL object representing a varying property for the instanced color vector.
*
* @type {VaryingNode<vec3>}
*/
var instanceColor = /*@__PURE__*/ varyingProperty("vec3", "vInstanceColor");
/**
* TSL function representing the standard instancing vertex shader setup.
* Transforms positionLocal, normalLocal and tangentLocal, and assigns varying color in-place.
*
* @tsl
* @function
* @param {InstancedBufferAttribute|StorageInstancedBufferAttribute} matrices - The instanced transformation matrices.
* @param {?InstancedBufferAttribute|StorageInstancedBufferAttribute} [colors=null] - The optional instanced colors.
*/
var instance = /*@__PURE__*/ Fn(([matrices, colors = null], builder) => {
	const isStorageColor = colors && colors.isStorageInstancedBufferAttribute === true;
	const instanceMatrixNode = createInstanceMatrixNode(builder, matrices);
	let instanceColorNode = null;
	if (colors) {
		if (isStorageColor) instanceColorNode = storage(colors, "vec3").element(instanceIndex);
		else instanceColorNode = vec3((colors.usage === 35048 ? instancedDynamicBufferAttribute : instancedBufferAttribute)(colors));
	}
	let previousInstanceMatrixNode = null;
	if (builder.needsPreviousData()) {
		const instancedMesh = builder.object;
		OnAfterObjectUpdate(({ object }) => {
			const { previousInstanceMatrix } = _previousInstanceMatrices.get(object);
			previousInstanceMatrix.array.set(matrices.array);
			previousInstanceMatrix.version = matrices.version;
		});
		previousInstanceMatrixNode = getPreviousInstance(instancedMesh, matrices, builder);
	}
	transformInstance(builder, instanceMatrixNode, previousInstanceMatrixNode);
	if (instanceColorNode !== null) instanceColor.assign(instanceColorNode);
}, "void");
/**
* TSL wrapper for applying instanced mesh rendering setup.
*
* The instance data of the rendered mesh are bound per object via {@link ReferenceAttributeNode},
* so instanced meshes share builds.
*
* @tsl
* @function
* @param {InstancedMesh} instancedMesh - The instanced mesh.
*/
var instancedMesh = /*@__PURE__*/ Fn(([instancedMesh], builder) => {
	if (canReferenceInstanceData(instancedMesh, builder)) {
		let previousInstanceMatrixNode = null;
		if (builder.needsPreviousData()) {
			OnAfterObjectUpdate(({ object }) => {
				const previous = getPreviousMatrix(object);
				previous.array.set(object.instanceMatrix.array);
				previous.version = object.instanceMatrix.version;
			});
			previousInstanceMatrixNode = new PreviousInstanceMatrixNode();
		}
		transformInstance(builder, referenceAttribute("instanceMatrix", "mat4"), previousInstanceMatrixNode);
		if (instancedMesh.instanceColor !== null) instanceColor.assign(referenceAttribute("instanceColor", "vec3"));
	} else {
		builder.objectSpecific = true;
		instance(instancedMesh.instanceMatrix, instancedMesh.instanceColor);
	}
}, "void");
/**
* TSL function that retrieves the batching color for a given instance ID from a colors texture.
*
* @param {Node<texture>} colorsTexture - The colors texture.
* @param {Node<int>} id - The instance or batch ID.
* @returns {Node<vec4>} The retrieved color.
*/
var getBatchingColor = /*@__PURE__*/ Fn(([colorsTexture, id]) => {
	const size = int(textureSize(textureLoad(colorsTexture), 0).x).toConst();
	const j = int(id);
	return textureLoad(colorsTexture, ivec2(j.mod(size).toConst(), j.div(size).toConst()));
});
/**
* TSL function that retrieves the indirect index for a given batch ID.
*
* @param {TextureNode} indirectTextureNode - The indirect texture node.
* @param {Node<int>} id - The draw or instance ID.
* @returns {Node<uint>} The indirect index.
*/
var getIndirectIndex = /*@__PURE__*/ Fn(([indirectTextureNode, id]) => {
	const size = int(textureSize(indirectTextureNode, 0).x).toConst();
	return textureLoad(indirectTextureNode, ivec2(int(id).mod(size).toConst(), int(id).div(size).toConst())).x;
});
/**
* Creates the node that reads a batching matrix from the given matrices texture.
*
* @param {TextureNode} matricesTexture - The matrices texture node.
* @param {Node<uint>} id - The indirect instance ID.
* @returns {Node<mat4>} The matrix node.
*/
function createBatchingMatrixNode(matricesTexture, id) {
	const size = int(textureSize(textureLoad(matricesTexture), 0).x).toConst();
	const j = float(id).mul(4).toInt().toConst();
	const x = j.mod(size).toConst();
	const y = j.div(size).toConst();
	return mat4(textureLoad(matricesTexture, ivec2(x, y)), textureLoad(matricesTexture, ivec2(x.add(1), y)), textureLoad(matricesTexture, ivec2(x.add(2), y)), textureLoad(matricesTexture, ivec2(x.add(3), y)));
}
/**
* Returns the batching matrices texture of the previous frame for motion vectors.
* It is created on first use and again after the batched mesh released it.
*
* @param {BatchedMesh} batchMesh - The batched mesh.
* @returns {DataTexture} The previous frame matrices texture.
*/
function getPreviousMatricesTexture(batchMesh) {
	let previousMatricesTexture = batchMesh._previousMatricesTexture;
	if (previousMatricesTexture === null) {
		const { image, format, type, version } = batchMesh._matricesTexture;
		previousMatricesTexture = new DataTexture(image.data.slice(), image.width, image.height, format, type);
		previousMatricesTexture.version = version;
		batchMesh._previousMatricesTexture = previousMatricesTexture;
	}
	return previousMatricesTexture;
}
/**
* Returns the indirect texture for the given call depth of the renderer. With the WebGPU backend,
* nested renders write their draw order into their own texture since the draws of the outer render
* are executed when its pass is submitted.
*
* @param {BatchedMesh} batchMesh - The batched mesh.
* @param {number} callDepth - The call depth of the renderer.
* @returns {DataTexture} The indirect texture.
*/
function getIndirectTexture(batchMesh, callDepth) {
	if (batchMesh.perObjectFrustumCulled === false && batchMesh.sortObjects === false) return batchMesh._indirectTexture;
	return batchMesh._getIndirectTexture(callDepth);
}
/**
* TSL object representing a varying property for the batching color vector.
*
* @type {VaryingNode<vec4>}
*/
var batchColor = /*@__PURE__*/ varyingProperty("vec4", "vBatchColor");
/**
* TSL object representing a varying property for the batch indirect index (instance ID).
*
* @type {VaryingNode<uint>}
*/
var batchIndirectIndex = /*@__PURE__*/ varyingProperty("uint", "vBatchIndirectId");
/**
* TSL function representing the vertex shader batching setup.
* Applies the batch transformation matrix to positionLocal, normalLocal, and tangentLocal.
* Also assigns the batch color if a color texture is present.
*
* @tsl
* @function
* @param {BatchedMesh} batchMesh - The batched mesh.
*/
var batch = /*@__PURE__*/ Fn(([batchMesh], builder) => {
	const batchingIdNode = builder.getDrawIndex() === null ? instanceIndex : drawIndex;
	const indirectTextureNode = textureLoad(batchMesh._indirectTexture);
	const indirectId = getIndirectIndex(indirectTextureNode, int(batchingIdNode));
	batchIndirectIndex.assign(indirectId);
	const batchingMatrix = createBatchingMatrixNode(textureLoad(batchMesh._matricesTexture).onObjectUpdate(({ object }) => object._matricesTexture), indirectId);
	const colorsTexture = batchMesh._colorsTexture;
	if (colorsTexture !== null) {
		const color = getBatchingColor(textureLoad(colorsTexture).onObjectUpdate(({ object }) => object._colorsTexture), indirectId);
		batchColor.assign(color);
	}
	const bm = mat3(batchingMatrix);
	positionLocal.assign(batchingMatrix.mul(positionLocal));
	if (builder.needsPreviousData()) {
		OnAfterObjectUpdate(({ object }) => {
			const previousMatricesTexture = getPreviousMatricesTexture(object);
			const matricesTexture = object._matricesTexture;
			if (previousMatricesTexture.version !== matricesTexture.version) {
				previousMatricesTexture.image.data.set(matricesTexture.image.data);
				previousMatricesTexture.version = matricesTexture.version;
			}
		});
		const previousBatchingMatrixNode = createBatchingMatrixNode(textureLoad(getPreviousMatricesTexture(batchMesh)).onObjectUpdate(({ object }) => getPreviousMatricesTexture(object)), indirectId);
		positionPrevious.assign(previousBatchingMatrixNode.mul(positionPrevious).xyz);
	}
	const transformedNormal = normalLocal.div(vec3(bm[0].dot(bm[0]), bm[1].dot(bm[1]), bm[2].dot(bm[2])));
	const batchingNormal = bm.mul(transformedNormal).xyz;
	normalLocal.assign(batchingNormal);
	if (builder.hasGeometryAttribute("tangent")) tangentLocal.assign(bm.mul(tangentLocal));
	const drawFormat = builder.renderer.backend.isWebGPUBackend === true ? "merged" : "multiDraw";
	OnObjectUpdate(({ object, camera, material, renderer }) => {
		const indirectTexture = drawFormat === "merged" ? getIndirectTexture(object, renderer._callDepth) : object._indirectTexture;
		indirectTextureNode.value = indirectTexture;
		object._updateDrawParameters(camera, object.geometry, material, drawFormat, indirectTexture);
	});
}, "void");
var _skeletonsUpdated = /*@__PURE__*/ new WeakMap();
var _bindMatrices = /*@__PURE__*/ new WeakMap();
/**
* Creates an accessor for bone matrices stored in a bone texture.
*
* @param {TextureNode} boneTexture - The bone texture node.
* @returns {Object} An accessor with the same `element()` interface as a buffer node.
*/
function getBoneTextureMatrices(boneTexture) {
	return { element: (i) => {
		const size = int(textureSize(boneTexture).x).toConst();
		const j = int(i).mul(4).toConst();
		const y = j.div(size).toConst();
		const x = j.sub(y.mul(size)).toConst();
		return mat4(boneTexture.load(ivec2(x, y)), boneTexture.load(ivec2(x.add(1), y)), boneTexture.load(ivec2(x.add(2), y)), boneTexture.load(ivec2(x.add(3), y)));
	} };
}
/**
* Creates the bone matrices node. The matrices live in the skeleton's bone texture,
* which is shared by every mesh and render pass using the skeleton and uploaded once
* per frame.
*
* @param {Skeleton} skeleton - The skeleton.
* @returns {Object} The bone matrices node.
*/
function getBoneMatricesNode(skeleton) {
	if (skeleton.boneTexture === null) skeleton.computeBoneTexture();
	const boneTexture = texture(skeleton.boneTexture);
	OnObjectUpdate(({ object }) => {
		const skeleton = object.skeleton;
		if (skeleton.boneTexture === null) skeleton.computeBoneTexture();
		boneTexture.value = skeleton.boneTexture;
	});
	return getBoneTextureMatrices(boneTexture);
}
/**
* Computes the skinned position by applying bone matrices based on weights.
*
* @param {Node} boneMatrices - The bone matrices buffer or storage node.
* @param {Node<vec3>} position - The vertex position to transform.
* @param {Node<mat4>} bindMatrix - The bind matrix node.
* @param {Node<mat4>} bindMatrixInverse - The inverse bind matrix node.
* @param {Node<uvec4>} skinIndex - The skin index attribute.
* @param {Node<vec4>} skinWeight - The skin weight attribute.
* @returns {Node<vec3>} The skinned position.
*/
function getSkinnedPosition(boneMatrices, position, bindMatrix, bindMatrixInverse, skinIndex, skinWeight) {
	const boneMatX = boneMatrices.element(skinIndex.x);
	const boneMatY = boneMatrices.element(skinIndex.y);
	const boneMatZ = boneMatrices.element(skinIndex.z);
	const boneMatW = boneMatrices.element(skinIndex.w);
	const skinVertex = bindMatrix.mul(position);
	const skinned = add(boneMatX.mul(skinWeight.x).mul(skinVertex), boneMatY.mul(skinWeight.y).mul(skinVertex), boneMatZ.mul(skinWeight.z).mul(skinVertex), boneMatW.mul(skinWeight.w).mul(skinVertex));
	return bindMatrixInverse.mul(skinned).xyz;
}
/**
* Computes the skinned normal and tangent vectors by applying bone matrices based on weights.
*
* @param {Node} boneMatrices - The bone matrices buffer or storage node.
* @param {Node<vec3>} normal - The normal vector in local space.
* @param {Node<vec3>} tangent - The tangent vector in local space.
* @param {Node<mat4>} bindMatrix - The bind matrix node.
* @param {Node<mat4>} bindMatrixInverse - The inverse bind matrix node.
* @param {Node<uvec4>} skinIndex - The skin index attribute.
* @param {Node<vec4>} skinWeight - The skin weight attribute.
* @returns {{skinNormal: Node<vec3>, skinTangent: Node<vec3>}} The skinned normal and tangent.
*/
function getSkinnedNormalAndTangent(boneMatrices, normal, tangent, bindMatrix, bindMatrixInverse, skinIndex, skinWeight) {
	const boneMatX = boneMatrices.element(skinIndex.x);
	const boneMatY = boneMatrices.element(skinIndex.y);
	const boneMatZ = boneMatrices.element(skinIndex.z);
	const boneMatW = boneMatrices.element(skinIndex.w);
	let skinMatrix = add(skinWeight.x.mul(boneMatX), skinWeight.y.mul(boneMatY), skinWeight.z.mul(boneMatZ), skinWeight.w.mul(boneMatW));
	skinMatrix = bindMatrixInverse.mul(skinMatrix).mul(bindMatrix);
	const skinMatrix3 = mat3(skinMatrix);
	return {
		skinNormal: skinMatrix3.mul(normal),
		skinTangent: skinMatrix3.mul(tangent)
	};
}
/**
* Creates the bone data of the previous frame if they do not exist yet.
*
* @param {Skeleton} skeleton - The skeleton.
*/
function setupPreviousBoneData(skeleton) {
	if (skeleton.previousBoneMatrices === null) {
		skeleton.update();
		skeleton.previousBoneMatrices = new Float32Array(skeleton.boneMatrices);
	}
	if (skeleton.previousBoneTexture === null && skeleton.boneTexture !== null) {
		const { width, height } = skeleton.boneTexture.image;
		skeleton.previousBoneTexture = new DataTexture(skeleton.previousBoneMatrices, width, height, RGBAFormat, FloatType);
		skeleton.previousBoneTexture.needsUpdate = true;
	}
}
/**
* Creates the bone matrices node of the previous frame.
*
* @param {Skeleton} skeleton - The skeleton.
* @returns {Object} The previous bone matrices node.
*/
function getPreviousBoneMatricesNode(skeleton) {
	setupPreviousBoneData(skeleton);
	const previousBoneTexture = texture(skeleton.previousBoneTexture);
	OnObjectUpdate(({ object }) => {
		previousBoneTexture.value = object.skeleton.previousBoneTexture;
	});
	return getBoneTextureMatrices(previousBoneTexture);
}
/**
* Creates the inverse bind matrix node of the previous frame.
*
* @returns {UniformNode<mat4>} The previous inverse bind matrix node.
*/
function getPreviousBindMatrixInverseNode() {
	const node = uniform(new Matrix4());
	OnObjectUpdate(({ object, frameId }) => {
		let data = _bindMatrices.get(object);
		if (data === void 0) {
			data = {
				frameId,
				previousBindMatrixInverse: object.bindMatrixInverse.clone(),
				currentBindMatrixInverse: object.bindMatrixInverse.clone()
			};
			_bindMatrices.set(object, data);
		} else if (data.frameId !== frameId) {
			data.frameId = frameId;
			data.previousBindMatrixInverse.copy(data.currentBindMatrixInverse);
			data.currentBindMatrixInverse.copy(object.bindMatrixInverse);
		}
		node.value.copy(data.previousBindMatrixInverse);
	});
	return node;
}
/**
* TSL function representing the standard skeletal animation vertex shader setup.
* Transforms positionLocal, normalLocal, and tangentLocal in-place.
*
* @tsl
* @function
* @param {SkinnedMesh} skinnedMesh - The skinned mesh.
*/
var skinning = /*@__PURE__*/ Fn(([skinnedMesh], builder) => {
	const skinIndexNode = attribute("skinIndex", "uvec4");
	const skinWeightNode = attribute("skinWeight", "vec4");
	const bindMatrixNode = reference("bindMatrix", "mat4");
	const bindMatrixInverseNode = reference("bindMatrixInverse", "mat4");
	const boneMatricesNode = getBoneMatricesNode(skinnedMesh.skeleton);
	const needsPreviousData = builder.needsPreviousData();
	OnObjectUpdate(({ object, frameId }) => {
		const skeleton = object.skeleton;
		if (needsPreviousData) setupPreviousBoneData(skeleton);
		if (_skeletonsUpdated.get(skeleton) !== frameId) {
			_skeletonsUpdated.set(skeleton, frameId);
			if (skeleton.previousBoneMatrices !== null) {
				skeleton.previousBoneMatrices.set(skeleton.boneMatrices);
				if (skeleton.previousBoneTexture !== null) skeleton.previousBoneTexture.needsUpdate = true;
			}
			skeleton.update();
		}
	});
	if (needsPreviousData) {
		const previousSkinnedPosition = getSkinnedPosition(getPreviousBoneMatricesNode(skinnedMesh.skeleton), positionPrevious, bindMatrixNode, getPreviousBindMatrixInverseNode(), skinIndexNode, skinWeightNode);
		positionPrevious.assign(previousSkinnedPosition);
	}
	const skinPosition = getSkinnedPosition(boneMatricesNode, positionLocal, bindMatrixNode, bindMatrixInverseNode, skinIndexNode, skinWeightNode);
	positionLocal.assign(skinPosition);
	if (builder.hasGeometryAttribute("normal")) {
		const { skinNormal, skinTangent } = getSkinnedNormalAndTangent(boneMatricesNode, normalLocal, tangentLocal, bindMatrixNode, bindMatrixInverseNode, skinIndexNode, skinWeightNode);
		normalLocal.assign(skinNormal);
		if (builder.hasGeometryAttribute("tangent")) tangentLocal.assign(skinTangent);
	}
}, "void");
/**
* TSL function that computes skeletal animation for custom compute passes.
*
* @tsl
* @function
* @param {SkinnedMesh} skinnedMesh - The skinned mesh.
* @param {Node<vec3>} [toPosition=null] - The target position node to assign.
* @returns {Node<vec3>} The computed skinned position node.
*/
var computeSkinning = /*@__PURE__*/ Fn(([skinnedMesh, toPosition = null], builder) => {
	const positionNode = storage(new InstancedBufferAttribute(skinnedMesh.geometry.getAttribute("position").array, 3), "vec3").setPBO(true).toReadOnly().element(instanceIndex).toVar();
	const skinIndexNode = storage(new InstancedBufferAttribute(new Uint32Array(skinnedMesh.geometry.getAttribute("skinIndex").array), 4), "uvec4").setPBO(true).toReadOnly().element(instanceIndex).toVar();
	const skinWeightNode = storage(new InstancedBufferAttribute(skinnedMesh.geometry.getAttribute("skinWeight").array, 4), "vec4").setPBO(true).toReadOnly().element(instanceIndex).toVar();
	const bindMatrixNode = uniform(skinnedMesh.bindMatrix, "mat4");
	const bindMatrixInverseNode = uniform(skinnedMesh.bindMatrixInverse, "mat4");
	const skeleton = skinnedMesh.skeleton;
	if (skeleton.boneTexture === null) skeleton.computeBoneTexture();
	const boneMatricesNode = getBoneTextureMatrices(texture(skeleton.boneTexture));
	OnObjectUpdate(({ frameId }) => {
		if (_skeletonsUpdated.get(skeleton) !== frameId) {
			_skeletonsUpdated.set(skeleton, frameId);
			if (skeleton.previousBoneMatrices !== null) {
				skeleton.previousBoneMatrices.set(skeleton.boneMatrices);
				if (skeleton.previousBoneTexture !== null) skeleton.previousBoneTexture.needsUpdate = true;
			}
			skeleton.update();
		}
	});
	if (builder.needsPreviousData()) {
		setupPreviousBoneData(skeleton);
		const previousSkinnedPosition = getSkinnedPosition(getBoneTextureMatrices(texture(skeleton.previousBoneTexture)), positionPrevious, bindMatrixNode, bindMatrixInverseNode, skinIndexNode, skinWeightNode);
		positionPrevious.assign(previousSkinnedPosition);
	}
	const skinPosition = getSkinnedPosition(boneMatricesNode, positionNode, bindMatrixNode, bindMatrixInverseNode, skinIndexNode, skinWeightNode);
	if (toPosition !== null) toPosition.assign(skinPosition);
	if (builder.hasGeometryAttribute("normal")) {
		const { skinNormal, skinTangent } = getSkinnedNormalAndTangent(boneMatricesNode, normalLocal, tangentLocal, bindMatrixNode, bindMatrixInverseNode, skinIndexNode, skinWeightNode);
		normalLocal.assign(skinNormal);
		if (builder.hasGeometryAttribute("tangent")) tangentLocal.assign(skinTangent);
	}
	return skinPosition;
});
var _morphTextures = /*@__PURE__*/ new WeakMap();
var _morphVec4 = /*@__PURE__*/ new Vector4();
var _morphInfluencesData = /*@__PURE__*/ new WeakMap();
var _previousMorphInfluences = /*@__PURE__*/ new WeakMap();
/**
* Computes the base morph influence for the given geometry and influence array.
*
* @param {BufferGeometry} geometry - The geometry.
* @param {Array<number>|Float32Array} influences - The morph target influences.
* @return {number} The base morph influence.
*/
function getBaseInfluence(geometry, influences) {
	if (geometry.morphTargetsRelative) return 1;
	let sum = 0;
	for (let i = 0; i < influences.length; i++) sum += influences[i];
	return 1 - sum;
}
/**
* Returns the previous-frame morph influences for the given mesh, advancing once per frame.
*
* @param {Mesh} object - The mesh.
* @param {number} frameId - The current frame id.
* @return {Float32Array} The morph target influences of the previous frame.
*/
function getPreviousMorphInfluences(object, frameId) {
	const influences = object.morphTargetInfluences;
	let data = _previousMorphInfluences.get(object);
	if (data === void 0 || data.previous.length !== influences.length) {
		const current = new Float32Array(influences);
		data = {
			frameId,
			previous: current.slice(),
			current
		};
		_previousMorphInfluences.set(object, data);
	} else if (data.frameId !== frameId) {
		data.frameId = frameId;
		data.previous.set(data.current);
		data.current.set(influences);
	}
	return data.previous;
}
/**
* Returns the morph texture of the previous frame for motion vectors.
* It is created on first use and again after the instanced mesh released it.
*
* @param {InstancedMesh} mesh - The instanced mesh.
* @return {DataTexture} The morph texture of the previous frame.
*/
function getPreviousMorphTexture(mesh) {
	let previousMorphTexture = mesh.previousMorphTexture;
	if (previousMorphTexture === null) {
		const { image, format, type, version } = mesh.morphTexture;
		previousMorphTexture = new DataTexture(image.data.slice(), image.width, image.height, format, type);
		previousMorphTexture.version = version;
		mesh.previousMorphTexture = previousMorphTexture;
	}
	return previousMorphTexture;
}
/**
* TSL function that retrieves and scales the morphed attribute (position, normal or color) texel value.
*
* @param {Object} params - The parameter object.
* @param {Node<texture>} params.bufferMap - The morph target data array texture.
* @param {Node<float>} params.influence - The target's animation influence weight.
* @param {number} params.stride - The vertex data stride (e.g. 1 or 2).
* @param {Node<int>} params.width - The texture width limit.
* @param {Node<int>} params.depth - The target layer index (morph target index).
* @param {Node<int>} params.offset - The texture offset (e.g. 0 for position, 1 for normal, 2 for color).
* @returns {Node<vec4>} The scaled morph target value.
*/
var getMorph = /*@__PURE__*/ Fn(({ bufferMap, influence, stride, width, depth, offset }) => {
	const texelIndex = int(vertexIndex).mul(stride).add(offset);
	const y = texelIndex.div(width);
	return textureLoad(bufferMap, ivec2(texelIndex.sub(y.mul(width)), y)).depth(depth).mul(influence);
});
/**
* The morph target base influence. It is `1` when `morphTargetsRelative`
* is `true`, otherwise `1 - sum( influences )`.
*
* @type {PropertyNode<float>}
*/
var morphBase = /*@__PURE__*/ property("float", "morphBase");
/**
* The sum of the weighted color morph targets.
*
* @type {PropertyNode<vec4>}
*/
var morphColorSum = /*@__PURE__*/ property("vec4", "morphColorSum");
/**
* TSL function that applies the color morph targets to the given color.
* The result is computed in the vertex stage.
*
* @tsl
* @function
* @param {Node<vec4>} color - The color to morph. Must be available in the vertex stage.
* @returns {Node<vec4>} The morphed color.
*/
var morphColor = /*@__PURE__*/ Fn(([color], { geometry }) => {
	if (geometry.morphAttributes.color[0].itemSize === 4) return varying(color.mul(morphBase).add(morphColorSum));
	return varying(vec4(color.rgb.mul(morphBase).add(morphColorSum.rgb), color.a));
});
/**
* Resolves or creates a compiled DataArrayTexture containing encoded vertex morph targets data for WebGL2/WebGPU.
*
* @param {BufferGeometry} geometry - The geometry to parse.
* @returns {Object} The resolved morph targets texture data mapping entry.
*/
function getEntry(geometry) {
	const hasMorphPosition = geometry.morphAttributes.position !== void 0;
	const hasMorphNormals = geometry.morphAttributes.normal !== void 0;
	const hasMorphColors = geometry.morphAttributes.color !== void 0;
	const morphAttribute = geometry.morphAttributes.position || geometry.morphAttributes.normal || geometry.morphAttributes.color;
	const morphTargetsCount = morphAttribute !== void 0 ? morphAttribute.length : 0;
	let entry = _morphTextures.get(geometry);
	if (entry === void 0 || entry.count !== morphTargetsCount) {
		if (entry !== void 0) entry.texture.dispose();
		const morphTargets = geometry.morphAttributes.position || [];
		const morphNormals = geometry.morphAttributes.normal || [];
		const morphColors = geometry.morphAttributes.color || [];
		let vertexDataCount = 0;
		if (hasMorphPosition === true) vertexDataCount = 1;
		if (hasMorphNormals === true) vertexDataCount = 2;
		if (hasMorphColors === true) vertexDataCount = 3;
		let width = geometry.attributes.position.count * vertexDataCount;
		let height = 1;
		const maxTextureSize = 4096;
		if (width > maxTextureSize) {
			height = Math.ceil(width / maxTextureSize);
			width = maxTextureSize;
		}
		const buffer = new Float32Array(width * height * 4 * morphTargetsCount);
		const bufferTexture = new DataArrayTexture(buffer, width, height, morphTargetsCount);
		bufferTexture.type = FloatType;
		bufferTexture.needsUpdate = true;
		const vertexDataStride = vertexDataCount * 4;
		for (let i = 0; i < morphTargetsCount; i++) {
			const morphTarget = morphTargets[i];
			const morphNormal = morphNormals[i];
			const morphColor = morphColors[i];
			const offset = width * height * 4 * i;
			for (let j = 0; j < morphTarget.count; j++) {
				const stride = j * vertexDataStride;
				if (hasMorphPosition === true) {
					_morphVec4.fromBufferAttribute(morphTarget, j);
					buffer[offset + stride + 0] = _morphVec4.x;
					buffer[offset + stride + 1] = _morphVec4.y;
					buffer[offset + stride + 2] = _morphVec4.z;
					buffer[offset + stride + 3] = 0;
				}
				if (hasMorphNormals === true) {
					_morphVec4.fromBufferAttribute(morphNormal, j);
					buffer[offset + stride + 4] = _morphVec4.x;
					buffer[offset + stride + 5] = _morphVec4.y;
					buffer[offset + stride + 6] = _morphVec4.z;
					buffer[offset + stride + 7] = 0;
				}
				if (hasMorphColors === true) {
					_morphVec4.fromBufferAttribute(morphColor, j);
					buffer[offset + stride + 8] = _morphVec4.x;
					buffer[offset + stride + 9] = _morphVec4.y;
					buffer[offset + stride + 10] = _morphVec4.z;
					buffer[offset + stride + 11] = morphColor.itemSize === 4 ? _morphVec4.w : 1;
				}
			}
		}
		entry = {
			count: morphTargetsCount,
			texture: bufferTexture,
			stride: vertexDataCount,
			size: new Vector2(width, height)
		};
		_morphTextures.set(geometry, entry);
		function disposeTexture() {
			bufferTexture.dispose();
			_morphTextures.delete(geometry);
			geometry.removeEventListener("dispose", disposeTexture);
		}
		geometry.addEventListener("dispose", disposeTexture);
	}
	return entry;
}
/**
* TSL function representing the vertex shader morph targets blend setup.
* Dynamically computes morph targets weights and updates positionLocal and normalLocal in-place.
*
* @tsl
* @function
* @param {Mesh} mesh - The mesh.
*/
var morphReference = /*@__PURE__*/ Fn(([mesh], builder) => {
	const { geometry } = mesh;
	const hasMorphPosition = geometry.morphAttributes.position !== void 0;
	const hasMorphNormals = geometry.hasAttribute("normal") && geometry.morphAttributes.normal !== void 0;
	const hasMorphColors = builder.material.vertexColors === true && geometry.morphAttributes.color !== void 0;
	const hasColorAlpha = hasMorphColors === true && geometry.morphAttributes.color[0].itemSize === 4;
	const needsPreviousData = hasMorphPosition === true && builder.needsPreviousData();
	const morphAttribute = geometry.morphAttributes.position || geometry.morphAttributes.normal || geometry.morphAttributes.color;
	const morphTargetsCount = morphAttribute !== void 0 ? morphAttribute.length : 0;
	if (morphTargetsCount === 0) return;
	if (mesh.isInstancedMesh === true) builder.objectSpecific = true;
	let morphInfluenceData = _morphInfluencesData.get(mesh);
	if (morphInfluenceData === void 0 || morphInfluenceData.count !== morphTargetsCount) {
		morphInfluenceData = {
			influences: mesh.morphTargetInfluences ? uniformArray(mesh.morphTargetInfluences, "float") : null,
			count: morphTargetsCount
		};
		_morphInfluencesData.set(mesh, morphInfluenceData);
	}
	const { influences } = morphInfluenceData;
	const { texture: bufferMap, stride, size } = getEntry(geometry);
	if (mesh.isInstancedMesh === true) morphBase.assign(textureLoad(mesh.morphTexture, ivec2(0, int(instanceIndex))).r);
	else morphBase.assign(uniform(1).onObjectUpdate(({ object }) => getBaseInfluence(object.geometry, object.morphTargetInfluences)));
	let previousMorphTextureNode = null;
	let previousInfluences = null;
	if (needsPreviousData === true) {
		if (mesh.isInstancedMesh === true) {
			OnAfterObjectUpdate(({ object }) => {
				const previousMorphTexture = getPreviousMorphTexture(object);
				const morphTexture = object.morphTexture;
				if (previousMorphTexture.version !== morphTexture.version) {
					previousMorphTexture.image.data.set(morphTexture.image.data);
					previousMorphTexture.version = morphTexture.version;
				}
			});
			previousMorphTextureNode = textureLoad(getPreviousMorphTexture(mesh)).onObjectUpdate(({ object }) => getPreviousMorphTexture(object));
			positionPrevious.mulAssign(textureLoad(previousMorphTextureNode, ivec2(0, int(instanceIndex))).r);
		} else {
			previousInfluences = uniformArray(new Float32Array(morphTargetsCount), "float").onObjectUpdate(({ object, frameId }, self) => {
				self.array = getPreviousMorphInfluences(object, frameId);
			});
			positionPrevious.mulAssign(uniform(1).onObjectUpdate(({ object, frameId }) => getBaseInfluence(object.geometry, getPreviousMorphInfluences(object, frameId))));
		}
	}
	if (hasMorphPosition === true) positionLocal.mulAssign(morphBase);
	if (hasMorphNormals === true) normalLocal.mulAssign(morphBase);
	if (hasMorphColors === true) morphColorSum.assign(0);
	const width = int(size.width);
	Loop(morphTargetsCount, ({ i }) => {
		const influence = float(0).toVar();
		if (mesh.isInstancedMesh === true) influence.assign(textureLoad(mesh.morphTexture, ivec2(int(i).add(1), int(instanceIndex))).r);
		else influence.assign(influences.element(i).toVar());
		If(influence.notEqual(0), () => {
			if (hasMorphPosition === true) positionLocal.addAssign(getMorph({
				bufferMap,
				influence,
				stride,
				width,
				depth: i,
				offset: int(0)
			}).xyz);
			if (hasMorphNormals === true) normalLocal.addAssign(getMorph({
				bufferMap,
				influence,
				stride,
				width,
				depth: i,
				offset: int(1)
			}).xyz);
			if (hasMorphColors === true) {
				const morph = getMorph({
					bufferMap,
					influence,
					stride,
					width,
					depth: i,
					offset: int(2)
				});
				if (hasColorAlpha === true) morphColorSum.addAssign(morph);
				else morphColorSum.rgb.addAssign(morph.rgb);
			}
		});
		if (needsPreviousData === true) {
			const previousInfluence = float(0).toVar();
			if (mesh.isInstancedMesh === true) previousInfluence.assign(textureLoad(previousMorphTextureNode, ivec2(int(i).add(1), int(instanceIndex))).r);
			else previousInfluence.assign(previousInfluences.element(i));
			If(previousInfluence.notEqual(0), () => {
				positionPrevious.addAssign(getMorph({
					bufferMap,
					influence: previousInfluence,
					stride,
					width,
					depth: i,
					offset: int(0)
				}).xyz);
			});
		}
	});
	OnObjectUpdate(({ object }) => {
		const { influences } = morphInfluenceData;
		if (influences) {
			influences.array = object.morphTargetInfluences;
			influences.update();
		}
	});
}, "void");
/**
* Base class for lighting nodes.
*
* @augments Node
*/
var LightingNode = class extends Node {
	static get type() {
		return "LightingNode";
	}
	/**
	* Constructs a new lighting node.
	*/
	constructor() {
		super("vec3");
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isLightingNode = true;
	}
	isCacheable() {
		return false;
	}
};
/**
* A generic class that can be used by nodes which contribute
* ambient occlusion to the scene. E.g. an ambient occlusion map
* node can be used as input for this module. Used in {@link NodeMaterial}.
*
* @augments LightingNode
*/
var AONode = class extends LightingNode {
	static get type() {
		return "AONode";
	}
	/**
	* Constructs a new AO node.
	*
	* @param {?Node<float>} [aoNode=null] - The ambient occlusion node.
	*/
	constructor(aoNode = null) {
		super();
		/**
		* The ambient occlusion node.
		*
		* @type {?Node<float>}
		* @default null
		*/
		this.aoNode = aoNode;
	}
	setup(builder) {
		builder.context.ambientOcclusion.mulAssign(this.aoNode);
	}
};
/**
* `LightingContextNode` represents an extension of the {@link ContextNode} module
* by adding lighting specific context data. It represents the runtime context of
* {@link LightsNode}.
*
* @augments ContextNode
*/
var LightingContextNode = class extends ContextNode {
	static get type() {
		return "LightingContextNode";
	}
	/**
	* Constructs a new lighting context node.
	*
	* @param {LightsNode} lightsNode - The lights node.
	* @param {?LightingModel} [lightingModel=null] - The current lighting model.
	* @param {?Array<LightingNode>} materialLightings - The material lightings nodes.
	* @param {?Node<vec3>} [backdropNode=null] - A backdrop node.
	* @param {?Node<float>} [backdropAlphaNode=null] - A backdrop alpha node.
	*/
	constructor(lightsNode, lightingModel = null, materialLightings = [], backdropNode = null, backdropAlphaNode = null) {
		super(lightsNode);
		/**
		* The current lighting model.
		*
		* @type {?LightingModel}
		* @default null
		*/
		this.lightingModel = lightingModel;
		/**
		* @type {?Array<LightingNode>}
		* @default []
		*/
		this.materialLightings = materialLightings;
		/**
		* A backdrop node.
		*
		* @type {?Node<vec3>}
		* @default null
		*/
		this.backdropNode = backdropNode;
		/**
		* A backdrop alpha node.
		*
		* @type {?Node<float>}
		* @default null
		*/
		this.backdropAlphaNode = backdropAlphaNode;
		this._value = null;
	}
	/**
	* Returns a lighting context object.
	*
	* @return {{
	* radiance: Node<vec3>,
	* irradiance: Node<vec3>,
	* ambientOcclusion: Node<float>,
	* reflectedLight: {directDiffuse: Node<vec3>, directSpecular: Node<vec3>, indirectDiffuse: Node<vec3>, indirectSpecular: Node<vec3>},
	* backdrop: Node<vec3>,
	* backdropAlpha: Node<float>
	* }} The lighting context object.
	*/
	getContext() {
		const { materialLightings, backdropNode, backdropAlphaNode } = this;
		const reflectedLight = {
			directDiffuse: vec3().toVar("directDiffuse"),
			directSpecular: vec3().toVar("directSpecular"),
			indirectDiffuse: vec3().toVar("indirectDiffuse"),
			indirectSpecular: vec3().toVar("indirectSpecular")
		};
		return {
			radiance: vec3().toVar("radiance"),
			irradiance: vec3().toVar("irradiance"),
			ambientOcclusion: float(1).toVar("ambientOcclusion"),
			reflectedLight,
			materialLightings,
			backdrop: backdropNode,
			backdropAlpha: backdropAlphaNode
		};
	}
	setup(builder) {
		this.value = this._value || (this._value = this.getContext());
		this.value.lightingModel = this.lightingModel || builder.context.lightingModel;
		return super.setup(builder);
	}
};
var lightingContext = /*@__PURE__*/ nodeProxy(LightingContextNode);
/**
* A generic class that can be used by nodes which contribute
* irradiance to the scene. E.g. a light map node can be used
* as input for this module. Used in {@link NodeMaterial}.
*
* @augments LightingNode
*/
var IrradianceNode = class extends LightingNode {
	static get type() {
		return "IrradianceNode";
	}
	/**
	* Constructs a new irradiance node.
	*
	* @param {Node<vec3>} node - A node contributing irradiance.
	*/
	constructor(node) {
		super();
		/**
		* A node contributing irradiance.
		*
		* @type {Node<vec3>}
		*/
		this.node = node;
	}
	setup(builder) {
		builder.context.irradiance.addAssign(this.node);
	}
};
/**
* This node is used in {@link NodeMaterial} to setup the clipping
* which can happen hardware-accelerated (if supported) and optionally
* use alpha-to-coverage for anti-aliasing clipped edges.
*
* @augments Node
*/
var ClippingNode = class ClippingNode extends Node {
	static get type() {
		return "ClippingNode";
	}
	/**
	* Constructs a new clipping node.
	*
	* @param {('default'|'hardware'|'alphaToCoverage')} [scope='default'] - The node's scope. Similar to other nodes,
	* the selected scope influences the behavior of the node and what type of code is generated.
	*/
	constructor(scope = ClippingNode.DEFAULT) {
		super();
		/**
		* The node's scope. Similar to other nodes, the selected scope influences
		* the behavior of the node and what type of code is generated.
		*
		* @type {('default'|'hardware'|'alphaToCoverage')}
		*/
		this.scope = scope;
	}
	isCacheable() {
		return false;
	}
	/**
	* Setups the node depending on the selected scope.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node} The result node.
	*/
	setup(builder) {
		super.setup(builder);
		const { intersectionPlanes, unionPlanes } = builder.clippingContext;
		this.hardwareClipping = builder.hardwareClipping;
		this.position = builder.camera.isArrayCamera === true ? cameraWorldMatrix.mul(vec4(positionView, 1)).xyz : positionView;
		if (this.scope === ClippingNode.ALPHA_TO_COVERAGE) return this.setupAlphaToCoverage(intersectionPlanes, unionPlanes);
		else if (this.scope === ClippingNode.HARDWARE) return this.setupHardwareClipping(unionPlanes, builder);
		else return this.setupDefault(intersectionPlanes, unionPlanes);
	}
	/**
	* Setups alpha to coverage.
	*
	* @param {Array<Vector4>} intersectionPlanes - The intersection planes.
	* @param {Array<Vector4>} unionPlanes - The union planes.
	* @return {Node} The result node.
	*/
	setupAlphaToCoverage(intersectionPlanes, unionPlanes) {
		return Fn(() => {
			const distanceToPlane = float().toVar("distanceToPlane");
			const distanceGradient = float().toVar("distanceToGradient");
			const clipOpacity = float(1).toVar("clipOpacity");
			const numUnionPlanes = unionPlanes.length;
			if (this.hardwareClipping === false && numUnionPlanes > 0) {
				const clippingPlanes = uniformArray(unionPlanes).setGroup(renderGroup);
				Loop(numUnionPlanes, ({ i }) => {
					const plane = clippingPlanes.element(i);
					distanceToPlane.assign(this.position.dot(plane.xyz).negate().add(plane.w));
					distanceGradient.assign(distanceToPlane.fwidth().div(2));
					clipOpacity.mulAssign(smoothstep(distanceGradient.negate(), distanceGradient, distanceToPlane));
				});
			}
			const numIntersectionPlanes = intersectionPlanes.length;
			if (numIntersectionPlanes > 0) {
				const clippingPlanes = uniformArray(intersectionPlanes).setGroup(renderGroup);
				const intersectionClipOpacity = float(1).toVar("intersectionClipOpacity");
				Loop(numIntersectionPlanes, ({ i }) => {
					const plane = clippingPlanes.element(i);
					distanceToPlane.assign(this.position.dot(plane.xyz).negate().add(plane.w));
					distanceGradient.assign(distanceToPlane.fwidth().div(2));
					intersectionClipOpacity.mulAssign(smoothstep(distanceGradient.negate(), distanceGradient, distanceToPlane).oneMinus());
				});
				clipOpacity.mulAssign(intersectionClipOpacity.oneMinus());
			}
			diffuseColor.a.mulAssign(clipOpacity);
			diffuseColor.a.equal(0).discard();
		})();
	}
	/**
	* Setups the default clipping.
	*
	* @param {Array<Vector4>} intersectionPlanes - The intersection planes.
	* @param {Array<Vector4>} unionPlanes - The union planes.
	* @return {Node} The result node.
	*/
	setupDefault(intersectionPlanes, unionPlanes) {
		return Fn(() => {
			const numUnionPlanes = unionPlanes.length;
			if (this.hardwareClipping === false && numUnionPlanes > 0) {
				const clippingPlanes = uniformArray(unionPlanes).setGroup(renderGroup);
				Loop(numUnionPlanes, ({ i }) => {
					const plane = clippingPlanes.element(i);
					this.position.dot(plane.xyz).greaterThan(plane.w).discard();
				});
			}
			const numIntersectionPlanes = intersectionPlanes.length;
			if (numIntersectionPlanes > 0) {
				const clippingPlanes = uniformArray(intersectionPlanes).setGroup(renderGroup);
				const clipped = bool(true).toVar("clipped");
				Loop(numIntersectionPlanes, ({ i }) => {
					const plane = clippingPlanes.element(i);
					clipped.assign(this.position.dot(plane.xyz).greaterThan(plane.w).and(clipped));
				});
				clipped.discard();
			}
		})();
	}
	/**
	* Setups hardware clipping.
	*
	* @param {Array<Vector4>} unionPlanes - The union planes.
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node} The result node.
	*/
	setupHardwareClipping(unionPlanes, builder) {
		const numUnionPlanes = unionPlanes.length;
		builder.enableHardwareClipping(numUnionPlanes);
		return Fn(() => {
			const clippingPlanes = uniformArray(unionPlanes).setGroup(renderGroup);
			const hw_clip_distances = builtin(builder.getClipDistance());
			Loop(numUnionPlanes, ({ i }) => {
				const plane = clippingPlanes.element(i);
				const distance = this.position.dot(plane.xyz).sub(plane.w).negate();
				hw_clip_distances.element(i).assign(distance);
			});
		})();
	}
};
ClippingNode.ALPHA_TO_COVERAGE = "alphaToCoverage";
ClippingNode.DEFAULT = "default";
ClippingNode.HARDWARE = "hardware";
/**
* TSL function for setting up the default clipping logic.
*
* @tsl
* @function
* @returns {ClippingNode}
*/
var clipping = () => new ClippingNode();
/**
* TSL function for setting up alpha to coverage.
*
* @tsl
* @function
* @returns {ClippingNode}
*/
var clippingAlpha = () => new ClippingNode(ClippingNode.ALPHA_TO_COVERAGE);
/**
* TSL function for setting up hardware-based clipping.
*
* @tsl
* @function
* @returns {ClippingNode}
*/
var hardwareClipping = () => new ClippingNode(ClippingNode.HARDWARE);
var refreshUniforms = [
	"alphaMap",
	"alphaTest",
	"anisotropy",
	"anisotropyMap",
	"anisotropyRotation",
	"aoMap",
	"aoMapIntensity",
	"attenuationColor",
	"attenuationDistance",
	"bumpMap",
	"bumpScale",
	"clearcoat",
	"clearcoatMap",
	"clearcoatNormalMap",
	"clearcoatNormalScale",
	"clearcoatRoughness",
	"clearcoatRoughnessMap",
	"color",
	"dashOffset",
	"dashSize",
	"diffuseRoughness",
	"diffuseRoughnessMap",
	"dispersion",
	"displacementBias",
	"displacementMap",
	"displacementScale",
	"emissive",
	"emissiveIntensity",
	"emissiveMap",
	"envMap",
	"envMapIntensity",
	"envMapRotation",
	"gapSize",
	"gradientMap",
	"ior",
	"iridescence",
	"iridescenceIOR",
	"iridescenceMap",
	"iridescenceThicknessMap",
	"iridescenceThicknessMaximum",
	"iridescenceThicknessMinimum",
	"lightMap",
	"lightMapIntensity",
	"linewidth",
	"map",
	"matcap",
	"metalness",
	"metalnessMap",
	"normalMap",
	"normalScale",
	"opacity",
	"reflectivity",
	"refractionRatio",
	"retroreflectivity",
	"rotation",
	"roughness",
	"roughnessMap",
	"scale",
	"sheen",
	"sheenColor",
	"sheenColorMap",
	"sheenRoughness",
	"sheenRoughnessMap",
	"shininess",
	"size",
	"specular",
	"specularColor",
	"specularColorMap",
	"specularIntensity",
	"specularIntensityMap",
	"specularMap",
	"steps",
	"thickness",
	"thicknessMap",
	"transmission",
	"transmissionMap",
	"wireframe"
];
/**
* A WeakMap to cache lights data for node materials.
* Cache lights data by render ID to avoid unnecessary recalculations.
*
* @private
* @type {WeakMap<LightsNode,Object>}
*/
var _lightsCache = /* @__PURE__ */ new WeakMap();
/**
* Holds the material data for comparison.
*
* @private
* @type {WeakMap<Material,Object>}
*/
var _materialCache = /* @__PURE__ */ new WeakMap();
/**
* Holds the geometry data for comparison.
*
* @private
* @type {WeakMap<BufferGeometry,Object>}
*/
var _geometryCache = /* @__PURE__ */ new WeakMap();
/**
* Holds the texture data for comparison.
*
* @private
* @type {WeakMap<Texture,Object>}
*/
var _textureCache = /* @__PURE__ */ new WeakMap();
/**
* Holds the output target data for comparison.
*
* @private
* @type {WeakMap<RenderTarget|CanvasTarget,Object>}
*/
var _outputTargetCache = /* @__PURE__ */ new WeakMap();
/**
* This class is used by {@link WebGPURenderer} as management component.
* It's primary purpose is to determine whether render objects require a
* refresh right before they are going to be rendered or not.
*/
var NodeMaterialObserver = class {
	/**
	* Constructs a new node material observer.
	*
	* @param {NodeBuilder} builder - The node builder.
	*/
	constructor(builder) {
		/**
		* A node material can be used by more than one render object so the
		* monitor must maintain a list of render objects.
		*
		* @type {WeakMap<RenderObject,Object>}
		*/
		this.renderObjects = /* @__PURE__ */ new WeakMap();
		/**
		* Whether the builder's context uses node objects or not.
		*
		* @type {boolean}
		*/
		this.hasNode = this.containsNode(builder);
		/**
		* Whether the node builder's 3D object is animated or not.
		*
		* @type {boolean}
		*/
		this.hasAnimation = builder.object.isSkinnedMesh === true;
		/**
		* A list of all possible material uniforms
		*
		* @type {Array<string>}
		*/
		this.refreshUniforms = refreshUniforms;
		/**
		* Holds the current render ID from the node frame.
		*
		* @type {number}
		* @default 0
		*/
		this.renderId = 0;
	}
	/**
	* Returns `true` if the given render object is verified for the first time of this observer.
	*
	* @param {RenderObject} renderObject - The render object.
	* @return {boolean} Whether the given render object is verified for the first time of this observer.
	*/
	firstInitialization(renderObject) {
		if (this.renderObjects.has(renderObject) === false) {
			this.getRenderObjectData(renderObject);
			return true;
		}
		return false;
	}
	/**
	* Returns `true` if the given 3D object uses instance buffers with dynamic draw usage.
	* Such buffers must be uploaded once per render so the render object requires a full refresh.
	*
	* @param {Object3D} object - The 3D object.
	* @return {boolean} Whether the given 3D object uses instance buffers with dynamic draw usage or not.
	*/
	hasDynamicInstancing(object) {
		return object.isInstancedMesh === true && (object.instanceMatrix.usage === 35048 || object.instanceColor !== null && object.instanceColor.usage === 35048);
	}
	/**
	* Returns `true` if the current rendering produces motion vectors.
	*
	* @param {Renderer} renderer - The renderer.
	* @return {boolean} Whether the current rendering produces motion vectors or not.
	*/
	needsVelocity(renderer) {
		const mrt = renderer.getMRT();
		return mrt !== null && mrt.has("velocity");
	}
	/**
	* Returns monitoring data for the given render object.
	*
	* @param {RenderObject} renderObject - The render object.
	* @return {Object} The monitoring data.
	*/
	getRenderObjectData(renderObject) {
		let data = this.renderObjects.get(renderObject);
		if (data === void 0) {
			const { geometry, object } = renderObject;
			data = {
				geometryId: geometry.id,
				geometryVersion: this.getGeometryData(geometry)._version,
				materialVersion: this.getMaterialData(renderObject.material)._version,
				attributesDisposeVersion: renderObject._geometries.attributes.disposeVersion,
				worldMatrix: object.matrixWorld.clone()
			};
			if (object.center) data.center = object.center.clone();
			if (object.morphTargetInfluences) data.morphTargetInfluences = object.morphTargetInfluences.slice();
			if (object.isInstancedMesh === true) {
				data.instanceMatrix = object.instanceMatrix;
				data.instanceMatrixVersion = object.instanceMatrix.version;
				data.instanceColor = object.instanceColor;
				data.instanceColorVersion = object.instanceColor !== null ? object.instanceColor.version : null;
				data.morphTextureVersion = object.morphTexture !== null ? object.morphTexture.version : null;
			}
			if (object.isBatchedMesh === true) {
				data.matricesTextureId = object._matricesTexture.id;
				data.matricesTextureVersion = object._matricesTexture.version;
				data.colorsTextureVersion = object._colorsTexture !== null ? object._colorsTexture.version : null;
				data.indirectTextureVersion = object._indirectTexture.version;
			}
			if (renderObject.bundle !== null) data.version = renderObject.bundle.version;
			data.outputTarget = this.getOutputTarget(renderObject.renderer);
			data.outputTargetVersion = this.getOutputTargetData(data.outputTarget, renderObject.context)._version;
			const { environment, environmentIntensity, environmentRotation } = renderObject.scene;
			data.environmentIntensity = environmentIntensity;
			data.environmentRotation = environmentRotation.clone();
			data.environmentVersion = environment !== null ? this.getTextureData(environment)._version : null;
			data.lights = this.getLightsData(renderObject.lightsNode.getBuiltinLights(), []);
			this.renderObjects.set(renderObject, data);
		}
		return data;
	}
	/**
	* Returns the current output target of the given renderer. That is the active
	* render target or, if none is set, the output render target or the canvas target.
	*
	* @param {Renderer} renderer - The renderer.
	* @return {RenderTarget|CanvasTarget} The output target.
	*/
	getOutputTarget(renderer) {
		const renderTarget = renderer.getRenderTarget();
		return renderTarget !== null ? renderTarget : renderer.getOutputRenderTarget() || renderer.getCanvasTarget();
	}
	/**
	* Returns an output target data structure holding the size of the given output
	* target for monitoring. Its version is incremented whenever a size change is observed.
	*
	* @param {RenderTarget|CanvasTarget} outputTarget - The output target.
	* @param {RenderContext} renderContext - The render context.
	* @return {Object} An object for monitoring the output target size.
	*/
	getOutputTargetData(outputTarget, renderContext) {
		const { width, height } = renderContext;
		let data = _outputTargetCache.get(outputTarget);
		if (data === void 0) {
			data = {
				_version: 0,
				width,
				height
			};
			_outputTargetCache.set(outputTarget, data);
		} else if (data.width !== width || data.height !== height) {
			data.width = width;
			data.height = height;
			data._version++;
		}
		return data;
	}
	/**
	* Returns an attribute data structure holding the attributes versions for
	* monitoring.
	*
	* @param {Object} attributes - The geometry attributes.
	* @return {Object} An object for monitoring the versions of attributes.
	*/
	getAttributesData(attributes) {
		const attributesData = {};
		for (const name in attributes) {
			const attribute = attributes[name];
			attributesData[name] = {
				id: attribute.isInterleavedBufferAttribute ? attribute.data.uuid : attribute.id,
				version: attribute.isInterleavedBufferAttribute ? attribute.data.version : attribute.version
			};
		}
		return attributesData;
	}
	/**
	* Returns `true` if the node builder's context (e.g. material) uses node properties.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether the node builder's context uses node properties or not.
	*/
	containsNode(builder) {
		const material = builder.material;
		for (const property in material) if (material[property] && material[property].isNode) return true;
		if (builder.context.modelViewMatrix || builder.context.modelNormalViewMatrix || builder.context.ao || builder.context.shadow || builder.context.indirectDiffuse || builder.context.indirectSpecular) return true;
		return false;
	}
	/**
	* Returns a geometry data structure holding the geometry property values for
	* monitoring.
	*
	* @param {BufferGeometry} geometry - The geometry.
	* @return {Object} An object for monitoring geometry properties.
	*/
	getGeometryData(geometry) {
		let data = _geometryCache.get(geometry);
		if (data === void 0) {
			data = {
				_renderId: -1,
				_version: 0,
				attributes: this.getAttributesData(geometry.attributes),
				indexId: geometry.index ? geometry.index.id : null,
				indexVersion: geometry.index ? geometry.index.version : null,
				drawRange: {
					start: geometry.drawRange.start,
					count: geometry.drawRange.count
				}
			};
			geometry.addEventListener("dispose", () => {
				data._version++;
			});
			_geometryCache.set(geometry, data);
		}
		return data;
	}
	/**
	* Returns a texture data structure holding the texture state for
	* monitoring.
	*
	* @param {Texture} texture - The texture.
	* @return {Object} An object for monitoring the texture.
	*/
	getTextureData(texture) {
		let data = _textureCache.get(texture);
		if (data === void 0) {
			data = { _version: 0 };
			const onDispose = () => {
				data._version++;
			};
			if (texture.renderTarget !== null) texture.renderTarget.addEventListener("dispose", onDispose);
			else texture.addEventListener("dispose", onDispose);
			_textureCache.set(texture, data);
		}
		return data;
	}
	/**
	* Returns a data structure holding the uv transformation of the given
	* texture for monitoring.
	*
	* @param {Texture} texture - The texture.
	* @return {Object} An object for monitoring the uv transformation.
	*/
	getTextureTransformData(texture) {
		return {
			offset: texture.offset.clone(),
			repeat: texture.repeat.clone(),
			center: texture.center.clone(),
			rotation: texture.rotation,
			matrix: texture.matrix.clone()
		};
	}
	/**
	* Returns `true` if the uv transformation of the given texture has not changed.
	*
	* @param {Object} transformData - The monitored uv transformation.
	* @param {Texture} texture - The texture.
	* @return {boolean} Whether the uv transformation has not changed or not.
	*/
	equalsTextureTransform(transformData, texture) {
		if (texture.matrixAutoUpdate === true) return transformData.rotation === texture.rotation && transformData.offset.equals(texture.offset) && transformData.repeat.equals(texture.repeat) && transformData.center.equals(texture.center);
		return transformData.matrix.equals(texture.matrix);
	}
	/**
	* Returns a material data structure holding the material property values for
	* monitoring. The monitored property names and their values are kept in two
	* parallel arrays so the per-render check can walk them by index.
	*
	* @param {Material} material - The material.
	* @return {Object} An object for monitoring material properties.
	*/
	getMaterialData(material) {
		let data = _materialCache.get(material);
		if (data === void 0) {
			const properties = [];
			const values = [];
			for (const property of this.refreshUniforms) {
				const value = material[property];
				if (value === void 0) continue;
				properties.push(property);
				values.push(value !== null && value.isTexture === true ? this.getTexturePropertyData(value, 0) : this.getPropertyData(value));
			}
			data = {
				_renderId: -1,
				_version: 0,
				properties,
				values
			};
			_materialCache.set(material, data);
		}
		return data;
	}
	/**
	* Returns the monitored copy of a material property value: `null` for unset
	* properties, a texture data structure for textures, a clone for objects
	* like colors or vectors and the value itself otherwise.
	*
	* @param {any} value - The material property value.
	* @return {any} The monitored value.
	*/
	getPropertyData(value) {
		if (value === null || value === void 0) return null;
		if (value.isTexture === true) return this.getTexturePropertyData(value, value.version);
		if (typeof value === "object" && value.clone !== void 0) return value.clone();
		return value;
	}
	/**
	* Returns a data structure holding the state of a texture assigned to a material
	* property for monitoring.
	*
	* @param {Texture} texture - The texture.
	* @param {number} version - The texture version to record.
	* @return {Object} An object for monitoring the texture property.
	*/
	getTexturePropertyData(texture, version) {
		return {
			id: texture.id,
			version,
			cacheVersion: this.getTextureData(texture)._version,
			transform: this.getTextureTransformData(texture)
		};
	}
	/**
	* Compares the monitored material properties with the current values of the
	* given material and updates the monitored values. Most properties hold
	* primitives or `null` and don't change between renders, so a strict equality
	* check comes first.
	*
	* @param {Material} material - The material.
	* @param {Object} materialData - The monitored material data.
	* @return {boolean} Whether the given material is equal to its monitored data or not.
	*/
	equalsMaterialData(material, materialData) {
		const { properties, values } = materialData;
		let changed = false;
		for (let i = 0, l = properties.length; i < l; i++) {
			const value = values[i];
			const mtlValue = material[properties[i]];
			if (value === mtlValue) continue;
			if (value === null || mtlValue === null || mtlValue === void 0) {
				if (value === null && mtlValue === void 0) continue;
				values[i] = this.getPropertyData(mtlValue);
				changed = true;
			} else if (value.equals !== void 0) {
				if (value.equals(mtlValue) === false) {
					value.copy(mtlValue);
					changed = true;
				}
			} else if (mtlValue.isTexture === true) {
				const textureData = this.getTextureData(mtlValue);
				if (value.id !== mtlValue.id || value.version !== mtlValue.version || value.cacheVersion !== textureData._version || this.equalsTextureTransform(value.transform, mtlValue) === false) {
					value.id = mtlValue.id;
					value.version = mtlValue.version;
					value.cacheVersion = textureData._version;
					value.transform.offset.copy(mtlValue.offset);
					value.transform.repeat.copy(mtlValue.repeat);
					value.transform.center.copy(mtlValue.center);
					value.transform.rotation = mtlValue.rotation;
					value.transform.matrix.copy(mtlValue.matrix);
					changed = true;
				}
			} else {
				values[i] = mtlValue;
				changed = true;
			}
		}
		return changed === false;
	}
	/**
	* Returns `true` if the given render object has not changed its state.
	*
	* @param {RenderObject} renderObject - The render object.
	* @param {Array<Object>} lightsData - The lights data of the current material lights.
	* @param {number} renderId - The current render ID.
	* @return {boolean} Whether the given render object is equal to its cached state or not.
	*/
	equals(renderObject, lightsData, renderId) {
		const { object, material, geometry } = renderObject;
		const renderObjectData = this.getRenderObjectData(renderObject);
		if (renderObjectData.worldMatrix.equals(object.matrixWorld) !== true) {
			renderObjectData.worldMatrix.copy(object.matrixWorld);
			return false;
		}
		const materialData = this.getMaterialData(renderObject.material);
		if (materialData._renderId !== renderId) {
			materialData._renderId = renderId;
			if (this.equalsMaterialData(material, materialData) === false) materialData._version++;
		}
		if (renderObjectData.materialVersion !== materialData._version) {
			renderObjectData.materialVersion = materialData._version;
			return false;
		}
		const outputTargetData = this.getOutputTargetData(renderObjectData.outputTarget, renderObject.context);
		if (renderObjectData.outputTargetVersion !== outputTargetData._version) {
			renderObjectData.outputTargetVersion = outputTargetData._version;
			return false;
		}
		if (renderObjectData.geometryId !== geometry.id) {
			renderObjectData.geometryId = geometry.id;
			renderObjectData.geometryVersion = this.getGeometryData(geometry)._version;
			return false;
		}
		const geometryData = this.getGeometryData(renderObject.geometry);
		if (geometryData._renderId !== renderId) {
			geometryData._renderId = renderId;
			let changed = false;
			const attributes = geometry.attributes;
			const storedAttributes = geometryData.attributes;
			let currentAttributeCount = 0;
			let storedAttributeCount = 0;
			for (const _ in attributes) currentAttributeCount++;
			for (const name in storedAttributes) {
				storedAttributeCount++;
				const storedAttributeData = storedAttributes[name];
				const attribute = attributes[name];
				if (attribute === void 0) {
					delete storedAttributes[name];
					changed = true;
					continue;
				}
				const id = attribute.isInterleavedBufferAttribute ? attribute.data.uuid : attribute.id;
				const version = attribute.isInterleavedBufferAttribute ? attribute.data.version : attribute.version;
				if (storedAttributeData.id !== id || storedAttributeData.version !== version) {
					storedAttributeData.id = id;
					storedAttributeData.version = version;
					changed = true;
				}
			}
			if (storedAttributeCount !== currentAttributeCount) {
				geometryData.attributes = this.getAttributesData(attributes);
				changed = true;
			}
			const index = geometry.index;
			const currentIndexId = index ? index.id : null;
			const currentIndexVersion = index ? index.version : null;
			if (geometryData.indexId !== currentIndexId || geometryData.indexVersion !== currentIndexVersion) {
				geometryData.indexId = currentIndexId;
				geometryData.indexVersion = currentIndexVersion;
				changed = true;
			}
			if (geometryData.drawRange.start !== geometry.drawRange.start || geometryData.drawRange.count !== geometry.drawRange.count) {
				geometryData.drawRange.start = geometry.drawRange.start;
				geometryData.drawRange.count = geometry.drawRange.count;
				changed = true;
			}
			if (changed === true) geometryData._version++;
		}
		if (renderObjectData.geometryVersion !== geometryData._version) {
			renderObjectData.geometryVersion = geometryData._version;
			return false;
		}
		if (renderObjectData.morphTargetInfluences) {
			let morphChanged = false;
			for (let i = 0; i < renderObjectData.morphTargetInfluences.length; i++) if (renderObjectData.morphTargetInfluences[i] !== object.morphTargetInfluences[i]) {
				renderObjectData.morphTargetInfluences[i] = object.morphTargetInfluences[i];
				morphChanged = true;
			}
			if (morphChanged) return false;
		}
		if (object.isInstancedMesh === true) {
			const instanceColorVersion = object.instanceColor !== null ? object.instanceColor.version : null;
			const morphTextureVersion = object.morphTexture !== null ? object.morphTexture.version : null;
			if (renderObjectData.instanceMatrix !== object.instanceMatrix || renderObjectData.instanceMatrixVersion !== object.instanceMatrix.version || renderObjectData.instanceColor !== object.instanceColor || renderObjectData.instanceColorVersion !== instanceColorVersion || renderObjectData.morphTextureVersion !== morphTextureVersion) {
				renderObjectData.instanceMatrix = object.instanceMatrix;
				renderObjectData.instanceMatrixVersion = object.instanceMatrix.version;
				renderObjectData.instanceColor = object.instanceColor;
				renderObjectData.instanceColorVersion = instanceColorVersion;
				renderObjectData.morphTextureVersion = morphTextureVersion;
				return false;
			}
		}
		if (object.isBatchedMesh === true) {
			const colorsTextureVersion = object._colorsTexture !== null ? object._colorsTexture.version : null;
			if (renderObjectData.matricesTextureId !== object._matricesTexture.id || renderObjectData.matricesTextureVersion !== object._matricesTexture.version || renderObjectData.colorsTextureVersion !== colorsTextureVersion || renderObjectData.indirectTextureVersion !== object._indirectTexture.version) {
				renderObjectData.matricesTextureId = object._matricesTexture.id;
				renderObjectData.matricesTextureVersion = object._matricesTexture.version;
				renderObjectData.colorsTextureVersion = colorsTextureVersion;
				renderObjectData.indirectTextureVersion = object._indirectTexture.version;
				return false;
			}
		}
		if (renderObjectData.lights) for (let i = 0; i < lightsData.length; i++) {
			const lightData = renderObjectData.lights[i];
			const currentLightData = lightsData[i];
			if (lightData.map !== currentLightData.map || lightData.cacheVersion !== currentLightData.cacheVersion || lightData.shadowMapWidth !== currentLightData.shadowMapWidth || lightData.shadowMapHeight !== currentLightData.shadowMapHeight) {
				lightData.map = currentLightData.map;
				lightData.cacheVersion = currentLightData.cacheVersion;
				lightData.shadowMapWidth = currentLightData.shadowMapWidth;
				lightData.shadowMapHeight = currentLightData.shadowMapHeight;
				return false;
			}
		}
		const scene = renderObject.scene;
		if (scene.environment !== null && material.envMap === null) {
			const environmentVersion = this.getTextureData(scene.environment)._version;
			if (renderObjectData.environmentIntensity !== scene.environmentIntensity || renderObjectData.environmentRotation.equals(scene.environmentRotation) === false || renderObjectData.environmentVersion !== environmentVersion) {
				renderObjectData.environmentIntensity = scene.environmentIntensity;
				renderObjectData.environmentRotation.copy(scene.environmentRotation);
				renderObjectData.environmentVersion = environmentVersion;
				return false;
			}
		}
		if (renderObjectData.center) {
			if (renderObjectData.center.equals(object.center) === false) {
				renderObjectData.center.copy(object.center);
				return false;
			}
		}
		if (renderObject.bundle !== null) renderObjectData.version = renderObject.bundle.version;
		return true;
	}
	/**
	* Returns the lights data for the given material lights.
	*
	* @param {Array<Light>} materialLights - The material lights.
	* @param {Array<Object>} lights - The target array that receives the lights data.
	* @return {Array<Object>} The lights data for the given material lights.
	*/
	getLightsData(materialLights, lights) {
		lights.length = 0;
		for (const light of materialLights) {
			let data = null;
			if (light.isSpotLight === true && light.map !== null) data = {
				map: light.map.version,
				cacheVersion: this.getTextureData(light.map)._version
			};
			if (light.castShadow === true && light.shadow !== void 0) {
				if (data === null) data = {};
				data.shadowMapWidth = light.shadow.mapSize.width;
				data.shadowMapHeight = light.shadow.mapSize.height;
			}
			if (data !== null) lights.push(data);
		}
		return lights;
	}
	/**
	* Returns the lights for the given lights node and render ID.
	*
	* @param {LightsNode} lightsNode - The lights node.
	* @param {number} renderId - The render ID.
	* @return {Array<Object>} The lights for the given lights node and render ID.
	*/
	getLights(lightsNode, renderId) {
		let cached = _lightsCache.get(lightsNode);
		if (cached === void 0) {
			cached = {
				renderId: -1,
				lightsData: []
			};
			_lightsCache.set(lightsNode, cached);
		}
		if (cached.renderId === renderId) return cached.lightsData;
		cached.renderId = renderId;
		this.getLightsData(lightsNode.getBuiltinLights(), cached.lightsData);
		return cached.lightsData;
	}
	/**
	* Returns `true` if a vertex buffer or the index of the given render object
	* has been disposed since the last check.
	*
	* @param {RenderObject} renderObject - The render object.
	* @param {Object} renderObjectData - The cached render object data.
	* @return {boolean} Whether attributes of the render object have been disposed or not.
	*/
	hasDisposedAttributes(renderObject, renderObjectData) {
		const attributes = renderObject._geometries.attributes;
		for (const vertexBuffer of renderObject.getVertexBuffers()) if (attributes.has(vertexBuffer) === false) return true;
		const index = renderObject.getIndex();
		if (index !== null && attributes.has(index) === false) return true;
		renderObjectData.attributesDisposeVersion = attributes.disposeVersion;
		return false;
	}
	/**
	* Checks if the given render object requires a refresh.
	*
	* @param {RenderObject} renderObject - The render object.
	* @param {NodeFrame} nodeFrame - The current node frame.
	* @return {number} The refresh type, see {@link RenderObjectRefreshType}.
	*/
	needsRefresh(renderObject, nodeFrame) {
		if (this.hasNode || this.hasAnimation || this.hasDynamicInstancing(renderObject.object) || this.firstInitialization(renderObject) || this.needsVelocity(nodeFrame.renderer)) return RenderObjectRefreshType.FULL;
		const { renderId } = nodeFrame;
		let refreshType = RenderObjectRefreshType.NONE;
		if (this.renderId !== renderId) {
			this.renderId = renderId;
			refreshType = RenderObjectRefreshType.SHARED;
		}
		const renderObjectData = this.getRenderObjectData(renderObject);
		const outputTarget = this.getOutputTarget(nodeFrame.renderer);
		if (renderObjectData.outputTarget !== outputTarget) {
			renderObjectData.outputTarget = outputTarget;
			refreshType = RenderObjectRefreshType.FULL;
		}
		const attributes = renderObject._geometries.attributes;
		if (renderObjectData.attributesDisposeVersion !== attributes.disposeVersion) {
			if (this.hasDisposedAttributes(renderObject, renderObjectData)) refreshType = RenderObjectRefreshType.FULL;
		}
		const isStatic = renderObject.object.static === true;
		const isBundle = renderObject.bundle !== null && renderObject.bundle.static === true && renderObjectData.version === renderObject.bundle.version;
		if (isStatic || isBundle) return refreshType;
		const lightsData = this.getLights(renderObject.lightsNode, renderId);
		if (this.equals(renderObject, lightsData, renderId) === false) refreshType = RenderObjectRefreshType.FULL;
		return refreshType;
	}
};
var ALPHA_HASH_SCALE = .05;
var hash2D = /*@__PURE__*/ Fn(([value]) => {
	return fract(mul(1e4, sin(mul(17, value.x).add(mul(.1, value.y)))).mul(add(.1, abs(sin(mul(13, value.y).add(value.x))))));
}, {
	value: "vec2",
	return: "float"
});
var hash3D = /*@__PURE__*/ Fn(([value]) => {
	return hash2D(vec2(hash2D(value.xy), value.z));
}, {
	value: "vec3",
	return: "float"
});
var getAlphaHashThreshold = /*@__PURE__*/ Fn(([position]) => {
	const maxDeriv = max(length(dFdx(position.xyz)), length(dFdy(position.xyz)));
	const pixScale = float(1).div(float(ALPHA_HASH_SCALE).mul(maxDeriv)).toVar("pixScale");
	const pixScales = vec2(exp2(floor(log2(pixScale))), exp2(ceil(log2(pixScale))));
	const alpha = vec2(hash3D(floor(pixScales.x.mul(position.xyz))), hash3D(floor(pixScales.y.mul(position.xyz))));
	const lerpFactor = fract(log2(pixScale));
	const x = add(mul(lerpFactor.oneMinus(), alpha.x), mul(lerpFactor, alpha.y));
	const a = min(lerpFactor, lerpFactor.oneMinus());
	const cases = vec3(x.mul(x).div(mul(2, a).mul(sub(1, a))), x.sub(mul(.5, a)).div(sub(1, a)), sub(1, sub(1, x).mul(sub(1, x)).div(mul(2, a).mul(sub(1, a)))));
	return clamp(x.lessThan(a.oneMinus()).select(x.lessThan(a).select(cases.x, cases.y), cases.z), 1e-6, 1);
}, {
	position: "vec3",
	return: "float"
});
/**
* An attribute node for representing vertex colors.
*
* @augments AttributeNode
*/
var VertexColorNode = class extends AttributeNode {
	static get type() {
		return "VertexColorNode";
	}
	/**
	* Constructs a new vertex color node.
	*
	* @param {number} index - The attribute index.
	*/
	constructor(index) {
		super(null, "vec4");
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isVertexColorNode = true;
		/**
		* The attribute index to enable more than one sets of vertex colors.
		*
		* @type {number}
		* @default 0
		*/
		this.index = index;
	}
	/**
	* Overwrites the default implementation by honoring the attribute index.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The attribute name.
	*/
	getAttributeName() {
		const index = this.index;
		return "color" + (index > 0 ? index : "");
	}
	generate(builder) {
		const attributeName = this.getAttributeName(builder);
		const geometryAttribute = builder.hasGeometryAttribute(attributeName);
		let result;
		if (geometryAttribute === true) result = super.generate(builder);
		else result = builder.generateConst(this.nodeType, new Vector4(1, 1, 1, 1));
		return result;
	}
	serialize(data) {
		super.serialize(data);
		data.index = this.index;
	}
	deserialize(data) {
		super.deserialize(data);
		this.index = data.index;
	}
};
/**
* TSL function for creating a vertex color node. If the geometry has no matching
* color attribute, the node returns white.
*
* @tsl
* @function
* @param {number} [index=0] - The attribute index.
* @returns {VertexColorNode}
*/
var vertexColor = (index = 0) => new VertexColorNode(index);
/**
* Base class for all node materials.
*
* @augments Material
*/
var NodeMaterial = class extends Material {
	static get type() {
		return "NodeMaterial";
	}
	/**
	* Represents the type of the node material.
	*
	* @type {string}
	*/
	get type() {
		return this.constructor.type;
	}
	set type(_value) {}
	/**
	* Constructs a new node material.
	*/
	constructor() {
		super();
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isNodeMaterial = true;
		/**
		* Whether this material is affected by fog or not.
		*
		* @type {boolean}
		* @default true
		*/
		this.fog = true;
		/**
		* Whether this material is affected by lights or not.
		*
		* @type {boolean}
		* @default false
		*/
		this.lights = false;
		/**
		* Node materials which set their `lights` property to `true`
		* are affected by all lights of the scene. Sometimes selective
		* lighting is wanted which means only _some_ lights in the scene
		* affect a material. This can be achieved by creating an instance
		* of {@link LightsNode} with a list of selective
		* lights and assign the node to this property.
		*
		* ```js
		* const customLightsNode = lights( [ light1, light2 ] );
		* material.lightsNode = customLightsNode;
		* ```
		*
		* @type {?LightsNode}
		* @default null
		*/
		this.lightsNode = null;
		/**
		* The environment of node materials can be defined by an environment
		* map assigned to the `envMap` property or by `Scene.environment`
		* if the node material is a PBR material. This node property allows to overwrite
		* the default behavior and define the environment with a custom node.
		*
		* ```js
		* material.envNode = pmremTexture( renderTarget.texture );
		* ```
		*
		* @type {?Node<vec3>}
		* @default null
		*/
		this.envNode = null;
		/**
		* The lighting of node materials might be influenced by ambient occlusion.
		* The default AO is inferred from an ambient occlusion map assigned to `aoMap`
		* and the respective `aoMapIntensity`. This node property allows to overwrite
		* the default and define the ambient occlusion with a custom node instead. A value
		* of `1` means no occlusion and `0` full occlusion.
		*
		* If you don't want to overwrite the ambient occlusion but modify the existing
		* value instead, use {@link materialAO}.
		*
		* @type {?Node<float>}
		* @default null
		*/
		this.aoNode = null;
		/**
		* The lighting of node materials might be influenced by a light map. The default
		* light map is inferred from a light map assigned to `lightMap` and the respective
		* `lightMapIntensity`. This node property allows to overwrite the default and define
		* the light map with a custom node instead, e.g. the output of a denoiser.
		*
		* @type {?Node<vec3>}
		* @default null
		*/
		this.lightMapNode = null;
		/**
		* The diffuse color of node materials is by default inferred from the
		* `color` and `map` properties. This node property allows to overwrite the default
		* and define the diffuse color with a node instead.
		*
		* ```js
		* material.colorNode = color( 0xff0000 ); // define red color
		* ```
		*
		* If you don't want to overwrite the diffuse color but modify the existing
		* values instead, use {@link materialColor}.
		*
		* ```js
		* material.colorNode = materialColor.mul( color( 0xff0000 ) ); // give diffuse colors a red tint
		* ```
		*
		* @type {?Node<vec3>}
		* @default null
		*/
		this.colorNode = null;
		/**
		* The normals of node materials are by default inferred from the `normalMap`/`normalScale`
		* or `bumpMap`/`bumpScale` properties. This node property allows to overwrite the default
		* and define the normals with a node instead. The node must return a normal in view space,
		* e.g. `transformNormalToView( normal )` for a normal in local space.
		*
		* If you don't want to overwrite the normals but modify the existing values instead,
		* use {@link materialNormal}.
		*
		* @type {?Node<vec3>}
		* @default null
		*/
		this.normalNode = null;
		/**
		* The opacity of node materials is by default inferred from the `opacity`
		* and `alphaMap` properties. This node property allows to overwrite the default
		* and define the opacity with a node instead.
		*
		* If you don't want to overwrite the opacity but modify the existing
		* value instead, use {@link materialOpacity}.
		*
		* @type {?Node<float>}
		* @default null
		*/
		this.opacityNode = null;
		/**
		* This node can be used to implement a variety of filter-like effects. The idea is
		* to store the current rendering into a texture e.g. via `viewportSharedTexture()`, use it
		* to create an arbitrary effect and then assign the node composition to this property.
		* Everything behind the object using this material will now be affected by a filter.
		*
		* ```js
		* const material = new NodeMaterial()
		* material.transparent = true;
		*
		* // everything behind the object will be monochromatic
		* material.backdropNode = saturation( viewportSharedTexture().rgb, 0 );
		* ```
		*
		* If the material is lit, the backdrop is composed inside the lighting. Otherwise, it
		* replaces the outgoing light (mixed by `backdropAlphaNode` if set).
		*
		* @type {?Node<vec3>}
		* @default null
		*/
		this.backdropNode = null;
		/**
		* This node allows to modulate the influence of `backdropNode` to the outgoing light.
		*
		* @type {?Node<float>}
		* @default null
		*/
		this.backdropAlphaNode = null;
		/**
		* The alpha test of node materials is by default inferred from the `alphaTest`
		* property. This node property allows to overwrite the default and define the
		* alpha test with a node instead.
		*
		* If you don't want to overwrite the alpha test but modify the existing
		* value instead, use {@link materialAlphaTest}.
		*
		* @type {?Node<float>}
		* @default null
		*/
		this.alphaTestNode = null;
		/**
		* Discards the fragment if the mask value is `false`.
		*
		* @type {?Node<bool>}
		* @default null
		*/
		this.maskNode = null;
		/**
		* This node can be used to implement a shadow mask for the material.
		*
		* @type {?Node<bool>}
		* @default null
		*/
		this.maskShadowNode = null;
		/**
		* The local vertex positions are computed based on multiple factors like the
		* attribute data, morphing, skinning, instancing or batching. This node property
		* allows to overwrite the default and define local vertex positions with nodes instead.
		*
		* If you don't want to overwrite the vertex positions but modify the existing
		* values instead, use {@link positionLocal}.
		*
		*```js
		* material.positionNode = positionLocal.add( displace );
		* ```
		*
		* @type {?Node<vec3>}
		* @default null
		*/
		this.positionNode = null;
		/**
		* This node property is intended for logic which modifies geometry data once or per animation step.
		* Apps usually place such logic randomly in initialization routines or in the animation loop.
		* `geometryNode` is intended as a dedicated API so there is an intended spot where geometry modifications
		* can be implemented.
		*
		* The idea is to assign a `Fn` definition that holds the geometry modification logic. A typical example
		* would be a GPU based particle system that provides a node material for usage on app level. The particle
		* simulation would be implemented as compute shaders and managed inside a `Fn` function. This function is
		* eventually assigned to `geometryNode`.
		*
		* @type {?Function}
		* @default null
		*/
		this.geometryNode = null;
		/**
		* Allows to overwrite depth values in the fragment shader.
		*
		* @type {?Node<float>}
		* @default null
		*/
		this.depthNode = null;
		/**
		* Allows to overwrite the position used to look up shadow maps when this material
		* receives shadows. The default is {@link positionWorld}, the vertex position
		* in world space.
		*
		* @type {?Node<vec3>}
		* @default null
		*/
		this.receivedShadowPositionNode = null;
		/**
		* Allows to overwrite the local vertex position used when rendering this object
		* into shadow maps. The default is {@link NodeMaterial#positionNode} if set,
		* otherwise {@link positionLocal}, the vertex position in local space.
		*
		* @type {?Node<vec3>}
		* @default null
		*/
		this.castShadowPositionNode = null;
		/**
		* This node can be used to influence how an object using this node material
		* receive shadows.
		*
		* ```js
		* const totalShadows = float( 1 ).toVar();
		* material.receivedShadowNode = Fn( ( [ shadow ] ) => {
		* 	totalShadows.mulAssign( shadow );
		* 	//return float( 1 ); // bypass received shadows
		* 	return shadow.mix( color( 0xff0000 ), 1 ); // modify shadow color
		* } );
		*
		* @type {?(Function|FunctionNode<vec4>)}
		* @default null
		*/
		this.receivedShadowNode = null;
		/**
		* This node can be used to influence how an object using this node material
		* casts shadows. To apply a color to shadows, enable `renderer.shadowMap.transmitted`
		* and do:
		*
		* ```js
		* material.castShadowNode = vec4( 1, 0, 0, 1 );
		* ```
		*
		* Which can be nice to fake colored shadows of semi-transparent objects. It
		* is also common to use the property with `Fn` function so checks are performed
		* per fragment.
		*
		* ```js
		* materialCustomShadow.castShadowNode = Fn( () => {
		* 	hash( vertexIndex ).greaterThan( 0.5 ).discard();
		* 	return materialColor;
		* } )();
		*  ```
		*
		* @type {?Node<vec4>}
		* @default null
		*/
		this.castShadowNode = null;
		/**
		* This node can be used to overwrite the final output of the material.
		*
		* Unlike {@link NodeMaterial#fragmentNode}, the built-in material logic
		* (diffuse color, lighting, etc.) is still evaluated; assigning a node
		* only replaces the resulting output color.
		*
		* @type {?Node<vec4>}
		* @default null
		*/
		this.outputNode = null;
		/**
		* MRT configuration is done on renderer or pass level. This node allows to
		* overwrite what values are written into MRT targets on material level. This
		* can be useful for implementing selective FX features that should only affect
		* specific objects.
		*
		* @type {?MRTNode}
		* @default null
		*/
		this.mrtNode = null;
		/**
		* This node property can be used if you need complete freedom in implementing
		* the fragment shader. Assigning a node will replace the built-in material
		* logic used in the fragment stage.
		*
		* @type {?Node<vec4>}
		* @default null
		*/
		this.fragmentNode = null;
		/**
		* This node property can be used if you need complete freedom in implementing
		* the vertex shader. Assigning a node will replace the built-in material logic
		* used in the vertex stage. The node must return the vertex position in clip space.
		*
		* @type {?Node<vec4>}
		* @default null
		*/
		this.vertexNode = null;
		/**
		* This node can be used as a global context management component for this material.
		*
		* @type {?ContextNode}
		* @default null
		*/
		this.contextNode = null;
	}
	/**
	* Returns an array of child nodes for this material.
	*
	* @private
	* @returns {Array<{property: string, childNode: Node}>}
	*/
	_getNodeChildren() {
		const children = [];
		for (const property of Object.getOwnPropertyNames(this)) {
			if (property.startsWith("_") === true) continue;
			const object = this[property];
			if (object && object.isNode === true) children.push({
				property,
				childNode: object
			});
		}
		return children;
	}
	/**
	* Allows to define a custom cache key that influence the material key computation
	* for render objects.
	*
	* @return {string} The custom cache key.
	*/
	customProgramCacheKey() {
		const values = [];
		for (const { property, childNode } of this._getNodeChildren()) values.push(hashString(property.slice(0, -4)), childNode.getCacheKey(true));
		return this.type + hashArray(values);
	}
	/**
	* Builds this material with the given node builder.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	build(builder) {
		this.setup(builder);
	}
	/**
	* Setups a node material observer with the given builder.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {NodeMaterialObserver} The node material observer.
	*/
	setupObserver(builder) {
		return new NodeMaterialObserver(builder);
	}
	/**
	* Setups the vertex and fragment stage of this node material.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	setup(builder) {
		builder.context.setupNormal = () => subBuild(this.setupNormal(builder), "NORMAL", "vec3");
		builder.context.setupPositionView = () => this.setupPositionView(builder);
		builder.context.setupModelViewProjection = () => this.setupModelViewProjection(builder);
		const renderer = builder.renderer;
		const renderTarget = renderer.getRenderTarget();
		builder.addStack();
		const mvp = this.setupVertex(builder);
		const vertexNode = subBuild(this.vertexNode || mvp, "VERTEX");
		builder.context.clipSpace = vertexNode;
		builder.stack.outputNode = vertexNode;
		this.setupHardwareClipping(builder);
		if (this.geometryNode !== null) builder.stack.outputNode = builder.stack.outputNode.bypass(this.geometryNode);
		builder.addFlow("vertex", builder.removeStack());
		builder.addStack();
		let resultNode;
		const clippingNode = this.setupClipping(builder);
		if (this.depthWrite === true || this.depthTest === true) {
			if (renderTarget !== null) {
				if (renderTarget.depthBuffer === true) this.setupDepth(builder);
			} else if (renderer.depth === true) this.setupDepth(builder);
		}
		if (this.fragmentNode === null) {
			this.setupDiffuseColor(builder);
			this.setupAmbientOcclusion(builder);
			this.setupVariants(builder);
			const outgoingLightNode = this.setupLighting(builder);
			if (clippingNode !== null) builder.stack.addToStack(clippingNode);
			const basicOutput = vec4(outgoingLightNode, diffuseColor.a).max(0);
			resultNode = this.setupOutput(builder, basicOutput);
			output.assign(resultNode);
			const isCustomOutput = this.outputNode !== null;
			if (isCustomOutput) resultNode = this.outputNode;
			if (builder.context.getOutput) resultNode = builder.context.getOutput(resultNode, builder);
			if (renderTarget !== null) {
				const rendererMRT = renderer.getMRT();
				const materialMRT = this.mrtNode;
				const needsMRT = renderTarget.textures.length > 1 && resultNode.isOutputStructNode !== true;
				if (rendererMRT !== null || materialMRT !== null || needsMRT) {
					if (isCustomOutput) output.assign(resultNode);
					let mrtNode = mrt({ [renderTarget.texture.name]: output });
					if (rendererMRT !== null) mrtNode = mrtNode.merge(rendererMRT);
					if (materialMRT !== null) mrtNode = mrtNode.merge(materialMRT);
					resultNode = mrtNode;
				}
			}
		} else {
			let fragmentNode = this.fragmentNode;
			if (fragmentNode.isOutputStructNode !== true) fragmentNode = fragmentNode.convert(builder.getOutputType());
			resultNode = this.setupOutput(builder, fragmentNode);
		}
		builder.stack.outputNode = resultNode;
		builder.addFlow("fragment", builder.removeStack());
		builder.observer = this.setupObserver(builder);
	}
	/**
	* Setups the clipping node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {ClippingNode} The clipping node.
	*/
	setupClipping(builder) {
		if (builder.clippingContext === null) return null;
		const { unionPlanes, intersectionPlanes } = builder.clippingContext;
		let result = null;
		if (unionPlanes.length > 0 || intersectionPlanes.length > 0) {
			const samples = builder.renderer.currentSamples;
			if (this.alphaToCoverage && samples > 0) result = clippingAlpha();
			else builder.stack.addToStack(clipping());
		}
		return result;
	}
	/**
	* Setups the hardware clipping if available on the current device.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	setupHardwareClipping(builder) {
		builder.hardwareClipping = false;
		if (builder.clippingContext === null) return;
		const candidateCount = builder.clippingContext.unionPlanes.length;
		if (candidateCount > 0 && candidateCount <= 8 && builder.isAvailable("clipDistance")) {
			builder.stack.addToStack(hardwareClipping());
			builder.hardwareClipping = true;
		}
	}
	/**
	* Setups the depth of this material.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	setupDepth(builder) {
		const { renderer, camera } = builder;
		let depthNode = this.depthNode;
		if (depthNode === null) {
			const mrt = renderer.getMRT();
			if (mrt && mrt.has("depth")) depthNode = mrt.get("depth");
			else if (renderer.logarithmicDepthBuffer === true) {
				if (camera.isOrthographicCamera !== true) depthNode = viewZToLogarithmicDepth(positionView.z, cameraNear, cameraFar);
				else depthNode = viewZToOrthographicDepth(positionView.z, cameraNear, cameraFar);
			}
		}
		if (depthNode !== null) depth.assign(depthNode).toStack();
	}
	/**
	* Setups the position node in view space. This method exists
	* so derived node materials can modify the implementation e.g. sprite materials.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node<vec3>} The position in view space.
	*/
	setupPositionView() {
		return modelViewMatrix.mul(positionLocal).xyz;
	}
	/**
	* Setups the position in clip space.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node<vec4>} The position in clip space.
	*/
	setupModelViewProjection() {
		return cameraProjectionMatrix.mul(positionView);
	}
	/**
	* Setups the logic for the vertex stage.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node<vec4>} The position in clip space.
	*/
	setupVertex(builder) {
		builder.addStack();
		this.setupPosition(builder);
		builder.context.position = builder.removeStack();
		return modelViewProjection;
	}
	/**
	* Setups the computation of the position in local space.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node<vec3>} The position in local space.
	*/
	setupPosition(builder) {
		const { object, geometry } = builder;
		if (geometry.morphAttributes.position || geometry.morphAttributes.normal || geometry.morphAttributes.color) morphReference(object);
		if (object.isSkinnedMesh === true) skinning(object);
		if (this.displacementMap) {
			const displacementMap = materialReference("displacementMap", "texture");
			const displacementScale = materialReference("displacementScale", "float");
			const displacementBias = materialReference("displacementBias", "float");
			positionLocal.addAssign(normalLocal.normalize().mul(displacementMap.x.mul(displacementScale).add(displacementBias)));
		}
		if (object.isBatchedMesh) batch(object);
		if (object.isInstancedMesh && object.instanceMatrix && object.instanceMatrix.isInstancedBufferAttribute === true) instancedMesh(object);
		if (this.positionNode !== null) positionLocal.assign(subBuild(this.positionNode, "POSITION", "vec3"));
		return positionLocal;
	}
	/**
	* Setups the computation of the material's diffuse color.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	setupDiffuseColor(builder) {
		const { object, geometry } = builder;
		if (this.maskNode !== null) bool(this.maskNode).not().discard();
		let colorNode = this.colorNode ? vec4(this.colorNode) : materialColor;
		let vertexColorNode = null;
		if (this.vertexColors === true && geometry.hasAttribute("color")) vertexColorNode = vertexColor();
		if (object.instanceColor) vertexColorNode = vertexColorNode !== null ? vertexColorNode.mul(instanceColor) : instanceColor;
		if (object.isBatchedMesh && object._colorsTexture) vertexColorNode = vertexColorNode !== null ? vertexColorNode.mul(batchColor) : batchColor;
		if (this.vertexColors === true && geometry.morphAttributes.color !== void 0) vertexColorNode = morphColor(vec4(vertexColorNode !== null ? vertexColorNode : 1));
		if (vertexColorNode !== null) colorNode = colorNode.mul(vertexColorNode);
		diffuseColor.assign(colorNode);
		const opacityNode = this.opacityNode ? float(this.opacityNode) : materialOpacity;
		diffuseColor.a.assign(diffuseColor.a.mul(opacityNode));
		let alphaTestNode = null;
		if (this.alphaTestNode !== null || this.alphaTest > 0) {
			alphaTestNode = this.alphaTestNode !== null ? float(this.alphaTestNode) : materialAlphaTest;
			if (this.alphaToCoverage === true) {
				diffuseColor.a = smoothstep(alphaTestNode, alphaTestNode.add(fwidth(diffuseColor.a)), diffuseColor.a);
				diffuseColor.a.lessThanEqual(0).discard();
			} else diffuseColor.a.lessThanEqual(alphaTestNode).discard();
		}
		if (this.alphaHash === true) diffuseColor.a.lessThan(getAlphaHashThreshold(positionLocal)).discard();
		if (builder.isOpaque()) diffuseColor.a.assign(1);
	}
	/**
	* Abstract interface method that can be implemented by derived materials
	* to setup material-specific node variables.
	*
	* @abstract
	* @param {NodeBuilder} builder - The current node builder.
	*/
	setupVariants() {}
	/**
	* Setups the outgoing light node variable
	*
	* @return {Node<vec3>} The outgoing light node.
	*/
	setupOutgoingLight() {
		return this.lights === true ? vec3(0) : diffuseColor.rgb;
	}
	/**
	* Setups the normal node from the material.
	*
	* @return {Node<vec3>} The normal node.
	*/
	setupNormal() {
		return this.normalNode ? vec3(this.normalNode) : materialNormal;
	}
	/**
	* Setups the environment node from the material.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node<vec4>} The environment node.
	*/
	setupEnvironment() {
		let node = null;
		if (this.envNode) node = this.envNode;
		else if (this.envMap) node = this.envMap.isCubeTexture ? materialReference("envMap", "cubeTexture") : materialReference("envMap", "texture");
		return node;
	}
	/**
	* Setups the light map node from the material.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node<vec3>} The light map node.
	*/
	setupLightMap(builder) {
		let node = null;
		if (this.lightMapNode !== null) node = new IrradianceNode(vec3(this.lightMapNode));
		else if (builder.material.lightMap) node = new IrradianceNode(materialLightMap);
		return node;
	}
	/**
	* Setups the lights node based on the scene, environment and material.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Array<LightingNode>} The material lighting nodes.
	*/
	setupMaterialLightings(builder) {
		const materialLightsNode = [];
		const envNode = this.setupEnvironment(builder);
		if (envNode && envNode.isLightingNode) materialLightsNode.push(envNode);
		const lightMapNode = this.setupLightMap(builder);
		if (lightMapNode && lightMapNode.isLightingNode) materialLightsNode.push(lightMapNode);
		if (builder.context.ambientOcclusion) materialLightsNode.push(new AONode(builder.context.ambientOcclusion));
		return materialLightsNode;
	}
	/**
	* Setups the ambient occlusion node from the material.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node} The ambient occlusion node.
	*/
	setupAmbientOcclusion(builder) {
		let aoNode = this.aoNode;
		if (aoNode === null && builder.material.aoMap) aoNode = materialAO;
		const contextAONode = builder.context.ao;
		if (contextAONode && builder.material.transparent !== true) aoNode = aoNode !== null ? aoNode.mul(contextAONode) : contextAONode;
		if (aoNode !== null) {
			ambientOcclusion.assign(aoNode);
			builder.context.ambientOcclusion = ambientOcclusion;
		}
	}
	/**
	* This method should be implemented by most derived materials
	* since it defines the material's lighting model.
	*
	* @abstract
	* @param {NodeBuilder} builder - The current node builder.
	* @return {LightingModel} The lighting model.
	*/
	setupLightingModel() {}
	/**
	* Setups the outgoing light node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Node<vec3>} The outgoing light node.
	*/
	setupLighting(builder) {
		const { material } = builder;
		const { backdropNode, backdropAlphaNode, emissiveNode } = this;
		const sceneLighting = this.lights === true && builder.renderer.lighting.enabled;
		const lights = sceneLighting || this.lightsNode !== null;
		const materialLightings = sceneLighting ? this.setupMaterialLightings(builder) : [];
		const lightsNode = lights ? this.lightsNode || builder.lightsNode : null;
		let outgoingLightNode = this.setupOutgoingLight(builder);
		let lightingModel = null;
		let needsLighting = false;
		if (lightsNode) {
			lightingModel = this.setupLightingModel(builder) || null;
			needsLighting = materialLightings.length > 0 || (lightingModel !== null ? lightingModel.isRequired(lightsNode) : lightsNode.hasLights !== false);
		}
		if (needsLighting) outgoingLightNode = lightingContext(lightsNode, lightingModel, materialLightings, backdropNode, backdropAlphaNode);
		else if (backdropNode !== null) outgoingLightNode = vec3(backdropAlphaNode !== null ? mix(outgoingLightNode, backdropNode, backdropAlphaNode) : backdropNode);
		if (emissiveNode && emissiveNode.isNode === true || material.emissive && material.emissive.isColor === true) {
			emissive.assign(vec3(emissiveNode ? emissiveNode : materialEmissive));
			outgoingLightNode = outgoingLightNode.add(emissive);
		}
		return outgoingLightNode;
	}
	/**
	* Setup the fog.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node<vec4>} outputNode - The existing output node.
	* @return {Node<vec4>} The output node.
	*/
	setupFog(builder, outputNode) {
		const fogNode = builder.fogNode;
		if (fogNode) {
			output.assign(outputNode);
			outputNode = vec4(fogNode.toVar());
		}
		return outputNode;
	}
	/**
	* Setups premultiplied alpha.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node<vec4>} outputNode - The existing output node.
	* @return {Node<vec4>} The output node.
	*/
	setupPremultipliedAlpha(builder, outputNode) {
		return premultiplyAlpha(outputNode);
	}
	/**
	* Setups the output node.
	*
	* This method can be implemented by derived materials to extend the functionality
	* of the material's output or replace it altogether.
	*
	* ```js
	* class ColoredShadowMaterial extends MeshPhongNodeMaterial {
	*   constructor( parameters ) {
	*     super( parameters );
	*     this._shadeColor = uniform( new Color( parameters.shadeColor ?? 0xff0000 ) );
	*   }
	*
	*   setupOutput( builder, outputNode ) {
	*	   // Modify the native output of the MeshPhongNodeMaterial fragment shader
	*     const brightness = min( outputNode.r, 1.0 );
	*     const mixedColor = mix( this._shadeColor, diffuseColor.rgb, brightness );
	*	   // Return new output back into NodeMaterial flow
	*     return super.setupOutput( builder, vec4( mixedColor, outputNode.a ) );
	*   }
	* }
	* ```
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node<vec4>} outputNode - The existing output node.
	* @return {Node<vec4>} The output node.
	*/
	setupOutput(builder, outputNode) {
		if (this.fog === true) outputNode = this.setupFog(builder, outputNode);
		if (this.premultipliedAlpha === true) outputNode = this.setupPremultipliedAlpha(builder, outputNode);
		return outputNode;
	}
	/**
	* Most classic material types have a node pendant e.g. for `MeshBasicMaterial`
	* there is `MeshBasicNodeMaterial`. This utility method is intended for
	* defining all material properties of the classic type in the node type.
	*
	* @param {Material} material - The material to copy properties with their values to this node material.
	*/
	setDefaultValues(material) {
		for (const property in material) {
			const value = material[property];
			if (this[property] === void 0) {
				this[property] = value;
				if (value && value.clone) this[property] = value.clone();
			}
		}
		const descriptors = Object.getOwnPropertyDescriptors(material.constructor.prototype);
		for (const key in descriptors) if (Object.getOwnPropertyDescriptor(this.constructor.prototype, key) === void 0 && descriptors[key].get !== void 0) Object.defineProperty(this.constructor.prototype, key, descriptors[key]);
	}
	/**
	* Serializes this material to JSON.
	*
	* @param {?(Object|string)} meta - The meta information for serialization.
	* @return {Object} The serialized node.
	*/
	toJSON(meta) {
		const isRoot = meta === void 0 || typeof meta === "string";
		if (isRoot) meta = {
			textures: {},
			images: {},
			nodes: {}
		};
		const data = Material.prototype.toJSON.call(this, meta);
		data.inputNodes = {};
		for (const { property, childNode } of this._getNodeChildren()) data.inputNodes[property] = childNode.toJSON(meta).uuid;
		function extractFromCache(cache) {
			const values = [];
			for (const key in cache) {
				const data = cache[key];
				delete data.metadata;
				values.push(data);
			}
			return values;
		}
		if (isRoot) {
			const textures = extractFromCache(meta.textures);
			const images = extractFromCache(meta.images);
			const nodes = extractFromCache(meta.nodes);
			if (textures.length > 0) data.textures = textures;
			if (images.length > 0) data.images = images;
			if (nodes.length > 0) data.nodes = nodes;
		}
		return data;
	}
	/**
	* Copies the common properties of the given material to this instance.
	*
	* @param {Material} source - The material to copy.
	* @return {NodeMaterial} A reference to this node material.
	*/
	copy(source) {
		for (let prototype = Object.getPrototypeOf(this); prototype !== Object.prototype; prototype = Object.getPrototypeOf(prototype)) {
			const descriptors = Object.getOwnPropertyDescriptors(prototype);
			for (const property in descriptors) {
				if (property === "iridescenceThicknessRange") continue;
				if (descriptors[property].set !== void 0 && source[property] !== void 0) {
					const value = source[property];
					if (this[property] && this[property].copy !== void 0) this[property].copy(value);
					else this[property] = value;
				}
			}
		}
		for (const property in this) {
			if (/^(?:is[A-Z]|_)|^(?:id|uuid|version|type|userData|clippingPlanes)$/.test(property)) continue;
			if (this[property] !== void 0 && source[property] !== void 0) {
				const value = source[property];
				if (this[property] && this[property].copy !== void 0) this[property].copy(value);
				else this[property] = value;
			}
		}
		this.clippingPlanes = source.clippingPlanes ? source.clippingPlanes.map((plane) => plane.clone()) : null;
		this.userData = JSON.parse(JSON.stringify(source.userData));
		return this;
	}
};
var _camera = /*@__PURE__*/ new OrthographicCamera(-1, 1, 1, -1, 0, 1);
/**
* The purpose of this special geometry is to fill the entire viewport with a single triangle.
*
* Reference: {@link https://github.com/mrdoob/three.js/pull/21358}
*
* @private
* @augments BufferGeometry
*/
var QuadGeometry = class extends BufferGeometry {
	/**
	* Constructs a new quad geometry.
	*
	* @param {boolean} [flipY=false] - Whether the uv coordinates should be flipped along the vertical axis or not.
	*/
	constructor(flipY = false) {
		super();
		const uv = flipY === false ? [
			0,
			-1,
			0,
			1,
			2,
			1
		] : [
			0,
			2,
			0,
			0,
			2,
			0
		];
		this.setAttribute("position", new Float32BufferAttribute([
			-1,
			3,
			0,
			-1,
			-1,
			0,
			3,
			-1,
			0
		], 3));
		this.setAttribute("uv", new Float32BufferAttribute(uv, 2));
	}
};
var _geometry = /*@__PURE__*/ new QuadGeometry();
var _vertexNode = /*@__PURE__*/ vec4(array([
	-1,
	-1,
	3
]).element(vertexIndex), array([
	3,
	-1,
	-1
]).element(vertexIndex), 0, 1);
/**
* This module is a helper for passes which need to render a full
* screen effect which is quite common in context of post processing.
*
* The intended usage is to reuse a single quad mesh for rendering
* subsequent passes by just reassigning the `material` reference.
*
* Note: This module can only be used with `WebGPURenderer`.
*
* @augments Mesh
*/
var QuadMesh = class extends Mesh {
	/**
	* Constructs a new quad mesh.
	*
	* @param {NodeMaterial} material - The material to render the quad mesh with.
	*/
	constructor(material) {
		super(_geometry, material);
		/**
		* The camera to render the quad mesh with.
		*
		* @type {OrthographicCamera}
		* @readonly
		*/
		this.camera = _camera;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isQuadMesh = true;
	}
	/**
	* Async version of `render()`.
	*
	* @async
	* @deprecated
	* @param {Renderer} renderer - The renderer.
	* @return {Promise} A Promise that resolves when the render has been finished.
	*/
	async renderAsync(renderer) {
		warnOnce("QuadMesh: \"renderAsync()\" has been deprecated. Use \"render()\" and \"await renderer.init();\" when creating the renderer.");
		await renderer.init();
		renderer.render(this, _camera);
	}
	/**
	* Renders the quad mesh
	*
	* @param {Renderer} renderer - The renderer.
	*/
	render(renderer) {
		const previousVertexNode = this.material.vertexNode;
		this.material.vertexNode = _vertexNode;
		renderer.render(this, _camera);
		this.material.vertexNode = previousVertexNode;
	}
};
var _size$1 = /*@__PURE__*/ new Vector2();
/**
* `RTTNode` takes another node and uses it with a `QuadMesh` to render into a texture (RTT).
* This module is especially relevant in context of post processing where certain nodes require
* texture input for their effects. With the helper function `convertToTexture()` which is based
* on this module, the node system can automatically ensure texture input if required.
*
* @augments TextureNode
*/
var RTTNode = class extends TextureNode {
	static get type() {
		return "RTTNode";
	}
	/**
	* Constructs a new RTT node.
	*
	* @param {?Node} [node=null] - The node to render a texture with. If no node is applied, no resources are allocated and the node references the texture of its base node (used by clones).
	* @param {?number} [width=null] - The width of the internal render target. If no width is applied, the render target is automatically resized.
	* @param {?number} [height=null] - The height of the internal render target.
	* @param {Object} [options={}] - The options for the internal render target.
	* @param {number} [options.type=HalfFloatType] - The texture type.
	* @param {boolean} [options.autoUpdate=true] - Whether the texture should automatically be updated or not.
	* @param {number} [options.resolutionScale=1] - The resolution scale.
	*/
	constructor(node = null, width = null, height = null, options = {}) {
		const { autoUpdate = true, resolutionScale = 1 } = options;
		const renderTarget = node !== null ? new RenderTarget(width ?? 1, height ?? 1, {
			type: HalfFloatType,
			...options
		}) : null;
		super(renderTarget !== null ? renderTarget.texture : null, uv$1());
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isRTTNode = true;
		/**
		* The node to render a texture with.
		*
		* @type {?Node}
		*/
		this.node = node;
		/**
		* The width of the internal render target.
		* If not width is applied, the render target is automatically resized.
		*
		* @type {?number}
		* @default null
		*/
		this.width = width;
		/**
		* The height of the internal render target.
		*
		* @type {?number}
		* @default null
		*/
		this.height = height;
		/**
		* The render target
		*
		* @type {?RenderTarget}
		*/
		this.renderTarget = renderTarget;
		/**
		* Whether the texture requires an update or not.
		*
		* @type {boolean}
		* @default true
		*/
		this.textureNeedsUpdate = true;
		/**
		* Whether the texture should automatically be updated or not.
		*
		* @type {boolean}
		* @default true
		*/
		this.autoUpdate = autoUpdate;
		/**
		* The resolution scale
		*
		* @private
		* @type {number}
		* @default 1
		*/
		this._resolutionScale = resolutionScale;
		/**
		* The internal quad mesh for RTT.
		*
		* @private
		* @type {?QuadMesh}
		*/
		this._quadMesh = node !== null ? new QuadMesh(new NodeMaterial()) : null;
		/**
		* The renderer state saved and restored around the RTT render.
		* Kept per instance because nested RTT nodes must not share it.
		*
		* @private
		* @type {Object}
		*/
		this._rendererState = {};
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node updates
		* the texture once per frame in its {@link RTTNode#updateBefore} method.
		* Nodes without a node to render (e.g. clones) don't update.
		*
		* @type {string}
		* @default 'frame'
		*/
		this.updateBeforeType = node !== null ? NodeUpdateType.FRAME : NodeUpdateType.NONE;
	}
	/**
	* Whether the internal render target should automatically be resized or not.
	*
	* @type {boolean}
	* @readonly
	* @default true
	*/
	get autoResize() {
		return this.width === null;
	}
	setup(builder) {
		if (this._quadMesh !== null) {
			this._quadMesh.material.contextNode = context(builder.getSharedContext());
			this._quadMesh.material.fragmentNode = this.node;
			this._quadMesh.material.name = "RTT";
			this._quadMesh.material.needsUpdate = true;
		}
		return super.setup(builder);
	}
	/**
	* Sets the size of the internal render target.
	*
	* @param {number} width - The width to set.
	* @param {number} height - The height to set.
	*/
	setSize(width, height) {
		const effectiveWidth = Math.floor(width * this._resolutionScale);
		const effectiveHeight = Math.floor(height * this._resolutionScale);
		this.renderTarget.setSize(effectiveWidth, effectiveHeight);
		this.textureNeedsUpdate = true;
	}
	/**
	* Sets the resolution scale.
	* The resolution scale is a factor that is multiplied with the renderer's width and height.
	*
	* @param {number} resolutionScale - The resolution scale to set. A value of `1` means full resolution.
	* @returns {RTTNode} A reference to this node.
	*/
	setResolutionScale(resolutionScale) {
		this._resolutionScale = resolutionScale;
		if (this.autoResize === false) this.setSize(this.width, this.height);
		return this;
	}
	/**
	* Gets the resolution scale.
	*
	* @returns {number} The resolution scale.
	*/
	getResolutionScale() {
		return this._resolutionScale;
	}
	/**
	* Overwritten since the value is defined by the internal render target.
	*
	* @param {Texture} value - The texture value.
	*/
	set value(value) {
		const { renderTarget } = this.getBase();
		if (renderTarget && value !== renderTarget.texture) error("TSL: \"rtt()\" does not allow overwriting the value.");
	}
	/**
	* The texture of the internal render target.
	*
	* @type {Texture}
	*/
	get value() {
		const { renderTarget } = this.getBase();
		return renderTarget ? renderTarget.texture : null;
	}
	/**
	* Renders the node's output into the internal render target before the main render pass.
	* Handles automatic resizing of the render target when `autoResize` is enabled,
	* and skips rendering if neither `textureNeedsUpdate` nor `autoUpdate` is true.
	*
	* @param {NodeFrame} frame - The current node frame, providing access to the renderer and other frame data.
	*/
	updateBefore(frame) {
		const { renderer } = frame;
		if (this.textureNeedsUpdate === false && this.autoUpdate === false) return;
		this.textureNeedsUpdate = false;
		if (this.autoResize === true) {
			const size = renderer.getDrawingBufferSize(_size$1);
			const effectiveWidth = Math.floor(size.width * this._resolutionScale);
			const effectiveHeight = Math.floor(size.height * this._resolutionScale);
			if (effectiveWidth !== this.renderTarget.width || effectiveHeight !== this.renderTarget.height) {
				this.renderTarget.setSize(effectiveWidth, effectiveHeight);
				this.textureNeedsUpdate = true;
			}
		}
		let name = "RTT";
		const callName = this.name || this.node.name;
		if (callName) name = callName + " / " + name;
		this._quadMesh.name = name;
		resetRendererState(renderer, this._rendererState);
		renderer.setClearColor(this._rendererState.clearColor, this._rendererState.clearAlpha);
		renderer.setRenderTarget(this.renderTarget);
		this._quadMesh.render(renderer);
		restoreRendererState(renderer, this._rendererState);
	}
	clone() {
		const newNode = super.clone();
		newNode.referenceNode = this.getBase();
		return newNode;
	}
	/**
	* Frees internal resources. Should be called when the node is no longer in use.
	*/
	dispose() {
		if (this.renderTarget !== null) this.renderTarget.dispose();
		if (this._quadMesh !== null) this._quadMesh.material.dispose();
		super.dispose();
	}
};
/**
* TSL function for creating a RTT node.
*
* @tsl
* @function
* @param {Node} node - The node to render a texture with.
* @param {?number} [width=null] - The width of the internal render target. If no width is applied, the render target is automatically resized.
* @param {?number} [height=null] - The height of the internal render target.
* @param {Object} [options={}] - The options for the internal render target.
* @param {number} [options.type=HalfFloatType] - The texture type.
* @param {boolean} [options.autoUpdate=true] - Whether the texture should automatically be updated or not.
* @param {number} [options.resolutionScale=1] - The resolution scale.
* @returns {RTTNode}
*/
var rtt = (node, ...params) => new RTTNode(nodeObject(node), ...params);
/**
* TSL function for converting nodes to textures nodes.
*
* @tsl
* @function
* @param {Node} node - The node to render a texture with.
* @param {?number} [width=null] - The width of the internal render target. If no width is applied, the render target is automatically resized.
* @param {?number} [height=null] - The height of the internal render target.
* @param {Object} [options={}] - The options for the internal render target.
* @param {number} [options.type=HalfFloatType] - The texture type.
* @param {boolean} [options.autoUpdate=true] - Whether the texture should automatically be updated or not.
* @param {number} [options.resolutionScale=1] - The resolution scale.
* @returns {RTTNode}
*/
var convertToTexture = (node, ...params) => {
	if (node.isSampleNode || node.isTextureNode) return node;
	if (node.isPassNode) return node.getTextureNode();
	return rtt(node, ...params);
};
/**
* Returns `true` if the given depth value belongs to the background, i.e. the cleared
* far plane.
*
* @tsl
* @function
* @param {Node<float>} depth - The depth value.
* @return {Node<bool>} Whether the depth value belongs to the background.
*/
var isBackgroundDepth = /*@__PURE__*/ Fn(([depth], builder) => {
	return builder.renderer.reversedDepthBuffer === true ? depth.lessThanEqual(0) : depth.greaterThanEqual(1);
});
/**
* Returns `true` if the given depth value is in front of the reference depth value, i.e. closer
* to the camera.
*
* @tsl
* @function
* @param {Node<float>} depth - The depth value.
* @param {Node<float>} referenceDepth - The reference depth value.
* @return {Node<bool>} Whether the depth value is in front of the reference depth value.
*/
var isDepthInFront = /*@__PURE__*/ Fn(([depth, referenceDepth], builder) => {
	return builder.renderer.reversedDepthBuffer === true ? depth.greaterThan(referenceDepth) : depth.lessThan(referenceDepth);
}, {
	depth: "float",
	referenceDepth: "float",
	return: "bool"
});
/**
* Computes a position in view space based on a fragment's screen position expressed as uv coordinates, the fragments
* depth value and the camera's inverse projection matrix.
*
* @tsl
* @function
* @param {Node<vec2>} screenPosition - The fragment's screen position expressed as uv coordinates (origin at the top-left, like {@link screenUV}).
* @param {Node<float>} depth - The fragment's raw depth buffer value (not linearized).
* @param {Node<mat4>} projectionMatrixInverse - The camera's inverse projection matrix.
* @return {Node<vec3>} The fragments position in view space.
*/
var getViewPosition = /*@__PURE__*/ Fn(([screenPosition, depth, projectionMatrixInverse], builder) => {
	let clipSpacePosition;
	if (builder.renderer.coordinateSystem === 2001 || builder.renderer.reversedDepthBuffer === true) {
		screenPosition = vec2(screenPosition.x, screenPosition.y.oneMinus()).mul(2).sub(1);
		clipSpacePosition = vec4(vec3(screenPosition, depth), 1);
	} else clipSpacePosition = vec4(vec3(screenPosition.x, screenPosition.y.oneMinus(), depth).mul(2).sub(1), 1);
	const viewSpacePosition = vec4(projectionMatrixInverse.mul(clipSpacePosition));
	return viewSpacePosition.xyz.div(viewSpacePosition.w);
});
/**
* Computes a screen position expressed as uv coordinates based on a fragment's position in view space
* and the camera's projection matrix
*
* @tsl
* @function
* @param {Node<vec3>} viewPosition - The fragments position in view space.
* @param {Node<mat4>} projectionMatrix - The camera's projection matrix.
* @return {Node<vec2>} The fragment's screen position expressed as uv coordinates.
*/
var getScreenPosition = /*@__PURE__*/ Fn(([viewPosition, projectionMatrix]) => {
	const sampleClipPos = projectionMatrix.mul(vec4(viewPosition, 1));
	const sampleUv = sampleClipPos.xy.div(sampleClipPos.w).mul(.5).add(.5).toVar();
	return vec2(sampleUv.x, sampleUv.y.oneMinus());
}, {
	viewPosition: "vec3",
	projectionMatrix: "mat4",
	return: "vec2"
});
/**
* Converts a clip-space position into a screen position expressed as uv coordinates.
*
* @tsl
* @function
* @param {Node<vec4>} clipPosition - The position in clip space.
* @return {Node<vec2>} The screen position expressed as uv coordinates.
*/
var getScreenPositionFromClip = /*@__PURE__*/ Fn(([clipPosition]) => {
	const screen = clipPosition.xy.div(clipPosition.w).mul(.5).add(.5).toVar();
	return vec2(screen.x, screen.y.oneMinus());
}, {
	clipPosition: "vec4",
	return: "vec2"
});
/**
* Computes a screen position expressed as uv coordinates and the depth value based on a fragment's
* position in view space and the camera's projection matrix. The inverse of {@link getViewPosition}.
*
* @tsl
* @function
* @param {Node<vec3>} viewPosition - The fragments position in view space.
* @param {Node<mat4>} projectionMatrix - The camera's projection matrix.
* @return {Node<vec3>} The screen position expressed as uv coordinates (xy) and the depth value (z).
*/
var getScreenPositionAndDepth = /*@__PURE__*/ Fn(([viewPosition, projectionMatrix], builder) => {
	const clipPosition = projectionMatrix.mul(vec4(viewPosition, 1)).toConst();
	const depth = clipPosition.z.div(clipPosition.w);
	const { coordinateSystem, reversedDepthBuffer } = builder.renderer;
	return vec3(getScreenPositionFromClip(clipPosition), coordinateSystem === 2001 || reversedDepthBuffer === true ? depth : depth.mul(.5).add(.5));
}, {
	viewPosition: "vec3",
	projectionMatrix: "mat4",
	return: "vec3"
});
/**
* Computes a normal vector based on depth data. Can be used as a fallback when no normal render
* target is available or if flat surface normals are required.
*
* @tsl
* @function
* @param {Node<vec2>} uv - The texture coordinate.
* @param {DepthTexture} depthTexture - The depth texture.
* @param {Node<mat4>} projectionMatrixInverse - The camera's inverse projection matrix.
* @return {Node<vec3>} The computed normal vector in view space.
*/
var getNormalFromDepth = /*@__PURE__*/ Fn(([uv, depthTexture, projectionMatrixInverse]) => {
	const size = textureSize(textureLoad(depthTexture));
	const p = ivec2(uv.mul(size)).toVar();
	const c0 = textureLoad(depthTexture, p).toVar();
	const l2 = textureLoad(depthTexture, p.sub(ivec2(2, 0))).toVar();
	const l1 = textureLoad(depthTexture, p.sub(ivec2(1, 0))).toVar();
	const r1 = textureLoad(depthTexture, p.add(ivec2(1, 0))).toVar();
	const r2 = textureLoad(depthTexture, p.add(ivec2(2, 0))).toVar();
	const b2 = textureLoad(depthTexture, p.add(ivec2(0, 2))).toVar();
	const b1 = textureLoad(depthTexture, p.add(ivec2(0, 1))).toVar();
	const t1 = textureLoad(depthTexture, p.sub(ivec2(0, 1))).toVar();
	const t2 = textureLoad(depthTexture, p.sub(ivec2(0, 2))).toVar();
	const dl = abs(sub(float(2).mul(l1).sub(l2), c0)).toVar();
	const dr = abs(sub(float(2).mul(r1).sub(r2), c0)).toVar();
	const db = abs(sub(float(2).mul(b1).sub(b2), c0)).toVar();
	const dt = abs(sub(float(2).mul(t1).sub(t2), c0)).toVar();
	const ce = getViewPosition(uv, c0, projectionMatrixInverse).toVar();
	return normalize(cross(dl.lessThan(dr).select(ce.sub(getViewPosition(uv.sub(vec2(float(1).div(size.x), 0)), l1, projectionMatrixInverse)), ce.negate().add(getViewPosition(uv.add(vec2(float(1).div(size.x), 0)), r1, projectionMatrixInverse))), db.lessThan(dt).select(ce.sub(getViewPosition(uv.add(vec2(0, float(1).div(size.y))), b1, projectionMatrixInverse)), ce.negate().add(getViewPosition(uv.sub(vec2(0, float(1).div(size.y))), t1, projectionMatrixInverse)))));
});
/**
* Interleaved Gradient Noise (IGN) from Jimenez 2014.
*
* IGN has "low discrepancy" resulting in evenly distributed samples. It's superior compared to
* default white noise, blue noise or Bayer.
*
* References:
* - {@link https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/}
* - {@link https://blog.demofox.org/2022/01/01/interleaved-gradient-noise-a-different-kind-of-low-discrepancy-sequence/}
*
* @tsl
* @function
* @param {Node<vec2>} position - The input position, usually screen coordinates.
* @return {Node<float>} The noise value.
*/
var interleavedGradientNoise = /*@__PURE__*/ Fn(([position]) => {
	return fract(float(52.9829189).mul(fract(dot(position, vec2(.06711056, .00583715)))));
}, {
	position: "vec2",
	return: "float"
});
/**
* Sanitizes the given color so it is safe for half float render targets.
* NaN and negative values become `0`, values above the half float range,
* including infinity, become `65504`.
*
* @tsl
* @function
* @param {Node<vec4>} color - The color to sanitize.
* @return {Node<vec4>} The sanitized color.
*/
var safeHalfFloat = /*@__PURE__*/ Fn(([color]) => {
	return color.greaterThan(0).select(color.min(65504), 0);
}, {
	color: "vec4",
	return: "vec4"
});
/**
* Vogel disk sampling for uniform circular distribution.
*
* This function generates sample points distributed uniformly on a disk using the golden angle,
* resulting in an efficient low-discrepancy sequence for sampling. The rotation parameter (phi)
* allows randomizing the pattern per-pixel when combined with IGN.
*
* @tsl
* @function
* @param {Node<int>} sampleIndex - The index of the current sample (0-based).
* @param {Node<int>} samplesCount - The total number of samples.
* @param {Node<float>} phi - Rotation angle in radians (typically from IGN * 2π).
* @return {Node<vec2>} A 2D point on the unit disk.
*/
var vogelDiskSample = /*@__PURE__*/ Fn(([sampleIndex, samplesCount, phi]) => {
	const goldenAngle = float(2.399963229728653);
	const r = sqrt(float(sampleIndex).add(.5).div(float(samplesCount)));
	const theta = float(sampleIndex).mul(goldenAngle).add(phi);
	return vec2(cos(theta), sin(theta)).mul(r);
}, {
	sampleIndex: "int",
	samplesCount: "int",
	phi: "float",
	return: "vec2"
});
/**
* Class representing a node that samples a value using a provided callback function.
*
* @extends Node
*/
var SampleNode = class extends Node {
	/**
	* Returns the type of the node.
	*
	* @type {string}
	* @readonly
	* @static
	*/
	static get type() {
		return "SampleNode";
	}
	/**
	* Creates an instance of SampleNode.
	*
	* @param {Function} callback - The function to be called when sampling. Should accept a UV node and return a value.
	* @param {?Node<vec2>} [uvNode=null] - The UV node to be used in the texture sampling.
	*/
	constructor(callback, uvNode = null) {
		super();
		this.callback = callback;
		/**
		* Represents the texture coordinates.
		*
		* @type {?Node<vec2|vec3>}
		* @default null
		*/
		this.uvNode = uvNode;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isSampleNode = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* Sets up the node by sampling with the default UV accessor.
	*
	* @returns {Node} The result of the callback function when called with the UV node.
	*/
	setup() {
		return this.sample(uv$1());
	}
	/**
	* Calls the callback function with the provided UV node.
	*
	* @param {Node<vec2>} uv - The UV node or value to be passed to the callback.
	* @returns {Node} The result of the callback function.
	*/
	sample(uv) {
		return this.callback(uv);
	}
};
/**
* Helper function to create a SampleNode wrapped as a node object.
*
* @function
* @param {Function} callback - The function to be called when sampling. Should accept a UV node and return a value.
* @param {?Node<vec2>} [uv=null] - The UV node to be used in the texture sampling.
* @returns {SampleNode} The created SampleNode instance wrapped as a node object.
*/
var sample = (callback, uv = null) => new SampleNode(callback, nodeObject(uv));
/**
* This special type of instanced buffer attribute is intended for compute shaders.
* In earlier three.js versions it was only possible to update attribute data
* on the CPU via JavaScript and then upload the data to the GPU. With the
* new material system and renderer it is now possible to use compute shaders
* to compute the data for an attribute more efficiently on the GPU.
*
* The idea is to create an instance of this class and provide it as an input
* to {@link StorageBufferNode}.
*
* Note: This type of buffer attribute can only be used with `WebGPURenderer`.
*
* @augments InstancedBufferAttribute
*/
var StorageInstancedBufferAttribute = class extends InstancedBufferAttribute {
	/**
	* Constructs a new storage instanced buffer attribute.
	*
	* @param {number|TypedArray} count - The item count. It is also valid to pass a typed array as an argument.
	* `typeClass` is then ignored but `itemSize` is still required.
	* @param {number} itemSize - The item size.
	* @param {TypedArray.constructor} [typeClass=Float32Array] - A typed array constructor.
	*/
	constructor(count, itemSize, typeClass = Float32Array) {
		const array = ArrayBuffer.isView(count) ? count : new typeClass(count * itemSize);
		super(array, itemSize);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isStorageInstancedBufferAttribute = true;
	}
};
/**
* This special type of buffer attribute is intended for compute shaders.
* In earlier three.js versions it was only possible to update attribute data
* on the CPU via JavaScript and then upload the data to the GPU. With the
* new material system and renderer it is now possible to use compute shaders
* to compute the data for an attribute more efficiently on the GPU.
*
* The idea is to create an instance of this class and provide it as an input
* to {@link StorageBufferNode}.
*
* Note: This type of buffer attribute can only be used with `WebGPURenderer`.
*
* @augments BufferAttribute
*/
var StorageBufferAttribute = class extends BufferAttribute {
	/**
	* Constructs a new storage buffer attribute.
	*
	* @param {number|TypedArray} count - The item count. It is also valid to pass a typed array as an argument.
	* `typeClass` is then ignored but `itemSize` is still required.
	* @param {number} itemSize - The item size.
	* @param {TypedArray.constructor} [typeClass=Float32Array] - A typed array constructor.
	*/
	constructor(count, itemSize, typeClass = Float32Array) {
		const array = ArrayBuffer.isView(count) ? count : new typeClass(count * itemSize);
		super(array, itemSize);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isStorageBufferAttribute = true;
	}
};
/**
* TSL function for creating a storage buffer node with a configured `StorageBufferAttribute`.
*
* @tsl
* @function
* @param {number|TypedArray} count - The data count. It is also valid to pass a typed array as an argument.
* @param {string|Struct} [type='float'] - The data type.
* @returns {StorageBufferNode}
*/
var attributeArray = (count, type = "float") => {
	let itemSize, typedArray;
	if (type.isStructTypeNode === true) {
		itemSize = type.getLength();
		typedArray = getTypedArrayFromType("float");
	} else {
		itemSize = getLengthFromType(type);
		typedArray = getTypedArrayFromType(type);
	}
	return storage(new StorageBufferAttribute(count, itemSize, typedArray), type);
};
/**
* TSL function for creating a storage buffer node with a configured `StorageInstancedBufferAttribute`.
*
* @tsl
* @function
* @param {number|TypedArray} count - The data count. It is also valid to pass a typed array as an argument.
* @param {string|Struct} [type='float'] - The data type.
* @returns {StorageBufferNode}
*/
var instancedArray = (count, type = "float") => {
	let itemSize, typedArray;
	if (type.isStructTypeNode === true) {
		itemSize = type.getLength();
		typedArray = getTypedArrayFromType("float");
	} else {
		itemSize = getLengthFromType(type);
		typedArray = getTypedArrayFromType(type);
	}
	return storage(new StorageInstancedBufferAttribute(count, itemSize, typedArray), type);
};
/**
* TSL object that represents the crossfade state of the level of the nearest {@link LOD} above the object: the
* progress of the transition when the level fades in, the progress minus one when it fades out ( the current level )
* and `1` when it is drawn alone. Drawing pipelines which select the levels on the GPU override it per instance.
*
* @tsl
* @type {UniformNode<float>}
*/
var lodTransitionState = /*@__PURE__*/ uniform(1).setName("lodTransition").onObjectUpdate(({ object }) => {
	let level = object;
	while (level.parent !== null && level.parent.isLOD !== true) level = level.parent;
	const lod = level.parent;
	const progress = lod !== null ? lod.getTransitionProgress() : 0;
	if (progress === 0) return 1;
	return lod.levels[lod.getCurrentLevel()].object === level ? progress - 1 : progress;
});
/**
* TSL object that represents the opacity of the level of detail drawn by the current object, from `0` to `1`:
* the levels of a {@link LOD} with {@link LOD#transition} crossfade over their hysteresis band. `1` for objects
* outside of LODs and levels drawn alone. The opacities of the two levels in a transition add up to `1`.
*
* ```js
* material.opacityNode = lodTransition;
* ```
*
* @tsl
* @type {Node<float>}
*/
var lodTransition = /*@__PURE__*/ lodTransitionState.abs();
/**
* TSL function that returns whether the current fragment of a level of detail is drawn during the transition
* between two levels, a screen-door mask without blending: the masks of the two levels are complementary,
* every pixel is drawn by one of them.
*
* ```js
* material.maskNode = lodDither();
* ```
*
* @tsl
* @function
* @param {?Node<float>} [noise=interleavedGradientNoise( screenCoordinate )] - The threshold of the fragment in `[0, 1)`,
* the same for the two levels.
* @return {Node<bool>} Whether the fragment is drawn.
*/
var lodDither = /*@__PURE__*/ Fn(([noise = interleavedGradientNoise(screenCoordinate.xy)]) => {
	return select(lodTransitionState.greaterThanEqual(0), noise.lessThan(lodTransitionState), noise.greaterThanEqual(lodTransitionState.add(1)));
});
var bC = 1 / 6;
var w0 = (a) => mul(bC, mul(a, mul(a, a.negate().add(3)).sub(3)).add(1));
var w1 = (a) => mul(bC, mul(a, mul(a, mul(3, a).sub(6))).add(4));
var w2 = (a) => mul(bC, mul(a, mul(a, mul(-3, a).add(3)).add(3)).add(1));
var w3 = (a) => mul(bC, pow(a, 3));
var bicubicWeights = (a) => {
	const w0a = w0(a);
	const w1a = w1(a);
	const w2a = w2(a);
	const w3a = w3(a);
	const g0a = w0a.add(w1a);
	const g1a = w2a.add(w3a);
	return {
		g0: g0a,
		g1: g1a,
		h0: add(-1, w1a.div(g0a)),
		h1: add(1, w3a.div(g1a))
	};
};
var bicubic = (textureNode, p0, p3, g0, g1, lod) => {
	const p1 = vec2(p3.x, p0.y);
	const p2 = vec2(p0.x, p3.y);
	const a = g0.y.mul(add(g0.x.mul(textureNode.sample(p0).level(lod)), g1.x.mul(textureNode.sample(p1).level(lod))));
	const b = g1.y.mul(add(g0.x.mul(textureNode.sample(p2).level(lod)), g1.x.mul(textureNode.sample(p3).level(lod))));
	return a.add(b);
};
/**
* Applies mipped bicubic texture filtering to the given texture node.
*
* @tsl
* @function
* @param {TextureNode} textureNode - The texture node that should be filtered. It must define
* an explicit uv node, e.g. `texture( map, uv() )`.
* @param {Node<float>} lodNode - Defines the LOD to sample from.
* @return {Node} The filtered texture sample.
*/
var textureBicubicLevel = /*@__PURE__*/ Fn(([textureNode, lodNode]) => {
	const lodSize = vec4(vec2(textureNode.size(int(lodNode))), vec2(textureNode.size(int(lodNode.add(1)))));
	const lodSizeInv = div(1, lodSize);
	const uvScaled = textureNode.uvNode.xyxy.mul(lodSize).add(.5);
	const iuv = floor(uvScaled);
	const { g0, g1, h0, h1 } = bicubicWeights(fract(uvScaled));
	const p0 = iuv.add(h0).sub(.5).mul(lodSizeInv);
	const p3 = iuv.add(h1).sub(.5).mul(lodSizeInv);
	const fSample = bicubic(textureNode, p0.xy, p3.xy, g0.xy, g1.xy, floor(lodNode));
	const cSample = bicubic(textureNode, p0.zw, p3.zw, g0.zw, g1.zw, ceil(lodNode));
	return fract(lodNode).mix(fSample, cSample);
});
/**
* Applies mipped bicubic texture filtering to the given texture node.
*
* @tsl
* @function
* @param {TextureNode} textureNode - The texture node that should be filtered. It must define
* an explicit uv node, e.g. `texture( map, uv() )`.
* @param {Node<float>} strength - The LOD to sample from, as a fraction in the range `[0, 1]` of the
* texture's max mip level (`0` samples the base level).
* @return {Node} The filtered texture sample.
*/
var textureBicubic = /*@__PURE__*/ Fn(([textureNode, strength]) => {
	return textureBicubicLevel(textureNode, strength.mul(maxMipLevel(textureNode)));
});
/**
* A node for representing the uv coordinates of points.
*
* Can only be used with a WebGL backend. In WebGPU, point
* primitives always have the size of one pixel and can thus
* can't be used as sprite-like objects that display textures.
*
* @augments Node
*/
var PointUVNode = class extends Node {
	static get type() {
		return "PointUVNode";
	}
	/**
	* Constructs a new point uv node.
	*/
	constructor() {
		super("vec2");
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isPointUVNode = true;
	}
	isCacheable() {
		return false;
	}
	generate() {
		return "vec2( gl_PointCoord.x, 1.0 - gl_PointCoord.y )";
	}
};
/**
* TSL object that represents the uv coordinates of points.
*
* @tsl
* @type {PointUVNode}
*/
var pointUV = /*@__PURE__*/ nodeImmutable(PointUVNode);
var _m1 = /*@__PURE__*/ new Matrix4();
/**
* TSL object that represents the scene's background blurriness.
*
* @tsl
* @type {Node<float>}
*/
var backgroundBlurriness = /*@__PURE__*/ uniform(0).setGroup(renderGroup).onRenderUpdate(({ scene }) => scene.backgroundBlurriness);
/**
* TSL object that represents the scene's background intensity.
*
* @tsl
* @type {Node<float>}
*/
var backgroundIntensity = /*@__PURE__*/ uniform(1).setGroup(renderGroup).onRenderUpdate(({ scene }) => scene.backgroundIntensity);
/**
* TSL object that represents the scene's background rotation.
*
* @tsl
* @type {Node<mat4>}
*/
var backgroundRotation = /*@__PURE__*/ uniform(new Matrix4()).setGroup(renderGroup).onRenderUpdate(({ scene }) => {
	const background = scene.background;
	if (background !== null && background.isTexture && background.mapping !== 300 || scene.backgroundNode && scene.backgroundNode.isNode) _m1.makeRotationFromEuler(scene.backgroundRotation).transpose();
	else _m1.identity();
	return _m1;
});
/**
* A storage buffer bound as a single struct instead of an array of elements. This allows
* the struct's last member to be a runtime-sized array, whose length follows the size of
* the bound buffer. A typical use is a queue with an atomic length ahead of its elements.
*
* ```js
* const Queue = struct( {
* 	length: { type: 'uint', atomic: true },
* 	elements: 'array<u32>'
* }, 'Queue' );
*
* const queue = storageStruct( new THREE.StorageBufferAttribute( new Uint32Array( count + 1 ), 1 ), Queue );
* ```
*
* The node is only supported with the WebGPU backend.
*
* @augments StorageBufferNode
*/
var StorageStructNode = class extends StorageBufferNode {
	static get type() {
		return "StorageStructNode";
	}
	/**
	* Constructs a new storage struct node.
	*
	* @param {StorageBufferAttribute} value - The buffer data.
	* @param {Struct} structType - The struct type of the buffer.
	*/
	constructor(value, structType) {
		super(value, structType);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isStorageStructNode = true;
	}
};
/**
* TSL function for creating a storage struct node.
*
* @tsl
* @function
* @param {StorageBufferAttribute} value - The buffer data.
* @param {Struct} structType - The struct type of the buffer.
* @returns {StorageStructNode}
*/
var storageStruct = (value, structType) => new StorageStructNode(value, structType);
/**
* This special version of a texture node can be used to
* write data into a storage texture with a compute shader.
*
* ```js
* const storageTexture = new THREE.StorageTexture( width, height );
*
* const computeTexture = Fn( ( { storageTexture } ) => {
*
* 	const posX = instanceIndex.mod( width );
* 	const posY = instanceIndex.div( width );
* 	const indexUV = uvec2( posX, posY );
*
* 	// generate RGB values
*
* 	const r = 1;
* 	const g = 1;
* 	const b = 1;
*
* 	textureStore( storageTexture, indexUV, vec4( r, g, b, 1 ) ).toWriteOnly();
*
* } );
*
* const computeNode = computeTexture( { storageTexture } ).compute( width * height );
* renderer.computeAsync( computeNode );
* ```
*
* This node can only be used with a WebGPU backend.
*
* @augments TextureNode
*/
var StorageTextureNode = class extends TextureNode {
	static get type() {
		return "StorageTextureNode";
	}
	/**
	* Constructs a new storage texture node.
	*
	* @param {StorageTexture} value - The storage texture.
	* @param {Node<uvec2|uvec3>} uvNode - The integer texel coordinates (not normalized uvs).
	* @param {?Node} [storeNode=null] - The value node that should be stored in the texture.
	*/
	constructor(value, uvNode, storeNode = null) {
		super(value, uvNode);
		/**
		* The value node that should be stored in the texture.
		*
		* @type {?Node}
		* @default null
		*/
		this.storeNode = storeNode;
		/**
		* The mip level to write to for storage textures.
		*
		* @type {number}
		* @default 0
		*/
		this.mipLevel = 0;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isStorageTextureNode = true;
		/**
		* The access type of the texture node.
		*
		* @type {string}
		* @default 'writeOnly'
		*/
		this.access = NodeAccess.WRITE_ONLY;
	}
	/**
	* Returns `false` to keep the UV matrix from remapping texel coordinates passed to `textureStore()`.
	*
	* @type {boolean}
	* @readonly
	*/
	get updateMatrix() {
		return false;
	}
	/**
	* Overwrites the default implementation to return a fixed value `'storageTexture'`.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType() {
		return "storageTexture";
	}
	/**
	* Overwrites the default implementation since storage texture
	* coordinates are texel coordinates and should not be transformed
	* by the texture uv matrix.
	*
	* @param {Node} uvNode - The uv node.
	* @return {Node} The unmodified uv node.
	*/
	getTransformedUV(uvNode) {
		return uvNode;
	}
	setup(builder) {
		super.setup(builder);
		const properties = builder.getNodeProperties(this);
		properties.storeNode = this.storeNode;
		return properties;
	}
	/**
	* Defines the node access.
	*
	* @param {string} value - The node access.
	* @return {StorageTextureNode} A reference to this node.
	*/
	setAccess(value) {
		this.access = value;
		return this;
	}
	/**
	* Sets the mip level to write to.
	*
	* @param {number} level - The mip level.
	* @return {StorageTextureNode} A reference to this node.
	*/
	setMipLevel(level) {
		this.mipLevel = level;
		return this;
	}
	/**
	* Generates the code snippet of the storage node. If no `storeNode`
	* is defined, the texture node is generated as normal texture.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} output - The current output.
	* @return {string} The generated code snippet.
	*/
	generate(builder, output) {
		if (this.storeNode !== null) {
			this.generateStore(builder);
			return "";
		}
		return super.generate(builder, output);
	}
	/**
	* Generates the snippet for the storage texture.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} textureProperty - The texture property.
	* @param {string} uvSnippet - The uv snippet.
	* @param {?string} levelSnippet - The level snippet.
	* @param {?string} biasSnippet - The bias snippet.
	* @param {?string} depthSnippet - The depth snippet.
	* @param {?string} compareSnippet - The compare snippet.
	* @param {?Array<string>} gradSnippet - The grad snippet.
	* @param {?string} offsetSnippet - The offset snippet.
	* @return {string} The generated code snippet.
	*/
	generateSnippet(builder, textureProperty, uvSnippet, levelSnippet, biasSnippet, depthSnippet, compareSnippet, gradSnippet, offsetSnippet) {
		const texture = this.value;
		return builder.generateStorageTextureLoad(texture, textureProperty, uvSnippet, levelSnippet, depthSnippet, offsetSnippet);
	}
	/**
	* Convenience method for configuring a read/write node access.
	*
	* @return {StorageTextureNode} A reference to this node.
	*/
	toReadWrite() {
		return this.setAccess(NodeAccess.READ_WRITE);
	}
	/**
	* Convenience method for configuring a read-only node access.
	*
	* @return {StorageTextureNode} A reference to this node.
	*/
	toReadOnly() {
		return this.setAccess(NodeAccess.READ_ONLY);
	}
	/**
	* Convenience method for configuring a write-only node access.
	*
	* @return {StorageTextureNode} A reference to this node.
	*/
	toWriteOnly() {
		return this.setAccess(NodeAccess.WRITE_ONLY);
	}
	/**
	* Stores a value in this storage texture at the given coordinates.
	*
	* @param {Node<uvec2|uvec3>} uvNode - The integer texel coordinates (not normalized uvs).
	* @param {?Node} [storeNode=null] - The value node that should be stored in the texture.
	* @return {StorageTextureNode} A storage texture node representing the store operation.
	*/
	store(uvNode, storeNode) {
		const node = this.clone();
		node.referenceNode = this.getBase();
		node.uvNode = uvNode;
		node.storeNode = storeNode;
		if (storeNode !== null) node.toStack();
		return node;
	}
	/**
	* Generates the code snippet of the storage texture node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	generateStore(builder) {
		const { uvNode, storeNode, depthNode } = builder.getNodeProperties(this);
		const textureProperty = super.generate(builder, "property");
		const uvSnippet = uvNode.build(builder, this.value.is3DTexture === true ? "uvec3" : "uvec2");
		const storeType = builder.getTypeFromLength(4, builder.getComponentTypeFromTexture(this.value));
		const storeSnippet = storeNode.build(builder, storeType);
		const depthSnippet = depthNode ? depthNode.build(builder, "int") : null;
		const snippet = builder.generateTextureStore(this.value, textureProperty, uvSnippet, depthSnippet, storeSnippet);
		builder.addLineFlowCode(snippet, this);
	}
	clone() {
		const newNode = super.clone();
		newNode.storeNode = this.storeNode;
		newNode.mipLevel = this.mipLevel;
		newNode.access = this.access;
		return newNode;
	}
};
/**
* TSL function for creating a storage texture node.
*
* @tsl
* @function
* @param {StorageTexture} value - The storage texture.
* @param {?Node<uvec2|uvec3>} [uvNode=null] - The integer texel coordinates (not normalized uvs).
* @param {?Node} [storeNode=null] - The value node that should be stored in the texture.
* @returns {StorageTextureNode}
*/
var storageTexture = /*@__PURE__*/ nodeProxy(StorageTextureNode).setParameterLength(1, 3);
/**
* TSL function for storing a value in a storage texture.
*
* Unlike {@link storageTexture}, this function also accepts an existing storage
* texture node and is intended for performing the store operation itself.
*
* @tsl
* @function
* @param {StorageTexture|StorageTextureNode} value - The storage texture or storage texture node.
* @param {Node<uvec2|uvec3>} uvNode - The integer texel coordinates (not normalized uvs).
* @param {?Node} [storeNode=null] - The value node that should be stored in the texture.
* @returns {StorageTextureNode}
*/
var textureStore = (value, uvNode, storeNode) => {
	let node;
	if (value.isStorageTextureNode === true) node = value.store(uvNode, storeNode);
	else {
		node = storageTexture(value, uvNode, storeNode);
		if (storeNode !== null) node.toStack();
	}
	return node;
};
/**
* This special version of a texture node can be used to
* write data into a 3D storage texture with a compute shader.
*
* @augments StorageTextureNode
*/
var StorageTexture3DNode = class extends StorageTextureNode {
	static get type() {
		return "StorageTexture3DNode";
	}
	/**
	* Constructs a new 3D storage texture node.
	*
	* @param {Storage3DTexture} value - The 3D storage texture.
	* @param {Node<uvec3>} uvNode - The integer texel coordinates (not normalized uvs).
	* @param {?Node} [storeNode=null] - The value node that should be stored in the texture.
	*/
	constructor(value, uvNode, storeNode = null) {
		super(value, uvNode, storeNode);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isStorageTexture3DNode = true;
	}
	/**
	* Returns a default uv node which is in context of 3D textures a three-dimensional
	* uv node.
	*
	* @return {Node<vec3>} The default uv node.
	*/
	getDefaultUV() {
		return vec3(.5, .5, .5);
	}
	/**
	* Generates the uv code snippet.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node} uvNode - The uv node to generate code for.
	* @return {string} The generated code snippet.
	*/
	generateUV(builder, uvNode) {
		return uvNode.build(builder, this.sampler === true ? "vec3" : "ivec3");
	}
	/**
	* Generates the offset code snippet.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node} offsetNode - The offset node to generate code for.
	* @return {string} The generated code snippet.
	*/
	generateOffset(builder, offsetNode) {
		return offsetNode.build(builder, "ivec3");
	}
};
/**
* TSL function for creating a 3D storage texture node.
*
* @tsl
* @function
* @param {Storage3DTexture} value - The 3D storage texture.
* @param {?Node<uvec3>} [uvNode=null] - The integer texel coordinates (not normalized uvs).
* @param {?Node} [storeNode=null] - The value node that should be stored in the texture.
* @returns {StorageTexture3DNode}
*/
var storageTexture3D = /*@__PURE__*/ nodeProxy(StorageTexture3DNode).setParameterLength(1, 3);
var normal = /*@__PURE__*/ Fn(({ texture, uv }) => {
	const epsilon = 1e-4;
	const ret = vec3().toVar();
	If(uv.x.lessThan(epsilon), () => {
		ret.assign(vec3(1, 0, 0));
	}).ElseIf(uv.y.lessThan(epsilon), () => {
		ret.assign(vec3(0, 1, 0));
	}).ElseIf(uv.z.lessThan(epsilon), () => {
		ret.assign(vec3(0, 0, 1));
	}).ElseIf(uv.x.greaterThan(.9999), () => {
		ret.assign(vec3(-1, 0, 0));
	}).ElseIf(uv.y.greaterThan(.9999), () => {
		ret.assign(vec3(0, -1, 0));
	}).ElseIf(uv.z.greaterThan(.9999), () => {
		ret.assign(vec3(0, 0, -1));
	}).Else(() => {
		const step = .01;
		const x = texture.sample(uv.add(vec3(-.01, 0, 0))).level(0).r.sub(texture.sample(uv.add(vec3(step, 0, 0))).level(0).r);
		const y = texture.sample(uv.add(vec3(0, -.01, 0))).level(0).r.sub(texture.sample(uv.add(vec3(0, step, 0))).level(0).r);
		const z = texture.sample(uv.add(vec3(0, 0, -.01))).level(0).r.sub(texture.sample(uv.add(vec3(0, 0, step))).level(0).r);
		ret.assign(vec3(x, y, z));
	});
	return ret.normalize();
});
/**
* This type of uniform node represents a 3D texture.
*
* @augments TextureNode
*/
var Texture3DNode = class extends TextureNode {
	static get type() {
		return "Texture3DNode";
	}
	/**
	* Constructs a new 3D texture node.
	*
	* @param {Data3DTexture} value - The 3D texture.
	* @param {?Node<vec3>} [uvNode=null] - The uv node.
	* @param {?Node<int>} [levelNode=null] - The level node.
	*/
	constructor(value, uvNode = null, levelNode = null) {
		super(value, uvNode, levelNode);
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isTexture3DNode = true;
	}
	/**
	* Returns `false` because 3D texture coordinates do not use the 2D UV matrix.
	*
	* @type {boolean}
	* @readonly
	*/
	get updateMatrix() {
		return false;
	}
	/**
	* Overwrites the default implementation to return a fixed value `'texture3D'`.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType() {
		return "texture3D";
	}
	/**
	* Returns a default uv node which is in context of 3D textures a three-dimensional
	* uv node.
	*
	* @return {Node<vec3>} The default uv node.
	*/
	getDefaultUV() {
		return vec3(.5, .5, .5);
	}
	/**
	* Generates the uv code snippet.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node} uvNode - The uv node to generate code for.
	* @return {string} The generated code snippet.
	*/
	generateUV(builder, uvNode) {
		return uvNode.build(builder, this.sampler === true ? "vec3" : "ivec3");
	}
	/**
	* Generates the offset code snippet.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {Node} offsetNode - The offset node to generate code for.
	* @return {string} The generated code snippet.
	*/
	generateOffset(builder, offsetNode) {
		return offsetNode.build(builder, "ivec3");
	}
	/**
	* Computes the normal for the given uv. These texture coordiantes represent a
	* position inside the 3D texture. Unlike geometric normals, this normal
	* represents a slope or gradient of scalar data inside the 3D texture.
	*
	* @param {Node<vec3>} uvNode - The uv node that defines a position in the 3D texture.
	* @return {Node<vec3>} The normal representing the slope/gradient in the data.
	*/
	normal(uvNode) {
		return normal({
			texture: this,
			uv: uvNode
		});
	}
};
/**
* TSL function for creating a 3D texture node.
*
* @tsl
* @function
* @param {Data3DTexture} value - The 3D texture.
* @param {?Node<vec3>} [uvNode=null] - The uv node.
* @param {?Node<int>} [levelNode=null] - The level node.
* @returns {Texture3DNode}
*/
var texture3D = /*@__PURE__*/ nodeProxy(Texture3DNode).setParameterLength(1, 3);
/**
* TSL function for creating a texture node that fetches/loads texels without interpolation.
*
* @tsl
* @function
* @param {Data3DTexture} value - The 3D texture.
* @param {?Node<ivec3|uvec3>} [uvNode=null] - The integer texel coordinates (not normalized uvs).
* @param {?Node<int>} [levelNode=null] - The level node.
* @returns {Texture3DNode}
*/
var texture3DLoad = (...params) => texture3D(...params).setSampler(false);
/**
* TSL function for creating a 3D texture node that samples a specific mip level.
*
* @tsl
* @function
* @param {Data3DTexture} value - The 3D texture.
* @param {Node<vec3>} uvNode - The uv node.
* @param {Node<int>} levelNode - The level node.
* @returns {Texture3DNode}
*/
var texture3DLevel = (value, uvNode, levelNode) => texture3D(value, uvNode).level(levelNode);
/**
* A special type of reference node that allows to link values in
* `userData` fields to node objects.
* ```js
* sprite.userData.rotation = 1; // stores individual rotation per sprite
*
* const material = new THREE.SpriteNodeMaterial();
* material.rotationNode = userData( 'rotation', 'float' );
* ```
* Since `UserDataNode` is extended from {@link ReferenceNode}, the node value
* will automatically be updated when the `rotation` user data field changes.
*
* @augments ReferenceNode
*/
var UserDataNode = class extends ReferenceNode {
	static get type() {
		return "UserDataNode";
	}
	/**
	* Constructs a new user data node.
	*
	* @param {string} property - The property name that should be referenced by the node.
	* @param {string} inputType - The node data type of the reference.
	* @param {?Object} [userData=null] - A reference to the `userData` object. If not provided, the `userData` property of the 3D object that uses the node material is evaluated.
	*/
	constructor(property, inputType, userData = null) {
		super(property, inputType, userData);
		/**
		* A reference to the `userData` object. If not provided, the `userData`
		* property of the 3D object that uses the node material is evaluated.
		*
		* @type {?Object}
		* @default null
		*/
		this.userData = userData;
	}
	/**
	* Overwritten to make sure {@link ReferenceNode#reference} points to the correct
	* `userData` field.
	*
	* @param {(NodeFrame|NodeBuilder)} state - The current state to evaluate.
	* @return {Object} A reference to the `userData` field.
	*/
	updateReference(state) {
		this.reference = this.userData !== null ? this.userData : state.object.userData;
		return this.reference;
	}
};
/**
* TSL function for creating a user data node.
*
* @tsl
* @function
* @param {string} name - The property name that should be referenced by the node.
* @param {string} inputType - The node data type of the reference.
* @param {?Object} userData - A reference to the `userData` object. If not provided, the `userData` property of the 3D object that uses the node material is evaluated.
* @returns {UserDataNode}
*/
var userData = (name, inputType, userData) => new UserDataNode(name, inputType, userData);
var _cameraData = /* @__PURE__ */ new WeakMap();
/**
* A node for representing motion or velocity vectors. Foundation
* for advanced post processing effects like motion blur or TRAA.
*
* The node keeps track of the model, view and projection matrices
* of the previous frame and uses them to compute offsets in NDC space.
* These offsets represent the final velocity.
*
* @augments Node
*/
var VelocityNode = class extends Node {
	static get type() {
		return "VelocityNode";
	}
	/**
	* Constructs a new velocity node.
	*/
	constructor() {
		super("vec2");
		/**
		* An optional projection matrix that overrides the camera's projection matrix.
		*
		* @type {?Matrix4}
		* @default null
		*/
		this.projectionMatrix = null;
		/**
		* Overwritten since velocity nodes are updated per object.
		*
		* @type {string}
		* @default 'object'
		*/
		this.updateType = NodeUpdateType.OBJECT;
		/**
		* Uniform node representing the previous model matrix in world space.
		*
		* @type {UniformNode<mat4>}
		* @default null
		*/
		this.previousModelWorldMatrix = uniform(new Matrix4());
		/**
		* The projection matrix of the current frame.
		*
		* @type {UniformNode<mat4>}
		*/
		this.currentProjectionMatrix = uniform(new Matrix4()).setGroup(renderGroup);
		/**
		* Uniform node representing the previous projection matrix.
		*
		* @type {UniformNode<mat4>}
		* @default null
		*/
		this.previousProjectionMatrix = uniform(new Matrix4()).setGroup(renderGroup);
		/**
		* Uniform node representing the previous view matrix.
		*
		* @type {UniformNode<mat4>}
		* @default null
		*/
		this.previousCameraViewMatrix = uniform(new Matrix4()).setGroup(renderGroup);
	}
	/**
	* Sets the given projection matrix.
	*
	* @param {Matrix4} projectionMatrix - The projection matrix to set.
	*/
	setProjectionMatrix(projectionMatrix) {
		this.projectionMatrix = projectionMatrix;
	}
	/**
	* Updates velocity specific uniforms.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	update({ frameId, camera, object }) {
		const cameraData = getData(camera, _cameraData);
		if (cameraData.frameId !== frameId) {
			cameraData.frameId = frameId;
			if (cameraData.previousProjectionMatrix === void 0) {
				cameraData.objectData = /* @__PURE__ */ new WeakMap();
				cameraData.previousProjectionMatrix = new Matrix4();
				cameraData.previousCameraViewMatrix = new Matrix4();
				cameraData.currentProjectionMatrix = new Matrix4();
				cameraData.currentCameraViewMatrix = new Matrix4();
				cameraData.previousProjectionMatrix.copy(this.projectionMatrix || camera.projectionMatrix);
				cameraData.previousCameraViewMatrix.copy(camera.matrixWorldInverse);
			} else {
				cameraData.previousProjectionMatrix.copy(cameraData.currentProjectionMatrix);
				cameraData.previousCameraViewMatrix.copy(cameraData.currentCameraViewMatrix);
			}
			cameraData.currentProjectionMatrix.copy(this.projectionMatrix || camera.projectionMatrix);
			cameraData.currentCameraViewMatrix.copy(camera.matrixWorldInverse);
		}
		this.previousProjectionMatrix.value.copy(cameraData.previousProjectionMatrix);
		this.previousCameraViewMatrix.value.copy(cameraData.previousCameraViewMatrix);
		this.currentProjectionMatrix.value.copy(cameraData.currentProjectionMatrix);
		const objectData = getData(object, cameraData.objectData);
		if (objectData.frameId !== frameId) {
			objectData.frameId = frameId;
			if (objectData.previousModelWorldMatrix === void 0) {
				objectData.previousModelWorldMatrix = new Matrix4();
				objectData.currentModelWorldMatrix = new Matrix4();
				objectData.previousModelWorldMatrix.copy(object.matrixWorld);
			} else objectData.previousModelWorldMatrix.copy(objectData.currentModelWorldMatrix);
			objectData.currentModelWorldMatrix.copy(object.matrixWorld);
		}
		this.previousModelWorldMatrix.value.copy(objectData.previousModelWorldMatrix);
	}
	/**
	* Implements the velocity computation based on the previous and current vertex data.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @return {Node<vec2>} The motion vector.
	*/
	setup() {
		const previousModelViewMatrix = this.previousCameraViewMatrix.mul(this.previousModelWorldMatrix);
		const clipPositionCurrent = this.currentProjectionMatrix.mul(modelViewMatrix).mul(positionLocal);
		const clipPositionPrevious = this.previousProjectionMatrix.mul(previousModelViewMatrix).mul(positionPrevious);
		return sub(clipPositionCurrent.xy.div(clipPositionCurrent.w), clipPositionPrevious.xy.div(clipPositionPrevious.w));
	}
};
function getData(key, map) {
	let data = map.get(key);
	if (data === void 0) {
		data = {};
		map.set(key, data);
	}
	return data;
}
/**
* TSL object that represents the velocity of a render pass. The value is the difference
* between the current and previous position in NDC space (`xy`, Y up), not a uv offset.
*
* @tsl
* @type {VelocityNode}
*/
var velocity = /*@__PURE__*/ nodeImmutable(VelocityNode);
/**
* TSL object that represents the change of the view-space depth since the previous frame.
* It depends on the uniforms of {@link velocity}, so it must be used together with it in the same material.
*
* @tsl
* @type {Node<float>}
*/
var velocityViewZ = /*@__PURE__*/ modelViewMatrix.mul(positionLocal).z.sub(velocity.previousCameraViewMatrix.mul(velocity.previousModelWorldMatrix).mul(positionPrevious).z).toVarying();
/**
* Represents a "Color Burn" blend mode.
*
* It's designed to darken the base layer's colors based on the color of the blend layer.
* It significantly increases the contrast of the base layer, making the colors more vibrant and saturated.
* The darker the color in the blend layer, the stronger the darkening and contrast effect on the base layer.
*
* @tsl
* @function
* @param {Node<vec3>} base - The base color.
* @param {Node<vec3>} blend - The blend color. A white (#ffffff) blend color does not alter the base color.
* @return {Node<vec3>} The result.
*/
var blendBurn = /*@__PURE__*/ Fn(([base, blend]) => {
	return min(1, base.oneMinus().div(blend)).oneMinus();
}, {
	base: "vec3",
	blend: "vec3",
	return: "vec3"
});
/**
* Represents a "Color Dodge" blend mode.
*
* It's designed to lighten the base layer's colors based on the color of the blend layer.
* It significantly increases the brightness of the base layer, making the colors lighter and more vibrant.
* The brighter the color in the blend layer, the stronger the lightening and contrast effect on the base layer.
*
* @tsl
* @function
* @param {Node<vec3>} base - The base color.
* @param {Node<vec3>} blend - The blend color. A black (#000000) blend color does not alter the base color.
* @return {Node<vec3>} The result.
*/
var blendDodge = /*@__PURE__*/ Fn(([base, blend]) => {
	return min(base.div(blend.oneMinus()), 1);
}, {
	base: "vec3",
	blend: "vec3",
	return: "vec3"
});
/**
* Represents a "Screen" blend mode.
*
* Similar to `blendDodge()`, this mode also lightens the base layer's colors based on the color of the blend layer.
* The "Screen" blend mode is better for general brightening whereas the "Dodge" results in more subtle and nuanced
* effects.
*
* @tsl
* @function
* @param {Node<vec3>} base - The base color.
* @param {Node<vec3>} blend - The blend color. A black (#000000) blend color does not alter the base color.
* @return {Node<vec3>} The result.
*/
var blendScreen = /*@__PURE__*/ Fn(([base, blend]) => {
	return base.oneMinus().mul(blend.oneMinus()).oneMinus();
}, {
	base: "vec3",
	blend: "vec3",
	return: "vec3"
});
/**
* Represents a "Overlay" blend mode.
*
* It's designed to increase the contrast of the base layer based on the color of the blend layer.
* It amplifies the existing colors and contrast in the base layer, making lighter areas lighter and darker areas darker.
* The color of the blend layer significantly influences the resulting contrast and color shift in the base layer.
*
* @tsl
* @function
* @param {Node<vec3>} base - The base color.
* @param {Node<vec3>} blend - The blend color
* @return {Node<vec3>} The result.
*/
var blendOverlay = /*@__PURE__*/ Fn(([base, blend]) => {
	return mix(base.mul(2).mul(blend), base.oneMinus().mul(2).mul(blend.oneMinus()).oneMinus(), step(.5, base));
}, {
	base: "vec3",
	blend: "vec3",
	return: "vec3"
});
/**
* This function blends two color based on their alpha values by replicating the behavior of `THREE.NormalBlending`.
* It assumes both input colors have non-premultiplied alpha.
*
* @tsl
* @function
* @param {Node<vec4>} base - The base color.
* @param {Node<vec4>} blend - The blend color
* @return {Node<vec4>} The result.
*/
var blendColor = /*@__PURE__*/ Fn(([base, blend]) => {
	const outAlpha = blend.a.add(base.a.mul(blend.a.oneMinus()));
	return vec4(blend.rgb.mul(blend.a).add(base.rgb.mul(base.a).mul(blend.a.oneMinus())).div(outAlpha), outAlpha);
}, {
	base: "vec4",
	blend: "vec4",
	return: "vec4"
});
/**
* TSL object that represents the luminance coefficients of the current working color space.
* It is evaluated once per build, so it can also be used as the default value of a parameter
* of a function with layout.
*
* @tsl
* @type {VarNode<vec3>}
*/
var workingLuminanceCoefficients = /*@__PURE__*/ Fn(() => vec3(ColorManagement.getLuminanceCoefficients(new Vector3()))).once()().toVar("workingLuminanceCoefficients");
/**
* Computes a grayscale value for the given RGB color value.
*
* @tsl
* @function
* @param {Node<vec3>} color - The color value to compute the grayscale for.
* @param {Node<vec3>} [luminanceCoefficients] - The luminance coefficients. By default predefined values of the current working color space are used.
* @return {Node<float>} The grayscale value.
*/
var grayscale = /*@__PURE__*/ Fn(([color, luminanceCoefficients = workingLuminanceCoefficients]) => {
	return luminance(color.rgb, luminanceCoefficients);
}, {
	color: "vec3",
	luminanceCoefficients: "vec3",
	return: "float"
});
/**
* Super-saturates or desaturates the given RGB color.
*
* @tsl
* @function
* @param {Node<vec3>} color - The input color.
* @param {Node<float>} [adjustment=1] - Specifies the amount of the conversion. A value under `1` desaturates the color, a value over `1` super-saturates it.
* @param {Node<vec3>} [luminanceCoefficients] - The luminance coefficients. By default predefined values of the current working color space are used.
* @return {Node<vec3>} The saturated color.
*/
var saturation = /*@__PURE__*/ Fn(([color, adjustment = float(1), luminanceCoefficients = workingLuminanceCoefficients]) => {
	return adjustment.mix(luminance(color.rgb, luminanceCoefficients), color.rgb).max(0);
}, {
	color: "vec3",
	adjustment: "float",
	luminanceCoefficients: "vec3",
	return: "vec3"
});
/**
* Selectively enhance the intensity of less saturated RGB colors. Can result
* in a more natural and visually appealing image with enhanced color depth
* compared to {@link saturation}.
*
* @tsl
* @function
* @param {Node<vec3>} color - The input color.
* @param {Node<float>} [adjustment=0] - Controls the intensity of the vibrance effect.
* @return {Node<vec3>} The updated color.
*/
var vibrance = /*@__PURE__*/ Fn(([color, adjustment = float(0)]) => {
	const average = add(color.r, color.g, color.b).div(3);
	const mx = color.r.max(color.g.max(color.b));
	const amt = mx.sub(average).mul(adjustment).mul(-3);
	return mix(color.rgb, mx, amt).max(0);
}, {
	color: "vec3",
	adjustment: "float",
	return: "vec3"
});
/**
* Rotates the hue of the given RGB color around the gray axis. The perceived luminance
* is not preserved.
*
* @tsl
* @function
* @param {Node<vec3>} color - The input color.
* @param {Node<float>} [adjustment=1] - Defines the degree of hue rotation in radians. A positive value rotates the hue clockwise, while a negative value rotates it counterclockwise.
* @return {Node<vec3>} The updated color.
*/
var hue = /*@__PURE__*/ Fn(([color, adjustment = float(1)]) => {
	const k = vec3(.57735, .57735, .57735);
	const cosAngle = adjustment.cos();
	return vec3(color.rgb.mul(cosAngle).add(k.cross(color.rgb).mul(adjustment.sin()).add(k.mul(dot(k, color.rgb).mul(cosAngle.oneMinus()))))).max(0);
}, {
	color: "vec3",
	adjustment: "float",
	return: "vec3"
});
/**
* Computes the luminance for the given RGB color value.
*
* @tsl
* @function
* @param {Node<vec3>} color - The color value to compute the luminance for.
* @param {?Node<vec3>} luminanceCoefficients - The luminance coefficients. By default predefined values of the current working color space are used.
* @return {Node<float>} The luminance.
*/
var luminance = (color, luminanceCoefficients = vec3(ColorManagement.getLuminanceCoefficients(new Vector3()))) => dot(color, luminanceCoefficients);
/**
* Color Decision List (CDL) v1.2
*
* Compact representation of color grading information, defined by slope, offset, power, and
* saturation. The CDL should be typically be given input in a log space (such as LogC, ACEScc,
* or AgX Log), and will return output in the same space. Output may require clamping >=0.
*
* @tsl
* @function
* @param {Node<vec4>} color Input (-Infinity < input < +Infinity)
* @param {Node<vec3>} slope Slope (0 ≤ slope < +Infinity)
* @param {Node<vec3>} offset Offset (-Infinity < offset < +Infinity; typically -1 < offset < 1)
* @param {Node<vec3>} power Power (0 < power < +Infinity)
* @param {Node<float>} saturation Saturation (0 ≤ saturation < +Infinity; typically 0 ≤ saturation < 4)
* @param {Node<vec3>} luminanceCoefficients Luminance coefficients for saturation term, typically Rec. 709
* @return {Node<vec4>} Output, -Infinity < output < +Infinity
*
* References:
* - ASC CDL v1.2
* - {@link https://blender.stackexchange.com/a/55239/43930}
* - {@link https://docs.acescentral.com/encodings/acescc/}
*/
var cdl = /*@__PURE__*/ Fn(([color, slope = vec3(1), offset = vec3(0), power = vec3(1), saturation = float(1), luminanceCoefficients = vec3(ColorManagement.getLuminanceCoefficients(new Vector3(), LinearSRGBColorSpace))]) => {
	const luma = color.rgb.dot(vec3(luminanceCoefficients));
	const v = max(color.rgb.mul(slope).add(offset), 0);
	const pv = v.pow(power);
	If(v.r.greaterThan(0), () => {
		v.r.assign(pv.r);
	});
	If(v.g.greaterThan(0), () => {
		v.g.assign(pv.g);
	});
	If(v.b.greaterThan(0), () => {
		v.b.assign(pv.b);
	});
	v.assign(luma.add(v.sub(luma).mul(saturation)).max(0));
	return vec4(v.rgb, color.a);
}, {
	color: "vec4",
	slope: "vec3",
	offset: "vec3",
	power: "vec3",
	saturation: "float",
	luminanceCoefficients: "vec3",
	return: "vec4"
});
/**
* TSL function for creating a posterize effect which reduces the number of colors
* in an image, resulting in a more blocky and stylized appearance.
*
* @tsl
* @function
* @param {Node} sourceNode - The input color.
* @param {Node} stepsNode - Controls the intensity of the posterization effect. A lower number results in a more blocky appearance.
* @returns {Node} The posterized color.
*/
var posterize = /*@__PURE__*/ Fn(([source, steps]) => {
	return source.mul(steps).floor().div(steps);
});
var _sharedFramebuffer = null;
/**
* `ViewportTextureNode` creates an internal texture for each node instance. This module
* shares a texture across all instances of `ViewportSharedTextureNode`. It should
* be the first choice when using data of the default/screen framebuffer for performance reasons.
*
* @augments ViewportTextureNode
*/
var ViewportSharedTextureNode = class extends ViewportTextureNode {
	static get type() {
		return "ViewportSharedTextureNode";
	}
	/**
	* Constructs a new viewport shared texture node.
	*
	* @param {Node} [uvNode=screenUV] - The uv node.
	* @param {?Node} [levelNode=null] - The level node.
	*/
	constructor(uvNode = screenUV, levelNode = null) {
		if (_sharedFramebuffer === null) _sharedFramebuffer = new FramebufferTexture();
		super(uvNode, levelNode, _sharedFramebuffer);
	}
	/**
	* Overwritten so the method always returns the unique shared
	* framebuffer texture.
	*
	* @return {FramebufferTexture} The shared framebuffer texture.
	*/
	getTextureForReference() {
		return _sharedFramebuffer;
	}
	updateReference() {
		return this;
	}
};
/**
* TSL function for creating a shared viewport texture node.
*
* @tsl
* @function
* @param {?Node} [uvNode=screenUV] - The uv node.
* @param {?Node} [levelNode=null] - The level node.
* @returns {ViewportSharedTextureNode}
*/
var viewportSharedTexture = /*@__PURE__*/ nodeProxy(ViewportSharedTextureNode).setParameterLength(0, 2);
var _size = /*@__PURE__*/ new Vector2();
/**
* Represents the texture of a pass node.
*
* @augments TextureNode
*/
var PassTextureNode = class extends TextureNode {
	static get type() {
		return "PassTextureNode";
	}
	/**
	* Constructs a new pass texture node.
	*
	* @param {PassNode} passNode - The pass node.
	* @param {Texture} texture - The output texture.
	*/
	constructor(passNode, texture) {
		super(texture);
		/**
		* A reference to the pass node.
		*
		* @type {PassNode}
		*/
		this.passNode = passNode;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @default true
		* @readonly
		*/
		this.isPassTextureNode = true;
	}
	/**
	* Returns `false` because pass textures are sampled directly in render target UVs.
	*
	* @type {boolean}
	* @readonly
	*/
	get updateMatrix() {
		return false;
	}
	isCacheable() {
		return true;
	}
	setup(builder) {
		const properties = builder.getNodeProperties(this);
		properties.passNode = this.passNode;
		return super.setup(builder);
	}
	clone() {
		const newNode = super.clone();
		newNode.passNode = this.passNode;
		return newNode;
	}
};
/**
* An extension of `PassTextureNode` which allows to manage more than one
* internal texture. Relevant for the `getPreviousTexture()` related API.
*
* @augments PassTextureNode
*/
var PassMultipleTextureNode = class extends PassTextureNode {
	static get type() {
		return "PassMultipleTextureNode";
	}
	/**
	* Constructs a new pass multiple texture node.
	*
	* @param {PassNode} passNode - The pass node.
	* @param {string} textureName - The output texture name.
	* @param {boolean} [previousTexture=false] - Whether previous frame data should be used or not.
	*/
	constructor(passNode, textureName, previousTexture = false) {
		super(passNode, null);
		/**
		* The output texture name.
		*
		* @type {string}
		*/
		this.textureName = textureName;
		/**
		* Whether previous frame data should be used or not.
		*
		* @type {boolean}
		*/
		this.previousTexture = previousTexture;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @default true
		* @readonly
		*/
		this.isPassMultipleTextureNode = true;
	}
	/**
	* Updates the texture reference of this node.
	*/
	updateTexture() {
		this.value = this.previousTexture ? this.passNode.getPreviousTexture(this.textureName) : this.passNode.getTexture(this.textureName);
	}
	setup(builder) {
		this.updateTexture();
		return super.setup(builder);
	}
	clone() {
		const newNode = super.clone();
		newNode.textureName = this.textureName;
		newNode.previousTexture = this.previousTexture;
		return newNode;
	}
};
/**
* Represents a render pass (sometimes called beauty pass) in context of post processing.
* This pass produces a render for the given scene and camera and can provide multiple outputs
* via MRT for further processing.
*
* ```js
* const postProcessing = new RenderPipeline( renderer );
*
* const scenePass = pass( scene, camera );
*
* postProcessing.outputNode = scenePass;
* ```
*
* @augments Node
*/
var PassNode = class PassNode extends Node {
	static get type() {
		return "PassNode";
	}
	/**
	* Constructs a new pass node.
	*
	* @param {('color'|'depth')} scope - The scope of the pass. The scope determines whether the node outputs color or depth.
	* @param {Scene} scene - A reference to the scene.
	* @param {Camera} camera - A reference to the camera.
	* @param {Object} options - Options for the internal render target.
	*/
	constructor(scope, scene, camera, options = {}) {
		super("vec4");
		/**
		* The scope of the pass. The scope determines whether the node outputs color or depth.
		*
		* @type {('color'|'depth')}
		*/
		this.scope = scope;
		/**
		* A reference to the scene.
		*
		* @type {Scene}
		*/
		this.scene = scene;
		/**
		* A reference to the camera.
		*
		* @type {Camera}
		*/
		this.camera = camera;
		/**
		* Options for the internal render target.
		*
		* @type {Object}
		*/
		this.options = options;
		/**
		* The pass's pixel width. Will be kept automatically kept in sync with the renderer's width.
		* @private
		* @type {number}
		* @default 1
		*/
		this._width = 1;
		/**
		* The pass's pixel height. Will be kept automatically kept in sync with the renderer's height.
		* @private
		* @type {number}
		* @default 1
		*/
		this._height = 1;
		const renderTarget = new RenderTarget(this._width, this._height, {
			type: HalfFloatType,
			...options
		});
		renderTarget.texture.name = "output";
		let depthTexture = null;
		if (this.scope === PassNode.DEPTH || options.depthBuffer !== false) {
			if (options.depthTexture !== void 0) depthTexture = options.depthTexture;
			else {
				depthTexture = new DepthTexture();
				if (renderTarget.stencilBuffer === true) {
					depthTexture.format = DepthStencilFormat;
					depthTexture.type = UnsignedInt248Type;
				}
			}
			depthTexture.isRenderTargetTexture = true;
			depthTexture.name = "Pass / Depth";
			renderTarget.depthTexture = depthTexture;
		}
		/**
		* The pass's render target.
		*
		* @type {RenderTarget}
		*/
		this.renderTarget = renderTarget;
		/**
		* An optional override material for the pass.
		*
		* @type {Material|null}
		*/
		this.overrideMaterial = null;
		/**
		* Whether the pass is transparent.
		*
		* @type {boolean}
		* @default true
		*/
		this.transparent = true;
		/**
		* Whether the pass is opaque.
		*
		* @type {boolean}
		* @default true
		*/
		this.opaque = true;
		this.lighting = null;
		/**
		* Whether the renderer should automatically clear before rendering the pass.
		*
		* @type {boolean}
		* @default true
		*/
		this.autoClear = options.autoClear !== void 0 ? options.autoClear : true;
		/**
		* Whether the color buffer should be cleared.
		*
		* @type {boolean}
		* @default true
		*/
		this.autoClearColor = options.autoClearColor !== void 0 ? options.autoClearColor : true;
		/**
		* Whether the depth buffer should be cleared.
		*
		* @type {boolean}
		* @default true
		*/
		this.autoClearDepth = options.autoClearDepth !== void 0 ? options.autoClearDepth : true;
		/**
		* Whether the stencil buffer should be cleared.
		*
		* @type {boolean}
		* @default true
		*/
		this.autoClearStencil = options.autoClearStencil !== void 0 ? options.autoClearStencil : true;
		/**
		* An optional global context for the pass.
		*
		* @type {ContextNode|null}
		*/
		this.contextNode = null;
		/**
		* A cache for the context node.
		*
		* @private
		* @type {?Object}
		* @default null
		*/
		this._contextNodeCache = null;
		/**
		* A dictionary holding the internal result textures.
		*
		* @private
		* @type {{ output: Texture, depth: ?DepthTexture }}
		*/
		this._textures = { output: renderTarget.texture };
		if (depthTexture !== null) this._textures.depth = depthTexture;
		/**
		* A dictionary holding the internal texture nodes.
		*
		* @private
		* @type {Object<string, TextureNode>}
		*/
		this._textureNodes = {};
		/**
		* A dictionary holding the internal depth nodes.
		*
		* @private
		* @type {Object}
		*/
		this._linearDepthNodes = {};
		/**
		* A dictionary holding the internal viewZ nodes.
		*
		* @private
		* @type {Object}
		*/
		this._viewZNodes = {};
		/**
		* A dictionary holding the texture data of the previous frame.
		* Used for computing velocity/motion vectors.
		*
		* @private
		* @type {Object<string, Texture>}
		*/
		this._previousTextures = {};
		/**
		* A dictionary holding the texture nodes of the previous frame.
		* Used for computing velocity/motion vectors.
		*
		* @private
		* @type {Object<string, TextureNode>}
		*/
		this._previousTextureNodes = {};
		/**
		* The `near` property of the camera as a uniform.
		*
		* @private
		* @type {UniformNode}
		*/
		this._cameraNear = uniform(0);
		/**
		* The `far` property of the camera as a uniform.
		*
		* @private
		* @type {UniformNode}
		*/
		this._cameraFar = uniform(0);
		/**
		* A MRT node configuring the MRT settings.
		*
		* @private
		* @type {?MRTNode}
		* @default null
		*/
		this._mrt = null;
		/**
		* Layer object for configuring the camera that is used
		* to produce the pass.
		*
		* @private
		* @type {?Layers}
		* @default null
		*/
		this._layers = null;
		/**
		* Scales the resolution of the internal render target.
		*
		* @private
		* @type {number}
		* @default 1
		*/
		this._resolutionScale = 1;
		/**
		* Custom viewport definition.
		*
		* @private
		* @type {?Vector4}
		* @default null
		*/
		this._viewport = null;
		/**
		* Custom scissor definition.
		*
		* @private
		* @type {?Vector4}
		* @default null
		*/
		this._scissor = null;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isPassNode = true;
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders the
		* scene once per frame in its {@link PassNode#updateBefore} method.
		*
		* @type {string}
		* @default 'frame'
		*/
		this.updateBeforeType = NodeUpdateType.FRAME;
		/**
		* This flag is used for global cache.
		*
		* @type {boolean}
		* @default true
		*/
		this.global = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* Sets the resolution scale for the pass.
	* The resolution scale is a factor that is multiplied with the renderer's width and height.
	*
	* @param {number} resolutionScale - The resolution scale to set. A value of `1` means full resolution.
	* @return {PassNode} A reference to this pass.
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
	* Sets the resolution for the pass.
	* The resolution is a factor that is multiplied with the renderer's width and height.
	*
	* @param {number} resolution - The resolution to set. A value of `1` means full resolution.
	* @return {PassNode} A reference to this pass.
	* @deprecated since r181. Use {@link PassNode#setResolutionScale `setResolutionScale()`} instead.
	*/
	setResolution(resolution) {
		warn("PassNode: .setResolution() is deprecated. Use .setResolutionScale() instead.");
		return this.setResolutionScale(resolution);
	}
	/**
	* Gets the current resolution of the pass.
	*
	* @return {number} The current resolution. A value of `1` means full resolution.
	* @deprecated since r181. Use {@link PassNode#getResolutionScale `getResolutionScale()`} instead.
	*/
	getResolution() {
		warn("PassNode: .getResolution() is deprecated. Use .getResolutionScale() instead.");
		return this.getResolutionScale();
	}
	/**
	* Sets the layer configuration that should be used when rendering the pass.
	*
	* @param {Layers} layers - The layers object to set.
	* @return {PassNode} A reference to this pass.
	*/
	setLayers(layers) {
		this._layers = layers;
		return this;
	}
	/**
	* Gets the current layer configuration of the pass.
	*
	* @return {?Layers} .
	*/
	getLayers() {
		return this._layers;
	}
	/**
	* Sets the given MRT node to setup MRT for this pass.
	*
	* @param {MRTNode} mrt - The MRT object.
	* @return {PassNode} A reference to this pass.
	*/
	setMRT(mrt) {
		this._mrt = mrt;
		return this;
	}
	/**
	* Returns the current MRT node.
	*
	* @return {MRTNode} The current MRT node.
	*/
	getMRT() {
		return this._mrt;
	}
	/**
	* Returns the texture for the given output name.
	*
	* @param {string} name - The output name to get the texture for.
	* @return {Texture} The texture.
	*/
	getTexture(name) {
		let texture = this._textures[name];
		if (texture === void 0) {
			if (name === "depth") throw new Error("THREE.PassNode: Depth texture is not available for this pass.");
			texture = this.renderTarget.texture.clone();
			texture.name = name;
			this._textures[name] = texture;
			this.renderTarget.textures.push(texture);
		}
		return texture;
	}
	/**
	* Returns the texture holding the data of the previous frame for the given output name.
	*
	* @param {string} name - The output name to get the texture for.
	* @return {Texture} The texture holding the data of the previous frame.
	*/
	getPreviousTexture(name) {
		let texture = this._previousTextures[name];
		if (texture === void 0) {
			texture = this.getTexture(name).clone();
			this._previousTextures[name] = texture;
		}
		return texture;
	}
	/**
	* Switches current and previous textures for the given output name.
	*
	* @param {string} name - The output name.
	*/
	toggleTexture(name) {
		const prevTexture = this._previousTextures[name];
		if (prevTexture !== void 0) {
			const texture = this._textures[name];
			if (texture === this.renderTarget.depthTexture) this.renderTarget.depthTexture = prevTexture;
			else {
				const index = this.renderTarget.textures.indexOf(texture);
				this.renderTarget.textures[index] = prevTexture;
			}
			this._textures[name] = prevTexture;
			this._previousTextures[name] = texture;
			this._textureNodes[name].updateTexture();
			this._previousTextureNodes[name].updateTexture();
		}
	}
	/**
	* Returns the texture node for the given output name.
	*
	* @param {string} [name='output'] - The output name to get the texture node for.
	* @return {TextureNode} The texture node.
	*/
	getTextureNode(name = "output") {
		let textureNode = this._textureNodes[name];
		if (textureNode === void 0) {
			textureNode = new PassMultipleTextureNode(this, name);
			textureNode.updateTexture();
			this._textureNodes[name] = textureNode;
		}
		return textureNode;
	}
	/**
	* Returns the previous texture node for the given output name.
	*
	* @param {string} [name='output'] - The output name to get the previous texture node for.
	* @return {TextureNode} The previous texture node.
	*/
	getPreviousTextureNode(name = "output") {
		let textureNode = this._previousTextureNodes[name];
		if (textureNode === void 0) {
			if (this._textureNodes[name] === void 0) this.getTextureNode(name);
			textureNode = new PassMultipleTextureNode(this, name, true);
			textureNode.updateTexture();
			this._previousTextureNodes[name] = textureNode;
		}
		return textureNode;
	}
	/**
	* Returns a viewZ node of this pass.
	*
	* @param {string} [name='depth'] - The output name to get the viewZ node for. In most cases the default `'depth'` can be used however the parameter exists for custom depth outputs.
	* @return {Node} The viewZ node.
	*/
	getViewZNode(name = "depth") {
		let viewZNode = this._viewZNodes[name];
		if (viewZNode === void 0) {
			const cameraNear = this._cameraNear;
			const cameraFar = this._cameraFar;
			this._viewZNodes[name] = viewZNode = depthToViewZ(this.getTextureNode(name), cameraNear, cameraFar, this.camera);
		}
		return viewZNode;
	}
	/**
	* Returns a linear depth node of this pass.
	*
	* @param {string} [name='depth'] - The output name to get the linear depth node for. In most cases the default `'depth'` can be used however the parameter exists for custom depth outputs.
	* @return {Node} The linear depth node.
	*/
	getLinearDepthNode(name = "depth") {
		let linearDepthNode = this._linearDepthNodes[name];
		if (linearDepthNode === void 0) {
			const cameraNear = this._cameraNear;
			const cameraFar = this._cameraFar;
			const viewZNode = this.getViewZNode(name);
			this._linearDepthNodes[name] = linearDepthNode = viewZToOrthographicDepth(viewZNode, cameraNear, cameraFar);
		}
		return linearDepthNode;
	}
	/**
	* Precompiles the pass.
	*
	* Note that this method must be called after the pass configuration is complete.
	* So calls like `setMRT()` and `getTextureNode()` must proceed the precompilation.
	*
	* @async
	* @param {Renderer} renderer - The renderer.
	* @return {Promise} A Promise that resolves when the compile has been finished.
	* @see {@link Renderer#compileAsync}
	*/
	async compileAsync(renderer) {
		const currentRenderTarget = renderer.getRenderTarget();
		const currentMRT = renderer.getMRT();
		const currentContextNode = renderer.contextNode;
		this._setupRenderTarget(renderer);
		renderer.getDrawingBufferSize(_size);
		this.setSize(_size.width, _size.height);
		renderer.setRenderTarget(this.renderTarget);
		renderer.setMRT(this._mrt);
		if (this.contextNode !== null) renderer.contextNode = this._getContextNode(renderer);
		const promise = renderer.compileAsync(this.scene, this.camera);
		renderer.setRenderTarget(currentRenderTarget);
		renderer.setMRT(currentMRT);
		renderer.contextNode = currentContextNode;
		await promise;
	}
	setup(builder) {
		if (this.contextNode !== null) {
			const contextData = this.contextNode.getFlowContextData();
			builder.addStack();
			for (const name in contextData) {
				const value = contextData[name];
				if (value && value.isNode === true) value.build(builder);
			}
			builder.removeStack();
		}
		this._setupRenderTarget(builder.renderer);
		return this.scope === PassNode.COLOR ? this.getTextureNode() : this.getLinearDepthNode();
	}
	updateBefore(frame) {
		const { renderer } = frame;
		const { scene } = this;
		let camera;
		const outputRenderTarget = renderer.getOutputRenderTarget();
		if (outputRenderTarget && outputRenderTarget.isXRRenderTarget === true) {
			camera = renderer.xr.getCamera();
			renderer.xr.updateCamera(camera);
			_size.set(outputRenderTarget.width, outputRenderTarget.height);
		} else {
			camera = this.camera;
			renderer.getDrawingBufferSize(_size);
		}
		this.setSize(_size.width, _size.height);
		const currentRenderTarget = renderer.getRenderTarget();
		const currentMRT = renderer.getMRT();
		const currentAutoClear = renderer.autoClear;
		const currentAutoClearColor = renderer.autoClearColor;
		const currentAutoClearDepth = renderer.autoClearDepth;
		const currentAutoClearStencil = renderer.autoClearStencil;
		const currentTransparent = renderer.transparent;
		const currentOpaque = renderer.opaque;
		const currentLighting = renderer.lighting;
		const currentMask = camera.layers.mask;
		const currentContextNode = renderer.contextNode;
		const currentOverrideMaterial = scene.overrideMaterial;
		this._cameraNear.value = camera.near;
		this._cameraFar.value = camera.far;
		if (this._layers !== null) camera.layers.mask = this._layers.mask;
		for (const name in this._previousTextures) this.toggleTexture(name);
		if (this.overrideMaterial !== null) scene.overrideMaterial = this.overrideMaterial;
		renderer.setRenderTarget(this.renderTarget);
		renderer.setMRT(this._mrt);
		renderer.autoClear = this.autoClear;
		renderer.autoClearColor = this.autoClearColor;
		renderer.autoClearDepth = this.autoClearDepth;
		renderer.autoClearStencil = this.autoClearStencil;
		renderer.transparent = this.transparent;
		renderer.opaque = this.opaque;
		if (this.lighting !== null) renderer.lighting = this.lighting;
		if (this.contextNode !== null) renderer.contextNode = this._getContextNode(renderer);
		const currentSceneName = scene.name;
		scene.name = this.name ? this.name : scene.name;
		renderer.render(scene, camera);
		scene.name = currentSceneName;
		scene.overrideMaterial = currentOverrideMaterial;
		renderer.setRenderTarget(currentRenderTarget);
		renderer.setMRT(currentMRT);
		renderer.autoClear = currentAutoClear;
		renderer.autoClearColor = currentAutoClearColor;
		renderer.autoClearDepth = currentAutoClearDepth;
		renderer.autoClearStencil = currentAutoClearStencil;
		renderer.transparent = currentTransparent;
		renderer.opaque = currentOpaque;
		renderer.contextNode = currentContextNode;
		renderer.lighting = currentLighting;
		camera.layers.mask = currentMask;
	}
	/**
	* Setups the render target attachments of the pass to match the renderer.
	*
	* @private
	* @param {Renderer} renderer - The renderer.
	*/
	_setupRenderTarget(renderer) {
		this.renderTarget.samples = this.options.samples !== void 0 ? this.options.samples : renderer.samples;
		this.renderTarget.texture.type = this.options.type !== void 0 ? this.options.type : renderer.getOutputBufferType();
		if (renderer.reversedDepthBuffer === true && this.renderTarget.depthTexture !== null) this.renderTarget.depthTexture.type = FloatType;
		for (const name in this._previousTextures) this._previousTextures[name].type = this._textures[name].type;
	}
	/**
	* Returns the context node of the pass merged with the context node of the renderer.
	*
	* @private
	* @param {Renderer} renderer - The renderer.
	* @return {ContextNode} The context node.
	*/
	_getContextNode(renderer) {
		const rendererContextNode = renderer.contextNode;
		const cache = this._contextNodeCache;
		if (cache === null || cache.version !== this.version || cache.rendererContextNode !== rendererContextNode || cache.rendererVersion !== rendererContextNode.version) this._contextNodeCache = {
			version: this.version,
			rendererContextNode,
			rendererVersion: rendererContextNode.version,
			context: context(mergeContext(rendererContextNode.getFlowContextData(), this.contextNode.getFlowContextData()))
		};
		return this._contextNodeCache.context;
	}
	/**
	* Sets the size of the pass's render target in physical pixels. The size is multiplied by the resolution scale.
	*
	* @param {number} width - The width to set.
	* @param {number} height - The height to set.
	*/
	setSize(width, height) {
		this._width = width;
		this._height = height;
		const effectiveWidth = Math.floor(this._width * this._resolutionScale);
		const effectiveHeight = Math.floor(this._height * this._resolutionScale);
		this.renderTarget.setSize(effectiveWidth, effectiveHeight);
		if (this._scissor !== null) {
			this.renderTarget.scissor.copy(this._scissor).multiplyScalar(this._resolutionScale).floor();
			this.renderTarget.scissorTest = true;
		} else this.renderTarget.scissorTest = false;
		if (this._viewport !== null) this.renderTarget.viewport.copy(this._viewport).multiplyScalar(this._resolutionScale).floor();
	}
	/**
	* This method allows to define the pass's scissor rectangle. By default, the scissor rectangle is kept
	* in sync with the pass's dimensions. To reverse the process and use auto-sizing again, call the method
	* with `null` as the single argument.
	*
	* @param {?(number | Vector4)} x - The horizontal coordinate for the upper left corner of the box in logical pixel unit.
	* Instead of passing four arguments, the method also works with a single four-dimensional vector.
	* @param {number} y - The vertical coordinate for the upper left corner of the box in logical pixel unit.
	* @param {number} width - The width of the scissor box in logical pixel unit.
	* @param {number} height - The height of the scissor box in logical pixel unit.
	*/
	setScissor(x, y, width, height) {
		if (x === null) this._scissor = null;
		else {
			if (this._scissor === null) this._scissor = new Vector4();
			if (x.isVector4) this._scissor.copy(x);
			else this._scissor.set(x, y, width, height);
		}
	}
	/**
	* This method allows to define the pass's viewport. By default, the viewport is kept in sync
	* with the pass's dimensions. To reverse the process and use auto-sizing again, call the method
	* with `null` as the single argument.
	*
	* @param {number | Vector4} x - The horizontal coordinate for the upper left corner of the viewport origin in logical pixel unit.
	* @param {number} y - The vertical coordinate for the upper left corner of the viewport origin in logical pixel unit.
	* @param {number} width - The width of the viewport in logical pixel unit.
	* @param {number} height - The height of the viewport in logical pixel unit.
	*/
	setViewport(x, y, width, height) {
		if (x === null) this._viewport = null;
		else {
			if (this._viewport === null) this._viewport = new Vector4();
			if (x.isVector4) this._viewport.copy(x);
			else this._viewport.set(x, y, width, height);
		}
	}
	/**
	* Frees internal resources. Should be called when the node is no longer in use.
	*/
	dispose() {
		super.dispose();
		this.renderTarget.dispose();
	}
	/**
	* @static
	* @type {'color'}
	* @default 'color'
	*/
	static get COLOR() {
		return "color";
	}
	/**
	* @static
	* @type {'depth'}
	* @default 'depth'
	*/
	static get DEPTH() {
		return "depth";
	}
};
/**
* TSL function for creating a pass node.
*
* @tsl
* @function
* @param {Scene} scene - A reference to the scene.
* @param {Camera} camera - A reference to the camera.
* @param {Object} options - Options for the internal render target.
* @returns {PassNode}
*/
var pass = (scene, camera, options) => new PassNode(PassNode.COLOR, scene, camera, options);
/**
* TSL function for creating a pass texture node.
*
* @tsl
* @function
* @param {PassNode} pass - The pass node.
* @param {Texture} texture - The output texture.
* @returns {PassTextureNode}
*/
var passTexture = (pass, texture) => new PassTextureNode(pass, texture);
/**
* TSL function for creating a depth pass node.
*
* @tsl
* @function
* @param {Scene} scene - A reference to the scene.
* @param {Camera} camera - A reference to the camera.
* @param {Object} options - Options for the internal render target.
* @returns {PassNode}
*/
var depthPass = (scene, camera, options) => new PassNode(PassNode.DEPTH, scene, camera, options);
/**
* Represents a render pass for producing a toon outline effect on compatible objects.
* Only 3D objects with materials of type `MeshToonMaterial` and `MeshToonNodeMaterial`
* will receive the outline.
*
* ```js
* const postProcessing = new RenderPipeline( renderer );
*
* const scenePass = toonOutlinePass( scene, camera );
*
* postProcessing.outputNode = scenePass;
* ```
* @augments PassNode
*/
var ToonOutlinePassNode = class extends PassNode {
	static get type() {
		return "ToonOutlinePassNode";
	}
	/**
	* Constructs a new outline pass node.
	*
	* @param {Scene} scene - A reference to the scene.
	* @param {Camera} camera - A reference to the camera.
	* @param {Node} colorNode - Defines the outline's color.
	* @param {Node} thicknessNode - Defines the outline's thickness.
	* @param {?Node} [alphaNode=null] - Defines the outline's alpha. Enables alpha blending when set.
	*/
	constructor(scene, camera, colorNode, thicknessNode, alphaNode = null) {
		super(PassNode.COLOR, scene, camera);
		/**
		* Defines the outline's color.
		*
		* @type {Node}
		*/
		this.colorNode = colorNode;
		/**
		* Defines the outline's thickness.
		*
		* @type {Node}
		*/
		this.thicknessNode = thicknessNode;
		/**
		* Defines the outline's alpha. Enables alpha blending when set.
		*
		* @type {?Node}
		* @default null
		*/
		this.alphaNode = alphaNode;
		/**
		* The outline material for toon materials without node modifications.
		*
		* @private
		* @type {NodeMaterial}
		*/
		this._outlineMaterial = this._createMaterial();
		/**
		* An internal material cache.
		*
		* @private
		* @type {Map<Material, NodeMaterial>}
		*/
		this._materialCache = /* @__PURE__ */ new Map();
		/**
		* Disposes the outline material of a disposed toon material.
		*
		* @private
		* @type {Function}
		*/
		this._onMaterialDispose = (event) => {
			const originalMaterial = event.target;
			originalMaterial.removeEventListener("dispose", this._onMaterialDispose);
			this._materialCache.get(originalMaterial).dispose();
			this._materialCache.delete(originalMaterial);
		};
		/**
		* The name of this pass.
		*
		* @type {string}
		* @default 'Outline Pass'
		*/
		this.name = "Outline Pass";
	}
	updateBefore(frame) {
		const { renderer } = frame;
		const currentRenderObjectFunction = renderer.getRenderObjectFunction();
		renderer.setRenderObjectFunction((object, scene, camera, geometry, material, group, lightsNode, clippingContext) => {
			if (material.isMeshToonMaterial || material.isMeshToonNodeMaterial) {
				if (material.wireframe === false) {
					const outlineMaterial = this._getOutlineMaterial(material);
					renderer.renderObject(object, scene, camera, geometry, outlineMaterial, group, lightsNode, clippingContext);
				}
			}
			renderer.renderObject(object, scene, camera, geometry, material, group, lightsNode, clippingContext);
		});
		super.updateBefore(frame);
		renderer.setRenderObjectFunction(currentRenderObjectFunction);
	}
	/**
	* Frees internal resources. Should be called when the node is no longer in use.
	*/
	dispose() {
		super.dispose();
		this._outlineMaterial.dispose();
		for (const [originalMaterial, outlineMaterial] of this._materialCache) {
			originalMaterial.removeEventListener("dispose", this._onMaterialDispose);
			outlineMaterial.dispose();
		}
		this._materialCache.clear();
	}
	/**
	* Creates the material used for outline rendering.
	*
	* @private
	* @return {NodeMaterial} The outline material.
	*/
	_createMaterial() {
		const material = new NodeMaterial();
		material.isMeshToonOutlineMaterial = true;
		material.name = "Toon_Outline";
		material.side = 1;
		const outlineNormal = normalLocal.negate();
		const mvp = cameraProjectionMatrix.mul(modelViewMatrix);
		const ratio = float(1);
		const pos = mvp.mul(vec4(positionLocal, 1));
		const pos2 = mvp.mul(vec4(positionLocal.add(outlineNormal), 1));
		const norm = normalize(pos.sub(pos2));
		material.vertexNode = pos.add(norm.mul(this.thicknessNode).mul(pos.w).mul(ratio));
		if (this.alphaNode !== null) {
			material.colorNode = vec4(this.colorNode, this.alphaNode);
			material.transparent = true;
		} else material.colorNode = vec4(this.colorNode, 1);
		return material;
	}
	/**
	* For the given toon material, this method returns a corresponding
	* outline material.
	*
	* @private
	* @param {(MeshToonMaterial|MeshToonNodeMaterial)} originalMaterial - The toon material.
	* @return {NodeMaterial} The outline material.
	*/
	_getOutlineMaterial(originalMaterial) {
		if (!originalMaterial.positionNode) return this._outlineMaterial;
		let force = false;
		let outlineMaterial = this._materialCache.get(originalMaterial);
		if (outlineMaterial === void 0) {
			outlineMaterial = this._createMaterial();
			this._materialCache.set(originalMaterial, outlineMaterial);
			originalMaterial.addEventListener("dispose", this._onMaterialDispose);
			force = true;
		}
		if (outlineMaterial.version !== originalMaterial.version || force === true) {
			outlineMaterial.positionNode = originalMaterial.positionNode || null;
			outlineMaterial.version = originalMaterial.version;
		}
		return outlineMaterial;
	}
};
/**
* TSL function for creating a toon outline pass node.
*
* @tsl
* @function
* @param {Scene} scene - A reference to the scene.
* @param {Camera} camera - A reference to the camera.
* @param {Color} [color=new Color( 0, 0, 0 )] - Defines the outline's color.
* @param {number} [thickness=0.003] - Defines the outline's thickness.
* @param {?number} [alpha=null] - Defines the outline's alpha. Enables alpha blending when set.
* @returns {ToonOutlinePassNode}
*/
var toonOutlinePass = (scene, camera, color = new Color(0, 0, 0), thickness = .003, alpha = null) => new ToonOutlinePassNode(scene, camera, nodeObject(color), nodeObject(thickness), nodeObject(alpha));
/**
* Linear tone mapping, exposure only.
*
* @tsl
* @function
* @param {Node<vec3>} color - The color that should be tone mapped.
* @param {Node<float>} exposure - The exposure.
* @return {Node<vec3>} The tone mapped color.
*/
var linearToneMapping = /*@__PURE__*/ Fn(([color, exposure]) => {
	return color.mul(exposure).clamp();
}, {
	color: "vec3",
	exposure: "float",
	return: "vec3"
});
/**
* Reinhard tone mapping.
*
* Reference: {@link https://www.cs.utah.edu/docs/techreports/2002/pdf/UUCS-02-001.pdf}
*
* @tsl
* @function
* @param {Node<vec3>} color - The color that should be tone mapped.
* @param {Node<float>} exposure - The exposure.
* @return {Node<vec3>} The tone mapped color.
*/
var reinhardToneMapping = /*@__PURE__*/ Fn(([color, exposure]) => {
	color = color.mul(exposure);
	return color.div(color.add(1)).clamp();
}, {
	color: "vec3",
	exposure: "float",
	return: "vec3"
});
/**
* Cineon tone mapping.
*
* Reference: {@link http://filmicworlds.com/blog/filmic-tonemapping-operators/}
*
* @tsl
* @function
* @param {Node<vec3>} color - The color that should be tone mapped.
* @param {Node<float>} exposure - The exposure.
* @return {Node<vec3>} The tone mapped color.
*/
var cineonToneMapping = /*@__PURE__*/ Fn(([color, exposure]) => {
	color = color.mul(exposure);
	color = color.sub(.004).max(0);
	const a = color.mul(color.mul(6.2).add(.5));
	const b = color.mul(color.mul(6.2).add(1.7)).add(.06);
	return a.div(b).pow(2.2);
}, {
	color: "vec3",
	exposure: "float",
	return: "vec3"
});
var RRTAndODTFit = /*@__PURE__*/ Fn(([color]) => {
	const a = color.mul(color.add(.0245786)).sub(90537e-9);
	const b = color.mul(color.mul(.983729).add(.432951)).add(.238081);
	return a.div(b);
}, {
	color: "vec3",
	return: "vec3"
});
/**
* ACESFilmic tone mapping.
*
* Reference: {@link https://github.com/selfshadow/ltc_code/blob/master/webgl/shaders/ltc/ltc_blit.fs}
*
* @tsl
* @function
* @param {Node<vec3>} color - The color that should be tone mapped.
* @param {Node<float>} exposure - The exposure.
* @return {Node<vec3>} The tone mapped color.
*/
var acesFilmicToneMapping = /*@__PURE__*/ Fn(([color, exposure]) => {
	const ACESInputMat = mat3(.59719, .35458, .04823, .076, .90834, .01566, .0284, .13383, .83777);
	const ACESOutputMat = mat3(1.60475, -.53108, -.07367, -.10208, 1.10813, -.00605, -.00327, -.07276, 1.07602);
	color = color.mul(exposure).div(.6);
	color = ACESInputMat.mul(color);
	color = RRTAndODTFit(color);
	color = ACESOutputMat.mul(color);
	return color.clamp();
}, {
	color: "vec3",
	exposure: "float",
	return: "vec3"
});
var LINEAR_REC2020_TO_LINEAR_SRGB = /*@__PURE__*/ mat3(vec3(1.6605, -.1246, -.0182), vec3(-.5876, 1.1329, -.1006), vec3(-.0728, -.0083, 1.1187));
var LINEAR_SRGB_TO_LINEAR_REC2020 = /*@__PURE__*/ mat3(vec3(.6274, .0691, .0164), vec3(.3293, .9195, .088), vec3(.0433, .0113, .8956));
var agxDefaultContrastApprox = /*@__PURE__*/ Fn(([x_immutable]) => {
	const x = vec3(x_immutable).toVar();
	const x2 = vec3(x.mul(x)).toVar();
	const x4 = vec3(x2.mul(x2)).toVar();
	return float(15.5).mul(x4.mul(x2)).sub(mul(40.14, x4.mul(x))).add(mul(31.96, x4).sub(mul(6.868, x2.mul(x))).add(mul(.4298, x2).add(mul(.1191, x).sub(.00232))));
}, {
	x: "vec3",
	return: "vec3"
});
/**
* AgX tone mapping.
*
* @tsl
* @function
* @param {Node<vec3>} color - The color that should be tone mapped.
* @param {Node<float>} exposure - The exposure.
* @return {Node<vec3>} The tone mapped color.
*/
var agxToneMapping = /*@__PURE__*/ Fn(([color, exposure]) => {
	const colortone = vec3(color).toVar();
	const AgXInsetMatrix = mat3(vec3(.856627153315983, .137318972929847, .11189821299995), vec3(.0951212405381588, .761241990602591, .0767994186031903), vec3(.0482516061458583, .101439036467562, .811302368396859));
	const AgXOutsetMatrix = mat3(vec3(1.1271005818144368, -.1413297634984383, -.14132976349843826), vec3(-.11060664309660323, 1.157823702216272, -.11060664309660294), vec3(-.016493938717834573, -.016493938717834257, 1.2519364065950405));
	const AgxMinEv = float(-12.47393);
	const AgxMaxEv = float(4.026069);
	colortone.mulAssign(exposure);
	colortone.assign(LINEAR_SRGB_TO_LINEAR_REC2020.mul(colortone));
	colortone.assign(AgXInsetMatrix.mul(colortone));
	colortone.assign(max(colortone, 1e-10));
	colortone.assign(log2(colortone));
	colortone.assign(colortone.sub(AgxMinEv).div(AgxMaxEv.sub(AgxMinEv)));
	colortone.assign(clamp(colortone, 0, 1));
	colortone.assign(agxDefaultContrastApprox(colortone));
	colortone.assign(AgXOutsetMatrix.mul(colortone));
	colortone.assign(pow(max(vec3(0), colortone), vec3(2.2)));
	colortone.assign(LINEAR_REC2020_TO_LINEAR_SRGB.mul(colortone));
	colortone.assign(clamp(colortone, 0, 1));
	return colortone;
}, {
	color: "vec3",
	exposure: "float",
	return: "vec3"
});
/**
* Neutral tone mapping.
*
* Reference: {@link https://modelviewer.dev/examples/tone-mapping}
*
* @tsl
* @function
* @param {Node<vec3>} color - The color that should be tone mapped.
* @param {Node<float>} exposure - The exposure.
* @return {Node<vec3>} The tone mapped color.
*/
var neutralToneMapping = /*@__PURE__*/ Fn(([color, exposure]) => {
	const StartCompression = float(.76);
	const Desaturation = float(.15);
	color = color.mul(exposure);
	const x = min(color.r, min(color.g, color.b));
	const offset = select(x.lessThan(.08), x.sub(mul(6.25, x.mul(x))), .04);
	color.subAssign(offset);
	const peak = max(color.r, max(color.g, color.b));
	If(peak.lessThan(StartCompression), () => {
		return color;
	});
	const d = sub(1, StartCompression);
	const newPeak = sub(1, d.mul(d).div(peak.add(d.sub(StartCompression))));
	color.mulAssign(newPeak.div(peak));
	const g = sub(1, div(1, Desaturation.mul(peak.sub(newPeak)).add(1)));
	return mix(color, vec3(newPeak), g);
}, {
	color: "vec3",
	exposure: "float",
	return: "vec3"
});
/**
* This class represents native code sections. It is the base
* class for modules like {@link FunctionNode} which allows to implement
* functions with native shader languages.
*
* @augments Node
*/
var CodeNode = class extends Node {
	static get type() {
		return "CodeNode";
	}
	/**
	* Constructs a new code node.
	*
	* @param {string} [code=''] - The native code.
	* @param {Array<Node>} [includes=[]] - An array of includes.
	* @param {('js'|'wgsl'|'glsl')} [language=''] - The used language.
	*/
	constructor(code = "", includes = [], language = "") {
		super("code");
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isCodeNode = true;
		/**
		* This flag is used for global cache.
		*
		* @type {boolean}
		* @default true
		*/
		this.global = true;
		/**
		* The native code.
		*
		* @type {string}
		* @default ''
		*/
		this.code = code;
		/**
		* An array of includes
		*
		* @type {Array<Node>}
		* @default []
		*/
		this.includes = includes;
		/**
		* The used language.
		*
		* @type {('js'|'wgsl'|'glsl')}
		* @default ''
		*/
		this.language = language;
	}
	isCacheable() {
		return false;
	}
	/**
	* Sets the includes of this code node.
	*
	* @param {Array<Node>} includes - The includes to set.
	* @return {CodeNode} A reference to this node.
	*/
	setIncludes(includes) {
		this.includes = includes;
		return this;
	}
	/**
	* Returns the includes of this code node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Array<Node>} The includes.
	*/
	getIncludes() {
		return this.includes;
	}
	generate(builder, output) {
		const type = this.getNodeType(builder);
		const nodeCode = builder.getCodeFromNode(this, type);
		nodeCode.code = this.code;
		builder.addCode(this);
		return builder.format(nodeCode.code, type, output);
	}
	serialize(data) {
		super.serialize(data);
		data.code = this.code;
		data.language = this.language;
	}
	deserialize(data) {
		super.deserialize(data);
		this.code = data.code;
		this.language = data.language;
	}
};
/**
* TSL function for creating a code node.
*
* @tsl
* @function
* @param {string} [code] - The native code.
* @param {?Array<Node>} [includes=[]] - An array of includes.
* @param {?('js'|'wgsl'|'glsl')} [language=''] - The used language.
* @returns {CodeNode}
*/
var code = /*@__PURE__*/ nodeProxy(CodeNode).setParameterLength(1, 3);
/**
* TSL function for creating a JS code node.
*
* @tsl
* @function
* @param {string} src - The native code.
* @param {Array<Node>} includes - An array of includes.
* @returns {CodeNode}
*/
var js = (src, includes) => code(src, includes, "js");
/**
* TSL function for creating a WGSL code node.
*
* @tsl
* @function
* @param {string} src - The native code.
* @param {Array<Node>} includes - An array of includes.
* @returns {CodeNode}
*/
var wgsl = (src, includes) => code(src, includes, "wgsl");
/**
* TSL function for creating a GLSL code node.
*
* @tsl
* @function
* @param {string} src - The native code.
* @param {Array<Node>} includes - An array of includes.
* @returns {CodeNode}
*/
var glsl = (src, includes) => code(src, includes, "glsl");
/**
* This class represents a native shader function. It can be used to implement
* certain aspects of a node material with native shader code. There are two predefined
* TSL functions for easier usage.
*
* - `wgslFn`: Creates a WGSL function node.
* - `glslFn`: Creates a GLSL function node.
*
* A basic example with one include looks like so:
*
* ```js
* const desaturateWGSLFn = wgslFn( `
*	fn desaturate( color:vec3<f32> ) -> vec3<f32> {
*		let lum = vec3<f32>( 0.299, 0.587, 0.114 );
*		return vec3<f32>( dot( lum, color ) );
*	}`
*);
* const someWGSLFn = wgslFn( `
*	fn someFn( color:vec3<f32> ) -> vec3<f32> {
* 		return desaturate( color );
* 	}
* `, [ desaturateWGSLFn ] );
* material.colorNode = someWGSLFn( { color: texture( map ) } );
*```
* @augments CodeNode
*/
var FunctionNode = class extends CodeNode {
	static get type() {
		return "FunctionNode";
	}
	/**
	* Constructs a new function node.
	*
	* @param {string} [code=''] - The native code.
	* @param {Array<Node>} [includes=[]] - An array of includes.
	* @param {('js'|'wgsl'|'glsl')} [language=''] - The used language.
	*/
	constructor(code = "", includes = [], language = "") {
		super(code, includes, language);
	}
	/**
	* Whether the function only computes its return value, so its calls are dead code if their values are not read.
	* The node builder analyzes the code of a TSL function with layout when it generates it, see {@link NodeBuilder#flowShaderNode},
	* the code of a native function is not analyzed, so it can have side effects.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether the function is pure.
	*/
	isPure(builder) {
		return builder.getDataFromNode(this).pure === true;
	}
	/**
	* Returns the type of this function node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The type.
	*/
	generateNodeType(builder) {
		return this.getNodeFunction(builder).type;
	}
	/**
	* Returns the type of a member of this function node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @param {string} name - The name of the member.
	* @return {string} The type of the member.
	*/
	getMemberType(builder, name) {
		const type = this.getNodeType(builder);
		return builder.getStructTypeNode(type).getMemberType(builder, name);
	}
	/**
	* Returns the inputs of this function node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {Array<NodeFunctionInput>} The inputs.
	*/
	getInputs(builder) {
		return this.getNodeFunction(builder).inputs;
	}
	/**
	* Returns the node function for this function node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {NodeFunction} The node function.
	*/
	getNodeFunction(builder) {
		const nodeData = builder.getDataFromNode(this);
		let nodeFunction = nodeData.nodeFunction;
		if (nodeFunction === void 0) {
			nodeFunction = builder.parser.parseFunction(this.code);
			nodeData.nodeFunction = nodeFunction;
		}
		return nodeFunction;
	}
	generate(builder, output) {
		const nodeFunction = this.getNodeFunction(builder);
		const nodeData = builder.getDataFromNode(this);
		const type = nodeFunction.type;
		let propertyName = nodeData.functionPropertyName;
		if (propertyName === void 0) {
			const name = nodeFunction.name;
			const nodeCode = builder.getCodeFromNode(this, type);
			if (name !== "") {
				nodeCode.name = name;
				builder.registerDeclaration(nodeCode);
			}
			propertyName = builder.getPropertyName(nodeCode);
			nodeCode.code = nodeFunction.getCode(propertyName) + "\n";
			nodeData.functionPropertyName = propertyName;
		}
		builder.addCode(this);
		if (output === "property") return propertyName;
		else return builder.format(`${propertyName}()`, type, output);
	}
};
var nativeFn = (code, includes = [], language = "") => {
	const functionNode = new FunctionNode(code, includes, language);
	const fn = (...params) => functionNode.call(...params).toAssignable();
	return nodeProxyConstructor(fn, functionNode);
};
var glslFn = (code, includes) => nativeFn(code, includes, "glsl");
var wgslFn = (code, includes) => nativeFn(code, includes, "wgsl");
/**
* Returns a node that represents the `z` coordinate in view space
* for the current fragment. It's a different representation of the
* default depth value.
*
* This value can be part of a computation that defines how the fog
* density increases when moving away from the camera.
*
* @param {NodeBuilder} builder - The current node builder.
* @return {Node} The viewZ node.
*/
function getViewZNode(builder) {
	let viewZ;
	const getViewZ = builder.context.getViewZ;
	if (getViewZ !== void 0) viewZ = getViewZ(this);
	return (viewZ || positionView.z).negate();
}
/**
* Constructs a new range factor node.
*
* @tsl
* @function
* @param {Node} near - Defines the near value.
* @param {Node} far - Defines the far value.
*/
var rangeFogFactor = /*@__PURE__*/ Fn(([near, far], builder) => {
	return smoothstep(near, far, getViewZNode(builder));
});
/**
* Represents an exponential squared fog. This type of fog gives
* a clear view near the camera and a faster than exponentially
* densening fog farther from the camera.
*
* @tsl
* @function
* @param {Node} density - Defines the fog density.
*/
var densityFogFactor = /*@__PURE__*/ Fn(([density], builder) => {
	const viewZ = getViewZNode(builder);
	return density.mul(density, viewZ, viewZ).negate().exp().oneMinus();
});
/**
* Constructs a new height fog factor node. This fog factor requires a Y-up coordinate system.
*
* @tsl
* @function
* @param {Node} density - Defines the fog density.
* @param {Node} height - The height threshold in world space. Everything below this y-coordinate is affected by fog.
*/
var exponentialHeightFogFactor = /*@__PURE__*/ Fn(([density, height], builder) => {
	const viewZ = getViewZNode(builder);
	const m = height.sub(positionWorld.y).max(0).toConst().mul(viewZ).toConst();
	return density.mul(density, m, m).negate().exp().oneMinus();
});
/**
* This class can be used to configure a fog for the scene.
* Nodes of this type are assigned to `Scene.fogNode`.
*
* @tsl
* @function
* @param {Node} color - Defines the color of the fog.
* @param {Node} factor - Defines how the fog is factored in the scene.
*/
var fog = /*@__PURE__*/ Fn(([color, factor]) => {
	return vec4(factor.toFloat().mix(output.rgb, color.toVec3()), output.a);
});
var _rangeId = 0;
var objectSeed = /*@__PURE__*/ uniform(0, "uint").onObjectUpdate(({ object }) => {
	const objectId = object !== null ? object.id : 0;
	return Math.imul(objectId, 0x9e3779b9) >>> 0;
});
/**
* `RangeNode` generates random per-instance values in a defined range.
* An exemplary use case for this utility node is to generate random per-instance
* colors:
* ```js
* const material = new MeshBasicNodeMaterial();
* material.colorNode = range( new Color( 0x000000 ), new Color( 0xFFFFFF ) );
* const mesh = new InstancedMesh( geometry, material, count );
* ```
* @augments Node
*/
var RangeNode = class extends Node {
	static get type() {
		return "RangeNode";
	}
	/**
	* Constructs a new range node.
	*
	* @param {Node<any>} [minNode=float()] - A node defining the lower bound of the range.
	* @param {Node<any>} [maxNode=float()] - A node defining the upper bound of the range.
	*/
	constructor(minNode = float(), maxNode = float()) {
		super();
		/**
		*  A node defining the lower bound of the range.
		*
		* @type {Node<any>}
		* @default float()
		*/
		this.minNode = minNode;
		/**
		*  A node defining the upper bound of the range.
		*
		* @type {Node<any>}
		* @default float()
		*/
		this.maxNode = maxNode;
		/**
		* Salt of the random sequence. It uses a counter of range nodes instead of the
		* global node id, so the values only change when range nodes are added or removed.
		*
		* @private
		* @type {number}
		*/
		this._salt = Math.imul(_rangeId++, 0x85ebca6b) >>> 0;
	}
	isCacheable() {
		return false;
	}
	/**
	* Returns the vector length which is computed based on the range definition.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {number} The vector length.
	*/
	getVectorLength(builder) {
		const minNode = this.getConstNode(this.minNode);
		const maxNode = this.getConstNode(this.maxNode);
		const minLength = builder.getTypeLength(getValueType(minNode.value));
		const maxLength = builder.getTypeLength(getValueType(maxNode.value));
		return minLength > maxLength ? minLength : maxLength;
	}
	/**
	* This method is overwritten since the node type is inferred from range definition.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		return builder.getTypeFromLength(this.getVectorLength(builder));
	}
	/**
	* Returns a constant node from the given node by traversing it.
	*
	* @param {Node} node - The node to traverse.
	* @returns {Node} The constant node, if found.
	*/
	getConstNode(node) {
		let output = null;
		node.traverse((n) => {
			if (n.isConstNode === true) output = n;
		});
		if (output === null) throw new NodeError("THREE.TSL: No \"ConstNode\" found in node graph.", this.stackTrace);
		return output;
	}
	setup(builder) {
		const minNode = this.getConstNode(this.minNode);
		const maxNode = this.getConstNode(this.maxNode);
		const minValue = minNode.value;
		const maxValue = maxNode.value;
		const minLength = builder.getTypeLength(getValueType(minValue));
		const maxLength = builder.getTypeLength(getValueType(maxValue));
		const min = new Vector4();
		const max = new Vector4();
		if (minLength === 1) min.setScalar(minValue);
		else if (minValue.isColor) min.set(minValue.r, minValue.g, minValue.b, 1);
		else min.set(minValue.x, minValue.y, minValue.z || 0, minValue.w || 0);
		if (maxLength === 1) max.setScalar(maxValue);
		else if (maxValue.isColor) max.set(maxValue.r, maxValue.g, maxValue.b, 1);
		else max.set(maxValue.x, maxValue.y, maxValue.z || 0, maxValue.w || 0);
		const seed = objectSeed.bitXor(uint(this._salt));
		const index = instanceIndex.mul(4).add(seed);
		const random = vec4(hash(index), hash(index.add(1)), hash(index.add(2)), hash(index.add(3)));
		return mix(vec4(min), vec4(max), random).convert(this.getNodeType(builder));
	}
};
/**
* TSL function for creating a range node. The bounds must be constant values,
* uniforms or other dynamic nodes are not supported.
*
* @tsl
* @function
* @param {number|Color|Vector2|Vector3|Vector4} minNode - The lower bound of the range.
* @param {number|Color|Vector2|Vector3|Vector4} maxNode - The upper bound of the range.
* @returns {RangeNode}
*/
var range = /*@__PURE__*/ nodeProxy(RangeNode).setParameterLength(2);
/**
* `ComputeBuiltinNode` represents a compute-scope builtin value that expose information
* about the currently running dispatch and/or the device it is running on.
*
* This node can only be used with a WebGPU backend.
*
* @augments Node
*/
var ComputeBuiltinNode = class extends Node {
	static get type() {
		return "ComputeBuiltinNode";
	}
	/**
	* Constructs a new compute builtin node.
	*
	* @param {string} builtinName - The built-in name.
	* @param {string} nodeType - The node type.
	*/
	constructor(builtinName, nodeType) {
		super(nodeType);
		/**
		* The built-in name.
		*
		* @private
		* @type {string}
		*/
		this._builtinName = builtinName;
	}
	isCacheable() {
		return false;
	}
	/**
	* This method is overwritten since hash is derived from the built-in name.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The hash.
	*/
	getHash(builder) {
		return this.getBuiltinName(builder);
	}
	/**
	* This method is overwritten since the node type is simply derived from `nodeType`..
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType() {
		return this.nodeType;
	}
	/**
	* Sets the builtin name.
	*
	* @param {string} builtinName - The built-in name.
	* @return {ComputeBuiltinNode} A reference to this node.
	*/
	setBuiltinName(builtinName) {
		this._builtinName = builtinName;
		return this;
	}
	/**
	* Returns the builtin name.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The builtin name.
	*/
	getBuiltinName() {
		return this._builtinName;
	}
	/**
	* Whether the current node builder has the builtin or not.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {boolean} Whether the builder has the builtin or not.
	*/
	hasBuiltin(builder) {
		return builder.hasBuiltin(this._builtinName);
	}
	generate(builder, output) {
		const builtinName = this.getBuiltinName(builder);
		const nodeType = this.getNodeType(builder);
		if (builder.shaderStage === "compute") return builder.format(builtinName, nodeType, output);
		else {
			warn(`TSL: Compute built-in value "${builtinName}" can not be accessed in the ${builder.shaderStage} stage`);
			return builder.generateConst(nodeType);
		}
	}
	serialize(data) {
		super.serialize(data);
		data.global = this.global;
		data._builtinName = this._builtinName;
	}
	deserialize(data) {
		super.deserialize(data);
		this.global = data.global;
		this._builtinName = data._builtinName;
	}
};
/**
* TSL function for creating a compute builtin node.
*
* @tsl
* @function
* @param {string} name - The built-in name.
* @param {string} nodeType - The node type.
* @returns {ComputeBuiltinNode}
*/
var computeBuiltin = (name, nodeType) => new ComputeBuiltinNode(name, nodeType);
/**
* Represents the number of workgroups dispatched by the compute shader.
* ```js
* // Run 512 invocations/threads with a workgroup size of 128.
* const computeFn = Fn(() => {
*
*     // numWorkgroups.x = 4
*     storageBuffer.element(0).assign(numWorkgroups.x)
*
* })().compute(512, [128]);
*
* // Run 512 invocations/threads with the default workgroup size of 64.
* const computeFn = Fn(() => {
*
*     // numWorkgroups.x = 8
*     storageBuffer.element(0).assign(numWorkgroups.x)
*
* })().compute(512);
* ```
*
* @tsl
* @type {ComputeBuiltinNode<uvec3>}
*/
var numWorkgroups = /*@__PURE__*/ computeBuiltin("numWorkgroups", "uvec3");
/**
* Represents the 3-dimensional index of the workgroup the current compute invocation belongs to.
* ```js
* // Execute 12 compute threads with a workgroup size of 3.
* const computeFn = Fn( () => {
*
* 	If( workgroupId.x.mod( 2 ).equal( 0 ), () => {
*
* 		storageBuffer.element( instanceIndex ).assign( instanceIndex );
*
* 	} ).Else( () => {
*
* 		storageBuffer.element( instanceIndex ).assign( 0 );
*
* 	} );
*
* } )().compute( 12, [ 3 ] );
*
* // workgroupId.x =  [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3];
* // Buffer Output =  [0, 1, 2, 0, 0, 0, 6, 7, 8, 0, 0, 0];
* ```
*
* @tsl
* @type {ComputeBuiltinNode<uvec3>}
*/
var workgroupId = /*@__PURE__*/ computeBuiltin("workgroupId", "uvec3");
/**
* A non-linearized 3-dimensional representation of the current invocation's position within a 3D global grid.
*
* @tsl
* @type {ComputeBuiltinNode<uvec3>}
*/
var globalId = /*@__PURE__*/ computeBuiltin("globalId", "uvec3");
/**
* A non-linearized 3-dimensional representation of the current invocation's position within a 3D workgroup grid.
*
* @tsl
* @type {ComputeBuiltinNode<uvec3>}
*/
var localId = /*@__PURE__*/ computeBuiltin("localId", "uvec3");
/**
* A device dependent variable that exposes the size of the current invocation's subgroup.
*
* @tsl
* @type {ComputeBuiltinNode<uint>}
*/
var subgroupSize = /*@__PURE__*/ computeBuiltin("subgroupSize", "uint");
/**
* Represents a GPU control barrier that synchronizes compute operations within a given scope.
*
* This node can only be used with a WebGPU backend.
*
* @augments Node
*/
var BarrierNode = class extends Node {
	/**
	* Constructs a new barrier node.
	*
	* @param {string} scope - The scope defines the behavior of the node.
	*/
	constructor(scope) {
		super();
		this.scope = scope;
		this.isBarrierNode = true;
	}
	isCacheable() {
		return false;
	}
	setup(builder) {
		builder.allowEarlyReturns = false;
		builder.allowGlobalVariables = false;
	}
	generate(builder) {
		const { scope } = this;
		const { renderer, shaderStage } = builder;
		const barrierMethod = `${scope}Barrier`;
		if (shaderStage !== "compute") error(`TSL: "${barrierMethod}" is not supported in the ${shaderStage} stage and can only be executed in compute.`);
		if (renderer.backend.isWebGLBackend === true) builder.addFlowCode(`\t// ${barrierMethod}() \n`);
		else builder.addLineFlowCode(`${barrierMethod}()`, this);
	}
};
/**
* TSL function for creating a barrier node.
*
* @tsl
* @function
* @param {string} scope - The scope defines the behavior of the node..
* @returns {BarrierNode}
*/
var barrier = /*@__PURE__*/ nodeProxy(BarrierNode);
/**
* TSL function for creating a workgroup barrier. All compute shader
* invocations must wait for each invocation within a workgroup to
* complete before the barrier can be surpassed.
*
* @tsl
* @function
* @returns {BarrierNode}
*/
var workgroupBarrier = () => barrier("workgroup").toStack();
/**
* TSL function for creating a storage barrier. All invocations must
* wait for each access to variables within the 'storage' address space
* to complete before the barrier can be passed.
*
* @tsl
* @function
* @returns {BarrierNode}
*/
var storageBarrier = () => barrier("storage").toStack();
/**
* TSL function for creating a texture barrier. All invocations must
* wait for each access to variables within the 'texture' address space
* to complete before the barrier can be passed.
*
* @tsl
* @function
* @returns {BarrierNode}
*/
var textureBarrier = () => barrier("texture").toStack();
/**
* A node allowing the user to create a 'workgroup' scoped buffer within the
* context of a compute shader. Typically, workgroup scoped buffers are
* created to hold data that is transferred from a global storage scope into
* a local workgroup scope. For invocations within a workgroup, data
* access speeds on 'workgroup' scoped buffers can be significantly faster
* than similar access operations on globally accessible storage buffers.
*
* This node can only be used with a WebGPU backend.
*
* @augments Node
*/
var WorkgroupInfoNode = class extends Node {
	/**
	* Constructs a new workgroup info node.
	*
	* @param {string} scope - The address space the buffer is scoped to. Currently only `'Workgroup'` is used.
	* @param {string} bufferType - The data type of a 'workgroup' scoped buffer element.
	* @param {number} [bufferCount=0] - The number of elements in the buffer.
	*/
	constructor(scope, bufferType, bufferCount = 0) {
		super(bufferType);
		/**
		* The buffer type.
		*
		* @type {string}
		*/
		this.bufferType = bufferType;
		/**
		* The buffer count.
		*
		* @type {number}
		* @default 0
		*/
		this.bufferCount = bufferCount;
		/**
		* Whether the node is atomic or not.
		*
		* @type {boolean}
		* @default false
		*/
		this.isAtomic = false;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isWorkgroupInfoNode = true;
		/**
		* The data type of the array buffer.
		*
		* @type {string}
		*/
		this.elementType = bufferType;
		/**
		* The address space the buffer is scoped to. Currently only `'Workgroup'` is used.
		*
		* @type {string}
		*/
		this.scope = scope;
		/**
		* The name of the workgroup scoped buffer.
		*
		* @type {string}
		* @default ''
		*/
		this.name = "";
	}
	isCacheable() {
		return false;
	}
	/**
	* Sets the name of this node.
	*
	* @param {string} name - The name to set.
	* @return {WorkgroupInfoNode} A reference to this node.
	*/
	setName(name) {
		this.name = name;
		return this;
	}
	/**
	* Sets the name/label of this node.
	*
	* @deprecated
	* @param {string} name - The name to set.
	* @return {WorkgroupInfoNode} A reference to this node.
	*/
	label(name) {
		warn("TSL: \"label()\" has been deprecated. Use \"setName()\" instead.", new StackTrace());
		return this.setName(name);
	}
	/**
	* Sets the scope of this node.
	*
	* @param {string} scope - The scope to set.
	* @return {WorkgroupInfoNode} A reference to this node.
	*/
	setScope(scope) {
		this.scope = scope;
		return this;
	}
	/**
	* Defines whether the node is atomic or not.
	*
	* @param {boolean} value - The atomic flag.
	* @return {WorkgroupInfoNode} A reference to this node.
	*/
	setAtomic(value) {
		this.isAtomic = value;
		return this;
	}
	/**
	* Convenience method for making this node atomic.
	*
	* @return {WorkgroupInfoNode} A reference to this node.
	*/
	toAtomic() {
		return this.setAtomic(true);
	}
	/**
	* The data type of the array buffer.
	*
	* @return {string} The element type.
	*/
	getElementType() {
		return this.elementType;
	}
	/**
	* Overwrites the default implementation since the input type
	* is inferred from the scope.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType() {
		return `${this.scope}Array`;
	}
	generate(builder) {
		if (builder.shaderStage !== "compute") error("TSL: \"workgroupArray()\" can only be executed within the compute shader stage");
		const name = this.name !== "" ? this.name : `${this.scope}Array_${this.id}`;
		return builder.getScopedArray(name, this.scope.toLowerCase(), this.bufferType, this.bufferCount, this.isAtomic);
	}
};
/**
* TSL function for creating a workgroup info node.
* Creates a new 'workgroup' scoped array buffer.
*
* @tsl
* @function
* @param {string} type - The data type of a 'workgroup' scoped buffer element.
* @param {number} [count=0] - The number of elements in the buffer.
* @returns {WorkgroupInfoNode}
*/
var workgroupArray = (type, count) => new WorkgroupInfoNode("Workgroup", type, count);
/**
* `AtomicFunctionNode` represents any function that can operate on atomic variable types
* within a shader. In an atomic function, any modification to an atomic variable will
* occur as an indivisible step with a defined order relative to other modifications.
* Accordingly, even if multiple atomic functions are modifying an atomic variable at once
* atomic operations will not interfere with each other.
*
* This node can only be used with a WebGPU backend.
*
* @augments Node
*/
var AtomicFunctionNode = class extends Node {
	static get type() {
		return "AtomicFunctionNode";
	}
	/**
	* Constructs a new atomic function node.
	*
	* @param {string} method - The signature of the atomic function to construct.
	* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
	* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
	*/
	constructor(method, pointerNode, valueNode) {
		super("uint");
		/**
		* The signature of the atomic function to construct.
		*
		* @type {string}
		*/
		this.method = method;
		/**
		* An atomic variable or element of an atomic buffer.
		*
		* @type {Node}
		*/
		this.pointerNode = pointerNode;
		/**
		* A value that modifies the atomic variable.
		*
		* @type {Node}
		*/
		this.valueNode = valueNode;
		/**
		* Creates a list of the parents for this node for detecting if the node needs to return a value.
		*
		* @type {boolean}
		* @default true
		*/
		this.parents = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* Overwrites the default implementation to return the type of
	* the pointer node.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The input type.
	*/
	getInputType(builder) {
		return this.pointerNode.getNodeType(builder);
	}
	/**
	* Overwritten since the node type is inferred from the input type.
	*
	* @param {NodeBuilder} builder - The current node builder.
	* @return {string} The node type.
	*/
	generateNodeType(builder) {
		return this.getInputType(builder);
	}
	generate(builder) {
		const method = this.method;
		if (builder.shaderStage === "vertex") error(`TSL: "${this.method}" is not supported in the vertex stage.`);
		const parents = builder.getNodeProperties(this).parents;
		const type = this.getNodeType(builder);
		const inputType = this.getInputType(builder);
		const a = this.pointerNode;
		const b = this.valueNode;
		const params = [];
		params.push(`&${a.build(builder, inputType)}`);
		if (b !== null) params.push(b.build(builder, inputType));
		const methodSnippet = `${builder.getMethod(method, type)}( ${params.join(", ")} )`;
		if (parents ? parents.length === 1 && parents[0].isStackNode === true : false) builder.addLineFlowCode(methodSnippet, this);
		else {
			const nodeVar = builder.getVarFromNode(this, null, type, void 0, true, true);
			const propertyName = builder.getPropertyName(nodeVar);
			builder.addLineFlowCode(`${builder.generateLetStatement(type, propertyName)} = ${methodSnippet}`, this);
			return propertyName;
		}
	}
	static get ATOMIC_LOAD() {
		return "atomicLoad";
	}
	static get ATOMIC_STORE() {
		return "atomicStore";
	}
	static get ATOMIC_ADD() {
		return "atomicAdd";
	}
	static get ATOMIC_SUB() {
		return "atomicSub";
	}
	static get ATOMIC_MAX() {
		return "atomicMax";
	}
	static get ATOMIC_MIN() {
		return "atomicMin";
	}
	static get ATOMIC_AND() {
		return "atomicAnd";
	}
	static get ATOMIC_OR() {
		return "atomicOr";
	}
	static get ATOMIC_XOR() {
		return "atomicXor";
	}
	static get ATOMIC_EXCHANGE() {
		return "atomicExchange";
	}
};
/**
* TSL function for creating an atomic function node.
*
* @tsl
* @function
* @param {string} method - The signature of the atomic function to construct.
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicNode = /*@__PURE__*/ nodeProxy(AtomicFunctionNode);
/**
* TSL function for appending an atomic function call into the programmatic flow of a compute shader.
*
* @tsl
* @function
* @param {string} method - The signature of the atomic function to construct.
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicFunc = (method, pointerNode, valueNode) => {
	return atomicNode(method, pointerNode, valueNode).toStack();
};
/**
* Loads the value stored in the atomic variable.
*
* @tsl
* @function
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @returns {AtomicFunctionNode}
*/
var atomicLoad = (pointerNode) => atomicFunc(AtomicFunctionNode.ATOMIC_LOAD, pointerNode, null);
/**
* Stores a value in the atomic variable.
*
* @tsl
* @function
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicStore = (pointerNode, valueNode) => atomicFunc(AtomicFunctionNode.ATOMIC_STORE, pointerNode, valueNode);
/**
* Increments the value stored in the atomic variable
* and returns the value stored in the atomic variable before the operation.
*
* @tsl
* @function
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicAdd = (pointerNode, valueNode) => atomicFunc(AtomicFunctionNode.ATOMIC_ADD, pointerNode, valueNode);
/**
* Decrements the value stored in the atomic variable
* and returns the value stored in the atomic variable before the operation.
*
* @tsl
* @function
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicSub = (pointerNode, valueNode) => atomicFunc(AtomicFunctionNode.ATOMIC_SUB, pointerNode, valueNode);
/**
* Stores, in an atomic variable, the maximum between its current value and a parameter
* and returns the value stored in the atomic variable before the operation.
*
* @tsl
* @function
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicMax = (pointerNode, valueNode) => atomicFunc(AtomicFunctionNode.ATOMIC_MAX, pointerNode, valueNode);
/**
* Stores, in an atomic variable, the minimum between its current value and a parameter
* and returns the value stored in the atomic variable before the operation.
*
* @tsl
* @function
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicMin = (pointerNode, valueNode) => atomicFunc(AtomicFunctionNode.ATOMIC_MIN, pointerNode, valueNode);
/**
* Stores, in an atomic variable, the bitwise AND of its value with a parameter
* and returns the value stored in the atomic variable before the operation.
*
* @tsl
* @function
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicAnd = (pointerNode, valueNode) => atomicFunc(AtomicFunctionNode.ATOMIC_AND, pointerNode, valueNode);
/**
* Stores, in an atomic variable, the bitwise OR of its value with a parameter
* and returns the value stored in the atomic variable before the operation.
*
* @tsl
* @function
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicOr = (pointerNode, valueNode) => atomicFunc(AtomicFunctionNode.ATOMIC_OR, pointerNode, valueNode);
/**
* Stores, in an atomic variable, the bitwise XOR of its value with a parameter
* and returns the value stored in the atomic variable before the operation.
*
* @tsl
* @function
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicXor = (pointerNode, valueNode) => atomicFunc(AtomicFunctionNode.ATOMIC_XOR, pointerNode, valueNode);
/**
* Stores a value in the atomic variable and returns the original
* value stored in the atomic variable before the operation.
*
* @tsl
* @function
* @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
* @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
* @returns {AtomicFunctionNode}
*/
var atomicExchange = (pointerNode, valueNode) => atomicFunc(AtomicFunctionNode.ATOMIC_EXCHANGE, pointerNode, valueNode);
/**
* This class represents a set of built in WGSL shader functions that sync
* synchronously execute an operation across a subgroup, or 'warp', of compute
* or fragment shader invocations within a workgroup. Typically, these functions
* will synchronously execute an operation using data from all active invocations
* within the subgroup, then broadcast that result to all active invocations. In
* other graphics APIs, subgroup functions are also referred to as wave intrinsics
* (DirectX/HLSL) or warp intrinsics (CUDA).
*
* @augments Node
*/
var SubgroupFunctionNode = class SubgroupFunctionNode extends Node {
	static get type() {
		return "SubgroupFunctionNode";
	}
	/**
	* Constructs a new subgroup function node.
	*
	* @param {string} method - The subgroup/wave intrinsic method to construct.
	* @param {?Node} [aNode=null] - The method's first argument.
	* @param {?Node<uint|int>} [bNode=null] - The method's second argument.
	*/
	constructor(method, aNode = null, bNode = null) {
		super();
		/**
		* The subgroup/wave intrinsic method to construct.
		*
		* @type {string}
		*/
		this.method = method;
		/**
		* The method's first argument.
		*
		* @type {Node}
		*/
		this.aNode = aNode;
		/**
		* The method's second argument.
		*
		* @type {Node}
		*/
		this.bNode = bNode;
	}
	getInputType(builder) {
		return this.aNode !== null ? this.aNode.getNodeType(builder) : null;
	}
	setup(builder) {
		builder.allowEarlyReturns = false;
		builder.enableSubGroups();
		return super.setup(builder);
	}
	generateNodeType(builder) {
		const method = this.method;
		if (method === SubgroupFunctionNode.SUBGROUP_ELECT) return "bool";
		else if (method === SubgroupFunctionNode.SUBGROUP_BALLOT) return "uvec4";
		else return this.getInputType(builder);
	}
	generate(builder, output) {
		const method = this.method;
		if (builder.shaderStage === "vertex") error(`TSL: "${this.method}" is not supported in the vertex shader stage.`);
		const type = this.getNodeType(builder);
		const inputType = this.getInputType(builder);
		const a = this.aNode;
		const b = this.bNode;
		const params = [];
		if (method === SubgroupFunctionNode.SUBGROUP_BROADCAST || method === SubgroupFunctionNode.SUBGROUP_SHUFFLE || method === SubgroupFunctionNode.QUAD_BROADCAST) {
			const bType = b.getNodeType(builder);
			params.push(a.build(builder, type), b.build(builder, bType === "float" ? "int" : bType));
		} else if (method === SubgroupFunctionNode.SUBGROUP_SHUFFLE_XOR || method === SubgroupFunctionNode.SUBGROUP_SHUFFLE_DOWN || method === SubgroupFunctionNode.SUBGROUP_SHUFFLE_UP) params.push(a.build(builder, type), b.build(builder, "uint"));
		else {
			if (a !== null) params.push(a.build(builder, inputType));
			if (b !== null) params.push(b.build(builder, inputType));
		}
		const paramsString = params.length === 0 ? "()" : `( ${params.join(", ")} )`;
		return builder.format(`${builder.getMethod(method, type)}${paramsString}`, type, output);
	}
	serialize(data) {
		super.serialize(data);
		data.method = this.method;
	}
	deserialize(data) {
		super.deserialize(data);
		this.method = data.method;
	}
	static get SUBGROUP_ELECT() {
		return "subgroupElect";
	}
	static get SUBGROUP_BALLOT() {
		return "subgroupBallot";
	}
	static get SUBGROUP_ADD() {
		return "subgroupAdd";
	}
	static get SUBGROUP_INCLUSIVE_ADD() {
		return "subgroupInclusiveAdd";
	}
	static get SUBGROUP_EXCLUSIVE_ADD() {
		return "subgroupExclusiveAdd";
	}
	static get SUBGROUP_MUL() {
		return "subgroupMul";
	}
	static get SUBGROUP_INCLUSIVE_MUL() {
		return "subgroupInclusiveMul";
	}
	static get SUBGROUP_EXCLUSIVE_MUL() {
		return "subgroupExclusiveMul";
	}
	static get SUBGROUP_AND() {
		return "subgroupAnd";
	}
	static get SUBGROUP_OR() {
		return "subgroupOr";
	}
	static get SUBGROUP_XOR() {
		return "subgroupXor";
	}
	static get SUBGROUP_MIN() {
		return "subgroupMin";
	}
	static get SUBGROUP_MAX() {
		return "subgroupMax";
	}
	static get SUBGROUP_ALL() {
		return "subgroupAll";
	}
	static get SUBGROUP_ANY() {
		return "subgroupAny";
	}
	static get SUBGROUP_BROADCAST_FIRST() {
		return "subgroupBroadcastFirst";
	}
	static get QUAD_SWAP_X() {
		return "quadSwapX";
	}
	static get QUAD_SWAP_Y() {
		return "quadSwapY";
	}
	static get QUAD_SWAP_DIAGONAL() {
		return "quadSwapDiagonal";
	}
	static get SUBGROUP_BROADCAST() {
		return "subgroupBroadcast";
	}
	static get SUBGROUP_SHUFFLE() {
		return "subgroupShuffle";
	}
	static get SUBGROUP_SHUFFLE_XOR() {
		return "subgroupShuffleXor";
	}
	static get SUBGROUP_SHUFFLE_UP() {
		return "subgroupShuffleUp";
	}
	static get SUBGROUP_SHUFFLE_DOWN() {
		return "subgroupShuffleDown";
	}
	static get QUAD_BROADCAST() {
		return "quadBroadcast";
	}
};
/**
* A reduction that adds e among all active invocations and returns that result.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the reduction by the current invocation.
* @return {Node} The accumulated result of the reduction operation.
*/
var subgroupAdd = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_ADD).setParameterLength(1);
/**
* An exclusive scan that returns the sum of e for all active invocations with subgroup_invocation_id less than this invocation.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the exclusive scan by the current invocation.
* @return {Node} The accumulated result of the exclusive scan operation.
*/
var subgroupExclusiveAdd = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_EXCLUSIVE_ADD).setParameterLength(1);
/**
* An inclusive scan returning the sum of e for all active invocations with subgroup_invocation_id less than or equal to this invocation.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the inclusive scan by the current invocation.
* @return {Node} The accumulated result of the inclusive scan operation.
*/
var subgroupInclusiveAdd = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_INCLUSIVE_ADD).setParameterLength(1);
/**
* Returns true if e is true for all active invocations in the subgroup.
*
* @tsl
* @method
* @param {Node<bool>} e - The predicate provided by the current invocation.
* @return {Node<bool>} The result of the computation.
*/
var subgroupAll = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_ALL).setParameterLength(1);
/**
* A reduction that performs a bitwise and of e among all active invocations and returns that result.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the reduction by the current invocation.
* @return {Node} The result of the reduction operation.
*/
var subgroupAnd = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_AND).setParameterLength(1);
/**
* Returns true if e is true for any active invocation in the subgroup
*
* @tsl
* @method
* @param {Node<bool>} e - The predicate provided by the current invocation.
* @return {Node<bool>} The result of the computation.
*/
var subgroupAny = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_ANY).setParameterLength(1);
/**
* Returns a set of bitfields where the bit corresponding to subgroup_invocation_id
* is 1 if pred is true for that active invocation and 0 otherwise.
*
* @tsl
* @method
* @param {Node<bool>} pred - A boolean that sets the bit corresponding to the invocations subgroup invocation id.
* @return {Node<uvec4>} - A bitfield corresponding to the pred value of each subgroup invocation.
*/
var subgroupBallot = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_BALLOT).setParameterLength(1);
/**
* Broadcasts e from the invocation whose subgroup_invocation_id matches id, to all active invocations.
*
* @tsl
* @method
* @param {Node | number} e - The value to broadcast from subgroup invocation 'id'.
* @param {Node<uint|int> | number} id - The subgroup invocation to broadcast from.
* @return {Node} The broadcast value.
*/
var subgroupBroadcast = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_BROADCAST).setParameterLength(2);
/**
* Broadcasts e from the active invocation with the lowest subgroup_invocation_id in the subgroup to all other active invocations.
*
* @tsl
* @method
* @param {Node | number} e - The value to broadcast from the lowest subgroup invocation.
* @return {Node} The broadcast value.
*/
var subgroupBroadcastFirst = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_BROADCAST_FIRST).setParameterLength(1);
/**
* Returns true if this invocation has the lowest subgroup_invocation_id
* among active invocations in the subgroup.
*
* @tsl
* @method
* @return {Node<bool>} The result of the computation.
*/
var subgroupElect = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_ELECT).setParameterLength(0);
/**
* A reduction that performs a max of e among all active invocations and returns that result.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the reduction by the current invocation.
* @return {Node} The result of the reduction operation.
*/
var subgroupMax = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_MAX).setParameterLength(1);
/**
* A reduction that performs a min of e among all active invocations and returns that result.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the reduction by the current invocation.
* @return {Node} The result of the reduction operation.
*/
var subgroupMin = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_MIN).setParameterLength(1);
/**
* A reduction that multiplies e among all active invocations and returns that result.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the reduction by the current invocation.
* @return {Node} The accumulated result of the reduction operation.
*/
var subgroupMul = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_MUL).setParameterLength(1);
/**
* An exclusive scan that returns the product of e for all active invocations with subgroup_invocation_id less than this invocation.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the exclusive scan by the current invocation.
* @return {Node} The accumulated result of the exclusive scan operation.
*/
var subgroupExclusiveMul = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_EXCLUSIVE_MUL).setParameterLength(1);
/**
* An inclusive scan returning the product of e for all active invocations with subgroup_invocation_id less than or equal to this invocation.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the inclusive scan by the current invocation.
* @return {Node} The accumulated result of the inclusive scan operation.
*/
var subgroupInclusiveMul = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_INCLUSIVE_MUL).setParameterLength(1);
/**
* A reduction that performs a bitwise or of e among all active invocations and returns that result.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the reduction by the current invocation.
* @return {Node} The result of the reduction operation.
*/
var subgroupOr = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_OR).setParameterLength(1);
/**
* Returns v from the active invocation whose subgroup_invocation_id matches id
*
* @tsl
* @method
* @param {Node | number} v - The value to return from subgroup invocation id.
* @param {Node<uint|int> | number} id - The subgroup invocation which returns the value v.
* @return {Node} The broadcast value.
*/
var subgroupShuffle = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_SHUFFLE).setParameterLength(2);
/**
* Returns v from the active invocation whose subgroup_invocation_id matches subgroup_invocation_id + delta
*
* @tsl
* @method
* @param {Node | number} v - The value to return from subgroup invocation subgroup_invocation_id + delta.
* @param {Node<uint> | number} delta - A value that offsets the current subgroup invocation.
* @return {Node} The broadcast value.
*/
var subgroupShuffleDown = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_SHUFFLE_DOWN).setParameterLength(2);
/**
* Returns v from the active invocation whose subgroup_invocation_id matches subgroup_invocation_id - delta
*
* @tsl
* @method
* @param {Node | number} v - The value to return from subgroup invocation subgroup_invocation_id - delta.
* @param {Node<uint> | number} delta - A value that offsets the current subgroup invocation.
* @return {Node} The broadcast value.
*/
var subgroupShuffleUp = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_SHUFFLE_UP).setParameterLength(2);
/**
* Returns v from the active invocation whose subgroup_invocation_id matches subgroup_invocation_id ^ mask.
*
* @tsl
* @method
* @param {Node | number} v - The value to return from subgroup invocation id^mask.
* @param {Node<uint> | number} mask - A bitmask that determines the target invocation via a XOR operation.
* @return {Node} The broadcast value.
*/
var subgroupShuffleXor = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_SHUFFLE_XOR).setParameterLength(2);
/**
* A reduction that performs a bitwise xor of e among all active invocations and returns that result.
*
* @tsl
* @method
* @param {Node | number} e - The value provided to the reduction by the current invocation.
* @return {Node} The result of the reduction operation.
*/
var subgroupXor = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.SUBGROUP_XOR).setParameterLength(1);
/**
* Broadcasts e from the quad invocation with id equal to id.
*
* @tsl
* @method
* @param {Node | number} e - The value to broadcast.
* @param {Node<uint|int> | number} id - The quad invocation id to broadcast from.
* @return {Node} The broadcast value.
*/
var quadBroadcast = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.QUAD_BROADCAST).setParameterLength(2);
/**
* Swaps e between invocations in the quad diagonally.
*
* @tsl
* @method
* @param {Node | number} e - The value to swap from the current invocation.
* @return {Node} The value received from the swap operation.
*/
var quadSwapDiagonal = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.QUAD_SWAP_DIAGONAL).setParameterLength(1);
/**
* Swaps e between invocations in the quad in the X direction.
*
* @tsl
* @method
* @param {Node | number} e - The value to swap from the current invocation.
* @return {Node} The value received from the swap operation.
*/
var quadSwapX = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.QUAD_SWAP_X).setParameterLength(1);
/**
* Swaps e between invocations in the quad in the Y direction.
*
* @tsl
* @method
* @param {Node | number} e - The value to swap from the current invocation.
* @return {Node} The value received from the swap operation.
*/
var quadSwapY = /*@__PURE__*/ nodeProxyAssignable(SubgroupFunctionNode, SubgroupFunctionNode.QUAD_SWAP_Y).setParameterLength(1);
var uniformsLib;
function getLightData(light) {
	uniformsLib = uniformsLib || /* @__PURE__ */ new WeakMap();
	let uniforms = uniformsLib.get(light);
	if (uniforms === void 0) uniformsLib.set(light, uniforms = {});
	return uniforms;
}
/**
* TSL function for getting a shadow matrix uniform node for the given light.
*
* @tsl
* @function
* @param {Light} light -The light source.
* @returns {UniformNode<mat4>} The shadow matrix uniform node.
*/
function lightShadowMatrix(light) {
	const data = getLightData(light);
	return data.shadowMatrix || (data.shadowMatrix = uniform("mat4").setGroup(renderGroup).onRenderUpdate((frame) => {
		if (light.castShadow !== true || frame.renderer.shadowMap.enabled === false) {
			if (light.shadow.camera.coordinateSystem !== frame.camera.coordinateSystem) {
				light.shadow.camera.coordinateSystem = frame.camera.coordinateSystem;
				light.shadow.camera.updateProjectionMatrix();
			}
			light.shadow.updateMatrices(light);
		}
		return light.shadow.matrix;
	}));
}
/**
* TSL function for getting projected uv coordinates for the given light.
* Relevant when using maps with spot lights.
*
* @tsl
* @function
* @param {Light} light -The light source.
* @param {Node<vec3>} [position=positionWorld] -The position to project.
* @returns {Node<vec3>} The projected uvs.
*/
function lightProjectionUV(light, position = positionWorld) {
	const spotLightCoord = lightShadowMatrix(light).mul(position);
	return spotLightCoord.xyz.div(spotLightCoord.w);
}
/**
* TSL function for getting the position in world space for the given light.
*
* @tsl
* @function
* @param {Light} light -The light source.
* @returns {UniformNode<vec3>} The light's position in world space.
*/
function lightPosition(light) {
	const data = getLightData(light);
	return data.position || (data.position = uniform(new Vector3()).setGroup(renderGroup).onRenderUpdate((_, self) => self.value.setFromMatrixPosition(light.matrixWorld)));
}
/**
* TSL function for getting the light target position in world space for the given light.
*
* @tsl
* @function
* @param {Light} light -The light source.
* @returns {UniformNode<vec3>} The light target position in world space.
*/
function lightTargetPosition(light) {
	const data = getLightData(light);
	return data.targetPosition || (data.targetPosition = uniform(new Vector3()).setGroup(renderGroup).onRenderUpdate((_, self) => self.value.setFromMatrixPosition(light.target.matrixWorld)));
}
/**
* TSL function for getting the position in view space for the given light.
*
* @tsl
* @function
* @param {Light} light - The light source.
* @returns {Node<vec3>} The light's position in view space.
*/
function lightViewPosition(light) {
	const data = getLightData(light);
	return data.viewPosition || (data.viewPosition = Fn(({ camera }) => {
		if (camera.isArrayCamera && camera.cameras.length > 0) return cameraViewMatrix.mul(vec4(lightPosition(light), 1)).xyz;
		return data.viewPositionUniform || (data.viewPositionUniform = uniform(new Vector3()).setGroup(renderGroup).onRenderUpdate(({ camera }, self) => {
			self.value = self.value || new Vector3();
			self.value.setFromMatrixPosition(light.matrixWorld);
			self.value.applyMatrix4(camera.matrixWorldInverse);
		}));
	}).once()());
}
/**
* TSL function for getting the normalized direction from the light's target toward
* the given light, in view space.
*
* @tsl
* @function
* @param {Light} light -The light source.
* @returns {Node<vec3>} The light's target direction in view space.
*/
var lightTargetDirection = (light) => cameraViewMatrix.transformDirection(lightPosition(light).sub(lightTargetPosition(light)));
/**
* A node representing the total diffuse light.
*
* @type {Node<vec3>}
*/
var totalDiffuse = property("vec3", "totalDiffuse");
/**
* A node representing the total specular light.
*
* @type {Node<vec3>}
*/
var totalSpecular = property("vec3", "totalSpecular");
/**
* A node representing the outgoing light.
*
* @type {Node<vec3>}
*/
var outgoingLight = property("vec3", "outgoingLight");
/**
* Sorts an array of lights in ascending order by their IDs.
*
* @private
* @param {Array<Light>} lights - The array of lights to sort.
* @return {Array<Light>} The sorted array of lights.
*/
var sortLights = (lights) => {
	return lights.sort((a, b) => a.id - b.id);
};
/**
* Finds and returns a lighting node associated with a specific light ID.
*
* @private
* @param {number} id - The ID of the light to search for.
* @param {Array<LightingNode>} lightNodes - The array of lighting nodes to search within.
* @return {?LightingNode} The matching lighting node, or null if not found.
*/
var getLightNodeById = (id, lightNodes) => {
	for (const lightNode of lightNodes) if (lightNode.isAnalyticLightNode && lightNode.light.id === id) return lightNode;
	return null;
};
/**
* WeakMap cache mapping light objects to their corresponding lighting node instances.
*
* @private
* @type {WeakMap<Light, LightingNode>}
*/
var _lightsNodeRef = /*@__PURE__*/ new WeakMap();
/**
* Array used to temporarily store light IDs and shadow casting states for hashing.
*
* @private
* @type {Array<number>}
*/
var _hashData = [];
/**
* This node represents the scene's lighting and manages the lighting model's life cycle
* for the current build 3D object. It is responsible for computing the total outgoing
* light in a given lighting context.
*
* @augments Node
*/
var LightsNode = class extends Node {
	static get type() {
		return "LightsNode";
	}
	/**
	* Constructs a new lights node.
	*/
	constructor() {
		super("vec3");
		/**
		* A node representing the total diffuse light.
		*
		* @type {Node<vec3>}
		*/
		this.totalDiffuseNode = totalDiffuse;
		/**
		* A node representing the total specular light.
		*
		* @type {Node<vec3>}
		*/
		this.totalSpecularNode = totalSpecular;
		/**
		* A node representing the outgoing light.
		*
		* @type {Node<vec3>}
		*/
		this.outgoingLightNode = outgoingLight;
		/**
		* An array representing the lights in the scene.
		*
		* @private
		* @type {Array<Light>}
		*/
		this._lights = [];
		/**
		* `LightsNode` sets this property to `true` by default.
		*
		* @type {boolean}
		* @default true
		*/
		this.global = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* Overwrites the default {@link Node#customCacheKey} implementation by including
	* light data into the cache key.
	*
	* @return {number} The custom cache key.
	*/
	customCacheKey() {
		const builtinLights = this.getBuiltinLights();
		for (let i = 0; i < builtinLights.length; i++) {
			const light = builtinLights[i];
			_hashData.push(light.id);
			_hashData.push(light.castShadow ? 1 : 0);
			if (light.castShadow === true) {
				const lightNode = _lightsNodeRef.get(light);
				const filterNode = light.shadow.filterNode;
				const lightVersion = lightNode ? lightNode.version : 0;
				const shadowVersion = lightNode && lightNode.shadowNode ? lightNode.shadowNode.version : 0;
				const filterId = filterNode ? filterNode.id : -1;
				_hashData.push(lightVersion, shadowVersion, filterId);
			}
			if (light.isSpotLight === true) {
				const hashMap = light.map !== null ? light.map.id : -1;
				const hashColorNode = light.colorNode ? light.colorNode.getCacheKey() : -1;
				_hashData.push(hashMap, hashColorNode);
			}
		}
		const cacheKey = hashArray(_hashData);
		_hashData.length = 0;
		return cacheKey;
	}
	/**
	* Computes a hash value for identifying the current light nodes setup.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @return {string} The computed hash.
	*/
	getHash(builder) {
		const nodeData = builder.getDataFromNode(this);
		if (nodeData.lightNodesHash === void 0) {
			const lightNodes = this.setupLightsNode(builder);
			nodeData.lightNodes = lightNodes;
			const hash = [];
			for (const lightNode of lightNodes) hash.push(lightNode.getHash());
			nodeData.lightNodesHash = "lights-" + hash.join(",");
		}
		return nodeData.lightNodesHash;
	}
	/**
	* Creates lighting nodes for each scene light. This makes it possible to further
	* process lights in the node system.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @return {Array<LightingNode>} The array of lighting nodes.
	*/
	setupLightsNode(builder) {
		const nodeData = builder.getDataFromNode(this);
		const lightNodes = [];
		const previousLightNodes = nodeData.lightNodes || null;
		const materialLightings = builder.context.materialLightings;
		const builtinLights = this.getBuiltinLights();
		const lights = sortLights([...materialLightings, ...builtinLights]);
		for (const light of lights) if (light.isNode) lightNodes.push(light);
		else {
			let lightNode = null;
			if (previousLightNodes !== null) lightNode = getLightNodeById(light.id, previousLightNodes);
			if (lightNode === null) {
				const lightNodeClass = light._lightNode;
				if (lightNodeClass === void 0) {
					warn(`LightsNode.setupNodeLights: Light node not found for ${light.constructor.name}`);
					continue;
				}
				if (_lightsNodeRef.has(light) === false) _lightsNodeRef.set(light, new lightNodeClass(light));
				lightNode = _lightsNodeRef.get(light);
			}
			lightNodes.push(lightNode);
		}
		return lightNodes;
	}
	/**
	* Sets up a direct light in the lighting model.
	*
	* @param {Object} builder - The builder object containing the context and stack.
	* @param {Object} lightNode - The light node.
	* @param {Object} lightData - The light object containing color and direction properties.
	*/
	setupDirectLight(builder, lightNode, lightData) {
		const { lightingModel, reflectedLight } = builder.context;
		lightingModel.direct({
			...lightData,
			lightNode,
			reflectedLight
		}, builder);
	}
	/**
	* Sets up a direct rect area light in the lighting model.
	*
	* @param {Object} builder - The builder object containing the context and stack.
	* @param {Object} lightNode - The light node.
	* @param {Object} lightData - The light object containing color and area light properties.
	*/
	setupDirectRectAreaLight(builder, lightNode, lightData) {
		const { lightingModel, reflectedLight } = builder.context;
		lightingModel.directRectArea({
			...lightData,
			lightNode,
			reflectedLight
		}, builder);
	}
	/**
	* Setups the internal lights by building all respective
	* light nodes.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @param {Array<LightingNode>} lightNodes - An array of lighting nodes.
	*/
	setupLights(builder, lightNodes) {
		for (const lightNode of lightNodes) lightNode.build(builder);
		if (builder.context.lightProbeIrradiance !== void 0) builder.context.irradiance.addAssign(builder.context.lightProbeIrradiance);
	}
	getLightNodes(builder) {
		const nodeData = builder.getDataFromNode(this);
		if (nodeData.lightNodes === void 0) nodeData.lightNodes = this.setupLightsNode(builder);
		return nodeData.lightNodes;
	}
	/**
	* The implementation makes sure that for each light in the scene
	* there is a corresponding light node. By building the light nodes
	* and evaluating the lighting model the outgoing light is computed.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @return {Node<vec3>} A node representing the outgoing light.
	*/
	setup(builder) {
		const currentLightsNode = builder.lightsNode;
		builder.lightsNode = this;
		let outgoingLightNode = this.outgoingLightNode;
		const context = builder.context;
		const lightingModel = context.lightingModel;
		if (lightingModel) {
			const { totalDiffuseNode, totalSpecularNode } = this;
			context.outgoingLight = outgoingLightNode;
			builder.addStack();
			lightingModel.start(builder);
			const { backdrop, backdropAlpha } = context;
			const { directDiffuse, directSpecular, indirectDiffuse, indirectSpecular } = context.reflectedLight;
			let totalDiffuse = directDiffuse.add(indirectDiffuse);
			if (backdrop !== null) {
				if (backdropAlpha !== null) totalDiffuse = vec3(backdropAlpha.mix(totalDiffuse, backdrop));
				else totalDiffuse = vec3(backdrop);
			}
			totalDiffuseNode.assign(totalDiffuse);
			totalSpecularNode.assign(directSpecular.add(indirectSpecular));
			outgoingLightNode.assign(totalDiffuseNode.add(totalSpecularNode));
			lightingModel.finish(builder);
			outgoingLightNode = outgoingLightNode.bypass(builder.removeStack());
		}
		builder.lightsNode = currentLightsNode;
		return outgoingLightNode;
	}
	/**
	* Configures this node with an array of lights.
	*
	* @param {Array<Light>} lights - An array of lights.
	* @return {LightsNode} A reference to this node.
	*/
	setLights(lights) {
		this._lights = lights;
		return this;
	}
	/**
	* Returns an array of the scene's lights.
	*
	* @return {Array<Light>} The scene's lights.
	*/
	getLights() {
		return this._lights;
	}
	/**
	* Returns an array of the scene's lights.
	*
	* The light variations are shader-dependent;
	* if this array changes, the shader needs to be recreated.
	*
	* @return {Array<Light>} The scene's lights.
	*/
	getBuiltinLights() {
		return this._lights;
	}
	/**
	* Whether the scene has lights or not.
	*
	* @type {boolean}
	*/
	get hasLights() {
		return this._lights.length > 0;
	}
};
/**
* TSL function for creating an instance of `LightsNode` and configuring
* it with the given array of lights.
*
* @tsl
* @function
* @param {Array<Light>} lights - An array of lights.
* @return {LightsNode} The created lights node.
*/
var lights = (lights = []) => new LightsNode().setLights(lights);
/**
* Data structure for the renderer. It allows defining values
* with chained, hierarchical keys. Keys are meant to be
* objects since the module internally works with Weak Maps
* for performance reasons.
*
* @private
*/
var ChainMap = class {
	/**
	* Constructs a new Chain Map.
	*/
	constructor() {
		/**
		* A map of Weak Maps by their key length.
		*
		* @type {Object<number, WeakMap>}
		*/
		this.weakMaps = {};
	}
	/**
	* Returns the Weak Map for the given keys.
	*
	* @param {Array<Object>} keys - List of keys.
	* @return {WeakMap} The weak map.
	*/
	_getWeakMap(keys) {
		const length = keys.length;
		let weakMap = this.weakMaps[length];
		if (weakMap === void 0) {
			weakMap = /* @__PURE__ */ new WeakMap();
			this.weakMaps[length] = weakMap;
		}
		return weakMap;
	}
	/**
	* Returns the value for the given array of keys.
	*
	* @param {Array<Object>} keys - List of keys.
	* @return {any} The value. Returns `undefined` if no value was found.
	*/
	get(keys) {
		let map = this._getWeakMap(keys);
		for (let i = 0; i < keys.length - 1; i++) {
			map = map.get(keys[i]);
			if (map === void 0) return void 0;
		}
		return map.get(keys[keys.length - 1]);
	}
	/**
	* Sets the value for the given keys.
	*
	* @param {Array<Object>} keys - List of keys.
	* @param {any} value - The value to set.
	* @return {ChainMap} A reference to this Chain Map.
	*/
	set(keys, value) {
		let map = this._getWeakMap(keys);
		for (let i = 0; i < keys.length - 1; i++) {
			const key = keys[i];
			if (map.has(key) === false) map.set(key, /* @__PURE__ */ new WeakMap());
			map = map.get(key);
		}
		map.set(keys[keys.length - 1], value);
		return this;
	}
	/**
	* Deletes a value for the given keys.
	*
	* @param {Array<Object>} keys - The keys.
	* @return {boolean} Returns `true` if the value has been removed successfully and `false` if the value has not be found.
	*/
	delete(keys) {
		let map = this._getWeakMap(keys);
		for (let i = 0; i < keys.length - 1; i++) {
			map = map.get(keys[i]);
			if (map === void 0) return false;
		}
		return map.delete(keys[keys.length - 1]);
	}
};
var _shadowMaterialLib = /*@__PURE__*/ new WeakMap();
var _shadowRenderObjectLibrary = /*@__PURE__*/ new ChainMap();
var _shadowRenderObjectKeys = [];
/**
* Retrieves or creates a shadow material for the given light source.
*
* This function checks if a shadow material already exists for the provided light.
* If not, it creates a new `NodeMaterial` configured for shadow rendering and stores it
* in the `shadowMaterialLib` for future use.
*
* @private
* @function
* @param {Light} light - The light source for which the shadow material is needed.
*                         If the light is a point light, a depth node is calculated
*                         using the linear shadow distance.
* @returns {NodeMaterial} The shadow material associated with the given light.
*/
var _getShadowMaterial = (light) => {
	let material = _shadowMaterialLib.get(light);
	if (material === void 0) {
		material = new NodeMaterial();
		material.colorNode = vec4(0, 0, 0, 1);
		material.isShadowPassMaterial = true;
		material.name = "ShadowMaterial";
		material.blending = 0;
		material.fog = false;
		_shadowMaterialLib.set(light, material);
	}
	return material;
};
/**
* Disposes the shadow material for the given light source.
*
* @private
* @param {Light} light - The light source.
*/
var _disposeShadowMaterial = (light) => {
	const material = _shadowMaterialLib.get(light);
	if (material !== void 0) {
		material.dispose();
		_shadowMaterialLib.delete(light);
	}
};
/**
* Creates a function to render shadow objects in a scene.
*
* @private
* @function
* @param {Renderer} renderer - The renderer.
* @param {LightShadow} shadow - The light shadow object containing shadow properties.
* @param {number} shadowType - The type of shadow map (e.g., BasicShadowMap).
* @return {shadowRenderObjectFunction} A function that renders shadow objects.
*/
var _getShadowRenderObjectFunction = (renderer, shadow, shadowType) => {
	_shadowRenderObjectKeys[0] = renderer;
	_shadowRenderObjectKeys[1] = shadow;
	let renderObjectFunction = _shadowRenderObjectLibrary.get(_shadowRenderObjectKeys);
	if (renderObjectFunction === void 0 || renderObjectFunction.shadowType !== shadowType) {
		renderObjectFunction = (object, scene, _camera, geometry, material, group, lightsNode, clippingContext, passId) => {
			if (object.castShadow === true || object.receiveShadow && shadowType === 3) {
				object.onBeforeShadow(renderer, object, _camera, shadow.camera, geometry, scene.overrideMaterial, group);
				renderer.renderObject(object, scene, _camera, geometry, material, group, lightsNode, clippingContext, passId);
				object.onAfterShadow(renderer, object, _camera, shadow.camera, geometry, scene.overrideMaterial, group);
			}
		};
		renderObjectFunction.shadowType = shadowType;
		_shadowRenderObjectLibrary.set(_shadowRenderObjectKeys, renderObjectFunction);
	}
	_shadowRenderObjectKeys[0] = null;
	_shadowRenderObjectKeys[1] = null;
	return renderObjectFunction;
};
/**
* Base class for all shadow nodes.
*
* Shadow nodes encapsulate shadow related logic and are always coupled to lighting nodes.
* Lighting nodes might share the same shadow node type or use specific ones depending on
* their requirements.
*
* @augments Node
*/
var ShadowBaseNode = class extends Node {
	static get type() {
		return "ShadowBaseNode";
	}
	/**
	* Constructs a new shadow base node.
	*
	* @param {Light} light - The shadow casting light.
	* @param {LightShadow} [shadow=light.shadow] - The light shadow.
	*/
	constructor(light, shadow = light.shadow) {
		super();
		/**
		* The shadow casting light.
		*
		* @type {Light}
		*/
		this.light = light;
		/**
		* The light shadow which defines the properties light's
		* shadow.
		*
		* @type {LightShadow}
		*/
		this.shadow = shadow;
		/**
		* A Weak Map holding the current frame ID per camera. Used
		* to control the update of shadow maps.
		*
		* @type {WeakMap<Camera,number>}
		* @private
		*/
		this._cameraFrameId = /* @__PURE__ */ new WeakMap();
		/**
		* Describes the render call that last updated the shadow map. Used
		* to share the shadow map with render calls nested in that one.
		*
		* @type {{frameId: number, callDepth: number, sceneId: number, layersMask: number}}
		* @private
		*/
		this._lastUpdate = {
			frameId: -1,
			callDepth: 0,
			sceneId: -1,
			layersMask: 0
		};
		/**
		* Overwritten since shadows are updated by default per render.
		*
		* @type {string}
		* @default 'render'
		*/
		this.updateBeforeType = NodeUpdateType.RENDER;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isShadowBaseNode = true;
	}
	isCacheable() {
		return false;
	}
	/**
	* Retrieves or creates a shadow material for the shadow casting light source.
	*
	* This method checks if a shadow material already exists for the provided light in the internal library.
	* If not, it creates a new `NodeMaterial` configured for shadow rendering and stores it for future use.
	*
	* @return {NodeMaterial} The shadow material associated with the given light.
	*/
	getShadowMaterial() {
		return _getShadowMaterial(this.light);
	}
	/**
	* Disposes the shadow material for the shadow casting light source.
	*/
	disposeShadowMaterial() {
		_disposeShadowMaterial(this.light);
	}
	/**
	* Returns a function to render shadow objects in a scene for the given light shadow and renderer.
	*
	* @param {Renderer} renderer - The renderer.
	* @param {LightShadow} [shadow=this.light.shadow] - The light shadow object containing shadow properties.
	* @return {Function} A function that renders shadow objects.
	*/
	getShadowRenderObjectFunction(renderer, shadow = this.light.shadow) {
		return _getShadowRenderObjectFunction(renderer, shadow, renderer.shadowMap.type);
	}
	/**
	* Setups the shadow position node which is by default the predefined TSL node object `shadowPositionWorld`.
	*
	* @param {NodeBuilder} object - A configuration object that must at least hold a material reference.
	*/
	setupShadowPosition({ context, material }) {
		shadowPositionWorld.assign(material.receivedShadowPositionNode || context.shadowPositionWorld || positionWorld);
	}
	/**
	* Updates the shadow. Must be implemented by subclasses.
	*
	* @abstract
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	updateShadow() {}
	/**
	* Returns `true` if the shadow map must be rendered for the given frame. The shadow
	* map is rendered once per camera and frame. Renders nested in the one that has
	* updated the shadow map in the current frame share it.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	* @return {boolean} Whether the shadow map must be rendered.
	*/
	needsRefresh(frame) {
		const { frameId, camera, scene } = frame;
		if (this._cameraFrameId.get(camera) === frameId) return false;
		const lastUpdate = this._lastUpdate;
		const hasMatchingShadows = lastUpdate.frameId === frameId && lastUpdate.sceneId === scene.id && lastUpdate.layersMask === camera.layers.mask;
		const isNestedRender = frame.renderer._callDepth > lastUpdate.callDepth;
		return (hasMatchingShadows && isNestedRender) === false;
	}
	/**
	* The implementation performs the update of the shadow map if necessary.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	updateBefore(frame) {
		if (frame.renderer._precompilationState !== null) return false;
		const { shadow } = this;
		let needsUpdate = shadow.needsUpdate || shadow.autoUpdate;
		if (needsUpdate) {
			needsUpdate = this.needsRefresh(frame);
			this._cameraFrameId.set(frame.camera, frame.frameId);
		}
		if (needsUpdate) {
			const lastUpdate = this._lastUpdate;
			lastUpdate.frameId = frame.frameId;
			lastUpdate.callDepth = frame.renderer._callDepth;
			lastUpdate.sceneId = frame.scene.id;
			lastUpdate.layersMask = frame.camera.layers.mask;
			this.updateShadow(frame);
			shadow.needsUpdate = false;
		}
	}
};
/**
* TSL object that represents the world space position used to look up the shadow map when receiving
* shadows. Defaults to `positionWorld`. It is replaced by `material.receivedShadowPositionNode`
* if set, or by the ray sample position when rendering volumetric lighting.
*
* @tsl
* @type {Node<vec3>}
*/
var shadowPositionWorld = /*@__PURE__*/ property("vec3", "shadowPositionWorld");
var _shadowUniforms = /*@__PURE__*/ new WeakMap();
function getShadowUniforms(shadow) {
	let uniforms = _shadowUniforms.get(shadow);
	if (uniforms === void 0) {
		uniforms = {
			mapSize: reference("mapSize", "vec2", shadow).setGroup(renderGroup),
			radius: reference("radius", "float", shadow).setGroup(renderGroup)
		};
		_shadowUniforms.set(shadow, uniforms);
	}
	return uniforms;
}
/**
* A shadow filtering function performing basic filtering. This is in fact an unfiltered version of the shadow map
* with a binary `[0,1]` result.
*
* @method
* @param {Object} inputs - The input parameter object.
* @param {DepthTexture} inputs.depthTexture - A reference to the shadow map's texture data.
* @param {Node<vec3>} inputs.shadowCoord - The shadow coordinates.
* @return {Node<float>} The filtering result.
*/
var BasicShadowFilter = /*@__PURE__*/ Fn(({ depthTexture, shadowCoord, depthLayer }) => {
	let basic = texture(depthTexture, shadowCoord.xy).setName("t_basic");
	if (depthTexture.isArrayTexture) basic = basic.depth(depthLayer);
	return basic.compare(shadowCoord.z);
});
/**
* A shadow filtering function performing PCF filtering with Vogel disk sampling and IGN.
*
* Uses 5 samples distributed via Vogel disk pattern, rotated per-pixel using Interleaved
* Gradient Noise (IGN) to break up banding artifacts. Combined with hardware PCF (4-tap
* filtering per sample), this effectively provides 20 filtered taps with better distribution.
*
* @method
* @param {Object} inputs - The input parameter object.
* @param {DepthTexture} inputs.depthTexture - A reference to the shadow map's texture data.
* @param {Node<vec3>} inputs.shadowCoord - The shadow coordinates.
* @param {LightShadow} inputs.shadow - The light shadow.
* @return {Node<float>} The filtering result.
*/
var PCFShadowFilter = /*@__PURE__*/ Fn(({ depthTexture, shadowCoord, shadow, depthLayer }) => {
	const depthCompare = (uv, compare) => {
		let depth = texture(depthTexture, uv);
		if (depthTexture.isArrayTexture) depth = depth.depth(depthLayer);
		return depth.compare(compare);
	};
	const { mapSize, radius } = getShadowUniforms(shadow);
	const texelSize = vec2(1).div(mapSize);
	const radiusScaled = radius.mul(texelSize);
	const phi = interleavedGradientNoise(screenCoordinate.xy).mul(6.28318530718);
	return add(depthCompare(shadowCoord.xy.add(vogelDiskSample(0, 5, phi).mul(radiusScaled)), shadowCoord.z), depthCompare(shadowCoord.xy.add(vogelDiskSample(1, 5, phi).mul(radiusScaled)), shadowCoord.z), depthCompare(shadowCoord.xy.add(vogelDiskSample(2, 5, phi).mul(radiusScaled)), shadowCoord.z), depthCompare(shadowCoord.xy.add(vogelDiskSample(3, 5, phi).mul(radiusScaled)), shadowCoord.z), depthCompare(shadowCoord.xy.add(vogelDiskSample(4, 5, phi).mul(radiusScaled)), shadowCoord.z)).mul(.2);
});
/**
* A shadow filtering function performing VSM filtering.
*
* @method
* @param {Object} inputs - The input parameter object.
* @param {DepthTexture} inputs.depthTexture - A reference to the shadow map's texture data.
* @param {Node<vec3>} inputs.shadowCoord - The shadow coordinates.
* @return {Node<float>} The filtering result.
*/
var VSMShadowFilter = /*@__PURE__*/ Fn(({ depthTexture, shadowCoord, depthLayer }, builder) => {
	let distribution = texture(depthTexture).sample(shadowCoord.xy).level(0);
	if (depthTexture.isArrayTexture) distribution = distribution.depth(depthLayer);
	distribution = distribution.rg;
	const mean = distribution.x;
	const variance = max(1e-7, distribution.y.mul(distribution.y));
	const hardShadow = builder.renderer.reversedDepthBuffer ? step(mean, shadowCoord.z) : step(shadowCoord.z, mean);
	const output = float(1).toVar();
	If(hardShadow.notEqual(1), () => {
		const d = shadowCoord.z.sub(mean);
		let p_max = variance.div(variance.add(d.mul(d)));
		p_max = clamp(sub(p_max, .3).div(.65));
		output.assign(max(hardShadow, p_max));
	});
	return output;
});
/**
* Represents the shader code for the first VSM render pass.
*
* @private
* @method
* @param {Object} inputs - The input parameter object.
* @param {Node<float>} inputs.samples - The number of samples
* @param {Node<float>} inputs.radius - The radius.
* @param {Node<float>} inputs.size - The size.
* @param {TextureNode} inputs.shadowPass - A reference to the render target's depth data.
* @return {Node<vec2>} The VSM output.
*/
var VSMPassVertical = /*@__PURE__*/ Fn(({ samples, radius, size, shadowPass, depthLayer }) => {
	const mean = float(0).toVar("meanVertical");
	const squaredMean = float(0).toVar("squareMeanVertical");
	const uvStride = samples.lessThanEqual(float(1)).select(float(0), float(2).div(samples.sub(1)));
	const uvStart = samples.lessThanEqual(float(1)).select(float(0), float(-1));
	Loop({
		start: int(0),
		end: int(samples),
		type: "int",
		condition: "<"
	}, ({ i }) => {
		const uvOffset = uvStart.add(float(i).mul(uvStride));
		let depth = shadowPass.sample(add(screenCoordinate.xy, vec2(0, uvOffset).mul(radius)).div(size)).level(0);
		if (shadowPass.value.isArrayTexture) depth = depth.depth(depthLayer);
		depth = depth.x;
		mean.addAssign(depth);
		squaredMean.addAssign(depth.mul(depth));
	});
	mean.divAssign(samples);
	squaredMean.divAssign(samples);
	return vec2(mean, sqrt(squaredMean.sub(mean.mul(mean)).max(0)));
});
/**
* Represents the shader code for the second VSM render pass.
*
* @private
* @method
* @param {Object} inputs - The input parameter object.
* @param {Node<float>} inputs.samples - The number of samples
* @param {Node<float>} inputs.radius - The radius.
* @param {Node<float>} inputs.size - The size.
* @param {TextureNode} inputs.shadowPass - The result of the first VSM render pass.
* @return {Node<vec2>} The VSM output.
*/
var VSMPassHorizontal = /*@__PURE__*/ Fn(({ samples, radius, size, shadowPass, depthLayer }) => {
	const mean = float(0).toVar("meanHorizontal");
	const squaredMean = float(0).toVar("squareMeanHorizontal");
	const uvStride = samples.lessThanEqual(float(1)).select(float(0), float(2).div(samples.sub(1)));
	const uvStart = samples.lessThanEqual(float(1)).select(float(0), float(-1));
	Loop({
		start: int(0),
		end: int(samples),
		type: "int",
		condition: "<"
	}, ({ i }) => {
		const uvOffset = uvStart.add(float(i).mul(uvStride));
		let distribution = shadowPass.sample(add(screenCoordinate.xy, vec2(uvOffset, 0).mul(radius)).div(size)).level(0);
		if (shadowPass.value.isArrayTexture) distribution = distribution.depth(depthLayer);
		mean.addAssign(distribution.x);
		squaredMean.addAssign(add(distribution.y.mul(distribution.y), distribution.x.mul(distribution.x)));
	});
	mean.divAssign(samples);
	squaredMean.divAssign(samples);
	return vec2(mean, sqrt(squaredMean.sub(mean.mul(mean)).max(0)));
});
var _shadowFilterLib = [
	BasicShadowFilter,
	PCFShadowFilter,
	null,
	VSMShadowFilter
];
var shadowFilter = /*@__PURE__*/ Fn(({ filterFn, depthTexture, shadowCoord, shadow, depthLayer }, { context }) => {
	return (context.shadowFilter || filterFn)({
		depthTexture,
		shadowCoord,
		shadow,
		depthLayer
	});
});
var _rendererState;
var _quadMesh = /*@__PURE__*/ new QuadMesh();
/**
* Represents the default shadow implementation for lighting nodes.
*
* @augments ShadowBaseNode
*/
var ShadowNode = class extends ShadowBaseNode {
	static get type() {
		return "ShadowNode";
	}
	/**
	* Constructs a new shadow node.
	*
	* @param {Light} light - The shadow casting light.
	* @param {?LightShadow} [shadow=null] - An optional light shadow.
	*/
	constructor(light, shadow = null) {
		super(light, shadow || light.shadow);
		/**
		* A reference to the shadow map which is a render target.
		*
		* @type {?RenderTarget}
		* @default null
		*/
		this.shadowMap = null;
		/**
		* Only relevant for VSM shadows. Render target for the
		* first VSM render pass.
		*
		* @type {?RenderTarget}
		* @default null
		*/
		this.vsmShadowMapVertical = null;
		/**
		* Only relevant for VSM shadows. Render target for the
		* second VSM render pass.
		*
		* @type {?RenderTarget}
		* @default null
		*/
		this.vsmShadowMapHorizontal = null;
		/**
		* Only relevant for VSM shadows. Node material which
		* is used to render the first VSM pass.
		*
		* @type {?NodeMaterial}
		* @default null
		*/
		this.vsmMaterialVertical = null;
		/**
		* Only relevant for VSM shadows. Node material which
		* is used to render the second VSM pass.
		*
		* @type {?NodeMaterial}
		* @default null
		*/
		this.vsmMaterialHorizontal = null;
		/**
		* A reference to the output node which defines the
		* final result of this shadow node.
		*
		* @type {?Node}
		* @private
		* @default null
		*/
		this._node = null;
		/**
		* The current shadow map type of this shadow node.
		*
		* @type {?number}
		* @private
		* @default null
		*/
		this._currentShadowType = null;
		/**
		* Whether the output node of this shadow node was set up
		* with transmitted shadows or not.
		*
		* @type {?boolean}
		* @private
		* @default null
		*/
		this._currentTransmitted = null;
		/**
		* The shadow filter the output node of this shadow node was set up with.
		*
		* @type {?Function}
		* @private
		* @default null
		*/
		this._currentFilterNode = null;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isShadowNode = true;
		/**
		* This index can be used when overriding setupRenderTarget with a RenderTarget Array to specify the depth layer.
		*
		* @type {number}
		* @readonly
		* @default 0
		*/
		this.depthLayer = 0;
	}
	/**
	* Setups the shadow filtering.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @param {Object} inputs - A configuration object that defines the shadow filtering.
	* @param {Function} inputs.filterFn - This function defines the filtering type of the shadow map e.g. PCF.
	* @param {DepthTexture} inputs.depthTexture - A reference to the shadow map's texture data.
	* @param {Node<vec3>} inputs.shadowCoord - Shadow coordinates which are used to sample from the shadow map.
	* @param {LightShadow} inputs.shadow - The light shadow.
	* @return {Node<float>} The result node of the shadow filtering.
	*/
	setupShadowFilter(builder, { filterFn, depthTexture, shadowCoord, shadow, depthLayer }) {
		const frustumTest = shadowCoord.x.greaterThanEqual(0).and(shadowCoord.x.lessThanEqual(1)).and(shadowCoord.y.greaterThanEqual(0)).and(shadowCoord.y.lessThanEqual(1)).and(shadowCoord.z.lessThanEqual(1));
		const shadowNode = shadowFilter({
			filterFn,
			depthTexture,
			shadowCoord,
			shadow,
			depthLayer
		});
		return frustumTest.select(shadowNode, float(1));
	}
	/**
	* Setups the shadow coordinates.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @param {Node<vec3>} shadowPosition - A node representing the shadow position.
	* @return {Node<vec3>} The shadow coordinates.
	*/
	setupShadowCoord(builder, shadowPosition) {
		const { shadow } = this;
		const { renderer } = builder;
		const bias = shadow.biasNode || reference("bias", "float", shadow).setGroup(renderGroup);
		let shadowCoord = shadowPosition;
		let coordZ;
		if (shadow.camera.isOrthographicCamera || renderer.logarithmicDepthBuffer !== true) {
			shadowCoord = shadowCoord.xyz.div(shadowCoord.w);
			coordZ = shadowCoord.z;
		} else {
			const w = shadowCoord.w;
			shadowCoord = shadowCoord.xy.div(w);
			const cameraNearLocal = reference("near", "float", shadow.camera).setGroup(renderGroup);
			const cameraFarLocal = reference("far", "float", shadow.camera).setGroup(renderGroup);
			coordZ = viewZToLogarithmicDepth(w.negate(), cameraNearLocal, cameraFarLocal);
		}
		shadowCoord = vec3(shadowCoord.x, shadowCoord.y.oneMinus(), renderer.reversedDepthBuffer ? coordZ.sub(bias) : coordZ.add(bias));
		return shadowCoord;
	}
	/**
	* Returns the shadow filtering function for the given shadow type.
	*
	* @param {number} type - The shadow type.
	* @return {Function} The filtering function.
	*/
	getShadowFilterFn(type) {
		return _shadowFilterLib[type];
	}
	setupRenderTarget(shadow, builder) {
		const depthTexture = new DepthTexture(shadow.mapSize.width, shadow.mapSize.height);
		depthTexture.name = "Shadow / Depth";
		depthTexture.compareFunction = builder.renderer.reversedDepthBuffer ? 518 : 515;
		const count = builder.renderer.shadowMap.transmitted === true ? 1 : 0;
		const shadowMap = builder.createRenderTarget(shadow.mapSize.width, shadow.mapSize.height, { count });
		shadowMap.depthTexture = depthTexture;
		if (count > 0) {
			shadowMap.texture.name = "Shadow / Map";
			shadowMap.texture.type = shadow.mapType;
		}
		return {
			shadowMap,
			depthTexture
		};
	}
	/**
	* Setups the shadow output node.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @return {Node<vec3>} The shadow output node.
	*/
	setupShadow(builder) {
		const { renderer, camera } = builder;
		const { light, shadow } = this;
		const { depthTexture, shadowMap } = this.setupRenderTarget(shadow, builder);
		const shadowMapType = renderer.shadowMap.type;
		const hasTextureCompare = renderer.hasCompatibility(Compatibility.TEXTURE_COMPARE);
		if (shadowMapType === 1 && hasTextureCompare) {
			depthTexture.minFilter = LinearFilter;
			depthTexture.magFilter = LinearFilter;
		} else {
			depthTexture.minFilter = NearestFilter;
			depthTexture.magFilter = NearestFilter;
		}
		shadow.camera.coordinateSystem = camera.coordinateSystem;
		shadow.camera._reversedDepth = renderer.reversedDepthBuffer;
		shadow.camera.updateProjectionMatrix();
		if (shadowMapType === 3 && shadow.isPointLightShadow !== true) {
			depthTexture.compareFunction = null;
			if (shadowMap.depth > 1) {
				if (!shadowMap._vsmShadowMapVertical) {
					shadowMap._vsmShadowMapVertical = builder.createRenderTarget(shadow.mapSize.width, shadow.mapSize.height, {
						format: RGFormat,
						type: HalfFloatType,
						depth: shadowMap.depth,
						depthBuffer: false
					});
					shadowMap._vsmShadowMapVertical.texture.name = "Shadow / VSM Vertical";
				}
				this.vsmShadowMapVertical = shadowMap._vsmShadowMapVertical;
				if (!shadowMap._vsmShadowMapHorizontal) {
					shadowMap._vsmShadowMapHorizontal = builder.createRenderTarget(shadow.mapSize.width, shadow.mapSize.height, {
						format: RGFormat,
						type: HalfFloatType,
						depth: shadowMap.depth,
						depthBuffer: false
					});
					shadowMap._vsmShadowMapHorizontal.texture.name = "Shadow / VSM Horizontal";
				}
				this.vsmShadowMapHorizontal = shadowMap._vsmShadowMapHorizontal;
			} else {
				this.vsmShadowMapVertical = builder.createRenderTarget(shadow.mapSize.width, shadow.mapSize.height, {
					format: RGFormat,
					type: HalfFloatType,
					depthBuffer: false
				});
				this.vsmShadowMapHorizontal = builder.createRenderTarget(shadow.mapSize.width, shadow.mapSize.height, {
					format: RGFormat,
					type: HalfFloatType,
					depthBuffer: false
				});
			}
			let shadowPassVertical = texture(depthTexture);
			if (depthTexture.isArrayTexture) shadowPassVertical = shadowPassVertical.depth(this.depthLayer);
			let shadowPassHorizontal = texture(this.vsmShadowMapVertical.texture);
			if (depthTexture.isArrayTexture) shadowPassHorizontal = shadowPassHorizontal.depth(this.depthLayer);
			const samples = reference("blurSamples", "float", shadow).setGroup(renderGroup);
			const radius = reference("radius", "float", shadow).setGroup(renderGroup);
			const size = reference("mapSize", "vec2", shadow).setGroup(renderGroup);
			const sharedContext = context(builder.getSharedContext());
			let material = this.vsmMaterialVertical || (this.vsmMaterialVertical = new NodeMaterial());
			material.contextNode = sharedContext;
			material.fragmentNode = VSMPassVertical({
				samples,
				radius,
				size,
				shadowPass: shadowPassVertical,
				depthLayer: this.depthLayer
			});
			material.name = "VSMVertical";
			material = this.vsmMaterialHorizontal || (this.vsmMaterialHorizontal = new NodeMaterial());
			material.contextNode = sharedContext;
			material.fragmentNode = VSMPassHorizontal({
				samples,
				radius,
				size,
				shadowPass: shadowPassHorizontal,
				depthLayer: this.depthLayer
			});
			material.name = "VSMHorizontal";
		}
		const shadowIntensity = reference("intensity", "float", shadow).setGroup(renderGroup);
		const normalBias = reference("normalBias", "float", shadow).setGroup(renderGroup);
		const shadowMatrix = lightShadowMatrix(light);
		const shadowNormalBias = normalWorld.mul(normalBias);
		let shadowPosition;
		if (!renderer.highPrecision || builder.material.receivedShadowPositionNode || builder.context.shadowPositionWorld) shadowPosition = shadowMatrix.mul(shadowPositionWorld.add(shadowNormalBias));
		else shadowPosition = uniform("mat4").onObjectUpdate(({ object }, self) => {
			return self.value.multiplyMatrices(shadowMatrix.value, object.matrixWorld);
		}).mul(positionLocal).add(shadowMatrix.mul(vec4(shadowNormalBias, 0)));
		const shadowCoord = this.setupShadowCoord(builder, shadowPosition);
		const filterFn = shadow.filterNode || this.getShadowFilterFn(renderer.shadowMap.type) || null;
		if (filterFn === null) throw new Error("THREE.WebGPURenderer: Shadow map type not supported yet.");
		const shadowDepthTexture = shadowMapType === 3 && shadow.isPointLightShadow !== true ? this.vsmShadowMapHorizontal.texture : depthTexture;
		const shadowNode = this.setupShadowFilter(builder, {
			filterFn,
			shadowTexture: shadowMap.texture,
			depthTexture: shadowDepthTexture,
			shadowCoord,
			shadow,
			depthLayer: this.depthLayer
		});
		let shadowColor;
		if (renderer.shadowMap.transmitted === true) {
			if (shadowMap.texture.isCubeTexture) shadowColor = cubeTexture(shadowMap.texture, shadowCoord.xyz);
			else {
				shadowColor = texture(shadowMap.texture, shadowCoord);
				if (depthTexture.isArrayTexture) shadowColor = shadowColor.depth(this.depthLayer);
			}
		}
		let shadowOutput;
		if (shadowColor) shadowOutput = mix(1, shadowNode.rgb.mix(shadowColor, 1), shadowIntensity.mul(shadowColor.a)).toVar();
		else shadowOutput = mix(1, shadowNode, shadowIntensity).toVar();
		this.shadowMap = shadowMap;
		this.shadow.map = shadowMap;
		this.shadow.needsUpdate = true;
		const inspectName = `${this.light.type} Shadow / ${this.light.name || "ID " + this.light.id}`;
		if (shadowColor) shadowColor.toInspector(`${inspectName} / Color`, () => {
			if (this.shadowMap.texture.isCubeTexture) return cubeTexture(this.shadowMap.texture, equirectDirection());
			return texture(this.shadowMap.texture);
		});
		return shadowOutput.toInspector(`${inspectName} / Depth`, () => {
			const shadowCameraNear = reference("near", "float", this.shadow.camera);
			const shadowCameraFar = reference("far", "float", this.shadow.camera);
			let depthNode;
			if (this.shadowMap.depthTexture.isCubeTexture) depthNode = cubeTexture(this.shadowMap.depthTexture, equirectDirection()).r;
			else depthNode = texture(this.shadowMap.depthTexture).r;
			let linearDepth;
			if (this.shadow.camera.isPerspectiveCamera) linearDepth = perspectiveDepthToViewZ(depthNode, shadowCameraNear, shadowCameraFar);
			else linearDepth = orthographicDepthToViewZ(depthNode, shadowCameraNear, shadowCameraFar);
			linearDepth = viewZToOrthographicDepth(linearDepth, shadowCameraNear, shadowCameraFar);
			return linearDepth.oneMinus();
		});
	}
	/**
	* The implementation performs the setup of the output node. An output is only
	* produces if shadow mapping is globally enabled in the renderer.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @return {ShaderCallNodeInternal} The output node.
	*/
	setup(builder) {
		if (builder.renderer.shadowMap.enabled === false) return;
		return Fn(() => {
			const currentShadowType = builder.renderer.shadowMap.type;
			const currentTransmitted = builder.renderer.shadowMap.transmitted;
			const currentFilterNode = this.shadow.filterNode;
			if (this._currentShadowType !== currentShadowType || this._currentTransmitted !== currentTransmitted || this._currentFilterNode !== currentFilterNode) {
				this._reset();
				this._node = null;
			}
			let node = this._node;
			this.setupShadowPosition(builder);
			if (node === null) {
				this._node = node = this.setupShadow(builder);
				this._currentShadowType = currentShadowType;
				this._currentTransmitted = currentTransmitted;
				this._currentFilterNode = currentFilterNode;
			}
			if (builder.material.receivedShadowNode) node = builder.material.receivedShadowNode(node);
			return node;
		})();
	}
	/**
	* Renders the shadow. The logic of this function could be included
	* into {@link ShadowNode#updateShadow} however more specialized shadow
	* nodes might require a custom shadow map rendering. By having a
	* dedicated method, it's easier to overwrite the default behavior.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	renderShadow(frame) {
		const { shadow, shadowMap, light } = this;
		const { renderer, scene } = frame;
		shadow.updateMatrices(light);
		shadowMap.setSize(shadow.mapSize.width, shadow.mapSize.height, shadowMap.depth);
		const currentSceneName = scene.name;
		scene.name = `Shadow Map / ${light.name || "ID " + light.id}`;
		renderer.render(scene, shadow.camera);
		scene.name = currentSceneName;
	}
	/**
	* Updates the shadow.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	updateShadow(frame) {
		const { shadowMap, shadow } = this;
		const { renderer, scene, camera } = frame;
		const shadowType = renderer.shadowMap.type;
		const _shadowCameraLayer = shadow.camera.layers.mask;
		if ((shadow.camera.layers.mask & 0xfffffffe) === 0) shadow.camera.layers.mask = camera.layers.mask;
		const currentRenderObjectFunction = renderer.getRenderObjectFunction();
		_rendererState = resetRendererAndSceneState(renderer, scene, _rendererState);
		scene.overrideMaterial = this.getShadowMaterial();
		renderer.setRenderObjectFunction(this.getShadowRenderObjectFunction(renderer, this.shadow || this.light.shadow));
		renderer.setClearColor(0, 0);
		renderer.setRenderTarget(shadowMap);
		const currentMatrixWorldAutoUpdate = scene.matrixWorldAutoUpdate;
		scene.matrixWorldAutoUpdate = false;
		this.renderShadow(frame);
		scene.matrixWorldAutoUpdate = currentMatrixWorldAutoUpdate;
		renderer.setRenderObjectFunction(currentRenderObjectFunction);
		if (shadowType === 3 && shadow.isPointLightShadow !== true) this.vsmPass(renderer);
		shadow.camera.layers.mask = _shadowCameraLayer;
		restoreRendererAndSceneState(renderer, scene, _rendererState);
	}
	/**
	* For VSM additional render passes are required.
	*
	* @param {Renderer} renderer - A reference to the current renderer.
	*/
	vsmPass(renderer) {
		const { shadow } = this;
		const depth = this.shadowMap.depth;
		this.vsmShadowMapVertical.setSize(shadow.mapSize.width, shadow.mapSize.height, depth);
		this.vsmShadowMapHorizontal.setSize(shadow.mapSize.width, shadow.mapSize.height, depth);
		renderer.setRenderTarget(this.vsmShadowMapVertical);
		_quadMesh.material = this.vsmMaterialVertical;
		_quadMesh.render(renderer);
		renderer.setRenderTarget(this.vsmShadowMapHorizontal);
		_quadMesh.material = this.vsmMaterialHorizontal;
		_quadMesh.render(renderer);
	}
	/**
	* Frees the internal resources of this shadow node.
	*/
	dispose() {
		this._reset();
		super.dispose();
	}
	/**
	* Resets the resouce state of this shadow node.
	*
	* @private
	*/
	_reset() {
		this._currentShadowType = null;
		this._currentTransmitted = null;
		this._currentFilterNode = null;
		this.disposeShadowMaterial();
		if (this.shadowMap) {
			this.shadowMap.dispose();
			this.shadowMap = null;
			this.needsUpdate = true;
		}
		if (this.vsmShadowMapVertical !== null) {
			this.vsmShadowMapVertical.dispose();
			this.vsmShadowMapVertical = null;
			this.vsmMaterialVertical.dispose();
			this.vsmMaterialVertical = null;
		}
		if (this.vsmShadowMapHorizontal !== null) {
			this.vsmShadowMapHorizontal.dispose();
			this.vsmShadowMapHorizontal = null;
			this.vsmMaterialHorizontal.dispose();
			this.vsmMaterialHorizontal = null;
		}
	}
};
/**
* TSL function for creating an instance of `ShadowNode`.
*
* @tsl
* @function
* @param {Light} light - The shadow casting light.
* @param {?LightShadow} [shadow] - The light shadow.
* @return {ShadowNode} The created shadow node.
*/
var shadow = (light, shadow) => new ShadowNode(light, shadow);
var _clearColor = /*@__PURE__*/ new Color();
var _projScreenMatrix = /*@__PURE__*/ new Matrix4();
var _lightPositionWorld = /*@__PURE__*/ new Vector3();
var _lookTarget = /*@__PURE__*/ new Vector3();
var _cubeDirectionsWebGPU = [
	/*@__PURE__*/ new Vector3(-1, 0, 0),
	/*@__PURE__*/ new Vector3(1, 0, 0),
	/*@__PURE__*/ new Vector3(0, 1, 0),
	/*@__PURE__*/ new Vector3(0, -1, 0),
	/*@__PURE__*/ new Vector3(0, 0, 1),
	/*@__PURE__*/ new Vector3(0, 0, -1)
];
var _cubeUpsWebGPU = [
	/*@__PURE__*/ new Vector3(0, 1, 0),
	/*@__PURE__*/ new Vector3(0, 1, 0),
	/*@__PURE__*/ new Vector3(0, 0, -1),
	/*@__PURE__*/ new Vector3(0, 0, 1),
	/*@__PURE__*/ new Vector3(0, 1, 0),
	/*@__PURE__*/ new Vector3(0, 1, 0)
];
var _cubeDirectionsWebGL = [
	/*@__PURE__*/ new Vector3(1, 0, 0),
	/*@__PURE__*/ new Vector3(-1, 0, 0),
	/*@__PURE__*/ new Vector3(0, 1, 0),
	/*@__PURE__*/ new Vector3(0, -1, 0),
	/*@__PURE__*/ new Vector3(0, 0, 1),
	/*@__PURE__*/ new Vector3(0, 0, -1)
];
var _cubeUpsWebGL = [
	/*@__PURE__*/ new Vector3(0, -1, 0),
	/*@__PURE__*/ new Vector3(0, -1, 0),
	/*@__PURE__*/ new Vector3(0, 0, 1),
	/*@__PURE__*/ new Vector3(0, 0, -1),
	/*@__PURE__*/ new Vector3(0, -1, 0),
	/*@__PURE__*/ new Vector3(0, -1, 0)
];
/**
* Returns a function that gives the depth the cube shadow map stores for the point at
* `direction * distance`, from the largest absolute component of the direction. Each face
* stores the depth along its own axis, and perspective depth is `depthA + depthB / max( |x|, |y|, |z| )`,
* so everything but the division is computed once.
*
* @private
* @param {Node<float>} distance - The distance from the light to the fragment.
* @param {Node<float>} near - The near plane of the shadow camera.
* @param {Node<float>} far - The far plane of the shadow camera.
* @param {Node<float>} bias - The shadow bias.
* @param {Renderer} renderer - The renderer.
* @return {function(Node<float>):Node<float>} The function, which takes the largest absolute component of the direction.
*/
var getPointShadowDepthFn = (distance, near, far, bias, renderer) => {
	const { reversedDepthBuffer, logarithmicDepthBuffer } = renderer;
	if (logarithmicDepthBuffer === true) return (maxAbs) => viewZToLogarithmicDepth(maxAbs.mul(distance).negate(), near, far).add(bias);
	const depthRange = far.sub(near);
	const nearFar = near.mul(far).div(depthRange.mul(distance));
	let depthA, depthB;
	if (reversedDepthBuffer === true) {
		depthA = near.div(depthRange).add(bias).negate().toConst();
		depthB = nearFar.toConst();
	} else {
		depthA = far.div(depthRange).add(bias).toConst();
		depthB = nearFar.negate().toConst();
	}
	return (maxAbs) => depthA.add(depthB.div(maxAbs));
};
var BasicPointShadowFilter = /*@__PURE__*/ Fn(({ depthTexture, bd3D, dp }) => {
	return cubeTexture(depthTexture, bd3D).compare(dp);
});
/**
* A shadow filtering function for point lights using Vogel disk sampling and IGN.
*
* Uses 5 samples distributed via Vogel disk pattern in tangent space around the
* sample direction, rotated per-pixel using Interleaved Gradient Noise (IGN).
*
* @method
* @param {Object} inputs - The input parameter object.
* @param {CubeDepthTexture} inputs.depthTexture - A reference to the shadow cube map.
* @param {Node<vec3>} inputs.bd3D - The normalized direction from light to fragment.
* @param {Node<float>} inputs.distance - The distance from the light to the fragment.
* @param {LightShadow} inputs.shadow - The light shadow.
* @return {Node<float>} The filtering result.
*/
var PointShadowFilter = /*@__PURE__*/ Fn(({ depthTexture, bd3D, distance, shadow }, builder) => {
	const radius = reference("radius", "float", shadow).setGroup(renderGroup);
	const mapSize = reference("mapSize", "vec2", shadow).setGroup(renderGroup);
	const near = reference("near", "float", shadow.camera).setGroup(renderGroup);
	const far = reference("far", "float", shadow.camera).setGroup(renderGroup);
	const bias = reference("bias", "float", shadow).setGroup(renderGroup);
	const texelSize = radius.div(mapSize.x).toConst();
	const absDir = abs(bd3D);
	const tangent = normalize(cross(bd3D, absDir.x.greaterThan(absDir.z).select(vec3(0, 1, 0), vec3(1, 0, 0)))).toConst();
	const bitangent = cross(bd3D, tangent).toConst();
	const phi = interleavedGradientNoise(screenCoordinate.xy).mul(6.28318530718).toConst();
	const getDepth = getPointShadowDepthFn(distance, near, far, bias, builder.renderer);
	const result = float(0).toVar();
	Loop(5, ({ i }) => {
		const sample = vogelDiskSample(i, 5, phi);
		const direction = bd3D.add(tangent.mul(sample.x).add(bitangent.mul(sample.y)).mul(texelSize)).toConst();
		const absDirection = abs(direction).toConst();
		const maxAbs = max(absDirection.x, absDirection.y, absDirection.z).toConst();
		result.addAssign(cubeTexture(depthTexture, direction).compare(getDepth(maxAbs)));
	});
	return result.mul(.2);
});
var pointShadowFilter = /*@__PURE__*/ Fn(({ filterFn, depthTexture, shadowCoord, shadow }, builder) => {
	const shadowPosition = shadowCoord.xyz.toConst();
	const shadowPositionAbs = shadowPosition.abs().toConst();
	const viewZ = shadowPositionAbs.x.max(shadowPositionAbs.y).max(shadowPositionAbs.z);
	const shadowCameraNear = reference("near", "float", shadow.camera).setGroup(renderGroup);
	const shadowCameraFar = reference("far", "float", shadow.camera).setGroup(renderGroup);
	const bias = reference("bias", "float", shadow).setGroup(renderGroup);
	const result = float(1).toVar();
	If(viewZ.sub(shadowCameraFar).lessThanEqual(0).and(viewZ.sub(shadowCameraNear).greaterThanEqual(0)), () => {
		const bd3D = shadowPosition.normalize();
		const distance = shadowPosition.length();
		const dp = getPointShadowDepthFn(distance, shadowCameraNear, shadowCameraFar, bias, builder.renderer)(viewZ.div(distance));
		result.assign((builder.context.shadowFilter || filterFn)({
			depthTexture,
			bd3D,
			dp,
			distance,
			shadow
		}));
	});
	return result;
});
/**
* Represents the shadow implementation for point light nodes.
*
* @augments ShadowNode
*/
var PointShadowNode = class extends ShadowNode {
	static get type() {
		return "PointShadowNode";
	}
	/**
	* Constructs a new point shadow node.
	*
	* @param {PointLight} light - The shadow casting point light.
	* @param {?PointLightShadow} [shadow=null] - An optional point light shadow.
	*/
	constructor(light, shadow = null) {
		super(light, shadow);
	}
	/**
	* Overwrites the default implementation to return point light shadow specific
	* filtering functions.
	*
	* @param {number} type - The shadow type.
	* @return {Function} The filtering function.
	*/
	getShadowFilterFn(type) {
		return type === 0 ? BasicPointShadowFilter : PointShadowFilter;
	}
	/**
	* Overwrites the default implementation so the unaltered shadow position is used.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @param {Node<vec3>} shadowPosition - A node representing the shadow position.
	* @return {Node<vec3>} The shadow coordinates.
	*/
	setupShadowCoord(builder, shadowPosition) {
		return shadowPosition;
	}
	/**
	* Overwrites the default implementation to only use point light specific
	* shadow filter functions.
	*
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @param {Object} inputs - A configuration object that defines the shadow filtering.
	* @param {Function} inputs.filterFn - This function defines the filtering type of the shadow map e.g. PCF.
	* @param {DepthTexture} inputs.depthTexture - A reference to the shadow map's depth texture.
	* @param {Node<vec3>} inputs.shadowCoord - Shadow coordinates which are used to sample from the shadow map.
	* @param {LightShadow} inputs.shadow - The light shadow.
	* @return {Node<float>} The result node of the shadow filtering.
	*/
	setupShadowFilter(builder, { filterFn, depthTexture, shadowCoord, shadow }) {
		return pointShadowFilter({
			filterFn,
			depthTexture,
			shadowCoord,
			shadow
		});
	}
	/**
	* Overwrites the default implementation to create a CubeRenderTarget with CubeDepthTexture.
	*
	* @param {LightShadow} shadow - The light shadow object.
	* @param {NodeBuilder} builder - A reference to the current node builder.
	* @return {Object} An object containing the shadow map and depth texture.
	*/
	setupRenderTarget(shadow, builder) {
		const depthTexture = new CubeDepthTexture(shadow.mapSize.width);
		depthTexture.name = "Point Shadow / Cube Depth";
		depthTexture.compareFunction = builder.renderer.reversedDepthBuffer ? 518 : 515;
		const shadowMap = builder.createCubeRenderTarget(shadow.mapSize.width);
		shadowMap.texture.name = "Point Shadow / Cube Target";
		shadowMap.depthTexture = depthTexture;
		return {
			shadowMap,
			depthTexture
		};
	}
	/**
	* Overwrites the default implementation with point light specific
	* rendering code.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	renderShadow(frame) {
		const { shadow, shadowMap, light } = this;
		const { renderer, scene } = frame;
		const camera = shadow.camera;
		const shadowMatrix = shadow.matrix;
		const isWebGPU = renderer.coordinateSystem === WebGPUCoordinateSystem;
		const cubeDirections = isWebGPU ? _cubeDirectionsWebGPU : _cubeDirectionsWebGL;
		const cubeUps = isWebGPU ? _cubeUpsWebGPU : _cubeUpsWebGL;
		shadowMap.setSize(shadow.mapSize.width, shadow.mapSize.width);
		const previousAutoClear = renderer.autoClear;
		const previousClearColor = renderer.getClearColor(_clearColor);
		const previousClearAlpha = renderer.getClearAlpha();
		renderer.autoClear = false;
		renderer.setClearColor(shadow.clearColor, shadow.clearAlpha);
		for (let face = 0; face < 6; face++) {
			renderer.setRenderTarget(shadowMap, face);
			renderer.clear();
			const far = light.distance || camera.far;
			if (far !== camera.far) {
				camera.far = far;
				camera.updateProjectionMatrix();
			}
			_lightPositionWorld.setFromMatrixPosition(light.matrixWorld);
			camera.position.copy(_lightPositionWorld);
			_lookTarget.copy(camera.position);
			_lookTarget.add(cubeDirections[face]);
			camera.up.copy(cubeUps[face]);
			camera.lookAt(_lookTarget);
			camera.updateMatrixWorld();
			shadowMatrix.makeTranslation(-_lightPositionWorld.x, -_lightPositionWorld.y, -_lightPositionWorld.z);
			_projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
			shadow._frustum.setFromProjectionMatrix(_projScreenMatrix, camera.coordinateSystem, camera.reversedDepth);
			const currentSceneName = scene.name;
			scene.name = `Point Light Shadow / ${light.name || "ID " + light.id}`;
			renderer.render(scene, camera);
			scene.name = currentSceneName;
		}
		renderer.autoClear = previousAutoClear;
		renderer.setClearColor(previousClearColor, previousClearAlpha);
	}
};
/**
* TSL function for creating an instance of `PointShadowNode`.
*
* @tsl
* @function
* @param {PointLight} light - The shadow casting point light.
* @param {?PointLightShadow} [shadow=null] - An optional point light shadow.
* @return {PointShadowNode} The created point shadow node.
*/
var pointShadow = (light, shadow) => new PointShadowNode(light, shadow);
/**
* Base class for analytic light nodes.
*
* @augments LightingNode
*/
var AnalyticLightNode = class extends LightingNode {
	static get type() {
		return "AnalyticLightNode";
	}
	/**
	* Constructs a new analytic light node.
	*
	* @param {?Light} [light=null] - The light source.
	*/
	constructor(light = null) {
		super();
		/**
		* The light source.
		*
		* @type {?Light}
		* @default null
		*/
		this.light = light;
		/**
		* The light's color value.
		*
		* @type {Color}
		*/
		this.color = new Color();
		/**
		* The light's color node. Points to `colorNode` of the light source, if set. Otherwise
		* it creates a uniform node based on {@link AnalyticLightNode#color}.
		*
		* @type {Node}
		*/
		this.colorNode = light && light.colorNode || uniform(this.color).setGroup(renderGroup);
		/**
		* This property is used to retain a reference to the original value of {@link AnalyticLightNode#colorNode}.
		* The final color node is represented by a different node when using shadows.
		*
		* @type {?Node}
		* @default null
		*/
		this.baseColorNode = null;
		/**
		* Represents the light's shadow.
		*
		* @type {?ShadowNode}
		* @default null
		*/
		this.shadowNode = null;
		/**
		* Represents the light's shadow color.
		*
		* @type {?Node}
		* @default null
		*/
		this.shadowColorNode = null;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isAnalyticLightNode = true;
		/**
		* Overwritten since analytic light nodes are updated
		* once per frame.
		*
		* @type {string}
		* @default 'frame'
		*/
		this.updateType = NodeUpdateType.FRAME;
		if (light && light.shadow) {
			this._shadowDisposeListener = () => {
				this.disposeShadow();
			};
			light.addEventListener("dispose", this._shadowDisposeListener);
		}
	}
	dispose() {
		if (this._shadowDisposeListener) this.light.removeEventListener("dispose", this._shadowDisposeListener);
		super.dispose();
	}
	/**
	* Frees internal resources related to shadows.
	*/
	disposeShadow() {
		if (this.shadowNode === null) return;
		this.shadowNode.dispose();
		this.shadowNode = null;
		this.shadowColorNode = null;
		this.colorNode = this.baseColorNode;
		this.baseColorNode = null;
		this.needsUpdate = true;
	}
	getHash() {
		return this.light.uuid;
	}
	/**
	* Returns a node representing a direction vector which points from the current
	* position in view space to the light's position in view space.
	*
	* @param {NodeBuilder} builder - The builder object used for setting up the light.
	* @return {Node<vec3>} The light vector node.
	*/
	getLightVector(builder) {
		return lightViewPosition(this.light).sub(builder.context.positionView || positionView);
	}
	/**
	* Sets up the direct lighting for the analytic light node.
	*
	* @abstract
	* @param {NodeBuilder} builder - The builder object used for setting up the light.
	* @return {Object|undefined} The direct light data (color and direction).
	*/
	setupDirect() {}
	/**
	* Sets up the direct rect area lighting for the analytic light node.
	*
	* @abstract
	* @param {NodeBuilder} builder - The builder object used for setting up the light.
	* @return {Object|undefined} The direct rect area light data.
	*/
	setupDirectRectArea() {}
	/**
	* Setups the shadow node for this light. The method exists so concrete light classes
	* can setup different types of shadow nodes.
	*
	* @return {ShadowNode} The created shadow node.
	*/
	setupShadowNode() {
		return shadow(this.light);
	}
	/**
	* Setups the shadow for this light. This method is only executed if the light
	* cast shadows and the current build object receives shadows. It incorporates
	* shadows into the lighting computation.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	setupShadow(builder) {
		const { renderer } = builder;
		if (renderer.shadowMap.enabled === false) return;
		let shadowColorNode = this.shadowColorNode;
		if (shadowColorNode === null) {
			const customShadowNode = this.light.shadow.shadowNode;
			let shadowNode;
			if (customShadowNode !== null) shadowNode = nodeObject(customShadowNode);
			else shadowNode = this.setupShadowNode();
			this.shadowNode = shadowNode;
			this.shadowColorNode = shadowColorNode = this.colorNode.mul(shadowNode);
			this.baseColorNode = this.colorNode;
		}
		const { shadow: contextShadowNode, shadowLight } = builder.context;
		if (contextShadowNode && shadowLight === this.light) shadowColorNode = shadowColorNode.mul(contextShadowNode);
		this.colorNode = shadowColorNode;
	}
	/**
	* Unlike most other nodes, lighting nodes do not return a output node in {@link Node#setup}.
	* The main purpose of lighting nodes is to configure the current {@link LightingModel} and/or
	* invocate the respective interface methods.
	*
	* @param {NodeBuilder} builder - The current node builder.
	*/
	setup(builder) {
		this.colorNode = this.baseColorNode || this.colorNode;
		if (this.light.castShadow) {
			if (builder.object.receiveShadow) this.setupShadow(builder);
		} else if (this.shadowNode !== null) this.disposeShadow();
		const directLightData = this.setupDirect(builder);
		const directRectAreaLightData = this.setupDirectRectArea(builder);
		if (directLightData) builder.lightsNode.setupDirectLight(builder, this, directLightData);
		if (directRectAreaLightData) builder.lightsNode.setupDirectRectAreaLight(builder, this, directRectAreaLightData);
	}
	/**
	* The update method is used to update light uniforms per frame.
	* Potentially overwritten in concrete light nodes to update light
	* specific uniforms.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	update() {
		const { light } = this;
		this.color.copy(light.color).multiplyScalar(light.intensity);
	}
};
/**
* Calculates, at a given distance from a light, the falloff of the light's brightness.
*
* @method
* @param {Object} inputs - The input parameter object.
* @param {Node<float>} inputs.lightDistance - The distance of the light's position to the current fragment position.
* @param {Node<float>} inputs.cutoffDistance - The light's cutoff distance.
* @param {Node<float>} inputs.decayExponent - The light's decay exponent.
* @return {Node<float>} The distance falloff.
*/
var getDistanceAttenuation = /*@__PURE__*/ Fn(({ lightDistance, cutoffDistance, decayExponent }) => {
	const distanceFalloff = lightDistance.pow(decayExponent).max(.01).reciprocal();
	return cutoffDistance.greaterThan(0).select(distanceFalloff.mul(lightDistance.div(cutoffDistance).pow4().oneMinus().clamp().pow2()), distanceFalloff);
}, {
	lightDistance: "float",
	cutoffDistance: "float",
	decayExponent: "float",
	return: "float"
});
var directPointLight = ({ color, lightVector, cutoffDistance, decayExponent }) => {
	const lightDirection = lightVector.normalize();
	const attenuation = getDistanceAttenuation({
		lightDistance: lightVector.length(),
		cutoffDistance,
		decayExponent
	});
	return {
		lightDirection,
		lightColor: color.mul(attenuation)
	};
};
/**
* Module for representing point lights as nodes.
*
* @augments AnalyticLightNode
*/
var PointLightNode = class extends AnalyticLightNode {
	static get type() {
		return "PointLightNode";
	}
	/**
	* Constructs a new point light node.
	*
	* @param {?PointLight} [light=null] - The point light source.
	*/
	constructor(light = null) {
		super(light);
		/**
		* Uniform node representing the cutoff distance.
		*
		* @type {UniformNode<float>}
		*/
		this.cutoffDistanceNode = uniform(0).setGroup(renderGroup);
		/**
		* Uniform node representing the decay exponent.
		*
		* @type {UniformNode<float>}
		*/
		this.decayExponentNode = uniform(2).setGroup(renderGroup);
	}
	/**
	* Overwritten to updated point light specific uniforms.
	*
	* @param {NodeFrame} frame - A reference to the current node frame.
	*/
	update(frame) {
		const { light } = this;
		super.update(frame);
		this.cutoffDistanceNode.value = light.distance;
		this.decayExponentNode.value = light.decay;
	}
	/**
	* Overwritten to setup point light specific shadow.
	*
	* @return {PointShadowNode}
	*/
	setupShadowNode() {
		return pointShadow(this.light);
	}
	setupDirect(builder) {
		return directPointLight({
			color: this.colorNode,
			lightVector: this.getLightVector(builder),
			cutoffDistance: this.cutoffDistanceNode,
			decayExponent: this.decayExponentNode
		});
	}
};
var GOLDEN_ANGLE = 2.399963229728653;
/**
* Returns the mip level of a PMREM that has been prefiltered for the given roughness.
* Uses the inverse of `PMREMGenerator.lodToRoughness()`.
*
* @tsl
* @function
* @param {Node<float>} roughness - The roughness.
* @param {Node<float>} maxLod - The last mip level of the PMREM.
* @return {Node<float>} The mip level.
* @see {@link https://github.com/google/filament/blob/main/shaders/src/surface_light_indirect.fs | Filament: perceptualRoughnessToLod()}
*/
var roughnessToMip = (roughness, maxLod) => {
	roughness = float(roughness).clamp();
	return float(maxLod).mul(roughness).mul(float(2).sub(roughness));
};
var sphericalGaussianBlur = /*@__PURE__*/ Fn(({ SAMPLES, sigma, direction, envMap }) => {
	const outputDirection = vec3(direction).toVar();
	const tangent = normalize(cross(select(abs(outputDirection.z).lessThan(.999), vec3(0, 0, 1), vec3(1, 0, 0)), outputDirection)).toVar();
	const bitangent = cross(outputDirection, tangent).toVar();
	const thetaMax = min(sigma.mul(3), Math.PI);
	const truncation = exp(thetaMax.mul(thetaMax).mul(-.5).div(sigma.mul(sigma))).oneMinus().toVar();
	const color = vec3(0).toVar();
	const accumWeight = float(0).toVar();
	Loop({
		start: int(0),
		end: SAMPLES
	}, ({ i }) => {
		const stratum = float(i).add(.5).div(float(SAMPLES));
		const theta = sigma.mul(sqrt(log(stratum.mul(truncation).oneMinus()).mul(-2))).toVar();
		const phi = float(i).mul(GOLDEN_ANGLE).toVar();
		const offset = tangent.mul(cos(phi)).add(bitangent.mul(sin(phi)));
		const sampleDirection = outputDirection.mul(cos(theta)).add(offset.mul(sin(theta)));
		const weight = sin(theta).div(theta).toVar();
		color.addAssign(envMap.sample(sampleDirection).level(0).rgb.mul(weight));
		accumWeight.addAssign(weight);
	});
	return vec4(color.div(accumWeight), 1);
});
var radicalInverse_VdC = /*@__PURE__*/ Fn(([bits_immutable]) => {
	const bits = uint(bits_immutable).toVar();
	bits.assign(bits.shiftLeft(uint(16)).bitOr(bits.shiftRight(uint(16))));
	bits.assign(bits.bitAnd(uint(0x55555555)).shiftLeft(uint(1)).bitOr(bits.bitAnd(uint(0xaaaaaaaa)).shiftRight(uint(1))));
	bits.assign(bits.bitAnd(uint(858993459)).shiftLeft(uint(2)).bitOr(bits.bitAnd(uint(0xcccccccc)).shiftRight(uint(2))));
	bits.assign(bits.bitAnd(uint(0xf0f0f0f)).shiftLeft(uint(4)).bitOr(bits.bitAnd(uint(0xf0f0f0f0)).shiftRight(uint(4))));
	bits.assign(bits.bitAnd(uint(0xff00ff)).shiftLeft(uint(8)).bitOr(bits.bitAnd(uint(0xff00ff00)).shiftRight(uint(8))));
	return float(bits).mul(23283064365386963e-26);
});
var hammersley = /*@__PURE__*/ Fn(([i, N]) => {
	return vec2(float(i).div(float(N)), radicalInverse_VdC(i));
});
var ggxConvolution = /*@__PURE__*/ Fn(({ roughness, lodBias, envMap, direction, GGX_SAMPLES }) => {
	const N = vec3(direction).toVar();
	const prefilteredColor = vec3(0).toVar();
	If(roughness.lessThan(.001), () => {
		prefilteredColor.assign(envMap.sample(N).level(0).rgb);
	}).Else(() => {
		const alpha = roughness.mul(roughness).toConst();
		const alpha2 = alpha.mul(alpha).toConst();
		const tangent = normalize(cross(select(abs(N.z).lessThan(.999), vec3(0, 0, 1), vec3(1, 0, 0)), N)).toVar();
		const bitangent = cross(N, tangent).toVar();
		const totalWeight = float(0).toVar();
		Loop({
			start: uint(0),
			end: GGX_SAMPLES
		}, ({ i }) => {
			const Xi = hammersley(i, GGX_SAMPLES);
			const invQ = float(1).div(Xi.x.oneMinus().add(alpha2.mul(Xi.x))).toConst();
			const NdotL = Xi.x.oneMinus().sub(alpha2.mul(Xi.x)).mul(invQ).toConst();
			If(NdotL.greaterThan(0), () => {
				const phi = Xi.y.mul(2 * Math.PI).toConst();
				const sinTheta = alpha.mul(2).mul(sqrt(Xi.x.mul(Xi.x.oneMinus()))).mul(invQ).toConst();
				const L = N.mul(NdotL).add(tangent.mul(cos(phi)).add(bitangent.mul(sin(phi))).mul(sinTheta)).toConst();
				const lod = max(log2(alpha2.mul(invQ)).add(lodBias), 0);
				prefilteredColor.addAssign(envMap.sample(L).level(lod).rgb.mul(NdotL));
				totalWeight.addAssign(NdotL);
			});
		});
		prefilteredColor.divAssign(totalWeight);
	});
	return vec4(prefilteredColor, 1);
});
var ggxIntegration = /*@__PURE__*/ Fn(({ roughness, sourceLod, sourceSize, envMap, direction }) => {
	const N = vec3(direction).toVar();
	const alpha = roughness.mul(roughness).toConst();
	const alpha2 = alpha.mul(alpha).toConst();
	const texelSize = float(2).div(float(sourceSize)).toConst();
	const prefilteredColor = vec3(0).toVar();
	const totalWeight = float(0).toVar();
	Loop({
		start: int(0),
		end: int(3),
		name: "face"
	}, ({ face }) => {
		Loop({
			start: int(0),
			end: sourceSize,
			name: "y"
		}, ({ y }) => {
			Loop({
				start: int(0),
				end: sourceSize,
				name: "x"
			}, ({ x }) => {
				const uv = vec2(x, y).add(.5).mul(texelSize).sub(1).toConst();
				const texelDirection = select(face.equal(0), vec3(1, uv), select(face.equal(1), vec3(uv.x, 1, uv.y), vec3(uv, 1))).toVar();
				const invDistance = inverseSqrt(dot(uv, uv).add(1)).toConst();
				const NdotL = dot(N, texelDirection).toVar();
				texelDirection.mulAssign(select(NdotL.lessThan(0), -1, 1));
				NdotL.assign(abs(NdotL).mul(invDistance));
				const d = alpha2.add(1).add(alpha2.sub(1).mul(NdotL));
				const weight = NdotL.mul(invDistance).mul(invDistance).mul(invDistance).div(d.mul(d)).toConst();
				prefilteredColor.addAssign(envMap.sample(texelDirection).level(sourceLod).rgb.mul(weight));
				totalWeight.addAssign(weight);
			});
		});
	});
	return vec4(prefilteredColor.div(totalWeight), 1);
});
var _cache = /* @__PURE__ */ new WeakMap();
/**
* Generates a PMREM from the given texture.
*
* @private
* @param {Texture} texture - The texture to create the PMREM for.
* @param {Renderer} renderer - The renderer.
* @return {?Texture} The PMREM.
*/
function _getPMREMFromTexture(texture, renderer) {
	const cache = _getCache(renderer);
	let renderTarget = cache.get(texture);
	if ((renderTarget !== void 0 ? renderTarget.texture.pmremVersion : -1) !== texture.pmremVersion) {
		const image = texture.image;
		const generator = renderer.getPMREMGenerator();
		if (texture.isCubeTexture) {
			if (isCubeMapReady(image)) renderTarget = generator.fromCubemap(texture, renderTarget);
			else return null;
		} else if (isEquirectangularMapReady(image)) renderTarget = generator.fromEquirectangular(texture, renderTarget);
		else return null;
		renderTarget.texture.pmremVersion = texture.pmremVersion;
		if (cache.has(texture) === false) {
			const onDispose = () => {
				texture.removeEventListener("dispose", onDispose);
				const pmrem = cache.get(texture);
				if (pmrem !== void 0) {
					pmrem.texture.pmremVersion = -1;
					pmrem.dispose();
					cache.delete(texture);
				}
			};
			texture.addEventListener("dispose", onDispose);
		}
		cache.set(texture, renderTarget);
	}
	return renderTarget.texture;
}
/**
* Returns a cache that stores generated PMREMs for the respective textures.
* A cache must be maintained per renderer since PMREMs are render target textures
* which can't be shared across render contexts.
*
* @private
* @param {Renderer} renderer - The renderer.
* @return {WeakMap<Texture, CubeRenderTarget>} The PMREM cache.
*/
function _getCache(renderer) {
	let rendererCache = _cache.get(renderer);
	if (rendererCache === void 0) {
		rendererCache = /* @__PURE__ */ new WeakMap();
		_cache.set(renderer, rendererCache);
	}
	return rendererCache;
}
/**
* This node represents a PMREM which is a special type of preprocessed
* environment map intended for PBR materials.
*
* ```js
* const material = new MeshStandardNodeMaterial();
* material.envNode = pmremTexture( envMap );
* ```
*
* @augments Node
*/
var PMREMNode = class extends Node {
	static get type() {
		return "PMREMNode";
	}
	/**
	* Constructs a new PMREM node.
	*
	* @param {Texture} value - The input texture.
	* @param {Node<vec3>} [uvNode=null] - The world space sampling direction.
	* @param {Node<float>} [levelNode=null] - The roughness in the `[0, 1]` range, converted to a mip level internally.
	*/
	constructor(value, uvNode = null, levelNode = null) {
		super("vec3");
		/**
		* Reference to the input texture.
		*
		* @private
		* @type {Texture}
		*/
		this._value = value;
		/**
		* The world space sampling direction.
		*
		* @type {Node<vec3>}
		*/
		this.uvNode = uvNode;
		/**
		* The roughness in the `[0, 1]` range, converted to a mip level internally.
		*
		* @type {Node<float>}
		*/
		this.levelNode = levelNode;
		const defaultTexture = new CubeTexture();
		defaultTexture.isRenderTargetTexture = true;
		/**
		* The texture node holding the generated PMREM.
		*
		* @private
		* @type {CubeTextureNode}
		*/
		this._texture = cubeTexture(defaultTexture);
		/**
		* A uniform representing the last mip level of the PMREM.
		*
		* @private
		* @type {UniformNode<float>}
		*/
		this._maxLod = uniform(0);
		/**
		* A uniform representing the width of the sharpest mip level of the PMREM.
		*
		* @private
		* @type {UniformNode<float>}
		*/
		this._size = uniform(0);
		/**
		* The `updateBeforeType` is set to `NodeUpdateType.RENDER`.
		*
		* @type {string}
		* @default 'render'
		*/
		this.updateBeforeType = NodeUpdateType.RENDER;
	}
	set value(value) {
		this._value = value;
	}
	/**
	* The node's texture value.
	*
	* @type {Texture}
	*/
	get value() {
		return this._value;
	}
	/**
	* Uses the given PMREM texture to update internal values.
	*
	* @param {Texture} texture - The PMREM texture.
	*/
	updateFromTexture(texture) {
		const mipmaps = texture.isCompressedCubeTexture ? texture.image[0].mipmaps : texture.mipmaps;
		this._texture.value = texture;
		this._maxLod.value = mipmaps.length - 1;
		this._size.value = mipmaps[0].width;
	}
	updateBefore(frame) {
		const texture = this._value;
		let pmrem;
		if (texture.isPMREMTexture === true) pmrem = texture;
		else pmrem = _getPMREMFromTexture(texture, frame.renderer);
		if (pmrem !== null) this.updateFromTexture(pmrem);
	}
	setup(builder) {
		this.updateBefore(builder);
		let uvNode = this.uvNode;
		if (uvNode === null && builder.context.getUV) uvNode = builder.context.getUV(this, builder);
		let levelNode = this.levelNode;
		if (levelNode === null && builder.context.getTextureLevel) levelNode = builder.context.getTextureLevel(this);
		return this._texture.sample(materialEnvRotation.mul(uvNode)).level(roughnessToMip(levelNode, this._maxLod)).rgb;
	}
};
/**
* Returns `true` if the given cube map image has been fully loaded.
*
* @private
* @param {?Array<(Image|Object)>} [image] - The cube map image.
* @return {boolean} Whether the given cube map is ready or not.
*/
function isCubeMapReady(image) {
	if (image === null || image === void 0) return false;
	let count = 0;
	const length = 6;
	for (let i = 0; i < length; i++) if (image[i] !== void 0) count++;
	return count === length;
}
/**
* Returns `true` if the given equirectangular image has been fully loaded.
*
* @private
* @param {(Image|Object)} image - The equirectangular image.
* @return {boolean} Whether the given cube map is ready or not.
*/
function isEquirectangularMapReady(image) {
	if (image === null || image === void 0) return false;
	return image.height > 0;
}
/**
* TSL function for creating a PMREM node.
*
* @tsl
* @function
* @param {Texture} value - The input texture.
* @param {?Node<vec3>} [uvNode=null] - The world space sampling direction.
* @param {?Node<float>} [levelNode=null] - The roughness in the `[0, 1]` range, converted to a mip level internally.
* @returns {PMREMNode}
*/
var pmremTexture = /*@__PURE__*/ nodeProxy(PMREMNode).setParameterLength(1, 3);
/**
* Creates a 2x2 checkerboard pattern that can be used as procedural texture data.
*
* @tsl
* @function
* @param {Node<vec2>} [coord=uv()] - The uv coordinates.
* @return {Node<float>} The result data.
*/
var checker = /*@__PURE__*/ Fn(([coord = uv$1()]) => {
	const uv = coord.mul(2);
	const cx = uv.x.floor();
	const cy = uv.y.floor();
	return cx.add(cy).mod(2).sign();
}, {
	coord: "vec2",
	return: "float"
});
/**
* Generates a circle based on the uv coordinates.
*
* @tsl
* @function
* @param {Node<vec2>} [coord=uv()] - The uv to generate the circle.
* @return {Node<float>} The circle shape.
*/
var shapeCircle = /*@__PURE__*/ Fn(([coord = uv$1()], { renderer, material }) => {
	const len2 = lengthSq(coord.mul(2).sub(1));
	let alpha;
	if (material.alphaToCoverage && renderer.currentSamples > 0) {
		const dlen = float(len2.fwidth()).toVar();
		alpha = smoothstep(dlen.oneMinus(), dlen.add(1), len2).oneMinus();
	} else alpha = select(len2.greaterThan(1), 0, 1);
	return alpha;
});
var mx_rotate2d = (input, amount = 0) => {
	input = vec2(input);
	amount = float(amount);
	const rotationRadians = mul(amount, Math.PI / 180);
	const sa = sin(rotationRadians);
	const ca = cos(rotationRadians);
	const x = input.x;
	const y = input.y;
	return vec2(add(mul(ca, x), mul(sa, y)), sub(mul(ca, y), mul(sa, x)));
};
var mx_rotate3d = (input, amount = 0, axis = vec3(0, 1, 0)) => {
	input = vec3(input);
	amount = float(amount);
	axis = vec3(axis);
	const normalizedAxis = normalize(axis);
	const rotationRadians = mul(amount, Math.PI / 180);
	const s = sin(rotationRadians);
	const c = cos(rotationRadians);
	const oc = sub(1, c);
	return input.mul(c).add(input.cross(normalizedAxis).mul(s)).add(normalizedAxis.mul(normalizedAxis.dot(input).mul(oc)));
};
var mx_select = /*@__PURE__*/ Fn(([b_immutable, t_immutable, f_immutable]) => {
	const f = float(f_immutable).toVar();
	const t = float(t_immutable).toVar();
	return select(bool(b_immutable).toVar(), t, f).uniformFlow();
}, {
	b: "bool",
	t: "float",
	f: "float",
	return: "float"
});
var mx_negate_if = /*@__PURE__*/ Fn(([val_immutable, b_immutable]) => {
	const b = bool(b_immutable).toVar();
	const val = float(val_immutable).toVar();
	return select(b, val.negate(), val).uniformFlow();
}, {
	val: "float",
	b: "bool",
	return: "float"
});
var mx_floor = /*@__PURE__*/ Fn(([x_immutable]) => {
	return int(floor(float(x_immutable).toVar()));
}, {
	x: "float",
	return: "int"
});
var mx_floorfrac = /*@__PURE__*/ Fn(([x_immutable, i]) => {
	const x = float(x_immutable).toVar();
	i.assign(mx_floor(x));
	return x.sub(float(i));
});
var mxBilerpValue = (v0, v1, v2, v3, s, t) => {
	const s1 = float(sub(1, s)).toVar();
	return sub(1, t).mul(v0.mul(s1).add(v1.mul(s))).add(t.mul(v2.mul(s1).add(v3.mul(s))));
};
var mxTrilerpValue = (v0, v1, v2, v3, v4, v5, v6, v7, s, t, r) => {
	const s1 = float(sub(1, s)).toVar();
	const t1 = float(sub(1, t)).toVar();
	return float(sub(1, r)).toVar().mul(t1.mul(v0.mul(s1).add(v1.mul(s))).add(t.mul(v2.mul(s1).add(v3.mul(s))))).add(r.mul(t1.mul(v4.mul(s1).add(v5.mul(s))).add(t.mul(v6.mul(s1).add(v7.mul(s))))));
};
var mx_bilerp = /*@__PURE__*/ overloadingFn([/* @__PURE__ */ Fn(([v0_immutable, v1_immutable, v2_immutable, v3_immutable, s_immutable, t_immutable]) => {
	const t = float(t_immutable).toVar();
	const s = float(s_immutable).toVar();
	const v3 = float(v3_immutable).toVar();
	const v2 = float(v2_immutable).toVar();
	const v1 = float(v1_immutable).toVar();
	return mxBilerpValue(float(v0_immutable).toVar(), v1, v2, v3, s, t);
}, {
	v0: "float",
	v1: "float",
	v2: "float",
	v3: "float",
	s: "float",
	t: "float",
	return: "float"
}), /* @__PURE__ */ Fn(([v0_immutable, v1_immutable, v2_immutable, v3_immutable, s_immutable, t_immutable]) => {
	const t = float(t_immutable).toVar();
	const s = float(s_immutable).toVar();
	const v3 = vec3(v3_immutable).toVar();
	const v2 = vec3(v2_immutable).toVar();
	const v1 = vec3(v1_immutable).toVar();
	return mxBilerpValue(vec3(v0_immutable).toVar(), v1, v2, v3, s, t);
}, {
	v0: "vec3",
	v1: "vec3",
	v2: "vec3",
	v3: "vec3",
	s: "float",
	t: "float",
	return: "vec3"
})]);
var mx_trilerp = /*@__PURE__*/ overloadingFn([/* @__PURE__ */ Fn(([v0_immutable, v1_immutable, v2_immutable, v3_immutable, v4_immutable, v5_immutable, v6_immutable, v7_immutable, s_immutable, t_immutable, r_immutable]) => {
	const r = float(r_immutable).toVar();
	const t = float(t_immutable).toVar();
	const s = float(s_immutable).toVar();
	const v7 = float(v7_immutable).toVar();
	const v6 = float(v6_immutable).toVar();
	const v5 = float(v5_immutable).toVar();
	const v4 = float(v4_immutable).toVar();
	const v3 = float(v3_immutable).toVar();
	const v2 = float(v2_immutable).toVar();
	const v1 = float(v1_immutable).toVar();
	return mxTrilerpValue(float(v0_immutable).toVar(), v1, v2, v3, v4, v5, v6, v7, s, t, r);
}, {
	v0: "float",
	v1: "float",
	v2: "float",
	v3: "float",
	v4: "float",
	v5: "float",
	v6: "float",
	v7: "float",
	s: "float",
	t: "float",
	r: "float",
	return: "float"
}), /* @__PURE__ */ Fn(([v0_immutable, v1_immutable, v2_immutable, v3_immutable, v4_immutable, v5_immutable, v6_immutable, v7_immutable, s_immutable, t_immutable, r_immutable]) => {
	const r = float(r_immutable).toVar();
	const t = float(t_immutable).toVar();
	const s = float(s_immutable).toVar();
	const v7 = vec3(v7_immutable).toVar();
	const v6 = vec3(v6_immutable).toVar();
	const v5 = vec3(v5_immutable).toVar();
	const v4 = vec3(v4_immutable).toVar();
	const v3 = vec3(v3_immutable).toVar();
	const v2 = vec3(v2_immutable).toVar();
	const v1 = vec3(v1_immutable).toVar();
	return mxTrilerpValue(vec3(v0_immutable).toVar(), v1, v2, v3, v4, v5, v6, v7, s, t, r);
}, {
	v0: "vec3",
	v1: "vec3",
	v2: "vec3",
	v3: "vec3",
	v4: "vec3",
	v5: "vec3",
	v6: "vec3",
	v7: "vec3",
	s: "float",
	t: "float",
	r: "float",
	return: "vec3"
})]);
var mx_gradient_float = /*@__PURE__*/ overloadingFn([/* @__PURE__ */ Fn(([hash_immutable, x_immutable, y_immutable]) => {
	const y = float(y_immutable).toVar();
	const x = float(x_immutable).toVar();
	const h = uint(uint(hash_immutable).toVar().bitAnd(uint(7))).toVar();
	const u = float(mx_select(h.lessThan(uint(4)), x, y)).toVar();
	const v = float(mul(2, mx_select(h.lessThan(uint(4)), y, x))).toVar();
	return mx_negate_if(u, bool(h.bitAnd(uint(1)))).add(mx_negate_if(v, bool(h.bitAnd(uint(2)))));
}, {
	hash: "uint",
	x: "float",
	y: "float",
	return: "float"
}), /* @__PURE__ */ Fn(([hash_immutable, x_immutable, y_immutable, z_immutable]) => {
	const z = float(z_immutable).toVar();
	const y = float(y_immutable).toVar();
	const x = float(x_immutable).toVar();
	const h = uint(uint(hash_immutable).toVar().bitAnd(uint(15))).toVar();
	const u = float(mx_select(h.lessThan(uint(8)), x, y)).toVar();
	const v = float(mx_select(h.lessThan(uint(4)), y, mx_select(h.equal(uint(12)).or(h.equal(uint(14))), x, z))).toVar();
	return mx_negate_if(u, bool(h.bitAnd(uint(1)))).add(mx_negate_if(v, bool(h.bitAnd(uint(2)))));
}, {
	hash: "uint",
	x: "float",
	y: "float",
	z: "float",
	return: "float"
})]);
var mx_gradient_vec3 = /*@__PURE__*/ overloadingFn([/* @__PURE__ */ Fn(([hash_immutable, x_immutable, y_immutable]) => {
	const y = float(y_immutable).toVar();
	const x = float(x_immutable).toVar();
	const hash = uvec3(hash_immutable).toVar();
	return vec3(mx_gradient_float(hash.x, x, y), mx_gradient_float(hash.y, x, y), mx_gradient_float(hash.z, x, y));
}, {
	hash: "uvec3",
	x: "float",
	y: "float",
	return: "vec3"
}), /* @__PURE__ */ Fn(([hash_immutable, x_immutable, y_immutable, z_immutable]) => {
	const z = float(z_immutable).toVar();
	const y = float(y_immutable).toVar();
	const x = float(x_immutable).toVar();
	const hash = uvec3(hash_immutable).toVar();
	return vec3(mx_gradient_float(hash.x, x, y, z), mx_gradient_float(hash.y, x, y, z), mx_gradient_float(hash.z, x, y, z));
}, {
	hash: "uvec3",
	x: "float",
	y: "float",
	z: "float",
	return: "vec3"
})]);
var mx_gradient_scale2d_0 = /*@__PURE__*/ Fn(([v_immutable]) => {
	return mul(.6616, float(v_immutable).toVar());
}, {
	v: "float",
	return: "float"
});
var mx_gradient_scale3d_0 = /*@__PURE__*/ Fn(([v_immutable]) => {
	return mul(.982, float(v_immutable).toVar());
}, {
	v: "float",
	return: "float"
});
var mx_gradient_scale2d = /*@__PURE__*/ overloadingFn([mx_gradient_scale2d_0, /* @__PURE__ */ Fn(([v_immutable]) => {
	return mul(.6616, vec3(v_immutable).toVar());
}, {
	v: "vec3",
	return: "vec3"
})]);
var mx_gradient_scale3d = /*@__PURE__*/ overloadingFn([mx_gradient_scale3d_0, /* @__PURE__ */ Fn(([v_immutable]) => {
	return mul(.982, vec3(v_immutable).toVar());
}, {
	v: "vec3",
	return: "vec3"
})]);
var mx_rotl32 = /*@__PURE__*/ Fn(([x_immutable, k_immutable]) => {
	const k = int(k_immutable).toVar();
	const x = uint(x_immutable).toVar();
	return x.shiftLeft(k).bitOr(x.shiftRight(int(32).sub(k)));
}, {
	x: "uint",
	k: "int",
	return: "uint"
});
var mx_bjmix = /*@__PURE__*/ Fn(([a, b, c]) => {
	a = uint(a).toVar();
	b = uint(b).toVar();
	c = uint(c).toVar();
	a.subAssign(c);
	a.bitXorAssign(mx_rotl32(c, int(4)));
	c.addAssign(b);
	b.subAssign(a);
	b.bitXorAssign(mx_rotl32(a, int(6)));
	a.addAssign(c);
	c.subAssign(b);
	c.bitXorAssign(mx_rotl32(b, int(8)));
	b.addAssign(a);
	a.subAssign(c);
	a.bitXorAssign(mx_rotl32(c, int(16)));
	c.addAssign(b);
	b.subAssign(a);
	b.bitXorAssign(mx_rotl32(a, int(19)));
	a.addAssign(c);
	c.subAssign(b);
	c.bitXorAssign(mx_rotl32(b, int(4)));
	b.addAssign(a);
	return uvec3(a, b, c);
}, {
	a: "uint",
	b: "uint",
	c: "uint",
	return: "uvec3"
});
var mx_bjfinal = /*@__PURE__*/ Fn(([a_immutable, b_immutable, c_immutable]) => {
	const c = uint(c_immutable).toVar();
	const b = uint(b_immutable).toVar();
	const a = uint(a_immutable).toVar();
	c.bitXorAssign(b);
	c.subAssign(mx_rotl32(b, int(14)));
	a.bitXorAssign(c);
	a.subAssign(mx_rotl32(c, int(11)));
	b.bitXorAssign(a);
	b.subAssign(mx_rotl32(a, int(25)));
	c.bitXorAssign(b);
	c.subAssign(mx_rotl32(b, int(16)));
	a.bitXorAssign(c);
	a.subAssign(mx_rotl32(c, int(4)));
	b.bitXorAssign(a);
	b.subAssign(mx_rotl32(a, int(14)));
	c.bitXorAssign(b);
	c.subAssign(mx_rotl32(b, int(24)));
	return c;
}, {
	a: "uint",
	b: "uint",
	c: "uint",
	return: "uint"
});
var mx_bits_to_01 = /*@__PURE__*/ Fn(([bits_immutable]) => {
	return float(uint(bits_immutable).toVar()).div(float(uint(0xffffffff)));
}, {
	bits: "uint",
	return: "float"
});
var mx_fade = /*@__PURE__*/ Fn(([t_immutable]) => {
	const t = float(t_immutable).toVar();
	return t.mul(t).mul(t).mul(t.mul(t.mul(6).sub(15)).add(10));
}, {
	t: "float",
	return: "float"
});
var mx_hash_int = /*@__PURE__*/ overloadingFn([
	/* @__PURE__ */ Fn(([x_immutable]) => {
		const x = int(x_immutable).toVar();
		const len = uint(uint(1)).toVar();
		const seed = uint(uint(0xdeadbeef).add(len.shiftLeft(uint(2))).add(uint(13))).toVar();
		return mx_bjfinal(seed.add(uint(x)), seed, seed);
	}, {
		x: "int",
		return: "uint"
	}),
	/* @__PURE__ */ Fn(([x_immutable, y_immutable]) => {
		const y = int(y_immutable).toVar();
		const x = int(x_immutable).toVar();
		const len = uint(uint(2)).toVar();
		const a = uint().toVar(), b = uint().toVar(), c = uint().toVar();
		a.assign(b.assign(c.assign(uint(0xdeadbeef).add(len.shiftLeft(uint(2))).add(uint(13)))));
		a.addAssign(uint(x));
		b.addAssign(uint(y));
		return mx_bjfinal(a, b, c);
	}, {
		x: "int",
		y: "int",
		return: "uint"
	}),
	/* @__PURE__ */ Fn(([x_immutable, y_immutable, z_immutable]) => {
		const z = int(z_immutable).toVar();
		const y = int(y_immutable).toVar();
		const x = int(x_immutable).toVar();
		const len = uint(uint(3)).toVar();
		const a = uint().toVar(), b = uint().toVar(), c = uint().toVar();
		a.assign(b.assign(c.assign(uint(0xdeadbeef).add(len.shiftLeft(uint(2))).add(uint(13)))));
		a.addAssign(uint(x));
		b.addAssign(uint(y));
		c.addAssign(uint(z));
		return mx_bjfinal(a, b, c);
	}, {
		x: "int",
		y: "int",
		z: "int",
		return: "uint"
	}),
	/* @__PURE__ */ Fn(([x_immutable, y_immutable, z_immutable, xx_immutable]) => {
		const xx = int(xx_immutable).toVar();
		const z = int(z_immutable).toVar();
		const y = int(y_immutable).toVar();
		const x = int(x_immutable).toVar();
		const len = uint(uint(4)).toVar();
		const a = uint().toVar(), b = uint().toVar(), c = uint().toVar();
		a.assign(b.assign(c.assign(uint(0xdeadbeef).add(len.shiftLeft(uint(2))).add(uint(13)))));
		a.addAssign(uint(x));
		b.addAssign(uint(y));
		c.addAssign(uint(z));
		const mixed = uvec3(mx_bjmix(a, b, c)).toVar();
		a.assign(mixed.x);
		b.assign(mixed.y);
		c.assign(mixed.z);
		a.addAssign(uint(xx));
		return mx_bjfinal(a, b, c);
	}, {
		x: "int",
		y: "int",
		z: "int",
		xx: "int",
		return: "uint"
	}),
	/* @__PURE__ */ Fn(([x_immutable, y_immutable, z_immutable, xx_immutable, yy_immutable]) => {
		const yy = int(yy_immutable).toVar();
		const xx = int(xx_immutable).toVar();
		const z = int(z_immutable).toVar();
		const y = int(y_immutable).toVar();
		const x = int(x_immutable).toVar();
		const len = uint(uint(5)).toVar();
		const a = uint().toVar(), b = uint().toVar(), c = uint().toVar();
		a.assign(b.assign(c.assign(uint(0xdeadbeef).add(len.shiftLeft(uint(2))).add(uint(13)))));
		a.addAssign(uint(x));
		b.addAssign(uint(y));
		c.addAssign(uint(z));
		const mixed = uvec3(mx_bjmix(a, b, c)).toVar();
		a.assign(mixed.x);
		b.assign(mixed.y);
		c.assign(mixed.z);
		a.addAssign(uint(xx));
		b.addAssign(uint(yy));
		return mx_bjfinal(a, b, c);
	}, {
		x: "int",
		y: "int",
		z: "int",
		xx: "int",
		yy: "int",
		return: "uint"
	})
]);
var mx_hash_vec3 = /*@__PURE__*/ overloadingFn([/* @__PURE__ */ Fn(([x_immutable, y_immutable]) => {
	const y = int(y_immutable).toVar();
	const h = uint(mx_hash_int(int(x_immutable).toVar(), y)).toVar();
	const result = uvec3().toVar();
	result.x.assign(h.bitAnd(int(255)));
	result.y.assign(h.shiftRight(int(8)).bitAnd(int(255)));
	result.z.assign(h.shiftRight(int(16)).bitAnd(int(255)));
	return result;
}, {
	x: "int",
	y: "int",
	return: "uvec3"
}), /* @__PURE__ */ Fn(([x_immutable, y_immutable, z_immutable]) => {
	const z = int(z_immutable).toVar();
	const y = int(y_immutable).toVar();
	const h = uint(mx_hash_int(int(x_immutable).toVar(), y, z)).toVar();
	const result = uvec3().toVar();
	result.x.assign(h.bitAnd(int(255)));
	result.y.assign(h.shiftRight(int(8)).bitAnd(int(255)));
	result.z.assign(h.shiftRight(int(16)).bitAnd(int(255)));
	return result;
}, {
	x: "int",
	y: "int",
	z: "int",
	return: "uvec3"
})]);
var mx_perlin_noise_float = /*@__PURE__*/ overloadingFn([/* @__PURE__ */ Fn(([p_immutable]) => {
	const p = vec2(p_immutable).toVar();
	const X = int().toVar(), Y = int().toVar();
	const fx = float(mx_floorfrac(p.x, X)).toVar();
	const fy = float(mx_floorfrac(p.y, Y)).toVar();
	const u = float(mx_fade(fx)).toVar();
	const v = float(mx_fade(fy)).toVar();
	return mx_gradient_scale2d(float(mx_bilerp(mx_gradient_float(mx_hash_int(X, Y), fx, fy), mx_gradient_float(mx_hash_int(X.add(int(1)), Y), fx.sub(1), fy), mx_gradient_float(mx_hash_int(X, Y.add(int(1))), fx, fy.sub(1)), mx_gradient_float(mx_hash_int(X.add(int(1)), Y.add(int(1))), fx.sub(1), fy.sub(1)), u, v)).toVar());
}, {
	p: "vec2",
	return: "float"
}), /* @__PURE__ */ Fn(([p_immutable]) => {
	const p = vec3(p_immutable).toVar();
	const X = int().toVar(), Y = int().toVar(), Z = int().toVar();
	const fx = float(mx_floorfrac(p.x, X)).toVar();
	const fy = float(mx_floorfrac(p.y, Y)).toVar();
	const fz = float(mx_floorfrac(p.z, Z)).toVar();
	const u = float(mx_fade(fx)).toVar();
	const v = float(mx_fade(fy)).toVar();
	const w = float(mx_fade(fz)).toVar();
	return mx_gradient_scale3d(float(mx_trilerp(mx_gradient_float(mx_hash_int(X, Y, Z), fx, fy, fz), mx_gradient_float(mx_hash_int(X.add(int(1)), Y, Z), fx.sub(1), fy, fz), mx_gradient_float(mx_hash_int(X, Y.add(int(1)), Z), fx, fy.sub(1), fz), mx_gradient_float(mx_hash_int(X.add(int(1)), Y.add(int(1)), Z), fx.sub(1), fy.sub(1), fz), mx_gradient_float(mx_hash_int(X, Y, Z.add(int(1))), fx, fy, fz.sub(1)), mx_gradient_float(mx_hash_int(X.add(int(1)), Y, Z.add(int(1))), fx.sub(1), fy, fz.sub(1)), mx_gradient_float(mx_hash_int(X, Y.add(int(1)), Z.add(int(1))), fx, fy.sub(1), fz.sub(1)), mx_gradient_float(mx_hash_int(X.add(int(1)), Y.add(int(1)), Z.add(int(1))), fx.sub(1), fy.sub(1), fz.sub(1)), u, v, w)).toVar());
}, {
	p: "vec3",
	return: "float"
})]);
var mx_perlin_noise_vec3 = /*@__PURE__*/ overloadingFn([/* @__PURE__ */ Fn(([p_immutable]) => {
	const p = vec2(p_immutable).toVar();
	const X = int().toVar(), Y = int().toVar();
	const fx = float(mx_floorfrac(p.x, X)).toVar();
	const fy = float(mx_floorfrac(p.y, Y)).toVar();
	const u = float(mx_fade(fx)).toVar();
	const v = float(mx_fade(fy)).toVar();
	return mx_gradient_scale2d(vec3(mx_bilerp(mx_gradient_vec3(mx_hash_vec3(X, Y), fx, fy), mx_gradient_vec3(mx_hash_vec3(X.add(int(1)), Y), fx.sub(1), fy), mx_gradient_vec3(mx_hash_vec3(X, Y.add(int(1))), fx, fy.sub(1)), mx_gradient_vec3(mx_hash_vec3(X.add(int(1)), Y.add(int(1))), fx.sub(1), fy.sub(1)), u, v)).toVar());
}, {
	p: "vec2",
	return: "vec3"
}), /* @__PURE__ */ Fn(([p_immutable]) => {
	const p = vec3(p_immutable).toVar();
	const X = int().toVar(), Y = int().toVar(), Z = int().toVar();
	const fx = float(mx_floorfrac(p.x, X)).toVar();
	const fy = float(mx_floorfrac(p.y, Y)).toVar();
	const fz = float(mx_floorfrac(p.z, Z)).toVar();
	const u = float(mx_fade(fx)).toVar();
	const v = float(mx_fade(fy)).toVar();
	const w = float(mx_fade(fz)).toVar();
	return mx_gradient_scale3d(vec3(mx_trilerp(mx_gradient_vec3(mx_hash_vec3(X, Y, Z), fx, fy, fz), mx_gradient_vec3(mx_hash_vec3(X.add(int(1)), Y, Z), fx.sub(1), fy, fz), mx_gradient_vec3(mx_hash_vec3(X, Y.add(int(1)), Z), fx, fy.sub(1), fz), mx_gradient_vec3(mx_hash_vec3(X.add(int(1)), Y.add(int(1)), Z), fx.sub(1), fy.sub(1), fz), mx_gradient_vec3(mx_hash_vec3(X, Y, Z.add(int(1))), fx, fy, fz.sub(1)), mx_gradient_vec3(mx_hash_vec3(X.add(int(1)), Y, Z.add(int(1))), fx.sub(1), fy, fz.sub(1)), mx_gradient_vec3(mx_hash_vec3(X, Y.add(int(1)), Z.add(int(1))), fx, fy.sub(1), fz.sub(1)), mx_gradient_vec3(mx_hash_vec3(X.add(int(1)), Y.add(int(1)), Z.add(int(1))), fx.sub(1), fy.sub(1), fz.sub(1)), u, v, w)).toVar());
}, {
	p: "vec3",
	return: "vec3"
})]);
var mx_cell_noise_float$1 = /*@__PURE__*/ overloadingFn([
	/* @__PURE__ */ Fn(([p_immutable]) => {
		return mx_bits_to_01(mx_hash_int(int(mx_floor(float(p_immutable).toVar())).toVar()));
	}, {
		p: "float",
		return: "float"
	}),
	/* @__PURE__ */ Fn(([p_immutable]) => {
		const p = vec2(p_immutable).toVar();
		return mx_bits_to_01(mx_hash_int(int(mx_floor(p.x)).toVar(), int(mx_floor(p.y)).toVar()));
	}, {
		p: "vec2",
		return: "float"
	}),
	/* @__PURE__ */ Fn(([p_immutable]) => {
		const p = vec3(p_immutable).toVar();
		return mx_bits_to_01(mx_hash_int(int(mx_floor(p.x)).toVar(), int(mx_floor(p.y)).toVar(), int(mx_floor(p.z)).toVar()));
	}, {
		p: "vec3",
		return: "float"
	}),
	/* @__PURE__ */ Fn(([p_immutable]) => {
		const p = vec4(p_immutable).toVar();
		return mx_bits_to_01(mx_hash_int(int(mx_floor(p.x)).toVar(), int(mx_floor(p.y)).toVar(), int(mx_floor(p.z)).toVar(), int(mx_floor(p.w)).toVar()));
	}, {
		p: "vec4",
		return: "float"
	})
]);
var mx_cell_noise_vec3$1 = /*@__PURE__*/ overloadingFn([
	/* @__PURE__ */ Fn(([p_immutable]) => {
		const ix = int(mx_floor(float(p_immutable).toVar())).toVar();
		return vec3(mx_bits_to_01(mx_hash_int(ix, int(0))), mx_bits_to_01(mx_hash_int(ix, int(1))), mx_bits_to_01(mx_hash_int(ix, int(2))));
	}, {
		p: "float",
		return: "vec3"
	}),
	/* @__PURE__ */ Fn(([p_immutable]) => {
		const p = vec2(p_immutable).toVar();
		const ix = int(mx_floor(p.x)).toVar();
		const iy = int(mx_floor(p.y)).toVar();
		return vec3(mx_bits_to_01(mx_hash_int(ix, iy, int(0))), mx_bits_to_01(mx_hash_int(ix, iy, int(1))), mx_bits_to_01(mx_hash_int(ix, iy, int(2))));
	}, {
		p: "vec2",
		return: "vec3"
	}),
	/* @__PURE__ */ Fn(([positionInput]) => {
		const position = vec3(positionInput).toVar();
		const ix = int(floor(position.x)).toVar();
		const iy = int(floor(position.y)).toVar();
		const iz = int(floor(position.z)).toVar();
		const seed = uint(0xdeadbf0c).toVar();
		const a = uint().toVar(), b = uint().toVar(), c = uint().toVar();
		a.assign(b.assign(c.assign(seed)));
		a.addAssign(uint(ix));
		b.addAssign(uint(iy));
		c.addAssign(uint(iz));
		const mixed = uvec3(mx_bjmix(a, b, c)).toVar();
		const hash0 = mx_bjfinal(mixed.x, mixed.y, mixed.z);
		const hash1 = mx_bjfinal(add(mixed.x, uint(1)), mixed.y, mixed.z);
		const hash2 = mx_bjfinal(add(mixed.x, uint(2)), mixed.y, mixed.z);
		return vec3(mx_bits_to_01(hash0), mx_bits_to_01(hash1), mx_bits_to_01(hash2));
	}, {
		p: "vec3",
		return: "vec3"
	}),
	/* @__PURE__ */ Fn(([p_immutable]) => {
		const p = vec4(p_immutable).toVar();
		const ix = int(mx_floor(p.x)).toVar();
		const iy = int(mx_floor(p.y)).toVar();
		const iz = int(mx_floor(p.z)).toVar();
		const iw = int(mx_floor(p.w)).toVar();
		const seed = uint(0xdeadbf10).toVar();
		const a = uint().toVar(), b = uint().toVar(), c = uint().toVar();
		a.assign(b.assign(c.assign(seed)));
		a.addAssign(uint(ix));
		b.addAssign(uint(iy));
		c.addAssign(uint(iz));
		const mixed = uvec3(mx_bjmix(a, b, c)).toVar();
		a.assign(mixed.x);
		b.assign(mixed.y);
		c.assign(mixed.z);
		a.addAssign(uint(iw));
		return vec3(mx_bits_to_01(mx_bjfinal(a, b, c)), mx_bits_to_01(mx_bjfinal(a, add(b, uint(1)), c)), mx_bits_to_01(mx_bjfinal(a, add(b, uint(2)), c)));
	}, {
		p: "vec4",
		return: "vec3"
	})
]);
var mx_cell_noise_vec3_3d = /*@__PURE__*/ Fn(([positionInput]) => {
	const position = vec3(positionInput).toVar();
	const ix = int(floor(position.x)).toVar();
	const iy = int(floor(position.y)).toVar();
	const iz = int(floor(position.z)).toVar();
	const seed = uint(0xdeadbf0c).toVar();
	const a = uint().toVar(), b = uint().toVar(), c = uint().toVar();
	a.assign(b.assign(c.assign(seed)));
	a.addAssign(uint(ix));
	b.addAssign(uint(iy));
	c.addAssign(uint(iz));
	const mixed = uvec3(mx_bjmix(a, b, c)).toVar();
	const hash0 = mx_bjfinal(mixed.x, mixed.y, mixed.z);
	const hash1 = mx_bjfinal(add(mixed.x, uint(1)), mixed.y, mixed.z);
	const hash2 = mx_bjfinal(add(mixed.x, uint(2)), mixed.y, mixed.z);
	return vec3(mx_bits_to_01(hash0), mx_bits_to_01(hash1), mx_bits_to_01(hash2));
}, {
	position: "vec3",
	return: "vec3"
});
var mx_fractal_noise_float_2d$1 = /*@__PURE__*/ Fn(([p_immutable, octaves_immutable, lacunarity_immutable, diminish_immutable]) => {
	const diminish = float(diminish_immutable).toVar();
	const lacunarity = float(lacunarity_immutable).toVar();
	const octaves = int(octaves_immutable).toVar();
	const p = vec2(p_immutable).toVar();
	const result = float(0).toVar();
	const amplitude = float(1).toVar();
	Loop(octaves, () => {
		result.addAssign(amplitude.mul(mx_perlin_noise_float(p)));
		amplitude.mulAssign(diminish);
		p.mulAssign(lacunarity);
	});
	return result;
}, {
	p: "vec2",
	octaves: "int",
	lacunarity: "float",
	diminish: "float",
	return: "float"
});
var mx_fractal_noise_float$1 = /*@__PURE__*/ Fn(([p_immutable, octaves_immutable, lacunarity_immutable, diminish_immutable]) => {
	const diminish = float(diminish_immutable).toVar();
	const lacunarity = float(lacunarity_immutable).toVar();
	const octaves = int(octaves_immutable).toVar();
	const p = vec3(p_immutable).toVar();
	const result = float(0).toVar();
	const amplitude = float(1).toVar();
	Loop(octaves, () => {
		result.addAssign(amplitude.mul(mx_perlin_noise_float(p)));
		amplitude.mulAssign(diminish);
		p.mulAssign(lacunarity);
	});
	return result;
}, {
	p: "vec3",
	octaves: "int",
	lacunarity: "float",
	diminish: "float",
	return: "float"
});
var mx_fractal_noise_vec3$1 = /*@__PURE__*/ Fn(([p_immutable, octaves_immutable, lacunarity_immutable, diminish_immutable]) => {
	const diminish = float(diminish_immutable).toVar();
	const lacunarity = float(lacunarity_immutable).toVar();
	const octaves = int(octaves_immutable).toVar();
	const p = vec3(p_immutable).toVar();
	const result = vec3(0).toVar();
	const amplitude = float(1).toVar();
	Loop(octaves, () => {
		result.addAssign(amplitude.mul(mx_perlin_noise_vec3(p)));
		amplitude.mulAssign(diminish);
		p.mulAssign(lacunarity);
	});
	return result;
}, {
	p: "vec3",
	octaves: "int",
	lacunarity: "float",
	diminish: "float",
	return: "vec3"
});
var mx_fractal_noise_vec2$1 = /*@__PURE__*/ Fn(([p_immutable, octaves_immutable, lacunarity_immutable, diminish_immutable]) => {
	const diminish = float(diminish_immutable).toVar();
	const lacunarity = float(lacunarity_immutable).toVar();
	const octaves = int(octaves_immutable).toVar();
	const p = vec3(p_immutable).toVar();
	return vec2(mx_fractal_noise_float$1(p, octaves, lacunarity, diminish), mx_fractal_noise_float$1(p.add(vec3(int(19), int(193), int(17))), octaves, lacunarity, diminish));
}, {
	p: "vec3",
	octaves: "int",
	lacunarity: "float",
	diminish: "float",
	return: "vec2"
});
var mx_fractal_noise_vec4$1 = /*@__PURE__*/ Fn(([p_immutable, octaves_immutable, lacunarity_immutable, diminish_immutable]) => {
	const diminish = float(diminish_immutable).toVar();
	const lacunarity = float(lacunarity_immutable).toVar();
	const octaves = int(octaves_immutable).toVar();
	const p = vec3(p_immutable).toVar();
	return vec4(vec3(mx_fractal_noise_vec3$1(p, octaves, lacunarity, diminish)).toVar(), float(mx_fractal_noise_float$1(p.add(vec3(int(19), int(193), int(17))), octaves, lacunarity, diminish)).toVar());
}, {
	p: "vec3",
	octaves: "int",
	lacunarity: "float",
	diminish: "float",
	return: "vec4"
});
var mx_worley_distance = /*@__PURE__*/ overloadingFn([/* @__PURE__ */ Fn(([p_immutable, x_immutable, y_immutable, xoff_immutable, yoff_immutable, jitter_immutable, metric_immutable]) => {
	const metric = int(metric_immutable).toVar();
	const jitter = float(jitter_immutable).toVar();
	const yoff = int(yoff_immutable).toVar();
	const xoff = int(xoff_immutable).toVar();
	const y = int(y_immutable).toVar();
	const x = int(x_immutable).toVar();
	const p = vec2(p_immutable).toVar();
	const tmp = vec3(mx_cell_noise_vec3$1(vec2(x.add(xoff), y.add(yoff)))).toVar();
	const off = vec2(tmp.x, tmp.y).toVar();
	off.subAssign(.5);
	off.mulAssign(jitter);
	off.addAssign(.5);
	const diff = vec2(vec2(vec2(float(x), float(y)).add(off)).toVar().sub(p)).toVar();
	If(metric.equal(int(2)), () => {
		return abs(diff.x).add(abs(diff.y));
	});
	If(metric.equal(int(3)), () => {
		return max(abs(diff.x), abs(diff.y));
	});
	return dot(diff, diff);
}, {
	p: "vec2",
	x: "int",
	y: "int",
	xoff: "int",
	yoff: "int",
	jitter: "float",
	metric: "int",
	return: "float"
}), /* @__PURE__ */ Fn(([p_immutable, x_immutable, y_immutable, z_immutable, xoff_immutable, yoff_immutable, zoff_immutable, jitter_immutable, metric_immutable]) => {
	const metric = int(metric_immutable).toVar();
	const jitter = float(jitter_immutable).toVar();
	const zoff = int(zoff_immutable).toVar();
	const yoff = int(yoff_immutable).toVar();
	const xoff = int(xoff_immutable).toVar();
	const z = int(z_immutable).toVar();
	const y = int(y_immutable).toVar();
	const x = int(x_immutable).toVar();
	const p = vec3(p_immutable).toVar();
	const off = vec3(mx_cell_noise_vec3_3d(vec3(x.add(xoff), y.add(yoff), z.add(zoff)))).toVar();
	off.subAssign(.5);
	off.mulAssign(jitter);
	off.addAssign(.5);
	const diff = vec3(vec3(vec3(float(x), float(y), float(z)).add(off)).toVar().sub(p)).toVar();
	If(metric.equal(int(2)), () => {
		return abs(diff.x).add(abs(diff.y)).add(abs(diff.z));
	});
	If(metric.equal(int(3)), () => {
		return max(abs(diff.x), abs(diff.y), abs(diff.z));
	});
	return dot(diff, diff);
}, {
	p: "vec3",
	x: "int",
	y: "int",
	z: "int",
	xoff: "int",
	yoff: "int",
	zoff: "int",
	jitter: "float",
	metric: "int",
	return: "float"
})]);
var mx_perlin_noise_float_scaled = (texcoord, amplitude = 1, pivot = 0) => mx_perlin_noise_float(texcoord).mul(amplitude).add(pivot);
var mx_worley_noise_float_3d$1 = /*@__PURE__*/ Fn(([positionInput, jitterInput, styleInput]) => {
	const position = vec3(positionInput).toVar();
	const jitter = float(jitterInput).toVar();
	const style = int(styleInput).toVar();
	const X = int().toVar(), Y = int().toVar(), Z = int().toVar();
	const localpos = vec3(mx_floorfrac(position.x, X), mx_floorfrac(position.y, Y), mx_floorfrac(position.z, Z)).toVar();
	const sqdist = float(1e6).toVar();
	const minpos = vec3(0, 0, 0).toVar();
	Loop({
		start: -1,
		end: int(1),
		name: "x",
		condition: "<="
	}, ({ x }) => {
		Loop({
			start: -1,
			end: int(1),
			name: "y",
			condition: "<="
		}, ({ y }) => {
			Loop({
				start: -1,
				end: int(1),
				name: "z",
				condition: "<="
			}, ({ z }) => {
				const dist = float(mx_worley_distance(localpos, x, y, z, X, Y, Z, jitter, int(0))).toVar();
				const off = vec3(mx_cell_noise_vec3_3d(vec3(X.add(x), Y.add(y), Z.add(z)))).toVar();
				off.subAssign(.5);
				off.mulAssign(jitter);
				off.addAssign(.5);
				const cellpos = vec3(vec3(float(x), float(y), float(z)).add(off).sub(localpos)).toVar();
				If(dist.lessThan(sqdist), () => {
					sqdist.assign(dist);
					minpos.assign(cellpos);
				});
			});
		});
	});
	If(style.equal(int(1)), () => {
		sqdist.assign(mx_cell_noise_float$1(minpos.add(position)));
	}).Else(() => {
		sqdist.assign(sqrt(sqdist));
	});
	return sqdist;
}, {
	position: "vec3",
	jitter: "float",
	style: "int",
	return: "float"
});
var mx_worley_noise_float_2d$1 = /*@__PURE__*/ Fn(([texcoordInput, jitterInput, styleInput]) => {
	const texcoord = vec2(texcoordInput).toVar();
	const jitter = float(jitterInput).toVar();
	const style = int(styleInput).toVar();
	const floorPos = floor(texcoord).toVar();
	const localpos = vec2(fract(texcoord.x), fract(texcoord.y)).toVar();
	const sqdist = float(1e6).toVar();
	const minpos = vec2(0, 0).toVar();
	Loop({
		start: -1,
		end: int(1),
		name: "x",
		condition: "<="
	}, ({ x }) => {
		Loop({
			start: -1,
			end: int(1),
			name: "y",
			condition: "<="
		}, ({ y }) => {
			const cell = vec2(float(x), float(y)).toVar();
			const seed = vec2(cell.x.add(floorPos.x), cell.y.add(floorPos.y)).toVar();
			const off = vec2(mx_cell_noise_float$1(vec3(seed.x, seed.y, 0)), mx_cell_noise_float$1(vec3(seed.x, seed.y, 1))).toVar();
			off.subAssign(.5);
			off.mulAssign(jitter);
			off.addAssign(.5);
			const cellpos = vec2(cell.add(off).sub(localpos)).toVar();
			const dist = dot(cellpos, cellpos).toVar();
			If(dist.lessThan(sqdist), () => {
				sqdist.assign(dist);
				minpos.assign(cellpos);
			});
		});
	});
	If(style.equal(int(1)), () => {
		sqdist.assign(mx_cell_noise_float$1(minpos.add(texcoord)));
	}).Else(() => {
		sqdist.assign(sqrt(sqdist));
	});
	return sqdist;
}, {
	texcoord: "vec2",
	jitter: "float",
	style: "int",
	return: "float"
});
var mx_worley_noise_vec2_0 = /*@__PURE__*/ Fn(([p_immutable, jitter_immutable, metric_immutable]) => {
	const metric = int(metric_immutable).toVar();
	const jitter = float(jitter_immutable).toVar();
	const p = vec2(p_immutable).toVar();
	const X = int().toVar(), Y = int().toVar();
	const localpos = vec2(mx_floorfrac(p.x, X), mx_floorfrac(p.y, Y)).toVar();
	const sqdist = vec2(1e6, 1e6).toVar();
	Loop({
		start: -1,
		end: int(1),
		name: "x",
		condition: "<="
	}, ({ x }) => {
		Loop({
			start: -1,
			end: int(1),
			name: "y",
			condition: "<="
		}, ({ y }) => {
			const dist = float(mx_worley_distance(localpos, x, y, X, Y, jitter, metric)).toVar();
			If(dist.lessThan(sqdist.x), () => {
				sqdist.y.assign(sqdist.x);
				sqdist.x.assign(dist);
			}).ElseIf(dist.lessThan(sqdist.y), () => {
				sqdist.y.assign(dist);
			});
		});
	});
	If(metric.equal(int(0)), () => {
		sqdist.assign(sqrt(sqdist));
	});
	return sqdist;
}, {
	p: "vec2",
	jitter: "float",
	metric: "int",
	return: "vec2"
});
var mx_worley_noise_vec3_0 = /*@__PURE__*/ Fn(([p_immutable, jitter_immutable, metric_immutable]) => {
	const metric = int(metric_immutable).toVar();
	const jitter = float(jitter_immutable).toVar();
	const p = vec2(p_immutable).toVar();
	const X = int().toVar(), Y = int().toVar();
	const localpos = vec2(mx_floorfrac(p.x, X), mx_floorfrac(p.y, Y)).toVar();
	const sqdist = vec3(1e6, 1e6, 1e6).toVar();
	Loop({
		start: -1,
		end: int(1),
		name: "x",
		condition: "<="
	}, ({ x }) => {
		Loop({
			start: -1,
			end: int(1),
			name: "y",
			condition: "<="
		}, ({ y }) => {
			const dist = float(mx_worley_distance(localpos, x, y, X, Y, jitter, metric)).toVar();
			If(dist.lessThan(sqdist.x), () => {
				sqdist.z.assign(sqdist.y);
				sqdist.y.assign(sqdist.x);
				sqdist.x.assign(dist);
			}).ElseIf(dist.lessThan(sqdist.y), () => {
				sqdist.z.assign(sqdist.y);
				sqdist.y.assign(dist);
			}).ElseIf(dist.lessThan(sqdist.z), () => {
				sqdist.z.assign(dist);
			});
		});
	});
	If(metric.equal(int(0)), () => {
		sqdist.assign(sqrt(sqdist));
	});
	return sqdist;
}, {
	p: "vec2",
	jitter: "float",
	metric: "int",
	return: "vec3"
});
var mx_worley_noise_vec2$1 = /*@__PURE__*/ overloadingFn([mx_worley_noise_vec2_0, /* @__PURE__ */ Fn(([p_immutable, jitter_immutable, metric_immutable]) => {
	const metric = int(metric_immutable).toVar();
	const jitter = float(jitter_immutable).toVar();
	const p = vec3(p_immutable).toVar();
	const X = int().toVar(), Y = int().toVar(), Z = int().toVar();
	const localpos = vec3(mx_floorfrac(p.x, X), mx_floorfrac(p.y, Y), mx_floorfrac(p.z, Z)).toVar();
	const sqdist = vec2(1e6, 1e6).toVar();
	Loop({
		start: -1,
		end: int(1),
		name: "x",
		condition: "<="
	}, ({ x }) => {
		Loop({
			start: -1,
			end: int(1),
			name: "y",
			condition: "<="
		}, ({ y }) => {
			Loop({
				start: -1,
				end: int(1),
				name: "z",
				condition: "<="
			}, ({ z }) => {
				const dist = float(mx_worley_distance(localpos, x, y, z, X, Y, Z, jitter, metric)).toVar();
				If(dist.lessThan(sqdist.x), () => {
					sqdist.y.assign(sqdist.x);
					sqdist.x.assign(dist);
				}).ElseIf(dist.lessThan(sqdist.y), () => {
					sqdist.y.assign(dist);
				});
			});
		});
	});
	If(metric.equal(int(0)), () => {
		sqdist.assign(sqrt(sqdist));
	});
	return sqdist;
}, {
	p: "vec3",
	jitter: "float",
	metric: "int",
	return: "vec2"
})]);
var mx_worley_noise_vec3$1 = /*@__PURE__*/ overloadingFn([mx_worley_noise_vec3_0, /* @__PURE__ */ Fn(([p_immutable, jitter_immutable, metric_immutable]) => {
	const metric = int(metric_immutable).toVar();
	const jitter = float(jitter_immutable).toVar();
	const p = vec3(p_immutable).toVar();
	const X = int().toVar(), Y = int().toVar(), Z = int().toVar();
	const localpos = vec3(mx_floorfrac(p.x, X), mx_floorfrac(p.y, Y), mx_floorfrac(p.z, Z)).toVar();
	const sqdist = vec3(1e6, 1e6, 1e6).toVar();
	Loop({
		start: -1,
		end: int(1),
		name: "x",
		condition: "<="
	}, ({ x }) => {
		Loop({
			start: -1,
			end: int(1),
			name: "y",
			condition: "<="
		}, ({ y }) => {
			Loop({
				start: -1,
				end: int(1),
				name: "z",
				condition: "<="
			}, ({ z }) => {
				const dist = float(mx_worley_distance(localpos, x, y, z, X, Y, Z, jitter, metric)).toVar();
				If(dist.lessThan(sqdist.x), () => {
					sqdist.z.assign(sqdist.y);
					sqdist.y.assign(sqdist.x);
					sqdist.x.assign(dist);
				}).ElseIf(dist.lessThan(sqdist.y), () => {
					sqdist.z.assign(sqdist.y);
					sqdist.y.assign(dist);
				}).ElseIf(dist.lessThan(sqdist.z), () => {
					sqdist.z.assign(dist);
				});
			});
		});
	});
	If(metric.equal(int(0)), () => {
		sqdist.assign(sqrt(sqdist));
	});
	return sqdist;
}, {
	p: "vec3",
	jitter: "float",
	metric: "int",
	return: "vec3"
})]);
var mx_worley_noise_vec3_style$1 = /*@__PURE__*/ overloadingFn([/* @__PURE__ */ Fn(([p_immutable, jitter_immutable, style_immutable, metric_immutable]) => {
	const metric = int(metric_immutable).toVar();
	const style = int(style_immutable).toVar();
	const jitter = float(jitter_immutable).toVar();
	const p = vec2(p_immutable).toVar();
	const X = int().toVar(), Y = int().toVar();
	const localpos = vec2(mx_floorfrac(p.x, X), mx_floorfrac(p.y, Y)).toVar();
	const sqdist = float(1e6).toVar();
	const minpos = vec2(0, 0).toVar();
	Loop({
		start: -1,
		end: int(1),
		name: "x",
		condition: "<="
	}, ({ x }) => {
		Loop({
			start: -1,
			end: int(1),
			name: "y",
			condition: "<="
		}, ({ y }) => {
			const dist = float(mx_worley_distance(localpos, x, y, X, Y, jitter, metric)).toVar();
			const tmp = vec3(mx_cell_noise_vec3$1(vec2(X.add(x), Y.add(y)))).toVar();
			const off = vec2(tmp.x, tmp.y).toVar();
			off.subAssign(.5);
			off.mulAssign(jitter);
			off.addAssign(.5);
			const cellpos = vec2(vec2(float(x), float(y)).add(off).sub(localpos)).toVar();
			If(dist.lessThan(sqdist), () => {
				sqdist.assign(dist);
				minpos.assign(cellpos);
			});
		});
	});
	const result = vec3(mx_worley_noise_vec3$1(p, jitter, metric)).toVar();
	If(style.equal(int(1)), () => {
		result.assign(mx_cell_noise_vec3$1(minpos.add(p)));
	});
	return result;
}, {
	p: "vec2",
	jitter: "float",
	style: "int",
	metric: "int",
	return: "vec3"
}), /* @__PURE__ */ Fn(([p_immutable, jitter_immutable, style_immutable, metric_immutable]) => {
	const metric = int(metric_immutable).toVar();
	const style = int(style_immutable).toVar();
	const jitter = float(jitter_immutable).toVar();
	const p = vec3(p_immutable).toVar();
	const X = int().toVar(), Y = int().toVar(), Z = int().toVar();
	const localpos = vec3(mx_floorfrac(p.x, X), mx_floorfrac(p.y, Y), mx_floorfrac(p.z, Z)).toVar();
	const sqdist = float(1e6).toVar();
	const minpos = vec3(0, 0, 0).toVar();
	Loop({
		start: -1,
		end: int(1),
		name: "x",
		condition: "<="
	}, ({ x }) => {
		Loop({
			start: -1,
			end: int(1),
			name: "y",
			condition: "<="
		}, ({ y }) => {
			Loop({
				start: -1,
				end: int(1),
				name: "z",
				condition: "<="
			}, ({ z }) => {
				const dist = float(mx_worley_distance(localpos, x, y, z, X, Y, Z, jitter, metric)).toVar();
				const off = vec3(mx_cell_noise_vec3_3d(vec3(X.add(x), Y.add(y), Z.add(z)))).toVar();
				off.subAssign(.5);
				off.mulAssign(jitter);
				off.addAssign(.5);
				const cellpos = vec3(vec3(float(x), float(y), float(z)).add(off).sub(localpos)).toVar();
				If(dist.lessThan(sqdist), () => {
					sqdist.assign(dist);
					minpos.assign(cellpos);
				});
			});
		});
	});
	const result = vec3(mx_worley_noise_vec3$1(p, jitter, metric)).toVar();
	If(style.equal(int(1)), () => {
		result.assign(mx_cell_noise_vec3_3d(minpos.add(p)));
	});
	return result;
}, {
	p: "vec3",
	jitter: "float",
	style: "int",
	metric: "int",
	return: "vec3"
})]);
var mx_unifiednoise2d$1 = /*@__PURE__*/ Fn(([noiseTypeInput, texcoordInput, freqInput, offsetInput, jitterInput, outminInput, outmaxInput, clampoutputInput, octavesInput, lacunarityInput, diminishInput, styleInput]) => {
	const noiseType = int(noiseTypeInput).toVar();
	const texcoord = vec2(texcoordInput).toVar();
	const freq = vec2(freqInput).toVar();
	const offset = vec2(offsetInput).toVar();
	const jitter = float(jitterInput).toVar();
	const outmin = float(outminInput).toVar();
	const outmax = float(outmaxInput).toVar();
	const clampoutput = float(clampoutputInput).toVar();
	const octaves = int(octavesInput).toVar();
	const lacunarity = float(lacunarityInput).toVar();
	const diminish = float(diminishInput).toVar();
	const style = int(styleInput).toVar();
	const applyOffset = add(mul(texcoord, freq).toVar(), offset).toVar();
	const cellJitterMult = mul(sub(jitter, 1), 9e4).toVar();
	const applyCellJitter = mx_rotate2d(applyOffset, cellJitterMult).toVar();
	const fractalInput = vec3(applyOffset.x, applyOffset.y, cellJitterMult).toVar();
	const result = float(0).toVar();
	If(noiseType.equal(int(0)), () => {
		result.assign(mx_perlin_noise_float_scaled(applyCellJitter, .5, .5));
	});
	If(noiseType.equal(int(1)), () => {
		result.assign(mx_cell_noise_float$1(applyCellJitter));
	});
	If(noiseType.equal(int(2)), () => {
		result.assign(mx_worley_noise_float_2d$1(applyOffset, jitter, style));
	});
	If(noiseType.equal(int(3)), () => {
		result.assign(mx_fractal_noise_float$1(fractalInput, octaves, lacunarity, diminish));
	});
	const ranged = add(outmin, mul(result, sub(outmax, outmin))).toVar();
	const clamped = clamp(ranged, outmin, outmax).toVar();
	const output = ranged.toVar();
	If(clampoutput.equal(float(1)), () => {
		output.assign(clamped);
	});
	return output;
}, {
	noiseType: "int",
	texcoord: "vec2",
	freq: "vec2",
	offset: "vec2",
	jitter: "float",
	outmin: "float",
	outmax: "float",
	clampoutput: "float",
	octaves: "int",
	lacunarity: "float",
	diminish: "float",
	style: "int",
	return: "float"
});
var mx_unifiednoise3d$1 = /*@__PURE__*/ Fn(([noiseTypeInput, positionInput, freqInput, offsetInput, jitterInput, outminInput, outmaxInput, clampoutputInput, octavesInput, lacunarityInput, diminishInput, styleInput]) => {
	const noiseType = int(noiseTypeInput).toVar();
	const position = vec3(positionInput).toVar();
	const freq = vec3(freqInput).toVar();
	const offset = vec3(offsetInput).toVar();
	const jitter = float(jitterInput).toVar();
	const outmin = float(outminInput).toVar();
	const outmax = float(outmaxInput).toVar();
	const clampoutput = float(clampoutputInput).toVar();
	const octaves = int(octavesInput).toVar();
	const lacunarity = float(lacunarityInput).toVar();
	const diminish = float(diminishInput).toVar();
	const style = int(styleInput).toVar();
	const applyOffset = add(mul(position, freq).toVar(), offset).toVar();
	const applyCellJitter = mx_rotate3d(applyOffset, mul(sub(jitter, 1), 9e4).toVar(), vec3(.1, 1, 0)).toVar();
	const perlin = mx_perlin_noise_float_scaled(applyCellJitter, .5, .5);
	const cell = mx_cell_noise_float$1(applyCellJitter);
	const worley = mx_worley_noise_float_3d$1(applyOffset, jitter, style);
	const fractal = mx_fractal_noise_float$1(applyCellJitter, octaves, lacunarity, diminish);
	const result = perlin.toVar();
	If(noiseType.equal(int(1)), () => {
		result.assign(cell);
	});
	If(noiseType.equal(int(2)), () => {
		result.assign(worley);
	});
	If(noiseType.equal(int(3)), () => {
		result.assign(fractal);
	});
	const ranged = add(outmin, mul(result, sub(outmax, outmin))).toVar();
	const clamped = clamp(ranged, outmin, outmax).toVar();
	const output = ranged.toVar();
	If(clampoutput.equal(float(1)), () => {
		output.assign(clamped);
	});
	return output;
}, {
	noiseType: "int",
	position: "vec3",
	freq: "vec3",
	offset: "vec3",
	jitter: "float",
	outmin: "float",
	outmax: "float",
	clampoutput: "float",
	octaves: "int",
	lacunarity: "float",
	diminish: "float",
	style: "int",
	return: "float"
});
var mx_hsvtorgb = /*@__PURE__*/ Fn(([hsv]) => {
	const s = hsv.y;
	const v = hsv.z;
	const result = vec3().toVar();
	If(s.lessThan(1e-4), () => {
		result.assign(vec3(v, v, v));
	}).Else(() => {
		let h = hsv.x;
		h = h.sub(floor(h)).mul(6).toVar();
		const hi = int(trunc(h));
		const f = h.sub(float(hi));
		const p = v.mul(s.oneMinus());
		const q = v.mul(s.mul(f).oneMinus());
		const t = v.mul(s.mul(f.oneMinus()).oneMinus());
		If(hi.equal(int(0)), () => {
			result.assign(vec3(v, t, p));
		}).ElseIf(hi.equal(int(1)), () => {
			result.assign(vec3(q, v, p));
		}).ElseIf(hi.equal(int(2)), () => {
			result.assign(vec3(p, v, t));
		}).ElseIf(hi.equal(int(3)), () => {
			result.assign(vec3(p, q, v));
		}).ElseIf(hi.equal(int(4)), () => {
			result.assign(vec3(t, p, v));
		}).Else(() => {
			result.assign(vec3(v, p, q));
		});
	});
	return result;
}, {
	hsv: "vec3",
	return: "vec3"
});
var mx_rgbtohsv = /*@__PURE__*/ Fn(([c_immutable]) => {
	const c = vec3(c_immutable).toVar();
	const r = float(c.x).toVar();
	const g = float(c.y).toVar();
	const b = float(c.z).toVar();
	const mincomp = float(min(r, min(g, b))).toVar();
	const maxcomp = float(max(r, max(g, b))).toVar();
	const delta = float(maxcomp.sub(mincomp)).toVar();
	const h = float().toVar(), s = float().toVar(), v = float().toVar();
	v.assign(maxcomp);
	If(maxcomp.greaterThan(0), () => {
		s.assign(delta.div(maxcomp));
	}).Else(() => {
		s.assign(0);
	});
	If(s.lessThanEqual(0), () => {
		h.assign(0);
	}).Else(() => {
		If(r.greaterThanEqual(maxcomp), () => {
			h.assign(g.sub(b).div(delta));
		}).ElseIf(g.greaterThanEqual(maxcomp), () => {
			h.assign(add(2, b.sub(r).div(delta)));
		}).Else(() => {
			h.assign(add(4, r.sub(g).div(delta)));
		});
		h.mulAssign(1 / 6);
		If(h.lessThan(0), () => {
			h.addAssign(1);
		});
	});
	return vec3(h, s, v);
}, {
	c: "vec3",
	return: "vec3"
});
var mx_srgb_texture_to_lin_rec709 = /*@__PURE__*/ Fn(([color_immutable]) => {
	const color = vec3(color_immutable).toVar();
	const isAbove = bvec3(greaterThan(color, vec3(.04045))).toVar();
	return mix(vec3(color.div(12.92)).toVar(), vec3(pow(max(color.add(vec3(.055)), vec3(0)).div(1.055), vec3(2.4))).toVar(), isAbove);
}, {
	color: "vec3",
	return: "vec3"
});
var mx_aastep = (threshold, value) => {
	threshold = float(threshold);
	value = float(value);
	const afwidth = vec2(value.dFdx(), value.dFdy()).length().mul(.7071067811865476);
	return smoothstep(threshold.sub(afwidth), threshold.add(afwidth), value);
};
var _ramp = (a, b, uv, p) => mix(a, b, uv[p].clamp());
var mx_ramplr = (valuel, valuer, texcoord = uv$1()) => _ramp(valuel, valuer, texcoord, "x");
var mx_ramptb = (valueb, valuet, texcoord = uv$1()) => _ramp(valueb, valuet, texcoord, "y");
var mx_ramp4 = (valuetl, valuetr, valuebl, valuebr, texcoord = uv$1()) => {
	const u = texcoord.x.clamp();
	const v = texcoord.y.clamp();
	const top = mix(valuetl, valuetr, u);
	return mix(mix(valuebl, valuebr, u), top, v);
};
var _split = (a, b, center, uv, p) => mix(a, b, mx_aastep(center, uv[p]));
var mx_splitlr = (valuel, valuer, center, texcoord = uv$1()) => _split(valuel, valuer, center, texcoord, "x");
var mx_splittb = (valueb, valuet, center, texcoord = uv$1()) => _split(valueb, valuet, center, texcoord, "y");
var mx_transform_uv = (uv_scale = 1, uv_offset = 0, uv_geo = uv$1()) => uv_geo.mul(uv_scale).add(uv_offset);
var mx_safepower = (in1, in2 = 1) => {
	in1 = float(in1);
	return in1.abs().pow(in2).mul(in1.sign());
};
var mx_contrast = (input, amount = 1, pivot = .5) => float(input).sub(pivot).mul(amount).add(pivot);
var mx_noise_float = (texcoord = uv$1(), amplitude = 1, pivot = 0) => mx_perlin_noise_float(texcoord.convert("vec2|vec3")).mul(amplitude).add(pivot);
var mx_noise_vec3 = (texcoord = uv$1(), amplitude = 1, pivot = 0) => mx_perlin_noise_vec3(texcoord.convert("vec2|vec3")).mul(amplitude).add(pivot);
var mx_perlin_noise_vec4 = /*@__PURE__*/ overloadingFn([/* @__PURE__ */ Fn(([p]) => vec4(mx_perlin_noise_vec3(p), mx_perlin_noise_float(p.add(vec2(19, 73)))), {
	p: "vec2",
	return: "vec4"
}), /* @__PURE__ */ Fn(([p]) => vec4(mx_perlin_noise_vec3(p), mx_perlin_noise_float(p.add(vec3(19, 73, 29)))), {
	p: "vec3",
	return: "vec4"
})]);
var mx_noise_vec4 = (texcoord = uv$1(), amplitude = 1, pivot = 0) => mx_perlin_noise_vec4(texcoord.convert("vec2|vec3")).mul(amplitude).add(pivot);
var mx_smoothstep = (inNode, low = 0, high = 1) => {
	const safeRange = max(abs(sub(high, low)), float(EPSILON));
	const t = clamp(div(sub(inNode, low), safeRange), float(0), float(1));
	return mix(mul(mul(t, t), sub(float(3), mul(float(2), t))), step(high, inNode), step(high, low));
};
var mx_cell_noise_vec3 = (texcoord = uv$1()) => mx_cell_noise_vec3$1(texcoord.convert("vec2|vec3"));
var mx_worley_noise_float_2d = (texcoord = uv$1(), jitter = 1, style = 0) => mx_worley_noise_float_2d$1(texcoord, jitter, style);
var mx_worley_noise_float_3d = (texcoord = uv$1(), jitter = 1, style = 0) => mx_worley_noise_float_3d$1(texcoord, jitter, style);
var mx_unifiednoise2d = (noiseType, texcoord = uv$1(), freq = vec2(1, 1), offset = vec2(0, 0), jitter = 1, outmin = 0, outmax = 1, clampoutput = false, octaves = 1, lacunarity = 2, diminish = .5, style = 0) => mx_unifiednoise2d$1(noiseType, texcoord, freq, offset, jitter, outmin, outmax, clampoutput, octaves, lacunarity, diminish, style);
var mx_unifiednoise3d = (noiseType, texcoord = uv$1(), freq = vec3(1, 1, 1), offset = vec3(0, 0, 0), jitter = 1, outmin = 0, outmax = 1, clampoutput = false, octaves = 1, lacunarity = 2, diminish = .5, style = 0) => mx_unifiednoise3d$1(noiseType, texcoord, freq, offset, jitter, outmin, outmax, clampoutput, octaves, lacunarity, diminish, style);
var mx_worley_noise_float = (texcoord = uv$1(), jitter = 1, style = 0) => mx_worley_noise_float_3d(texcoord.convert("vec2|vec3"), jitter, style);
var mx_worley_noise_vec2 = (texcoord = uv$1(), jitter = 1) => mx_worley_noise_vec2$1(texcoord.convert("vec2|vec3"), jitter, int(1));
var mx_worley_noise_vec3 = (texcoord = uv$1(), jitter = 1, metric = 1) => mx_worley_noise_vec3$1(texcoord.convert("vec2|vec3"), jitter, int(metric));
var mx_worley_noise_vec3_style = (texcoord = uv$1(), jitter = 1, style = 0, metric = 0) => mx_worley_noise_vec3_style$1(texcoord.convert("vec2|vec3"), jitter, int(style), int(metric));
var mx_cell_noise_float = (texcoord = uv$1()) => mx_cell_noise_float$1(texcoord.convert("vec2|vec3"));
var mx_fractal_noise_float_2d = (texcoord = uv$1(), octaves = 3, lacunarity = 2, diminish = .5, amplitude = 1) => mx_fractal_noise_float_2d$1(texcoord, int(octaves), lacunarity, diminish).mul(amplitude);
var mx_fractal_noise_float = (position = uv$1(), octaves = 3, lacunarity = 2, diminish = .5, amplitude = 1) => mx_fractal_noise_float$1(position, int(octaves), lacunarity, diminish).mul(amplitude);
var mx_fractal_noise_vec2 = (position = uv$1(), octaves = 3, lacunarity = 2, diminish = .5, amplitude = 1) => mx_fractal_noise_vec2$1(position, int(octaves), lacunarity, diminish).mul(amplitude);
var mx_fractal_noise_vec3 = (position = uv$1(), octaves = 3, lacunarity = 2, diminish = .5, amplitude = 1) => mx_fractal_noise_vec3$1(position, int(octaves), lacunarity, diminish).mul(amplitude);
var mx_fractal_noise_vec4 = (position = uv$1(), octaves = 3, lacunarity = 2, diminish = .5, amplitude = 1) => mx_fractal_noise_vec4$1(position, int(octaves), lacunarity, diminish).mul(amplitude);
var mx_add = (in1, in2 = float(0)) => add(in1, in2);
var mx_subtract = (in1, in2 = float(0)) => sub(in1, in2);
var mx_multiply = (in1, in2 = float(1)) => mul(in1, in2);
var mx_divide = (in1, in2 = float(1)) => div(in1, in2);
var mx_modulo = (in1, in2 = float(1)) => sub(in1, mul(in2, floor(div(in1, in2))));
var mx_power = (in1, in2 = float(1)) => pow(in1, in2);
var mx_atan2 = (in1 = float(0), in2 = float(1)) => atan(in1, in2);
var mx_timer = () => time;
var mx_frame = () => frameId;
var mx_invert = (in1, amount = float(1)) => sub(amount, in1);
var mx_ifgreater = (value1, value2, in1, in2) => value1.greaterThan(value2).mix(in2, in1);
var mx_ifgreatereq = (value1, value2, in1, in2) => value1.greaterThanEqual(value2).mix(in2, in1);
var mx_ifequal = (value1, value2, in1, in2) => value1.equal(value2).mix(in2, in1);
var mx_separate = (in1, channelOrOut = null) => {
	if (typeof channelOrOut === "string") {
		const map = {
			x: 0,
			r: 0,
			y: 1,
			g: 1,
			z: 2,
			b: 2,
			w: 3,
			a: 3
		};
		const c = channelOrOut.replace(/^out/, "").toLowerCase();
		if (map[c] !== void 0) return in1.element(map[c]);
	}
	if (typeof channelOrOut === "number") return in1.element(channelOrOut);
	if (typeof channelOrOut === "string" && channelOrOut.length === 1) {
		const map = {
			x: 0,
			r: 0,
			y: 1,
			g: 1,
			z: 2,
			b: 2,
			w: 3,
			a: 3
		};
		if (map[channelOrOut] !== void 0) return in1.element(map[channelOrOut]);
	}
	return in1;
};
var mx_place2d = (texcoord, pivot = vec2(0, 0), scale = vec2(1, 1), rotate = float(0), offset = vec2(0, 0), operationorder = int(0)) => {
	const centered = sub(texcoord, pivot);
	const srt = add(sub(mx_rotate2d(div(centered, scale), rotate), offset), pivot);
	const trs = add(div(mx_rotate2d(sub(centered, offset), rotate), scale), pivot);
	if (typeof operationorder === "number") return Math.abs(operationorder) > Number.EPSILON ? trs : srt;
	return mix(srt, trs, step(.5, float(operationorder)));
};
var mx_heighttonormal = (input, scale = 1, texcoord = uv$1()) => {
	const sobelScale = float(1 / 16);
	const height = float(input);
	const uvNode = vec2(texcoord);
	const dHdS = vec2(height.dFdx(), height.dFdy()).mul(float(scale)).mul(sobelScale);
	const dUdS = vec2(uvNode.x.dFdx(), uvNode.x.dFdy());
	const dVdS = vec2(uvNode.y.dFdx(), uvNode.y.dFdy());
	let n = cross(vec3(dUdS.x, dVdS.x, dHdS.x), vec3(dUdS.y, dVdS.y, dHdS.y));
	n = dot(n, n).lessThan(float(1e-12)).mix(n, vec3(0, 0, 1));
	n = n.z.lessThan(float(0)).mix(n, n.mul(-1));
	return normalize(n).mul(.5).add(.5);
};
var EON_EPSILON = 1e-7;
var FON_A_COEFFICIENT = .5 - 2 / (3 * Math.PI);
var FON_AVERAGE_ALBEDO_COEFFICIENT = 2 / 3 - 28 / (15 * Math.PI);
var FON_DirectionalAlbedo = /*@__PURE__*/ Fn(({ mu, roughness, A }) => {
	const muComp = mu.oneMinus();
	const gOverPi = muComp.mul(muComp.mul(muComp.mul(muComp.mul(.0714429953).sub(.332181442)).add(.491881867)).add(.0571085289));
	return A.mul(roughness.mul(gOverPi).add(1));
}, {
	mu: "float",
	roughness: "float",
	A: "float",
	return: "float"
});
var BRDF_EON = /*@__PURE__*/ Fn(({ lightDirection, diffuseColor, roughness, normalView: normalView$1 = normalView, viewDirection = positionViewDirection }) => {
	const rho = diffuseColor.clamp();
	const dotNL = normalView$1.dot(lightDirection).clamp();
	const dotNV = normalView$1.dot(viewDirection).clamp();
	const s = lightDirection.dot(viewDirection).sub(dotNL.mul(dotNV));
	const sOverT = s.greaterThan(0).select(s.div(dotNL.max(dotNV).max(EON_EPSILON)), s);
	const A = roughness.mul(FON_A_COEFFICIENT).add(1).reciprocal();
	const singleScatter = rho.mul(1 / Math.PI, A, roughness.mul(sOverT).add(1));
	const averageAlbedo = A.mul(roughness.mul(FON_AVERAGE_ALBEDO_COEFFICIENT).add(1));
	const albedoV = FON_DirectionalAlbedo({
		mu: dotNV,
		roughness,
		A
	});
	const albedoL = FON_DirectionalAlbedo({
		mu: dotNL,
		roughness,
		A
	});
	const multiScatter = rho.mul(rho, averageAlbedo).div(rho.mul(averageAlbedo.oneMinus()).oneMinus().max(EON_EPSILON)).mul(1 / Math.PI, albedoV.oneMinus().max(EON_EPSILON), albedoL.oneMinus().max(EON_EPSILON)).div(averageAlbedo.oneMinus().max(EON_EPSILON));
	const eon = singleScatter.add(multiScatter);
	return roughness.lessThanEqual(EON_EPSILON).select(rho.mul(1 / Math.PI), eon);
});
var EON_DirectionalAlbedo = /*@__PURE__*/ Fn(({ diffuseColor, roughness, dotNV }) => {
	const rho = diffuseColor.clamp();
	const A = roughness.mul(FON_A_COEFFICIENT).add(1).reciprocal();
	const directionalAlbedo = FON_DirectionalAlbedo({
		mu: dotNV.clamp(),
		roughness,
		A
	});
	const averageAlbedo = A.mul(roughness.mul(FON_AVERAGE_ALBEDO_COEFFICIENT).add(1));
	const rhoMultiScatter = rho.mul(rho, averageAlbedo).div(rho.mul(averageAlbedo.oneMinus()).oneMinus().max(EON_EPSILON));
	const eonAlbedo = rho.mul(directionalAlbedo).add(rhoMultiScatter.mul(directionalAlbedo.oneMinus()));
	return roughness.lessThanEqual(EON_EPSILON).select(rho, eonAlbedo);
}, {
	diffuseColor: "vec3",
	roughness: "float",
	dotNV: "float",
	return: "vec3"
});
var F_Schlick = /*@__PURE__*/ Fn(({ f0, f90, dotVH }) => {
	const fresnel = dotVH.mul(-5.55473).sub(6.98316).mul(dotVH).exp2();
	return f0.mul(fresnel.oneMinus()).add(f90.mul(fresnel));
});
var V_GGX_SmithCorrelated = /*@__PURE__*/ Fn(({ alpha, dotNL, dotNV }) => {
	const a2 = alpha.pow2();
	const gv = dotNL.mul(a2.add(a2.oneMinus().mul(dotNV.pow2())).sqrt());
	const gl = dotNV.mul(a2.add(a2.oneMinus().mul(dotNL.pow2())).sqrt());
	return div(.5, gv.add(gl).max(EPSILON));
}, {
	alpha: "float",
	dotNL: "float",
	dotNV: "float",
	return: "float"
});
var V_GGX_SmithCorrelated_Anisotropic = /*@__PURE__*/ Fn(({ alphaT, alphaB, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL }) => {
	const gv = dotNL.mul(vec3(alphaT.mul(dotTV), alphaB.mul(dotBV), dotNV).length());
	const gl = dotNV.mul(vec3(alphaT.mul(dotTL), alphaB.mul(dotBL), dotNL).length());
	return div(.5, gv.add(gl).max(EPSILON));
}, {
	alphaT: "float",
	alphaB: "float",
	dotTV: "float",
	dotBV: "float",
	dotTL: "float",
	dotBL: "float",
	dotNV: "float",
	dotNL: "float",
	return: "float"
});
var D_GGX = /*@__PURE__*/ Fn(({ alpha, dotNH }) => {
	const a2 = alpha.pow2();
	const denom = dotNH.pow2().mul(a2.oneMinus()).oneMinus();
	return a2.div(denom.pow2()).mul(1 / Math.PI);
}, {
	alpha: "float",
	dotNH: "float",
	return: "float"
});
var RECIPROCAL_PI = /*@__PURE__*/ float(1 / Math.PI);
var D_GGX_Anisotropic = /*@__PURE__*/ Fn(({ alphaT, alphaB, dotNH, dotTH, dotBH }) => {
	const a2 = alphaT.mul(alphaB);
	const v = vec3(alphaB.mul(dotTH), alphaT.mul(dotBH), a2.mul(dotNH));
	const v2 = v.dot(v);
	const w2 = a2.div(v2);
	return RECIPROCAL_PI.mul(a2.mul(w2.pow2()));
}, {
	alphaT: "float",
	alphaB: "float",
	dotNH: "float",
	dotTH: "float",
	dotBH: "float",
	return: "float"
});
var BRDF_GGX = /*@__PURE__*/ Fn(({ lightDirection, f0, f90, roughness, f, normalView: normalView$1 = normalView, viewDirection = positionViewDirection, USE_IRIDESCENCE, USE_ANISOTROPY }) => {
	const alpha = roughness.max(.045).pow2();
	const halfDir = lightDirection.add(viewDirection).normalize();
	const dotNL = normalView$1.dot(lightDirection).clamp();
	const dotNV = normalView$1.dot(viewDirection).clamp();
	const dotNH = normalView$1.dot(halfDir).clamp();
	let F = F_Schlick({
		f0,
		f90,
		dotVH: viewDirection.dot(halfDir).clamp()
	});
	let V, D;
	if (defined(USE_IRIDESCENCE)) F = iridescence.mix(F, f);
	if (defined(USE_ANISOTROPY)) {
		const dotTL = anisotropyT.dot(lightDirection);
		const dotTV = anisotropyT.dot(viewDirection);
		const dotTH = anisotropyT.dot(halfDir);
		const dotBL = anisotropyB.dot(lightDirection);
		const dotBV = anisotropyB.dot(viewDirection);
		const dotBH = anisotropyB.dot(halfDir);
		const clampedAlphaT = alphaT.max(alpha);
		V = V_GGX_SmithCorrelated_Anisotropic({
			alphaT: clampedAlphaT,
			alphaB: alpha,
			dotTV,
			dotBV,
			dotTL,
			dotBL,
			dotNV,
			dotNL
		});
		D = D_GGX_Anisotropic({
			alphaT: clampedAlphaT,
			alphaB: alpha,
			dotNH,
			dotTH,
			dotBH
		});
	} else {
		V = V_GGX_SmithCorrelated({
			alpha,
			dotNL,
			dotNV
		});
		D = D_GGX({
			alpha,
			dotNH
		});
	}
	return F.mul(V).mul(D);
});
var BRDF_Lambert = /*@__PURE__*/ Fn((inputs) => {
	return inputs.diffuseColor.mul(1 / Math.PI);
});
var D_Charlie = /*@__PURE__*/ Fn(({ roughness, dotNH }) => {
	const alpha = roughness.pow2();
	const invAlpha = float(1).div(alpha);
	const sin2h = dotNH.pow2().oneMinus().max(.0078125);
	return float(2).add(invAlpha).mul(sin2h.pow(invAlpha.mul(.5))).div(2 * Math.PI);
}, {
	roughness: "float",
	dotNH: "float",
	return: "float"
});
var V_Neubelt = /*@__PURE__*/ Fn(({ dotNV, dotNL }) => {
	return float(1).div(float(4).mul(dotNL.add(dotNV).sub(dotNL.mul(dotNV)))).clamp();
}, {
	dotNV: "float",
	dotNL: "float",
	return: "float"
});
var BRDF_Sheen = /*@__PURE__*/ Fn(({ lightDirection }) => {
	const halfDir = lightDirection.add(positionViewDirection).normalize();
	const dotNL = normalView.dot(lightDirection).clamp();
	const dotNV = normalView.dot(positionViewDirection).clamp();
	const D = D_Charlie({
		roughness: sheenRoughness,
		dotNH: normalView.dot(halfDir).clamp()
	});
	const V = V_Neubelt({
		dotNV,
		dotNL
	});
	return sheen.mul(D).mul(V);
});
/**
* Precomputed DFG LUT for physically based specular lighting, used by both
* image-based lighting and direct-light multi-scattering energy compensation
* Resolution: 16x16
* Samples: 4096 per texel
* Format: RG16F (2 half floats per texel: scale, bias)
*/
var DATA = new Uint16Array([
	12469,
	15057,
	12620,
	14925,
	13266,
	14620,
	13807,
	14376,
	14323,
	13990,
	14545,
	13625,
	14713,
	13328,
	14840,
	12882,
	14931,
	12528,
	14996,
	12233,
	15039,
	11829,
	15066,
	11525,
	15080,
	11295,
	15085,
	10976,
	15082,
	10705,
	15073,
	10495,
	13880,
	14564,
	13898,
	14542,
	13977,
	14430,
	14158,
	14124,
	14393,
	13732,
	14556,
	13410,
	14702,
	12996,
	14814,
	12596,
	14891,
	12291,
	14937,
	11834,
	14957,
	11489,
	14958,
	11194,
	14943,
	10803,
	14921,
	10506,
	14893,
	10278,
	14858,
	9960,
	14484,
	14039,
	14487,
	14025,
	14499,
	13941,
	14524,
	13740,
	14574,
	13468,
	14654,
	13106,
	14743,
	12678,
	14818,
	12344,
	14867,
	11893,
	14889,
	11509,
	14893,
	11180,
	14881,
	10751,
	14852,
	10428,
	14812,
	10128,
	14765,
	9754,
	14712,
	9466,
	14764,
	13480,
	14764,
	13475,
	14766,
	13440,
	14766,
	13347,
	14769,
	13070,
	14786,
	12713,
	14816,
	12387,
	14844,
	11957,
	14860,
	11549,
	14868,
	11215,
	14855,
	10751,
	14825,
	10403,
	14782,
	10044,
	14729,
	9651,
	14666,
	9352,
	14599,
	9029,
	14967,
	12835,
	14966,
	12831,
	14963,
	12804,
	14954,
	12723,
	14936,
	12564,
	14917,
	12347,
	14900,
	11958,
	14886,
	11569,
	14878,
	11247,
	14859,
	10765,
	14828,
	10401,
	14784,
	10011,
	14727,
	9600,
	14660,
	9289,
	14586,
	8893,
	14508,
	8533,
	15111,
	12234,
	15110,
	12234,
	15104,
	12216,
	15092,
	12156,
	15067,
	12010,
	15028,
	11776,
	14981,
	11500,
	14942,
	11205,
	14902,
	10752,
	14861,
	10393,
	14812,
	9991,
	14752,
	9570,
	14682,
	9252,
	14603,
	8808,
	14519,
	8445,
	14431,
	8145,
	15209,
	11449,
	15208,
	11451,
	15202,
	11451,
	15190,
	11438,
	15163,
	11384,
	15117,
	11274,
	15055,
	10979,
	14994,
	10648,
	14932,
	10343,
	14871,
	9936,
	14803,
	9532,
	14729,
	9218,
	14645,
	8742,
	14556,
	8381,
	14461,
	8020,
	14365,
	7603,
	15273,
	10603,
	15272,
	10607,
	15267,
	10619,
	15256,
	10631,
	15231,
	10614,
	15182,
	10535,
	15118,
	10389,
	15042,
	10167,
	14963,
	9787,
	14883,
	9447,
	14800,
	9115,
	14710,
	8665,
	14615,
	8318,
	14514,
	7911,
	14411,
	7507,
	14279,
	7198,
	15314,
	9675,
	15313,
	9683,
	15309,
	9712,
	15298,
	9759,
	15277,
	9797,
	15229,
	9773,
	15166,
	9668,
	15084,
	9487,
	14995,
	9274,
	14898,
	8910,
	14800,
	8539,
	14697,
	8234,
	14590,
	7790,
	14479,
	7409,
	14367,
	7067,
	14178,
	6621,
	15337,
	8619,
	15337,
	8631,
	15333,
	8677,
	15325,
	8769,
	15305,
	8871,
	15264,
	8940,
	15202,
	8909,
	15119,
	8775,
	15022,
	8565,
	14916,
	8328,
	14804,
	8009,
	14688,
	7614,
	14569,
	7287,
	14448,
	6888,
	14321,
	6483,
	14088,
	6171,
	15350,
	7402,
	15350,
	7419,
	15347,
	7480,
	15340,
	7613,
	15322,
	7804,
	15287,
	7973,
	15229,
	8057,
	15148,
	8012,
	15046,
	7846,
	14933,
	7611,
	14810,
	7357,
	14682,
	7069,
	14552,
	6656,
	14421,
	6316,
	14251,
	5948,
	14007,
	5528,
	15356,
	5942,
	15356,
	5977,
	15353,
	6119,
	15348,
	6294,
	15332,
	6551,
	15302,
	6824,
	15249,
	7044,
	15171,
	7122,
	15070,
	7050,
	14949,
	6861,
	14818,
	6611,
	14679,
	6349,
	14538,
	6067,
	14398,
	5651,
	14189,
	5311,
	13935,
	4958,
	15359,
	4123,
	15359,
	4153,
	15356,
	4296,
	15353,
	4646,
	15338,
	5160,
	15311,
	5508,
	15263,
	5829,
	15188,
	6042,
	15088,
	6094,
	14966,
	6001,
	14826,
	5796,
	14678,
	5543,
	14527,
	5287,
	14377,
	4985,
	14133,
	4586,
	13869,
	4257,
	15360,
	1563,
	15360,
	1642,
	15358,
	2076,
	15354,
	2636,
	15341,
	3350,
	15317,
	4019,
	15273,
	4429,
	15203,
	4732,
	15105,
	4911,
	14981,
	4932,
	14836,
	4818,
	14679,
	4621,
	14517,
	4386,
	14359,
	4156,
	14083,
	3795,
	13808,
	3437,
	15360,
	122,
	15360,
	137,
	15358,
	285,
	15355,
	636,
	15344,
	1274,
	15322,
	2177,
	15281,
	2765,
	15215,
	3223,
	15120,
	3451,
	14995,
	3569,
	14846,
	3567,
	14681,
	3466,
	14511,
	3305,
	14344,
	3121,
	14037,
	2800,
	13753,
	2467,
	15360,
	0,
	15360,
	1,
	15359,
	21,
	15355,
	89,
	15346,
	253,
	15325,
	479,
	15287,
	796,
	15225,
	1148,
	15133,
	1492,
	15008,
	1749,
	14856,
	1882,
	14685,
	1886,
	14506,
	1783,
	14324,
	1608,
	13996,
	1398,
	13702,
	1183
]);
var lut = null;
var DFGLUT = /*@__PURE__*/ Fn(({ roughness, dotNV }) => {
	if (lut === null) {
		lut = new DataTexture(DATA, 16, 16, RGFormat, HalfFloatType);
		lut.name = "DFG_LUT";
		lut.minFilter = LinearFilter;
		lut.magFilter = LinearFilter;
		lut.wrapS = ClampToEdgeWrapping;
		lut.wrapT = ClampToEdgeWrapping;
		lut.generateMipmaps = false;
		lut.needsUpdate = true;
	}
	const uv = vec2(roughness, dotNV);
	return texture(lut, uv).level(0).rg;
});
var EnvironmentBRDF = /*@__PURE__*/ Fn((inputs) => {
	const { dotNV, specularColor, specularF90, roughness } = inputs;
	const fab = DFGLUT({
		dotNV,
		roughness
	});
	return specularColor.mul(fab.x).add(specularF90.mul(fab.y));
});
var EnvironmentBRDF_MultiScattering = /*@__PURE__*/ Fn(({ specularColor, specularF90, dfg }) => {
	const FssEss = specularColor.mul(dfg.x).add(specularF90.mul(dfg.y));
	const Ems = dfg.x.add(dfg.y).oneMinus();
	const Favg = specularColor.add(specularColor.oneMinus().mul(.047619));
	const Fms = FssEss.mul(Favg).div(Ems.mul(Favg).oneMinus());
	return FssEss.add(Fms.mul(Ems));
}, {
	specularColor: "vec3",
	specularF90: "float",
	dfg: "vec2",
	return: "vec3"
});
var Schlick_to_F0 = /*@__PURE__*/ Fn(({ f, f90, dotVH }) => {
	const x = dotVH.oneMinus().saturate();
	const x2 = x.mul(x);
	const x5 = x.mul(x2, x2).clamp(0, .9999);
	return f.sub(vec3(f90).mul(x5)).div(x5.oneMinus());
}, {
	f: "vec3",
	f90: "float",
	dotVH: "float",
	return: "vec3"
});
var LTC_Uv = /*@__PURE__*/ Fn(({ N, V, roughness }) => {
	const LUT_SIZE = 64;
	const LUT_SCALE = 63 / LUT_SIZE;
	const LUT_BIAS = .5 / LUT_SIZE;
	const uv = vec2(roughness, N.dot(V).saturate().oneMinus().sqrt());
	uv.assign(uv.mul(LUT_SCALE).add(LUT_BIAS));
	return uv;
}, {
	N: "vec3",
	V: "vec3",
	roughness: "float",
	return: "vec2"
});
var LTC_ClippedSphereFormFactor = /*@__PURE__*/ Fn(({ f }) => {
	const l = f.length();
	return max(l.mul(l).add(f.z).div(l.add(1)), 0);
}, {
	f: "vec3",
	return: "float"
});
var LTC_EdgeVectorFormFactor = /*@__PURE__*/ Fn(({ v1, v2 }) => {
	const x = v1.dot(v2);
	const y = x.abs().toVar();
	const a = y.mul(.0145206).add(.4965155).mul(y).add(.8543985).toVar();
	const b = y.add(4.1616724).mul(y).add(3.417594).toVar();
	const v = a.div(b);
	const theta_sintheta = x.greaterThan(0).select(v, max(x.mul(x).oneMinus(), 1e-7).inverseSqrt().mul(.5).sub(v));
	return v1.cross(v2).mul(theta_sintheta);
}, {
	v1: "vec3",
	v2: "vec3",
	return: "vec3"
});
var LTC_Evaluate = /*@__PURE__*/ Fn(({ N, V, P, mInv, p0, p1, p2, p3 }) => {
	const v1 = p1.sub(p0).toVar();
	const v2 = p3.sub(p0).toVar();
	const lightNormal = v1.cross(v2);
	const result = vec3().toVar();
	If(lightNormal.dot(P.sub(p0)).greaterThanEqual(0), () => {
		const T1 = V.sub(N.mul(V.dot(N))).normalize();
		const T2 = N.cross(T1).negate();
		const mat = mInv.mul(mat3(T1, T2, N).transpose()).toVar();
		const coords0 = mat.mul(p0.sub(P)).normalize().toVar();
		const coords1 = mat.mul(p1.sub(P)).normalize().toVar();
		const coords2 = mat.mul(p2.sub(P)).normalize().toVar();
		const coords3 = mat.mul(p3.sub(P)).normalize().toVar();
		const vectorFormFactor = vec3(0).toVar();
		vectorFormFactor.addAssign(LTC_EdgeVectorFormFactor({
			v1: coords0,
			v2: coords1
		}));
		vectorFormFactor.addAssign(LTC_EdgeVectorFormFactor({
			v1: coords1,
			v2: coords2
		}));
		vectorFormFactor.addAssign(LTC_EdgeVectorFormFactor({
			v1: coords2,
			v2: coords3
		}));
		vectorFormFactor.addAssign(LTC_EdgeVectorFormFactor({
			v1: coords3,
			v2: coords0
		}));
		result.assign(vec3(LTC_ClippedSphereFormFactor({ f: vectorFormFactor })));
	});
	return result;
}, {
	N: "vec3",
	V: "vec3",
	P: "vec3",
	mInv: "mat3",
	p0: "vec3",
	p1: "vec3",
	p2: "vec3",
	p3: "vec3",
	return: "vec3"
});
var LTC_Evaluate_Volume = /*@__PURE__*/ Fn(({ P, p0, p1, p2, p3 }) => {
	const v1 = p1.sub(p0).toVar();
	const v2 = p3.sub(p0).toVar();
	const lightNormal = v1.cross(v2);
	const result = vec3().toVar();
	If(lightNormal.dot(P.sub(p0)).greaterThanEqual(0), () => {
		const coords0 = p0.sub(P).normalize().toVar();
		const coords1 = p1.sub(P).normalize().toVar();
		const coords2 = p2.sub(P).normalize().toVar();
		const coords3 = p3.sub(P).normalize().toVar();
		const vectorFormFactor = vec3(0).toVar();
		vectorFormFactor.addAssign(LTC_EdgeVectorFormFactor({
			v1: coords0,
			v2: coords1
		}));
		vectorFormFactor.addAssign(LTC_EdgeVectorFormFactor({
			v1: coords1,
			v2: coords2
		}));
		vectorFormFactor.addAssign(LTC_EdgeVectorFormFactor({
			v1: coords2,
			v2: coords3
		}));
		vectorFormFactor.addAssign(LTC_EdgeVectorFormFactor({
			v1: coords3,
			v2: coords0
		}));
		result.assign(vec3(LTC_ClippedSphereFormFactor({ f: vectorFormFactor.abs() })));
	});
	return result;
}, {
	P: "vec3",
	p0: "vec3",
	p1: "vec3",
	p2: "vec3",
	p3: "vec3",
	return: "vec3"
});
var getGeometryRoughness = /*@__PURE__*/ Fn((builder) => {
	if (builder.geometry.hasAttribute("normal") === false) return float(0);
	const dxy = normalViewGeometry.dFdx().abs().max(normalViewGeometry.dFdy().abs());
	return dxy.x.max(dxy.y).max(dxy.z);
});
/**
* This computes a parallax corrected normal which is used for box-projected cube mapping (BPCEM).
*
* Reference: {@link https://devlog-martinsh.blogspot.com/2011/09/box-projected-cube-environment-mapping.html}
*
* ```js
* const uvNode = getParallaxCorrectNormal( reflectVector, vec3( 200, 100, 100 ), vec3( 0, - 50, 0 ) );
* material.envNode = pmremTexture( renderTarget.texture, uvNode );
* ```
*
* @tsl
* @function
* @param {Node<vec3>} normal - The normal to correct.
* @param {Node<vec3>} cubeSize - The cube size should reflect the size of the environment (BPCEM is usually applied in closed environments like rooms).
* @param {Node<vec3>} cubePos - The cube position.
* @return {Node<vec3>} The parallax corrected normal.
*/
var getParallaxCorrectNormal = /*@__PURE__*/ Fn(([normal, cubeSize, cubePos]) => {
	const nDir = normalize(normal).toConst();
	const positive = nDir.greaterThanEqual(0);
	const safeDir = positive.select(nDir.max(EPSILON), nDir.min(EPSILON.negate()));
	const extent = cubeSize.mul(.5).toConst();
	const distances = positive.select(extent, extent.negate()).add(cubePos).sub(positionWorld).div(safeDir).toConst();
	const correction = min(distances.x, distances.y, distances.z).toConst();
	return positionWorld.add(nDir.mul(correction)).sub(cubePos);
});
var getRoughness = /*@__PURE__*/ Fn((inputs) => {
	const { roughness } = inputs;
	const geometryRoughness = getGeometryRoughness();
	let roughnessFactor = roughness.max(.045);
	roughnessFactor = roughnessFactor.add(geometryRoughness);
	roughnessFactor = roughnessFactor.min(1);
	return roughnessFactor;
});
var getShIrradianceAt = /*@__PURE__*/ Fn(([normal, shCoefficients]) => {
	const x = normal.x, y = normal.y, z = normal.z;
	let result = shCoefficients.element(0).mul(.886227);
	result = result.add(shCoefficients.element(1).mul(1.023328).mul(y));
	result = result.add(shCoefficients.element(2).mul(1.023328).mul(z));
	result = result.add(shCoefficients.element(3).mul(1.023328).mul(x));
	result = result.add(shCoefficients.element(4).mul(.858086).mul(x).mul(y));
	result = result.add(shCoefficients.element(5).mul(.858086).mul(y).mul(z));
	result = result.add(shCoefficients.element(6).mul(z.mul(z).mul(.743125).sub(.247708)));
	result = result.add(shCoefficients.element(7).mul(.858086).mul(x).mul(z));
	result = result.add(shCoefficients.element(8).mul(.429043).mul(mul(x, x).sub(mul(y, y))));
	return result;
});
if (typeof window !== "undefined") {
	if (window.__THREE_NODES__) warn("WARNING: Multiple instances of TSL being imported.");
	else window.__THREE_NODES__ = true;
}
var Three_Nodes = /*#__PURE__*/ Object.freeze({
	__proto__: null,
	BRDF_EON,
	BRDF_GGX,
	BRDF_Lambert,
	BRDF_Sheen,
	BasicPointShadowFilter,
	BasicShadowFilter,
	Break,
	Const,
	Continue,
	DFGLUT,
	D_GGX,
	D_GGX_Anisotropic,
	Discard,
	EON_DirectionalAlbedo,
	EPSILON,
	EnvironmentBRDF,
	EnvironmentBRDF_MultiScattering,
	F_Schlick,
	Fn,
	HALF_PI,
	INFINITY,
	If,
	LTC_Evaluate,
	LTC_Evaluate_Volume,
	LTC_Uv,
	Loop,
	NodeAccess,
	NodeShaderStage,
	NodeType,
	NodeUpdateType,
	OnAfterObjectUpdate,
	OnAfterRenderPipeline,
	OnBeforeFrameUpdate,
	OnBeforeMaterialUpdate,
	OnBeforeObjectUpdate,
	OnBeforeRenderPipeline,
	OnFrameUpdate,
	OnMaterialUpdate,
	OnObjectUpdate,
	PCFShadowFilter,
	PI,
	PI2,
	PointShadowFilter,
	Return,
	Schlick_to_F0,
	ShaderNode,
	Stack,
	Switch,
	TBNViewMatrix,
	TWO_PI,
	VSMShadowFilter,
	V_GGX_SmithCorrelated,
	V_GGX_SmithCorrelated_Anisotropic,
	Var,
	abs,
	acesFilmicToneMapping,
	acos,
	acosh,
	add,
	addMethodChaining,
	addNodeElement,
	agxToneMapping,
	all,
	alphaT,
	ambientOcclusion,
	and,
	anisotropy,
	anisotropyB,
	anisotropyT,
	any,
	array,
	asin,
	asinh,
	assign,
	atan,
	atanh,
	atomicAdd,
	atomicAnd,
	atomicExchange,
	atomicFunc,
	atomicLoad,
	atomicMax,
	atomicMin,
	atomicOr,
	atomicStore,
	atomicSub,
	atomicXor,
	attenuationColor,
	attenuationDistance,
	attribute,
	attributeArray,
	backgroundBlurriness,
	backgroundIntensity,
	backgroundRotation,
	batch,
	batchColor,
	batchIndirectIndex,
	bentNormalView,
	billboarding,
	bitAnd,
	bitNot,
	bitOr,
	bitXor,
	bitangentGeometry,
	bitangentLocal,
	bitangentView,
	bitangentViewFrame,
	bitangentWorld,
	bitcast,
	blendBurn,
	blendColor,
	blendDodge,
	blendOverlay,
	blendScreen,
	bool,
	buffer,
	bufferAttribute,
	builtin,
	builtinAOContext,
	builtinIndirectDiffuseContext,
	builtinIndirectSpecularContext,
	builtinShadowContext,
	bumpMap,
	bvec2,
	bvec3,
	bvec4,
	bypass,
	cache,
	call,
	cameraFar,
	cameraIndex,
	cameraNear,
	cameraNormalMatrix,
	cameraPosition,
	cameraProjectionMatrix,
	cameraProjectionMatrixInverse,
	cameraViewMatrix,
	cameraViewport,
	cameraWorldMatrix,
	cbrt,
	cdl,
	ceil,
	checker,
	cineonToneMapping,
	clamp,
	clearcoat,
	clearcoatNormalView,
	clearcoatRoughness,
	clipSpace,
	clipping,
	clippingAlpha,
	code,
	color,
	colorSpaceToWorking,
	colorToDirection,
	compute,
	computeKernel,
	computeSkinning,
	context,
	convert,
	convertColorSpace,
	convertToTexture,
	cos,
	cosh,
	countLeadingZeros,
	countOneBits,
	countTrailingZeros,
	cross,
	cubeTexture,
	cubeTextureBase,
	dFdx,
	dFdy,
	dashSize,
	debug,
	decrement,
	decrementBefore,
	defaultBuildStages,
	defaultShaderStages,
	defined,
	degrees,
	deltaTime,
	densityFogFactor,
	depth,
	depthPass,
	depthToViewZ,
	determinant,
	difference,
	diffuseColor,
	diffuseContribution,
	diffuseRoughness,
	directPointLight,
	directionToColor,
	directionToFaceDirection,
	dispersion,
	distance,
	dither,
	div,
	dot,
	dot4I8Packed,
	dot4U8Packed,
	drawIndex,
	dynamicBufferAttribute,
	element,
	emissive,
	equal,
	equirectDirection,
	equirectUV,
	exp,
	exp2,
	exponentialHeightFogFactor,
	expression,
	faceDirection,
	faceForward,
	faceforward,
	float,
	floatBitsToInt,
	floatBitsToUint,
	floor,
	fog,
	fract,
	frameGroup,
	frameId,
	frontFacing,
	fwidth,
	gain,
	gapSize,
	getConstNodeType,
	getCurrentStack,
	getDistanceAttenuation,
	getGeometryRoughness,
	getNormalFromDepth,
	getParallaxCorrectNormal,
	getRoughness,
	getScreenPosition,
	getScreenPositionAndDepth,
	getScreenPositionFromClip,
	getShIrradianceAt,
	getViewPosition,
	globalId,
	glsl,
	glslFn,
	grayscale,
	greaterThan,
	greaterThanEqual,
	hardwareClipping,
	hash,
	highpModelNormalViewMatrix,
	highpModelViewMatrix,
	hue,
	increment,
	incrementBefore,
	inspect,
	instance,
	instanceColor,
	instanceIndex,
	instancedArray,
	instancedBufferAttribute,
	instancedDynamicBufferAttribute,
	instancedMesh,
	int,
	intBitsToFloat,
	interleavedGradientNoise,
	inverse,
	inverseSqrt,
	inversesqrt,
	invocationLocalIndex,
	invocationSubgroupIndex,
	ior,
	iridescence,
	iridescenceIOR,
	iridescenceThickness,
	isBackgroundDepth,
	isDepthInFront,
	isolate,
	ivec2,
	ivec3,
	ivec4,
	js,
	label,
	length,
	lengthSq,
	lessThan,
	lessThanEqual,
	lightPosition,
	lightProjectionUV,
	lightShadowMatrix,
	lightTargetDirection,
	lightTargetPosition,
	lightViewPosition,
	lightingContext,
	lights,
	linearDepth,
	linearToneMapping,
	localId,
	lodDither,
	lodTransition,
	lodTransitionState,
	log,
	log2,
	logarithmicDepthToViewZ,
	luminance,
	mat2,
	mat3,
	mat4,
	matcapUV,
	materialAO,
	materialAlphaTest,
	materialAnisotropy,
	materialAnisotropyVector,
	materialAttenuationColor,
	materialAttenuationDistance,
	materialClearcoat,
	materialClearcoatNormal,
	materialClearcoatRoughness,
	materialColor,
	materialDiffuseRoughness,
	materialDispersion,
	materialEmissive,
	materialEnvIntensity,
	materialEnvRotation,
	materialIOR,
	materialIridescence,
	materialIridescenceIOR,
	materialIridescenceThickness,
	materialLightMap,
	materialLineDashOffset,
	materialLineDashSize,
	materialLineGapSize,
	materialLineScale,
	materialLineWidth,
	materialMetalness,
	materialNormal,
	materialOpacity,
	materialPointSize,
	materialReference,
	materialReflectivity,
	materialRefractionRatio,
	materialRetroreflectivity,
	materialRotation,
	materialRoughness,
	materialSheen,
	materialSheenRoughness,
	materialShininess,
	materialSpecular,
	materialSpecularColor,
	materialSpecularIntensity,
	materialSpecularStrength,
	materialThickness,
	materialTransmission,
	max,
	maxMipLevel,
	mediumpModelViewMatrix,
	metalness,
	min,
	mix,
	mixElement,
	mod,
	modelDirection,
	modelNormalMatrix,
	modelPosition,
	modelRadius,
	modelScale,
	modelViewMatrix,
	modelViewPosition,
	modelViewProjection,
	modelWorldMatrix,
	modelWorldMatrixInverse,
	morphColor,
	morphReference,
	mrt,
	mul,
	mx_aastep,
	mx_add,
	mx_atan2,
	mx_cell_noise_float,
	mx_cell_noise_vec3,
	mx_contrast,
	mx_divide,
	mx_fractal_noise_float,
	mx_fractal_noise_float_2d,
	mx_fractal_noise_vec2,
	mx_fractal_noise_vec3,
	mx_fractal_noise_vec4,
	mx_frame,
	mx_heighttonormal,
	mx_hsvtorgb,
	mx_ifequal,
	mx_ifgreater,
	mx_ifgreatereq,
	mx_invert,
	mx_modulo,
	mx_multiply,
	mx_noise_float,
	mx_noise_vec3,
	mx_noise_vec4,
	mx_place2d,
	mx_power,
	mx_ramp4,
	mx_ramplr,
	mx_ramptb,
	mx_rgbtohsv,
	mx_rotate2d,
	mx_rotate3d,
	mx_safepower,
	mx_separate,
	mx_smoothstep,
	mx_splitlr,
	mx_splittb,
	mx_srgb_texture_to_lin_rec709,
	mx_subtract,
	mx_timer,
	mx_transform_uv,
	mx_unifiednoise2d,
	mx_unifiednoise3d,
	mx_worley_noise_float,
	mx_worley_noise_float_2d,
	mx_worley_noise_float_3d,
	mx_worley_noise_vec2,
	mx_worley_noise_vec3,
	mx_worley_noise_vec3_style,
	negate,
	negateOnBackSide,
	neutralToneMapping,
	nodeArray,
	nodeImmutable,
	nodeObject,
	nodeObjectAssignable,
	nodeObjects,
	nodeProxy,
	nodeProxyAssignable,
	nodeProxyConstructor,
	normalFlat,
	normalGeometry,
	normalLocal,
	normalMap,
	normalView,
	normalViewGeometry,
	normalWorld,
	normalWorldGeometry,
	normalize,
	not,
	notEqual,
	numWorkgroups,
	objectDirection,
	objectGroup,
	objectPosition,
	objectRadius,
	objectScale,
	objectViewPosition,
	objectWorldMatrix,
	oneMinus,
	or,
	orthographicDepthToViewZ,
	orthonormalBasis,
	oscSawtooth,
	oscSine,
	oscSquare,
	oscTriangle,
	output,
	outputStruct,
	overloadingFn,
	overrideNode,
	overrideNodes,
	pack4xI8,
	pack4xI8Clamp,
	pack4xU8,
	pack4xU8Clamp,
	packHalf2x16,
	packNormalToOctahedral,
	packNormalToRGB,
	packSnorm2x16,
	packSnorm4x8,
	packUnorm2x16,
	packUnorm4x8,
	parabola,
	parallaxDirection,
	parallaxUV,
	parameter,
	pass,
	passTexture,
	pcurve,
	perspectiveDepthToViewZ,
	pmremTexture,
	pointShadow,
	pointUV,
	pointWidth,
	positionGeometry,
	positionLocal,
	positionPrevious,
	positionView,
	positionViewDirection,
	positionWorld,
	positionWorldDirection,
	posterize,
	pow,
	pow2,
	pow3,
	pow4,
	premultiplyAlpha,
	projectionDepth,
	property,
	quadBroadcast,
	quadSwapDiagonal,
	quadSwapX,
	quadSwapY,
	radians,
	rand,
	range,
	rangeFogFactor,
	reciprocal,
	reference,
	referenceAttribute,
	referenceBuffer,
	reflect,
	reflectVector,
	reflectView,
	reflector,
	refract,
	refractVector,
	refractView,
	reinhardToneMapping,
	remap,
	remapClamp,
	renderGroup,
	renderOutput,
	rendererReference,
	replaceDefaultUV,
	retroreflectivity,
	rotate,
	rotateUV,
	roughness,
	round,
	rtt,
	sRGBTransferEOTF,
	sRGBTransferOETF,
	safeHalfFloat,
	sample,
	sampler,
	samplerComparison,
	saturate,
	saturation,
	screenCoordinate,
	screenDPR,
	screenSize,
	screenUV,
	select,
	setCurrentStack,
	setName,
	shaderStages,
	shadow,
	shadowPositionWorld,
	shapeCircle,
	sharedUniformGroup,
	sheen,
	sheenRoughness,
	shiftLeft,
	shiftRight,
	shininess,
	sign,
	sin,
	sinc,
	sinh,
	skinning,
	smoothstep,
	smoothstepElement,
	specularColor,
	specularColorBlended,
	specularF90,
	spherizeUV,
	split,
	spritesheetUV,
	sqrt,
	stack,
	step,
	stepElement,
	storage,
	storageBarrier,
	storageStruct,
	storageTexture,
	storageTexture3D,
	struct,
	sub,
	subBuild,
	subgroupAdd,
	subgroupAll,
	subgroupAnd,
	subgroupAny,
	subgroupBallot,
	subgroupBroadcast,
	subgroupBroadcastFirst,
	subgroupElect,
	subgroupExclusiveAdd,
	subgroupExclusiveMul,
	subgroupInclusiveAdd,
	subgroupInclusiveMul,
	subgroupIndex,
	subgroupMax,
	subgroupMin,
	subgroupMul,
	subgroupOr,
	subgroupShuffle,
	subgroupShuffleDown,
	subgroupShuffleUp,
	subgroupShuffleXor,
	subgroupSize,
	subgroupXor,
	tan,
	tangentGeometry,
	tangentLocal,
	tangentView,
	tangentViewFrame,
	tangentWorld,
	tanh,
	texture,
	texture3D,
	texture3DLevel,
	texture3DLoad,
	textureBarrier,
	textureBicubic,
	textureBicubicLevel,
	textureLevel,
	textureLoad,
	textureMatrix,
	textureSize,
	textureStore,
	thickness,
	time,
	toneMapping,
	toneMappingExposure,
	toonOutlinePass,
	transformDirection,
	transformNormal,
	transformNormalByInverseViewMatrix,
	transformNormalByViewMatrix,
	transformNormalToView,
	transmission,
	transpose,
	triNoise3D,
	triplanarTexture,
	triplanarTextures,
	trunc,
	uint,
	uintBitsToFloat,
	uniform,
	uniformArray,
	uniformCubeTexture,
	uniformFlow,
	uniformGroup,
	uniformTexture,
	unpack4xI8,
	unpack4xU8,
	unpackHalf2x16,
	unpackNormal,
	unpackOctahedralToNormal,
	unpackRGBToNormal,
	unpackSnorm2x16,
	unpackSnorm4x8,
	unpackUnorm2x16,
	unpackUnorm4x8,
	unpremultiplyAlpha,
	userData,
	uv: uv$1,
	uvec2,
	uvec3,
	uvec4,
	varying,
	varyingProperty,
	vec2,
	vec3,
	vec4,
	vectorComponents,
	velocity,
	velocityViewZ,
	vertexColor,
	vertexIndex,
	vertexStage,
	vibrance,
	viewZToLogarithmicDepth,
	viewZToOrthographicDepth,
	viewZToPerspectiveDepth,
	viewZToReversedOrthographicDepth,
	viewZToReversedPerspectiveDepth,
	viewport,
	viewportCoordinate,
	viewportDepthTexture,
	viewportLinearDepth,
	viewportMipTexture,
	viewportOpaqueMipTexture,
	viewportSafeUV,
	viewportSharedTexture,
	viewportSize,
	viewportTexture,
	viewportUV,
	vogelDiskSample,
	wgsl,
	wgslFn,
	workgroupArray,
	workgroupBarrier,
	workgroupId,
	workingLuminanceCoefficients,
	workingToColorSpace,
	xor
});
export { FrontFacingNode as $, drawIndex as $a, mix as $c, reflectView as $d, spherizeUV as $f, clearcoatNormalView as $i, mx_srgb_texture_to_lin_rec709 as $l, vibrance as $m, UniformNode as $n, hue as $o, textureMatrix as $p, backgroundIntensity as $r, mat2 as $s, PI2 as $t, overrideNodes as $u, ComputeNode as A, defaultShaderStages as Aa, materialOpacity as Ac, posterize as Ad, setCurrentStack as Af, bvec2 as Ai, mx_hsvtorgb as Al, unpackOctahedralToNormal as Am, StackNode as An, getParallaxCorrectNormal as Ao, subgroupOr as Ap, any as Ar, label as As, NodeError as At, normalize as Au, D_GGX_Anisotropic as B, diffuseColor as Ba, materialShininess as Bc, quadSwapX as Bd, shiftRight as Bf, cameraPosition as Bi, mx_place2d as Bl, uvec3 as Bm, SubBuildNode as Bn, ggxIntegration as Bo, tangentView as Bp, atomicFunc as Br, lightViewPosition as Bs, OnAfterRenderPipeline as Bt, objectWorldMatrix as Bu, BypassNode as C, dFdx as Ca, materialLineDashOffset as Cc, positionGeometry as Cd, saturate as Cf, workingToColorSpace as Ch, bufferAttribute as Ci, mx_fractal_noise_float as Cl, uniformFlow as Cm, Schlick_to_F0 as Cn, gain as Co, subgroupExclusiveMul as Cp, all as Cr, isBackgroundDepth as Cs, MaterialReferenceNode as Ct, normalGeometry as Cu, Color4 as D, decrement as Da, materialLineWidth as Dc, positionViewDirection as Dd, screenSize as Df, builtinIndirectSpecularContext as Di, mx_fractal_noise_vec4 as Dl, unpack4xU8 as Dm, ShadowNode as Dn, getDistanceAttenuation as Do, subgroupMax as Dp, anisotropy as Dr, ivec3 as Ds, ModelNode as Dt, normalViewGeometry as Du, CodeNode as E, debug as Ea, materialLineScale as Ec, positionView as Ed, screenDPR as Ef, builtinIndirectDiffuseContext as Ei, mx_fractal_noise_vec3 as El, unpack4xI8 as Em, ShadowBaseNode as En, getCurrentStack as Eo, subgroupIndex as Ep, and as Er, ivec2 as Es, MemberNode as Et, normalView as Eu, Continue as F, depth as Fa, materialRetroreflectivity as Fc, premultiplyAlpha as Fd, shapeCircle as Ff, call as Fi, mx_modulo as Fl, unpackUnorm4x8 as Fm, StorageStructNode as Fn, getShIrradianceAt as Fo, subgroupSize as Fp, atan as Fr, lightPosition as Fs, NodeUpdateType as Ft, objectGroup as Fu, EPSILON as G, directionToFaceDirection as Ga, materialThickness as Gc, rangeFogFactor as Gd, sinh as Gf, cameraWorldMatrix as Gi, mx_rgbtohsv as Gl, vec3 as Gm, Texture3DNode as Gn, greaterThan as Go, texture3D as Gp, atomicStore as Gr, localId as Gs, OnFrameUpdate as Gt, oscSawtooth as Gu, DeferredNode as H, diffuseRoughness as Ha, materialSpecularColor as Hc, radians as Hd, sign as Hf, cameraProjectionMatrixInverse as Hi, mx_ramp4 as Hl, varying as Hm, Switch as Hn, glsl as Ho, tangentWorld as Hp, atomicMax as Hr, lights as Hs, OnBeforeMaterialUpdate as Ht, or as Hu, ConvertNode as I, depthPass as Ia, materialRotation as Ic, projectionDepth as Id, sharedUniformGroup as If, cameraFar as Ii, mx_multiply as Il, unpremultiplyAlpha as Im, StorageTexture3DNode as In, getTextureType as Io, subgroupXor as Ip, atanh as Ir, lightProjectionUV as Is, NodeUtils as It, objectPosition as Iu, EventNode as J, dither as Ja, maxMipLevel as Jc, reference$1 as Jd, smoothstepElement as Jf, ceil as Ji, mx_safepower as Jl, velocity as Jm, Three_Nodes as Jn, hash as Jo, textureBarrier as Jp, attenuationColor as Jr, lodTransitionState as Js, OperatorNode as Jt, oscTriangle as Ju, EnvironmentBRDF as K, dispersion as Ka, materialTransmission as Kc, reciprocal as Kd, skinning as Kf, cbrt as Ki, mx_rotate2d as Kl, vec4 as Km, TextureNode as Kn, greaterThanEqual as Ko, texture3DLevel as Kp, atomicSub as Kr, lodDither as Ks, OnMaterialUpdate as Kt, oscSine as Ku, CubeTextureNode as L, depthToViewZ as La, materialRoughness as Lc, property as Ld, sheen as Lf, cameraIndex as Li, mx_noise_float as Ll, userData as Lm, StorageTextureNode as Ln, getTypeFromLength as Lo, tan as Lp, atomicAdd as Lr, lightShadowMatrix as Ls, NormalMapNode as Lt, objectRadius as Lu, Const as M, degrees as Ma, materialReference as Mc, pow2 as Md, shaderStages as Mf, bvec4 as Mi, mx_ifgreater as Ml, unpackSnorm2x16 as Mm, StorageBufferAttribute as Mn, getScreenPosition as Mo, subgroupShuffleDown as Mp, asin as Mr, lengthSq as Ms, NodeMaterialObserver as Mt, notEqual as Mu, ConstNode as N, deltaTime as Na, materialReflectivity as Nc, pow3 as Nd, shadow as Nf, bypass as Ni, mx_ifgreatereq as Nl, unpackSnorm4x8 as Nm, StorageBufferNode as Nn, getScreenPositionAndDepth as No, subgroupShuffleUp as Np, asinh as Nr, lessThan as Ns, NodeShaderStage as Nt, numWorkgroups as Nu, ColorSpaceNode as O, decrementBefore as Oa, materialMetalness as Oc, positionWorld as Od, screenUV as Of, builtinShadowContext as Oi, mx_frame as Ol, unpackHalf2x16 as Om, SplitNode as On, getGeometryRoughness as Oo, subgroupMin as Op, anisotropyB as Or, ivec4 as Os, Node as Ot, normalWorld as Ou, ContextNode as P, densityFogFactor as Pa, materialRefractionRatio as Pc, pow4 as Pd, shadowPositionWorld as Pf, cache as Pi, mx_invert as Pl, unpackUnorm2x16 as Pm, StorageInstancedBufferAttribute as Pn, getScreenPositionFromClip as Po, subgroupShuffleXor as Pp, assign as Pr, lessThanEqual as Ps, NodeType as Pt, objectDirection as Pu, Fn as Q, dot4U8Packed as Qa, min as Qc, reflectVector as Qd, sphericalGaussianBlur as Qf, clearcoat as Qi, mx_splittb as Ql, vertexStage as Qm, UniformGroupNode as Qn, highpModelViewMatrix as Qo, textureLoad as Qp, backgroundBlurriness as Qr, luminance as Qs, PI as Qt, overrideNode as Qu, DFGLUT as R, determinant as Ra, materialSheen as Rc, quadBroadcast as Rd, sheenRoughness as Rf, cameraNear as Ri, mx_noise_vec3 as Rl, uv$1 as Rm, StructNode as Rn, getViewPosition as Ro, tangentGeometry as Rp, atomicAnd as Rr, lightTargetDirection as Rs, Object3DNode as Rt, objectScale as Ru, BumpMapNode as S, cubeTextureBase as Sa, materialLightMap as Sc, pointWidth as Sd, samplerComparison as Sf, workingLuminanceCoefficients as Sh, buffer as Si, mx_divide as Sl, uniformCubeTexture as Sm, SampleNode as Sn, fwidth as So, subgroupExclusiveAdd as Sp, agxToneMapping as Sr, isArrayAsParameter as Ss, MaterialNode as St, normalFlat as Su, ClippingNode as T, dashSize as Ta, materialLineGapSize as Tc, positionPrevious as Td, screenCoordinate as Tf, builtinAOContext as Ti, mx_fractal_noise_vec2 as Tl, uniformTexture as Tm, ShaderNode as Tn, getConstNodeType as To, subgroupInclusiveMul as Tp, ambientOcclusion as Tr, isolate as Ts, MaxMipLevelNode as Tt, normalMap as Tu, Discard as U, directPointLight as Ua, materialSpecularIntensity as Uc, rand as Ud, sin as Uf, cameraViewMatrix as Ui, mx_ramplr as Ul, varyingProperty as Um, TBNViewMatrix as Un, glslFn as Uo, tanh as Up, atomicMin as Ur, linearDepth as Us, OnBeforeObjectUpdate as Ut, orthographicDepthToViewZ as Uu, DebugNode as V, diffuseContribution as Va, materialSpecular as Vc, quadSwapY as Vd, shininess as Vf, cameraProjectionMatrix as Vi, mx_power as Vl, uvec4 as Vm, SubgroupFunctionNode as Vn, globalId as Vo, tangentViewFrame as Vp, atomicLoad as Vr, lightingContext as Vs, OnBeforeFrameUpdate as Vt, oneMinus as Vu, EON_DirectionalAlbedo as W, directionToColor as Wa, materialSpecularStrength as Wc, range as Wd, sinc as Wf, cameraViewport as Wi, mx_ramptb as Wl, vec2 as Wm, TWO_PI as Wn, grayscale as Wo, texture as Wp, atomicOr as Wr, linearToneMapping as Ws, OnBeforeRenderPipeline as Wt, orthonormalBasis as Wu, F_Schlick as X, dot as Xa, mergeContext as Xc, referenceBuffer as Xd, specularColorBlended as Xf, cineonToneMapping as Xi, mx_smoothstep as Xl, vertexColor as Xm, ToonOutlinePassNode as Xn, hashString as Xo, textureBicubicLevel as Xp, attribute as Xr, log2 as Xs, OverrideContextNode as Xt, outputStruct as Xu, ExpressionNode as Y, div as Ya, mediumpModelViewMatrix as Yc, referenceAttribute as Yd, specularColor as Yf, checker as Yi, mx_separate as Yl, velocityViewZ as Ym, ToneMappingNode as Yn, hashArray as Yo, textureBicubic as Yp, attenuationDistance as Yr, log as Ys, OutputStructNode as Yt, output as Yu, FlipNode as Z, dot4I8Packed as Za, metalness as Zc, reflect as Zd, specularF90 as Zf, clamp as Zi, mx_splitlr as Zl, vertexIndex as Zm, UniformArrayNode as Zn, highpModelNormalViewMatrix as Zo, textureLevel as Zp, attributeArray as Zr, logarithmicDepthToViewZ as Zs, PCFShadowFilter as Zt, overloadingFn as Zu, BlendMode as _, countLeadingZeros as _a, materialEnvRotation as _c, pcurve as _d, sRGBTransferEOTF as _f, wgsl as _h, blendColor as _i, mx_add as _l, trunc as _m, RenderOutputNode as _n, fog as _o, subgroupAny as _p, acos as _r, invocationSubgroupIndex as _s, LightingNode as _t, nodeObjectAssignable as _u, AssignNode as a, color as aa, materialAnisotropy as ac, packNormalToOctahedral as ad, remap as af, viewport as ah, billboarding as ai, modelRadius as al, toneMappingExposure as am, PointLightNode as an, equirectUV as ao, stepElement as ap, Var as ar, instanceIndex as as, If as at, mx_worley_noise_float as au, BufferNode as b, cross as ba, materialIridescenceIOR as bc, pointShadow as bd, sample as bf, workgroupBarrier as bh, blendScreen as bi, mx_cell_noise_vec3 as bl, uniform as bm, Return as bn, frameId as bo, subgroupBroadcastFirst as bp, addMethodChaining as br, iridescenceIOR as bs, LoopNode as bt, nodeProxyAssignable as bu, BRDF_EON as c, compute as ca, materialAttenuationDistance as cc, packSnorm4x8 as cd, renderOutput as cf, viewportLinearDepth as ch, bitOr as ci, modelViewPosition as cl, transformNormal as cm, PointUVNode as cn, exponentialHeightFogFactor as co, storageStruct as cp, VelocityNode as cr, instancedDynamicBufferAttribute as cs, InspectorBase as ct, mx_worley_noise_vec2 as cu, BRDF_Sheen as d, context as da, materialClearcoatRoughness as dc, parabola as dd, retroreflectivity as df, viewportSafeUV as dh, bitangentLocal as di, modelWorldMatrixInverse as dl, transformNormalToView as dm, RTTNode as dn, faceForward as do, struct as dp, ViewportDepthTextureNode as dr, intBitsToFloat as ds, IsolateNode as dt, negate as du, clearcoatRoughness as ea, mat3 as ec, pack4xI8 as ed, reflector as ef, viewZToLogarithmicDepth as eh, backgroundRotation as ei, mixElement as el, textureSize as em, PMREMNode as en, dynamicBufferAttribute as eo, split as ep, UnpackFloatNode as er, increment as es, FunctionCallNode as et, mx_subtract as eu, BarrierNode as f, convert as fa, materialColor as fc, parallaxDirection as fd, rotate as ff, viewportSharedTexture as fh, bitangentView as fi, morphColor as fl, transmission as fm, RangeNode as fn, faceforward as fo, sub as fp, ViewportSharedTextureNode as fr, interleavedGradientNoise as fs, JoinNode as ft, negateOnBackSide as fu, BitcountNode as g, cosh as ga, materialEnvIntensity as gc, passTexture as gd, rtt as gf, vogelDiskSample as gh, blendBurn as gi, mx_aastep as gl, triplanarTextures as gm, ReflectorNode as gn, floor as go, subgroupAnd as gp, acesFilmicToneMapping as gr, invocationLocalIndex as gs, LightingContextNode as gt, nodeObject as gu, BitcastNode as h, cos as ha, materialEmissive as hc, pass as hd, round as hf, viewportUV as hh, bitcast as hi, mul as hl, triplanarTexture as hm, ReferenceNode as hn, floatBitsToUint as ho, subgroupAll as hp, abs as hr, inversesqrt as hs, LTC_Uv as ht, nodeImmutable as hu, ArrayNode as i, code as ia, materialAlphaTest as ic, packHalf2x16 as id, reinhardToneMapping as if, viewZToReversedPerspectiveDepth as ih, bentNormalView as ii, modelPosition as il, toneMapping as im, PassNode as in, equirectDirection as io, step as ip, V_GGX_SmithCorrelated_Anisotropic as ir, instanceColor as is, INFINITY as it, mx_unifiednoise3d as iu, ConditionalNode as j, defined as ja, materialPointSize as jc, pow as jd, setName as jf, bvec3 as ji, mx_ifequal as jl, unpackRGBToNormal as jm, StackTrace as jn, getRoughness as jo, subgroupShuffle as jp, array as jr, length as js, NodeMaterial as jt, not as ju, ComputeBuiltinNode as k, defaultBuildStages as ka, materialNormal as kc, positionWorldDirection as kd, select as kf, bumpMap as ki, mx_heighttonormal as kl, unpackNormal as km, Stack as kn, getNormalFromDepth as ko, subgroupMul as kp, anisotropyT as kr, js as ks, NodeAccess as kt, normalWorldGeometry as ku, BRDF_GGX as l, computeKernel as la, materialClearcoat as lc, packUnorm2x16 as ld, rendererReference as lf, viewportMipTexture as lh, bitXor as li, modelViewProjection as ll, transformNormalByInverseViewMatrix as lm, PropertyNode as ln, expression as lo, storageTexture as lp, VertexColorNode as lr, instancedMesh as ls, InspectorNode as lt, mx_worley_noise_vec3 as lu, BasicShadowFilter as m, convertToTexture as ma, materialDispersion as mc, parameter as md, roughness as mf, viewportTexture as mh, bitangentWorld as mi, mrt as ml, triNoise3D as mm, ReferenceBaseNode as mn, floatBitsToInt as mo, subgroupAdd as mp, WorkgroupInfoNode as mr, inverseSqrt as ms, LTC_Evaluate_Volume as mt, nodeArray as mu, AnalyticLightNode as n, clipping as na, matcapUV as nc, pack4xU8 as nd, refractVector as nf, viewZToPerspectiveDepth as nh, batchColor as ni, modelDirection as nl, thickness as nm, Packed4x8IntegerNode as nn, emissive as no, sqrt as np, VSMShadowFilter as nr, inspect as ns, FunctionOverloadingNode as nt, mx_transform_uv as nu, AtomicFunctionNode as o, colorSpaceToWorking as oa, materialAnisotropyVector as oc, packNormalToRGB as od, remapClamp as of, viewportCoordinate as oh, bitAnd as oi, modelScale as ol, toonOutlinePass as om, PointShadowFilter as on, exp as oo, storage as op, VarNode as or, instancedArray as os, IndexNode as ot, mx_worley_noise_float_2d as ou, BasicPointShadowFilter as p, convertColorSpace as pa, materialDiffuseRoughness as pc, parallaxUV as pd, rotateUV as pf, viewportSize as ph, bitangentViewFrame as pi, morphReference as pl, transpose as pm, ReferenceAttributeNode as pn, float as po, subBuild as pp, ViewportTextureNode as pr, inverse as ps, LTC_Evaluate as pt, neutralToneMapping as pu, EnvironmentBRDF_MultiScattering as q, distance as qa, max as qc, reference as qd, smoothstep as qf, cdl as qi, mx_rotate3d as ql, vectorComponents as qm, TextureSizeNode as qn, hardwareClipping as qo, texture3DLoad as qp, atomicXor as qr, lodTransition as qs, OnObjectUpdate as qt, oscSquare as qu, ArrayElementNode as r, clippingAlpha as ra, materialAO as rc, pack4xU8Clamp as rd, refractView as rf, viewZToReversedOrthographicDepth as rh, batchIndirectIndex as ri, modelNormalMatrix as rl, time as rm, ParameterNode as rn, equal as ro, stack as rp, V_GGX_SmithCorrelated as rr, instance as rs, HALF_PI as rt, mx_unifiednoise2d as ru, AttributeNode as s, colorToDirection as sa, materialAttenuationColor as sc, packSnorm2x16 as sd, renderGroup as sf, viewportDepthTexture as sh, bitNot as si, modelViewMatrix as sl, transformDirection as sm, PointShadowNode as sn, exp2 as so, storageBarrier as sp, VaryingNode as sr, instancedBufferAttribute as ss, InputNode as st, mx_worley_noise_float_3d as su, AONode as t, clipSpace as ta, mat4 as tc, pack4xI8Clamp as td, refract as tf, viewZToOrthographicDepth as th, batch as ti, mod as tl, textureStore as tm, PackFloatNode as tn, element as to, spritesheetUV as tp, UserDataNode as tr, incrementBefore as ts, FunctionNode as tt, mx_timer as tu, BRDF_Lambert as u, computeSkinning as ua, materialClearcoatNormal as uc, packUnorm4x8 as ud, replaceDefaultUV as uf, viewportOpaqueMipTexture as uh, bitangentGeometry as ui, modelWorldMatrix as ul, transformNormalByViewMatrix as um, QuadMesh as un, faceDirection as uo, storageTexture3D as up, ViewportDepthNode as ur, int as us, IrradianceNode as ut, mx_worley_noise_vec3_style as uu, Break as v, countOneBits as va, materialIOR as vc, perspectiveDepthToViewZ as vd, sRGBTransferOETF as vf, wgslFn as vh, blendDodge as vi, mx_atan2 as vl, uint as vm, RendererReferenceNode as vn, fract as vo, subgroupBallot as vp, acosh as vr, ior as vs, LightsNode as vt, nodeObjects as vu, ChainMap as w, dFdy as wa, materialLineDashSize as wc, positionLocal as wd, saturation as wf, xor as wh, builtin as wi, mx_fractal_noise_float_2d as wl, uniformGroup as wm, SetNode as wn, gapSize as wo, subgroupInclusiveAdd as wp, alphaT as wr, isDepthInFront as ws, MathNode as wt, normalLocal as wu, BuiltinNode as x, cubeTexture as xa, materialIridescenceThickness as xc, pointUV as xd, sampler as xf, workgroupId as xh, bool as xi, mx_contrast as xl, uniformArray as xm, RotateNode as xn, frontFacing as xo, subgroupElect as xp, addNodeElement as xr, iridescenceThickness as xs, MRTNode as xt, nodeProxyConstructor as xu, BufferAttributeNode as y, countTrailingZeros as ya, materialIridescence as yc, pmremTexture as yd, safeHalfFloat as yf, workgroupArray as yh, blendOverlay as yi, mx_cell_noise_float as yl, uintBitsToFloat as ym, RendererUtils as yn, frameGroup as yo, subgroupBroadcast as yp, add as yr, iridescence as ys, Loop as yt, nodeProxy as yu, D_GGX as z, difference as za, materialSheenRoughness as zc, quadSwapDiagonal as zd, shiftLeft as zf, cameraNormalMatrix as zi, mx_noise_vec4 as zl, uvec2 as zm, StructTypeNode as zn, ggxConvolution as zo, tangentLocal as zp, atomicExchange as zr, lightTargetPosition as zs, OnAfterObjectUpdate as zt, objectViewPosition as zu };
