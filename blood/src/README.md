# เดโม Blood

หน้าสร้าง Project และ Repository ที่เขียนด้วยภาษา [Blood](https://github.com/anomalyco/blood) 0.0.27 คอมไพล์เป็น WebAssembly จึงเปิดจาก GitHub Pages ได้โดยไม่มี server

เปิดใช้ที่ https://thanakrnpree123.github.io/thanakarn.github.io/blood/

ทุกอย่างเป็นการจำลองในเบราว์เซอร์ ไม่ต่อ Azure DevOps จริง ไม่ขอ token และไม่ส่งข้อมูลออกไปไหน ชื่อที่มีคำว่า `fail` จะทำให้แผนไม่ผ่าน

| ไฟล์ | หน้าที่ |
|---|---|
| `forms.blood` | ตรวจค่าในฟอร์ม |
| `workflow.blood` | อ่านสถานะ run และตัดสินว่าสร้างจริงได้หรือยัง |
| `view.blood` | เปลี่ยนสถานะเป็นสิ่งที่หน้าเว็บต้องแสดง |
| `page.blood` | HTML ทั้งหมด |
| `sim.blood` | Azure DevOps จำลอง |
| `wasm.blood` | ฟังก์ชันที่เบราว์เซอร์เรียก และตัวพิมพ์ `index.html` |
| `../app.js` | เก็บสถานะและเรียก Blood ไม่มีกฎของงาน |
| `vendor/html` | แพ็กเกจ `html` ของ Blood (MIT ดู `vendor/LICENSE`) |

## แก้แล้วสร้างใหม่

`index.html` และ `portal.wasm` สร้างจากโค้ด Blood อย่าแก้เอง ต้องมี Docker (บน Windows ใช้ Git Bash)

```
docker build -t blood-0.0.27 - < Dockerfile
sh build.sh
```

`build.sh` รันเทสต์ก่อน ถ้าไม่ผ่านจะไม่เขียนทับไฟล์เดิม
