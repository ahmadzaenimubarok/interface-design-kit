import base64, contextlib, hashlib, http.client, json, os, re, secrets, socket, subprocess as sp, sys, tempfile, time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from websockets.sync.client import connect

src=Path(sys.argv[1]).resolve(); dist=Path(sys.argv[2]).resolve()
tmp=Path(os.environ.get('TMPDIR', Path.home()/'.hermes/cache/scratch'))
chrome=os.environ.get('CHROME_PATH') or next((Path.home()/'.cache/ms-playwright').glob('chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell'))
password='PetaFixture-012345'; token='fixture-token-exclusively-for-local-tests-0001'
feature_names=['Ubah skor','Skor publik','Hasil pertandingan']

def free_port():
    with socket.socket() as s: s.bind(('127.0.0.1',0)); return s.getsockname()[1]

def wait(fn,seconds=12):
    until=time.monotonic()+seconds
    while time.monotonic()<until:
        try:
            result=fn()
            if result: return result
        except OSError: pass
        time.sleep(.06)
    raise AssertionError('Timed out')

def fixture(d,stack,ai=False):
    sessions=d/'sessions'; sessions.mkdir(); (sessions/'presence').mkdir(); php=d/'php'; php.mkdir()
    suffix=secrets.token_hex(6); db='peta_connect_qa_'+suffix; dbuser='qa_connect_'+suffix; dbpass=secrets.token_hex(18)
    cli=['sudo','-n','mariadb','--batch']
    def sql_exec(data): sp.run(cli,input=data,text=True,check=True)
    sql_exec(f"CREATE DATABASE `{db}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER '{dbuser}'@'localhost' IDENTIFIED BY '{dbpass}';")
    stack.callback(sql_exec,f"DROP DATABASE `{db}`; DROP USER '{dbuser}'@'localhost';")
    sql=(src/'server/projects.sql').read_text()+(src/'server/mcp.sql').read_text()
    if ai and (src/'server/ai.sql').exists(): sql+='\n'+(src/'server/ai.sql').read_text()
    sql_exec('\n'.join(l for l in sql.splitlines() if not l.startswith(('CREATE USER','CREATE DATABASE'))).replace('peta_testing_app',dbuser).replace('peta_testing.',db+'.'))
    (d/'owner').write_text('ahmad:'+sp.check_output(['php','-r','echo password_hash($argv[1], PASSWORD_BCRYPT);',password],text=True)+'\n')
    (d/'access').write_text(json.dumps(dict(token_sha256=hashlib.sha256(token.encode()).hexdigest(),all_projects=True)))
    changes={'dbname=peta_testing;':'dbname='+db+';',"'peta_testing_app', ''":f"'{dbuser}', '{dbpass}'",'/etc/peta-testing/mcp-access.json':str(d/'access'),'/var/lib/peta-testing-auth/owner.htpasswd':str(d/'owner'),'/var/lib/peta-testing-sessions':str(sessions)}
    if ai:
        (d/'ai').mkdir()
        (d/'ai/schema').write_text(db)
        (d/'ai/fake.php').write_text((src/'scripts/ai-fake-provider.php').read_text().replace('__FIXTURE_AI_DIR__',str(d/'ai')))
        changes.update({'/var/lib/peta-testing-ai':str(d/'ai'), "'peta_ai_dns'":"'peta_fixture_dns'", "'peta_ai_call'":"'peta_fixture_call'"})
    for f in (src/'server').glob('*.php'):
        text=f.read_text()
        for key,value in changes.items(): text=text.replace(key,value)
        assert 'dbname=peta_testing;' not in text and "'peta_testing_app', ''" not in text
        (php/f.name).write_text(text)
    router=d/'router.php'
    router.write_text('''<?php
    $p=parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    $routes=['/login'=>'login.php','/mcp'=>'mcp.php','/mcp/review'=>'mcp-review.php'];
    if (str_starts_with($p,'/api/projects')) require __DIR__.'/php/projects.php';
    elseif (%s && str_starts_with($p,'/api/ai/') && is_file(__DIR__.'/php/ai.php')) {
        require __DIR__.'/ai/fake.php'; require __DIR__.'/php/ai.php';
    }
    elseif (isset($routes[$p])) require __DIR__.'/php/'.$routes[$p];
    elseif ($p==='/') readfile(%s .'/index.html');
    else return false;
    ''' % (json.dumps(ai), json.dumps(str(dist))))
    port=free_port(); log=stack.enter_context((d/'php.log').open('w+'))
    phpp=sp.Popen(['php','-S',f'127.0.0.1:{port}','-t',str(dist),str(router)],stdout=log,stderr=log); stack.callback(stop,phpp)
    wait(lambda: socket.create_connection(('127.0.0.1',port),.2).close() is None)
    return port,log

def stop(proc):
    if proc.poll() is None:
        proc.terminate(); proc.wait(timeout=15)

class Client:
    def __init__(self,port): self.port=port; self.cookie=''
    def http(self,path,method='GET',data=None,form=False,auth=True,status=200,ai_header=True):
        headers={}
        if auth is True: headers['Cookie']=self.cookie
        if auth=='mcp': headers.update(Authorization='Bearer '+token,Accept='application/json, text/event-stream')
        if data is not None:
            headers['Content-Type']='application/x-www-form-urlencoded' if form else 'application/json'
            headers['X-Peta-Request']='1'; data=urlencode(data) if form else json.dumps(data)
        elif path.startswith('/api/ai/'):
            headers.update({'Content-Type':'application/json','X-Peta-Request':'1'})
        if not ai_header: headers.pop('X-Peta-Request',None)
        conn=http.client.HTTPConnection('127.0.0.1',self.port,timeout=10)
        try:
            conn.request(method,path,data,headers); response=conn.getresponse(); body=response.read().decode()
            assert response.status==status,(path,method,status,response.status,body[:800])
            if response.getheader('Set-Cookie'): self.cookie=response.getheader('Set-Cookie').split(';')[0]
            return body
        finally: conn.close()
    def login(self):
        html=self.http('/login'); self.http('/login','POST',dict(username='ahmad',password=password,csrf=self.csrf(html)),form=True,status=303)
    @staticmethod
    def csrf(html): return re.search(r'name="csrf" value="([^"]+)"',html).group(1)
    def rpc(self,name,args):
        raw=self.http('/mcp','POST',dict(jsonrpc='2.0',id=1,method='tools/call',params=dict(name=name,arguments=args)),auth='mcp')
        result=json.loads(raw)['result']; return result['isError'],json.loads(result['content'][0]['text'])
    def draft(self,id,version,tag):
        error,draft=self.rpc('submit_screening_draft',dict(project_id=id,base_version=version,summary=tag,features=[dict(ref='new',page='P-002',name=tag,evidence='Fixture isolated integration')]))
        assert not error,draft
        return draft['draft_id']
    def approve(self,id,draft,stale=False):
        path=f'/mcp/review?project_id={id}&draft={draft}'; html=self.http(path)
        detail=re.search(rf'<details id="draft-{draft}" open>(.*?)</details>',html,re.S).group(1)
        assert ('Peta sudah berubah. Minta agent membuat draft baru.' in detail)==stale
        assert ('value="approve"' in detail)!=stale
        response=self.http(path,'POST',dict(csrf=self.csrf(html),draft=draft,action='approve'),form=True,status=409 if stale else 303)
        if stale: assert 'Peta sudah berubah' in response
    def get(self,id): return json.loads(self.http(f'/api/projects/{id}'))
    def create(self,tag):
        response=json.loads(self.http('/api/projects','POST',dict(name=tag),status=201)); id=response['project']['id']; state=response['state']
        state['pages']=[dict(id=f'P-00{i}',name=n,route=f'/page{i}') for i,n in enumerate(['Operator','Publik'],1)]
        state['features']=[dict(id=f'F-00{i}',pageId='P-001' if i==1 else 'P-002',name=n,criticality='Medium') for i,n in enumerate(feature_names,1)]
        state['results']=[dict(id='RES-001',runId=state['activeRunId'],featureId='F-002',status='Lulus',note='Riwayat fixture',testedBy='QA',testedAt='10:00')]
        self.http(f'/api/projects/{id}','PUT',dict(version=response['version'],state=state)); return id

class Browser:
    def __init__(self,ws,width): self.ws=ws;self.seq=0;self.errors=[];self.puts=[]; self.width=width
    def c(self,method,**params):
        self.seq+=1;seq=self.seq;self.ws.send(json.dumps(dict(id=seq,method=method,params=params)))
        while True:
            d=json.loads(self.ws.recv(timeout=12)); event=d.get('method'); p=d.get('params',{})
            if event=='Runtime.exceptionThrown': self.errors.append(p)
            if event=='Network.requestWillBeSent' and p['request']['method']=='PUT': self.puts.append(p['request'])
            if d.get('id')==seq:
                assert 'error' not in d,d
                return d.get('result',{})
    def js(self,expr):
        r=self.c('Runtime.evaluate',expression=expr,awaitPromise=True,returnByValue=True); assert 'exceptionDetails' not in r,r
        return r['result'].get('value')
    def expect(self,expr):
        try: wait(lambda: self.js(expr),7)
        except AssertionError: raise AssertionError((expr,self.js('document.body.innerText.slice(0,1000)'))) from None
    def click(self,selector,text=None):
        x,y=self.js('''(()=>{let e=[...document.querySelectorAll(%s)].find(e=>e.getClientRects().length && (%s===null||e.textContent.trim()===%s)); if(!e)throw Error('control missing');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()'''%(json.dumps(selector),json.dumps(text),json.dumps(text)))
        if self.width<700:
            self.c('Input.dispatchTouchEvent',type='touchStart',touchPoints=[dict(x=x,y=y)]); self.c('Input.dispatchTouchEvent',type='touchEnd',touchPoints=[])
        else:
            self.c('Input.dispatchMouseEvent',type='mousePressed',button='left',clickCount=1,x=x,y=y);self.c('Input.dispatchMouseEvent',type='mouseReleased',button='left',clickCount=1,x=x,y=y)
    def card(self,id):
        selector=f'button[aria-label^="{id} "]' if self.width>700 else 'main.md\\:hidden li button'
        if self.width>700: self.click(selector)
        else:
            self.js(f'''[...document.querySelectorAll({json.dumps(selector)})].filter(e=>e.getClientRects().length&&e.textContent.includes('{id}'))[0].dataset.qa='{id}' '''); self.click(f'[data-qa="{id}"]')
    def navigate(self,base,id):
        self.c('Page.navigate',url=base+'/'); self.expect('!!document.querySelector("select[aria-label=Proyek]:enabled")')
        self.js(f'''(()=>{{const s=document.querySelector('select[aria-label="Proyek"]'); if(s.value!=='{id}'){{s.value='{id}';s.dispatchEvent(new Event('change',{{bubbles:true}}));}}}})()''')
        self.expect(f'document.querySelector("select[aria-label=Proyek]:enabled")?.value==="{id}" && document.body.innerText.includes("Ubah skor")')
    def begin(self):
        self.card('F-001'); self.click('[aria-label="Hubungkan dari Ubah skor"]'); self.expect('document.body.innerText.includes("Pilih kartu yang dipengaruhi")&&!document.querySelector("[role=dialog]")')

def verification(browser,client,id,width):
    base=f'http://127.0.0.1:{client.port}'
    browser.c('Page.enable');browser.c('Runtime.enable');browser.c('Network.enable');browser.c('Emulation.setDeviceMetricsOverride',width=width,height=850,deviceScaleFactor=1,mobile=width<700)
    if width<700: browser.c('Emulation.setTouchEmulationEnabled',enabled=True)
    browser.c('Network.setCookie',name='peta_owner',value=client.cookie.split('=',1)[1],url=base,httpOnly=True)
    first=client.get(id); initial=first['version']; draft=client.draft(id,initial,'Penambahan via MCP awal')
    browser.navigate(base,id); browser.begin(); browser.card('F-002'); browser.expect('!!document.querySelector("[role=dialog]")')
    browser.click('#dep-expected'); browser.c('Input.insertText',text='Tampilan ikut diperbarui'); browser.click('[role=dialog] button','Ganti target')
    browser.expect('!document.querySelector("[role=dialog]")'); browser.card('F-003')
    browser.expect('document.querySelector("#dep-expected")?.value==="Tampilan ikut diperbarui"')
    browser.expect('document.documentElement.scrollWidth===document.documentElement.clientWidth')
    browser.click('[role=dialog] button','Batal'); browser.expect('!document.querySelector("[role=dialog]")'); assert not browser.puts
    assert client.get(id)==first; client.approve(id,draft); assert any(f['name']=='Penambahan via MCP awal' for f in client.get(id)['state']['features'])
    new=client.get(id); pending=client.draft(id,new['version'],'Penambahan usulan versi lama')
    browser.navigate(base,id);browser.begin();browser.card('F-002');browser.expect('!!document.querySelector("[role=dialog]")');browser.click('#dep-expected');browser.c('Input.insertText',text='Skor terbaru ditampilkan')
    browser.click('[role=dialog] button','Simpan relasi');browser.expect('!document.querySelector("[role=dialog]") && !!document.querySelector("select[aria-label=Proyek]:enabled")')
    assert len(browser.puts)==1,browser.puts
    linked=client.get(id); dep=linked['state']['deps'][-1]; assert linked['state']['features']==new['state']['features'] and linked['version']==new['version']+1 and (dep['sourceId'],dep['targetId'],dep['expected'])==('F-001','F-002','Skor terbaru ditampilkan')
    client.approve(id,pending,stale=True);assert client.get(id)==linked
    latest=client.draft(id,linked['version'],'Penambahan usulan versi terbaru');client.approve(id,latest);after=client.get(id)['state'];assert dep in after['deps'] and any(f['name']=='Penambahan usulan versi terbaru' for f in after['features'])
    assert not browser.errors,browser.errors
    print(f'{width}px: non-saving UI keeps version and pending draft approvable; one relation PUT; stale guard; fresh MCP insert with relation preserved.',flush=True)
    before=client.get(id); count=len(browser.puts)
    browser.navigate(base,id); browser.card('F-002'); browser.click('button[aria-label="Hapus fitur"]')
    browser.expect('document.querySelector("[role=alertdialog]")?.innerText.includes("1 relasi terkait") && document.activeElement.textContent.trim()==="Batal"')
    assert client.get(id)==before and len(browser.puts)==count
    browser.click('[role=alertdialog] button','Batal'); browser.expect('!document.querySelector("[role=alertdialog]")')
    assert client.get(id)==before and len(browser.puts)==count
    browser.click('button[aria-label="Hapus fitur"]')
    browser.expect('!!document.querySelector("[role=alertdialog]") && document.querySelector("[role=alertdialog]").getAnimations().every(a=>a.playState!=="running")')
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        shot=browser.c('Page.captureScreenshot',format='png')['data']
        (Path(os.environ['PETA_QA_SCREENSHOTS'])/f'peta-delete-actual-{width}.png').write_bytes(base64.b64decode(shot))
    browser.click('[role=alertdialog] button','Hapus fitur')
    browser.expect('!document.querySelector("[role=alertdialog]") && !!document.querySelector("select[aria-label=Proyek]:enabled")')
    stored=client.get(id); assert stored['version']==before['version']+1 and len(browser.puts)==count+1
    assert stored['state']['results']==before['state']['results'] and stored['state']['impacts']==before['state']['impacts']
    assert any(f['id']=='F-002' and f['archived'] is True for f in stored['state']['features'])
    assert any(d['id']==dep['id'] and d['active'] is False for d in stored['state']['deps'])
    browser.navigate(base,id); browser.expect('!document.body.innerText.includes("Skor publik")')
    failed, visible=client.rpc('get_project_map',dict(project_id=id)); assert not failed
    assert 'F-002' not in [f['id'] for f in visible['features']] and dep['id'] not in [d['id'] for d in visible['dependencies']]
    pending=client.draft(id,stored['version'],'Skor publik'); client.approve(id,pending)
    again=client.get(id)['state']; assert any(f['name']=='Skor publik' and f['id']!='F-002' and not f.get('archived') for f in again['features'])
    assert again['results']==stored['state']['results'] and not browser.errors
    print(f'{width}px: drawer confirm and cancel, one versioned archive PUT, read-back after reload, historical tests retained, MCP adds replacement with fresh ID.',flush=True)
    before_search=client.get(id); writes=len(browser.puts); browser.navigate(base,id)
    trigger='input[aria-label="Cari fitur"]'
    center='((r)=>Math.abs(r.left+r.width/2-innerWidth/2)<1)'
    browser.expect(f'{center}(document.querySelector("[data-peta-search-tools]").getBoundingClientRect())')
    if width>700:
        browser.click('section[aria-label="Halaman Publik"] button[aria-expanded]')
        browser.expect('!document.getElementById("peta-graph-node-F-003")')
    browser.js('window.addEventListener("keydown", e => {const d=document.querySelector(".peta-search-dialog");const a=d?.querySelector("label")?.getAnimations()[0];window.petaFindProof=[e.defaultPrevented,!!a?.effect.getKeyframes()[0]?.transform,a?.effect.getTiming().duration]}, {once:true})')
    browser.c('Input.dispatchKeyEvent',type='keyDown',key='f',code='KeyF',windowsVirtualKeyCode=70,modifiers=2)
    browser.c('Input.dispatchKeyEvent',type='keyUp',key='f',code='KeyF',windowsVirtualKeyCode=70,modifiers=2)
    browser.expect('window.petaFindProof?.join(",")==="true,true,260"')
    browser.expect('document.querySelector(".peta-search-dialog")?.open && document.activeElement.getAttribute("role")==="combobox"')
    browser.expect(f'{center}(document.querySelector(".peta-search-dialog").getBoundingClientRect())')
    browser.expect('!document.querySelector(".peta-search-dialog").hasAttribute("data-entering") && document.activeElement.getBoundingClientRect().top < document.querySelector(\'input[aria-label="Cari fitur"]\').getBoundingClientRect().top')
    browser.c('Input.insertText',text='F-002')
    browser.expect('document.querySelector(".peta-search-dialog [role=status]").textContent.includes("Tidak ada fitur")')
    browser.c('Input.dispatchKeyEvent',type='keyDown',key='Escape',code='Escape',windowsVirtualKeyCode=27)
    browser.c('Input.dispatchKeyEvent',type='keyUp',key='Escape',code='Escape',windowsVirtualKeyCode=27)
    browser.expect('!document.querySelector(".peta-search-dialog").open && document.activeElement.getAttribute("aria-label")==="Cari fitur"')
    browser.click(trigger); browser.c('Input.insertText',text='F003')
    browser.expect('document.querySelector(".peta-search-dialog [role=option]")?.innerText.includes("Hasil pertandingan")')
    browser.expect('!document.querySelector(".peta-search-dialog").hasAttribute("data-entering")')
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        (Path(os.environ['PETA_QA_SCREENSHOTS'])/f'peta-search-actual-{width}.png').write_bytes(base64.b64decode(browser.c('Page.captureScreenshot',format='png')['data']))
    browser.click('.peta-search-dialog [role=option]')
    browser.expect('!document.querySelector(".peta-search-dialog").open && [...document.querySelectorAll("h2")].some(e=>e.getClientRects().length && e.textContent==="Hasil pertandingan")')
    if width>700:
        browser.expect('(()=>{const n=document.getElementById("peta-graph-node-F-003");if(n?.getAttribute("aria-pressed")!=="true")return false;const r=n.getBoundingClientRect(),p=n.closest(".canvas-dots").getBoundingClientRect();return Math.abs(r.left+r.width/2-p.left-p.width/2)<2 && Math.abs(r.top+r.height/2-p.top-p.height/2)<2})()')
    assert client.get(id)==before_search and len(browser.puts)==writes and not browser.errors
    print(f'{width}px: Ctrl+F uses the toolbar animation; click, Escape, focus, archive filtering and no writes verified.',flush=True)

def verify_collaboration(a,b,client,id,other_id):
    base=f'http://127.0.0.1:{client.port}'
    for tab in (a,b):
        tab.c('Page.enable'); tab.c('Runtime.enable'); tab.c('Network.enable')
        tab.c('Emulation.setDeviceMetricsOverride',width=1440,height=850,deviceScaleFactor=1,mobile=False)
        tab.c('Page.addScriptToEvaluateOnNewDocument',source='Object.defineProperty(document,"hidden",{get:()=>false})')
        tab.c('Network.setCookie',name='peta_owner',value=client.cookie.split('=',1)[1],url=base,httpOnly=True)
        tab.navigate(base,id)
    before=client.get(id); draft=client.draft(id,before['version'],'Draf tidak basi setelah hasil tes')
    for tab in (a,b): tab.expect('document.querySelector("[data-peta-presence]")?.innerText.includes("1 tab lain")')
    def move(tab,feature):
        x,y=tab.js(f'(()=>{{const r=document.getElementById("peta-graph-node-{feature}").getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}})()')
        tab.c('Input.dispatchMouseEvent',type='mouseMoved',x=x,y=y)
    move(a,'F-001'); move(b,'F-002')
    for tab in (a,b): tab.expect('document.querySelectorAll("[data-peta-cursor]").length===1 && document.querySelector("[data-peta-cursor]").innerText==="Pemilik"')
    assert a.js('document.querySelector("[data-peta-cursor]").dataset.petaCursor')!=b.js('document.querySelector("[data-peta-cursor]").dataset.petaCursor')
    a.card('F-001'); b.card('F-002')
    a.expect('document.querySelector("#peta-graph-node-F-002 [data-peta-feature-presence]")?.innerText==="Sedang dicek" && !document.querySelector("#peta-graph-node-F-001 [data-peta-feature-presence]")')
    b.expect('!!document.querySelector("#peta-graph-node-F-001 [data-peta-feature-presence]")')
    b.card('F-001')
    a.expect('document.querySelector("aside [data-peta-feature-presence]")?.innerText==="Sedang dicek di 1 tab lain" && !document.querySelector("#peta-graph-node-F-002 [data-peta-feature-presence]")')
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        (Path(os.environ['PETA_QA_SCREENSHOTS'])/'peta-feature-presence.png').write_bytes(base64.b64decode(a.c('Page.captureScreenshot',format='png')['data']))
    b.c('Emulation.setDeviceMetricsOverride',width=390,height=800,deviceScaleFactor=1,mobile=True)
    b.expect('Array.from(document.querySelectorAll("[data-peta-feature-presence]")).some(e=>e.innerText==="Sedang dicek di 1 tab lain" && e.getClientRects().length)')
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        (Path(os.environ['PETA_QA_SCREENSHOTS'])/'peta-feature-presence-mobile.png').write_bytes(base64.b64decode(b.c('Page.captureScreenshot',format='png')['data']))
    b.click('main button','Kembali ke daftar')
    a.expect('!document.querySelector("[data-peta-feature-presence]")')
    b.c('Emulation.setDeviceMetricsOverride',width=1440,height=850,deviceScaleFactor=1,mobile=False)
    assert client.get(id)==before
    if os.environ.get('PETA_QA_SCREENSHOTS'):
        (Path(os.environ['PETA_QA_SCREENSHOTS'])/'peta-collaboration.png').write_bytes(base64.b64decode(a.c('Page.captureScreenshot',format='png')['data']))
    # Force the second tab to use the same original version, then verify its 409 retries on a fresh base.
    for tab in (a,b): tab.c('Network.setBlockedURLs',urls=['*?live=1'])
    a.card('F-001'); b.card('F-003')
    count=len(b.puts)
    a.click('aside button','Lulus')
    wait(lambda:client.get(id)['version']==before['version']+1)
    b.click('aside button','Terblokir')
    wait(lambda:client.get(id)['version']==before['version']+2)
    b.expect('document.querySelector("select[aria-label=Proyek]:enabled")!==null')
    assert len(b.puts)==count+2,b.puts[count:]
    stored=client.get(id)['state']; assert [(r['featureId'],r['status']) for r in stored['results'][-2:]]==[('F-001','Lulus'),('F-003','Terblokir')]
    for tab in (a,b): tab.c('Network.setBlockedURLs',urls=[])
    a.expect('document.getElementById("peta-graph-node-F-003").getAttribute("aria-label").includes("Terblokir")')
    b.expect('document.getElementById("peta-graph-node-F-001").getAttribute("aria-label").includes("Lulus")')
    client.approve(id,draft)
    for tab in (a,b): tab.expect('document.body.innerText.includes("Draf tidak basi setelah hasil tes")')
    baseline=client.get(id)['version']
    for tab in (a,b): tab.c('Network.setBlockedURLs',urls=['*?live=1']); tab.card('F-001')
    a.click('aside button','Terblokir');wait(lambda:client.get(id)['version']==baseline+1)
    b.click('aside button','Gagal'); b.click('textarea[aria-label="Catatan Gagal"]'); b.c('Input.insertText',text='Catatan lokal jangan hilang'); b.click('aside button','Catat Gagal')
    b.expect('document.querySelector("[role=alert]")?.innerText.includes("Catatan lokal jangan hilang") && document.querySelector("[role=alert]")?.innerText.includes("Tersimpan — Terblokir")')
    assert client.get(id)['version']==baseline+1
    b.click('[role=alert] button','Buang perubahan lokal dan buka versi tersimpan')
    for tab in (a,b): tab.c('Network.setBlockedURLs',urls=[])
    a.expect('!!document.querySelector("[data-peta-presence]")'); b.navigate(base,other_id)
    a.expect('!document.querySelector("[data-peta-presence]") && !document.querySelector("[data-peta-cursor]")')
    b.expect('!document.querySelector("[data-peta-presence]") && !document.querySelector("[data-peta-cursor]")')
    assert not a.errors and not b.errors
    print('Two Chromium tabs with the same owner login: independent cursors, project isolation, automatic refresh, safe concurrent results, same-feature note retained, result-only changes preserve MCP draft.',flush=True)

if __name__ == '__main__':
    with tempfile.TemporaryDirectory(dir=tmp,prefix='peta-connect-isolated-') as td,contextlib.ExitStack() as stack:
        d=Path(td);port, log=fixture(d,stack); client=Client(port);client.login()
        for width in (1440,390):
            id=client.create(f'Fixture {width}'); profile=d/f'chrome-{width}'
            proc=sp.Popen([str(chrome),'--no-sandbox','--disable-gpu','--remote-debugging-port=0',f'--user-data-dir={profile}','about:blank'],stdout=sp.DEVNULL,stderr=sp.DEVNULL)
            try:
                active=profile/'DevToolsActivePort';wait(active.exists); cp=active.read_text().splitlines()[0]
                tab=json.load(urlopen(f'http://127.0.0.1:{cp}/json/list',timeout=5))[0]
                with connect(tab['webSocketDebuggerUrl'],max_size=4*1024**2) as ws: verification(Browser(ws,width),client,id,width)
                if width==1440:
                    first=client.create('Collaboration A'); second=client.create('Collaboration B')
                    client.http(f'/api/projects/{first}?live=1','POST',dict(tab='a'*32,cursor=None),auth=False,status=401)
                    tab2=json.load(urlopen(Request(f'http://127.0.0.1:{cp}/json/new?about:blank',method='PUT'),timeout=5))
                    with connect(tab['webSocketDebuggerUrl'],max_size=4*1024**2) as ws1, connect(tab2['webSocketDebuggerUrl'],max_size=4*1024**2) as ws2:
                        verify_collaboration(Browser(ws1,1440),Browser(ws2,1440),client,first,second)
            except Exception:
                log.seek(0);print(log.read()[-2200:],file=sys.stderr);raise
            finally: stop(proc)
