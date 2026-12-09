# Vehicle photo-set system — คำสั่งประจำรีโป

ระบบถ่ายรูปชุดรถ: แอปมือถือภาคสนาม (PWA) + แดชบอร์ดแอดมินภาษาไทย รันบน Cloudflare Worker + D1 เก็บรูปใน Google Drive
อ่านชื่อทะเบียนด้วย OCR (Google Vision + โปรแกรม Local OCR บนคอมออฟฟิศ) ใช้แพ็กเกจฟรีทั้งหมด
อ่าน `docs/HANDOFF.md` ก่อนเริ่มงานทุกครั้ง (งานค้าง เรื่องที่ตกลงแล้ว)

## Tech stack · วิธีรัน
- Hono บน Cloudflare Workers · D1 · React/Vite (หน้าเว็บ) · Google Drive API · ocr-agent (Node, tesseract.js)
- รันในเครื่อง: `npm run dev:demo` · ทดสอบ: `npm run typecheck && npm test` · build: `npm run build`
- ขึ้นจริง: เจ้าของกด Run workflow "Deploy" บน GitHub Actions เอง (https://github.com/Flashadminb/vehicle-photos/actions/workflows/deploy.yml) · แชตแค่ push แล้วบอกเจ้าของ ห้ามสั่ง deploy เอง

## วิธีคุยกับเจ้าของ
- ตอบไทยสั้น ภาษาง่าย (อ่านบนมือถือ)
- หน้าตาใหม่ ทำม็อกอัปให้ดูก่อนทำ · ไอเดียใหม่บอกโควตา/ค่าใช้จ่ายและความเสี่ยง (ดูกฎโควตาด้านล่าง)
- แก้หรือลบข้อมูลจริงต้องได้ OK ก่อน · ห้ามขอหรือแสดงรหัสผ่าน/กุญแจ/โทเค็นในแชต (ใส่ใน GitHub Secrets เท่านั้น)

## แต่ละแชตทำอะไร
| ที่ | ทำอะไร | แก้โค้ด |
|---|---|---|
| แชตไอเดีย (New) | คุย ม็อกอัป · จบแล้วเขียน `docs/ideas/<เรื่อง>.md` ดันขึ้น `main` | ❌ |
| โปรเจกต์ สร้าง | เจ้าของสั่ง "ทำ <เรื่อง>" · ทำบน `main` | ✅ |

- ไฟล์ไอเดียต้องพอให้ทำได้ทันที: เป้าหมาย · หน้าจอ/ม็อกอัป (รูปไว้ข้างไฟล์) · ข้อมูลที่เก็บ · ใครเห็น/ใช้ได้ · โควตา/ความเสี่ยง · สิ่งที่ตกลงว่าไม่ทำ
- **อะไรที่เห็นบนจอ แชตไอเดียต้องทำม็อกอัปให้เจ้าของเลือก แล้วได้คำว่าโอเคก่อน** ค่อย `สรุป`
  ไฟล์ไอเดียต้องระบุตำแหน่งชัด (อยู่ในช่องไหน มุมไหน ของเดิมอะไรห้ามขยับ) และใส่รูปก่อน/หลัง
  โปรเจกต์สร้างเจอไฟล์ไอเดียที่ไม่มีม็อกอัปที่ตกลงแล้ว ให้ทำม็อกอัปถามก่อนลงมือ
- ก่อนจบแชตยาว อัปเดต `docs/HANDOFF.md` แล้วดันขึ้น · อะไรไม่อยู่ใน Git ถือว่าหาย

## คำสั่งสั้นของเจ้าของ (พิมพ์คำเดียว แชตรู้ว่าต้องทำอะไร)
| เจ้าของพิมพ์ | แชตทำ |
|---|---|
| `ไอเดีย <เรื่อง>` | เริ่มคุยไอเดีย · ถามให้ชัด ทำม็อกอัป · ห้ามแก้โค้ด |
| `สรุป` | เขียนไอเดียที่คุยลง `docs/ideas/<เรื่อง>.md` (ตั้งชื่อเอง) ดันขึ้น `main` แล้วบอกชื่อไฟล์ |
| `ทำ <เรื่อง>` | หาไฟล์ใน `docs/ideas/` ที่ชื่อใกล้ที่สุด ยืนยันชื่อไฟล์หนึ่งบรรทัด แล้วลงมือทำ |
| `จบ` | อัปเดต `docs/HANDOFF.md` ว่าทำอะไร ค้างอะไร ดันขึ้น แล้วบอกว่าลบแชตได้ |
| `ค้าง` | อ่าน HANDOFF + `docs/ideas/` แล้วสรุปงานค้างเป็นข้อสั้น ๆ |

พิมพ์ผิด/ใกล้เคียงก็ให้เข้าใจ (เช่น "สรุบ" "จบแชต" "ค้างไร") · ไม่แน่ใจ ถามหนึ่งบรรทัด

---

# กฎเดิมของโปรเจกต์ (ภาษาอังกฤษ)

## Free-tier quota review (required)
The owner runs this system on free tiers. **Every time you build something, change
something, or propose an idea**, include a short free-quota risk assessment in your reply
(in Thai, the owner's language):

- Which services it touches: Cloudflare Workers (requests/day, 10 ms CPU/request,
  subrequests), D1 (rows read/written per day, DB size), R2 (storage, Class A/B ops),
  Google Drive (15 GB storage shared with Gmail/Photos, API rate limits), Google OAuth
  (100-user cap for the unverified app), GitHub Actions minutes, OCR services, and the
  operators' mobile data / phone CPU.
- Estimated usage per photo set and per day, and at what daily volume the free tier runs out.
- A risk level (ต่ำ / กลาง / สูง) and the mitigation.
- Flag anything that could create a **charge** (e.g. Google Cloud billing, R2 over 10 GB).

Keep `docs/QUOTAS.md` up to date when usage characteristics change.

## Other conventions
- Dashboard and user-facing messages are Thai; the field app's texts are admin-editable (`src/shared/i18n.ts`).
- Never add a code path that PERMANENTLY deletes Google Drive files (`DriveClient` has no delete). The only
  destructive call is `setTrashed` (Drive trash, recoverable 30 days), used only by the Super-Admin
  "free up Drive space" feature (`services/drivetrash.ts`): finished sets only, typed confirmation, audited.
  Hide/remove must never call it.
- Run `npm run typecheck && npm test` before committing.
