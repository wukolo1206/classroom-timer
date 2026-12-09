# -*- coding: utf-8 -*-
"""408 版「🖍 大黑板」分頁：打字保存、範本、字級、填滿、全部念／念一行（假語音引擎）。

執行：python -m unittest discover -s tests -p test_chalkboard.py -v
"""
import functools, http.server, os, shutil, socketserver, tempfile, threading, unittest

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 假的 speechSynthesis：記下念了什麼，每句 30ms 後結束
FAKE_TTS = r"""
(() => {
  window.__spoken = [];
  const voices = [
    { name: 'Microsoft HsiaoChen Online (Natural) - Chinese (Taiwan)', lang: 'zh-TW', voiceURI: 'hc' },
    { name: 'Microsoft Hanhan - Chinese (Traditional, Taiwan)', lang: 'zh-TW', voiceURI: 'hh' },
    { name: 'Microsoft Zira - English', lang: 'en-US', voiceURI: 'zira' },
  ];
  let timer = null;
  const synth = {
    getVoices: () => voices,
    speak(u) { window.__spoken.push({ text: u.text, voice: u.voice && u.voice.voiceURI, rate: u.rate });
               timer = setTimeout(() => u.onend && u.onend(), 30); },
    cancel() { clearTimeout(timer); },
    addEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; };
})();
"""


class Chalkboard(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='c408_chalk_')
        shutil.copy(os.path.join(ROOT, 'index.html'), os.path.join(cls.tmp, 'index.html'))

        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a): pass
        cls.srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=cls.tmp))
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.url = 'http://127.0.0.1:%d/index.html?tab=chalk' % cls.srv.server_address[1]
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close(); cls.pw.stop(); cls.srv.shutdown()
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def open(self, ctx=None):
        own = ctx is None
        if own:
            ctx = self.browser.new_context(viewport={'width': 1366, 'height': 900})
            ctx.add_init_script(FAKE_TTS)
            ctx.route('**/script.google.com/**', lambda r: r.abort())
            self.addCleanup(ctx.close)
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('dialog', lambda d: d.accept())
        page.goto(self.url)
        page.wait_for_timeout(800)
        self.addCleanup(lambda: self.assertEqual(errs, []))
        return page, ctx

    def test_tab_visible_and_template_saved(self):
        page, ctx = self.open()
        self.assertTrue(page.is_visible('#tab-chalk-btn'))
        self.assertTrue(page.is_visible('#panel-chalk'))
        page.click('[data-chalk-tpl="three"]')
        page.keyboard.type('寫數學習作')
        text = page.input_value('#chalk-text')
        self.assertTrue(text.startswith('現在要完成的三件事：\n1. 寫數學習作\n2. '), text)
        page.wait_for_timeout(500)
        # 重新整理後還在
        page2, _ = self.open(ctx)
        self.assertIn('寫數學習作', page2.input_value('#chalk-text'))

    def test_size_and_fit(self):
        page, _ = self.open()
        page.fill('#chalk-text', '一\n二')
        before = page.evaluate('window.c408ChalkState().cfg.size')
        page.click('#chalk-bigger')
        self.assertEqual(page.evaluate('window.c408ChalkState().cfg.size'), before + 8)
        page.click('#chalk-fit')
        fitted = page.evaluate('window.c408ChalkState().cfg.size')
        self.assertGreater(fitted, before)
        ok = page.evaluate("(() => { const t = document.getElementById('chalk-text'); return t.scrollHeight <= t.clientHeight + 2; })()")
        self.assertTrue(ok)

    def test_voices_listed_tw_natural_first(self):
        page, _ = self.open()
        opts = page.eval_on_selector_all('#chalk-voice option', 'os => os.map(o => o.textContent)')
        self.assertEqual(len(opts), 2)  # 只列中文
        self.assertTrue(opts[0].startswith('✨ HsiaoChen'), opts)

    def test_speak_all_line_by_line(self):
        page, _ = self.open()
        page.fill('#chalk-text', '現在要完成的三件事：\n1. 寫數習\n\n2. \n3. 訂正國語')
        page.select_option('#chalk-voice', 'hh')
        page.click('#chalk-speak')
        page.wait_for_timeout(120)
        self.assertTrue(page.is_visible('#chalk-view'))
        self.assertEqual(page.eval_on_selector_all('#chalk-view .reading', 'n => n.length'), 1)
        page.wait_for_function('() => !window.c408ChalkState().speaking', timeout=5000)
        spoken = page.evaluate('window.__spoken')
        self.assertEqual([s['text'] for s in spoken], ['現在要完成的三件事：', '1，寫數習', '3，訂正國語'])
        self.assertTrue(all(s['voice'] == 'hh' for s in spoken))
        self.assertTrue(page.is_visible('#chalk-text'))  # 念完回到可打字

    def test_speak_current_line_and_stop_on_leave(self):
        page, _ = self.open()
        page.fill('#chalk-text', '第一行\n第二行\n第三行')
        page.evaluate("(() => { const t = document.getElementById('chalk-text'); t.focus(); t.setSelectionRange(5, 5); })()")
        page.click('#chalk-speak-line')
        page.wait_for_function('() => !window.c408ChalkState().speaking', timeout=5000)
        self.assertEqual([s['text'] for s in page.evaluate('window.__spoken')], ['第二行'])
        page.click('#chalk-speak')
        page.click('#tab-timer-btn')
        self.assertFalse(page.evaluate('window.c408ChalkState().speaking'))


if __name__ == '__main__':
    unittest.main()
