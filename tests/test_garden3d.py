# tests/test_garden3d.py
"""3D garden checks (SwiftShader WebGL); isolated server, no production requests or student data."""
import functools, http.server, socketserver, sys, threading, unittest
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_garden import FAKE  # fake microphone / AudioContext shared with the 2D suite

ROOT = Path(__file__).resolve().parents[1]
GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
NO_WEBGL = "(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; })();"
UNTIL = "const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };"


class Garden3D(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass
        cls.server = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = 'http://127.0.0.1:%s/' % cls.server.server_address[1]
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(args=GL_ARGS)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close(); cls.pw.stop(); cls.server.shutdown(); cls.server.server_close()

    def open(self, path='garden.html', width=1366, webgl=True, enable=False):
        ctx = self.browser.new_context(viewport={'width': width, 'height': 768})
        self.addCleanup(ctx.close)
        ctx.add_init_script(FAKE)
        if not webgl:
            ctx.add_init_script(NO_WEBGL)
        if enable:
            ctx.add_init_script("localStorage.setItem('c408_garden_renderer3d','true')")
        page = ctx.new_page(); page.errors = []
        page.on('pageerror', lambda e: page.errors.append(str(e)))
        page.goto(self.url + path)
        return page

    def test_controller_swaps_avatar_and_fits_hundred_partners(self):
        p = self.open()
        p.wait_for_function('window.Garden3D !== undefined')
        r = p.evaluate("""async () => { %s
          const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:640px;height:400px'; document.body.appendChild(box);
          const g = window.Garden3D.create(box, { reducedMotion: true });
          g.setState({ visible: [{ seat: 1, avatar: 3 }], rosterSize: 31, stage: 0, active: true, reduced: true, idle: false });
          await until(() => g.debug().partners[1] && g.debug().partners[1].ready);
          const a = g.debug().partners[1].avatar;
          g.setState({ visible: [{ seat: 1, avatar: 25 }] });
          await until(() => g.debug().partners[1].avatar === 25 && g.debug().partners[1].ready);
          const b = g.debug().partners[1];
          g.setState({ visible: Array.from({ length: 100 }, (_, i) => ({ seat: i + 1, avatar: i %% 50 })), rosterSize: 100 });
          const pts = Object.values(g.debug().partners); let md = 99;
          for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) md = Math.min(md, Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z));
          g.setState({ idle: true, visible: [] });
          const afterIdle = Object.keys(g.debug().partners).length, stage = g.debug().stage;
          g.dispose();
          return { a, b: b.avatar, ready: b.ready, n: pts.length, md, afterIdle, stage, canvases: box.querySelectorAll('canvas').length };
        }""" % UNTIL)
        self.assertEqual(r['a'], 3)
        self.assertEqual(r['b'], 25)
        self.assertTrue(r['ready'])
        self.assertEqual(r['n'], 100)
        self.assertGreaterEqual(r['md'], 0.9)
        self.assertEqual(r['afterIdle'], 0)
        self.assertEqual(r['stage'], 0)
        self.assertEqual(r['canvases'], 0)
        self.assertEqual(p.errors, [])

    def test_life_states_move_partners_and_swap_props(self):
        p = self.open()
        p.wait_for_function('window.Garden3D !== undefined')
        r = p.evaluate("""async () => { %s
          const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:640px;height:400px'; document.body.appendChild(box);
          const g = window.Garden3D.create(box, { reducedMotion: false });
          const vis = [{ seat: 1, avatar: 3 }, { seat: 2, avatar: 25 }];
          g.setState({ visible: vis, rosterSize: 31, stage: 0, active: true, reduced: false, idle: false, life: [] });
          await until(() => g.debug().partners[1] && g.debug().partners[1].ready);
          const base = g.debug().partners[1];
          g.setState({ life: [{ seat: 1, activity: 'picnic', x: 48, y: 6, facing: 1 }, { seat: 2, activity: 'butterfly', x: 0, y: 0, facing: -1 }] });
          const a = g.debug().partners;
          g.setState({ life: [{ seat: 1, activity: 'reading', x: 0, y: 0, facing: 1 }, { seat: 2, activity: 'mystery', x: 0, y: 0, facing: 1 }] });
          const b = g.debug().partners;
          g.dispose();
          return { dx: a[1].x - base.slotX, dz: a[1].z - base.slotZ, a1: a[1].activity, a1p: a[1].prop, a2: a[2].activity, a2p: a[2].prop,
                   b1: b[1].activity, b1p: b[1].prop, b2: b[2].activity, b2p: b[2].prop, backX: b[1].x - base.slotX };
        }""" % UNTIL)
        self.assertEqual((r['a1'], r['a1p'], r['a2'], r['a2p']), ('picnic', True, 'butterfly', True))
        self.assertEqual((r['b1'], r['b1p'], r['b2'], r['b2p']), ('reading', True, 'mystery', False))
        self.assertAlmostEqual(r['dx'], 0.45, places=2)
        self.assertAlmostEqual(r['dz'], 0.18, places=2)
        self.assertAlmostEqual(r['backX'], 0.0, places=2)
        self.assertEqual(p.errors, [])

    def test_3d_activities_match_the_2d_garden(self):
        p = self.open(enable=True)
        p.wait_for_function("document.body.dataset.renderer === '3d'")
        p.select_option('#garden-session-mode', 'timed')
        p.click('#garden-demo'); p.fill('#garden-minutes', '5'); p.fill('#garden-spawn-seconds', '1')
        p.clock.install(); p.click('#garden-start')
        p.wait_for_function("document.body.dataset.phase === 'running'")
        p.clock.run_for(6000)
        pairs = p.evaluate("""() => { const d = window.__gardenDebug3d().partners;
          return Object.keys(d).map((s) => [d[s].activity, (document.querySelector('.garden-visitor[data-seat="' + s + '"]') || {}).dataset?.activity]); }""")
        self.assertGreaterEqual(len(pairs), 4)
        for a3, a2 in pairs:
            self.assertEqual(a3, a2)
        self.assertEqual(p.errors, [])

    def test_every_discovery_prop_and_scene_builds(self):
        p = self.open()
        p.wait_for_function('window.Garden3D !== undefined')
        r = p.evaluate("""async () => { %s
          const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:640px;height:400px'; document.body.appendChild(box);
          const g = window.Garden3D.create(box, { reducedMotion: true });
          g.setState({ visible: [{ seat: 1, avatar: 3 }], rosterSize: 31, stage: 7, active: true, reduced: true, idle: false, life: [] });
          const props = {}, scenes = {};
          for (const id of ['basketball', 'soccer', 'volleyball', 'tennis', 'baseball', 'badminton', 'sowing', 'planting']) {
            g.setState({ life: [{ seat: 1, activity: id, variant: 2, presenting: true, x: 0, y: 0, facing: 1 }] });
            const d = g.debug().partners[1]; props[id] = d.prop && d.presenting && d.variant === 2;
          }
          ['fountain', 'rabbit', 'birdbath', 'arch', 'windmill', 'bridge'].forEach((id, i) => {
            g.setState({ discovery: { count: i + 1, themeId: id } });
            const t = g.debug().theme; scenes[id] = t.themeId === id && t.fade === 1;
          });
          g.setState({ life: [{ seat: 1, activity: 'flowers', x: 0, y: 0, facing: 1 }] });
          const after = g.debug().partners[1].presenting;
          g.dispose();
          return { props, scenes, after };
        }""" % UNTIL)
        self.assertTrue(all(r['props'].values()), r['props'])
        self.assertTrue(all(r['scenes'].values()), r['scenes'])
        self.assertFalse(r['after'])
        self.assertEqual(p.errors, [])

    def test_first_discovery_shows_fountain_in_3d(self):
        # Real time + reduced motion (scene swaps instantly); see PITFALLS about fake clocks with 3D.
        p = self.open(width=800, enable=True)
        p.emulate_media(reduced_motion='reduce')
        p.wait_for_function("document.body.dataset.renderer === '3d'")
        p.select_option('#garden-session-mode', 'direct')
        p.click('#garden-demo'); p.fill('#garden-spawn-seconds', '1'); p.fill('#garden-upgrade-seconds', '5')
        p.click('#garden-start')
        p.wait_for_function("document.body.dataset.phase === 'running'")
        p.wait_for_function("window.__gardenDebug3d() && window.__gardenDebug3d().theme.themeId === 'fountain'", timeout=300000)
        d = p.evaluate('window.__gardenDebug3d()')
        self.assertEqual(d['theme']['fade'], 1)
        acts = [(v['activity'], v['prop'], v['presenting']) for v in d['partners'].values()]
        self.assertTrue(any(a == 'basketball' and pr for a, pr, _ in acts), acts)
        self.assertLessEqual(sum(1 for _, _, pres in acts if pres), 2)
        self.assertEqual(p.errors, [])

    def test_capture_png_hides_seat_labels_unless_asked(self):
        p = self.open()
        p.wait_for_function('window.Garden3D !== undefined')
        r = p.evaluate("""async () => { %s
          const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:800px;height:450px'; document.body.appendChild(box);
          const g = window.Garden3D.create(box, { reducedMotion: true });
          g.setState({ visible: [{ seat: 1, avatar: 3 }, { seat: 2, avatar: 25 }, { seat: 3, avatar: 13 }], rosterSize: 31, stage: 5, active: true, reduced: true, idle: false });
          await until(() => Object.values(g.debug().partners).every((d) => d.ready));
          const a = await g.capture({ seats: true }), b = await g.capture({ seats: false });
          const ia = await createImageBitmap(a), ib = await createImageBitmap(b);
          const labels = g.debug().labelsVisible, w = box.querySelector('canvas').width;
          g.dispose();
          return { ta: a.type, sa: a.size, sb: b.size, wa: ia.width, wb: ib.width, labels, w };
        }""" % UNTIL)
        self.assertEqual(r['ta'], 'image/png')
        self.assertGreaterEqual(r['wa'], 1600); self.assertEqual(r['wa'], r['wb'])
        self.assertNotEqual(r['sa'], r['sb'])
        self.assertTrue(r['labels'])
        self.assertLess(r['w'], 1600)  # live canvas back to normal resolution
        self.assertEqual(p.errors, [])

    def test_save_button_downloads_3d_png_live_and_after_finish(self):
        p = self.open(enable=True)
        p.wait_for_function("document.body.dataset.renderer === '3d'")
        p.select_option('#garden-session-mode', 'timed')
        p.click('#garden-demo'); p.fill('#garden-minutes', '5'); p.fill('#garden-spawn-seconds', '1')
        p.clock.install(); p.click('#garden-start')
        p.wait_for_function("document.body.dataset.phase === 'running'")
        p.clock.run_for(3000)
        captures = []
        for button in ['#garden-save', None]:
            if button is None:
                p.on('dialog', lambda d: d.accept()); p.click('#garden-end'); button = '#garden-finish-save'
            with p.expect_download() as info:
                p.click(button)
            data = Path(info.value.path()).read_bytes()
            self.assertTrue(info.value.suggested_filename.startswith('班級花園_'))
            self.assertEqual(data[:8], b'\x89PNG\r\n\x1a\n')
            w, h = int.from_bytes(data[16:20], 'big'), int.from_bytes(data[20:24], 'big')
            self.assertGreaterEqual(w, 1600)
            captures.append(p.evaluate('window.__gardenDebug3d().captures'))
        # live save = 1 capture; finish freezes plain + seats (2), the finish-screen save reuses them (no new capture)
        self.assertEqual(captures, [1, 3])
        self.assertIn('已送出', p.inner_text('#garden-save-status'))
        self.assertIn('存 3D 畫面', p.inner_text('#garden-3d-note'))
        self.assertEqual(p.errors, [])

    def test_low_fps_switches_to_saver_and_reports_slow(self):
        p = self.open()
        p.wait_for_function('window.Garden3D !== undefined')
        r = p.evaluate("""async () => { %s
          const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:640px;height:400px'; document.body.appendChild(box);
          const seen = [];
          const g = window.Garden3D.create(box, { reducedMotion: true, onQuality: (d) => seen.push([d.tier, d.slow]), perf: { warmupMs: 100, sampleMs: 300, minFps: 1000, floorFps: 1000 } });
          g.setState({ visible: [], rosterSize: 31, stage: 0, active: true, reduced: true, idle: false });
          await until(() => g.debug().quality.slow, 20000);
          const q = g.debug().quality; g.dispose();
          return { seen, q };
        }""" % UNTIL)
        self.assertEqual(r['seen'], [['saver', False], ['saver', True]])
        self.assertEqual((r['q']['tier'], r['q']['shadows'], r['q']['pixelRatio']), ('saver', False, 1))
        self.assertEqual(p.errors, [])

    def test_app_remembers_saver_tier_and_shows_hint(self):
        # SwiftShader renders only a few fps, so the real monitor drops to saver and flags the device as slow.
        p = self.open(enable=True)
        p.wait_for_function("document.body.dataset.renderer === '3d'")
        p.wait_for_function("window.__gardenDebug3d().quality.done", timeout=60000)
        self.assertIn('省電', p.inner_text('#garden-3d-note'))
        self.assertIn('平面', p.inner_text('#garden-3d-note'))
        self.assertEqual(p.evaluate("localStorage.getItem('c408_garden_renderer3dTier')"), '"saver"')
        p.reload()
        p.wait_for_function("document.body.dataset.renderer === '3d' && window.__gardenDebug3d()")
        self.assertEqual(p.evaluate('window.__gardenDebug3d().quality.tier'), 'saver')
        self.assertEqual(p.errors, [])

    def test_preview_page_still_loads(self):
        p = self.open('garden3d-preview.html')
        p.wait_for_function('window.__garden3d && __garden3d.standees.length >= 8', timeout=60000)
        self.assertEqual(p.locator('#g3-stages button').count(), 8)
        self.assertEqual(p.errors, [])

    def test_preview_park_scene_stages_discoveries_and_fireworks(self):
        p = self.open('garden3d-preview.html?scene=park')
        p.wait_for_function('window.__garden3d && __garden3d.standees.length >= 8', timeout=60000)
        self.assertEqual(p.evaluate('__garden3d.scene'), 'park')
        self.assertEqual(p.evaluate('__garden3d.world.sceneId'), 'park')
        names = [p.locator('#g3-stages button').nth(i).inner_text() for i in range(8)]
        self.assertEqual(names[1], '2 旋轉木馬'); self.assertEqual(names[7], '8 煙火之夜')
        self.assertEqual(p.inner_text('#g3-scene'), '換成花園')
        # garden discovery ids drive park stalls; the stall name shows in the banner
        p.click('#g3-discover'); p.evaluate('__garden3d.fastForward(6.5)')
        self.assertIn(p.evaluate('__garden3d.world.theme.themeId'), ['icecream', 'fountain', 'popcorn', 'cotton', 'balloon', 'pinwheel'])
        self.assertRegex(p.inner_text('#g3-banner'), '霜淇淋車|噴水池|爆米花車|棉花糖攤|氣球攤|彩虹風車')
        # night: fireworks show, never more than the fixed pool of 3; earlier stages have none
        p.evaluate('__garden3d.goStage(7, true); __garden3d.fastForward(4)')
        n = p.evaluate('__garden3d.world.fireworks'); self.assertGreaterEqual(n, 1); self.assertLessEqual(n, 3)
        p.evaluate('__garden3d.goStage(5, true); __garden3d.fastForward(4)')
        self.assertEqual(p.evaluate('__garden3d.world.fireworks'), 0)
        self.assertEqual(p.errors, [])

    def test_408_scene_choice_park_locks_while_running_and_is_recorded(self):
        p = self.open(enable=True)
        p.emulate_media(reduced_motion='reduce')
        p.wait_for_function("document.body.dataset.renderer === '3d' && window.__gardenDebug3d()")
        self.assertTrue(p.is_visible('#garden-scene-select'))
        self.assertEqual(p.evaluate('window.__gardenDebug3d().scene'), 'garden')
        p.select_option('#garden-scene-select', 'park')
        p.wait_for_function("window.__gardenDebug3d() && window.__gardenDebug3d().scene === 'park'")
        self.assertEqual(p.evaluate("localStorage.getItem('c408_garden_scene')"), '"park"')
        p.reload()
        p.wait_for_function("window.__gardenDebug3d() && window.__gardenDebug3d().scene === 'park'")
        self.assertEqual(p.input_value('#garden-scene-select'), 'park')
        p.select_option('#garden-session-mode', 'direct')
        p.click('#garden-demo'); p.click('#garden-start')
        p.wait_for_function("document.body.dataset.phase === 'running'")
        self.assertTrue(p.is_disabled('#garden-scene-select'), 'scene is locked during an activity')
        self.assertIn('夥伴入園', p.inner_text('#garden-stage-label'))
        p.on('dialog', lambda d: d.accept()); p.click('#garden-end')
        p.wait_for_function("document.body.dataset.phase === 'ended'")
        h = p.evaluate("JSON.parse(localStorage.getItem('c408_garden_history'))[0]")
        self.assertEqual(h.get('scene'), 'park')
        p.click('#garden-history-button')
        self.assertIn('遊樂園', p.inner_text('#garden-history'))
        # after the activity the teacher may switch back; the finished park is cleared first
        self.assertFalse(p.is_disabled('#garden-scene-select'))
        p.select_option('#garden-scene-select', 'garden')
        p.wait_for_function("document.body.dataset.phase === 'idle' && window.__gardenDebug3d() && window.__gardenDebug3d().scene === 'garden'")
        self.assertEqual(p.errors, [])

    def test_park_needs_3d_and_universal_has_no_scene_choice(self):
        p = self.open(enable=True)
        p.wait_for_function("document.body.dataset.renderer === '3d' && window.__gardenDebug3d()")
        p.select_option('#garden-scene-select', 'park')
        p.wait_for_function("window.__gardenDebug3d().scene === 'park'")
        p.uncheck('#garden-3d-toggle')
        self.assertEqual(p.get_attribute('body', 'data-renderer'), '2d')
        self.assertEqual(p.input_value('#garden-scene-select'), 'garden')
        self.assertTrue(p.evaluate("document.querySelector('#garden-scene-select option[value=park]').disabled"), p.evaluate("document.querySelector('#garden-scene-select').outerHTML"))
        self.assertIn('遠足遊樂園需要 3D', p.inner_text('#garden-3d-note'))
        p.check('#garden-3d-toggle')
        p.wait_for_function("window.__gardenDebug3d() && window.__gardenDebug3d().scene === 'park'")
        u = self.open('garden.html?source=universal')
        u.wait_for_function("window.Garden3D !== undefined")
        self.assertFalse(u.is_visible('#garden-scene-select'))
        self.assertEqual(p.errors + u.errors, [])

    def test_408_defaults_to_3d_and_unticking_is_remembered(self):
        p = self.open()
        p.wait_for_function("window.Garden3D !== undefined && document.body.dataset.renderer === '3d'")
        self.assertTrue(p.is_checked('#garden-3d-toggle'))
        self.assertEqual(p.locator('#garden-3d canvas').count(), 1)
        p.uncheck('#garden-3d-toggle')
        self.assertEqual(p.get_attribute('body', 'data-renderer'), '2d')
        self.assertEqual(p.locator('#garden-3d canvas').count(), 0)
        p.reload()
        p.wait_for_function("window.Garden3D !== undefined")
        self.assertEqual(p.get_attribute('body', 'data-renderer'), '2d')
        self.assertFalse(p.is_checked('#garden-3d-toggle'))
        p.check('#garden-3d-toggle')
        self.assertEqual(p.locator('#garden-3d canvas').count(), 1)
        self.assertEqual(p.errors, [])

    def test_shared_universal_garden_stays_2d_by_default(self):
        p = self.open('garden.html?source=universal')
        p.wait_for_function("window.Garden3D !== undefined")
        self.assertEqual(p.get_attribute('body', 'data-renderer'), '2d')
        self.assertFalse(p.is_checked('#garden-3d-toggle'))
        self.assertTrue(p.locator('#garden-3d').is_hidden())
        p.check('#garden-3d-toggle')
        self.assertEqual(p.get_attribute('body', 'data-renderer'), '3d')
        self.assertEqual(p.errors, [])

    def test_without_webgl_toggle_is_disabled(self):
        p = self.open(webgl=False, enable=True)
        p.wait_for_function("window.Garden3D !== undefined")
        self.assertTrue(p.is_disabled('#garden-3d-toggle'))
        self.assertEqual(p.get_attribute('body', 'data-renderer'), '2d')
        self.assertIn('不支援', p.inner_text('#garden-3d-note'))
        self.assertEqual(p.errors, [])

    def test_partners_follow_arrivals_and_freeze_on_teacher_pause(self):
        p = self.open(enable=True)
        p.wait_for_function("document.body.dataset.renderer === '3d'")
        p.select_option('#garden-session-mode', 'timed')
        p.click('#garden-demo'); p.fill('#garden-minutes', '5'); p.fill('#garden-spawn-seconds', '1')
        p.clock.install(); p.click('#garden-start')
        p.wait_for_function("document.body.dataset.phase === 'running'")
        p.clock.run_for(5500)
        visible = int(p.inner_text('#garden-count').split('/')[0])
        dbg = p.evaluate('window.__gardenDebug3d()')
        self.assertGreaterEqual(visible, 4)
        self.assertEqual(len(dbg['partners']), visible)
        self.assertGreater(dbg['clock'], 0)
        p.click('#garden-pause')
        held = p.evaluate('window.__gardenDebug3d().clock')
        p.clock.run_for(3000)
        self.assertEqual(p.evaluate('window.__gardenDebug3d().clock'), held)
        self.assertEqual(p.errors, [])

    def test_full_class_reaches_moonlight_and_new_garden_resets(self):
        # Real time instead of p.clock: a faked clock fires ~60 rAF frames per simulated second, and every
        # frame is a full software (SwiftShader) render of 31 figures — minutes of CPU. Real time renders far fewer frames.
        p = self.open(width=800, enable=True)
        p.wait_for_function("document.body.dataset.renderer === '3d'")
        p.select_option('#garden-session-mode', 'direct')
        p.click('#garden-demo'); p.fill('#garden-spawn-seconds', '1'); p.fill('#garden-upgrade-seconds', '5')
        p.click('#garden-start')
        p.wait_for_function("document.body.dataset.phase === 'running'")
        p.wait_for_function("window.__gardenDebug3d() && window.__gardenDebug3d().stage === 7", timeout=180000)
        dbg = p.evaluate('window.__gardenDebug3d()')
        self.assertEqual(dbg['stage'], 7)
        self.assertEqual(len(dbg['partners']), 31)
        p.on('dialog', lambda d: d.accept())
        p.click('#garden-end'); p.click('#garden-again')
        dbg = p.evaluate('window.__gardenDebug3d()')
        self.assertEqual(dbg['stage'], 0)
        self.assertEqual(len(dbg['partners']), 0)
        self.assertEqual(p.errors, [])


if __name__ == '__main__':
    unittest.main()
