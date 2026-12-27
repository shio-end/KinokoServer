# Kinoko Desktop 1.5.0

รุ่นทดลองสำหรับ Windows และ Linux บนเครื่อง x86-64 เปิดหน้าควบคุมภาษาไทยในเบราว์เซอร์ ใช้โปรแกรมเดียวได้โดยไม่ต้องติดตั้ง Java หรือ Android SDK

## เปิดโปรแกรม

- **Windows 64 บิต** เปิด [Kinoko-Desktop-1.5.0-windows-x64.exe](https://github.com/shio-end/KinokoServer/raw/refs/heads/main/downloads/Kinoko-Desktop-1.5.0-windows-x64.exe) ไฟล์นี้ยังไม่มีลายเซ็นดิจิทัลของผู้เผยแพร่
- **Linux x86-64** แตกไฟล์ [Kinoko-Desktop-1.5.0-linux-x64.tar.gz](https://github.com/shio-end/KinokoServer/raw/refs/heads/main/downloads/Kinoko-Desktop-1.5.0-linux-x64.tar.gz) จากนั้นเปิดเทอร์มินัลในโฟลเดอร์ที่มี `kinoko` แล้วรัน `./kinoko`

ตรวจสอบ SHA-256 ได้จาก [ไฟล์ผลรวม](https://github.com/shio-end/KinokoServer/blob/main/downloads/Kinoko-Desktop-1.5.0-SHA256SUMS.txt) โดยใช้ `Get-FileHash` ใน PowerShell หรือ `sha256sum` บน Linux

**เก็บลิงก์หน้าควบคุมไว้เป็นส่วนตัว** โปรแกรมเปิดเบราว์เซอร์ด้วยลิงก์เฉพาะรอบการทำงานบน 127.0.0.1 ถ้าเบราว์เซอร์ไม่เปิด ให้คัดลอกลิงก์จากหน้าต่างโปรแกรมไปเปิดในเครื่องเดียวกัน ห้ามส่งลิงก์ที่มี `/#` ให้ผู้รับไฟล์ เปิดหน้าต่างโปรแกรมค้างไว้ระหว่างแชร์

## หน้าควบคุมสำหรับจอคอม

- **ภาพรวม** เลือกโปรไฟล์จากชื่อบนภาพน้องเห็ด เปิดหรือหยุดพอร์ตในโปรไฟล์ และดูปริมาณรับส่งข้อมูลด้วยกราฟ 60 วินาที
- **พอร์ต** ค้นหาด้วยชื่อ หมายเลข หรือพาธ กรองสถานะ แล้วกดหัวตารางเพื่อเรียงชื่อหรือหมายเลข เลือกแถวเพื่อดูโฟลเดอร์ เครือข่าย ลิงก์และ QR ของพอร์ตที่เปิดอยู่
- **ผู้ใช้** เลือกบริการจากเมนูเหนือรายชื่อ แล้วเลือกบัญชีเพื่อดูสิทธิ์ในพอร์ตนั้น ก่อนบันทึกการเปลี่ยนแปลงให้หยุดทุกพอร์ต
- **ตั้งค่า** ดูสถานะเครือข่ายและบันทึกการทำงาน ลดการเคลื่อนไหว หรือปิดโปรแกรม

กด **Ctrl+K** หรือคลิก **ค้นหา** ที่แถบด้านบน พิมพ์ชื่อผู้ใช้ ชื่อบริการ หรือเลขพอร์ต เช่น `1818` ใช้ปุ่มลูกศรขึ้นลงเพื่อเลือก กด **Enter** เพื่อเปิด หรือ **Esc** เพื่อปิด

หากอัปเดตจาก Desktop 1.4.0 ให้ปิดโปรแกรมรุ่นเดิม แล้วเปิดรุ่นใหม่ด้วยบัญชีระบบและโฟลเดอร์การตั้งค่าเดิม โปรแกรมจะอ่านโปรไฟล์ พอร์ต และบัญชีเดิม ให้กดเริ่มโปรไฟล์อีกครั้งเมื่อต้องการแชร์

## เริ่มแชร์

1. เลือก **สร้างพอร์ต** เลือกโหมดและหมายเลขพอร์ต เช่น Cloud Storage ที่ 8080 หรือ Web Hosting ที่ 1818
2. คลิก **เลือก** เพื่อเลือกโฟลเดอร์ หรือพิมพ์พาธเต็มแล้วกด **ไป** ตัวอย่างเช่น `D:\Manga` หรือ `/home/user/Comics` ใช้โฟลเดอร์เฉพาะสำหรับแชร์ แยกโฟลเดอร์เว็บออกจากคลาวด์ หลีกเลี่ยงไฟล์ตั้งค่าและไฟล์ส่วนตัว
3. ค่าเริ่มต้นเปิดให้ใช้ในเครื่องเท่านั้น หากต้องการใช้ผ่าน LAN หรือ Tailscale ให้เลือกที่อยู่ที่ต้องการก่อนบันทึก ตรวจสอบ IP กับ Tailscale ที่ทำงานอยู่บนเครื่อง หากไม่พบ IP พอร์ตจะรอเครือข่ายที่เลือก
4. เลือก **ผู้ใช้ → เพิ่มผู้ใช้** ตั้งรหัสผ่านอย่างน้อย 10 ตัวอักษร เปิดสวิตช์ของพอร์ตนั้นและกำหนดสิทธิ์ บัญชีและโฟลเดอร์แยกจาก Android
5. กด **เริ่มโปรไฟล์** แล้วคลิกแถวพอร์ตเพื่อเลือกลิงก์ที่จะแชร์ ที่อยู่ 127.0.0.1 ใช้ได้เฉพาะเครื่องที่เปิดโปรแกรม การเชื่อมต่อ HTTP บน LAN ไม่มีการเข้ารหัสในตัว ควรใช้กับเครือข่ายที่ไว้ใจได้
6. ปิดโปรแกรมด้วย **ตั้งค่า → หยุดทุกพอร์ตและออกจากโปรแกรม** หรือกด Ctrl+C ในหน้าต่างโปรแกรม การปิดแท็บเบราว์เซอร์เพียงอย่างเดียวยังเปิดพอร์ตทิ้งไว้

## ขอบเขตการใช้งาน

- Cloud Storage รองรับภาพ วิดีโอ ไฟล์ APK ที่มีไอคอนแบบรูปภาพ อัปโหลด ดาวน์โหลด ZIP ย้าย คัดลอกไฟล์ เปลี่ยนชื่อ ถังขยะ และการจำกัดสิทธิ์ตามบัญชีกับโฟลเดอร์ย่อย การเล่นวิดีโอขึ้นกับรูปแบบที่เบราว์เซอร์รองรับ การอนุญาตให้ดูไฟล์สื่อทำให้เบราว์เซอร์ได้รับข้อมูลไฟล์นั้น
- Web Hosting ให้บริการไฟล์เว็บแบบสแตติก กำหนดไฟล์เริ่มต้นได้ เช่น `index.html` สำหรับเว็บอ่านมังงะที่มีอยู่แล้ว
- HTTP Forward ใช้สำหรับเว็บ HTTP ที่เชื่อถือได้ในเครื่องเดียวกัน รองรับ GET, HEAD และ POST ไม่ส่งต่อคุกกี้หรือข้อมูลเข้าสู่ระบบ และไม่รองรับ WebSocket
- ใช้ Tailscale ที่ติดตั้งและเชื่อมต่ออยู่แล้ว หากต้องการลิงก์ชั่วคราว Cloudflare Quick Tunnel ให้ติดตั้ง `cloudflared` ใน PATH ก่อนเปิดโปรแกรม แล้วเปิดสวิตช์เฉพาะพอร์ตที่ต้องการ ลิงก์ดังกล่าวเข้าถึงจากอินเทอร์เน็ตและส่งข้อมูลผ่าน Cloudflare
- การติดตั้ง `ffmpeg` ใน PATH เป็นทางเลือกสำหรับสร้างปกคลิป หากสร้างปกไม่ได้หน้าเว็บจะลองแสดงเฟรมด้วยเบราว์เซอร์
- ข้อมูลตั้งค่าและตัวตรวจสอบรหัสผ่านเก็บใน `%APPDATA%\KinokoServer` บน Windows หรือ `$XDG_CONFIG_HOME/KinokoServer` บน Linux ซึ่งปกติอยู่ที่ `~/.config/KinokoServer` รันด้วยบัญชีผู้ใช้ปกติ ใช้ `-config-dir` เพื่อแยกชุดตั้งค่า หรือ `-no-browser` เพื่อแสดงลิงก์อย่างเดียว ทุกครั้งที่เปิดโปรแกรม พอร์ตแชร์จะเริ่มในสถานะปิด

## Build and tests

Run from the repository root on Linux with Go 1.25 or later. The app embeds the shared web resources in the executable. A normal `go build .` needs only the Go standard library. Release packaging uses Bash, GNU tar, ImageMagick 7 and rsrc v0.10.2. The script installs rsrc into the build directory if necessary.

```sh
go test ./...
go test -race ./desktop
./desktop/build.sh
CHROMIUM=/path/to/chromium python desktop/smoke.py out/desktop/Kinoko-Desktop-1.5.0/kinoko
```

The smoke test requires Python with requests and Playwright. It uses temporary accounts, local folders and loopback connections. The Linux build has been exercised with Chromium. The Windows executable was cross-compiled and its PE structure checked. Windows runtime, real Tailscale connections and live Cloudflare tunnels still need device testing.

The desktop binaries include the Go runtime. See [Go license](GO-LICENSE) and the icon and font notices in the application settings.
