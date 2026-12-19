import base64
import contextlib
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess as sp
import sys
import tempfile
from urllib.request import urlopen

spec = importlib.util.spec_from_file_location('peta_fixture', Path(__file__).with_name('connect-flow-integration.py'))
qa = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qa)
search_path = '/api/ai/search'
settings_path = '/api/ai/settings'
fixture_key = 'fixture-credential-for-local-only-4321'
settings = dict(provider='cloudflare', model='@cf/fixture/model', accountId='a'*32,
                endpoint='', apiKey=fixture_key, temperature=0.2, maxTokens=1800, language='Indonesia', dailyLimit=30)


def project(client, title, extra=False):
    id = client.create(title)
    current = client.get(id)
    state = current['state']
    state['deps'] = [dict(id='D-1', sourceId='F-001', targetId='F-002', type='DATA',
                          trigger='Operator menyimpan perubahan', condition='', expected='Skor publik mengikuti perubahan.',
                          conditionKnown=False, criticality='Medium', active=True)]
    state['pages'].append(dict(id='P-003', name='Arsip umum', route='/archive'))
    state['features'].append(dict(id='F-004', name='Ubah pengaturan', pageId='P-003', criticality='Medium'))
    if extra:
        state['features'].append(dict(id='F-005', name='Impor skor', pageId='P-001', criticality='Low'))
        state['deps'].append(dict(state['deps'][0], id='D-2', sourceId='F-005', type='EVENT', conditionKnown=True))
        for i, name in enumerate(('Registrasi salon','Kirim OTP','Verifikasi OTP','Pilih paket',
                                  'Onboarding Pro','Onboarding Scale','Lewati panggilan','Kalender salon'), start=6):
            state['features'].append(dict(id=f'F-{i:03}', name=name, pageId='P-003' if i < 10 else 'P-002', criticality='Medium'))
        state['features'].append(dict(id='F-014', name='Tampilkan galat OTP', pageId='P-003', criticality='Medium'))
        for a,b,condition in [(6,7,''),(7,8,''),(8,9,''),(7,14,'Kode OTP tidak valid'),(9,10,'Paket Pro'),(9,11,'Paket Scale'),
                              (9,12,'Pengguna memilih lewati panggilan'),(10,13,''),(11,13,''),(12,13,''),(6,13,'Profil yang sudah lengkap'),(9,13,'Tahap sudah selesai')]:
            state['deps'].append(dict(id=f'DEP-{a}-{b}', sourceId=f'F-{a:03}', targetId=f'F-{b:03}', type='WORKFLOW',
                                      trigger='Mulai register salon dan minta OTP' if (a,b)==(6,7) else '',
                                      condition=condition, expected='', conditionKnown=True, criticality='Medium', active=True))
    client.http(f'/api/projects/{id}', 'PUT', dict(version=current['version'], state=state))
    return id


def db_rows(d, table):
    assert table in ('projects', 'mcp_drafts', 'ai_search_cache')
    schema = (d/'ai/schema').read_text()
    return sp.check_output(['sudo','-n','mariadb','--batch',schema,'-e',f'SELECT * FROM {table} ORDER BY 1'], text=True)


def verify_api(d, client):
    id = project(client, 'Fixture AI API')
    saved = client.get(id)
    client.draft(id, saved['version'], 'Draft tidak berubah')
    drafts = db_rows(d,'mcp_drafts')
    body = dict(projectId=id, query='  Kapan skor publik diperbarui?  ')
    client.http(search_path,'POST',body,auth=False,status=401)
    client.http(settings_path,auth=False,status=401)
    client.http(search_path,'POST',body,ai_header=False,status=415)
    client.http(settings_path,ai_header=False,status=415)
    client.http(search_path,'POST',dict(body,projectId=999999),status=404)
    assert json.loads(client.http(settings_path))['ready'] is False
    assert json.loads(client.http(search_path,'POST',body,status=409))['code']=='not_configured'
    config = json.loads(client.http(settings_path,'PUT',settings))
    assert config['ready'] and config['keyMask']=='••••4321' and 'apiKey' not in config
    assert json.loads(client.http(settings_path))==config
    assert json.loads(client.http('/api/ai/test','POST',{}))['ok'] is True
    consistent = db_rows(d,'projects')
    first = json.loads(client.http(search_path,'POST',body))
    assert first['status']=='ditemukan' and first['cacheHit'] is False
    assert first['answer']['evidence'][0]['notes']['expected']=='Skor publik mengikuti perubahan.'
    assert first['candidates'][0]['testStatuses']['F-002']=='Lulus'
    assert first['candidates'][0]['levels']==[['F-001'],['F-002']]
    assert first['candidates'][0]['related']==['F-003']
    assert first['candidates'][0]['summary']['outcomes']==['Skor publik']
    assert 'Hasil pertandingan' not in first['candidates'][0]['summary']['text']
    assert 'apiKey' not in first and fixture_key not in json.dumps(first) and 'provider' not in first
    calls = d/'ai/calls.jsonl'
    captured = [json.loads(line) for line in calls.read_text().splitlines()]
    assert [row[0] for row in captured]==['test','interpret']
    assert all(row[1]['query']==body['query'] for row in captured[1:])
    assert all(s not in calls.read_text() for s in ['Riwayat fixture','conditionKnown','activeRunId','Lulus','impact'])
    assert db_rows(d,'projects')==consistent and db_rows(d,'mcp_drafts')==drafts and client.get(id)==saved
    assert all(s not in db_rows(d,'ai_search_cache') for s in ['testStatuses','Skor publik mengikuti perubahan.','regression','gaps'])

    state=saved['state']
    state['results'].append(dict(id='RES-002',runId=state['activeRunId'],featureId='F-002',status='Terblokir',note='Fixture hasil baru'))
    state['impacts']=[dict(id='IMP-001',runId=state['activeRunId'],sourceResultId='RES-002',sourceFeatureId='F-001',targetFeatureId='F-002',status='Perlu diuji ulang',priority='High')]
    client.http(f'/api/projects/{id}','PUT',dict(version=saved['version'],state=state))
    consistent=db_rows(d,'projects')
    client.http(settings_path,'PUT',dict(settings,apiKey=fixture_key+'-rotated',dailyLimit=2))
    refreshed = json.loads(client.http(search_path,'POST',dict(body,query='kapan  skor publik diperbarui?')))
    assert refreshed['graphVersion']==first['graphVersion'] and refreshed['cacheHit'] is True
    assert refreshed['candidates'][0]['testStatuses']['F-002']=='Terblokir'
    assert refreshed['candidates'][0]['regression'][0]['id']=='IMP-001'
    assert captured==[json.loads(line) for line in calls.read_text().splitlines()]
    assert json.loads(client.http(search_path,'POST',dict(body,bypassCache=True),status=429))['code']=='quota'
    assert db_rows(d,'projects')==consistent and db_rows(d,'mcp_drafts')==drafts
    client.http(settings_path,'PUT',dict(settings,apiKey='',dailyLimit=30,temperature=0.8))
    assert not json.loads(client.http(search_path,'POST',body))['cacheHit']
    assert not json.loads(client.http(search_path,'POST',dict(body,bypassCache=True)))['cacheHit']
    assert json.loads(client.http(search_path,'POST',dict(body,query='invalid-json'),status=502))['code']=='invalid_output'
    assert json.loads(client.http(search_path,'POST',dict(body,query='timeout-fixture'),status=504))['code']=='timeout'
    assert json.loads(client.http(search_path,'POST',dict(body,query='xyzabc')))['status']=='tidak_ditemukan'
    assert db_rows(d,'projects')==consistent and db_rows(d,'mcp_drafts')==drafts
    work=client.get(id)
    work['state']['features'][0]['name']='Ubah skor (nama baru)'
    client.http(f'/api/projects/{id}','PUT',dict(version=work['version'],state=work['state']))
    edit=db_rows(d,'projects')
    revised=json.loads(client.http(search_path,'POST',body))
    assert revised['graphVersion']>first['graphVersion'] and revised['cacheHit'] is False
    assert first['graphVersion']!=revised['graphVersion'] and len(db_rows(d,'ai_search_cache').splitlines())==2
    assert db_rows(d,'projects')==edit and db_rows(d,'mcp_drafts')==drafts
    print('PHP HTTP + MariaDB: session/header, masked settings/test, single interpretation, cache/rotation/current status, budget, sanitized errors, graph invalidation, no snapshot/version/draft writes.')


def verify_assets(client):
    html = client.http('/')
    assert html.encode() == (qa.dist/'index.html').read_bytes()
    paths = re.findall(r'(?:src|href)="(/assets/[^"]+)"', html)
    assert len(paths) >= 2
    for path in paths:
        with urlopen(f'http://127.0.0.1:{client.port}{path}',timeout=5) as res:
            assert res.read() == (qa.dist/path[1:]).read_bytes()


def browser_check(b, d, client, id, width):
    base=f'http://127.0.0.1:{client.port}'
    b.c('Page.enable'); b.c('Runtime.enable'); b.c('Network.enable')
    b.c('Emulation.setDeviceMetricsOverride', width=width, height=850, deviceScaleFactor=1, mobile=width<700)
    if width<700: b.c('Emulation.setTouchEmulationEnabled',enabled=True)
    b.c('Network.setCookie',name='peta_owner',value=client.cookie.split('=',1)[1],url=base,httpOnly=True)
    b.navigate(base,id)
    surface='desktop' if width>700 else 'mobile'
    canvas=f'document.querySelector(\'[data-peta-canvas="{surface}"]\')'
    panel=f'{"aside[aria-label=Inspector]" if width>700 else "aside[aria-label='Inspector AI']"} [data-ai-results]'
    rendered=f'document.querySelector({json.dumps(panel)})'
    toggle='button[aria-label="Cari fitur dengan AI"]'
    field='input[aria-label="Pertanyaan untuk AI"]'
    transform=f'{canvas}?.firstElementChild.style.transform'
    before=db_rows(d,'projects'); drafts=db_rows(d,'mcp_drafts')
    if width>700:
        b.expect(f'{transform} && !{transform}.includes("40px, 40px")')
        b.click(f'[data-peta-canvas="{surface}"] button[aria-label="Perkecil"]')
        b.js(f'window.beforeAiViewport={transform}')
    b.click(toggle)
    b.expect(f'document.querySelector({json.dumps(toggle)})?.getAttribute("aria-pressed")==="true" && document.activeElement.matches({json.dumps(field)})')
    b.expect('document.body.innerText.includes("dikirim ke provider AI")')
    b.c('Input.insertText',text='Kapan skor publik diperbarui?')
    b.expect(f'!{rendered}')
    b.c('Input.dispatchKeyEvent',type='keyDown',key='Enter',code='Enter',windowsVirtualKeyCode=13,text='\r')
    b.c('Input.dispatchKeyEvent',type='keyUp',key='Enter',code='Enter',windowsVirtualKeyCode=13)
    b.expect(f'{rendered}?.innerText.includes("Skor publik mengikuti perubahan.") && {rendered}.innerText.includes("Masuk dari arah lain")')
    b.expect(f'!!{canvas}?.querySelector("[data-ai-suggestion]") && {canvas}.querySelector("[data-flow-node=F-005]").textContent.includes("Masuk")')
    b.expect(f'{canvas}.querySelector("[data-presence-anchor=P-003]").classList.contains("opacity-30") && {canvas}.querySelector("[data-flow-edge=D-1]").getAttribute("opacity")==="1"')
    b.expect(f'{canvas}.querySelector("[data-flow-node=F-003]").textContent.includes("Terkait") && document.documentElement.scrollWidth===document.documentElement.clientWidth')
    b.js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
    if width>700: b.expect(f'{transform}!==window.beforeAiViewport')
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        path=Path(os.environ['PETA_QA_SCREENSHOTS'])
        path.mkdir(parents=True, exist_ok=True)
        shot=b.c('Page.captureScreenshot',format='png')['data']
        (path/f'ai-search-{surface}.png').write_bytes(base64.b64decode(shot))
    if width<700:
        view='[aria-label="Tampilan hasil AI"]'
        b.expect(f'document.querySelector({json.dumps(view)})?.querySelector(\'button[aria-pressed="true"]\')?.textContent === "Ringkasan"')
        b.js('window.aiScroll=document.querySelector("#peta-ai-summary-mobile"); window.aiScroll.scrollTop=100; window.aiScrollTop=window.aiScroll.scrollTop')
        b.expect('window.aiScrollTop>0')
        b.click(view+' button','Peta')
        b.expect(f'getComputedStyle({canvas}).visibility==="visible" && getComputedStyle(window.aiScroll).visibility==="hidden"')
        b.js(f'window.aiMapViewport={transform}')
        b.click(view+' button','Ringkasan')
        b.expect(f'{transform}===window.aiMapViewport && window.aiScroll.scrollTop===window.aiScrollTop')
    b.js(f'''window.focusFrames=[]; window.focusTracking=true;
      requestAnimationFrame(function sample(){{ window.focusFrames.push({transform});
        if(window.focusTracking) requestAnimationFrame(sample); }});''')
    b.click(panel+' button','Skor publik')
    b.expect('document.activeElement.id.endsWith("F-002")')
    centered = f'''(id)=>{{const c={canvas}; const n=c.querySelector(`[data-flow-node="${{id}}"]`);
      const a=c.getBoundingClientRect(), r=n.getBoundingClientRect();
      return Math.abs((r.left+r.right-a.left-a.right)/2)<1 && Math.abs((r.top+r.bottom-a.top-a.bottom)/2)<1;}}'''
    b.expect(f'({centered})("F-002")')
    b.js('window.focusTracking=false')
    assert b.js('new Set(window.focusFrames).size') >= 4, 'Focus should pan across multiple intermediate frames'
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        (path/f'focus-frames-{surface}.json').write_text(json.dumps(b.js('window.focusFrames'), indent=2))
    if width>700:
        b.js(f'''(()=>{{const buttons=[...{rendered}.querySelectorAll('button')];
          buttons.find(el=>el.textContent.trim()==='Ubah skor').click();}})()''')
        b.expect('document.activeElement.id.endsWith("F-001")')
        b.click(panel+' button','Skor publik')
        b.expect('document.activeElement.id.endsWith("F-002")')
        assert b.js(f'new Promise(resolve=>setTimeout(()=>resolve(({centered})("F-002")),420))'), 'A new click replaces the previous animation'
        b.c('Emulation.setEmulatedMedia', features=[dict(name='prefers-reduced-motion',value='reduce')])
        b.js(f'''window.focusFrames=[]; window.focusTracking=true;
          requestAnimationFrame(function reduced(){{window.focusFrames.push({transform});
            if(window.focusTracking) requestAnimationFrame(reduced);}});''')
        b.click(panel+' button','Ubah skor')
        b.expect(f'({centered})("F-001")')
        b.js('new Promise(resolve=>requestAnimationFrame(()=>{window.focusTracking=false; resolve();}))')
        assert b.js('new Set(window.focusFrames).size') <= 2, 'Reduced motion should jump directly to the target'
        b.c('Emulation.setEmulatedMedia', features=[])
    if width<700:
        b.expect('document.activeElement.id==="peta-graph-node-mobile-F-002" && getComputedStyle(window.aiScroll).visibility==="hidden"')
        if os.environ.get('PETA_QA_SCREENSHOTS'):
            shot=b.c('Page.captureScreenshot',format='png')['data']
            (path/'ai-focus-mobile.png').write_bytes(base64.b64decode(shot))
        b.click(view+' button','Ringkasan')
    b.click(panel+' summary[aria-label^="Saran relasi"]')
    b.click(panel+' button','Buka relasi')
    b.expect('document.querySelector("[role=dialog]")?.innerText.includes("Sumber perubahan") && document.querySelector("[role=dialog]").innerText.includes("Skor publik") && document.querySelector("[role=dialog]").innerText.includes("Hasil pertandingan")')
    assert db_rows(d,'projects')==before and db_rows(d,'mcp_drafts')==drafts and not b.puts
    b.click('[role=dialog] button','Batal'); b.expect('!document.querySelector("[role=dialog]")')
    b.click(panel+' button','Abaikan')
    b.expect(f'!{canvas}.querySelector("[data-ai-suggestion]")')
    b.click(panel+' button','Jalankan ulang')
    b.expect(f'[...{rendered}.querySelectorAll("button")].some(e=>e.textContent==="Jalankan ulang" && !e.disabled) && !{rendered}.innerText.includes("Buka relasi")')
    b.click(panel+' button','Hapus hasil')
    b.expect(f'!{rendered} && !{canvas}.querySelector("[data-flow-node]")')
    if width>700: b.expect(f'{transform}===window.beforeAiViewport')
    b.js('window.aiCallsBeforeHistory=performance.getEntriesByType("resource").filter(e=>new URL(e.name).pathname==="/api/ai/search").length')
    b.click(field)
    b.c('Input.dispatchKeyEvent',type='keyDown',key='a',code='KeyA',windowsVirtualKeyCode=65,modifiers=2)
    b.c('Input.dispatchKeyEvent',type='keyUp',key='a',code='KeyA',windowsVirtualKeyCode=65,modifiers=2)
    b.c('Input.insertText',text='skor')
    option='[aria-label="Riwayat pencarian AI"] [role=option]'
    b.expect(f'''(()=>{{const input=document.querySelector({json.dumps(field)}), opt=document.querySelector({json.dumps(option)}); if(!opt) return false;
        const r=opt.getBoundingClientRect(); const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return opt.textContent.trim()==="Kapan skor publik diperbarui?" && r.top>=input.getBoundingClientRect().bottom-1 && opt.contains(hit);}})()''')
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        shot=b.c('Page.captureScreenshot',format='png')['data']
        (path/f'ai-history-{surface}.png').write_bytes(base64.b64decode(shot))
    b.expect('window.aiCallsBeforeHistory===performance.getEntriesByType("resource").filter(e=>new URL(e.name).pathname==="/api/ai/search").length')
    model_calls = (d/'ai/calls.jsonl').read_bytes()
    b.click(option)
    b.expect(f'document.querySelector({json.dumps(field)}).value==="Kapan skor publik diperbarui?" && !document.querySelector({json.dumps(option)}) && {rendered}?.innerText.includes("Dari cache") && {rendered}.innerText.includes("Skor publik mengikuti perubahan.")')
    b.expect('window.aiCallsBeforeHistory+1===performance.getEntriesByType("resource").filter(e=>new URL(e.name).pathname==="/api/ai/search").length')
    assert (d/'ai/calls.jsonl').read_bytes() == model_calls, 'Selecting a cached question should not call the provider'
    b.click(field)
    b.c('Input.dispatchKeyEvent',type='keyDown',key='a',code='KeyA',windowsVirtualKeyCode=65,modifiers=2)
    b.c('Input.dispatchKeyEvent',type='keyUp',key='a',code='KeyA',windowsVirtualKeyCode=65,modifiers=2)
    b.c('Input.insertText',text='xyzabc')
    b.click('button[aria-label="Cari dengan AI"]')
    b.expect(f'{rendered}?.innerText.includes("Tidak ditemukan") && !{canvas}.querySelector("[data-flow-node], .opacity-30")')
    b.click(field)
    b.c('Input.dispatchKeyEvent',type='keyDown',key='a',code='KeyA',windowsVirtualKeyCode=65,modifiers=2)
    b.c('Input.dispatchKeyEvent',type='keyUp',key='a',code='KeyA',windowsVirtualKeyCode=65,modifiers=2)
    b.c('Input.insertText',text='flow register salon')
    b.click('button[aria-label="Cari dengan AI"]')
    b.expect(f'{rendered}?.innerText.includes("Jalur tercatat di peta") && {rendered}.innerText.includes("DEP-9-12") && {rendered}.innerText.includes("Pengguna memilih lewati panggilan")')
    b.expect(f'!{canvas}.querySelector("[data-flow-edge=DEP-6-13], [data-flow-edge=DEP-9-13]") && {canvas}.querySelector("[data-flow-node=F-006]").textContent.includes("Awal")')
    b.expect(f'{rendered}.innerText.includes("Tonggak") && !{rendered}.querySelector("[data-ai-branch=DEP-7-14]").closest("details").open')
    b.click(panel+' summary[aria-label^="Cabang di luar alur utama"]')
    b.expect(f'{rendered}.querySelector("[data-ai-branch=DEP-7-14]").innerText.includes("Kode OTP tidak valid")')
    b.click(panel+' summary[aria-label^="Cabang di luar alur utama"]')
    b.js(f'{rendered}.parentElement.scrollTop=0')
    b.expect(f'!!{canvas}.querySelector("[data-ai-branch-edge=DEP-7-14]") && !{canvas}.querySelector("[data-ai-branch-edge=DEP-7-14] [data-ai-flow-motion]")')
    calls = [json.loads(line) for line in (d/'ai/calls.jsonl').read_text().splitlines()]
    assert [row[0] for row in calls[-2:]] == ['interpret','refine_flow']
    b.expect(f'{canvas}.querySelectorAll("[data-ai-flow-motion]").length===9 && {canvas}.querySelector("[data-flow-edge=DEP-9-12] path").getAttribute("marker-end").includes("arrow")')
    motion=f'{canvas}.querySelector("[data-ai-flow-motion]")'
    if width<700:
        b.expect(f'getComputedStyle({motion}).animationPlayState==="paused"')
        b.click(view+' button','Peta')
    b.expect(f'getComputedStyle({motion}).animationIterationCount==="infinite" && getComputedStyle({motion}).animationPlayState==="running" && getComputedStyle({canvas}.querySelector("[data-ai-suggestion]")).animationName==="none"')
    b.expect(f'getComputedStyle({canvas}.querySelector("[data-ai-branch-edge] path")).animationName==="none"')
    assert b.js(f'''new Promise(resolve=>{{
      const edge={motion}; const anim=edge.getAnimations()[0];
      setTimeout(()=>{{
        const running=anim.playState==="running" && anim.currentTime>900;
        anim.pause();
        anim.currentTime=1210;
        const first=parseFloat(getComputedStyle(edge).strokeDashoffset);
        anim.currentTime=1430;
        const second=parseFloat(getComputedStyle(edge).strokeDashoffset);
        anim.play();
        resolve(running && first<0 && second<first);
      }},1120);
    }})'''), 'Dash should still travel from source to target after the old 900ms entrance expired'
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        for phase in (0, 120, 300, 550, 910, 1230):
            b.js(f'{canvas}.getAnimations({{subtree:true}}).forEach(a=>{{if(a.animationName==="impact-dash") {{a.pause();a.currentTime={phase};}}}})')
            shot=b.c('Page.captureScreenshot',format='png')['data']
            (path/f'motion-{surface}-{phase:04}.png').write_bytes(base64.b64decode(shot))
    b.c('Emulation.setEmulatedMedia', features=[dict(name='prefers-reduced-motion',value='reduce')])
    b.expect(f'getComputedStyle({motion}).animationName==="none" && getComputedStyle({motion}).strokeDasharray==="none" && !!{motion}.getAttribute("marker-end")')
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        shot=b.c('Page.captureScreenshot',format='png')['data']
        (path/f'motion-{surface}-reduced.png').write_bytes(base64.b64decode(shot))
    b.c('Emulation.setEmulatedMedia', features=[])
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        shot=b.c('Page.captureScreenshot',format='png')['data']
        (path/f'ai-flow-{surface}.png').write_bytes(base64.b64decode(shot))
    b.click('nav[aria-label=Mode] a','Impact'); b.expect(f'!{rendered} && !document.querySelector({json.dumps(field)})')
    b.click('nav[aria-label=Mode] a','Feature map'); b.expect('!!document.querySelector(\'input[aria-label="Cari fitur"]\') && !document.querySelector("[data-ai-results]")')
    b.click('button[aria-label="Pengaturan AI"]')
    b.expect('document.querySelector("[role=dialog] input[type=password]")?.placeholder.includes("4321") && document.querySelector("[role=dialog] input[type=password]").value===""')
    b.click('[role=dialog] button','Tes koneksi')
    b.expect('document.querySelector("[role=dialog]")?.innerText.includes("Provider berhasil merespons.")')
    assert db_rows(d,'projects')==before and db_rows(d,'mcp_drafts')==drafts and not b.puts and not b.errors
    print(f'{width}px Chromium: toggle, original evidence, flow/incoming/related, dimming, focus, suggestion/cancel/ignore/rerun, clear/no match/tab exit, test connection, zero PUT and unchanged snapshots/versions/drafts.')


def verify_browser(d, client):
    verify_assets(client)
    client.http(settings_path,'PUT',dict(settings, dailyLimit=40))
    for width in (1440,390):
        id=project(client,f'Demo AI {width} · Simulasi',extra=True)
        client.draft(id,client.get(id)['version'],'Draft fixture tidak berubah')
        profile=d/f'chrome-ai-{width}'
        proc=sp.Popen([str(qa.chrome),'--no-sandbox','--disable-gpu','--remote-debugging-port=0',f'--user-data-dir={profile}','about:blank'],stdout=sp.DEVNULL,stderr=sp.DEVNULL)
        try:
            active=profile/'DevToolsActivePort'; qa.wait(active.exists)
            cp=active.read_text().splitlines()[0]
            tab=json.load(urlopen(f'http://127.0.0.1:{cp}/json/list',timeout=5))[0]
            with qa.connect(tab['webSocketDebuggerUrl'],max_size=8*1024**2) as ws:
                browser_check(qa.Browser(ws,width),d,client,id,width)
        finally: qa.stop(proc)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(dir=qa.tmp,prefix='peta-ai-isolated-') as td, contextlib.ExitStack() as stack:
        d=Path(td)
        port,log=qa.fixture(d,stack,ai=True)
        client=qa.Client(port)
        client.login()
        try:
            if '--serve' in sys.argv:
                project(client,'Demo AI · Data dan provider simulasi',extra=True)
                client.http(settings_path,'PUT',settings)
                verify_assets(client)
                print(f'Review fixture only: http://127.0.0.1:{port}/login · press Enter to stop',flush=True)
                input()
            else:
                verify_api(d,client)
                if '--browser' in sys.argv: verify_browser(d,client)
        except Exception:
            log.seek(0); print(log.read()[-1500:],file=sys.stderr); raise
