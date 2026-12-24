/** The sky, the sun and moon, the haze and the light that the sky gives, all from the clock. */
import { sky as clearAir, SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { cameraPosition, fog, positionWorld, positionWorldDirection, texture, uv } from 'three/tsl';
import { type Color, DataTexture, DirectionalLight, LinearFilter, LinearMipmapLinearFilter, Matrix4, RepeatWrapping, type Scene, Vector2, Vector3, type WebGPURenderer } from 'three/webgpu';
import type { Weather } from '../../engine/events.ts';
import { hourAngle, moonDirection, moonPhase, POLE, starAngle, sunDirection } from './astronomy.ts';
import { type Air, CHANNELS, clearSky, type Rgb } from './atmosphere.ts';
import { type Clock, SEASONS } from './clock.ts';
import { SkyEnvironment } from './environment.ts';
import { grade, installGrade } from './grade.ts';
import { createLook, easeWeather, readLook, WEATHER_LOOKS, type WeatherLook } from './look.ts';
import { SkyMap } from './map.ts';
import { createCloudNoise, NOISE_SIZE } from './noise.ts';
import { BEND, fromMap, sceneHaze, skyColour, skyDome, skyLight, skyUniforms } from './shader.ts';

const AIR: Readonly<Air> = { rayleigh: 1.1, mie: 0.006, mieG: 0.76 };
const DEGREES = 180 / Math.PI;
/** Real seconds in which one weather turns into another, until the weather system blends them itself. */
const WEATHER_SECONDS = 25;
/** The one directional light changes from sun to moon at this altitude, where neither gives any light. */
const HANDOVER = Math.sin(-5.5 / DEGREES);
/** Full moon on a surface that faces it. Far stronger than the real one, as in films. */
const MOONLIGHT: Readonly<Rgb> = [0.036, 0.049, 0.072];
const MOON_FACE: Readonly<Rgb> = [0.3, 0.29, 0.265];
const CITY_GLOW: Readonly<Rgb> = [0.0074, 0.0062, 0.0054];
const CLOUD_GREY: Readonly<Rgb> = [0.925, 1, 1.09];
/** Average colour of the ground, for the light that it throws back up. */
const GROUND: Readonly<Rgb> = [0.16, 0.145, 0.115];
/** Metres per hour of the game. */
const WIND = { x: 1500, z: -620 };
/** If time moves further than this in one frame, the light is redrawn at once instead of bit by bit. */
const JUMP_HOURS = 0.1;

const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const paint = (color: Color, [r, g, b]: Readonly<Rgb>, scale = 1): void => {
  color.setRGB(r * scale, g * scale, b * scale);
};

export class Sky {
  /** Sun by day and moon by night. The lighting pipeline may add shadows to it. */
  readonly light = new DirectionalLight();
  /** 0 by day to 1 when it is dark enough for lamps and headlights. */
  darkness = 0;

  readonly #renderer: WebGPURenderer;
  readonly #scene: Scene;
  readonly #clock: Clock;
  readonly #mesh = new SkyMesh();
  readonly #air = clearAir(fromMap(uv()));
  readonly #map: SkyMap;
  /** Reads the finished map, for the picture and for the light. */
  readonly #seen = texture();
  readonly #drift = new Vector2();
  readonly #shownDrift = new Vector2();
  readonly #noise: DataTexture;
  readonly #environment: SkyEnvironment;
  readonly #removeGrade: () => void;

  readonly #look = createLook();
  readonly #weather: WeatherLook = { ...WEATHER_LOOKS.brokenCloud };
  #goal: Readonly<WeatherLook> = WEATHER_LOOKS.brokenCloud;
  readonly #sun = new Vector3();
  readonly #moon = new Vector3();
  readonly #from = new Vector3();
  readonly #turn = new Matrix4();
  readonly #pole = new Vector3(POLE.x, POLE.y, POLE.z);
  readonly #colour: Rgb = [0, 0, 0];
  readonly #layer: Rgb = [0, 0, 0];
  #lastTotal = NaN;
  #stale = true;
  #resting = false;

  constructor(renderer: WebGPURenderer, scene: Scene, clock: Clock) {
    this.#renderer = renderer;
    this.#scene = scene;
    this.#clock = clock;
    this.#removeGrade = installGrade(renderer);

    this.#noise = new DataTexture(createCloudNoise(), NOISE_SIZE, NOISE_SIZE);
    this.#noise.wrapS = this.#noise.wrapT = RepeatWrapping;
    this.#noise.magFilter = LinearFilter;
    this.#noise.minFilter = LinearMipmapLinearFilter;
    this.#noise.generateMipmaps = true;
    this.#noise.needsUpdate = true;

    const air = this.#air;
    air.rayleigh.value = AIR.rayleigh;
    air.mieCoefficient.value = AIR.mie;
    air.mieDirectionalG.value = AIR.mieG;
    air.cloudCoverage.value = 0;
    air.showSunDisc.value = 0;
    this.#map = new SkyMap(renderer, skyColour(fromMap(uv()), air, this.#noise));
    this.#seen.value = this.#map.texture;
    const { colour, share } = sceneHaze();
    scene.fogNode = fog(colour, share);

    const mesh = this.#mesh;
    mesh.name = 'Sky';
    // three's mesh only has to surround the camera; its shader puts it behind everything.
    mesh.scale.setScalar(20_000);
    mesh.frustumCulled = false;
    // After the solid things, so that nothing hidden is worked out.
    mesh.renderOrder = 1000;
    mesh.material.colorNode = skyDome(positionWorld.sub(cameraPosition).normalize(), this.#seen, this.#noise);
    scene.add(mesh);

    this.#environment = new SkyEnvironment(renderer, skyLight(positionWorldDirection, this.#seen));
    scene.environment = this.#environment.texture;

    this.light.name = 'Sun and moon';
    scene.add(this.light, this.light.target);
  }

  /** 0 below a closed grey layer to 1 without one. */
  get clearness(): number {
    return 1 - this.#weather.layer;
  }

  /** Changes slowly to another weather, or at once. */
  setWeather(weather: Weather, atOnce = false): void {
    this.#goal = WEATHER_LOOKS[weather];
    if (!atOnce) return;
    Object.assign(this.#weather, this.#goal);
    this.#stale = true;
  }

  /** Runs once per frame. `dt` is in real seconds, and 0 while the game is paused. */
  update(dt: number): void {
    easeWeather(this.#weather, this.#goal, 1 - Math.exp((-dt * 3) / WEATHER_SECONDS));
    const { total } = this.#clock;
    const jumped = !(Math.abs(total - this.#lastTotal) < JUMP_HOURS);
    this.#lastTotal = total;
    this.#place();
    this.#shade();
    if (jumped || this.#stale) {
      this.#stale = false;
      this.#begin();
      this.#map.refresh();
      this.#show();
      this.#environment.refresh();
    } else {
      // More at once if the days are set to pass quickly.
      const tiles = Math.min(16, Math.ceil(48 / this.#clock.dayMinutes));
      for (let i = 0; i < tiles; i++) {
        if (this.#map.starting) this.#begin();
        if (this.#map.step()) this.#show();
      }
      // Every other frame is often enough for the light.
      this.#resting = !this.#resting;
      if (!this.#resting) this.#environment.step();
    }
    skyUniforms.since.value.copy(this.#drift).sub(this.#shownDrift);
  }

  /** Fixes the clouds for the next map, so that its tiles fit together. */
  #begin(): void {
    skyUniforms.drift.value.copy(this.#drift);
  }

  #show(): void {
    this.#seen.value = this.#map.texture;
    this.#shownDrift.copy(skyUniforms.drift.value);
  }

  dispose(): void {
    const scene = this.#scene;
    scene.remove(this.#mesh, this.light, this.light.target);
    scene.fogNode = null;
    scene.environment = null;
    this.#mesh.dispose();
    this.#air.dispose();
    this.#map.dispose();
    this.#environment.dispose();
    this.#noise.dispose();
    this.light.dispose();
    this.#removeGrade();
  }

  /** Where the sun, moon, stars and clouds are. */
  #place(): void {
    const { hours, day, total, season } = this.#clock;
    const u = skyUniforms;
    const date = SEASONS[season];
    sunDirection(hours, date, this.#sun);
    moonDirection(hours, day, date, this.#moon);
    u.sun.value.copy(this.#sun);
    u.moon.value.copy(this.#moon);
    u.sunAcross.value.set(this.#sun.x, this.#sun.z).normalize();
    this.#air.sunPosition.value.copy(this.#sun);
    u.starTurn.value.setFromMatrix4(this.#turn.makeRotationAxis(this.#pole, starAngle(hours, date)));
    this.#drift.set(total * WIND.x, total * WIND.z);
  }

  /** How bright and which colour everything is. */
  #shade(): void {
    const u = skyUniforms;
    const weather = this.#weather;
    const { hours, day } = this.#clock;
    const sun = this.#sun;
    const altitude = Math.asin(sun.y) * DEGREES;
    const look = readLook(altitude, 0.5 + 0.5 * Math.sin(hourAngle(hours)), this.#look);
    this.darkness = 1 - smooth(-6, 2, altitude);

    const open = 1 - weather.layer * 0.9;
    u.gain.value = look.gain;
    paint(u.zenith.value, look.zenith);
    paint(u.horizon.value, look.horizon);
    paint(u.glow.value, look.glow);
    paint(u.sunDisc.value, look.cloudSun, 9);

    // Moonlight, by how much of the face is lit and how high it stands.
    const lit = 0.5 - 0.5 * Math.cos(moonPhase(hours, day) * 2 * Math.PI);
    const night = 1 - smooth(-9, -5.5, altitude);
    const moonlight = lit ** 1.5 * smooth(0, 0.25, this.#moon.y) * night;
    paint(u.moonDisc.value, MOON_FACE);
    u.stars.value = (1 - smooth(-14, -7, altitude)) * (1 - 0.45 * moonlight);
    const { light } = this;
    if (sun.y > HANDOVER) {
      u.cloudLight.value.copy(sun);
      paint(u.cloudColour.value, look.cloudSun);
      paint(light.color, look.sun, weather.direct);
    } else {
      u.cloudLight.value.copy(this.#moon);
      paint(u.cloudColour.value, MOONLIGHT, moonlight * 0.42);
      paint(light.color, MOONLIGHT, moonlight * weather.direct);
    }
    light.position.copy(light.target.position).addScaledVector(u.cloudLight.value, 500);
    const glowing = this.darkness;
    paint(u.cityGlow.value, CITY_GLOW, glowing);

    // The grey layer passes on part of the light that falls on it from above.
    const above = u.cloudColour.value;
    const slope = Math.max(0, u.cloudLight.value.y);
    const layer = this.#layer;
    for (const i of CHANNELS) {
      const falling = i === 0 ? above.r : i === 1 ? above.g : above.b;
      layer[i] = falling * slope * 0.14 + (look.horizon[i] * 0.55 + look.zenith[i] * 0.45) * 0.88;
    }
    // Thick cloud takes most of the colour out of daylight.
    const mean = layer[0] * 0.2126 + layer[1] * 0.7152 + layer[2] * 0.0722;
    for (const i of CHANNELS) layer[i] = (layer[i] * 0.45 + mean * CLOUD_GREY[i] * 0.55) * weather.brightness;
    u.heaps.value = weather.heaps;
    u.layer.value = weather.layer;
    u.streaks.value = weather.streaks;
    paint(u.layerColour.value, layer);

    u.haze.value = look.haze * weather.haze;
    this.#haze(u.hazeAway.value, -1, 0);
    this.#haze(u.hazeSide.value, 0, 1);
    this.#haze(u.hazeSun.value, 1, 0);

    // What the ground throws back: light from the sun and moon, and from the whole sky.
    const facing = slope / Math.PI;
    const { r, g, b } = u.hazeSide.value;
    u.ground.value.setRGB(
      GROUND[0] * (light.color.r * facing + (look.zenith[0] * open + r) * 0.5),
      GROUND[1] * (light.color.g * facing + (look.zenith[1] * open + g) * 0.5),
      GROUND[2] * (light.color.b * facing + (look.zenith[2] * open + b) * 0.5),
    );

    this.#scene.environmentIntensity = look.fill;
    this.#renderer.toneMappingExposure = look.exposure;
    grade.saturation.value = look.saturation;
    grade.contrast.value = look.contrast;
    paint(grade.shadows.value, look.shadows);
    paint(grade.highlights.value, look.highlights);
  }

  /** Colour of the horizon, `along` towards the sun and `across` beside it. Must match `skyColour`. */
  #haze(into: Color, along: number, across: number): void {
    const { x, y } = skyUniforms.sunAcross.value;
    const up = 0.035;
    const from = this.#from.set(x * along - y * across, up, y * along + x * across).normalize();
    const look = this.#look;
    const colour = clearSky(from, this.#sun, AIR, this.#colour);
    const mean = colour[0] * 0.2126 + colour[1] * 0.7152 + colour[2] * 0.0722;
    let most = 0;
    for (const i of CHANNELS) {
      colour[i] = (mean + (colour[i] - mean) * 0.72) * look.gain;
      most = Math.max(most, colour[i]);
    }
    const height = up ** 0.55;
    const side = (0.5 + 0.5 * along) ** 2 * Math.exp(-5.5 * up);
    const closed = this.#weather.layer * 0.92;
    for (const i of CHANNELS) {
      const clear = colour[i] / (1 + most / BEND) + look.horizon[i] * (1 - height) + look.zenith[i] * height + look.glow[i] * side;
      colour[i] = clear * (1 - closed) + (this.#layer[i] * 0.69 + CITY_GLOW[i] * this.darkness * 0.8) * closed;
    }
    paint(into, colour);
  }
}
