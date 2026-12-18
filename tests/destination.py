# Checks of stations and destinations, in test mode (?mock=1; author key 123, passkey 123):
# the authoring tool's Station and Destination boxes and their checks; a terminal lists only its own station's jobs;
# a follow-up job stays hidden until the job before it is done, then appears at the destination station only,
# with the line that says which job it follows, where it was done and when.
# Run from anywhere:  python3 -I tests/destination.py   (same requirements as e2e.py; CHROME=/path optional)
# © Computational Classnotes · CC BY-NC-SA 4.0
import asyncio, os, subprocess, sys, time
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
R = []
def ok(n, c): R.append((n, bool(c)))
PORT = 8767
async def main():
    srv = subprocess.Popen([sys.executable, '-I', '-m', 'http.server', str(PORT), '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}), args=['--no-sandbox'])
            ctx = await b.new_context(viewport={'width': 1400, 'height': 1000}); errs = []
            a = await ctx.new_page(); a.on('pageerror', lambda e: errs.append(str(e))); a.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            await a.goto(f'http://localhost:{PORT}/author/?mock=1'); await a.fill('#key', '123'); await a.press('#key', 'Enter'); await a.wait_for_selector('#work:not([hidden])')
            ok('the Station and Destination boxes are there', await a.is_visible('#jobStation') and await a.is_visible('#destStation') and await a.is_visible('#destJob'))
            ok('known stations are offered', 'Packing-12' in await a.eval_on_selector('#stationList', 'e=>[...e.options].map(o=>o.value).join()'))
            # a new job at Cutting-3, whose follow-up is MI at Packing-12
            await a.click('#newJob'); await a.fill('#jobId', 'CU'); await a.fill('#jobName', 'Cut the panels'); await a.fill('.sub-row .tx', 'Cut and stack')
            await a.click('#save'); await a.wait_for_selector('#errs:not([hidden])')
            ok('a job without a station is refused', 'Name the station' in await a.inner_text('#errs'))
            await a.fill('#jobStation', 'Cutting-3'); await a.fill('#destStation', 'Packing-12')
            opts = await a.eval_on_selector('#destJob', 's=>[...s.options].slice(1).map(o=>o.value)')
            ok('the follow-up list holds the jobs written for that station', opts == ['MI'])
            await a.click('#save'); await a.wait_for_selector('#errs:not([hidden])')
            ok('a destination without a follow-up job is refused', 'choose the follow-up job' in await a.inner_text('#errs'))
            await a.fill('#destStation', 'Cutting-3'); await a.click('#save'); await a.wait_for_selector('#errs:not([hidden])')
            ok('sending to its own station is refused', "own station" in await a.inner_text('#errs'))
            await a.fill('#destStation', 'Packing-12'); await a.select_option('#destJob', 'MI')
            ok('the preview says where it is done and what it sends', 'At Cutting-3' in await a.inner_text('#pvWhere') and 'MI' in await a.inner_text('#pvWhere') and 'Packing-12' in await a.inner_text('#pvWhere'))
            await a.click('#save'); await a.wait_for_function("document.querySelector('#estat').textContent.startsWith('Saved')")
            saved = await a.evaluate("JSON.parse(localStorage.getItem('ccn-terminal-author-mock')).CU")
            ok('the destination is saved with the job', saved.get('station') == 'Cutting-3' and saved.get('next') == {'station': 'Packing-12', 'job': 'MI'})
            await a.click('#jobs button:has-text("Morning inspection")'); await a.wait_for_function("document.querySelector('#jobId').value==='MI'")
            await a.click('#jobs button:has-text("Cut the panels")'); await a.wait_for_function("document.querySelector('#jobId').value==='CU'")
            ok('reopening the job shows its destination', await a.input_value('#destStation') == 'Packing-12' and await a.input_value('#destJob') == 'MI' and await a.is_hidden('#dirty'))

            async def terminal(name):
                t = await ctx.new_page(); t.on('pageerror', lambda e: errs.append(str(e))); t.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
                await t.goto(f'http://localhost:{PORT}/demo/'); await t.evaluate(f"setStation({name!r})")
                await t.fill('#passkey', '123'); await t.press('#passkey', 'Enter'); await t.wait_for_selector('#taskBar:not([hidden])')
                return t, await t.eval_on_selector('#task', 's=>[...s.options].slice(1).map(o=>o.textContent)')
            p12, names = await terminal('Packing-12')
            ok('before CU is done, Packing-12 does not see its follow-up job', 'Morning inspection' not in names)
            await p12.close()
            c3, names = await terminal('Cutting-3')
            ok('Cutting-3 sees only its own job', names == ['Cut the panels'])
            await c3.select_option('#task', label='Cut the panels'); await c3.wait_for_selector('#subtasks li')
            ok('a job that follows nothing has no follow-up line', await c3.is_hidden('#after'))
            for box in await c3.query_selector_all('#subtasks input[type=checkbox]'): await box.check()
            await c3.wait_for_function("!document.querySelector('#logout').disabled")
            await c3.click('#logout'); await c3.click('#sureYes'); await c3.wait_for_selector('#loginPanel:not([hidden])')
            await c3.close()
            p12, names = await terminal('Packing-12')
            ok('once CU is done, its follow-up appears at Packing-12', 'Morning inspection' in names)
            await p12.select_option('#task', label='Morning inspection'); await p12.wait_for_selector('#subtasks li')
            line = await p12.inner_text('#after')
            ok('the follow-up line names the job, the station and the time', await p12.is_visible('#after') and 'CU' in line and 'Cut the panels' in line and 'Cutting-3' in line)
            await p12.close()
            o, names = await terminal('Office')
            ok('another station sees neither job', 'Morning inspection' not in names and 'Cut the panels' not in names)
            ok('no page errors', not errs)
            if errs: print(errs)
            await b.close()
    finally: srv.terminate()
asyncio.run(main())
bad = [n for n, c in R if not c]
print(f"{len(R) - len(bad)}/{len(R)} passed", "FAILED: " + "; ".join(bad) if bad else "")
