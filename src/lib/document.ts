import { z } from "zod";
import {torDetailSections} from "./minutes-presets";
import {createDefaultTorDoc, formatTorBudgetText, formatTorDeliveryText, formatTorEvaluationText, formatTorPenaltyText} from "./tor-defaults";
import {createDefaultPlanDoc} from "./plan-defaults";
import {formatMayorTitle} from "./mayor-title";
import {WithholdingTaxDocSchema, createDefaultWithholdingTaxDoc} from "./withholding-tax";
import { templates, type DocumentType, type ExtraDocumentPresetId } from "./templates";
import { APPENDIX_LAYOUTS } from "./appendix-layout";
import {CORE_DOC_IDS} from './procurement/core/document-ids';
const text = z.string().max(2000).default("");
export const documentSchema = z.object({
  type: z.enum(templates.map(t => t.id) as [DocumentType, ...DocumentType[]]),
  subject: z.string().trim().min(1, "กรุณาระบุเรื่อง").max(300),
  headerSubtitle: z.string().max(1000).default(""),
  procurementSource:z.object({caseId:z.string().min(1).max(200),docId:z.enum(CORE_DOC_IDS)}).optional(),
  circularSource:z.object({caseId:z.string().min(1).max(200),docId:z.string().min(1).max(40)}).optional(),
  planPackSource:z.object({packId:z.string().min(1).max(200),docRole:z.enum(['memo','form'])}).optional(),
  spendingPlanSource:z.object({planId:z.string().min(1).max(200),docKey:z.string().min(1).max(80)}).optional(),
  caseFolderSource:z.preprocess(val=>{
    if(!val||typeof val!=='object')return val;
    const obj=val as Record<string,unknown>;
    if(!obj.caseId&&typeof obj.folderId==='string')return {...obj,caseId:obj.folderId};
    return obj;
  },z.object({
    caseId:z.string().min(1).max(200),
    itemId:z.string().min(1).max(200),
    stageId:z.string().max(200).optional(),
    folderName:z.string().max(300).optional(),
    docLabel:z.string().max(200).optional(),
  }).optional()),
  number: text, date: z.string().refine(v => {
    if (v === "") return true; // Keep older in-progress drafts readable; review still requires a valid date.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(v + "T00:00:00Z"); return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && +v.slice(0,4) >= 1900 && +v.slice(0,4) < 2200;
  }, "วันที่ไม่ถูกต้อง (บันทึกปี ค.ศ. และแสดงผลเป็น พ.ศ.)").default(""),
  organization: text, department: text, address: text, phone: text, email: text,
  salutation: z.string().max(80).default("เรียน"), recipient: text, reference: text, attachments: text, copies: text,
  additionalEnclosures: z.string().max(2000).default(""),
  attachmentFiles: z.array(z.object({originalAvailable:z.boolean().default(false),id:z.string().uuid(),name:z.string().min(1).max(240),description:z.string().trim().min(1).max(300),showNameInDocument:z.boolean().default(true),pages:z.number().int().positive().max(200),bytes:z.number().int().positive().max(15*1024*1024),quantity:z.number().int().min(1).max(999).default(1),unit:z.enum(["ฉบับ","ชุด","แผ่น"]).default("ฉบับ")})).max(10).default([]),
  attachmentPhrase: z.enum(["ตามเอกสารที่แนบมาพร้อมนี้","รายละเอียดตามเอกสารแนบ","พร้อมนี้ได้แนบเอกสารประกอบการพิจารณา"]).default("ตามเอกสารที่แนบมาพร้อมนี้"),
  appendixTitle: z.string().trim().max(500).default(""),
  appendixLayout: z.enum(APPENDIX_LAYOUTS).default("auto"),
  appendixPages: z.array(z.object({id:z.string().uuid(),title:z.string().max(1000).default(''),body:z.string().max(50000).default('')})).max(20).default([]),
  appendixImages: z.array(z.object({id:z.string().uuid(),name:z.string().min(1).max(240),mime:z.enum(["image/png","image/jpeg"]),bytes:z.number().int().positive().max(10*1024*1024),width:z.number().int().positive().max(30000),height:z.number().int().positive().max(30000),caption:z.string().max(500).default(""),widthMm:z.number().min(20).max(195).default(150),page:z.number().int().min(1).max(100).optional(),xMm:z.number().min(0).max(195).optional(),yMm:z.number().min(0).max(285).optional()})).max(50).default([]),
  floatingItems: z.array(z.discriminatedUnion("kind",[
    z.object({kind:z.literal("text"),id:z.string().uuid(),page:z.number().int().min(1).max(100),xMm:z.number().min(0).max(195),yMm:z.number().min(0).max(285),widthMm:z.number().min(10).max(190),fontPt:z.number().min(8).max(48),bold:z.boolean().default(false),color:z.string().regex(/^#[0-9a-fA-F]{3,6}$/).optional(),text:z.string().max(4000)}),
    z.object({kind:z.literal("image"),purpose:z.literal("signature").optional(),id:z.string().uuid(),page:z.number().int().min(1).max(100),xMm:z.number().min(0).max(195),yMm:z.number().min(0).max(285),widthMm:z.number().min(10).max(180),image:z.object({id:z.string().uuid(),name:z.string().min(1).max(240),mime:z.enum(["image/png","image/jpeg"]),bytes:z.number().int().positive().max(10*1024*1024),width:z.number().int().positive().max(30000),height:z.number().int().positive().max(30000)})}),
  ])).max(30).default([]),
  body: z.string().max(250000).default(""), closing: z.string().max(200).default("ขอแสดงความนับถือ"),
  footerMotto: z.string().max(300).default(""),
  layout:z.enum(['standard','budget-reference','procurement-tor','procurement-po','procurement-inspection','procurement-photos','asset-register-landscape','spending-plan-quarterly']).default('standard'),
  procurementForm:z.object({
    headingLines:z.array(z.string().max(500)).max(10).default([]),
    metadataColumns:z.array(z.array(z.string().max(2000)).max(12)).max(2).default([]),
    signatureDates:z.array(z.string().max(200)).max(6).default([]),
  }).optional(),
  firstPageTop:z.enum(['15','25']).default('15'),
  pageFit:z.object({
    preset:z.enum(['normal','compact','fit1']).default('normal'),
    lineHeight:z.number().min(0.88).max(1.25).optional(),
    marginBottomMm:z.number().min(10).max(25).optional(),
    signSpaceLh:z.number().min(1.5).max(4.5).optional(),
    paragraphGapPt:z.number().min(0).max(6).optional(),
  }).optional(),
  memoEmblem:z.boolean().default(false),
  orderReceivedBy:z.string().max(200).default(''),
  certificatePhotoArea:z.boolean().default(false),
  certificateRecipient:text,
  // Opt-in for the four specialized procurement documents mapped to Core's editable "other" type.
  otherShowSignatures:z.boolean().default(false),
  minutesMode:z.enum(['free','agenda']).default('free'),
  minutesPreset:z.enum(['general','tor-purchase','tor-service','committee-pack']).default('general'),
  minutesTitle:z.string().max(300).default(''),
  minutesAttendanceMode:z.enum(['text','table']).default('text'),
  minutesPack:z.object({
    enabled:z.boolean().default(false),
    includeAttendance:z.boolean().default(true),
    includeAgenda:z.boolean().default(true),
    includeMinutes:z.boolean().default(true),
    includePhotos:z.boolean().default(true),
    attendanceTitle:z.string().max(300).default('ใบเซ็นชื่อการประชุม'),
    committeeName:z.string().max(400).default(''),
    projectName:z.string().max(500).default(''),
    procurementMethod:z.string().max(400).default(''),
    fiscalYear:z.string().max(20).default(''),
    agendaEmptyStyle:z.enum(['dots','none']).default('dots'),
    photoTitle:z.string().max(300).default('สำเนาภาพถ่ายแนบท้ายรายงานการประชุม'),
    photoReporterName:z.string().max(300).default(''),
    photoReporterRole:z.string().max(200).default('กรรมการและเลขานุการ'),
    reviewerName:z.string().max(300).default(''),
    reviewerRole:z.string().max(200).default('ประธานกรรมการ'),
    reviewerLabel:z.string().max(200).default('ผู้ตรวจรายงานการประชุม'),
  }).default({
    enabled:false,
    includeAttendance:true,
    includeAgenda:true,
    includeMinutes:true,
    includePhotos:true,
    attendanceTitle:'ใบเซ็นชื่อการประชุม',
    committeeName:'',
    projectName:'',
    procurementMethod:'',
    fiscalYear:'',
    agendaEmptyStyle:'dots',
    photoTitle:'สำเนาภาพถ่ายแนบท้ายรายงานการประชุม',
    photoReporterName:'',
    photoReporterRole:'กรรมการและเลขานุการ',
    reviewerName:'',
    reviewerRole:'ประธานกรรมการ',
    reviewerLabel:'ผู้ตรวจรายงานการประชุม',
  }),
  meetingMembers:z.array(z.object({name:z.string().max(300),position:z.string().max(500),role:z.string().max(200),status:z.enum(['present','absent','participant']),note:z.string().max(1000)})).max(60).default([]),
  recorderPosition:z.string().max(500).default(''),
  recorderRole:z.string().max(200).default('ผู้จดรายงานการประชุม'),
  meetingSigners:z.array(z.object({name:z.string().max(300),position:z.string().max(500),role:z.string().max(200)})).max(20).default([]),
  minutesTor:z.object({
    appointmentNumber:z.string().max(200).default(''),appointmentDate:z.string().max(10).refine(v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v),'วันที่คำสั่งไม่ถูกต้อง').default(''),
    authority:z.string().max(500).default(''),budget:z.string().max(500).default(''),priceReference:z.string().max(2000).default(''),
    sections:z.array(z.object({title:z.string().max(300),body:z.string().max(20000)})).max(30).default([])
  }).default({appointmentNumber:'',appointmentDate:'',authority:'',budget:'',priceReference:'',sections:[]}),
  minutesIntroduction:z.string().max(10000).default(''),
  meetingAgenda:z.array(z.object({
    title:z.string().max(300).default(''),
    agendaSummary:z.string().max(5000).optional(),
    discussion:z.string().max(10000).default(''),
    torDetails:z.boolean().optional(),
    speeches:z.array(z.object({speaker:z.string().max(300),role:z.string().max(200),text:z.string().max(10000)})).max(50).optional(),
    resolution:z.string().max(5000).default(''),
    resolutionLabel:z.enum(['มติที่ประชุม','ที่ประชุม','ข้อยุติ','ข้อสรุป']).default('มติที่ประชุม'),
  })).max(50).default([]),
  contentBlocks:z.array(z.object({kind:z.enum(['paragraph','heading','line','budget-money','budget-detail','budget-spec']),label:z.string().max(100).default(''),text:z.string().max(10000)})).max(500).default([]),
  signer: text, position: text,
  hideSignature: z.boolean().default(false),
  numeralStyle: z.enum(["original", "thai", "arabic"]).default("original"),
  copyMark: z.enum(["none", "สำเนา", "สำเนาคู่ฉบับ"]).default("none"),
  productionMark: z.boolean().default(false), drafter: text, typist: text, checker: text,
  bodyMode: z.enum(["free", "structured"]).default("free"),
  background: z.string().max(20001).default(""), legalBasis: z.string().max(10000).default(""), facts: z.string().max(10000).default(""),
  consideration: z.string().max(10000).default(""), proposal: z.string().max(10000).default(""),
  sectionHeadings: z.boolean().default(true),
  memoGuides: z.boolean().default(true),
  proposers: z.array(z.object({name:text,position:text})).max(15).default([]),
  opinions: z.array(z.object({title:text,comment:z.string().max(3000).default(""),name:text,position:text,showDate:z.boolean().default(true),lines:z.number().int().min(1).max(3).default(1)})).max(5).default([]),
  legalReferenceIds: z.array(z.string().uuid()).max(30).default([]),
  urgency: z.enum(["ปกติ", "ด่วน", "ด่วนมาก", "ด่วนที่สุด"]).default("ปกติ"),
  confidentiality: z.enum(["ปกติ", "ลับ", "ลับมาก", "ลับที่สุด"]).default("ปกติ"),
  secretSetNumber: z.number().int().min(1).max(9999).default(1),
  secretSetTotal: z.number().int().min(1).max(9999).default(1),
  yearMode: z.enum(["calendar", "fiscal"]).default("fiscal"),
  status: z.enum(["draft", "reviewed"]).default("draft"),
  meetingNo: text, location: text, attendees: text, absentees: text, participants: text,
  startTime: text, endTime: text, recorder: text, effectiveDate: text,
  torDoc: z.object({
    headingPrefix: z.string().max(400).default('ขอบเขตของงานหรือรายละเอียดคุณลักษณะเฉพาะของ'),
    background: z.string().max(20000).default(''),
    objectives: z.string().max(20000).default(''),
    qualifications: z.string().max(20000).default(''),
    specDetail: z.string().max(30000).default(''),
    specialConditions: z.string().max(30000).default(''),
    deliveryDays: z.string().max(60).default('90'),
    contractKind: z.string().max(120).default('จ้าง'),
    deliveryCustomText: z.string().max(5000).default(''),
    evaluationCriteria: z.string().max(300).default('เกณฑ์ราคา'),
    evaluationCustomText: z.string().max(5000).default(''),
    budgetAmount: z.string().max(80).default(''),
    budgetAmountText: z.string().max(500).default(''),
    budgetCustomText: z.string().max(5000).default(''),
    paymentTerms: z.string().max(10000).default(''),
    penaltyUnit: z.string().max(100).default('รายวัน'),
    penaltyRate: z.string().max(40).default('0.10'),
    penaltyTarget: z.string().max(120).default('งานจ้าง'),
    penaltyMinPerDay: z.string().max(60).default('100.00'),
    penaltyCustomText: z.string().max(5000).default(''),
    warrantyTerms: z.string().max(5000).default('ไม่มี'),
    signers: z.array(z.object({
      name: z.string().max(300).default(''),
      role: z.string().max(200).default(''),
      position: z.string().max(400).default(''),
    })).max(12).default([]),
  }).default(createDefaultTorDoc),
  planDoc: z.object({
    formKind: z.enum(['p02', 'p03']).default('p02'),
    actionMode: z.enum(['add', 'change', 'edit']).default('add'),
    planPeriod: z.string().max(100).default('2566 - 2570'),
    roundNo: z.string().max(100).default('1/2570'),
    years: z.tuple([
      z.string().max(20),
      z.string().max(20),
      z.string().max(20),
      z.string().max(20),
      z.string().max(20),
    ]).default(['2566', '2567', '2568', '2569', '2570']),
    nationalStrategy: z.string().max(500).default(''),
    nesdpMilestone: z.string().max(500).default(''),
    sdgGoal: z.string().max(500).default(''),
    provinceStrategy: z.string().max(500).default(''),
    localProvinceStrategy: z.string().max(500).default(''),
    municipalityStrategy: z.string().max(500).default(''),
    municipalityStrategyNew: z.string().max(500).default(''),
    strategySub: z.string().max(500).default(''),
    workPlan: z.string().max(500).default(''),
    assetCategory: z.string().max(500).default(''),
    assetStrategy: z.string().max(500).default('การพัฒนาและปรับปรุงเครื่องมือ เครื่องใช้ สิ่งอำนวยความสะดวกและอาคารสถานที่'),
    assetWorkPlan: z.string().max(500).default(''),
    items: z.array(z.object({
      id: z.string().max(80).default(''),
      oldRefPage: z.string().max(40).default(''),
      oldRefOrder: z.string().max(40).default(''),
      oldRefEdition: z.string().max(200).default(''),
      oldData: z.object({
        name: z.string().max(1000).default(''),
        objective: z.string().max(3000).default(''),
        target: z.string().max(4000).default(''),
        y1: z.string().max(60).default('-'),
        y2: z.string().max(60).default('-'),
        y3: z.string().max(60).default('-'),
        y4: z.string().max(60).default('-'),
        y5: z.string().max(60).default(''),
        kpi: z.string().max(2000).default(''),
        outcome: z.string().max(3000).default(''),
        agency: z.string().max(300).default(''),
      }),
      newRefPage: z.string().max(40).default(''),
      newRefOrder: z.string().max(40).default(''),
      newRefEdition: z.string().max(200).default(''),
      current: z.object({
        name: z.string().max(1000).default(''),
        objective: z.string().max(3000).default(''),
        target: z.string().max(4000).default(''),
        y1: z.string().max(60).default('-'),
        y2: z.string().max(60).default('-'),
        y3: z.string().max(60).default('-'),
        y4: z.string().max(60).default('-'),
        y5: z.string().max(60).default(''),
        kpi: z.string().max(2000).default(''),
        outcome: z.string().max(3000).default(''),
        agency: z.string().max(300).default(''),
      }),
    })).max(80).default([]),
    note: z.string().max(3000).default(''),
  }).default(createDefaultPlanDoc),
  withholdingTaxDoc: WithholdingTaxDocSchema.default(createDefaultWithholdingTaxDoc),
});
export type Draft = z.infer<typeof documentSchema>;
export type SavedDraft = Draft & { id: string; version: number; createdAt: string; updatedAt: string; driveFileId: string | null; syncedVersion: number | null; signedScanCount: number };
export function today() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
export function newDraft(type: DocumentType = "external"): Draft {
  // New documents start with Thai numerals. Keep the schema fallback "original"
  // so existing drafts without this setting retain their previous appearance.
  const defaultSubject = type === "withholding-tax" ? "ใบรับรองการหักภาษี ณ ที่จ่าย (แบบ 4235)" : "ร่างหนังสือใหม่";
  return documentSchema.parse({ type, subject: defaultSubject, date: today(), numeralStyle: "thai" });
}
export function newPresetDraft(
  presetId: ExtraDocumentPresetId,
  defaults?: { organization?: string; department?: string; address?: string; phone?: string },
): Draft {
  const org = defaults?.organization?.trim() || "เทศบาลตำบลฉลอง";
  const mayorTitle = formatMayorTitle(org);
  const dept = defaults?.department?.trim() || "กองสวัสดิการสังคม";
  const addr = defaults?.address?.trim() || "38 หมู่ที่ 4 ตำบลฉลอง อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83130";
  const phone = defaults?.phone?.trim() || "";
  const date = today();
  if (presetId === "quotation") {
    return documentSchema.parse({
      type: "other",
      subject: "ใบเสนอราคา",
      organization: "ชื่อร้านค้า / ห้างหุ้นส่วนจำกัด / บริษัท\nที่อยู่ ............................................................................\nเลขประจำตัวผู้เสียภาษี .............................. โทรศัพท์ ..............................",
      department: dept,
      address: addr,
      phone,
      date,
      numeralStyle: "thai",
      otherShowSignatures: true,
      signer: "........................................................",
      position: "ผู้มีอำนาจลงนาม / ผู้เสนอราคา",
      body: `เรียน ${mayorTitle}

ข้าพเจ้า ................................................................................ ตั้งอยู่เลขที่ ................................................................................ โทรศัพท์ ........................................ โดย ........................................................ ผู้ลงนามข้างท้ายนี้ ขอรับรองว่าข้าพเจ้าเป็นผู้มีคุณสมบัติครบถ้วนตามที่กำหนด และไม่เป็นผู้ทิ้งงานของทางราชการ รัฐวิสาหกิจ หรือหน่วยงานการบริหารราชการส่วนท้องถิ่นในขณะที่ยื่นเสนอราคา ดังนี้

| ที่ | รายการ | ราคา/หน่วย (บาท) | จำนวน | จำนวนเงินทั้งสิ้น (บาท) |
| --- | --- | --- | --- | --- |
| 1 | ระบุรายละเอียดสินค้าหรือบริการที่เสนอราคา | 0.00 | 1 | 0.00 |
| **รวมเป็นเงินทั้งสิ้น (ศูนย์บาทถ้วน)** | | | | **0.00** |

การเสนอราคาตามรายการนี้ ข้าพเจ้ากำหนดส่งของหรือส่งมอบงานให้แล้วเสร็จภายใน ........ วัน นับแต่วันที่ทำสัญญาหรือข้อตกลงเป็นหนังสือ และราคาที่เสนอนี้จะยืนอยู่เป็นระยะเวลา 30 วัน นับแต่วันเสนอราคา`,
    });
  }
  if (presetId === "negotiation") {
    return documentSchema.parse({
      type: "other",
      subject: "บันทึกหลักฐานการต่อรองราคา",
      organization: `${dept} ${org}`,
      department: dept,
      address: addr,
      phone,
      date,
      numeralStyle: "thai",
      otherShowSignatures: true,
      signer: "........................................................",
      position: "เจ้าหน้าที่พัสดุ / ผู้ต่อรองราคา",
      proposers: [{ name: "........................................................", position: "ผู้เสนอราคา" }],
      opinions: [
        { title: "ความเห็นหัวหน้าเจ้าหน้าที่", comment: `เรียน ${mayorTitle} เพื่อโปรดทราบการเจรจาต่อรองราคา`, name: "", position: `ผู้อำนวยการ${dept}`, showDate: true, lines: 1 },
        { title: "ความเห็นปลัดเทศบาล", comment: "เพื่อโปรดทราบและโปรดพิจารณาอนุมัติ", name: "", position: `ปลัด${org}`, showDate: true, lines: 1 },
        { title: "คำสั่งผู้บริหาร", comment: "(  ) ทราบ/อนุมัติ    (  ) ทราบ/ไม่อนุมัติ เนื่องจาก ........................................", name: "", position: mayorTitle, showDate: true, lines: 1 },
      ],
      body: `ตามที่ ................................................................................ ได้ยื่นเอกสารเสนอราคาค่า................................................................................ โดยวิธีเฉพาะเจาะจง ตามใบเสนอราคา ลงวันที่ ........................................ เสนอราคาเป็นเงินทั้งสิ้น .............................. บาท (............................................................) นั้น

เจ้าหน้าที่ได้เจรจาต่อรองราคากับผู้เสนอราคารายนี้แล้ว ปรากฏผลดังนี้
(  ) ขอยืนยันราคาเดิม เป็นเงิน .............................. บาท
(  ) ยินยอมลดราคาลงเหลือจำนวน .............................. บาท

ทั้งนี้ ข้อเสนออื่น ๆ ผู้เสนอราคายังคงให้ถือตามใบเสนอราคาที่กล่าวข้างต้น พร้อมกันนี้จึงให้ผู้เสนอราคาลงลายมือชื่อไว้เป็นหลักฐาน`,
    });
  }
  if (presetId === "po-appendix") {
    return documentSchema.parse({
      type: "other",
      subject: "รายละเอียดแนบท้ายใบสั่งจ้าง / ใบสั่งซื้อ",
      organization: `โครงการ/รายการ ................................................................................\nโดยวิธีเฉพาะเจาะจง`,
      department: dept,
      address: addr,
      phone,
      date,
      numeralStyle: "thai",
      otherShowSignatures: true,
      signer: "........................................................",
      position: `ผู้อำนวยการ${dept} (ผู้ว่าจ้าง)`,
      proposers: [
        { name: "........................................................", position: "ผู้รับจ้าง" },
        { name: "........................................................", position: "พยาน" },
        { name: "........................................................", position: "พยาน" },
      ],
      body: `**รายละเอียดทั่วไป**

**ข้อ 1.** ผู้ว่าจ้างตกลงจ้างและผู้รับจ้างตกลงรับจ้างทำงาน ................................................................................ ตามรายละเอียดดังต่อไปนี้
1.1 ระบุคุณลักษณะหรือขอบเขตงานข้อที่ 1
1.2 ระบุคุณลักษณะหรือขอบเขตงานข้อที่ 2
1.3 ระบุเงื่อนไขด้านความปลอดภัยหรือการรับประกัน (ถ้ามี)

**ข้อ 2.** ในการจ้างครั้งนี้ผู้ว่าจ้างตกลงราคาในวงเงิน .............................. บาท (............................................................)

**ข้อ 3.** ผู้รับจ้างสัญญาว่าจะจัดหาสิ่งของ วัสดุ และบุคลากรที่มีคุณภาพตามมาตรฐานรายละเอียดในข้อ 1 ให้ครบถ้วนถูกต้อง

**ข้อ 4.** ผู้รับจ้างจะดำเนินการตามข้อตกลงให้แล้วเสร็จภายในวันที่ ........................................

**ข้อ 5.** ผู้ว่าจ้างจะจ่ายเงินให้แก่ผู้รับจ้างเมื่อผู้รับจ้างดำเนินการแล้วเสร็จและคณะกรรมการตรวจรับพัสดุตรวจรับไว้ถูกต้องครบถ้วนแล้ว หากผู้รับจ้างไม่สามารถดำเนินการให้แล้วเสร็จภายในกำหนดเวลา ผู้รับจ้างยินยอมชำระค่าปรับเป็นรายวันในอัตราร้อยละ 0.10 ของราคางานจ้างที่ยังไม่ได้รับมอบ แต่ต้องไม่ต่ำกว่าวันละ 100.00 บาท

บันทึกตกลงนี้ทำขึ้นสองฉบับ มีข้อความตรงกัน จึงได้ลงลายมือชื่อพร้อมประทับตรา (ถ้ามี) ไว้เป็นสำคัญต่อหน้าพยานและต่างยึดถือไว้ฝ่ายละฉบับ`,
    });
  }
  if (presetId === "delivery-note") {
    return documentSchema.parse({
      type: "other",
      subject: "ใบส่งมอบงานจ้างและแจ้งหนี้",
      organization: "ชื่อร้านค้า / ห้างหุ้นส่วนจำกัด / บริษัท\nที่อยู่ ............................................................................\nเลขประจำตัวผู้เสียภาษี .............................. โทรศัพท์ ..............................",
      department: dept,
      address: addr,
      phone,
      date,
      numeralStyle: "thai",
      otherShowSignatures: true,
      signer: "........................................................",
      position: "ผู้รับจ้าง / ผู้ขาย",
      body: `เรียน ${mayorTitle}

ตามที่ ${dept} ${org} ได้ตกลงซื้อ/จ้างกับ ................................................................................ ดำเนินการ................................................................................ ตามใบสั่งซื้อ/ใบสั่งจ้าง เลขที่ .............................. ลงวันที่ ........................................ นั้น

บัดนี้ ข้าพเจ้าได้ดำเนินการตามใบสั่งซื้อ/ใบสั่งจ้างดังกล่าวเสร็จเรียบร้อยครบถ้วนแล้ว ตั้งแต่วันที่ ........................................

จึงเรียนมาเพื่อโปรดพิจารณาตรวจรับงาน และดำเนินการเบิกจ่ายเงินให้แก่ข้าพเจ้า เป็นจำนวนเงินทั้งสิ้น .............................. บาท (............................................................)`,
    });
  }
  if (presetId === "travel-approval") {
    return documentSchema.parse({
      type: "internal",
      subject: "ขออนุมัติเดินทางไปราชการ / เข้ารับการฝึกอบรม",
      organization: org,
      department: `งานธุรการ ${dept}`,
      address: addr,
      phone,
      number: "ภก 52906/",
      date,
      recipient: mayorTitle,
      numeralStyle: "thai",
      body: `## เรื่องเดิม
ตามหนังสือ ................................................................................ ที่ .............................. ลงวันที่ ........................................ เรื่อง ขอเชิญเข้าร่วมโครงการฝึกอบรม/สัมมนา ................................................................................ ระหว่างวันที่ .............................. ณ ................................................................................ นั้น

## ข้อเท็จจริง
ในการนี้ ${dept} พิจารณาแล้วเห็นว่าโครงการดังกล่าวเป็นประโยชน์ต่อการปฏิบัติงานราชการ จึงขออนุมัติให้บุคลากรเดินทางไปราชการเพื่อเข้าร่วมโครงการดังกล่าว จำนวน ........ ราย ดังนี้
1. ........................................................................ ตำแหน่ง ........................................................................

โดยประมาณการค่าใช้จ่ายในการเดินทางไปราชการ ดังนี้
| ที่ | รายการค่าใช้จ่าย | อัตรา (บาท) | จำนวน | รวมเป็นเงิน (บาท) |
| --- | --- | --- | --- | --- |
| 1 | ค่าเบี้ยเลี้ยงเดินทาง | 240.00 | ... วัน | 0.00 |
| 2 | ค่าเช่าที่พัก | 0.00 | ... คืน | 0.00 |
| 3 | ค่าพาหนะเดินทาง (ไป-กลับ) | 0.00 | 1 เที่ยว | 0.00 |
| 4 | ค่าลงทะเบียนฝึกอบรม (ถ้ามี) | 0.00 | 1 คน | 0.00 |
| **รวมประมาณการค่าใช้จ่ายทั้งสิ้น** | | | | **0.00** |

## ข้อระเบียบและกฎหมาย
ระเบียบกระทรวงมหาดไทยว่าด้วยค่าใช้จ่ายในการเดินทางไปราชการของเจ้าหน้าที่ท้องถิ่น พ.ศ. 2555 และที่แก้ไขเพิ่มเติม

## ข้อเสนอเพื่อพิจารณา
จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติให้เดินทางไปราชการและเบิกค่าใช้จ่ายตามระเบียบฯ ต่อไป`,
    });
  }
  if (presetId === "travel-reimburse") {
    return documentSchema.parse({
      type: "internal",
      subject: "ขออนุมัติเบิกค่าใช้จ่ายในการเดินทางไปราชการ (แบบ 8708)",
      organization: org,
      department: `งานธุรการ ${dept}`,
      address: addr,
      phone,
      number: "ภก 52906/",
      date,
      recipient: mayorTitle,
      numeralStyle: "thai",
      body: `## เรื่องเดิม
ตามคำสั่ง${org} ที่ ......../25.... ลงวันที่ ........................................ เรื่อง อนุญาตให้เดินทางไปราชการ เพื่อเข้าร่วม ................................................................................ ระหว่างวันที่ .............................. ณ ................................................................................ นั้น

## ข้อเท็จจริง
บัดนี้ ข้าพเจ้าได้เดินทางไปราชการตามคำสั่งดังกล่าวเสร็จเรียบร้อยแล้ว จึงขอเบิกค่าใช้จ่ายในการเดินทางไปราชการ (ตามแบบ 8708 และหลักฐานใบเสร็จรับเงินที่แนบมาพร้อมนี้) ดังรายละเอียดต่อไปนี้

| ที่ | รายการค่าใช้จ่าย | รายละเอียด / จำนวนวัน | จำนวนเงิน (บาท) |
| --- | --- | --- | --- |
| 1 | ค่าเบี้ยเลี้ยงเดินทาง | ... วัน × 240 บาท | 0.00 |
| 2 | ค่าเช่าที่พัก | ... คืน | 0.00 |
| 3 | ค่าพาหนะเดินทาง | ไป-กลับ ตามหลักฐานจริง | 0.00 |
| 4 | ค่าใช้จ่ายอื่นที่จำเป็น | (ถ้ามี) | 0.00 |
| **รวมเป็นเงินขอเบิกทั้งสิ้น (ศูนย์บาทถ้วน)** | | | **0.00** |

## ข้อเสนอเพื่อพิจารณา
จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติเบิกจ่ายเงินค่าใช้จ่ายในการเดินทางไปราชการ เป็นจำนวนเงินทั้งสิ้น 0.00 บาท (ศูนย์บาทถ้วน) ตามระเบียบฯ ต่อไป`,
    });
  }
  if (presetId === "house-rent") {
    return documentSchema.parse({
      type: "internal",
      subject: "ขออนุมัติเบิกจ่ายค่าเช่าบ้านพนักงานเทศบาล ประจำเดือน ..............................",
      organization: org,
      department: `งานธุรการ ${dept}`,
      address: addr,
      phone,
      number: "ภก 52906/",
      date,
      recipient: mayorTitle,
      numeralStyle: "thai",
      body: `ตามเทศบัญญัติงบประมาณรายจ่ายประจำปี พ.ศ. 2570 ${dept} แผนงานสังคมสงเคราะห์ งานบริหารทั่วไปเกี่ยวกับสังคมสงเคราะห์ รายจ่าย ค่าตอบแทน ประเภทรายจ่าย ค่าเช่าบ้าน

ตั้งไว้ | 72,000.00 บาท | โอนเพิ่ม | - บาท
โอนลด | - บาท | รวมเป็นเงิน | 72,000.00 บาท
เบิกจ่ายแล้ว | 0.00 บาท | คงเหลือ | 72,000.00 บาท

ด้วย ........................................................................ ตำแหน่ง ........................................................................ ยื่นแบบขอรับค่าเช่าบ้าน (แบบ 6005) เลขที่ ......../25.... ลงวันที่ ........................................ โดยยื่นเรื่องเช่าบ้าน/กู้ยืมเงินเพื่อปลูกสร้างบ้านจากธนาคาร ........................................................................ นั้น

ดังนั้น เห็นควรเบิกจ่ายเงินค่าเช่าบ้านพนักงานเทศบาล (แบบ 6006) ประจำเดือน .............................. เพื่อเบิกจ่ายให้แก่ ........................................................................ เป็นจำนวนเงิน .............................. บาท (............................................................) ตามระเบียบฯ ต่อไป

จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ และโปรดลงนามในฎีกาที่แนบเสนอมาพร้อมนี้`,
    });
  }
  if (presetId === "meeting-expense") {
    return documentSchema.parse({
      type: "internal",
      subject: "รายงานผลและขออนุมัติเบิกค่าใช้จ่ายในการประชุมราชการ",
      organization: org,
      department: `งานธุรการ ${dept}`,
      address: addr,
      phone,
      number: "ภก 52906/",
      date,
      recipient: mayorTitle,
      numeralStyle: "thai",
      body: `## เรื่องเดิม
ตามบันทึกข้อความ${dept} ที่ ......../25.... ลงวันที่ ........................................ ได้รับอนุมัติให้จัดการประชุม ................................................................................ ในวันที่ ........................................ เวลา ........ น. ณ ................................................................................ นั้น

## ข้อเท็จจริง
บัดนี้ ${dept} ${org} ได้ดำเนินการจัดประชุมดังกล่าวเสร็จเรียบร้อยแล้ว โดยมีผู้เข้าร่วมประชุมและเจ้าหน้าที่ที่เกี่ยวข้อง จำนวน ........ คน (ตามบัญชีลงชื่อและภาพถ่ายการประชุมที่แนบมาพร้อมนี้) จึงมีความประสงค์ขออนุมัติเบิกค่าใช้จ่ายในการประชุมราชการ ดังนี้

| ที่ | รายการ | จำนวน | ราคาต่อหน่วย (บาท) | จำนวนเงิน (บาท) |
| --- | --- | --- | --- | --- |
| 1 | ค่าอาหารว่างและเครื่องดื่ม (ไม่เกิน 50 บาท/คน/มื้อ) | ... ชุด | 50.00 | 0.00 |
| **รวมเป็นเงินทั้งสิ้น (ศูนย์บาทถ้วน)** | | | | **0.00** |

## ข้อเสนอเพื่อพิจารณา
จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติเบิกจ่ายเงินค่าใช้จ่ายในการประชุมราชการ เป็นจำนวนเงินทั้งสิ้น 0.00 บาท (ศูนย์บาทถ้วน) ตามระเบียบกระทรวงมหาดไทยว่าด้วยการเบิกค่าใช้จ่ายในการบริหารงานขององค์กรปกครองส่วนท้องถิ่น พ.ศ. 2562 ต่อไป`,
    });
  }
  if (presetId === "monthly-service-claim") {
    return documentSchema.parse({
      type: "internal",
      subject: "รายงานผลการปฏิบัติงาน ตรวจรับ และขอเบิกค่าจ้างเหมาบริการรายเดือน ประจำเดือน ..............................",
      organization: org,
      department: `งานธุรการ ${dept}`,
      address: addr,
      phone,
      number: "ภก 52906/",
      date,
      recipient: mayorTitle,
      numeralStyle: "thai",
      body: `## เรื่องเดิม
ตามสัญญาจ้างเหมาบริการบุคคลธรรมดา / ใบสั่งจ้าง เลขที่ ......../25.... ลงวันที่ ........................................ ${org} ได้ตกลงจ้าง ........................................................................ ปฏิบัติงาน ........................................................................ ในอัตราค่าจ้างเดือนละ .............................. บาท (............................................................) กำหนดจ่ายเงินเป็นรายเดือนนั้น

## ข้อเท็จจริง
บัดนี้ ผู้รับจ้างได้ปฏิบัติงานตามขอบเขตของงาน (TOR) ประจำงวดที่ ........ (เดือน ..............................) ตั้งแต่วันที่ 1 ถึงวันที่ ........ เดือน .............................. พ.ศ. 25.... เสร็จเรียบร้อยแล้ว และคณะกรรมการตรวจรับพัสดุ/ผู้ควบคุมงาน ได้ตรวจสอบผลการปฏิบัติงานและใบลงเวลาปฏิบัติงานแล้ว ปรากฏว่าถูกต้อง ครบถ้วนตามสัญญา ไม่มีค่าปรับ

## ข้อเสนอเพื่อพิจารณา
จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติเบิกจ่ายเงินค่าจ้างเหมาบริการ ประจำเดือน .............................. ให้แก่ ........................................................................ เป็นจำนวนเงินทั้งสิ้น .............................. บาท (............................................................) ตามระเบียบฯ ต่อไป`,
    });
  }
  return documentSchema.parse({
    type: "other",
    subject: "หนังสือยินยอมให้ใช้รถยนต์",
    organization: "เอกสารประกอบกรณีใช้รถร่วมบริการ",
    department: dept,
    address: addr,
    phone,
    date,
    numeralStyle: "thai",
    otherShowSignatures: true,
    signer: "........................................................",
    position: "เจ้าของกรรมสิทธิ์รถยนต์ (ผู้ยินยอม)",
    proposers: [{ name: "........................................................", position: "ผู้ขอใช้รถยนต์" }],
    body: `โดยหนังสือฉบับนี้ ข้าพเจ้า (นาย / นาง / นางสาว) ................................................................................
อยู่บ้านเลขที่ ...................... ถนน .................................... ตำบล .................................... อำเภอ .................................... จังหวัด .................................... โทรศัพท์ ................................................

ข้าพเจ้าทำหนังสือฉบับนี้ขึ้นเพื่อแสดงว่า ข้าพเจ้ายินยอมให้ (บริษัท/หจก.) ................................................................................ ใช้รถยนต์โดยสารไม่ประจำทาง หมายเลขทะเบียน ................................. ยี่ห้อ ............................ แบบ/รุ่น ............................ ปี .............. หมายเลขตัวรถ ............................................ หมายเลขเครื่องยนต์ ............................................ ในการปฏิบัติงานและใช้ในกิจกรรมต่าง ๆ ของกิจการ โดยผู้ใช้มีหน้าที่รับผิดชอบค่าใช้จ่ายต่าง ๆ ในการบำรุงรักษาตามสภาพ ค่าน้ำมันเชื้อเพลิง ค่าประกันภัย ค่าภาษี และค่าใช้จ่ายอื่น ๆ ที่เกี่ยวข้องและจำเป็น

เพื่อเป็นหลักฐาน ข้าพเจ้าจึงได้ลงลายมือชื่อไว้เป็นสำคัญต่อหน้าพยาน`,
  });
}
export type MinutesPartFilter = 'all' | 'attendance' | 'agenda' | 'minutes';
export function thaiDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const d = new Date(value + "T00:00:00+07:00");
  return isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "long", year: "numeric" }).format(d).replace("พ.ศ. ", "");
}
export function thaiDateWithWeekday(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const d = new Date(value + "T00:00:00+07:00");
  if (isNaN(d.getTime())) return "";
  const weekday = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", weekday: "long" }).format(d);
  const rest = thaiDate(value);
  return `${weekday}ที่ ${rest}`;
}
export function formatMeetingTime(value: string) {
  const t = value.trim();
  if (!t) return "";
  const normalized = t.replace(/:/g, ".");
  return normalized.endsWith("น.") ? normalized : `${normalized} น.`;
}
export function documentYear(date: string, mode: "calendar" | "fiscal") {
  const [year, month] = date.split("-").map(Number);
  return year + 543 + (mode === "fiscal" && month >= 10 ? 1 : 0);
}
export type DocumentCheck={id:string;section:string;label:string;complete:boolean};
export const NUMBER_REQUIRED_ISSUE="ตรวจและระบุเลขที่หนังสือจากทะเบียนของหน่วยงาน";
/** ใช้เกณฑ์เดียวกันสำหรับเปอร์เซ็นต์ หน้าตรวจทาน และการส่ง Drive; ช่องถ้ามีไม่นับจนเริ่มเพิ่มรายการ */
export function documentChecks(d:Draft):DocumentCheck[]{
 const checks:DocumentCheck[]=[];
 const check=(section:string,label:string,complete:unknown)=>checks.push({id:label,section,label,complete:!!complete});
 if(d.type==='blank'){
  check('header','ระบุชื่อร่างในรายการเอกสาร',d.subject.trim());
  if(d.confidentiality!=='ปกติ')check('header','เลขที่ชุดต้องไม่เกินจำนวนชุดทั้งหมด',d.secretSetNumber<=d.secretSetTotal);
  if(d.otherShowSignatures){check('signing','ระบุชื่อผู้ลงนาม',d.signer.trim());check('signing','ระบุตำแหน่งผู้ลงนาม',d.position.trim());}
  return checks;
 }
 if(d.type==='tor'){
  check('header','ระบุชื่องาน / พัสดุและวิธีจัดซื้อจัดจ้าง',d.subject.trim());
  check('body','ระบุข้อ 1 ความเป็นมา หรือข้อ 4 รายละเอียดคุณลักษณะ',d.torDoc.background.trim()||d.torDoc.specDetail.trim());
  if(d.confidentiality!=='ปกติ')check('header','เลขที่ชุดต้องไม่เกินจำนวนชุดทั้งหมด',d.secretSetNumber<=d.secretSetTotal);
  return checks;
 }
 if(d.type==='plan'){
  check('header','ระบุชื่อร่างแผนพัฒนาท้องถิ่น',d.subject.trim());
  check('body','ระบุรายการโครงการหรือครุภัณฑ์อย่างน้อย 1 รายการ',d.planDoc.items.some(it=>it.current.name.trim()||it.current.target.trim()));
  if(d.confidentiality!=='ปกติ')check('header','เลขที่ชุดต้องไม่เกินจำนวนชุดทั้งหมด',d.secretSetNumber<=d.secretSetTotal);
  return checks;
 }
 if(d.type==='withholding-tax'){
  check('header','ระบุชื่อส่วนราชการผู้มีหน้าที่หักภาษี',d.withholdingTaxDoc.payerName.trim());
  check('header','ระบุชื่อผู้ถูกหักภาษี ณ ที่จ่าย',d.withholdingTaxDoc.payeeName.trim());
  check('body','ระบุจำนวนเงินได้ที่จ่าย',d.withholdingTaxDoc.incomeAmount>0);
  return checks;
 }
 check('header','ระบุเรื่องหนังสือ',d.subject.trim());
 if(d.type!=='other')check('header','ระบุวันที่หนังสือก่อนตรวจทานและส่งออก',d.date);
 if(d.type!=='other')check(d.type==='stamped'?'signing':'header','ระบุส่วนราชการเจ้าของหนังสือ',d.organization.trim());
 check('body','ระบุเนื้อหาหนังสือ',bodySections(d).some(s=>s.text.trim()));
 if(!d.procurementSource&&d.proposers.length)check('signing','ระบุชื่อและตำแหน่งผู้เสนอเพิ่มเติมให้ครบ',d.proposers.every(p=>p.name.trim()&&p.position.trim()));
 if(!d.procurementSource&&d.opinions.length)check('signing','ระบุหัวข้อความเห็นทุกส่วน',d.opinions.every(p=>p.title.trim()));
 if(d.confidentiality!=='ปกติ')check('header','เลขที่ชุดต้องไม่เกินจำนวนชุดทั้งหมด',d.secretSetNumber<=d.secretSetTotal);
 if(['external','internal','stamped','memorandum'].includes(d.type))check('header','ระบุผู้รับหนังสือ',d.recipient.trim());
 if(['external','internal','stamped','order','certificate'].includes(d.type))check('header',NUMBER_REQUIRED_ISSUE,d.number.trim());
 if(!d.hideSignature&&(!d.procurementSource||['internal','memorandum','external','order','announcement'].includes(d.type)||d.layout==='procurement-inspection'||d.layout==='procurement-photos')&&(!['stamped','news','statement','minutes','other'].includes(d.type)||d.type==='other'&&d.otherShowSignatures)){
  check('signing','ระบุชื่อผู้ลงนาม',d.signer.trim());check('signing','ระบุตำแหน่งผู้ลงนาม',d.position.trim());
 }
 if(d.type==='external'){
  check('header','ระบุที่อยู่ส่วนราชการ',d.address.trim());check('signing','ตรวจคำลงท้ายตามฐานะผู้รับ',d.closing.trim());
 }
 if(d.type==='minutes'){
  if(d.minutesPack.enabled){
   check('header','เลือกเอกสารในชุดอย่างน้อย 1 ฉบับ',d.minutesPack.includeAttendance||d.minutesPack.includeAgenda||d.minutesPack.includeMinutes);
  }
  if(d.minutesMode==='agenda'){
   check('body','เพิ่มอย่างน้อยหนึ่งวาระการประชุม',d.meetingAgenda.length);
   for(const [i,a] of d.meetingAgenda.entries()){
    if(d.minutesPack.enabled){
     check('body',`วาระที่ ${i+1}: ระบุหัวข้อวาระ`,a.title.trim());
    }else{
     check('body',`วาระที่ ${i+1}: ระบุหัวข้อและข้ออภิปราย`,a.title.trim()&&(a.discussion.trim()||a.speeches?.some(s=>s.text.trim())||(a.torDetails&&d.minutesTor.sections.some(s=>s.body.trim()))));
    }
    for(const [j,s] of (a.speeches||[]).entries())check('body',`วาระที่ ${i+1} ผู้พูดที่ ${j+1}: ระบุชื่อและบทพูด`,s.speaker.trim()&&s.text.trim());
   }
   if(d.meetingAgenda.some(a=>a.torDetails))for(const [i,s] of d.minutesTor.sections.entries())check('body',`TOR หัวข้อที่ ${i+1}: ระบุหัวข้อและรายละเอียด`,s.title.trim()&&s.body.trim());
  }
  if(d.minutesAttendanceMode==='table'||d.minutesPack.enabled){
   check('attendees','เพิ่มผู้มาประชุมอย่างน้อยหนึ่งคนในตาราง',d.meetingMembers.some(m=>m.status==='present'&&m.name.trim()));
   for(const [i,m] of d.meetingMembers.entries())check('attendees',`ผู้เข้าประชุมที่ ${i+1}: ระบุชื่อและตำแหน่ง`,m.name.trim()&&(m.position.trim()||m.role.trim()));
  }else check('attendees','ระบุผู้มาประชุม',d.attendees.trim());
  for(const [i,m] of d.meetingSigners.entries())check('signing',`ผู้ลงนามท้ายรายงานที่ ${i+1}: ระบุชื่อและบทบาท`,m.name.trim()&&m.role.trim());
  const reqFields=[
   ['meetingNo','ครั้งที่ประชุม','header'],
   ['location','สถานที่ประชุม','header'],
   ['startTime','เวลาเริ่มประชุม','attendees'],
   ...(!d.minutesPack.enabled||d.minutesPack.includeMinutes?([['endTime','เวลาเลิกประชุม','signing'],['recorder','ผู้จดรายงานการประชุม','signing']] as const):[]),
  ] as const;
  for(const [field,label,section] of reqFields)check(section,'ระบุ'+label,d[field].trim());
 }
 if(d.type==='certificate'&&d.certificatePhotoArea)check('signing','ระบุชื่อผู้ได้รับการรับรองใต้ช่องรูปถ่าย',d.certificateRecipient.trim());
 return checks;
}
export function reviewIssues(d:Draft):string[]{return documentChecks(d).filter(c=>!c.complete).map(c=>c.label);}
/** อนุญาตเฉพาะขาดเลขทะเบียนอย่างเดียว ต้องเลือกยืนยันเอง และยังเป็นฉบับร่าง */
export function canUploadUnnumberedDraft(d:Draft){const issues=reviewIssues(d);return d.confidentiality==='ปกติ'&&!d.number.trim()&&issues.length===1&&issues[0]===NUMBER_REQUIRED_ISSUE;}
export function driveUploadAllowed(d:Draft,allowUnnumberedDraft=false){return d.confidentiality==='ปกติ'&&((d.status==='reviewed'&&reviewIssues(d).length===0)||(allowUnnumberedDraft&&canUploadUnnumberedDraft(d)));}
export const statusLabels = { draft: "ฉบับร่าง", reviewed: "ตรวจทานแล้ว" };
export function isLandscapeDraft(d: Pick<Draft, "type" | "layout">): boolean {
  return d.type === "plan" || d.layout === "asset-register-landscape";
}
export function numerals(value:string,style:Draft["numeralStyle"]) {
  if(style==="original") return value;
  const latin=value.replace(/[๐-๙]/g,c=>String("๐๑๒๓๔๕๖๗๘๙".indexOf(c)));
  return style==="arabic"?latin:latin.replace(/[0-9]/g,c=>"๐๑๒๓๔๕๖๗๘๙"[Number(c)]);
}
export type BodySection={title:string;text:string;speaker?:{name:string;role:string}};
export function bodySections(d:Draft):BodySection[] {
  if(d.type==='tor'){
    const t=d.torDoc;
    return [
      {title:'1. ความเป็นมา',text:t.background},
      {title:'2. วัตถุประสงค์',text:t.objectives},
      {title:'3. คุณสมบัติของผู้ยื่นราคา',text:t.qualifications},
      {title:'4. รายละเอียดคุณลักษณะเฉพาะของพัสดุที่จะดำเนินการจัดซื้อหรือขอบเขตของงาน',text:''},
      {title:'4.1 รายละเอียดคุณลักษณะเฉพาะ',text:t.specDetail},
      {title:'4.2 เงื่อนไขเฉพาะ',text:t.specialConditions},
      {title:'5. กำหนดเวลาส่งมอบพัสดุ/งาน',text:formatTorDeliveryText(t)},
      {title:'6. หลักเกณฑ์การพิจารณาคัดเลือกข้อเสนอ',text:formatTorEvaluationText(t)},
      {title:'7. วงเงินงบประมาณ/วงเงินที่ได้รับจัดสรร',text:formatTorBudgetText(t)},
      {title:'8. งวดงานและการจ่ายเงิน',text:t.paymentTerms},
      {title:'9. อัตราค่าปรับ',text:formatTorPenaltyText(t)},
      {title:'10. การกำหนดระยะเวลารับประกันความชำรุดบกพร่อง',text:t.warrantyTerms},
    ];
  }
  if(d.type==='minutes'&&d.minutesMode==='agenda') return [
    ...((d.minutesTor.appointmentNumber||d.minutesTor.appointmentDate||d.minutesTor.authority||d.minutesTor.budget||d.minutesTor.priceReference)&&d.meetingAgenda.some(a=>a.torDetails)?[{title:'ข้อมูลประกอบการพิจารณา',text:[d.minutesTor.appointmentNumber?'คำสั่งแต่งตั้งเลขที่ '+d.minutesTor.appointmentNumber:'',d.minutesTor.appointmentDate?'ลงวันที่ '+thaiDate(d.minutesTor.appointmentDate):'',d.minutesTor.authority?'ผู้แต่งตั้ง / หน่วยงาน '+d.minutesTor.authority:'',d.minutesTor.budget?'วงเงินงบประมาณ '+d.minutesTor.budget:'',d.minutesTor.priceReference?'แหล่งอ้างอิงราคา / มาตรฐาน '+d.minutesTor.priceReference:''].filter(Boolean).join('\n')}]:[]),
    {title:'',text:d.minutesIntroduction},
    ...d.meetingAgenda.flatMap((a,i)=>{
      const hasBody = a.discussion.trim() || (a.speeches||[]).some(s=>s.text.trim()) || (a.torDetails && d.minutesTor.sections.some(s=>s.body.trim())) || a.resolution.trim();
      return [
        {title:`ระเบียบวาระที่ ${i+1}  ${a.title}`,text:a.discussion.trim() || (d.minutesPack.enabled && !hasBody ? '-ไม่มี-' : '')},
        ...(a.torDetails?torDetailSections(d):[]),
        ...(a.speeches||[]).map(s=>({speaker:{name:s.speaker,role:s.role},title:[s.role,s.speaker?'('+s.speaker+')':''].filter(Boolean).join(' '),text:s.text})),
        ...(a.resolution.trim()?[{title:a.resolutionLabel,text:a.resolution}]:[]),
      ];
    }),
  ];
  return d.bodyMode==="free"?[{title:"",text:d.body}]:[
  {title:"เรื่องเดิม",text:d.background},
  {title:"ข้อเท็จจริง",text:d.facts},
  {title:"ข้อระเบียบ/กฎหมาย",text:d.legalBasis},
  {title:"ข้อพิจารณา",text:d.consideration},
  {title:"",text:d.proposal}]; }
