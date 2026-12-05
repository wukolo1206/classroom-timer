// garden3d/bridge.js
// Loaded as <script type="module"> after garden/app.js. If this module fails to load (old browser),
// window.Garden3D stays undefined and the garden simply stays 2D.
import { createGarden3D } from './stage3d.js?v=fcd8020a16';
import { PARK_STAGE_NAMES } from './park-world.js?v=0b9316a31d';
import { PARK_FIXTURE_NAMES, parkFixtureId } from './park-fixtures3d.js?v=3b65476c01';

function webglOk() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch (e) { return false; }
}
window.Garden3D = {
  supported: webglOk(), create: createGarden3D,
  // names app.js shows while the amusement park is on screen (garden discovery ids map to park stalls)
  park: { stageNames: PARK_STAGE_NAMES.slice(), themeName: (id) => PARK_FIXTURE_NAMES[parkFixtureId(id)] },
};
window.dispatchEvent(new Event('garden3d-ready'));
