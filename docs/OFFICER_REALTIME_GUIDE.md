# คู่มือการอัปเดตข้อมูลฉุกเฉินแบบเรียลไทม์ผ่าน Google Sheets (สำหรับเจ้าหน้าที่)
# Officer Real-Time Update Guide (Google Sheets → Live Portal in 60s)

ระบบนี้ช่วยให้เจ้าหน้าที่ ปภ. / เทศบาลเมืองน่าน สามารถอัปเดต **สถานะศูนย์พักพิง จำนวนผู้อพยพ จุดถนนขาด และประกาศเตือนภัย** จากมือถือหรือคอมพิวเตอร์ผ่าน Google Sheets ได้ทันทีโดยไม่ต้องแก้โค้ด และมีค่าใช้จ่าย 0 บาท

---

## ส่วนที่ 1: ตั้งค่าครั้งแรกครั้งเดียว (ผู้ดูแลระบบ ~5 นาที)

1. สร้าง **Google Sheet ใหม่ 1 ไฟล์** (ตั้งชื่อเช่น `Nan-Flood-Watch-Live-Operations`) และแชร์สิทธิ์ **Editor** ให้เฉพาะเจ้าหน้าที่ผู้รับผิดชอบ
2. สร้าง 3 แท็บ (Tabs) แล้วนำเข้าไฟล์แม่แบบจาก `assets/data/templates/`:
   - แท็บ `Shelters` ← นำเข้า `shelters_template.csv`
   - แท็บ `Road_Hazards` ← นำเข้า `road_hazards_template.csv`
   - แท็บ `Notice` ← นำเข้า `notice_template.csv`
3. กด **File → Share → Publish to web (เผยแพร่ไปยังเว็บ)**:
   - เลือกทีละแท็บ (`Shelters`, `Road_Hazards`, `Notice`) และเลือกรูปแบบเป็น **Comma-separated values (.csv)** แล้วกด Publish เพื่อคัดลอกลิงก์ CSV ทั้ง 3 ลิงก์
4. เปิด **Cloudflare Dashboard → Workers & Pages → `nan-flood-watch-v2` → Settings → Variables and Secrets** แล้วเพิ่มตัวแปร 3 ตัว:
   - `SHELTERS_CSV_URL` = ลิงก์ CSV ของแท็บ `Shelters`
   - `ROADS_CSV_URL` = ลิงก์ CSV ของแท็บ `Road_Hazards`
   - `NOTICE_CSV_URL` = ลิงก์ CSV ของแท็บ `Notice`
5. กด **Save and Deploy** — เสร็จสมบูรณ์!

---

## ส่วนที่ 2: การใช้งานจริงระหว่างเกิดอุทกภัย (เจ้าหน้าที่)

เมื่อตั้งค่าแล้ว ทุกการแก้ไขใน Google Sheet จะแสดงผลบนเว็บไซต์จริงภายใน **60 วินาที**:

- **เปิด/ปิด หรือแจ้งศูนย์พักพิงเต็ม (แท็บ `Shelters`):**
  - เปลี่ยนคอลัมน์ `status` เป็น `open` (เปิดรับ), `standby` (เตรียมพร้อม), `full` (เต็ม), หรือ `closed` (ปิด)
  - อัปเดตตัวเลขในคอลัมน์ `occupancy` (จำนวนผู้อพยพปัจจุบัน) — หน้าเว็บจะแสดง `120 / 400 คน` อัตโนมัติ
- **แจ้งจุดถนนถูกน้ำท่วมตัดขาด (แท็บ `Road_Hazards`):**
  - เพิ่มแถวใหม่พร้อมพิกัด `lat`, `lng` (คัดลอกจาก Google Maps) และระบุ `severity` (`impassable` / `high_vehicle_only` / `caution`)
  - เมื่อระดับน้ำลดและถนนกลับมาสัญจรได้ เปลี่ยนคอลัมน์ `active` เป็น `FALSE` เพื่อซ่อนจุดเสี่ยงออกจากแผนที่ทันทีโดยไม่ต้องลบแถว
- **เปิดประกาศเตือนภัยเร่งด่วนแถบด้านบนทุกหน้า (แท็บ `Notice`):**
  - แถวที่ 2: ตั้ง `active` = `TRUE`, `level` = `warn` (แถบสีส้ม/เตือนภัย) หรือ `info` (แถบสีฟ้า), แล้วพิมพ์ข้อความใน `title_th` / `message_th`
  - เมื่อสถานการณ์คลี่คลาย ตั้ง `active` = `FALSE` เพื่อซ่อนแถบประกาศ
