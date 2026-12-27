import requests,os,time,subprocess,pathlib,json,io,zipfile,socket
from playwright.sync_api import sync_playwright
from urllib.parse import urlencode,quote
root='http://127.0.0.1:18080'
web='http://127.0.0.1:18081'
proxy='http://127.0.0.1:18082'
def login(name,site=root):
 a=requests.Session()
 a.headers['X-Kinoko']='1'
 r=a.post(site+'/_k/login',json={'name':name,'pass':'exampleOnly!'})
 assert r.ok,(name,r.text)
 return a
def run():
 for n in range(60):
  try:
   if requests.get(root).ok:break
  except Exception: pass
  time.sleep(.2)
 assert 'login.js' in requests.get(root).text
 assert requests.get(root+'/_k/list').status_code==401
 assert requests.get(root,headers={'Host':'other.com'}).status_code==403
 assert requests.post(root+'/_k/login',json={}).status_code==403
 y=login('Yuki')
 r=y.post(root+'/_k/upload?name=hello.txt',data='hi')
 assert r.status_code==200,(r.status_code,r.text)
 assert y.post(root+'/_k/upload?name=hello.txt',data='no').status_code==409
 assert y.post(root+'/_k/delete?p=hello.txt').status_code==403
 assert y.get(root+'/_k/download?p=hello.txt').status_code==403
 assert y.post(root+'/_k/mkdir?name=abc').ok
 assert y.post(root+'/_k/mkdir?name=xyz',headers={'Origin':'https://test.invalid'}).status_code==403
 assert y.get(root+'/_k/list?p=../').status_code==400
 assert y.get(root+'/_k/list?p=%2E%2E%2F').status_code==400
 assert y.get(root+'/_k/view?p=hello.txt').status_code==415
 assert y.get(root+'/_k/view?p=clip.mp4',headers={'Range':'bytes=4-8'}).content==b'45678'
 assert y.get(root+'/_k/view?p=clip.mp4',headers={'Range':'bytes=-3'}).content==b'789'
 assert y.get(root+'/_k/view?p=clip.mp4',headers={'Range':'bytes=21-'}).status_code==416
 assert y.get(root+'/_k/view?p=clip.mp4',headers={'Range':'bytes=4-'}).status_code==206
 drop=login('Drop')
 assert drop.get(root+'/_k/list').status_code==403
 assert requests.get(root+'/_k/cover?p=Kinoko.png').status_code==401
 assert drop.get(root+'/_k/cover?p=Kinoko.png').status_code==403
 assert y.get(root+'/_k/cover?p=hello.txt').status_code==415
 assert y.get(root+'/_k/cover?p=../Kinoko.png').status_code==400
 assert y.get(root+'/_k/view?p=Kinoko%20Cloud.apk').status_code==415
 assert y.get(root+'/_k/download?p=Kinoko%20Cloud.apk').status_code==403
 for name,ft in [('Kinoko.png','jpeg'),('Kinoko Cloud.apk','png'),('Forest Walk.mp4','jpeg')]:
  cover=y.get(root+'/_k/cover',params={'p':name})
  assert cover.status_code==200 and cover.headers['Content-Type']=='image/'+ft and len(cover.content)>200,(name,cover.status_code,cover.headers)
 print('PASS image, video, APK raster and cover permission tests')
 x=login('Limited');assert x.get(root+'/_k/list').json()==[]
 assert x.get(root+'/_k/view?p=../clip.mp4').status_code==400
 assert x.get(root+'/_k/cover?p=Kinoko.png').status_code==404
 a=login('Owner')
 def post(op,**kw):
  r=a.post(root+'/_k/'+op,params=kw,data=b'')
  assert r.ok,(r.text,op)
 ref=a.post(root+'/_k/begin',params={'name':'parts.dat','size':10}).text
 part=root+'/_k/part?ref='+ref+'&bytes=5&offset='
 assert y.post(part+'0',data=b'wrong').status_code==404
 assert a.post(part+'0',data=b'hello').ok
 assert 'parts.dat' not in a.get(root+'/_k/list').text
 assert a.post(part+'5',data=b'world').ok
 assert a.get(root+'/_k/download?p=parts.dat').content==b'helloworld'
 post('rename',p='hello.txt',name='hello2.txt')
 post('move',p='hello2.txt',to='abc')
 post('copy',p='abc/hello2.txt',to='Photos')
 assert a.get(root+'/_k/download?p=Photos/hello2.txt').content==b'hi'
 z=a.get(root+'/_k/zip',params={'files':'["Photos","clip.mp4"]'})
 assert zipfile.ZipFile(io.BytesIO(z.content)).read('Photos/hello2.txt')==b'hi'
 post('delete',p='Photos/hello2.txt')
 assert a.get(root+'/_k/list?p=.kinoko-trash').status_code==400
 post('restore',name='hello2.txt')
 post('delete',p='hello2.txt')
 post('purge',name='hello2.txt')
 assert a.get(root+'/_k/trash').json()==[]
 assert 'login.js' in a.get(web).text
 w=login('Reader',web)
 assert w.get(web).text=='Manga Web Test'
 assert w.get(web+'/clip.mp4').status_code==404
 assert w.post(web+'/_k/upload?name=a').status_code==405
 assert w.get(web+'/%2e%2e/').status_code==400
 assert 'Kinoko' in login('Owner',proxy).get(proxy+'/admin.html').text
 post('delete',p='clip.mp4')
 post('delete',p='abc')
 post('delete',p='parts.dat')
 assert a.post(root+'/_k/logout').ok
 assert a.get(root+'/_k/list').status_code==401
 print("PASS authentication, scopes, multi-port, ranges, file operations, zip, website, proxy",flush=True)
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
  pg=b.new_page(viewport={'width':1200,'height':810});pg.set_default_timeout(8000)
  issues=[]
  def fill(q,s):pg.locator(q).evaluate("(el,val)=>{el.value=val; el.dispatchEvent(new Event('input',{bubbles:true}))}",s)
  def settled(path,**options):
   pg.evaluate("document.fonts.ready")
   pg.wait_for_timeout(350)
   pg.screenshot(path=path,**options)
  pg.on('pageerror' ,lambda e: (print('PAGE ERROR',e),issues.append(str(e))))
  pg.on('response',lambda r:print('web',r.status,r.url,flush=True))
  pg.on('console',lambda c: print(c.text[:250]) if c.type=='error' else None)
  pg.goto(root);settled('out/login.png')
  assert '18080' in pg.locator('#portLabel').inner_text()
  def viewport(w,h):
   pg.set_viewport_size({'width':w,'height':h})
   pg.wait_for_timeout(185)
   assert pg.evaluate('document.body.scrollWidth<=innerWidth'),(pg.url,w,h)
  fill('#username','rotate')
  for w,h in [(1166,632),(768,1024),(650,360),(412,840),(1200,810)]:
   viewport(w,h)
   assert pg.locator('#username').input_value()=='rotate'
   assert pg.locator('.story').is_visible()==(w>=620)
   if w==650:assert pg.locator('#submit').bounding_box()['y']+pg.locator('#submit').bounding_box()['height']<=360
   if w==650 or w==768:settled('out/login-%d.png'%w)
  fill('#username','Yuki');fill('#pwd','wrong-example')
  pg.click('#eye');pg.click('#submit')
  pg.locator('#error').get_by_text('ตรวจสิทธิ์เข้าสู่ระบบ',exact=False).wait_for()
  assert pg.locator('#pwd').get_attribute('type')=='password'
  assert pg.locator('#pwd').input_value()==''
  assert '18080' in pg.locator('#error').inner_text()
  fill('#pwd','exampleOnly!')
  pg.click('#submit');pg.wait_for_selector('.tile')
  for _ in range(80):
   if pg.evaluate("document.querySelectorAll('img.cover').length===4&&[...document.querySelectorAll('img.cover')].every(img=>img.naturalWidth>0)"):break
   pg.wait_for_timeout(180)
  else:raise AssertionError('Missing cover')
  settled('out/cloud.png')
  pg.locator('.tile.image .file').first.click()
  pg.wait_for_selector('#box.docked[open]')
  for _ in range(60):
   if pg.evaluate("document.querySelector('#box img')?.naturalWidth>0"):break
   pg.wait_for_timeout(100)
  else:raise AssertionError('preview not loaded')
  settled('out/docked.png')
  name=pg.locator('#box .previewHead b')
  firstName=name.inner_text()
  assert firstName in pg.locator('.file[aria-current=true]').inner_text()
  assert not pg.locator('dialog a').count()
  pg.click('[data-act=next]');assert name.inner_text()!=firstName
  pg.keyboard.press('ArrowLeft');assert name.inner_text()==firstName
  pg.click('[data-act=expand]');assert pg.evaluate("box.matches(':modal')")
  pg.click('[data-act=collapse]');pg.wait_for_selector('#box.docked[open]')
  viewport(790,1024)
  assert pg.evaluate("box.open&&box.matches(':modal')") and name.inner_text()==firstName
  viewport(1166,632)
  pg.wait_for_selector('#box.docked[open]')
  assert name.inner_text()==firstName
  pg.keyboard.press('Escape');pg.wait_for_selector('dialog',state='hidden')
  assert not pg.locator('.file[aria-current=true]').count()
  for w,h in [(620,380),(768,1024),(960,580),(1024,700),(1166,632),(1440,900)]:
   viewport(w,h)
   assert pg.locator('#app .hero [data-act=upload]').is_visible()
   if w in (620,768,960):settled('out/cloud-%d.png'%w)
  print("PASS large-screen login, toolbar, side preview, file navigation, fullscreen and rotation")

  pg.set_viewport_size({'width':412,'height':904})
  settled('out/cloud-mobile.png',full_page=True)
  assert pg.evaluate('document.body.scrollWidth<=innerWidth')
  pg.evaluate("() => {window.listCounter=0;const fetchReal=window.fetch;window.fetch=(arg,...rest)=>{if(String(arg).includes('/_k/list?'))window.listCounter++;return fetchReal(arg,...rest)}}")
  pg.evaluate("() => {window.oldImg=document.querySelector('.apk img')}")
  pg.click('[data-act=apk]')
  assert pg.evaluate("window.oldImg===document.querySelector('.apk img')")
  assert pg.locator('.tile.video').is_hidden()
  pg.fill('#query','nothing-matches-123')
  assert pg.locator('#emptyResults').is_visible()
  pg.fill('#query','')
  assert pg.locator('#emptyResults').is_hidden()
  assert pg.evaluate('window.listCounter')==0
  pg.locator('.tile.apk .file').click()
  pg.locator('dialog .appicon img').wait_for()
  assert not pg.locator('dialog a').count()
  pg.click('[data-act=close]')
  pg.click('[data-act=video]');pg.locator('.tile.video .file').click()
  assert 'cover' in pg.locator('dialog video').get_attribute('poster')
  pg.click('[data-act=close]')
  pg.click('[data-act=all]');pg.click('[data-act=layout]')
  pg.locator('.list .apk img').wait_for()
  pg.set_viewport_size({'width':1200,'height':810})
  pg.locator('.tile input').first.check();assert not pg.locator('[data-act=delete]').count()
  pg.locator('#pick').set_input_files({'name':'หน้าปก 01.txt','mimeType':'text/plain','buffer':b'OK'})
  pg.get_by_text('หน้าปก 01.txt',exact=True).wait_for()
  pg.click('[data-act=logout]');pg.wait_for_selector('#username')
  pg.set_viewport_size({'width':393,'height':840})
  pg.add_init_script("""let cfg={profiles:[{id:'main',name:'Enchanted Forest'}],users:[],ports:[]};
  window.fixture={installed:true,items:[
    {key:'lan:wlan0',name:'wlan0',kind:'lan',family:4,ip:'192.168.1.42'},
    {key:'lo4',name:'lo',kind:'local',family:4,ip:'127.0.0.1'},
    {key:'lo6',name:'lo',kind:'local',family:6,ip:'::1'},
    {key:'ts4',name:'tun0',kind:'tail',family:4,ip:'100.64.0.23'},
    {key:'ts6',name:'tun0',kind:'tail',family:6,ip:'fd7a:115c:a1e0::23'}]};
  window.Device={networks:()=>JSON.stringify(window.fixture),copy:t=>window.copied=t,load:()=>JSON.stringify(cfg),status:()=>JSON.stringify({running:{},logs:[]}),save:s=>{cfg=JSON.parse(s);setTimeout(()=>saved(''),5)},storage:()=>'90000000000,256000000000',folder:()=>picked('a','Read Manga Web'),ip:()=>''}""")
  pg.goto('http://127.0.0.1:18888/admin.html');pg.locator('nav').wait_for()
  pg.evaluate('document.fonts.ready')
  settled('out/home.png')
  pg.get_by_text('ดู IP',exact=True).click()
  assert pg.locator('#netInterface').input_value()=='tun0'
  pg.locator('#ip6').click()
  pg.get_by_text('fd7a:115c:a1e0::23',exact=True).wait_for()
  pg.locator('#inspector .ipblock .square').first.click()
  assert pg.evaluate('window.copied')=='fd7a:115c:a1e0::23'
  pg.locator('#netInterface').select_option('wlan0')
  pg.get_by_text('192.168.1.42',exact=True).last.wait_for()
  assert pg.locator('#ip6').is_disabled()
  pg.evaluate("box.close()")
  pg.get_by_text('สร้างพอร์ต',exact=True).click();pg.select_option('#type','web');fill('#port','1818');fill('#pn','Manga Web')
  pg.get_by_text('เลือก',exact=True).click();settled('out/port.png')
  viewport(1166,632)
  settled('out/wide-editor.png')
  sheet=pg.locator('#box.editor').bounding_box()
  assert sheet['x']>350 and sheet['x']+sheet['width']>1100,sheet
  viewport(393,840)
  assert pg.locator('#pn').input_value()=='Manga Web' and pg.locator('#port').input_value()=='1818'
  pg.get_by_text('เฉพาะ Tailscale',exact=True).click()
  assert pg.locator('[data-route=ts4]').is_checked() and pg.locator('[data-route=ts6]').is_checked()
  assert not pg.locator('[data-route=lo4]').is_checked()
  assert not pg.locator('#tunnel').is_checked()
  pg.evaluate("document.querySelector('#routeEditor').scrollIntoView({block:'center'})")
  settled('out/interfaces.png')
  pg.get_by_text('บันทึกการตั้งค่า').click();pg.locator('dialog').wait_for(state='hidden')
  assert pg.evaluate('JSON.parse(Device.load()).ports[0].routes')==['ts4','ts6']
  pg.locator('nav button').nth(1).click();pg.evaluate("document.querySelector('#toast').textContent=''");settled('out/ports.png');pg.locator('main .item b').first.wait_for()
  assert 'Manga Web' in pg.locator('main .item b').first.inner_text()
  pg.locator('nav button').nth(1).click()
  pg.get_by_text('เพิ่มพอร์ต',exact=True).click()
  pg.select_option('#type','cloud');fill('#pn','My Cloud');fill('#port','8080')
  pg.get_by_text('เลือก',exact=True).click()
  pg.evaluate("picked('b','My Cloud')")
  pg.get_by_text('บันทึกการตั้งค่า').click();pg.locator('dialog').wait_for(state='hidden')
  pg.locator('nav button').nth(2).click();pg.get_by_text('เพิ่มผู้ใช้').first.click();fill('#uname','Haruka');fill('#pwd','exampleOnly!')
  assert pg.locator('#enabledUser').is_checked()
  fill('#repeatPwd','differentExample!')
  pg.get_by_text('บันทึกสิทธิ์').click()
  pg.get_by_text('รหัสผ่านทั้งสองช่องไม่ตรงกัน').wait_for()
  fill('#repeatPwd','exampleOnly!')
  pg.locator('dialog .panel > .switch i').last.click()
  pg.get_by_text('รับไฟล์',exact=True).click()
  pg.get_by_text('บันทึกสิทธิ์').click();pg.locator('dialog').wait_for(state='hidden')
  pg.get_by_text('Haruka').wait_for();pg.evaluate("document.querySelector('#toast').textContent=''");settled('out/users.png')
  assert pg.evaluate('Object.values(JSON.parse(Device.load()).users[0].grants)[0].r')=='u'
  assert 'ไม่มีสิทธิ์พอร์ต 1818' in pg.locator('#access0').inner_text()
  pg.select_option('#accessPort',index=1)
  assert 'มีสิทธิ์พอร์ต 8080' in pg.locator('#access0').inner_text()
  pg.evaluate("""() => {
    const oldStatus=Device.status;
    const key=cfg.ports[1].id;
    window.restoreStatus=oldStatus;
    Device.status=()=>JSON.stringify({running:{[key]:{loginIssue:"บัญชีไม่มีสิทธิ์พอร์ตนี้",since:1,users:0,up:0,down:0,endpoints:[],waiting:[]}},logs:[]});
    refresh()
  }""")
  assert 'บัญชีไม่มีสิทธิ์พอร์ตนี้' in pg.locator('#accessIssue').inner_text()
  pg.evaluate('Device.status=window.restoreStatus;refresh()')
  assert pg.locator('#accessIssue').is_hidden()
  pg.get_by_text('แก้ไข',exact=True).click()
  assert pg.locator('#pwd').input_value()==''
  assert pg.locator('dialog .panel > .switch input').first.is_checked()
  pg.locator('dialog .panel > .switch i').last.click()
  pg.get_by_text('บันทึกสิทธิ์').click();pg.locator('dialog').wait_for(state='hidden')
  pg.select_option('#accessPort',index=0)
  assert pg.locator('#access0').inner_text()=='มีสิทธิ์พอร์ต 1818'
  assert pg.evaluate("cfg.users[0].disabled===false && Object.keys(cfg.users[0].grants).length===2")
  print('PASS browser login error, password masking, repeat field, account status and port grant repair')
  pg.locator('nav button').last.click();pg.get_by_text('ใบอนุญาต').click();pg.get_by_text('Apache License',exact=False).first.wait_for()
  pg.evaluate('box.close()')
  settled('out/settings.png',full_page=True)
  pg.evaluate('''() => {const key=cfg.ports[0].id;const ports={[key]:{port:1818,users:1,since:355,up:120,down:60,link:"",msg:"",endpoints:fixture.items.slice(3).map(x=>({...x,url:"http://"+(x.family===6?'['+x.ip+']':x.ip)+':1818'})),waiting:[]}}; Device.status=()=>JSON.stringify({running:ports,logs:[]});refresh();go(0);}''')
  pg.wait_for_timeout(350)
  pg.evaluate('window.scrollTo(0,0)')
  pg.get_by_text('ดู IP',exact=True).click()
  pg.locator('#netInterface').select_option('tun0')
  pg.locator('#ip4').click()
  pg.locator('#inspector .url').wait_for()
  settled('out/ip.png')
  pg.locator('#ip6').click()
  assert '[fd7a:115c:a1e0::23]:1818' in pg.locator('#inspector .url').inner_text()
  pg.evaluate('box.close()')
  pg.evaluate('window.scrollTo(0,0)')
  settled('out/active.png')
  pg.get_by_text('ดู IP',exact=True).click()
  pg.locator('#ip4').click()
  pg.get_by_label('คัดลอกลิงก์',exact=True).last.click()
  assert pg.evaluate("window.copied") == 'http://100.64.0.23:1818'
  pg.locator('#inspector [aria-label="แสดงคิวอาร์โค้ด"]').click()
  pg.locator("dialog img").wait_for()
  pg.evaluate("box.close();document.querySelector('#toast').textContent=''")
  pg.set_viewport_size({'width':1152,'height':860})
  pg.evaluate('window.scrollTo(0,0)')
  settled('out/tablet.png',full_page=True)
  for width in (620,740,800,960,1166):
   viewport(width,400 if width<760 else 632)
   for tab in range(4):
    pg.evaluate('go('+str(tab)+')')
    pg.wait_for_timeout(100)
    assert pg.evaluate('document.body.scrollWidth<=innerWidth'),(width,tab)
    if width==1166 or (width==620 and tab==0):settled('out/landscape-%d-%d.png'%(width,tab))
  print("PASS editor state on rotation and 20 landscape admin viewport checks")
  for width in (360,412,768,1024,1280):
   pg.set_viewport_size({'width':width,'height':860})
   for tab in range(4):
    pg.evaluate('go('+str(tab)+')')
    assert pg.evaluate('document.body.scrollWidth<=innerWidth'),(width,tab)
  pg.set_viewport_size({'width':393,'height':840})
  pg.evaluate("go(0);window.navBefore=document.querySelector('#rail')")
  pg.wait_for_timeout(380)
  pg.evaluate('go(1)')
  assert pg.evaluate("navBefore===document.querySelector('#rail') && document.querySelector('.pad').hasAttribute('data-enter')")
  pg.wait_for_timeout(315)
  assert pg.evaluate("window.scrollY===0 && window.scrollX===0")
  assert pg.evaluate("document.querySelector('[aria-current=page]').textContent.includes('พอร์ต')")
  pg.evaluate("""() => {
    const current=JSON.parse(Device.status()); current.completed=1;
    Device.status=()=>JSON.stringify(current);
    Device.action=(a,id)=>{
     window.ops=(window.ops||0)+1;current.busy=true;
     setTimeout(()=>{current.completed++;current.busy=false;if(a==='portOff') delete current.running[id];else current.logs=['⚠ ทดลองเปิดไม่สำเร็จ'];},265);
    };
    refresh();document.querySelector('[data-port]').click();
  }""")
  assert pg.locator('[data-port]').first.is_disabled()
  assert not pg.locator('[data-port]').first.is_checked()
  pg.wait_for_function("!pending")
  assert not pg.locator('[data-port]').first.is_checked()
  pg.evaluate("document.querySelector('[data-port]').click();document.querySelector('[data-port]').click()")
  assert pg.locator('[data-port]').first.is_checked()
  pg.wait_for_function("!pending")
  assert pg.evaluate("window.ops===2") and not pg.locator('[data-port]').first.is_checked()
  pg.evaluate("go(3);document.getElementById('reduce').click();go(0)")
  assert pg.evaluate("Motion.reduced()&&!document.querySelector('.pad').hasAttribute('data-enter')")
  pg.evaluate("Motion.prefer(false)")
  pg.emulate_media(reduced_motion="reduce")
  pg.evaluate("go(3);inspectNet('tail')")
  assert pg.evaluate("Motion.reduced() && getComputedStyle(box).animationName==='none' && getComputedStyle(document.getElementById('rail'),'::before').transitionDuration==='0s'")
  pg.evaluate("box.close();go(0)")
  pg.emulate_media(reduced_motion="no-preference")
  pg.wait_for_timeout(250)
  pg.evaluate("inspectNet('tail');box.close();inspectNet('lan')")
  pg.wait_for_timeout(340)
  assert pg.evaluate("box.open&&document.querySelector('#netInterface').value==='wlan0'")
  pg.evaluate("box.close()")
  print("PASS press state, duplicate taps, service error rollback, preferences, modal reopen and cached cloud filters")
  pg.evaluate('fixture.items=fixture.items.filter(x=>x.kind!=="tail");refresh();go(0)')
  assert 'ยังไม่พบ IP' in pg.locator('.netcard').inner_text()
  pg.evaluate("fixture.items.push({key:'candidate:tun9:100.80.7.4',name:'tun9',kind:'maybe',family:4,ip:'100.80.7.4'});refresh()")
  assert 'รอยืนยัน IP' in pg.locator('.netcard').inner_text()
  pg.locator(".netline").first.click()
  assert pg.locator('#netInterface').input_value()=='tun9'
  assert pg.locator('#ip6').is_disabled()
  assert 'อาจเป็น Tailscale' in pg.locator('#inspector').inner_text()
  pg.evaluate("box.close();editPort()")
  pg.get_by_text('เฉพาะ Tailscale',exact=True).click()
  assert not pg.locator('[data-route^=candidate]').is_checked()
  assert 'ยังยืนยัน' in pg.locator('#routeEditor').inner_text()
  pg.evaluate("box.close()")
  print('PASS network picker, IPv6 copy, Tailscale-only save, QR link display and 20 viewport checks')
  assert not issues,issues
  print('PASS Chromium login/cloud/upload/logout and admin with simulated Device bridge',flush=True)
  b.close()
if __name__=='__main__':
 server=subprocess.Popen(['java','-cp','out/tests:../sdk/json.jar','app.oshi.kinoko.Local'])
 files=subprocess.Popen(['python','-m','http.server','18888','-b','127.0.0.1','-d','assets'],stderr=subprocess.DEVNULL)
 try:run()
 finally:server.terminate();files.terminate()
