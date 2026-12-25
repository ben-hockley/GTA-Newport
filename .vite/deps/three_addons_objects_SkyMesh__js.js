import { Dr as LinearFilter, Ls as Vector3, R as BoxGeometry, Rs as Vector4, Zr as Mesh, et as Color, fo as RepeatWrapping, hc as warnOnce, jr as LinearMipmapLinearFilter, oo as RedFormat } from "./three.core-DWSKwSa4.js";
import { $c as mix, Au as normalize, Bi as cameraPosition, Gm as vec3, Hm as varying, Km as vec4, Od as positionWorld, Ot as Node, Q as Fn, Qc as min, Rm as uv$1, Wm as vec2, Xa as dot, Xs as log2, Zi as clamp, _r as acos, at as If, bm as uniform, fp as sub, gf as rtt, go as floor, gu as nodeObject, hl as mul, hr as abs, jt as NodeMaterial, ll as modelViewProjection, ms as inverseSqrt, np as sqrt, oo as exp, po as float, qc as max, qf as smoothstep, rm as time, vo as fract, yr as add, yt as Loop } from "./three.nodes-83EPDMqo.js";
import "./three_webgpu.js";
// node_modules/three/examples/jsm/objects/SkyMesh.js
var NOISE_SIZE = 512;
var NOISE_CELLS = 32;
var OCTAVE_LEVEL = 1.0566;
var _viewport = /*@__PURE__*/ new Vector4();
function deprecateValue(uniform, message) {
	let value = uniform.value;
	Object.defineProperty(uniform, "value", {
		get: () => value,
		set: (newValue) => {
			warnOnce(message);
			value = newValue;
		}
	});
}
var gradient = /*@__PURE__*/ Fn(([i]) => {
	const p = fract(i.mod(NOISE_CELLS).xyx.mul(vec3(.1031, .103, .0973))).toVar();
	p.addAssign(dot(p, p.yzx.add(33.33)));
	return fract(p.xx.add(p.yz).mul(p.zy)).mul(2).sub(1);
}, {
	i: "vec2",
	return: "vec2"
});
var noise = /*@__PURE__*/ Fn(([p]) => {
	const i = floor(p);
	const f = fract(p);
	const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10));
	const a = dot(gradient(i), f);
	const b = dot(gradient(i.add(vec2(1, 0))), f.sub(vec2(1, 0)));
	const c = dot(gradient(i.add(vec2(0, 1))), f.sub(vec2(0, 1)));
	const d = dot(gradient(i.add(vec2(1, 1))), f.sub(vec2(1, 1)));
	return mix(mix(a, b, u.x), mix(c, d, u.x), u.y).mul(1.6);
}, {
	p: "vec2",
	return: "float"
});
/**
* The sky in a given direction, as drawn by {@link SkyMesh}. It can be sampled by direction on its own, for example to
* render an environment map.
*
* ```js
* const skyNode = sky( directionNode );
* skyNode.sunPosition.value.copy( sunDirection );
* material.colorNode = skyNode;
* ```
*
* @augments Node
* @three_import import { sky } from 'three/addons/objects/SkyMesh.js';
*/
var SkyNode = class extends Node {
	static get type() {
		return "SkyNode";
	}
	/**
	* Constructs a new sky node.
	*
	* @param {Node<vec3>} directionNode - The direction to sample the sky in.
	*/
	constructor(directionNode) {
		super("vec4");
		/**
		* The direction to sample the sky in.
		*
		* @type {Node<vec3>}
		*/
		this.directionNode = directionNode;
		/**
		* The atmospheric turbidity which controls the amount of haze.
		* Higher values produce a hazier sky.
		*
		* @type {UniformNode<float>}
		* @deprecated since r188. Multiply {@link SkyMesh#mieCoefficient} by turbidity / 2 instead.
		*/
		this.turbidity = uniform(2);
		deprecateValue(this.turbidity, "SkyNode: \"turbidity\" has been deprecated. Multiply \"mieCoefficient\" by turbidity / 2 instead.");
		/**
		* The strength of Rayleigh scattering by air molecules
		* which is responsible for the blue color of the sky.
		* Higher values produce a brighter sky.
		*
		* @type {UniformNode<float>}
		*/
		this.rayleigh = uniform(1);
		/**
		* The strength of Mie scattering by aerosol particles
		* which controls the intensity of the glow around the sun.
		* Higher values produce a brighter glow.
		*
		* @type {UniformNode<float>}
		*/
		this.mieCoefficient = uniform(.005);
		/**
		* The directionality of Mie scattering which controls
		* the size of the glow around the sun. Values closer to `1`
		* produce a smaller and more concentrated halo.
		*
		* @type {UniformNode<float>}
		*/
		this.mieDirectionalG = uniform(.8);
		/**
		* How much more directional Mie scattering is for blue than for red.
		* Blue uses {@link SkyMesh#mieDirectionalG} plus this value, red uses
		* it minus this value. Dust grains like those on Mars scatter blue
		* into a tighter halo around the sun, which turns sunsets blue.
		*
		* @type {UniformNode<float>}
		*/
		this.mieDirectionalGSpread = uniform(0);
		/**
		* The color of Mie scattering which defines the spectrum of
		* the haze around the sun and along the horizon. The default
		* value represents the atmosphere of Earth.
		*
		* @type {UniformNode<vec3>}
		*/
		this.mieColor = uniform(new Color(.451084, .681483, 1));
		/**
		* The albedo of aerosol particles, the part of the light they scatter
		* instead of absorbing. White particles absorb nothing, like the haze
		* on Earth. Tinted particles, like the dust on Mars, give the haze
		* their color.
		*
		* @type {UniformNode<vec3>}
		*/
		this.mieAlbedo = uniform(new Color(1, 1, 1));
		/**
		* The strength of atmospheric absorption. Higher values remove
		* more of {@link SkyMesh#absorptionColor} from the sunlight and
		* tint the sky in the complementary color.
		*
		* @type {UniformNode<float>}
		*/
		this.absorptionScale = uniform(1);
		/**
		* The wavelengths absorbed by the atmosphere along the path of
		* the sunlight. The default value represents the ozone layer
		* of Earth.
		*
		* @type {UniformNode<vec3>}
		*/
		this.absorptionColor = uniform(new Color(.3125, 1, .04375));
		/**
		* The sun position uniform.
		*
		* @type {UniformNode<vec3>}
		*/
		this.sunPosition = uniform(new Vector3());
		/**
		* The size of the sun disc relative to the sun seen from Earth.
		*
		* @type {UniformNode<float>}
		*/
		this.sunSize = uniform(1);
		/**
		* The cloud scale uniform.
		*
		* @type {UniformNode<float>}
		*/
		this.cloudScale = uniform(2e-4);
		/**
		* The cloud speed uniform.
		*
		* @type {UniformNode<float>}
		*/
		this.cloudSpeed = uniform(2e-5);
		/**
		* The cloud coverage uniform.
		*
		* @type {UniformNode<float>}
		*/
		this.cloudCoverage = uniform(.4);
		/**
		* The cloud density uniform.
		*
		* @type {UniformNode<float>}
		*/
		this.cloudDensity = uniform(.4);
		/**
		* The cloud elevation uniform.
		*
		* @type {UniformNode<float>}
		*/
		this.cloudElevation = uniform(.5);
		/**
		* Whether to render the solar disc.
		*
		* @type {UniformNode<float>}
		*/
		this.showSunDisc = uniform(1);
		/**
		* The node holding the baked cloud noise.
		*
		* @private
		* @type {RTTNode}
		*/
		this._noiseTexture = rtt(noise(uv$1().mul(NOISE_CELLS)), NOISE_SIZE, NOISE_SIZE, {
			format: RedFormat,
			depthBuffer: false,
			generateMipmaps: true,
			minFilter: LinearMipmapLinearFilter,
			magFilter: LinearFilter,
			wrapS: RepeatWrapping,
			wrapT: RepeatWrapping,
			autoUpdate: false
		});
	}
	setup() {
		const noiseTexture = this._noiseTexture;
		const pixelAngle = uniform(.001).onRenderUpdate(({ renderer, camera }) => {
			const renderTarget = renderer.getRenderTarget();
			const height = renderTarget !== null ? renderTarget.viewport.w : renderer.getViewport(_viewport).w * renderer.getPixelRatio();
			return 2 / (camera.projectionMatrix.elements[5] * height);
		});
		const viewDirection = new Vector3(0, 0, -1);
		const cameraDirection = uniform(viewDirection).onRenderUpdate(({ camera }) => viewDirection.setFromMatrixColumn(camera.matrixWorld, 2).negate());
		return Fn(() => {
			const totalRayleigh = vec3(5804542996261093e-21, 13562911419845635e-21, 30265902468824876e-21);
			const MieConst = float(407904795438610.94);
			const cutoffAngle = float(1.6110731556870734);
			const steepness = float(1.5);
			const EE = float(1e3);
			const sunDirection = normalize(this.sunPosition);
			const vSunDirection = varying(sunDirection);
			const angle = sunDirection.y;
			const zenithAngleCos = clamp(angle, -1, 1);
			const sunIntensity = EE.mul(max(0, float(1).sub(exp(cutoffAngle.sub(acos(zenithAngleCos)).div(steepness).negate()))));
			const sunCos = max(0, angle);
			const sunOzoneAirMass = float(1).div(sqrt(sunCos.mul(sunCos).add(.004)));
			const ozoneExtinction = this.absorptionColor.mul(this.absorptionScale.mul(.016));
			const vSunE = varying(exp(ozoneExtinction.mul(sunOzoneAirMass).negate()).mul(sunIntensity));
			const sunfade = float(1).sub(clamp(float(1).sub(exp(sunDirection.y)), 0, 1));
			const rayleighCoefficient = max(0, this.rayleigh.sub(float(1).sub(sunfade)));
			const betaR = totalRayleigh.mul(rayleighCoefficient);
			const vBetaR = varying(betaR);
			const concentration = float(.2).mul(this.turbidity).mul(1e-17);
			const betaMExt = float(.434).mul(concentration).mul(MieConst).mul(this.mieCoefficient).mul(this.mieColor);
			const betaM = betaMExt.mul(this.mieAlbedo);
			const vBetaM = varying(betaM);
			const vBetaMExt = varying(betaMExt);
			const sunCloudCos = max(0, angle.add(.03));
			const sunCloudAirMass = float(2).div(sunCloudCos.add(sqrt(sunCloudCos.mul(sunCloudCos).add(.012))));
			const vSunFex = varying(exp(betaR.mul(4600).add(betaMExt.mul(190)).mul(sunCloudAirMass).negate()));
			const rayleighZenithLength = float(8400);
			const mieZenithLength = float(1250);
			const sunAngularRadius = float(.009308389071322325);
			const THREE_OVER_SIXTEENPI = float(.05968310365946075);
			const ONE_OVER_FOURPI = float(.07957747154594767);
			const direction = normalize(this.directionNode);
			const cosZenith = max(0, direction.y);
			const inverse = float(1).div(cosZenith.add(float(.02739).div(cosZenith.mul(cosZenith.mul(26).add(18.6)).add(1))));
			const sR = rayleighZenithLength.mul(inverse);
			const sM = mieZenithLength.mul(inverse);
			const Fex = exp(mul(vBetaR, sR).add(mul(vBetaMExt, sM)).negate());
			const cosTheta = dot(direction, vSunDirection);
			const horizonMask = smoothstep(-.15, 0, direction.y);
			const c = cosTheta.mul(horizonMask).mul(.5).add(.5);
			const rPhase = THREE_OVER_SIXTEENPI.mul(float(1).add(c.mul(c)));
			const betaRTheta = vBetaR.mul(rPhase);
			const g = clamp(this.mieDirectionalG.add(this.mieDirectionalGSpread.mul(vec3(-1, 0, 1))), -.99, .99);
			const g2 = g.mul(g);
			const invSqrt = inverseSqrt(max(vec3(1e-4), float(1).sub(float(2).mul(g).mul(cosTheta)).add(g2)));
			const mPhase = ONE_OVER_FOURPI.mul(float(1).sub(g2)).mul(invSqrt.mul(invSqrt).mul(invSqrt)).mul(smoothstep(-.06, 0, direction.y));
			const betaMTheta = vBetaM.mul(mPhase);
			const betaScatOverExt = add(betaRTheta, betaMTheta).div(add(vBetaR, vBetaMExt));
			const LinBase = max(vec3(0), vSunE.mul(betaScatOverExt).mul(sub(1, Fex)));
			const Lin = LinBase.mul(sqrt(LinBase)).toVar();
			const sunHorizon = clamp(sub(1, vSunDirection.y), 0, 1);
			const sunHorizon2 = sunHorizon.mul(sunHorizon);
			Lin.mulAssign(mix(vec3(1), sqrt(max(vec3(0), vSunE.mul(betaScatOverExt).mul(Fex))), sunHorizon2.mul(sunHorizon2).mul(sunHorizon)));
			const L0 = vec3(.1).mul(Fex);
			const sunRadius = sunAngularRadius.mul(this.sunSize);
			const mu2 = clamp(sub(1, sub(1, cosTheta).mul(2).div(sunRadius.mul(sunRadius))), 0, 1);
			const mu = sqrt(mu2);
			const sundisc = smoothstep(0, .1, mu2).mul(vec3(.561, .479, .3568).add(vec3(.6585, .7815, .9648).mul(mu))).mul(this.showSunDisc).mul(smoothstep(-.002, .002, direction.y));
			const sundiscColor = min(vSunE.mul(Fex), 80).mul(760).mul(sundisc);
			const skyInscatter = Lin.mul(.04).add(vec3(0, 3e-4, 75e-5)).toVar();
			const texColor = skyInscatter.add(L0.mul(.04)).add(sundiscColor).toVar();
			const sampleNoise = (p, level) => noiseTexture.sample(p.div(NOISE_CELLS)).level(level).r;
			const hash = Fn(([i]) => {
				const p = fract(vec3(i.xyx).mul(.1031)).toVar();
				p.addAssign(dot(p, p.yzx.add(33.33)));
				return fract(p.x.add(p.y).mul(p.z));
			}, {
				i: "vec2",
				return: "float"
			});
			const vnoise = Fn(([p]) => {
				const i = floor(p);
				const f = fract(p);
				const u = f.mul(f).mul(sub(3, f.mul(2)));
				const a = hash(i);
				const b = hash(i.add(vec2(1, 0)));
				const c = hash(i.add(vec2(0, 1)));
				const d = hash(i.add(vec2(1, 1)));
				return mix(mix(a, b, u.x), mix(c, d, u.x), u.y).mul(2).sub(1);
			}, {
				p: "vec2",
				return: "float"
			});
			const nextOctave = (p, drift) => vec2(p.x.mul(.8).add(p.y.mul(.6)), p.y.mul(.8).sub(p.x.mul(.6))).mul(2.08).add(drift);
			const cloudShadow = (uv, drift, level) => {
				const p = uv.mul(600).toVar();
				const base = sampleNoise(p, level).mul(.58).toVar();
				p.assign(nextOctave(p, drift));
				base.addAssign(sampleNoise(p, level.add(OCTAVE_LEVEL)).mul(.32));
				return base.mul(.72).add(.5);
			};
			If(direction.y.greaterThan(0).and(this.cloudCoverage.greaterThan(0)), () => {
				const elevation = mix(1, .1, this.cloudElevation);
				const slabThickness = mix(.45, 1, smoothstep(.02, .2, direction.y)).mul(.26);
				const shellBase = float(2).div(sqrt(direction.y.mul(direction.y).add(.015)).add(direction.y));
				const topScale = add(1, slabThickness);
				const shellTop = topScale.mul(2).div(sqrt(direction.y.mul(direction.y).add(mul(.015, topScale))).add(direction.y));
				const driftUV = vec2(time.mul(this.cloudSpeed));
				const uvBase = direction.xz.mul(shellBase.div(elevation)).mul(this.cloudScale).add(driftUV);
				const uvTop = direction.xz.mul(shellTop.div(elevation)).mul(this.cloudScale).add(driftUV).add(vec2(.75, .3).mul(this.cloudScale));
				const shell = sqrt(direction.y.mul(direction.y).add(.015));
				const tangentialRate = shellBase.mul(.5);
				const radialRate = direction.y.mul(tangentialRate).add(sub(1, direction.y.mul(direction.y)).mul(tangentialRate).mul(tangentialRate).mul(direction.y.div(shell).add(1)));
				const footprint = pixelAngle.mul(max(dot(direction, cameraDirection), .05)).mul(max(tangentialRate, radialRate));
				const noiseLevel = log2(footprint.mul(this.cloudScale).mul(1200 * NOISE_SIZE / NOISE_CELLS).div(elevation).add(1e-8)).toVar();
				const evolve = time.mul(this.cloudSpeed).mul(200);
				const covEnv = this.cloudCoverage.mul(sub(1, this.cloudCoverage));
				const minThreshold = sub(1, min(1, this.cloudCoverage.add(covEnv.mul(.75))));
				const pBase = uvBase.mul(600).toVar();
				const macroBase = sampleNoise(pBase, noiseLevel).mul(.55).toVar();
				pBase.assign(nextOctave(pBase, evolve));
				macroBase.assign(macroBase.add(sampleNoise(pBase, noiseLevel.add(OCTAVE_LEVEL)).mul(.275)).mul(.72).add(.5));
				If(macroBase.add(.34).greaterThan(minThreshold), () => {
					const localCov = float(this.cloudCoverage).toVar();
					If(covEnv.greaterThan(.005), () => {
						const weather = vnoise(add(uvBase, uvTop).mul(75).add(vec2(2.1, 1.3)));
						localCov.assign(clamp(this.cloudCoverage.add(weather.mul(covEnv).mul(.65)), 0, 1));
					});
					const threshold = sub(1, localCov);
					If(localCov.greaterThan(.005).and(macroBase.add(.34).greaterThan(threshold)), () => {
						const pTop = uvTop.mul(600).toVar();
						const macroTop = sampleNoise(pTop, noiseLevel).mul(.55).toVar();
						pTop.assign(nextOctave(pTop, evolve));
						macroTop.assign(macroTop.add(sampleNoise(pTop, noiseLevel.add(OCTAVE_LEVEL)).mul(.275)).mul(.72).add(.5));
						If(max(macroBase, macroTop).add(.24).greaterThan(threshold), () => {
							const baseHit = smoothstep(threshold.sub(.12), threshold.add(.18), macroBase);
							const slopeDiff = macroTop.sub(macroBase);
							const hPeak = clamp(add(.5, slopeDiff.mul(.45).div(abs(slopeDiff).add(.12))), .15, .82);
							const hProbe = mix(hPeak, .18, baseHit.mul(.8));
							const pHit = nextOctave(mix(pBase, pTop, hProbe), evolve).toVar();
							const n3 = sampleNoise(pHit, noiseLevel.add(2 * OCTAVE_LEVEL)).toVar();
							pHit.assign(nextOctave(pHit, evolve));
							const n4 = sampleNoise(pHit, noiseLevel.add(3 * OCTAVE_LEVEL)).toVar();
							const detailFade = smoothstep(.025, .24, direction.y).toVar();
							const micro = float(0).toVar();
							const midMax = max(macroBase, macroTop).add(n3.mul(.12)).add(n4.mul(.06).mul(detailFade)).toVar();
							If(detailFade.greaterThan(.01).and(midMax.add(.1).greaterThan(threshold)), () => {
								pHit.assign(nextOctave(pHit, evolve));
								const n5 = sampleNoise(pHit, noiseLevel.add(4 * OCTAVE_LEVEL)).toVar();
								const ep = vec2(pHit.x.mul(.8).add(pHit.y.mul(.6)), pHit.y.mul(.8).sub(pHit.x.mul(.6))).mul(2.15).sub(evolve.mul(.7));
								const n6 = sampleNoise(ep, noiseLevel.add(5.3307)).toVar();
								const wispy = n5.mul(.65).add(n6.mul(.35));
								const billow = abs(n5).mul(.66).add(abs(n6).mul(.34)).sub(.46).mul(1.45);
								const bodyMask = smoothstep(threshold.sub(.01), threshold.add(.15), midMax);
								micro.assign(mix(wispy.mul(.09), billow.mul(.16), bodyMask));
							});
							const sculpt = n3.mul(.12).add(n4.mul(.06).add(micro).mul(detailFade)).toVar();
							const fieldBase = clamp(macroBase.add(sculpt.mul(mix(.9, .6, clamp(macroBase, 0, 1)))), 0, 1).toVar();
							const fieldTop = clamp(macroTop.add(sculpt.mul(mix(1.2, .8, clamp(macroTop, 0, 1)))), 0, 1).toVar();
							If(max(fieldBase, fieldTop).greaterThan(threshold), () => {
								const depthNorm = max(.18, sub(.88, threshold.mul(.88)));
								const pathStretch = float(1).div(max(direction.y, .28));
								const stepSigma = this.cloudDensity.mul(5.5).mul(mix(1, pathStretch, .55));
								const vis = float(1).toVar();
								const densitySum = float(0).toVar();
								const accumH = float(0).toVar();
								const accumTower = float(0).toVar();
								const accumField = float(0).toVar();
								Loop(4, ({ i }) => {
									const h = float(i).add(.5).mul(.25).toVar();
									const colNoise = mix(fieldBase, fieldTop, h).toVar();
									const colClamped = clamp(colNoise.sub(threshold).div(depthNorm), 0, 1).toVar();
									const towerHeight = colClamped.mul(2.25).div(add(1, colClamped.mul(1.25))).toVar();
									const baseShape = smoothstep(0, .13, h);
									const crownCap = smoothstep(0, .32, towerHeight.sub(h).add(.07));
									const localDensity = colClamped.mul(add(.45, baseShape.mul(.75))).mul(crownCap).toVar();
									const x = localDensity.mul(stepSigma).toVar();
									const stepTrans = float(1).div(add(1, x.add(x.mul(x).mul(.5)))).toVar();
									const w = vis.mul(sub(1, stepTrans)).toVar();
									accumH.addAssign(w.mul(h));
									accumTower.addAssign(w.mul(towerHeight));
									accumField.addAssign(w.mul(colNoise));
									vis.mulAssign(stepTrans);
									densitySum.addAssign(localDensity);
								});
								const horizonFade = smoothstep(0, add(.015, mul(.03, this.cloudElevation)), direction.y);
								const alpha = sub(1, exp(densitySum.mul(stepSigma).negate())).mul(horizonFade);
								If(alpha.greaterThan(.001), () => {
									const invW = float(1).div(max(sub(1, vis), 1e-4));
									const hEff = accumH.mul(invW);
									const towerEff = accumTower.mul(invW);
									const fieldEff = accumField.mul(invW);
									const uvHit = mix(uvBase, uvTop, hEff);
									const sunDist = mix(.95, .5, max(0, vSunDirection.y)).mul(sub(1.15, hEff.mul(.5)));
									const sunStep = vSunDirection.xz.mul(sunDist.div(elevation).mul(this.cloudScale));
									const sunRaw = cloudShadow(uvHit.add(sunStep), evolve, noiseLevel).toVar();
									const sunColDepth = clamp(sunRaw.sub(threshold).div(depthNorm), 0, 1).toVar();
									const sunTower = sunColDepth.mul(2.25).div(add(1, sunColDepth.mul(1.25)));
									const sunRise = max(0, vSunDirection.y).mul(.26);
									const shadow3D = max(0, sunTower.sub(hEff.add(sunRise)));
									const slopeShadow = max(0, sunRaw.sub(fieldEff));
									const overheadDepth = max(0, towerEff.sub(hEff));
									const tau = this.cloudDensity.mul(add(.7, this.cloudDensity.mul(1.3))).mul(shadow3D.mul(3.8).add(slopeShadow.mul(6)).add(overheadDepth.mul(mix(.8, 3, max(0, vSunDirection.y)))).add(sunColDepth.mul(.8)));
									const fwdInv = inverseSqrt(sub(1.5184, cosTheta.mul(1.44)));
									const hgFwd = min(fwdInv.mul(fwdInv).mul(fwdInv).mul(.4816), 4.5);
									const backInv = inverseSqrt(add(1.0625, cosTheta.mul(.5)));
									const hgBack = backInv.mul(backInv).mul(backInv).mul(.9375);
									const phase = mix(hgBack, hgFwd, .6);
									const optDepth = densitySum.mul(stepSigma);
									const powder = mix(sub(1, exp(optDepth.mul(-1.3)).mul(.36)), 1, max(0, cosTheta));
									const scatter = exp(tau.negate()).mul(phase).mul(powder).add(float(.48).div(tau.mul(.32).add(1)).mul(mix(1, min(phase, 1.3), .28)));
									const dayFactor = max(smoothstep(-.1, .02, vSunDirection.y), .03);
									const sunColor = vSunE.mul(vSunFex).mul(mix(.011, .028, smoothstep(0, .5, vSunDirection.y)));
									const ambientScat = vBetaR.mul(THREE_OVER_SIXTEENPI.mul(1.5)).add(vBetaM.mul(ONE_OVER_FOURPI)).div(add(vBetaR, vBetaMExt));
									const ambientBase = max(vec3(0), vSunE.mul(ambientScat).mul(sub(1, Fex)));
									const skyAmbientTop = ambientBase.mul(sqrt(ambientBase)).mul(.04).add(vec3(0, 3e-4, 75e-5));
									const baseAlbedo = mix(.42, .2, this.cloudDensity);
									const skyAccess = exp(overheadDepth.mul(add(.65, this.cloudDensity.mul(1.65))).negate());
									const heightBounce = add(baseAlbedo, sub(1.08, baseAlbedo).mul(skyAccess).mul(mix(.72, 1, hEff)));
									const cloudColor = skyAmbientTop.mul(heightBounce).add(sunColor.mul(scatter)).mul(dayFactor);
									const airFraction = mix(.35, .08, this.cloudElevation);
									const cloudOpticalDepth = dot(mul(vBetaR, sR).mul(airFraction).add(mul(vBetaMExt, sM).mul(min(1, airFraction.mul(2.5)))), vec3(.2126, .7152, .0722));
									const cloudTransmittance = exp(cloudOpticalDepth.negate());
									const aerialCloud = mix(skyInscatter, cloudColor, cloudTransmittance);
									texColor.assign(mix(texColor, aerialCloud, alpha));
								});
							});
						});
					});
				});
			});
			return vec4(texColor, 1);
		})();
	}
	/**
	* Frees the GPU-related resources allocated by this instance. Call this
	* method whenever the sky is no longer used in your app.
	*/
	dispose() {
		this._noiseTexture.dispose();
		super.dispose();
	}
};
/**
* Represents a skydome for scene backgrounds. Based on [A Practical Analytic Model for Daylight](https://www.researchgate.net/publication/220720443_A_Practical_Analytic_Model_for_Daylight)
* aka The Preetham Model, the de facto standard for analytical skydomes.
*
* Note that this class can only be used with {@link WebGPURenderer}.
* When using {@link WebGLRenderer}, use {@link Sky}.
*
* More references:
*
* - {@link http://simonwallner.at/project/atmospheric-scattering/}
* - {@link http://blenderartists.org/forum/showthread.php?245954-preethams-sky-impementation-HDR}
*
* ```js
* const sky = new SkyMesh();
* sky.scale.setScalar( 10000 );
* scene.add( sky );
* ```
*
* It can be useful to hide the sun disc when generating an environment map to avoid artifacts
*
* ```js
* // disable before rendering environment map
* sky.showSunDisc.value = false;
* // ...
* // re-enable before scene sky box rendering
* sky.showSunDisc.value = true;
* ```
*
* @augments Mesh
* @three_import import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
*/
var SkyMesh = class extends Mesh {
	/**
	* Constructs a new skydome.
	*/
	constructor() {
		const material = new NodeMaterial();
		super(new BoxGeometry(1, 1, 1), material);
		/**
		* The sky drawn by the skydome, in the view direction. Its uniforms are also available on the skydome.
		*
		* @type {SkyNode}
		*/
		this.skyNode = new SkyNode(positionWorld.sub(cameraPosition));
		/**
		* The atmospheric turbidity which controls the amount of haze.
		* Higher values produce a hazier sky.
		*
		* @type {UniformNode<float>}
		* @deprecated since r188. Multiply {@link SkyMesh#mieCoefficient} by turbidity / 2 instead.
		*/
		this.turbidity = this.skyNode.turbidity;
		/**
		* The strength of Rayleigh scattering by air molecules
		* which is responsible for the blue color of the sky.
		* Higher values produce a brighter sky.
		*
		* @type {UniformNode<float>}
		*/
		this.rayleigh = this.skyNode.rayleigh;
		/**
		* The strength of Mie scattering by aerosol particles
		* which controls the intensity of the glow around the sun.
		* Higher values produce a brighter glow.
		*
		* @type {UniformNode<float>}
		*/
		this.mieCoefficient = this.skyNode.mieCoefficient;
		/**
		* The directionality of Mie scattering which controls
		* the size of the glow around the sun. Values closer to `1`
		* produce a smaller and more concentrated halo.
		*
		* @type {UniformNode<float>}
		*/
		this.mieDirectionalG = this.skyNode.mieDirectionalG;
		/**
		* How much more directional Mie scattering is for blue than for red.
		* Blue uses {@link SkyMesh#mieDirectionalG} plus this value, red uses
		* it minus this value. Dust grains like those on Mars scatter blue
		* into a tighter halo around the sun, which turns sunsets blue.
		*
		* @type {UniformNode<float>}
		*/
		this.mieDirectionalGSpread = this.skyNode.mieDirectionalGSpread;
		/**
		* The color of Mie scattering which defines the spectrum of
		* the haze around the sun and along the horizon. The default
		* value represents the atmosphere of Earth.
		*
		* @type {UniformNode<vec3>}
		*/
		this.mieColor = this.skyNode.mieColor;
		/**
		* The albedo of aerosol particles, the part of the light they scatter
		* instead of absorbing. White particles absorb nothing, like the haze
		* on Earth. Tinted particles, like the dust on Mars, give the haze
		* their color.
		*
		* @type {UniformNode<vec3>}
		*/
		this.mieAlbedo = this.skyNode.mieAlbedo;
		/**
		* The strength of atmospheric absorption. Higher values remove
		* more of {@link SkyMesh#absorptionColor} from the sunlight and
		* tint the sky in the complementary color.
		*
		* @type {UniformNode<float>}
		*/
		this.absorptionScale = this.skyNode.absorptionScale;
		/**
		* The wavelengths absorbed by the atmosphere along the path of
		* the sunlight. The default value represents the ozone layer
		* of Earth.
		*
		* @type {UniformNode<vec3>}
		*/
		this.absorptionColor = this.skyNode.absorptionColor;
		/**
		* The sun position uniform.
		*
		* @type {UniformNode<vec3>}
		*/
		this.sunPosition = this.skyNode.sunPosition;
		/**
		* The size of the sun disc relative to the sun seen from Earth.
		*
		* @type {UniformNode<float>}
		*/
		this.sunSize = this.skyNode.sunSize;
		/**
		* The cloud scale uniform.
		*
		* @type {UniformNode<float>}
		*/
		this.cloudScale = this.skyNode.cloudScale;
		/**
		* The cloud speed uniform.
		*
		* @type {UniformNode<float>}
		*/
		this.cloudSpeed = this.skyNode.cloudSpeed;
		/**
		* The cloud coverage uniform.
		*
		* @type {UniformNode<float>}
		*/
		this.cloudCoverage = this.skyNode.cloudCoverage;
		/**
		* The cloud density uniform.
		*
		* @type {UniformNode<float>}
		*/
		this.cloudDensity = this.skyNode.cloudDensity;
		/**
		* The cloud elevation uniform.
		*
		* @type {UniformNode<float>}
		*/
		this.cloudElevation = this.skyNode.cloudElevation;
		/**
		* Whether to render the solar disc.
		*
		* @type {UniformNode<float>}
		*/
		this.showSunDisc = this.skyNode.showSunDisc;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		* @deprecated Use isSkyMesh instead.
		*/
		this.isSky = true;
		/**
		* This flag can be used for type testing.
		*
		* @type {boolean}
		* @readonly
		* @default true
		*/
		this.isSkyMesh = true;
		const vertexNode = Fn((builder) => {
			const position = modelViewProjection;
			position.z.assign(builder.renderer.reversedDepthBuffer === true ? 0 : position.w);
			return position;
		})();
		material.side = 1;
		material.depthWrite = false;
		material.fog = false;
		material.vertexNode = vertexNode;
		material.colorNode = this.skyNode;
	}
	/**
	* Frees the GPU-related resources allocated by this instance. Call this
	* method whenever the sky is no longer used in your app.
	*/
	dispose() {
		super.dispose();
		this.geometry.dispose();
		this.material.dispose();
		this.skyNode.dispose();
	}
};
/**
* TSL function that creates a sky node, sampling the sky in the given direction.
*
* @tsl
* @function
* @param {Node<vec3>} directionNode - The direction to sample the sky in.
* @returns {SkyNode}
*/
var sky = (directionNode) => new SkyNode(nodeObject(directionNode));
export { SkyMesh, SkyNode, sky };
