# Phase 24: Mobile Native-App UX/UI Refinement (Frontend Visuals Only — `sarabun-workspace`)

> **Target Repository:** `sarabun-workspace` (Next.js 16.4 App Router, React 19, TypeScript 5.9, Tailwind CSS, `lucide-react@1.43.0`, Vitest 5, Playwright 1.63)
> **Prerequisite:** Phases 9–23 (`/m/inventory`, `/m/inventory/liff`, `MobileInventoryShell`, `LiffSessionProvider`, 4 mobile tabs: `เบิกพัสดุ`, `ตรวจพัสดุ`, `ดูรายงาน`, `ครุภัณฑ์`) are implemented and passing.
> **Scope:** Pure Frontend Presentation, Layout, CSS, and Mobile Ergonomics polish inside `src/components/inventory/mobile/` ONLY.

---

## 1. STRICT GUARDRAILS (กฎเหล็ก — ห้ามละเมิดเด็ดขาด)

- **FRONTEND UI/CSS ONLY:** อนุญาตให้แก้ไขเฉพาะ Layout, JSX/TSX Structure, Tailwind CSS Classes และ UI Components ภายใน `src/components/inventory/mobile/` (และ `mobile-inventory.css`) เท่านั้น
- **DO NOT TOUCH CORE LOGIC OR PROTECTED FILES:** ห้ามแก้ไข, เปลี่ยนชื่อ, หรือปรับโครงสร้างไฟล์ต่อไปนี้โดยเด็ดขาด:
  - `src/lib/inventory/*` (FIFO engine, `reports.ts`, `fiscal-period.ts`, `delete-guard.ts`, `sheets-repository.ts`, `drive-photo-service.ts`, `line-client.ts`, `procurement-bridge.ts`, `templates/*`)
  - `src/app/api/inventory/*` และ `src/app/api/line/*`
  - `src/lib/auth/inventory-auth.ts`, `src/proxy.ts` และ `LiffSessionProvider.tsx` (คง LIFF Auto-Login, Deep Links และ `INVENTORY_TOKEN_COOKIE` ไว้ 100%)
  - State Management, Context, Custom Hooks, Form Validation, TypeScript Interfaces/Types ของข้อมูลหลัก และ Event Handlers เดิม (`onClick`, `onSubmit`, `onChange`) ต้องผูกกับฟังก์ชันเดิมทั้งหมด ห้ามเปลี่ยน Signature หรือลบพารามิเตอร์เดิม
- **NO FEATURE REMOVAL:** ห้ามลบฟีเจอร์, ปุ่ม, ตัวกรอง, โหมดตรวจนับสต๊อก, ระบบลบยืนยัน 2 ชั้น หรือปุ่มพิมพ์/ส่งเข้าแชท LINE เดิมทิ้ง หากย้ายไปไว้ใน Bottom Sheet หรือ Menu ต้องเรียก State และฟังก์ชันเดิมได้ครบ 100%
- **KEEP EXISTING PATTERNS & SYSTEM RULES:**
  - ใช้โครงสร้าง **Bottom Sheet** ของ `ItemFormSheet.tsx` (หน้าแก้ไขรายการวัสดุ) เป็นมาตรฐานกลางของแอป (drag pill ด้านบน, backdrop tap เพื่อปิด, `pb-[env(safe-area-inset-bottom)]`)
  - คงกฎ **เลขอาราบิก (`0-9`) + `tabular-nums`** บนหน้าจอ UX/UI ทั้งหมด และคง **เลขไทย (`๐-๙`)** เฉพาะในหน้าพรีวิวกระดาษ A4 (`MobileA4PrintSheet.tsx`)
  - ห้ามใช้ Unicode Emoji ใน UI Chrome — ใช้ `lucide-react` (`strokeWidth={1.75}`) เท่านั้น และไม่เพิ่มข้อความอธิบายยาวๆ (Zero Instructional Prose)

---

## 2. เป้าหมายหลัก (Design Goal)

ปรับหน้าจอมือถือ `/m/inventory` (Mobile Web / PWA / LINE LIFF WebView) ให้มีสัมผัสแบบ **Native Mobile App** ที่สะอาดตา ลดความหนาแน่นของแถบควบคุมที่ซ้อนกันหลายชั้น เพิ่มพื้นที่แสดงผลรายการพัสดุ/รายงาน และออกแบบระยะกดให้แม่นยำด้วยนิ้วโป้งมือเดียว (Thumb-friendly บนความกว้าง `360px–430px`)

---

## 3. รายการแก้ไขเฉพาะจุด (UI-Only Tasks — Mapped to Codebase)

### Task 1: แก้ไข Bottom Navigation Bar และ Safe-Area Layout
**Target Files:** `MobileInventoryShell.tsx`, `mobile-inventory.css`
- **ปัญหาเดิม:** แถบเมนูลอยไม่ชิดขอบล่างจนเห็นการ์ดเนื้อหาไหลลอดด้านใต้ และสไตล์ปุ่ม Active ของแต่ละแท็บไม่สม่ำเสมอ
- **สิ่งที่ต้องปรับ:**
  - ปรับ Container ของ Bottom Nav ให้ยึดติดขอบล่างสุดเสมอ:
    `fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]`
  - เพิ่ม `pb-28` (หรือ `pb-[calc(6.5rem+env(safe-area-inset-bottom))]`) ให้กับ Main Content Wrapper ของทุกแท็บ เพื่อไม่ให้การ์ดรายการล่างสุดหรือปุ่มท้ายหน้าถูก Bottom Nav หรือ Floating Cart Pill บัง
  - ปรับสไตล์สถานะ **Active / Inactive** ให้เป็นมาตรฐานเดียวกันทั้ง 4 แท็บ (`เบิกพัสดุ`, `ตรวจพัสดุ`, `ดูรายงาน`, `ครุภัณฑ์`):
    - **Active:** เอาพื้นหลังกล่องสี่เหลี่ยมสีเขียวอ่อนออก ใช้เฉพาะสีไอคอนและตัวอักษรสีหลัก (`text-emerald-700` หรือ `text-[#05386B]` ตาม Primary Accent กลาง) + `font-semibold`
    - **Inactive:** ใช้สีเทา (`text-slate-400`)
  - คงตำแหน่ง Notification Badge (จุดแดงแสดงตัวเลขใบเบิกค้างเซ็นแบบ `tabular-nums`) ให้อยู่มุมขวาบนของไอคอนอย่างเป็นระเบียบไม่เบียดข้อความ

### Task 2: ลดความหนาแน่นของ Top Header และเปลี่ยนการ์ดหมวดหมู่เป็น Horizontal Pills
**Target Files:** `MobileInventoryShell.tsx`, `QuickWithdrawView.tsx`, `PendingQueueView.tsx`
- **ปัญหาเดิม:** ส่วนหัว + ช่องค้นหา + การ์ดหมวดหมู่ 4 ใบกินพื้นที่จอเกือบ 40% ชื่อหมวดหมู่ถูกตัดคำ และแถบหมวดหมู่โผล่ในหน้าย่อยที่ไม่จำเป็น
- **สิ่งที่ต้องปรับ:**
  - **Compact Header (`h-14` / `52px–56px`):** ลดความสูง Top Bar ให้กระชับ แสดงชื่อระบบ + จุดสถานะซิงก์ (`6px` dot) ด้านซ้าย และปุ่ม Action ที่ใช้บ่อยด้านขวา หากมีปุ่มไอคอนเกิน 2 ปุ่ม (เช่น ตั้งค่า, รายชื่อเจ้าหน้าที่, สิทธิ์/ออกจากระบบ) ให้ยุบปุ่มที่นานๆ ใช้ทีไปรวมไว้ในปุ่ม Menu / Dropdown ไอคอนเดียว (`MoreVertical` หรือ `Menu`) โดยยังคงเรียก Handler เดิมครบทุกปุ่ม
  - **Horizontal Scroll Category Pills (แทนการ์ดสี่เหลี่ยม 4 ใบ):** เปลี่ยนการ์ดหมวดหมู่ขนาดใหญ่ (ทั้งหมด, สำนักงาน, งานบ้านงานครัว, คอมพิวเตอร์ ฯลฯ) เป็นแถบแนวนอนเลื่อนซ้าย-ขวาแถวเดียว (`flex gap-2 overflow-x-auto no-scrollbar py-1`):
    - แต่ละ Pill สูง `h-9`, `px-3.5`, `rounded-full`, `whitespace-nowrap`, `shrink-0`
    - แสดงชื่อหมวดหมู่เต็มไม่โดนตัดคำ + ตัวเลขจำนวนคงเหลือต่อท้ายในวงเล็บหรือ Badge เล็ก (`tabular-nums` เช่น `01 สำนักงาน (18)`)
  - **Conditional Visibility:** แสดงแถบหมวดหมู่เฉพาะหน้าที่ใช้กรองหมวดหมู่จริง (เช่น แท็บ `เบิกพัสดุ` และหน้าย่อยรายการพัสดุ) และ **ซ่อนแถบหมวดหมู่ออกทันที** เมื่ออยู่ในหน้าย่อย `ใบเบิกค้างเซ็น` (`PendingQueueView`) เพื่อคืนพื้นที่แสดงผล

### Task 3: แก้ปัญหา "Tab ซ้อน Tab" ในหน้าตรวจพัสดุ (FAB + Filter Bottom Sheet)
**Target Files:** `StockInspectAndManageView.tsx` (และ/หรือ `StockManageView.tsx`), `QuickIntakeSheet.tsx`, `ItemFormSheet.tsx`
- **ปัญหาเดิม:** มีแถบควบคุมซ้อนกัน 5–6 ชั้น (ปุ่มใหญ่รับเข้า/เพิ่มใหม่ + แท็บย่อย + ตารางแท็บสถานะ 2×2 + แท็บช่วงเวลา) เหลือพื้นที่ดูรายการพัสดุน้อยมาก
- **สิ่งที่ต้องปรับ:**
  - **แทนที่ปุ่มแท่งใหญ่ 2 ปุ่มด้วย FAB (Floating Action Button):**
    - นำปุ่มแท่งยาว `+ รับพัสดุเข้าคลัง` และ `+ เพิ่มรายการวัสดุใหม่` ออกจาก Flow ด้านบน
    - วางปุ่มวงกลม `+` ลอยอยู่มุมขวาล่าง (`fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 h-14 w-14 rounded-full shadow-lg`) เฉพาะเมื่ออยู่ในแท็บ `ตรวจพัสดุ` (เพื่อไม่ชนกับ Floating Cart Pill ในแท็บ `เบิกพัสดุ`)
    - เมื่อกด FAB ให้เปิด **Mini Action Sheet** (ใช้โครงสร้าง Bottom Sheet มาตรฐานเดียวกับ `ItemFormSheet.tsx`) มี 2 ตัวเลือกชัดเจน: `รับพัสดุเข้าคลัง` และ `เพิ่มรายการวัสดุใหม่` ผูกกับ Handler เปิด `QuickIntakeSheet` และ `ItemFormSheet` ตัวเดิม 100%
  - **ยุบตัวกรองซ้อนกันเข้า Filter Bottom Sheet:**
    - คงแถบสวิตช์หลัก 3 หน้าย่อย (`ตรวจนับสต๊อก`, `รับเข้า / จัดการ`, `ใบเบิกค้างเซ็น`) ไว้แถวเดียวให้สะอาดตา
    - ยุบกลุ่มแท็บ 2×2 (`คงเหลือพร้อมเบิก / ใกล้หมด / ประวัติ / ทั้งหมด`) และแท็บช่วงเวลา (`ทั้งหมด / วันนี้ / 7 วันล่าสุด / เดือนนี้ / ปีงบปัจจุบัน`) ออกจากพื้นที่หลัก ไปไว้ใน **ปุ่มไอคอนตัวกรอง (`SlidersHorizontal`)** ข้างช่องค้นหา (แสดงจุดสีเมื่อมีตัวกรองทำงานอยู่)
    - เมื่อกดปุ่มตัวกรอง ให้เปิด **Filter Bottom Sheet** (มาตรฐานเดียวกับ `ItemFormSheet.tsx`) เลือกสถานะและช่วงเวลาด้วย State เดิม
    - แสดงตัวกรองที่เลือกอยู่เป็น **Active Filter Chips** ขนาดเล็กใต้ช่องค้นหา (แถวเดียว, กดปุ่ม `×` เพื่อล้างค่ากลับเป็นค่าเริ่มต้นได้ทันที)

### Task 4: ปรับปรุงความอ่านง่ายในหน้า "เบิกพัสดุ" และ "ดูรายงาน"
**Target Files:** `QuickWithdrawView.tsx`, `VisualItemCard.tsx`, `MobileReportsCutOffView.tsx`
- **หน้า `เบิกพัสดุ` (`QuickWithdrawView.tsx` & `VisualItemCard.tsx`):**
  - เปลี่ยนจาก Grid 3 คอลัมน์ (`grid-cols-3`) ที่แคบจนตัดชื่อพัสดุ เป็น **`grid-cols-2 gap-3`** (หรือเพิ่มปุ่มสลับเป็น **List View** แนวนอน: รูปซ้าย `56×56px`, ชื่อเต็ม + หมวด + ยอดพร้อมเบิกตรงกลาง, ปุ่ม `+ เบิก` / Stepper ด้านขวา)
  - ให้ชื่อพัสดุแสดงได้ครบอ่านรู้เรื่อง (`line-clamp-2` แทนการตัดคำ 1 บรรทัดสั้นๆ)
  - ปรับความสูงปุ่ม `+ เบิก` และแถบปรับจำนวน `- [ qty ] +` ให้ได้อย่างน้อย `min-h-[40px]`–`44px` เพื่อลดการกดพลาดบนมือถือ
  - ตรวจสอบให้ **Floating Cart Pill** ลอยเหนือ Bottom Nav อย่างพอดี (`bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40`) ไม่ทับ Bottom Nav
- **หน้า `ดูรายงาน` (`MobileReportsCutOffView.tsx`):**
  - แก้ปัญหา Checkbox คำว่า `ใบปะหน้า` ถูกบีบจนตกบรรทัดแนวตั้งเป็น 3 บรรทัด ด้วยการใส่ `whitespace-nowrap shrink-0` และจัดโครงสร้าง Flex แถวบนของกล่อง `"งวดรายงาน"` ใหม่ให้แบ่งพื้นที่เหมาะสม (เช่น แถวที่ 1: หัวข้อ `งวดรายงาน` ซ้าย + Checkbox `ใบปะหน้า` ขวาแบบไม่ตัดคำ; แถวที่ 2: Dropdown ปีงบประมาณ + ตัวเลือกไตรมาสเต็มความกว้าง)

---

## 4. ลำดับการทำงานแบบทีละ Phase (Mandatory Staged Execution)

ห้ามรื้อแก้ไขทุกไฟล์พร้อมกันในครั้งเดียว ให้ทำทีละ Sub-Phase และรายงานรายชื่อไฟล์ที่แก้ + ผลเช็กก่อนไปขั้นถัดไป:
1. **Sub-Phase 24.1:** แก้ไข Bottom Navigation Bar และ Layout Safe-Area Padding (Task 1)
2. **Sub-Phase 24.2:** ปรับ Compact Top Header, ยุบปุ่มรองเข้า Menu, เปลี่ยนการ์ดหมวดหมู่เป็น Horizontal Pills และซ่อนในหน้าใบเบิกค้างเซ็น (Task 2)
3. **Sub-Phase 24.3:** จัดระเบียบหน้า `ตรวจพัสดุ` แทนที่ปุ่มใหญ่ด้วย FAB + Mini Action Sheet และยุบ Filter เข้า Bottom Sheet (Task 3)
4. **Sub-Phase 24.4:** ปรับ Grid 2 คอลัมน์ + ปุ่ม `min-h-[40px]` ในหน้า `เบิกพัสดุ` และแก้ Checkbox `ใบปะหน้า` ตกบรรทัดในหน้า `ดูรายงาน` (Task 4)

---

## 5. Verification Checklist (ต้องผ่านครบทุกข้อ)

1. **Zero Backend/Logic Diff:** ตรวจสอบ `git status` / `git diff --stat` ยืนยันว่าไม่มีการแก้ไขไฟล์ใดๆ ใน `src/lib/`, `src/app/api/`, `src/proxy.ts` หรือ `LiffSessionProvider.tsx`
2. **Playwright Mobile Viewport Check (`390x844`):**
   - Bottom Nav ยึดชิดขอบล่างสุด ไม่มีเนื้อหาไหลลอดด้านใต้ และการ์ดล่างสุดไม่ถูกบังเมื่อเลื่อนสุดหน้า
   - แท็บ Active ทั้ง 4 แท็บใช้สไตล์ไอคอน+ตัวหนังสือสีหลักเหมือนกัน ไม่มีกล่องพื้นหลังเขียวอ่อน
   - ชื่อหมวดหมู่ใน Horizontal Pills ไม่ถูกตัดคำ และแถบหมวดหมู่ไม่แสดงในหน้า `ใบเบิกค้างเซ็น`
   - ปุ่ม FAB `+` เปิด Mini Action Sheet และเปิดฟอร์มรับเข้า/เพิ่มวัสดุเดิมได้ครบ; ปุ่มตัวกรองเปิด Bottom Sheet และล้าง Active Filter ได้ครบ
   - หน้า `เบิกพัสดุ` แสดง `grid-cols-2` อ่านชื่อชัด ปุ่ม `+ เบิก` สูงอย่างน้อย `40px`
   - หน้า `ดูรายงาน` คำว่า `ใบปะหน้า` อยู่ในบรรทัดเดียว (`whitespace-nowrap`) ไม่ตกบรรทัดแนวตั้ง
3. รันชุดคำสั่งตรวจสอบจนผ่านทั้งหมด:

```bash
npm run typecheck
npm test
npm run test:e2e
npm run build
```