// garden3d/park-fixtures3d.js
// "Discoveries" for the amusement-park scene: one small stall on the little plaza (the garden's pond spot).
// Garden discovery ids are mapped so the existing discovery engine can drive the park unchanged.
import * as THREE from '../vendor/three/three.module.min.js?v=3e690ac7d1';

const M = (color, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, flatShading: true }, extra));
const mesh = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; };

export const PARK_FIXTURE_IDS = ['icecream', 'fountain', 'popcorn', 'cotton', 'balloon', 'pinwheel'];
export const PARK_FIXTURE_NAMES = { icecream: '霜淇淋車', fountain: '噴水池', popcorn: '爆米花車', cotton: '棉花糖攤', balloon: '氣球攤', pinwheel: '彩虹風車' };
const FROM_GARDEN = { bridge: 'icecream', fountain: 'fountain', rabbit: 'popcorn', birdbath: 'cotton', arch: 'balloon', windmill: 'pinwheel' };
export function parkFixtureId(id) {
  if (PARK_FIXTURE_IDS.indexOf(id) >= 0) return id;
  return FROM_GARDEN[id] || 'icecream';
}

function wheel(g, x, z) {
  const w = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 12), M('#5d5f6e')); w.rotation.x = Math.PI / 2; w.position.set(x, 0.22, z); g.add(w);
}
function cart(body, roof) {
  const g = new THREE.Group();
  const box = mesh(new THREE.BoxGeometry(2.2, 1.1, 1.2), M(body)); box.position.y = 0.95; g.add(box);
  const counter = mesh(new THREE.BoxGeometry(2.3, 0.12, 1.35), M('#fff7ea')); counter.position.y = 1.52; g.add(counter);
  [-0.95, 0.95].forEach((x) => { const p = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), M('#fff7ea')); p.position.set(x, 2.0, 0.55); g.add(p); });
  const awning = mesh(new THREE.BoxGeometry(2.5, 0.12, 1.6), M(roof)); awning.position.set(0, 2.55, 0.1); awning.rotation.x = 0.12; g.add(awning);
  wheel(g, -0.7, 0.62); wheel(g, 0.7, 0.62); wheel(g, -0.7, -0.62); wheel(g, 0.7, -0.62);
  return g;
}

const builders = {
  icecream() {
    const g = cart('#bfe3e8', '#f6b8c8');
    const cone = mesh(new THREE.ConeGeometry(0.32, 0.8, 8), M('#e7b877')); cone.rotation.x = Math.PI; cone.position.set(0, 3.15, 0.1); g.add(cone);
    [['#fff4e0', 0], ['#f7bfd0', 0.28], ['#c8e6b8', 0.5]].forEach(([c, y]) => { const s = mesh(new THREE.SphereGeometry(0.34 - y * 0.25, 10, 8), M(c)); s.position.set(0, 3.6 + y, 0.1); g.add(s); });
    return g;
  },
  popcorn() {
    const g = cart('#f2d27a', '#e86f5c');
    const box = mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.7, 8), M('#e86f5c')); box.position.set(0, 3.0, 0.1); g.add(box);
    for (let i = 0; i < 9; i++) { const k = mesh(new THREE.IcosahedronGeometry(0.14, 0), M('#fff6d8')); k.position.set(Math.cos(i * 0.7) * 0.25, 3.4 + (i % 3) * 0.1, 0.1 + Math.sin(i * 0.7) * 0.25); g.add(k); }
    return g;
  },
  cotton() {
    const g = cart('#d8c8f0', '#f7b6cf');
    const stick = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), M('#fff7ea')); stick.position.set(0, 3.0, 0.1); g.add(stick);
    const fluff = mesh(new THREE.IcosahedronGeometry(0.55, 1), M('#f9c6dc')); fluff.position.set(0, 3.55, 0.1); g.add(fluff);
    g.userData.animate = (t) => { fluff.rotation.y = t * 0.6; };
    return g;
  },
  balloon() {
    const g = new THREE.Group();
    const stand = mesh(new THREE.BoxGeometry(1.4, 0.9, 0.9), M('#9cc7e8')); stand.position.y = 0.45; g.add(stand);
    const balloons = [];
    ['#f28b82', '#fbd46d', '#9ed99a', '#8ec5f0', '#c9a6ef', '#f7a8c8'].forEach((c, i) => {
      const a = i * 1.05, b = new THREE.Group(); b.position.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.3);
      const str = mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.6, 4), M('#ffffff'), false); str.position.y = 1.7; b.add(str);
      const ball = mesh(new THREE.SphereGeometry(0.3, 10, 8), M(c, { roughness: 0.4 })); ball.scale.y = 1.2; ball.position.y = 2.6 + (i % 2) * 0.25; b.add(ball);
      g.add(b); balloons.push(b);
    });
    g.userData.animate = (t) => { balloons.forEach((b, i) => { b.rotation.z = Math.sin(t * 1.2 + i) * 0.06; }); };
    return g;
  },
  fountain() {
    const g = new THREE.Group();
    const basin = mesh(new THREE.CylinderGeometry(1.6, 1.75, 0.45, 20), M('#d9dfe6')); basin.position.y = 0.22; g.add(basin);
    const water = mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.06, 20), M('#9fd6e6', { roughness: 0.15, emissive: '#9fd6e6', emissiveIntensity: 0.25 }), false); water.position.y = 0.44; g.add(water);
    const col = mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.2, 8), M('#e6ebf0')); col.position.y = 1.0; g.add(col);
    const bowl = mesh(new THREE.CylinderGeometry(0.7, 0.3, 0.25, 12), M('#e6ebf0')); bowl.position.y = 1.65; g.add(bowl);
    const jet = mesh(new THREE.ConeGeometry(0.22, 0.9, 8), M('#cdeefa', { transparent: true, opacity: 0.75, emissive: '#cdeefa', emissiveIntensity: 0.3 }), false); jet.position.y = 2.2; g.add(jet);
    g.userData.animate = (t) => { jet.scale.y = 0.85 + Math.sin(t * 3) * 0.15; };
    return g;
  },
  pinwheel() {
    const g = new THREE.Group();
    const pole = mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 8), M('#fff7ea')); pole.position.y = 1.6; g.add(pole);
    const head = new THREE.Group(); head.position.set(0, 3.2, 0.12); g.add(head);
    ['#f28b82', '#fbd46d', '#9ed99a', '#8ec5f0', '#c9a6ef', '#f7a8c8'].forEach((c, i) => {
      const blade = mesh(new THREE.ConeGeometry(0.35, 1.1, 3), M(c)); blade.position.set(0, 0.55, 0); const arm = new THREE.Group(); arm.add(blade); arm.rotation.z = i * Math.PI / 3; head.add(arm);
    });
    const hub = mesh(new THREE.SphereGeometry(0.14, 8, 6), M('#ffffff')); hub.position.z = 0.1; head.add(hub);
    g.userData.animate = (t) => { head.rotation.z = -t * 1.6; };
    return g;
  },
};

export function createParkFixture(id) {
  const key = parkFixtureId(id), g = builders[key]();
  g.userData.fixtureId = key;
  return g;
}
export function disposeParkFixture(obj) {
  obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
}
