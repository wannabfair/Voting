# ระบบนับคะแนนเสียงเลือกตั้ง (Google Sheets + GitHub Pages)

ระบบนับคะแนนเสียงแบบ Real-Time พร้อมขีดคะแนน (Tally Marks มัดกลุ่มละ 5 ขีด รองรับการแสดงผลระดับ 1,000+ คน) โดยใช้ **Google Sheets** เป็นฐานข้อมูล และนำหน้าเว็บ `index.html` ขึ้นโฮสต์ฟรีบน **GitHub Pages** ได้ทันที

---

## ขั้นตอนที่ 1: ตั้งค่า Google Sheet เป็นฐานข้อมูล (ใช้เวลา 2 นาที)

1. เปิด [Google Sheets](https://sheets.google.com) แล้วสร้างตารางใหม่ 1 ไฟล์ (ตั้งชื่อไฟล์ตามต้องการ)
2. ที่เมนูด้านบน คลิก **ส่วนขยาย (Extensions)** > **Apps Script**
3. ลบโค้ดเดิมในหน้าต่าง Apps Script ออกทั้งหมด แล้วคัดลอกโค้ดทั้งหมดจากไฟล์ [`google_apps_script.gs`](./google_apps_script.gs) ไปวางแทนที่ จากนั้นกดบันทึก (`Ctrl + S`)
4. กดปุ่มสีน้ำเงินมุมขวาบน **ทำให้ใช้งานได้ (Deploy)** > **การทำให้ใช้งานได้รายการใหม่ (New deployment)**
5. คลิกไอคอนรูปเฟือง ⚙️ ข้างคำว่าเลือกประเภท แล้วเลือก **เว็บแอป (Web app)**
6. ตั้งค่าดังนี้:
   - **ดำเนินการในฐานะ (Execute as):** `ฉัน (Me)`
   - **ผู้ที่มีสิทธิ์เข้าถึง (Who has access):** `ทุกคน (Anyone)` *(เพื่อให้หน้าเว็บดึงคะแนนไปแสดงให้คนทั่วไปดูได้ ส่วนการแก้คะแนนจะถูกล็อกด้วยรหัสผ่านในโค้ด)*
7. กด **ทำให้ใช้งานได้ (Deploy)**
   - หากมีหน้าต่างขออนุญาตสิทธิ์ ให้กด **ให้สิทธิ์การเข้าถึง (Authorize access)** > เลือกบัญชี Google ของคุณ > กด **ขั้นสูง (Advanced)** > กด **ไปที่... (ไม่ปลอดภัย) / Go to... (unsafe)** > กด **อนุญาต (Allow)**
8. คัดลอก **URL ของเว็บแอป (Web App URL)** ที่ลงท้ายด้วย `/exec` เก็บไว้

---

## ขั้นตอนที่ 2: นำ URL มาใส่ใน `index.html`

คุณสามารถใส่ URL ได้ 2 วิธี:

- **วิธีที่ 1 (แนะนำสำหรับเอาขึ้น GitHub Pages เพื่อให้ทุกคนเปิดดูคะแนนได้ทันที):**
  เปิดไฟล์ [`index.html`](./index.html) ไปที่บรรทัดที่ `575` แล้วนำ Web App URL ไปวางในเครื่องหมายคำพูด:
  ```javascript
  const DEFAULT_GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycb.../exec";
  ```
- **วิธีที่ 2 (ใส่ผ่านหน้าเว็บ):**
  เปิดหน้าเว็บ `index.html` แล้วคลิกปุ่ม **"🔗 ตั้งค่า Google Sheet"** มุมขวาบน จากนั้นวาง URL แล้วกดบันทึกได้เลย

---

## ขั้นตอนที่ 3: วิธี Publish ขึ้น GitHub Pages

1. สร้าง Repository ใหม่บน GitHub
2. เปิด Terminal ในโฟลเดอร์โปรเจกต์นี้แล้วรันคำสั่ง:
   ```bash
   git init
   git add index.html google_apps_script.gs README.md .gitignore
   git commit -m "Publish voting tally app with Google Sheets backend"
   git branch -M main
   git remote add origin https://github.com/<ชื่อผู้ใช้ของคุณ>/<ชื่อ-repo>.git
   git push -u origin main
   ```
3. ไปที่หน้า GitHub Repository ของคุณ > แท็บ **Settings** > เมนูซ้ายมือเลือก **Pages**
4. ตรงหัวข้อ **Build and deployment** > **Branch** ให้เลือก `main` และโฟลเดอร์ `/ (root)` แล้วกด **Save**
5. รอประมาณ 1 นาที คุณจะได้ลิงก์ `https://<ชื่อผู้ใช้ของคุณ>.github.io/<ชื่อ-repo>/` สำหรับใช้งานจริง!

---

## ความปลอดภัยของระบบ
- รหัสผ่านผู้ดูแล (`user: nmrbd` / `pass: 123456bodin3`) ถูกตรวจสอบอยู่บน **Google Apps Script** ในบัญชี Google ของคุณ ไม่ได้ตรวจบนหน้าเว็บ `index.html`
- คนทั่วไปที่เปิดหน้าเว็บผ่าน GitHub Pages จะทำได้แค่ **ดูคะแนนปัจจุบัน (GET)** เท่านั้น ไม่สามารถยิงคำสั่งเพิ่ม/ลดคะแนน หรือแก้ไขรายชื่อผู้สมัครได้หากไม่มี Session Token ที่ได้จากการล็อกอิน
- มีระบบป้องกันการสุ่มรหัสผ่าน (ล็อก 5 นาทีหากใส่รหัสผิดเกิน 8 ครั้ง) และมี `LockService` ป้องกันคะแนนคลาดเคลื่อนเวลากดรัวๆ
