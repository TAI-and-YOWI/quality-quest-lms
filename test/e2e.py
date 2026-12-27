"""Browser journey on a running local server. Start it first:
   ADMIN_EMAILS=admin@example.com ADMIN_PASSWORD=change-this-first PORT=3111 APP_URL=http://localhost:3111 PGLITE_DIR=.data-e2e npm run dev
   python3 test/e2e.py http://localhost:3111      (needs: pip install playwright)"""
import json, os, re, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
B = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3111'
root = os.path.join(os.path.dirname(__file__), '..', 'content')
C, G, Q = [json.load(open(f'{root}/{f}.json')) for f in ('private/course', 'game', 'private/question-bank')]  # run `npm run content:unlock` first
n = 0
def ok(c, m):
    global n
    n += 1
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: sys.exit(1)
def play(pg, mid):  # plays a game perfectly by reading the content files
    g = G['modules'][mid]['game']; pg.wait_for_selector('#gstart'); pg.locator('#relaxed').count() and pg.check('#relaxed'); pg.click('#gstart'); t = g['type']
    if t == 'thisorthat':
        for r in g['rounds']: pg.click(f'[data-c={r["ok"]}]'); pg.click('#gfb .btn')
    if t == 'mythfact':
        for _ in g['items']:
            s = pg.inner_text('.cardq'); it = next(i for i in g['items'] if i['s'] == s); pg.click(f'[data-f="{int(it["fact"])}"]'); pg.click('#gfb .btn')
    if t == 'match':
        for a, b in g['pairs']: pg.locator('[data-l]', has_text=a).click(); pg.locator('[data-r]', has_text=b).click()
    if t in ('sort', 'pick'):
        for _ in g['items']: s = pg.inner_text('.cardq'); pg.click(f'[data-b="{dict(map(tuple, g["items"]))[s]}"]'); pg.click('#gfb .btn')
    if t == 'sequence':
        for s in g['steps']: pg.locator('[data-s]', has_text=s).click()
    if t == 'scenario':
        for st in g['steps']: pg.click(f'[data-i="{[c[1] for c in st["c"]].index(2)}"]'); pg.click('#gfb .btn')
    pg.wait_for_selector('.result'); return pg.locator('.result .stars [aria-label="3 of 3 stars"]').count() == 1
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    errs = []
    def page(**k):
        c = b.new_context(**k); g = c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Content Security' in m.text else None); g.set_default_timeout(9000); return g
    ad = page(viewport={'width': 1280, 'height': 800}); ad.goto(B)
    ad.fill('[name=email]', 'admin@example.com'); ad.fill('[name=password]', 'wrong'); ad.click('#lf .btn'); ad.wait_for_selector('.toast.bad'); ok('not right' in ad.inner_text('#toasts'), 'wrong password is refused in plain words')
    ad.fill('[name=password]', 'change-this-first'); ad.click('#lf .btn'); ad.wait_for_selector('.trail'); ok(True, 'first admin signs in')
    u = f'mia{int(time.time())}@example.com'
    ad.goto(B + '/#admin-invite'); ad.fill('[name=people]', f'{u}, Mia New, {time.strftime("%Y-%m-%d")}\nnot-an-email'); ad.fill('[name=team]', 'Payroll'); ad.click('#if .btn'); ad.wait_for_selector('#res .linkrow input')
    link = ad.input_value('#res .linkrow input'); ok('#join-' in link and ad.locator('.linkrow.err').count() == 1, 'admin creates an invitation; the bad row is explained')
    pg = page(viewport={'width': 390, 'height': 800}); pg.goto(link); pg.wait_for_selector('#jf'); ok('Newbie' in pg.inner_text('.trackcard'), 'hire date gave the Newbie track')
    pg.fill('[name=password]', 'my-good-password'); pg.click('#jf .btn'); pg.wait_for_selector('.trail'); ok(pg.locator('.node.locked').count() == 8, 'learner joins; levels 2 to 9 are locked')
    pg.goto(B + '/#m2'); pg.wait_for_selector('.lockmsg'); ok(True, 'a locked level explains itself')
    pg.goto(B + '/#m1-watch'); pg.click('#pbig'); pg.click('#pspeed'); pg.click('#pspeed'); ok(pg.locator('#pnext').is_disabled(), 'skipping ahead is off on first view'); pg.click('[data-seg="5"]'); ok('Scene 1' in pg.inner_text('.scn'), 'clicking a later scene does nothing')
    pg.wait_for_selector('.stopq', timeout=90000); pg.click('.stopq [data-k="0"]'); pg.click('.stopq [data-k="1"]'); pg.click('.stopq .btn'); pg.wait_for_selector('.les.done', timeout=90000); ok('20 of 160' in pg.inner_text('.syl'), 'in-video question answered; video finished; +20 XP')
    pg.goto(B + '/#m1-read'); pg.click('#done'); pg.locator('.les.done').nth(1).wait_for(); pg.goto(B + '/#m1-eli7'); pg.click('#done'); pg.locator('.les.done').nth(2).wait_for()
    def rest(mid):
        pg.goto(f'{B}/#{mid}-play'); ok(play(pg, mid), f'{mid}: {G["modules"][mid]["game"]["name"]} gives 3 stars')
        m = next(x for x in C['modules'] if x['id'] == mid); pg.goto(f'{B}/#{mid}-prove'); pg.click(f'[data-chk="{m["check"]["a"]}"]'); pg.wait_for_selector('.gfb.ok')
    rest('m1'); pg.wait_for_selector('.win'); ok('160 of 160' in pg.inner_text('.syl'), 'level 1 complete: 160 XP and the badge')
    pg.reload(); pg.wait_for_selector('.win'); ok(True, 'progress is still there after a reload (saved on the server)')
    for i in range(2, 10):  # lessons through the API to save time; games through the page
        mid = f'm{i}'
        r = pg.evaluate("""async ([m])=>{const f=(r,b)=>fetch('/api/'+r,{method:'POST',headers:{'Content-Type':'application/json','X-Quality-Quest':'1'},body:JSON.stringify({module:m,...b})}).then(x=>x.status);return [await f('watch-start'),await f('watch',{coverage:1}),await f('lesson',{lesson:'read'}),await f('lesson',{lesson:'eli7'})]}""", [mid])
        if i == 2: ok(r[1] == 409, 'the server refuses a video finished in no time')
        ad.evaluate("async(u)=>{const p=await (await fetch('/api/people')).json();window.uid=p.people.find(x=>x.email===u).id}", u)
        if i == 2:  # give this learner a Fast Pass track so the test does not wait for eight more videos
            ad.evaluate("async()=>fetch('/api/user',{method:'POST',headers:{'Content-Type':'application/json','X-Quality-Quest':'1'},body:JSON.stringify({id:window.uid,patch:{track:'experienced'}})})"); pg.goto(B + '/#home'); pg.reload(); pg.wait_for_selector('.trail'); ok(pg.locator('.node.locked').count() == 0, 'admin changes the track; every level opens')
        pg.goto(f'{B}/#{mid}-watch'); pg.click('#fastB'); pg.wait_for_selector('fieldset')
        for k, f in enumerate(pg.locator('fieldset').all()):
            t = re.sub(r'^\d+\s*', '', f.locator('legend').inner_text().replace('\n', ' ')).strip(); it = next(x for x in Q['items'] if x['q'] == t); f.locator('label', has_text=it['options'][it['a']]).first.click()
        pg.click('#send'); pg.wait_for_selector('h1:has-text("Fast Pass earned")'); rest(mid)
    def exam(wrong):
        pg.goto(B + '/#home'); pg.goto(B + '/#boss'); pg.click('#bstart'); pg.wait_for_selector('fieldset'); seen = []
        for k, f in enumerate(pg.locator('fieldset').all()):
            t = re.sub(r'^\d+\s*', '', f.locator('legend').inner_text().replace('\n', ' ')).strip(); seen.append(t); it = next(x for x in Q['items'] if x['q'] == t); a = it['a'] if k not in wrong else (it['a'] + 1) % 4; f.get_by_text(it['options'][a], exact=True).click()
        pg.click('#send'); return seen
    s1 = exam([1, 2, 3]); pg.wait_for_selector('h1:has-text("You scored 7")'); ok(pg.locator('.mission').count() == 3 and 'answer' not in pg.inner_text('main').lower(), 'Boss 7 of 10: three games to replay, no answers shown')
    for mid in ('m2', 'm3', 'm4'): pg.goto(f'{B}/#{mid}-play'); play(pg, mid)
    s2 = exam([]); pg.wait_for_selector('h1:has-text("gate is open")'); ok(s1 != s2, 'new questions on the second try; 10 of 10 passes')
    pg.goto(B + '/#record'); pg.wait_for_selector('.cert'); ok('Mia New' in pg.inner_text('.cert') and 'QQ-' in pg.inner_text('.cert'), 'certificate shows the name and number')
    for i in range(3): pg.locator('.rate').nth(i).locator('label').nth(4).click()
    pg.click('#svy .btn'); pg.wait_for_selector('.toast.gold'); ok(True, 'feedback sent')
    ad.goto(B + '/#home'); ad.goto(B + '/#admin-people'); ad.fill('#fq', u); ad.locator('#rows tr').nth(1).wait_for(state='detached'); ok('Complete' in ad.inner_text('#rows'), 'admin sees the person as Complete')
    with ad.expect_download() as d: ad.click('#csv')
    ok(u in open(d.value.path(), encoding='utf-8-sig').read(), 'CSV download holds the record')
    ad.click('[data-p]'); ad.check('[name=c0]'); ad.click('#sf .btn'); ad.wait_for_selector('.dlg', state='detached'); ok(True, '30-day check signed')
    # produced MP4 slot
    try:
        f = tempfile.mktemp('.mp4'); subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=d=11:s=320x180', '-pix_fmt', 'yuv420p', f], check=True); data = open(f, 'rb').read()
        ad.goto(B + '/#admin-course'); ad.wait_for_selector('[data-v=m1]'); ad.click('[data-v=m1] summary'); ad.fill('[data-v=m1] [name=url]', 'https://media.example.com/m1.mp4'); ad.fill('[data-v=m1] [name=seconds]', '11'); ad.click('.savebar .btn'); ad.wait_for_selector('.toast:has-text("settings saved")'); 
        ad.context.route('https://media.example.com/**', lambda r: r.fulfill(body=data, headers={'Content-Type': 'video/mp4', 'Access-Control-Allow-Origin': '*'}))
        ad.goto(B + '/#home'); ad.goto(B + '/#m1-watch'); ad.wait_for_selector('#mp4'); ad.evaluate("()=>{const v=document.querySelector('#mp4');v.muted=true;return v.play()}"); ad.wait_for_selector('.les.done', timeout=25000); ok(True, 'an MP4 replaces the storyboard and counts at 90%')
        ad.goto(B + '/#admin-course'); ad.wait_for_selector('[data-v=m1]'); ad.click('[data-v=m1] summary'); ad.fill('[data-v=m1] [name=url]', ''); ad.click('.savebar .btn'); ad.wait_for_timeout(500)
    except FileNotFoundError: print('skip MP4 test: ffmpeg not installed')
    ad.click('#meBtn'); ad.click('#out'); ad.wait_for_selector('#lf'); ok(True, 'sign out')
    ok(not errs, f'no page errors {errs}'); print(f'{n} checks passed')
