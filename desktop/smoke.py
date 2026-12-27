"""End-to-end desktop smoke test with a temporary loopback-only server."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess, socket, tempfile, sys, base64
import requests

def free():
    with socket.socket() as s:
        s.bind(("127.0.0.1",0))
        return s.getsockname()[1]

def check(binary,temp):
    config=temp/"settings"
    folder=temp/"รูปภาพ"
    folder.mkdir()
    (folder/"Kinoko.png").write_bytes(Path("res/drawable-nodpi/icon.png").read_bytes())
    port=free()
    proc=subprocess.Popen([binary,"-no-browser","-config-dir",str(config)],stdout=subprocess.PIPE,text=True)
    try:
        proc.stdout.readline()
        proc.stdout.readline()
        admin=proc.stdout.readline().strip()
        assert admin.startswith("http://127.0.0.1:")
        assert requests.post(admin.split('#')[0]+'control/load',json={}).status_code==403
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
            pg=browser.new_page(viewport=dict(width=1240,height=790))
            pg.set_default_timeout(6000)
            errors=[]
            pg.on('pageerror',lambda e:errors.append(str(e)))
            pg.on("console",lambda m:print(m.text.split('#')[0][:90]) if m.type=="error" else None)
            pg.goto(admin)
            def click(t):
                pg.get_by_text(t,exact=True).first.click()
            def shot(name):
                pg.evaluate('document.fonts.ready')
                pg.wait_for_timeout(380)
                if os.getenv("CAPTURE"):
                    pg.screenshot(path="out/desktop-"+name+".png")
            try:
                pg.wait_for_selector('#rail')
                click("สร้างพอร์ต")
                pg.fill('#port',str(port))
                click("เลือก")
                pg.wait_for_selector('#directory button')
                pg.fill('#locationInput',str(folder))
                pg.press('#locationInput','Enter')
                pg.wait_for_selector('#useFolder:enabled')
                pg.click('#useFolder')
                click("บันทึกการตั้งค่า")
                pg.wait_for_selector("#box",state="hidden")
                pg.locator('nav button').nth(2).click()
                click("เพิ่มผู้ใช้")
                pg.fill('#uname','Yuki')
                pg.fill('#pwd','exampleOnly!')
                pg.fill('#repeatPwd','exampleOnly!')
                pg.locator('#box .panel > .switch i').first.click()
                click("ทั้งหมด")
                click("บันทึกสิทธิ์")
                pg.wait_for_selector('#box',state='hidden')
                pg.locator("nav button").first.click()
                click("เริ่มโปรไฟล์")
                pg.wait_for_selector(".urlrow button")
                shot("admin")
                pg.reload()
                pg.wait_for_selector(".urlrow button")
                pg.keyboard.press("Control+k")
                pg.fill("#commandTerm",str(port))
                pg.keyboard.press("Enter")
                pg.wait_for_selector("#insight .urlrow")
                pg.fill("#listQuery","no-results")
                assert pg.locator("#rows .deskBlank").is_visible()
                pg.fill("#listQuery","My Cloud")
                pg.select_option("#statusFilter","up")
                assert pg.locator("#rows tr[data-service]").count()==1
                pg.locator("#rail button").nth(2).click()
                assert pg.locator("#insight .permissionGrid .yes").count()==7
                pg.locator("#rail button").first.click()
                cloud=browser.new_page(viewport=dict(width=1280,height=810))
                cloud.set_default_timeout(5000)
                cloud.on("pageerror",lambda e:errors.append(str(e)))
                cloud.goto("http://127.0.0.1:"+str(port))
                cloud.fill("#username","Yuki")
                cloud.fill("#pwd","exampleOnly!")
                cloud.click("#submit")
                cloud.wait_for_selector(".tile.image")
                cloud.click(".tile.image .file")
                cloud.wait_for_selector("dialog.docked img")
                cloud.keyboard.press("Escape")
                cloud.set_input_files('#pick',{'name':'sample.txt','mimeType':'text/plain','buffer':b'kinoko'})
                cloud.get_by_text("sample.txt",exact=True).wait_for()
                assert (folder/"sample.txt").read_bytes()==b'kinoko'
                assert "exampleOnly!" not in (config/'config.json').read_text()
                click('หยุดโปรไฟล์')
                pg.wait_for_selector(".urlrow",state='hidden')
                pg.locator('nav button').last.click()
                pg.once("dialog",lambda d:d.accept())
                pg.click(".desktopExit")
                pg.wait_for_selector("#opening:visible")
                assert not errors,errors
            except Exception:
                print("Browser errors",errors[:3])
                print(pg.locator('body').inner_text()[:500])
                shot("failure")
                raise
            finally:
                browser.close()
        assert proc.wait(timeout=4)==0
        print("PASS desktop control panel, folder picker, users, start/stop, cloud login, preview, upload, shutdown")
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=5)

if __name__=="__main__":
    with tempfile.TemporaryDirectory() as tmp:
        check(str(Path(sys.argv[1]).resolve()),Path(tmp))
