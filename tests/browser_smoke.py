"""Check the FINTRAC lookup at its project subpath on desktop and mobile."""
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / 'browser-checks'
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        shutil.copytree(ROOT / 'dist', Path(temp) / 'registrationcheck')
        server = ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=temp))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as playwright:
                browser=playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
                page=browser.new_page(viewport={'width':1152,'height':850})
                errors=[]
                page.on('pageerror',lambda e:errors.append(str(e)))
                base=f'http://127.0.0.1:{server.server_port}/registrationcheck/'
                page.goto(base+'#msb=M15193392')
                expect(page.locator('#report-title')).to_have_text('M15193392')
                expect(page.locator('#details')).to_contain_text('WISE PAYMENTS CANADA INC.')
                page.get_by_role('button',name='Wise in both registers').click()
                expect(page.locator('#split')).to_contain_text('Bank of Canada')
                initial_id = page.locator('#pick-id').input_value()
                page.locator('#pick-id').check()
                expect(page.locator('#rows .candidate input:checked')).to_have_count(1)
                page.locator('#file-next').click()
                assert page.locator('#pick-id').input_value() != initial_id
                expect(page.locator('#pick-id')).not_to_be_checked()
                page.locator('#file-prev').click()
                expect(page.locator('#pick-id')).to_be_checked()
                page.locator('#pick-id').uncheck()
                expect(page.locator('#compare')).to_be_hidden()
                page.locator('#see-matches').click()
                expect(page.locator('#rows button[aria-pressed=true]').first).to_be_focused()
                page.locator('#edit-search').click()
                expect(page.locator('#query')).to_be_focused()
                expect(page.locator('#details')).to_contain_text('Why this result')
                page.locator('#rows .candidate').filter(has_text='Bank of Canada').first.locator('input').check()
                page.locator('#rows .candidate').filter(has_text='M15193392').first.locator('input').check()
                expect(page.locator('#pair')).to_contain_text('Bank of Canada record ID')
                expect(page.locator('#pair')).to_contain_text('FINTRAC MSB number')
                dated = page.locator('#pair-link').get_attribute('href')
                assert 'Wise' not in dated and '#compare=' in dated and '&checked=' in dated
                fresh=browser.new_page(viewport={'width':390,'height':844})
                fresh.goto(base+'#'+dated.split('#')[1])
                expect(fresh.locator('#pair')).to_contain_text('M15193392')
                assert fresh.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                assert 'bankofcanada.ca' in fresh.locator('#pair a').first.get_attribute('href')
                assert 'fintrac-canafe.canada.ca' in fresh.locator('#pair a').last.get_attribute('href')
                fresh.goto(base+'#'+dated.split('#')[1].split('&checked=')[0]+'&checked=2010-01-01,2010-01-02')
                expect(fresh.locator('#pair')).to_contain_text('Showing another edition')
                fresh.close()
                page.locator('#pair button').first.click()
                page.locator('#pair button').first.click()
                expect(page.locator('#compare')).to_be_hidden()
                page.locator('#authority').select_option('bank')
                page.locator('#query').fill('')
                page.locator('#status').select_option('In Review')
                expect(page.locator('#details')).to_contain_text('application under review')
                page.get_by_role('link',name='Link to this payment provider record').click()
                page.reload()
                expect(page.locator('#report-title')).to_contain_text('Bank of Canada')
                assert 'psp-applicant-details' in page.locator('#details a').first.get_attribute('href')
                page.get_by_role('button',name='Kraken by website').click()
                expect(page.locator('#details')).to_contain_text('PAYWARD CANADA INC.')
                page.get_by_role('button',name='Browse all').click()
                expect(page.locator('#summary')).to_contain_text('matching rows')
                page.locator('#rows .result').last.click()
                page.locator('#file-next').click()
                expect(page.locator('#page-label')).to_contain_text('Page 2')
                page.locator('#file-prev').click()
                expect(page.locator('#page-label')).to_contain_text('Page 1 ')
                page.locator('#next').click()
                expect(page.locator('#page-label')).to_contain_text('Page 2')
                page.locator('#query').fill('wise.com.example.org')
                page.get_by_role('button',name='Search registry').click()
                expect(page.locator('#summary')).to_contain_text('No matching')
                page.goto(base+'guide/')
                expect(page.locator('h1')).to_have_text('Read a registration record')
                page.get_by_role('link',name='M15193392').click()
                expect(page.locator('#details')).to_contain_text('WISE PAYMENTS CANADA INC.')
                page.screenshot(path=screenshots/'desktop.png')
                page.set_viewport_size({'width':390,'height':844})
                page.goto(base)
                expect(page.locator('#summary')).to_contain_text('example rows')
                assert page.locator('#query').bounding_box()['y']<844
                page.get_by_role('button',name='Wise by number').click()
                expect(page.locator('#details')).to_contain_text('WISE')
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.screenshot(path=screenshots/'mobile.png',full_page=True)
                # Exercise related numbers against the current edition without pinning
                # a status or requiring a particular historical record to remain listed.
                data=json.loads((ROOT/'dist/data/registry.json').read_text())
                numbers={row[data['fields'].index('number')] for row in data['rows']
                         if row[data['fields'].index('legal')].strip().upper()=='PAYPAL CANADA CO.'}
                page.get_by_role('button',name='PayPal registrations').click()
                if numbers:
                    expect(page.locator('#details')).to_contain_text('Canadian account agreement')
                    first=page.locator('#report-title').inner_text()
                    assert first in numbers
                    page.get_by_role('link',name='Link to this registration number').click()
                    if len(numbers)>1:
                        other=next(iter(numbers-{first}))
                        page.locator(f'.related a[href="#msb={other}"]').first.click()
                        expect(page.locator('#report-title')).to_have_text(other)
                        page.go_back()
                        expect(page.locator('#report-title')).to_have_text(first)
                    page.get_by_role('link',name='How to trace a PayPal withdrawal').first.click()
                    expect(page.locator('#withdrawal')).to_contain_text('bank trace reference')
                    for number in numbers:
                        expect(page.locator(f'#withdrawal a[href="../#msb={number}"]').first).to_be_visible()
                    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                assert not errors, errors
                browser.close()
        finally:
            server.shutdown()
    print('Desktop and mobile registry searches, details, guide, paging, and no-match checks passed.')


if __name__=='__main__':
    main()
