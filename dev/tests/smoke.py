"""End-to-end smoke test for the NYC trip app.

Start the mock server first (cd dev && npm install && npm start), then:
    pip install playwright && python -m playwright install chromium
    python dev/tests/smoke.py            # set CHROME=/path/to/chrome to use an installed browser
Screenshots go to dev/tests/out/. Exits non-zero on the first failed check or any page error.
"""
import asyncio, os, sys
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding='utf-8')  # emoji in button labels would crash the Windows console otherwise

URL = os.environ.get('APP_URL', 'http://localhost:8800')
OUT = os.path.join(os.path.dirname(__file__), 'out'); os.makedirs(OUT, exist_ok=True)
fails = []
def check(ok, msg):
    print(('PASS ' if ok else 'FAIL ') + msg)
    if not ok: fails.append(msg)

async def main():
    async with async_playwright() as p:
        kw = {'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}
        b = await p.chromium.launch(args=['--no-sandbox'], **kw)
        ctx = await b.new_context(viewport={'width': 400, 'height': 860}, timezone_id='America/New_York')
        await ctx.route('**/tiles/**', lambda r: r.abort())
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))

        # Map: pins, category chips, bridges layer
        await pg.goto(URL + '/#map'); await pg.wait_for_timeout(2500)
        pins = lambda: pg.evaluate("document.querySelectorAll('.leaflet-marker-pane .pin').length")
        n_all = await pins(); check(n_all > 100, f'map shows place pins ({n_all})')
        check(await pg.evaluate("document.querySelectorAll('.bpin').length") >= 10, 'bridge labels on map')
        await pg.click('#mcats [data-cat=icecream]'); await pg.wait_for_timeout(300)
        n_ice = await pins(); check(0 < n_ice < n_all, f'category filter on map ({n_ice} with ice cream)')
        check(await pg.evaluate("document.querySelectorAll('.bpin').length") >= 10, 'bridges stay visible under a category filter')
        await pg.click('#mcats [data-cat=all]')
        await pg.screenshot(path=os.path.join(OUT, 'map.png'))

        # Eat & see: filters, sort, neighborhoods
        await pg.goto(URL + '/#places'); await pg.wait_for_timeout(800)
        await pg.click('#cats [data-cat=bagels]'); await pg.wait_for_timeout(200)
        check('place' in await pg.inner_text('#pcount'), 'bagels filter count shown')
        await pg.click('#cats [data-cat=delis]'); await pg.wait_for_timeout(200)
        n_deli = await pg.evaluate("document.querySelectorAll('#plist .pc').length")
        check(n_deli >= 10 and 'Soup Kitchen' in await pg.inner_text('#plist'), f'delis filter lists delis and the Soup Kitchen ({n_deli})')
        await pg.click('#areas [data-area=fam]'); await pg.click('#cats [data-cat=all]'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("document.querySelectorAll('#plist .pc').length") > 5, 'near-family filter lists places')
        await pg.click('#areas [data-area=hoods]'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("document.querySelectorAll('[data-hood]').length") >= 30, 'neighborhood cards listed')
        await pg.click('[data-hood=littleitaly]'); await pg.wait_for_timeout(1500)
        check('Little Italy' in await pg.inner_text('#sheet'), 'neighborhood sheet opens on map')

        # Place detail: Google-style actions
        await pg.goto(URL + '/#places'); await pg.wait_for_timeout(500)
        await pg.click('#areas [data-area=all]'); await pg.click('#cats [data-cat=bagels]')
        await pg.click('[data-show=russ]'); await pg.wait_for_timeout(1200)
        acts = await pg.evaluate("[...document.querySelectorAll('#sheet .act')].map(a=>a.textContent.trim())")
        check(any('Website' in a for a in acts) and any('Google Maps' in a for a in acts), f'place sheet actions {acts}')
        await pg.screenshot(path=os.path.join(OUT, 'place_sheet.png'))

        # Statue routes to the ferry dock, bridges route to a viewpoint
        await pg.goto(URL + '/#places'); await pg.wait_for_timeout(500)
        await pg.click('#cats [data-cat=history]'); await pg.click('[data-show=statue]'); await pg.wait_for_timeout(1200)
        await pg.click('#sheet [data-go=statue]'); await pg.wait_for_timeout(1500)
        check('Statue City Cruises' in await pg.inner_text('#sheet'), 'Statue "Get there" routes to the Battery Park ferry')
        await pg.goto(URL + '/#places'); await pg.wait_for_timeout(500)
        await pg.click('#cats [data-cat=bridges]'); await pg.click('[data-show=b-brooklyn]'); await pg.wait_for_timeout(1200)
        await pg.click('#sheet [data-go=b-brooklyn]'); await pg.wait_for_timeout(1500)
        check('City Hall' in await pg.inner_text('#sheet'), 'Brooklyn Bridge "Go see it" routes to the walkway entrance')

        # Airport plan renders
        await pg.goto(URL + '/#airport'); await pg.wait_for_timeout(1500)
        check('Q70' in await pg.inner_text('#v-airport'), 'airport plan shows the Q70')

        check(not errs, f'no page errors {errs}')
        await b.close()

asyncio.run(main())
sys.exit(1 if fails else 0)
