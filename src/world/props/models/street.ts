/** Things people use on the pavement: bins, benches, shelters, boxes and boards. Fronts face -z. */
import type { SignName } from '../atlas.ts';
import type { Builder, P3 } from '../builder.ts';
import { BLACK, GALVANISED, pole } from './roadside.ts';

/** A round cast litter bin with gold lettering. */
export function litterBin(b: Builder): void {
  b.look(BLACK, 'paint', { tint: 1 });
  b.lathe([[0.2, -0.1], [0.2, 0.05], [0.235, 0.09], [0.245, 0.12], [0.245, 0.72], [0.262, 0.74], [0.262, 0.77], [0.245, 0.79]], 18);
  b.look('#0b0c0d', 'rubber').lathe([[0.19, 0.78], [0.19, 0.98]], 12);
  b.look(BLACK, 'paint', { tint: 1 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    b.box([Math.sin(a) * 0.225, 0.88, Math.cos(a) * 0.225], [0.05, 0.22, 0.05]);
  }
  b.lathe([[0.262, 0.98], [0.268, 1.01], [0.24, 1.06], [0.12, 1.12], [0, 1.14]], 18);
  b.medium(() => {
    b.look('#b8934a', 'paint').lathe([[0.248, 0.655], [0.248, 0.668]], 18).lathe([[0.248, 0.24], [0.248, 0.253]], 18);
    for (const turn of [0, 180]) b.at([0, 0, 0], () => b.sign('litter', [0, 0.47, -0.249], 0.27, 0.09), [0, turn, 0]);
  });
}

/** A small bin on a post. */
export function postBin(b: Builder): void {
  pole(b, 1.12, 0.03);
  b.look('#2f5b45', 'plastic', { tint: 1 }).box([0, 0.72, -0.19], [0.36, 0.56, 0.28], 0.03, 1.08);
  b.look('#101213', 'rubber').box([0, 0.93, -0.348], [0.26, 0.1, 0.006]);
  b.look('#2f5b45', 'plastic', { tint: 1 }).box([0, 1.03, -0.19], [0.4, 0.07, 0.32], 0.025, 0.85);
  b.medium(() => b.sign('litter', [0, 0.76, -0.343], 0.2, 0.066));
}

/** Two square openings side by side, for rubbish and recycling. */
export function twinBin(b: Builder): void {
  for (const [x, body] of [[-0.29, '#3a4043'], [0.29, '#2d6b43']] as const) {
    b.look('#54595b', 'metal').box([x, 0.55, 0], [0.55, 1.1, 0.5], 0.015);
    b.look(body, 'paint').box([x, 0.42, -0.252], [0.47, 0.72, 0.012], 0.005);
    b.look('#0c0d0e', 'rubber').box([x, 0.92, -0.252], [0.4, 0.16, 0.012]);
    b.look(body, 'paint').box([x, 1.14, 0], [0.59, 0.08, 0.54], 0.03, 0.92);
  }
  b.medium(() => b.sign('recycle', [0.29, 0.58, -0.26], 0.34, 0.17).sign('litter', [-0.29, 0.6, -0.26], 0.34, 0.113));
}

/** A household bin. `open` leaves the lid up on rubbish. */
export function wheelieBin(b: Builder, open = false): void {
  b.look('#ffffff', 'plastic', { tint: 1 });
  b.at([0, 0.52, 0], () => {
    // Narrower at the foot than at the rim.
    const [w0, d0, w1, d1, h] = [0.4, 0.42, 0.52, 0.56, 0.9];
    const row = (w: number, d: number, y: number): P3[] => [[-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2]];
    const [low, high] = [row(w0, d0, -h / 2), row(w1, d1, h / 2)];
    b.solids(low, high);
  });
  b.box([0, 0.97, 0], [0.56, 0.05, 0.6], 0.012);
  b.medium(() => {
    b.box([0, 0.55, -0.258], [0.3, 0.26, 0.012], 0.005);
    b.look('#e8e8e2', 'sign').sign('number', [0, 0.72, -0.272], 0.13, 0.13);
  });
  b.look('#ffffff', 'plastic', { tint: 1 });
  const lid = (): void => {
    b.box([0, 0.02, -0.3], [0.57, 0.05, 0.64], 0.02, 0.94);
    b.fine(() => b.box([0, 0.05, -0.3], [0.4, 0.02, 0.44], 0.008));
  };
  b.at([0, 1.005, 0.29], lid, [open ? -22 : 0, 0, 0]);
  b.medium(() => b.bar([[-0.24, 1.0, 0.34], [0.24, 1.0, 0.34]], 0.016, 6));
  b.look('#17191a', 'rubber');
  for (const x of [-0.24, 0.24]) b.at([x, 0.1, 0.24], () => b.lathe([[0, -0.025], [0.1, -0.025], [0.1, 0.025], [0, 0.025]], 12), [0, 0, 90]);
  if (open) {
    b.look('#1d1f22', 'plastic').lathe([[0.2, 0.95], [0.22, 1.05], [0.14, 1.15], [0, 1.18]], 9, [-0.04, 0, -0.05]);
    b.look('#cfd2cf', 'plastic').lathe([[0.1, 1.0], [0.13, 1.08], [0.05, 1.15], [0, 1.16]], 7, [0.15, 0, -0.1]);
  }
}

/** The big four-wheeled bin behind shops. */
export function eurobin(b: Builder): void {
  b.look('#ffffff', 'plastic', { tint: 1 });
  const row = (w: number, d: number, y: number): P3[] => [[-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2]];
  b.solids(row(1.12, 0.78, 0.22), row(1.26, 0.98, 1.14));
  b.box([0, 1.16, 0], [1.34, 0.06, 1.06], 0.015);
  b.medium(() => {
    for (const x of [-0.42, 0, 0.42]) b.box([x, 0.7, -0.445], [0.05, 0.8, 0.05], 0.01);
  });
  b.at([0, 1.2, 0.5], () => {
    b.box([0, 0.045, -0.5], [1.3, 0.09, 1.02], 0.05, 0.9);
    b.fine(() => b.bar([[-0.4, 0.05, -1.02], [0.4, 0.05, -1.02]], 0.015, 6));
  }, [-4, 0, 0]);
  b.sign('waste', [0, 0.93, -0.487], 0.62, 0.19);
  b.look('#17191a', 'rubber');
  for (const x of [-0.45, 0.45]) {
    for (const z of [-0.3, 0.3]) {
      b.at([x, 0.1, z], () => b.lathe([[0, -0.025], [0.1, -0.025], [0.1, 0.025], [0, 0.025]], 10), [0, 0, 90]);
      b.look('#6f7576', 'metal').box([x, 0.2, z], [0.09, 0.06, 0.09]).look('#17191a', 'rubber');
    }
  }
}

/** A round-topped bank for bottles. */
export function bottleBank(b: Builder): void {
  b.look('#2c6a48', 'plastic', { tint: 1 });
  b.lathe([[0.5, 0], [0.62, 0.14], [0.66, 0.7], [0.62, 1.2], [0.46, 1.5], [0.2, 1.66], [0, 1.69]], 18);
  for (const turn of [0, 90, 180, 270]) {
    b.at([0, 0, 0], () => {
      b.look('#0d0e0f', 'rubber').at([0, 1.22, -0.585], () => b.lathe([[0.1, 0], [0.1, 0.05], [0, 0.05]], 12), [-70, 0, 0]);
    }, [0, turn, 0]);
  }
  b.sign('recycle', [0, 0.78, -0.668], 0.5, 0.25);
}

export function gritBin(b: Builder): void {
  b.look('#d3a51d', 'plastic');
  const row = (w: number, d: number, y: number): P3[] => [[-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2]];
  b.solids(row(0.86, 0.5, 0), row(1.02, 0.66, 0.6));
  b.at([0, 0.61, 0.34], () => b.box([0, 0.06, -0.35], [1.08, 0.13, 0.74], 0.05, 0.86), [6, 0, 0]);
  // The front leans out towards the top.
  b.at([0, 0.36, -0.298], () => b.sign('grit', [0, 0, -0.006], 0.5, 0.19), [-7.6, 0, 0]);
}

/** Timber slats on scrolled iron ends. */
export function benchTimber(b: Builder): void {
  b.look(BLACK, 'paint');
  const end: P3[] = [[0, 0, -0.22], [0, 0.2, -0.2], [0, 0.41, -0.24]];
  for (const x of b.detail === 2 ? [-0.82, 0.82] : [-0.82, 0, 0.82]) {
    b.at([x, 0, 0], () => {
      b.bar(end, 0.022, 6);
      b.bar([[0, 0, 0.24], [0, 0.22, 0.18], [0, 0.42, 0.18], [0, 0.86, 0.3]], 0.022, 6);
      b.bar([[0, 0.4, -0.25], [0, 0.4, 0.18]], 0.02, 6);
      if (x !== 0) b.bar([[0, 0.41, -0.24], [0, 0.6, -0.24], [0, 0.64, -0.19], [0, 0.63, 0.22]], 0.02, 6);
    });
  }
  b.look('#7f5f3f', 'timber', { tint: 1 });
  const slats = b.detail === 2 ? 2 : 5;
  for (let i = 0; i < slats; i++) b.box([0, 0.435, -0.21 + (i * 0.38) / (slats - 1)], [1.8, 0.03, b.detail === 2 ? 0.2 : 0.068], 0.008);
  const back = b.detail === 2 ? 1 : 3;
  for (let i = 0; i < back; i++) {
    const t = back === 1 ? 0.5 : i / (back - 1);
    b.at([0, 0.56 + t * 0.26, 0.195 + t * 0.072], () => b.box([0, 0, 0], [1.8, back === 1 ? 0.3 : 0.075, 0.026], 0.008), [15, 0, 0]);
  }
}

/** A curved seat of perforated steel. */
export function benchSteel(b: Builder): void {
  b.look('#4d5558', 'paint', { tint: 1 });
  for (const x of [-0.7, 0.7]) b.box([x, 0.2, 0], [0.07, 0.44, 0.07], 0.008).box([x, 0.4, 0.02], [0.05, 0.04, 0.44], 0.008);
  b.medium(() => { for (const x of [-0.7, 0.7]) b.box([x, 0.006, 0], [0.18, 0.012, 0.18]); });
  const curve = [[-0.25, 0.41], [-0.2, 0.44], [-0.02, 0.425], [0.13, 0.43], [0.2, 0.49], [0.27, 0.68], [0.32, 0.86]] as const;
  for (let i = 1; i < curve.length; i++) {
    const [z0, y0] = curve[i - 1] ?? [0, 0];
    const [z1, y1] = curve[i] ?? [0, 0];
    b.at([0, (y0 + y1) / 2, (z0 + z1) / 2], () => b.box([0, 0, 0], [1.75, 0.018, Math.hypot(z1 - z0, y1 - y0) + 0.004]), [(-Math.atan2(y1 - y0, z1 - z0) * 180) / Math.PI, 0, 0]);
  }
}

/** A long block of polished granite. */
export function benchStone(b: Builder): void {
  b.look('#8b8a88', 'stone').box([0, 0.22, 0], [1.9, 0.44, 0.5], 0.02);
  b.look('#3a3b3c', 'rubber').box([0, 0.03, 0], [1.8, 0.06, 0.42]);
}

/** A glass bus shelter, open to the road, with a bench, a timetable and a lit advertisement. */
export function busShelter(b: Builder): void {
  const [w, d, h] = [3.6, 1.35, 2.35];
  const frame = '#33393b';
  b.look(frame, 'paint');
  for (const x of [-w / 2, 0, w / 2]) b.box([x, h / 2 - 0.1, d / 2], [0.07, h + 0.2, 0.07], 0.008);
  for (const x of [-w / 2, w / 2]) b.box([x, h / 2 - 0.1, -d / 2 + 0.25], [0.07, h + 0.2, 0.07], 0.008);
  b.box([0, h - 0.06, d / 2], [w, 0.09, 0.05]).box([0, 0.2, d / 2], [w, 0.05, 0.04]);
  b.box([w / 2, h - 0.06, 0.12], [0.05, 0.09, d - 0.25]);
  b.box([-w / 2, h - 0.06, 0.12], [0.05, 0.09, d - 0.25]);
  b.box([w / 2, 0.2, 0.12], [0.04, 0.05, d - 0.25]);
  b.look('#4a5254', 'paint').box([0, h + 0.05, -0.06], [w + 0.3, 0.11, d + 0.32], 0.04);
  b.look('#0c5c58', 'paint').box([0, h + 0.05, -d / 2 - 0.225], [w + 0.2, 0.12, 0.012]);
  b.look('#fff1d6', 'lamp', { glow: 0.35 }).box([0, h - 0.012, 0], [2.6, 0.016, 0.1]);
  b.look('#7a2f33', 'paint').box([-0.5, 0.52, 0.42], [2.2, 0.035, 0.24], 0.01);
  b.look(frame, 'paint');
  for (const x of [-1.35, 0.35]) b.box([x, 0.24, 0.46], [0.05, 0.54, 0.05]);
  // The lit panel fills the left end, as seen from the road.
  b.box([-w / 2, 1.18, 0.1], [0.13, 1.96, 1.16], 0.015);
  for (const side of [-90, 90]) {
    b.at([-w / 2 + (side > 0 ? -0.069 : 0.069), 1.2, 0.1], () => {
      b.poster(side > 0 ? 'ad-1' : 'ad-2', [0, 0, 0], 1.08, 1.68, 0.5);
    }, [0, side, 0]);
  }
  b.medium(() => b.at([0.9, 1.45, d / 2 - 0.045], () => {
    b.look('#d5d5ce', 'plastic').box([0, 0, 0.004], [0.5, 0.7, 0.016]);
    b.sign('timetable', [0, 0, -0.006], 0.44, 0.63);
  }));
}

/** The panes of the shelter: a separate prop, so that they can break while the frame stands. */
export function shelterGlass(b: Builder): void {
  const [w, d] = [3.6, 1.35];
  b.pane();
  for (const x of [-w / 4, w / 4]) b.box([x, 1.24, d / 2], [w / 2 - 0.09, 1.98, 0.01]);
  b.box([w / 2, 1.24, 0.12], [0.01, 1.98, d - 0.34]);
}

export function busFlag(b: Builder): void {
  pole(b, 2.95, 0.038);
  b.at([0.24, 2.6, 0], () => {
    for (const turn of [0, 180]) b.at([0, 0, 0], () => b.sign('bus-flag', [0, 0, -0.013], 0.42, 0.54), [0, turn, 0]);
    b.look('#0c5c58', 'paint').box([0, 0, 0], [0.43, 0.55, 0.022]);
  });
  b.medium(() => {
    b.look('#3c4244', 'paint').box([0, 1.45, -0.05], [0.28, 0.4, 0.03], 0.006);
    b.sign('timetable', [0, 1.45, -0.067], 0.24, 0.343);
  });
}

/** The old red telephone kiosk. */
export function phoneBox(b: Builder): void {
  const red = '#8f1620';
  b.look(red, 'paint', { tint: 1 });
  b.box([0, 0.06, 0], [0.92, 0.36, 0.92], 0.015);
  for (const x of [-0.41, 0.41]) for (const z of [-0.41, 0.41]) b.box([x, 1.2, z], [0.1, 1.95, 0.1], 0.015);
  b.box([0, 2.24, 0], [0.92, 0.18, 0.92], 0.02).box([0, 2.36, 0], [0.96, 0.05, 0.96], 0.012);
  b.lathe([[0.62, 2.38], [0.5, 2.47], [0.25, 2.53], [0, 2.55]], 4, [0, 0, 0], Math.PI / 4);
  for (const turn of [0, 90, 180, 270]) {
    b.at([0, 0, 0], () => {
      b.look(red, 'paint', { tint: 1 });
      if (turn === 180) b.box([0, 1.2, -0.41], [0.74, 1.95, 0.03]);
      else {
        b.box([0, 0.38, -0.41], [0.74, 0.28, 0.035]);
        b.medium(() => {
          for (const x of [-0.24, 0.24]) b.box([x, 1.32, -0.41], [0.018, 1.62, 0.03]);
          for (let i = 1; i < 8; i++) b.box([0, 0.52 + i * 0.2, -0.41], [0.72, 0.016, 0.03]);
        });
        b.pane('#8fa19c').box([0, 1.32, -0.405], [0.72, 1.62, 0.006]);
      }
      b.sign('phone', [0, 2.245, -0.463], 0.62, 0.124);
    }, [0, turn, 0]);
  }
  b.look('#2a2d2f', 'plastic').box([0, 1.25, 0.32], [0.3, 0.55, 0.14], 0.02);
  b.look('#0d0e0f', 'rubber').box([0, 0.246, 0], [0.8, 0.01, 0.8]);
}

/** A newer kiosk of steel and glass, and usually the worse for wear. */
export function phoneKiosk(b: Builder): void {
  b.look('#4b5356', 'metal');
  b.box([0, 1.05, 0.38], [0.86, 2.2, 0.06], 0.01);
  for (const x of [-0.42, 0.42]) b.box([x, 1.05, -0.3], [0.05, 2.2, 0.05]);
  b.look('#3b4247', 'plastic').box([0, 2.2, 0.02], [0.98, 0.2, 0.92], 0.04);
  b.sign('phone-modern', [0, 2.2, -0.442], 0.7, 0.14);
  b.pane();
  for (const x of [-0.42, 0.42]) b.box([x, 1.2, 0.04], [0.008, 1.6, 0.6]);
  b.look('#8f9698', 'metal').box([0, 1.2, 0.3], [0.34, 0.6, 0.1], 0.015);
  b.medium(() => {
    b.look('#15181a', 'plastic').box([-0.09, 1.28, 0.235], [0.06, 0.24, 0.05], 0.015);
    b.look('#22333f', 'plastic').box([0.07, 1.36, 0.247], [0.13, 0.08, 0.01]).box([0.07, 1.17, 0.247], [0.12, 0.14, 0.01]);
  });
}

/** A cast-iron pillar box. */
export function postBox(b: Builder): void {
  b.look('#8f1620', 'paint');
  b.lathe([[0.23, 0.13], [0.23, 1.28], [0.265, 1.31], [0.27, 1.38], [0.255, 1.42], [0.2, 1.48], [0.09, 1.52], [0, 1.53]], 20);
  b.look('#17191a', 'paint').lathe([[0.255, -0.1], [0.255, 0.12], [0.23, 0.14]], 20);
  b.look('#0b0c0d', 'rubber').box([0, 1.18, -0.225], [0.25, 0.045, 0.03]);
  b.medium(() => {
    b.look('#8f1620', 'paint').box([0, 1.215, -0.236], [0.29, 0.02, 0.05]);
    b.sign('post', [0, 1.09, -0.234], 0.2, 0.067);
    b.look('#e4e2d8', 'plastic').box([0, 0.96, -0.225], [0.13, 0.11, 0.016]);
  });
  b.fine(() => {
    b.look('#6f1018', 'paint').box([0, 0.62, -0.227], [0.26, 0.92, 0.012], 0.004);
    b.look('#b7a35a', 'metal').box([0.1, 0.7, -0.236], [0.02, 0.05, 0.012]);
  });
}

/** A green telecoms cabinet. */
export function cabinetWide(b: Builder): void {
  b.look('#77756e', 'stone').box([0, 0.0, 0], [1.3, 0.16, 0.46], 0.01);
  b.look('#2c4a3a', 'paint', { tint: 1 }).box([0, 0.64, 0], [1.22, 1.14, 0.4], 0.012);
  b.box([0, 1.235, 0], [1.28, 0.05, 0.46], 0.015);
  b.medium(() => {
    b.look('#101412', 'rubber');
    for (const x of [0]) b.box([x, 0.64, -0.2015], [0.008, 1.06, 0.004]);
    b.look('#2c4a3a', 'paint', { tint: 1 });
    for (const x of [-0.31, 0.31]) for (let i = 0; i < 4; i++) b.at([x, 0.98 + i * 0.035, -0.205], () => b.box([0, 0, 0], [0.4, 0.02, 0.012]), [30, 0, 0]);
    b.look('#a4a8a8', 'metal').box([-0.05, 0.7, -0.206], [0.02, 0.09, 0.012]);
  });
}

/** A grey electricity pillar with a British warning sign. */
export function cabinetPower(b: Builder): void {
  b.look('#77756e', 'stone').box([0, 0.0, 0], [0.66, 0.14, 0.42], 0.01);
  b.look('#7b8180', 'paint', { tint: 1 }).box([0, 0.66, 0], [0.6, 1.2, 0.36], 0.015);
  b.box([0, 1.29, -0.01], [0.66, 0.06, 0.43], 0.02);
  b.sign('danger', [0, 0.9, -0.1825], 0.17, 0.234);
  b.medium(() => {
    b.look('#2c2f30', 'rubber').box([0.22, 0.7, -0.183], [0.03, 0.1, 0.008]);
    for (let i = 0; i < 4; i++) b.box([0, 0.24 + i * 0.03, -0.1815], [0.36, 0.01, 0.004]);
  });
}

export function payMachine(b: Builder): void {
  b.look('#2a4a63', 'paint', { tint: 1 }).box([0, 0.75, 0], [0.36, 1.6, 0.3], 0.03);
  b.look('#20252a', 'paint').box([0, 1.62, -0.01], [0.4, 0.12, 0.36], 0.04);
  b.sign('meter', [0, 1.18, -0.153], 0.3, 0.52);
  b.look('#0d0e0f', 'rubber').box([0, 0.62, -0.152], [0.16, 0.12, 0.006]);
  b.look(GALVANISED, 'metal').bar([[0, 1.6, 0.05], [0, 2.3, 0.05]], 0.025, 8);
  b.plaque('parking', 'board', [0, 2.35, 0], 0.4, 0.56);
}

export function infoBoard(b: Builder): void {
  b.look('#2c3134', 'paint');
  for (const x of [-0.5, 0.5]) b.box([x, 0.85, 0], [0.07, 2.2, 0.07], 0.008);
  b.box([0, 1.3, 0], [0.94, 1.32, 0.06], 0.01);
  for (const turn of [0, 180]) b.at([0, 0, 0], () => b.sign('map', [0, 1.3, -0.032], 0.8, 1.22), [0, turn, 0]);
}

/** A folding board outside a shop. */
export function aBoard(b: Builder, name: SignName): void {
  for (const turn of [0, 180]) {
    b.at([0, 0, 0], () => b.at([0, 0.5, -0.17], () => {
      b.look('#2b2320', 'timber').box([0, 0, 0.012], [0.62, 1.02, 0.022], 0.006);
      b.sign(name, [0, 0.02, -0.0005], 0.56, 0.88);
    }, [15.5, 0, 0]), [0, turn, 0]);
  }
}

/** A concrete ring planted by the council. */
export function planter(b: Builder): void {
  b.look('#8d8a82', 'stone').lathe([[0.42, 0], [0.52, 0.04], [0.6, 0.5], [0.62, 0.52], [0.62, 0.58], [0.54, 0.58], [0.52, 0.5]], 20);
  b.look('#2e241b', 'rubber').lathe([[0.54, 0.5], [0, 0.53]], 14);
}

export function planterBox(b: Builder): void {
  b.look('#6f5a42', 'timber', { tint: 1 });
  const boards = b.detail === 2 ? 1 : 4;
  for (let i = 0; i < boards; i++) {
    const h = 0.56 / boards;
    for (const s of [-1, 1]) {
      b.box([0, h * (i + 0.5), s * 0.28], [1.5, h - 0.008, 0.035], 0.004);
      b.box([s * 0.735, h * (i + 0.5), 0], [0.035, h - 0.008, 0.53], 0.004);
    }
  }
  for (const x of [-0.72, 0.72]) for (const z of [-0.25, 0.25]) b.box([x, 0.3, z], [0.08, 0.62, 0.08], 0.006);
  b.look('#2e241b', 'rubber').box([0, 0.48, 0], [1.44, 0.02, 0.52]);
}

/** An abandoned supermarket trolley. */
export function trolley(b: Builder): void {
  b.look('#9aa0a1', 'metal');
  const [w, l] = [0.5, 0.86];
  const wire = b.detail === 0 ? 0.0035 : 0.006;
  const across = [16, 7, 4][b.detail] ?? 4;
  for (const x of [-w / 2, w / 2]) {
    for (let i = 0; i <= across; i++) {
      const z = -l / 2 + (i / across) * l;
      b.bar([[x * 0.85, 0.48, z], [x, 0.94, z]], wire, 3, wire, false);
    }
    for (const y of [0.48, 0.7, 0.94]) b.bar([[x * (0.85 + (y - 0.48) * 0.33), y, -l / 2], [x * (0.85 + (y - 0.48) * 0.33), y, l / 2]], 0.007, 4);
    b.bar([[x * 0.95, 0.12, -0.36], [x * 0.85, 0.2, 0.3], [x * 0.9, 0.5, 0.4], [x, 0.98, 0.52]], 0.013, 6);
  }
  for (let i = 0; i <= across; i++) {
    const z = -l / 2 + (i / across) * l;
    b.bar([[-w * 0.425, 0.48, z], [w * 0.425, 0.48, z]], wire, 3, wire, false);
  }
  for (let i = 0; i <= across / 2; i++) {
    const x = -0.5 + (2 * i) / across;
    for (const z of [-l / 2, l / 2]) b.bar([[x * w * 0.85, 0.48, z], [x * w, 0.94, z]], wire, 3, wire, false);
  }
  for (const z of [-l / 2, l / 2]) b.bar([[-w / 2, 0.94, z], [w / 2, 0.94, z]], 0.007, 4);
  b.look('#1c4a86', 'plastic').bar([[-w / 2, 0.99, 0.52], [w / 2, 0.99, 0.52]], 0.018, 8);
  b.look('#17191a', 'rubber');
  for (const x of [-0.22, 0.22]) for (const z of [-0.36, 0.3]) b.at([x, 0.06, z], () => b.lathe([[0, -0.015], [0.06, -0.015], [0.06, 0.015], [0, 0.015]], 10), [0, 0, 90]);
}

/** A tied sack: `n` picks its slump. */
export function binBag(b: Builder, n: number): void {
  b.look(n === 1 ? '#24303c' : '#131416', 'plastic');
  const sides = b.sides(16, 7);
  const profile = [[0.18, 0], [0.29, 0.07], [0.3, 0.2], [0.23, 0.34], [0.1, 0.44], [0.035, 0.49], [0.07, 0.56], [0, 0.57]] as const;
  b.lump(profile, sides, 0.13, n * 7 + 3);
}

export function cardboard(b: Builder): void {
  b.look('#9a7a52', 'plastic');
  b.at([0, 0.17, 0], () => b.box([0, 0, 0], [0.52, 0.34, 0.38]), [0, 12, 0]);
  b.at([0.05, 0.45, 0.03], () => b.box([0, 0, 0], [0.4, 0.22, 0.3]), [0, -18, 0]);
  b.medium(() => {
    b.at([-0.3, 0.34, -0.02], () => b.box([0, 0, 0], [0.24, 0.006, 0.36]), [0, 12, 38]);
    b.look('#b39a6b', 'plastic').at([0.05, 0.5615, 0.03], () => b.box([0, 0, 0], [0.05, 0.002, 0.3]), [0, -18, 0]);
  });
}

export function milkCrates(b: Builder): void {
  b.look('#ffffff', 'plastic', { tint: 1 });
  for (let i = 0; i < 3; i++) {
    b.at([0, i * 0.275, 0], () => {
      for (const s of [-1, 1]) {
        b.box([0, 0.225, s * 0.17], [0.36, 0.08, 0.014]).box([s * 0.18, 0.225, 0], [0.014, 0.08, 0.34]);
        b.box([0, 0.05, s * 0.17], [0.36, 0.1, 0.014]).box([s * 0.18, 0.05, 0], [0.014, 0.1, 0.34]);
        for (const x of [-0.16, 0, 0.16]) b.box([x, 0.14, s * 0.17], [0.03, 0.1, 0.014]);
      }
      b.box([0, 0.01, 0], [0.35, 0.015, 0.33]);
    }, [0, [0, 7, -5][i] ?? 0, 0]);
  }
}
