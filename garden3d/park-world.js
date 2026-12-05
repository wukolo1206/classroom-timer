// garden3d/park-world.js
// 3D amusement-park world ("遠足遊樂園"), same interface as world.js so stage3d / preview can swap scenes.
// Design: docs/superpowers/specs/2026-12-04-amusement-park-scene-design.md — every ride stands from the start
// (dim and still); each stage switches one ride on (lights + motion); stage 7 light strings at dusk, stage 8 fireworks.
// Partners keep the garden's meadow slots (layout.js), so no ride, track or pole is placed on the meadow.
import * as THREE from '../vendor/three/three.module.min.js?v=3e690ac7d1';
import { POND, BEDS } from './layout.js?v=24350342a5';
import { createParkFixture, disposeParkFixture, parkFixtureId } from './park-fixtures3d.js?v=3b65476c01';

export const PARK_STAGE_NAMES = ['夥伴入園', '旋轉木馬', '小火車', '咖啡杯', '熱氣球', '摩天輪', '黃昏燈海', '煙火之夜'];

const MOODS = [
  { skyTop: '#a9d6ec', skyMid: '#cfe8ef', skyBot: '#f3f1dc', fog: '#d8ebe8', hemiSky: '#fffbea', hemiGround: '#9cb870', hemi: 1.05, light: '#fff1d2', lightI: 2.2, lightPos: [9, 15, 7], exposure: 0.92, disc: '#ffd977', discPos: [-16, 7, -40], cloud: '#ffffff', cloudGlow: 0.45 },
  { skyTop: '#9aa8d6', skyMid: '#f2b0a4', skyBot: '#ffd59a', fog: '#f0c9ae', hemiSky: '#ffd8b4', hemiGround: '#b4a27b', hemi: 0.95, light: '#ffb07a', lightI: 1.7, lightPos: [-16, 5, -4], exposure: 0.95, disc: '#ff9a5c', discPos: [-18, 2.4, -40], cloud: '#ffd2c2', cloudGlow: 0.35 },
  { skyTop: '#16224a', skyMid: '#2c3c70', skyBot: '#4c5a88', fog: '#323f68', hemiSky: '#93a6d8', hemiGround: '#33423c', hemi: 0.55, light: '#bccbff', lightI: 0.6, lightPos: [10, 14, -4], exposure: 1.0, disc: '#ff9a5c', discPos: [-18, -12, -40], cloud: '#6f7aa6', cloudGlow: 0.1 },
];

// Same rolling hills as the garden but no pond hollow: the pond spot is a flat little plaza here.
export function parkGroundY(x, z) {
  const r = Math.hypot(x, z), k = Math.min(1, Math.max(0, (r - 7) / 12));
  return (0.16 * Math.sin(x * 0.45) * Math.cos(z * 0.38) + 0.08 * Math.sin(x * 1.1 + z * 0.7)) * (0.35 + 0.65 * k) + k * k * 1.6;
}

// Ride positions (outside the partner meadow: x -9.6..1.3 / z -2.2..7.2, plus the front strip z > 4.9).
const CAROUSEL = [8.7, -1.9], CUPS = [-12.2, -8.4], BALLOON = [-7.6, -12.6], WHEEL = [7.2, -13.6], ARCH = [-1.6, -10.6];
const TRACK = { x: -1.2, z: -5.6, rx: 8.2, rz: 2.0 };

export function createParkWorld(scene) {
  const groundY = parkGroundY;
  let seed = 4080;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const mats = {};
  const mat = (color, extra) => { const key = color + JSON.stringify(extra || {}); if (!mats[key]) mats[key] = new THREE.MeshStandardMaterial(Object.assign({ color, flatShading: true, roughness: 0.85 }, extra)); return mats[key]; };
  const mesh = (geo, material, { cast = true, receive = true } = {}) => { const m = new THREE.Mesh(geo, material); m.castShadow = cast; m.receiveShadow = receive; return m; };
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  // ---------- stage reveal system (same contract as world.js) ----------
  let stage = 0, stageAt = 0, clock = 0, mood = 0, moodDrawn = -1;
  const reveals = [];
  function reveal(from, opts) {
    const r = Object.assign({ from, until: 99, delay: 0, dur: 1.6, p: 0 }, opts);
    reveals.push(r); r.apply(0); return r;
  }

  // ---------- sky, fog, lights ----------
  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 2; skyCanvas.height = 256;
  const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTex;
  scene.fog = new THREE.Fog('#d8ebe8', 26, 66);
  const hemi = new THREE.HemisphereLight('#fffbea', '#9cb870', 1.05); scene.add(hemi);
  const sunLight = new THREE.DirectionalLight('#fff1d2', 2.2);
  sunLight.castShadow = true; sunLight.shadow.mapSize.set(1024, 1024);
  Object.assign(sunLight.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 });
  sunLight.shadow.bias = -0.0006; sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight, sunLight.target);

  // ---------- terrain with painted plaza and paths ----------
  const onPlaza = (x, z) => Math.hypot(x + 3.6, (z - 2.6) * 0.9) < 6.8 || Math.hypot(x - POND.x, z - POND.z) < 2.9;
  const onPath = (x, z) => (Math.abs(x - 0.4) < 0.9 && z > 2 && z < 12) || (Math.abs(x + 1.4) < 0.9 && z < -2 && z > -11) || (Math.abs(z - 0.8) < 0.8 && x > 2 && x < 9);
  {
    const geo = new THREE.PlaneGeometry(96, 96, 80, 80); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, groundY(pos.getX(i), pos.getZ(i)));
    const flat = geo.toNonIndexed(), fp = flat.attributes.position, colors = [];
    const g1 = new THREE.Color('#b2d07e'), g2 = new THREE.Color('#9cbd6a'), t1 = new THREE.Color('#efe1bd'), t2 = new THREE.Color('#e6d3a8'), c = new THREE.Color();
    for (let i = 0; i < fp.count; i += 3) {
      const x = (fp.getX(i) + fp.getX(i + 1) + fp.getX(i + 2)) / 3, z = (fp.getZ(i) + fp.getZ(i + 1) + fp.getZ(i + 2)) / 3;
      if (onPlaza(x, z) || onPath(x, z)) c.copy(t1).lerp(t2, (Math.floor(x * 0.9) + Math.floor(z * 0.9)) & 1 ? 0.75 : rand() * 0.25);
      else c.copy(g1).lerp(g2, rand() * 0.8);
      for (let j = 0; j < 3; j++) colors.push(c.r, c.g, c.b);
    }
    flat.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); flat.computeVertexNormals();
    scene.add(mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }), { cast: false }));
  }
  [[-24, -36, 16, 5, 9, '#a6c38b'], [2, -42, 22, 7, 10, '#b3cd97'], [28, -34, 15, 6, 8, '#9dbb84'], [-40, -18, 12, 4, 9, '#b6cf9a'], [40, -14, 13, 5, 9, '#adc891']]
    .forEach(([x, z, sx, sy, sz, col]) => { const h = mesh(new THREE.IcosahedronGeometry(1, 2), mat(col), { cast: false }); h.scale.set(sx, sy, sz); h.position.set(x, -1, z); scene.add(h); });

  // ---------- bulbs: every ride owns one material so it lights up on its own stage ----------
  const bulbGeo = new THREE.SphereGeometry(0.1, 6, 4);
  function bulbMat(color) { return new THREE.MeshStandardMaterial({ color: '#fdf3d0', emissive: color, emissiveIntensity: 0.0, roughness: 0.4 }); }
  function bulbs(parent, points, material) { points.forEach((p) => { const b = new THREE.Mesh(bulbGeo, material); b.position.copy(p); parent.add(b); }); }
  // off = grey bulb; on = warm glow that is visible even in daylight and stronger at dusk
  const OFF = new THREE.Color('#9a958a'), ONC = new THREE.Color('#fff6d8');
  const lightLevel = (m, on, night) => { m.emissiveIntensity = on * (2.2 + night * 1.2); m.color.copy(OFF).lerp(ONC, on); };

  // vertex-coloured stripes for cones / spheres (alternating faces by angle)
  function striped(geo, colA, colB, segments) {
    const g = geo.toNonIndexed(), p = g.attributes.position, out = [], a = new THREE.Color(colA), b = new THREE.Color(colB);
    for (let i = 0; i < p.count; i += 3) {
      const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
      const k = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * segments) % 2, c = k ? a : b;
      for (let j = 0; j < 3; j++) out.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); return g;
  }
  const vmat = (extra) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, flatShading: true, roughness: 0.75 }, extra));

  // ---------- rides ----------
  const rides = [];
  function addRide(from, ride) { ride.on = 0; ride.angle = 0; rides.push(ride); reveal(from, { dur: 2.2, apply: (p) => { ride.on = p; } }); return ride; }

  // stage 1: entrance arch with a sign (lit from the start once the first partner walks in)
  {
    const g = new THREE.Group(), [x, z] = ARCH; g.position.set(x, groundY(x, z), z); scene.add(g);
    const pillarMat = mat('#f6e3c3'), capMat = mat('#e98b72');
    [-2.4, 2.4].forEach((dx) => {
      const p = mesh(new THREE.CylinderGeometry(0.32, 0.38, 3.4, 10), pillarMat); p.position.set(dx, 1.7, 0); g.add(p);
      const cap = mesh(new THREE.ConeGeometry(0.55, 0.9, 10), capMat); cap.position.set(dx, 3.85, 0); g.add(cap);
    });
    const arc = mesh(new THREE.TorusGeometry(2.4, 0.2, 8, 24, Math.PI), mat('#f3c86b')); arc.position.y = 3.2; g.add(arc);
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const cx = c.getContext('2d');
    cx.fillStyle = '#fff7e8'; cx.beginPath(); cx.roundRect(6, 6, 500, 116, 40); cx.fill(); cx.lineWidth = 8; cx.strokeStyle = '#e98b72'; cx.stroke();
    cx.fillStyle = '#c4573d'; cx.font = 'bold 66px "Noto Sans TC","Microsoft JhengHei",sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('遠足遊樂園', 256, 68);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 })); sign.position.set(0, 4.55, 0.25); g.add(sign);
    const bm = bulbMat('#ffcf66'), pts = [];
    for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14; pts.push(new THREE.Vector3(Math.cos(a) * 2.4, 3.2 + Math.sin(a) * 2.4, 0.22)); }
    bulbs(g, pts, bm);
    addRide(0, { bm, tick() {} });
  }

  // stage 2: carousel
  {
    const g = new THREE.Group(), [x, z] = CAROUSEL; g.position.set(x, groundY(x, z), z); scene.add(g);
    const base = mesh(new THREE.CylinderGeometry(2.0, 2.1, 0.3, 24), mat('#f4e2c4')); base.position.y = 0.15; g.add(base);
    const spin = new THREE.Group(); g.add(spin);
    const pole = mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.6, 10), mat('#f3c86b')); pole.position.y = 1.5; spin.add(pole);
    const roof = mesh(striped(new THREE.ConeGeometry(2.3, 1.2, 16, 1), '#ef8f8f', '#fff4e6', 16), vmat()); roof.position.y = 3.35; spin.add(roof);
    const rim = mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.25, 16, 1, true), mat('#f3c86b', { side: THREE.DoubleSide })); rim.position.y = 2.65; spin.add(rim);
    const horses = [], cols = ['#ffffff', '#f6d5a8', '#cfe3f6', '#f9d3df', '#d8f0cf', '#e6dcf6'];
    cols.forEach((col, i) => {
      const a = i * Math.PI / 3, h = new THREE.Group(); h.position.set(Math.cos(a) * 1.45, 0, Math.sin(a) * 1.45); h.rotation.y = -a;
      const rod = mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.3, 5), mat('#f3c86b')); rod.position.y = 1.45; h.add(rod);
      const horse = new THREE.Group(); h.add(horse);
      const body = mesh(new THREE.BoxGeometry(0.28, 0.32, 0.75), mat(col)); body.position.y = 1.1; horse.add(body);
      const neck = mesh(new THREE.BoxGeometry(0.22, 0.42, 0.22), mat(col)); neck.position.set(0, 1.35, 0.33); neck.rotation.x = 0.4; horse.add(neck);
      const head = mesh(new THREE.BoxGeometry(0.2, 0.2, 0.34), mat(col)); head.position.set(0, 1.55, 0.48); horse.add(head);
      const mane = mesh(new THREE.BoxGeometry(0.06, 0.3, 0.25), mat('#e98b72')); mane.position.set(0, 1.45, 0.3); horse.add(mane);
      spin.add(h); horses.push(horse);
    });
    const bm = bulbMat('#ffd66e'), pts = [];
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; pts.push(new THREE.Vector3(Math.cos(a) * 2.32, 2.55, Math.sin(a) * 2.32)); }
    bulbs(spin, pts, bm);
    addRide(1, { bm, tick(dt, t, on) { this.angle += dt * 0.55 * on; spin.rotation.y = this.angle; horses.forEach((h, i) => { h.position.y = on * Math.sin(t * 2.2 + i * 1.3) * 0.18; }); } });
  }

  // stage 3: little train on an oval track behind the meadow
  {
    const pts = [];
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, x = TRACK.x + Math.cos(a) * TRACK.rx, z = TRACK.z + Math.sin(a) * TRACK.rz; pts.push(new THREE.Vector3(x, groundY(x, z) + 0.06, z)); }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    scene.add(mesh(new THREE.TubeGeometry(curve, 128, 0.07, 5, true), mat('#9a7b5c'), { cast: false }));
    const bed = mesh(new THREE.TubeGeometry(curve, 128, 0.32, 4, true), mat('#d7c3a0'), { cast: false }); bed.scale.y = 0.15; bed.position.y = -0.02; scene.add(bed);
    const cars = [], bm = bulbMat('#ffe08a');
    ['#e86f5c', '#f3c86b', '#8ec5f0', '#9ed99a'].forEach((col, i) => {
      const car = new THREE.Group();
      const body = mesh(new THREE.BoxGeometry(0.62, i === 0 ? 0.62 : 0.42, 1.0), mat(col)); body.position.y = i === 0 ? 0.42 : 0.33; car.add(body);
      if (i === 0) {
        const chimney = mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.4, 8), mat('#5d5f6e')); chimney.position.set(0, 0.9, 0.3); car.add(chimney);
        const cab = mesh(new THREE.BoxGeometry(0.66, 0.4, 0.42), mat('#fff4e6')); cab.position.set(0, 0.9, -0.25); car.add(cab);
        bulbs(car, [new THREE.Vector3(0, 0.5, 0.52)], bm);
      } else bulbs(car, [new THREE.Vector3(-0.2, 0.6, 0), new THREE.Vector3(0.2, 0.6, 0)], bm);
      [-0.32, 0.32].forEach((dz) => [-0.33, 0.33].forEach((dx) => { const w = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10), mat('#5d5f6e')); w.rotation.z = Math.PI / 2; w.position.set(dx, 0.12, dz); car.add(w); }));
      scene.add(car); cars.push(car);
    });
    const P = new THREE.Vector3(), T = new THREE.Vector3();
    const place = (u) => cars.forEach((car, i) => {
      const k = ((u - i * 0.026) % 1 + 1) % 1; curve.getPointAt(k, P); curve.getTangentAt(k, T);
      car.position.copy(P); car.rotation.y = Math.atan2(T.x, T.z);
    });
    place(0.18);
    addRide(2, { bm, u: 0.18, tick(dt, t, on) { if (on > 0) { this.u = (this.u + dt * 0.035 * on) % 1; place(this.u); } } });
  }

  // stage 4: coffee cups
  {
    const g = new THREE.Group(), [x, z] = CUPS; g.position.set(x, groundY(x, z), z); scene.add(g);
    const base = mesh(new THREE.CylinderGeometry(1.95, 2.0, 0.22, 24), mat('#eadcf3')); base.position.y = 0.11; g.add(base);
    const turn = new THREE.Group(); turn.position.y = 0.22; g.add(turn);
    const pot = mesh(new THREE.SphereGeometry(0.45, 12, 8), mat('#f6b8c8')); pot.position.y = 0.4; pot.scale.y = 0.85; turn.add(pot);
    const cups = [];
    ['#8ec5f0', '#fbd46d', '#9ed99a', '#f28b82'].forEach((col, i) => {
      const a = i * Math.PI / 2, cup = new THREE.Group(); cup.position.set(Math.cos(a) * 1.2, 0, Math.sin(a) * 1.2);
      const shell = mesh(new THREE.CylinderGeometry(0.5, 0.36, 0.5, 14, 1, true), mat(col, { side: THREE.DoubleSide })); shell.position.y = 0.3; cup.add(shell);
      const bottom = mesh(new THREE.CircleGeometry(0.36, 14), mat(col)); bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.06; cup.add(bottom);
      const handle = mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 10), mat(col)); handle.position.set(0.52, 0.32, 0); cup.add(handle);
      turn.add(cup); cups.push(cup);
    });
    const bm = bulbMat('#ff9fc0'), pts = [];
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 1.92, 0.28, Math.sin(a) * 1.92)); }
    bulbs(g, pts, bm);
    addRide(3, { bm, tick(dt, t, on) { this.angle += dt * 0.5 * on; turn.rotation.y = this.angle; cups.forEach((c, i) => { c.rotation.y = this.angle * (i % 2 ? -2.4 : 2.0); }); } });
  }

  // stage 5: hot-air balloon that lifts off and floats on its tether
  {
    const g = new THREE.Group(), [x, z] = BALLOON; g.position.set(x, groundY(x, z), z); scene.add(g);
    const pad = mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.08, 16), mat('#e6d3a8'), { cast: false }); pad.position.y = 0.04; g.add(pad);
    const lift = new THREE.Group(); g.add(lift);
    const basket = mesh(new THREE.BoxGeometry(0.75, 0.55, 0.75), mat('#b07a4f')); basket.position.y = 0.32; lift.add(basket);
    const env = mesh(striped(new THREE.SphereGeometry(1.25, 16, 12), '#f28b82', '#fbd46d', 12), vmat()); env.scale.set(1, 1.18, 1); env.position.y = 2.45; lift.add(env);
    [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]].forEach(([dx, dz]) => { const r = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.95, 4), mat('#6b5a48'), { cast: false }); r.position.set(dx, 1.05, dz); lift.add(r); });
    const rope = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 4), mat('#f6efe0'), { cast: false }); rope.visible = false; g.add(rope);
    const bm = bulbMat('#ffb060'); bulbs(lift, [new THREE.Vector3(0, 0.95, 0)], bm);
    addRide(4, { bm, tick(dt, t, on) {
      const h = easeOut(on) * 1.8 + on * Math.sin(t * 0.8) * 0.15; lift.position.y = h; lift.rotation.y = t * 0.1 * on;
      rope.visible = h > 0.2; rope.scale.y = Math.max(0.01, h); rope.position.y = h / 2 + 0.05;
    } });
  }

  // stage 6: Ferris wheel (the park's main landmark)
  {
    const g = new THREE.Group(), [x, z] = WHEEL; g.position.set(x, groundY(x, z), z); g.rotation.y = -0.25; scene.add(g);
    const R = 2.6, H = 3.2, frameMat = mat('#f6f1e6');
    [-0.55, 0.55].forEach((dz) => [-1, 1].forEach((sx) => {
      const leg = mesh(new THREE.CylinderGeometry(0.1, 0.13, H + 0.4, 6), frameMat); leg.position.set(sx * 1.1, H / 2, dz); leg.rotation.z = sx * 0.24; g.add(leg);
    }));
    const wheel = new THREE.Group(); wheel.position.y = H; g.add(wheel);
    const rimMat = mat('#8ec5f0');
    [-0.4, 0.4].forEach((dz) => { const rim = mesh(new THREE.TorusGeometry(R, 0.07, 6, 40), rimMat); rim.position.z = dz; wheel.add(rim); });
    const hub = mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.0, 10), mat('#f3c86b')); hub.rotation.x = Math.PI / 2; wheel.add(hub);
    const gondolas = [], cols = ['#f28b82', '#fbd46d', '#9ed99a', '#8ec5f0', '#c9a6ef', '#f7a8c8', '#ffb37a', '#7fd1c7'];
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const spoke = mesh(new THREE.BoxGeometry(0.06, R, 0.06), frameMat); spoke.position.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0); spoke.rotation.z = a - Math.PI / 2; wheel.add(spoke);
      const gd = new THREE.Group(); gd.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); wheel.add(gd);
      const cab = mesh(new THREE.BoxGeometry(0.62, 0.52, 0.62), mat(cols[i])); cab.position.y = -0.45; gd.add(cab);
      const top = mesh(new THREE.ConeGeometry(0.46, 0.28, 4), mat('#fff4e6')); top.position.y = -0.06; top.rotation.y = Math.PI / 4; gd.add(top);
      gondolas.push(gd);
    }
    const bm = bulbMat('#ffe7a0'), pts = [];
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * (R + 0.1), Math.sin(a) * (R + 0.1), 0.45)); }
    bulbs(wheel, pts, bm);
    addRide(5, { bm, tick(dt, t, on) { this.angle += dt * 0.16 * on; wheel.rotation.z = this.angle; gondolas.forEach((gd) => { gd.rotation.z = -this.angle; }); } });
  }

  // ---------- planters on the garden's flower-bed spots (reserved for partners anyway) ----------
  const FLOWERS = ['#fff3d6', '#f7c2a8', '#cbb8ec', '#f28b82'];
  BEDS.forEach(([bx, bz, r]) => {
    const g = new THREE.Group(); g.position.set(bx, groundY(bx, bz), bz); scene.add(g);
    const pot = mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.62, 0.42, 14), mat('#e2bf96')); pot.position.y = 0.21; g.add(pot);
    const soil = mesh(new THREE.CylinderGeometry(r * 0.66, r * 0.66, 0.05, 14), mat('#8a6a4a'), { cast: false }); soil.position.y = 0.43; g.add(soil);
    for (let i = 0; i < 9; i++) {
      const a = rand() * 6.28, d = Math.sqrt(rand()) * r * 0.55, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const leaf = mesh(new THREE.SphereGeometry(0.12, 6, 4), mat('#86b363')); leaf.scale.set(1.3, 0.45, 1.0); leaf.position.set(x, 0.5, z); g.add(leaf);
      const f = mesh(new THREE.SphereGeometry(0.12, 10, 8), mat(FLOWERS[i % 4], { flatShading: false, roughness: 0.6 })); f.scale.y = 0.7; f.position.set(x, 0.64, z); g.add(f);
      const dot = mesh(new THREE.SphereGeometry(0.045, 6, 4), mat('#ffd56b')); dot.position.set(x, 0.72, z); g.add(dot);
    }
  });

  // ---------- stage 7: light strings around the meadow (outside partner slots) ----------
  const POLES = [[-10.6, -2.8], [-5.8, -3.0], [-1.0, -3.0], [3.4, -2.9]]; // one line behind the meadow, never in front of partners
  const stringColors = ['#ff7b7b', '#ffd36b', '#7fd88a', '#7fb8ff', '#d79bff'];
  const stringMats = stringColors.map((c) => bulbMat(c));
  POLES.forEach(([x, z]) => { const p = mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.6, 6), mat('#6b5a48')); p.position.set(x, groundY(x, z) + 1.3, z); scene.add(p); });
  for (let i = 0; i < POLES.length - 1; i++) {
    const [ax, az] = POLES[i], [bx, bz] = POLES[i + 1], ay = groundY(ax, az) + 2.55, by = groundY(bx, bz) + 2.55, n = 10;
    const pts = [];
    for (let k = 0; k <= n; k++) { const t = k / n; pts.push(new THREE.Vector3(ax + (bx - ax) * t, ay + (by - ay) * t - Math.sin(t * Math.PI) * 0.45, az + (bz - az) * t)); }
    scene.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.012, 3), mat('#5a4a3a'), { cast: false }));
    pts.slice(1, -1).forEach((p, k) => { const b = new THREE.Mesh(bulbGeo, stringMats[(i + k) % stringMats.length]); b.position.copy(p).y -= 0.08; scene.add(b); });
  }
  let stringsP = 0; reveal(6, { dur: 3, apply: (p) => { stringsP = p; } });

  // ---------- sky objects: sun, clouds, moon, stars ----------
  function glow(col, size) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    grad.addColorStop(0, col); grad.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false })); s.scale.setScalar(size); return s;
  }
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(2, 20, 12), new THREE.MeshBasicMaterial({ color: '#ffd977', fog: false }));
  const sunHalo = glow('rgba(255,236,180,.9)', 13); scene.add(sunDisc, sunHalo);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 20, 12), new THREE.MeshBasicMaterial({ color: '#fff4d6', fog: false, transparent: true, opacity: 0 }));
  moon.position.set(16, 9, -36); const moonHalo = glow('rgba(220,230,255,.8)', 10); moonHalo.position.copy(moon.position); scene.add(moon, moonHalo);
  const clouds = [];
  [[-14, 9.5, -32], [8, 11, -38], [22, 9, -28], [-30, 10, -40]].forEach(([x, y, z]) => {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const cm = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.45, flatShading: true, fog: false });
    [[0, 0, 1.6], [1.6, -0.3, 1.2], [-1.6, -0.4, 1.1], [0.6, 0.6, 1.1]].forEach(([dx, dy, r]) => { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cm); p.position.set(dx, dy, 0); p.scale.y = 0.75; g.add(p); });
    g.userData.mat = cm; scene.add(g); clouds.push(g);
  });
  const stars = [];
  for (let i = 0; i < 12; i++) {
    const s = glow('rgba(255,250,220,1)', 0.9 + rand() * 0.6); s.position.set(-30 + rand() * 60, 8 + rand() * 6, -44 + rand() * 6); s.userData.phase = rand() * 6; s.material.opacity = 0; scene.add(s); stars.push(s);
  }
  let nightP = 0; reveal(7, { dur: 6, apply: (p) => { nightP = p; } });

  // ---------- stage 8: fireworks (fixed pool of 3 bursts, never more) ----------
  const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const BURST = 48, bursts = [];
  const fwColors = ['#ff7b7b', '#ffd36b', '#7fd88a', '#7fb8ff', '#d79bff', '#ffa8d8'];
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.BufferGeometry(), dirs = new Float32Array(BURST * 3);
    for (let k = 0; k < BURST; k++) { const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u); dirs[k * 3] = Math.cos(a) * s; dirs[k * 3 + 1] = u; dirs[k * 3 + 2] = Math.sin(a) * s; }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BURST * 3), 3));
    const pm = new THREE.PointsMaterial({ size: 1.2, map: dotTex, alphaTest: 0.01, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, color: fwColors[i] });
    const pts = new THREE.Points(geo, pm); pts.visible = false; pts.frustumCulled = false; scene.add(pts);
    bursts.push({ pts, dirs, age: 9, wait: i * 0.8, center: new THREE.Vector3(), colorAt: i }); // staggered so the three never go dark together
  }
  function updateFireworks(dt, active) {
    bursts.forEach((b) => {
      if (!active) b.wait = bursts.indexOf(b) * 0.8;
      else if (b.wait > 0) { b.wait -= dt; b.pts.visible = false; return; }
      if (dt > 0) b.age += dt;
      if (b.age > 2.4 && active && dt > 0) {
        b.age = 0; b.center.set(-16 + rand() * 32, 4.6 + rand() * 1.2, -24 - rand() * 6); // the camera looks down: the sky is a thin band just above the far hills
        b.colorAt = (b.colorAt + 1 + Math.floor(rand() * 3)) % fwColors.length; b.pts.material.color.set(fwColors[b.colorAt]);
      }
      const show = active && b.age < 2.0;
      b.pts.visible = show; if (!show) return;
      const r = easeOut(Math.min(1, b.age / 1.1)) * 2.4, fall = b.age * b.age * 0.35, p = b.pts.geometry.attributes.position;
      for (let k = 0; k < BURST; k++) p.setXYZ(k, b.center.x + b.dirs[k * 3] * r, b.center.y + b.dirs[k * 3 + 1] * r - fall, b.center.z + b.dirs[k * 3 + 2] * r);
      p.needsUpdate = true; b.pts.material.opacity = clamp01(1.6 - b.age * 0.8);
    });
  }

  // ---------- discoveries: one stall on the little plaza (garden's pond spot) ----------
  let themeId = 'icecream', fixture = null, outgoing = null, fadeP = 1;
  function placeFixture(obj) { obj.position.set(POND.x, groundY(POND.x, POND.z), POND.z); obj.rotation.y = -0.35; obj.userData.size = 0.72; scene.add(obj); } // smaller than garden scenes so the Ferris wheel stays visible
  fixture = createParkFixture(themeId); placeFixture(fixture); fixture.scale.setScalar(0.72);
  function applyTheme() {
    if (fixture) fixture.scale.setScalar(0.72 * Math.max(0.0001, easeOut(fadeP)));
    if (outgoing) outgoing.scale.setScalar(0.72 * Math.max(0.0001, 1 - fadeP));
    if (fadeP >= 1 && outgoing) { scene.remove(outgoing); disposeParkFixture(outgoing); outgoing = null; }
  }
  function setTheme(id, instant) {
    const key = parkFixtureId(id);
    if (key === themeId) { if (instant && fadeP < 1) { fadeP = 1; applyTheme(); } return; }
    if (outgoing) { scene.remove(outgoing); disposeParkFixture(outgoing); }
    outgoing = fixture; themeId = key; fixture = createParkFixture(key); placeFixture(fixture);
    fadeP = instant ? 1 : 0; applyTheme();
  }

  // ---------- mood (light & colour) ----------
  const cA = new THREE.Color(), cB = new THREE.Color();
  const seg = (m) => (m <= 1 ? [0, m] : [1, m - 1]);
  function lerpKey(key, m, out) { const [i, t] = seg(m); return out.set(MOODS[i][key]).lerp(cB.set(MOODS[i + 1][key]), t); }
  function lerpNum(key, m) { const [i, t] = seg(m); return MOODS[i][key] + (MOODS[i + 1][key] - MOODS[i][key]) * t; }
  function lerpVec(key, m, v) { const [i, t] = seg(m), a = MOODS[i][key], b = MOODS[i + 1][key]; return v.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); }
  function applyMood(renderer) {
    if (Math.abs(mood - moodDrawn) > 0.002) {
      const g = skyCanvas.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#' + lerpKey('skyTop', mood, cA).getHexString()); grad.addColorStop(0.55, '#' + lerpKey('skyMid', mood, cA).getHexString()); grad.addColorStop(1, '#' + lerpKey('skyBot', mood, cA).getHexString());
      g.fillStyle = grad; g.fillRect(0, 0, 2, 256); skyTex.needsUpdate = true; moodDrawn = mood;
    }
    lerpKey('fog', mood, scene.fog.color);
    lerpKey('hemiSky', mood, hemi.color); lerpKey('hemiGround', mood, hemi.groundColor); hemi.intensity = lerpNum('hemi', mood);
    lerpKey('light', mood, sunLight.color); sunLight.intensity = lerpNum('lightI', mood); lerpVec('lightPos', mood, sunLight.position);
    renderer.toneMappingExposure = lerpNum('exposure', mood);
    lerpKey('disc', mood, sunDisc.material.color); lerpVec('discPos', mood, sunDisc.position); sunHalo.position.copy(sunDisc.position);
    sunHalo.material.opacity = clamp01(1.6 - mood); sunDisc.visible = mood < 1.9;
    clouds.forEach((c) => { lerpKey('cloud', mood, c.userData.mat.color); c.userData.mat.emissive.copy(c.userData.mat.color); c.userData.mat.emissiveIntensity = lerpNum('cloudGlow', mood); });
    const night = clamp01(mood - 1);
    moon.material.opacity = night; moonHalo.material.opacity = night * 0.8; moon.visible = moonHalo.visible = night > 0.01;
  }

  // ---------- per-frame ----------
  function update(dt, renderer) {
    clock += dt;
    reveals.forEach((r) => {
      const on = stage >= r.from && stage < r.until, before = r.p;
      if (on) { if (clock - stageAt >= r.delay || r.p > 0) r.p = Math.min(1, r.p + dt / r.dur); }
      else r.p = Math.max(0, r.p - dt / (r.dur * 0.6));
      if (r.p !== before) r.apply(r.p);
    });
    const moodTarget = stage >= 7 ? 2 : stage >= 6 ? 1 : 0;
    if (mood !== moodTarget) { const step = dt / 6; mood = mood < moodTarget ? Math.min(moodTarget, mood + step) : Math.max(moodTarget, mood - step); }
    applyMood(renderer);
    const t = clock, dusk = clamp01(mood);
    rides.forEach((r) => { r.tick(dt, t, r.on); lightLevel(r.bm, r.on, dusk); });
    stringMats.forEach((m, i) => { m.emissiveIntensity = stringsP * (0.8 + dusk * 1.2) * (0.75 + 0.25 * Math.sin(t * 2.4 + i * 1.3)); });
    if (fadeP < 1 && dt > 0) { fadeP = Math.min(1, fadeP + dt / 6); applyTheme(); }
    if (fixture && fixture.userData.animate) fixture.userData.animate(t);
    clouds.forEach((g, i) => { g.position.x += dt * (0.25 + i * 0.05); if (g.position.x > 40) g.position.x = -40; });
    stars.forEach((s) => { s.material.opacity = nightP * (0.55 + 0.45 * Math.sin(t * 1.7 + s.userData.phase)); s.visible = nightP > 0.01; });
    updateFireworks(dt, stage >= 7 && nightP > 0.6);
  }
  function setStage(n, instant) {
    stage = Math.max(0, Math.min(7, n)); stageAt = clock;
    if (instant) {
      mood = stage >= 7 ? 2 : stage >= 6 ? 1 : 0;
      reveals.forEach((r) => { r.p = stage >= r.from && stage < r.until ? 1 : 0; r.apply(r.p); });
    }
  }
  return { groundY, POND, update, setStage, setTheme, sceneId: 'park', stageNames: PARK_STAGE_NAMES, get stage() { return stage; }, get mood() { return mood; }, get theme() { return { themeId, fade: fadeP }; }, get fireworks() { return bursts.filter((b) => b.pts.visible).length; } };
}
