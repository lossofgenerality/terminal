"""Order Processing page, test mode: practice quotes A-D through the whole line (SPEC 17.5).
Run: python3 -m http.server 8765 in the repository, then python3 tests/order.py. PDF.js is served from a local copy if PDFJS_DIR is set."""
import os, re, sys, json
from playwright.sync_api import sync_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/_src/order/index.html?test=1')   # the readable page; the published one is locked
PDFJS_DIR = os.environ.get('PDFJS_DIR', '')
fails = []
def ok(c, m):
    print(('PASS ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1300, 'height': 1000})
    if PDFJS_DIR:
        ctx.route(re.compile(r'https://cdnjs\.cloudflare\.com/ajax/libs/pdf\.js/.*/(pdf(\.worker)?\.min\.js)'),
                  lambda r: r.fulfill(path=os.path.join(PDFJS_DIR, re.search(r'(pdf(\.worker)?)\.min\.js', r.request.url).group(1) + '.js'), content_type='application/javascript'))
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept('test note'))
    pg.goto(BASE); pg.evaluate("localStorage.clear()"); pg.reload()
    pg.fill('#key', '12'); pg.click('#signIn'); ok('not accepted' in pg.inner_text('#sstat'), 'a wrong key is refused')
    pg.fill('#key', '123'); pg.click('#signIn'); pg.wait_for_selector('#work:not([hidden])'); ok(True, 'signed in with 123')
    # take in practice quotes A, B, C, D
    for k in 'ABCD':
        pg.click(f'[data-pq="{k}"]'); pg.wait_for_selector('[data-take="0"]'); pg.click('[data-take="0"]'); pg.wait_for_selector('#reviewBody .job')
        pg.click('nav.tabs [data-tab="intake"]')
    pg.click('[data-pq="A"]'); pg.wait_for_selector('#foundRows tr'); ok('Already taken in' in pg.inner_text('#foundRows'), 'the same quote twice is refused (revision offered)')
    pg.click('nav.tabs [data-tab="review"]'); pg.select_option('#orderSel', 'QU-900102'); pg.wait_for_timeout(200)
    body = pg.inner_text('#reviewBody')
    ok('Musterklinik GmbH' in body and 'Embroidery position not given' in body, 'review shows the customer and the badge hold')
    ok(pg.locator('.job').count() == 3, 'QU-900102 is three jobs')
    pg.click('#releaseAll'); pg.wait_for_timeout(200); ok('QU-900102-A' in pg.inner_text('#rstat') and 'QU-900102-C' not in pg.inner_text('#rstat'), 'release all ready leaves the held badge')
    pg.fill('[data-fill="C"][data-field="Embroidery Position"]', 'Apron, left of the pocket'); pg.fill('[data-fill="C"][data-field="Embroidery Colour"]', 'White')
    pg.click('[data-rel="C"]'); pg.wait_for_timeout(200); ok('QU-900102-C' in pg.inner_text('#rstat'), 'the badge is released once its fields are filled in')
    for q in ['QU-900101', 'QU-900104']:
        pg.select_option('#orderSel', q); pg.wait_for_timeout(150); pg.click('#releaseAll'); pg.wait_for_timeout(150)
    pg.select_option('#orderSel', 'QU-900103'); pg.wait_for_timeout(150)
    for k in 'ABCDEF': pg.click(f'[data-goods="{k}"]'); pg.wait_for_timeout(120)
    pg.click('#releaseAll'); pg.wait_for_timeout(150); ok('QU-900103-F' in pg.inner_text('#rstat'), 'repairs released after goods received')
    # the unknown item of D: cancel it so the glasses can ship
    pg.select_option('#orderSel', 'QU-900104'); pg.wait_for_timeout(150); pg.click('[data-cancel="D"]'); pg.wait_for_timeout(150)
    # the line: FIFO in Cutting
    pg.click('nav.tabs [data-tab="line"]'); pg.wait_for_selector('#lineSvg .box')
    pg.click('#lineSvg [data-ws="Cutting area"]'); pg.wait_for_selector('#side ol.q')
    heads = pg.locator('#side ol.q li').all_inner_texts()
    ok(heads[0].startswith('QU-900102-A') and heads[1].startswith('QU-900102-B'), 'Cutting queue in FIFO order: ' + ' / '.join(h.split(' ')[0] for h in heads[:3]))
    # play every station until all is shipped
    stations = [('Cutting area', ['Cutting area']), ('Embroidery', ['Embroidery']), ('Sewing 1', ['Sewing 1', 'Sewing 2', 'Sewing 3', 'Sewing 4']), ('Quality assurance', ['Quality assurance']), ('Shipping', ['Shipping'])]
    sent_back = False; shipped = 0
    for rnd in range(60):
        moved = False
        for box, wss in stations:
            for w in wss:
                pg.click(f'#lineSvg [data-ws="{box}"]'); pg.wait_for_timeout(40)
                if pg.locator('#wsSel').count(): pg.select_option('#wsSel', w)
                if pg.locator('#takeNext:not([disabled])').count():
                    pg.click('#takeNext'); pg.wait_for_timeout(60); moved = True
            pg.click(f'#lineSvg [data-ws="{box}"]'); pg.wait_for_timeout(40)
            for _ in range(10):
                if pg.locator('[data-done]').count(): pg.locator('[data-done]').first.click(); pg.wait_for_timeout(60); moved = True; continue
                if pg.locator('[data-pass]').count():
                    jid = pg.locator('[data-pass]').first.get_attribute('data-pass')
                    if jid == 'QU-900102-C' and not sent_back:
                        pg.select_option(f'[data-backto="{jid}"]', 'Embroidery'); pg.click(f'[data-back="{jid}"]'); sent_back = True
                    else: pg.locator('[data-pass]').first.click()
                    pg.wait_for_timeout(60); moved = True; continue
                if pg.locator('[data-shipped]').count(): pg.locator('[data-shipped]').first.click(); shipped += 1; pg.wait_for_timeout(60); moved = True; continue
                break
        if not moved: break
    ok(sent_back, 'QA sent the badge back to Embroidery')
    ok(shipped == 4, f'every order shipped as one unit ({shipped} of 4)')
    pg.click('nav.tabs [data-tab="orders"]'); pg.check('input[name=of][value=all]'); pg.wait_for_timeout(200)
    t = pg.inner_text('#orderRows'); ok(t.count('Shipped') >= 4, 'the orders list shows all four shipped')
    hist = pg.evaluate("""() => { const j = JSON.parse(localStorage.getItem('ccn_line_v1:sfx-practice:job/QU-900102-C')); return j.history.map(h => h.station + '/' + h.what).join(' > '); }""")
    ok('Cutting area/passed through' in hist and 'Quality assurance/sent back' in hist and hist.endswith('Shipping/shipped'), 'the badge history: ' + hist)
    ws = pg.evaluate("""() => Object.keys(localStorage).filter(k => k.includes(':job/')).map(k => JSON.parse(localStorage.getItem(k))).flatMap(j => j.history).filter(h => h.station === 'Sewing' && h.ws).map(h => h.ws)""")
    ok(len(set(ws)) >= 2, 'the Sewing pool was shared by several workstations: ' + ', '.join(sorted(set(ws))))
    pg.screenshot(path='/tmp/order-line.png', full_page=True)
    # PDF intake
    if PDFJS_DIR and os.environ.get('PDF'):
        pg.click('nav.tabs [data-tab="intake"]'); pg.set_input_files('#pdfFile', os.environ['PDF']); pg.wait_for_function("/quotes? found/.test(document.querySelector('#istat').textContent) && !/^1 quote/.test(document.querySelector('#istat').textContent)", timeout=90000)
        n = pg.locator('#foundRows tr').count(); ok(n == int(os.environ.get('PDFN', '0') or n), f'PDF read in the page: {n} quotes listed')
    # Polish
    pg.evaluate("localStorage.setItem('ccn-lang','pl')"); pg.reload(); pg.wait_for_timeout(300)
    ok(errs == [], 'no page errors: ' + '; '.join(errs))
    b.close()
print('FAILED: %d' % len(fails) if fails else 'ALL PASSED')
sys.exit(1 if fails else 0)
