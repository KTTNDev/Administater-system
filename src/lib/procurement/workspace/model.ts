import {z} from 'zod';
import {AgencyConfigSchema, BudgetLineSchema, PersonSchema, VendorSchema, ProcurementCaseInputSchema} from '../schema';
import {defaultAgency} from '../presets/default-agency';
import {computeProcurementCase} from '../calculations';
import {validateProcurementCase} from '../validator';
import {MEMO_TRACK, suggestNextNumber, type NumberTrack} from '../numbering';
import {addCalendarDays, nextWorkingDay} from '../holidays';
import {BINDER_IDS, buildBinderManifest} from '../manifest';
import type {AgencyConfig, ProcurementCaseInput, ValidationIssue} from '../types';

// Drafts deliberately permit blanks. Only the unmodified Phase 1 schema can authorize export.
export const SIGNATORIES = {procurementOfficer:'ผู้เสนอ',divisionDirector:'ผู้อำนวยการกอง',municipalClerk:'ปลัด / ผู้ปฏิบัติราชการแทน',mayor:'นายก / ผู้ปฏิบัติราชการแทน'} as const;
const blankPerson = (id:string) => ({id,fullName:'',position:''});
const draftPerson = PersonSchema.extend({fullName:z.string(),position:z.string()});
const cleanDigits = (maxLen?: number) => (v: unknown) => {
  if (typeof v !== 'string') return v;
  const normalized = v
    .replace(/[๐-๙]/g, d => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)))
    .replace(/[\s-]+/g, '');
  return maxLen ? normalized.slice(0, maxLen) : normalized;
};
const draftEntry = z.object({runningNo:z.preprocess(cleanDigits(),z.string().regex(/^\d*$/)).optional(),date:z.string().optional(),unreserved:z.boolean().optional()});
const blankOrDate = z.string().refine(s=>!s||/^\d{4}-\d{2}-\d{2}$/.test(s));
export const DraftCaseSchema = ProcurementCaseInputSchema.extend({
  purposeText:z.string(),projectTitleShort:z.string().optional(),
  budgetLine:BudgetLineSchema.extend({planName:z.string(),workName:z.string(),categoryGroup:z.string(),categoryType:z.string(),councilMeetingDate:blankOrDate.optional()}),
  vendor:VendorSchema.extend({shopName:z.string(),contactPersonName:z.string(),address:z.string(),phone:z.string(),taxId:z.preprocess(cleanDigits(13),z.string().regex(/^\d{0,13}$/)),smeExpiryDate:blankOrDate.optional()}),
  items:z.array(z.object({id:z.string().min(1),description:z.string(),quantity:z.number().finite().nonnegative(),unit:z.string(),durationQty:z.number().finite().nonnegative().optional(),durationUnit:z.string().max(40).optional(),unitPrice:z.number().finite().nonnegative(),pricingMode:z.enum(['UNIT','LUMP_SUM']).optional(),lumpSumTotal:z.number().finite().nonnegative().optional(),subItems:z.array(z.string().max(1000)).max(100).optional(),subItemDetails:z.array(z.object({quantity:z.number().finite().nonnegative().optional(),unit:z.string().max(80).optional(),unitPrice:z.number().finite().nonnegative().optional(),total:z.number().finite().nonnegative().optional()}).nullable()).max(100).optional()})).max(1000),
  inspectors:z.array(z.object({personId:z.string().optional(),fullName:z.string(),position:z.string(),role:z.enum(['INSPECTOR','CHAIRPERSON','MEMBER'])})).max(3),
  specAssignees:z.array(z.object({personId:z.string().optional(),fullName:z.string(),position:z.string(),role:z.enum(['INSPECTOR','CHAIRPERSON','MEMBER'])})).max(15).optional(),
  signatories:z.object({procurementOfficer:draftPerson,divisionDirector:draftPerson,municipalClerk:draftPerson,mayor:draftPerson}),
  docs:z.object({
    ...Object.fromEntries(MEMO_TRACK.map(k=>[k,draftEntry])) as Record<typeof MEMO_TRACK[number],typeof draftEntry>,
    doc2_assignSpec:draftEntry.extend({docFormat:z.enum(['MEMO','ORDER']).optional(),yearBE:z.number().optional(),includeItemsInOrder:z.boolean().optional()}),
    doc6_2_inspectorOrder:draftEntry.extend({yearBE:z.number().optional()}),
    doc8_winnerAnnouncement:z.object({registryLogNo:z.preprocess(cleanDigits(),z.string().regex(/^\d*$/)).optional(),date:blankOrDate.optional(),unreserved:z.boolean().optional()}),
    doc9_contractNotice:draftEntry,doc10_purchaseOrder:draftEntry.extend({fiscalYearBE:z.number().optional()}),
    laasPurchaseReportNo:z.string().optional(),laasContractNo:z.string().optional(),laasDate:blankOrDate.optional(),egpProjectNo:z.string().optional(),inspectionControlNo:z.string().optional(),
  }),
  torConfig:z.object({backgroundText:z.string().max(4000).optional(),objectiveText:z.string().max(2000).optional(),deliveryScheduleText:z.string().max(1000).optional(),paymentText:z.string().max(1000).optional()}).optional(),
  negotiationRecord:z.object({enabled:z.boolean(),quotationDate:blankOrDate.optional(),negotiationDate:blankOrDate.optional(),outcome:z.enum(['CONFIRM_PRICE','REDUCE_PRICE','BLANK']).optional(),reducedPrice:z.number().finite().nonnegative().optional()}).optional(),
  poAttachment:z.object({enabled:z.boolean(),title:z.string().max(300).optional(),specificDetails:z.string().max(4000).optional(),clauses:z.array(z.string().max(1000)).max(30).optional()}).optional(),
  inspectionResult:z.object({isCorrect:z.boolean(),isComplete:z.boolean(),hasPenalty:z.boolean(),deliveryDate:blankOrDate.optional(),includeChecklistCover:z.boolean().optional(),includeDeliveryNoteDraft:z.boolean().optional(),itemChecks:z.record(z.string(),z.boolean()).optional()}),
});
export type DraftCase = z.infer<typeof DraftCaseSchema>;
export const MasterSchema = z.object({agency:AgencyConfigSchema,people:z.array(PersonSchema),vendors:z.array(VendorSchema),budgetLines:z.array(BudgetLineSchema),signatories:z.object({procurementOfficer:z.string(),divisionDirector:z.string(),municipalClerk:z.string(),mayor:z.string()})});
export type WorkspaceMaster = z.infer<typeof MasterSchema>;
export const emptyMaster = ():WorkspaceMaster => ({agency:structuredClone(defaultAgency),people:[],vendors:[],budgetLines:[],signatories:{procurementOfficer:'',divisionDirector:'',municipalClerk:'',mayor:''}});
export const PdfDefaultsSchema = z.object({duplicateCopies:z.boolean(),includeDividers:z.boolean(),includeCoverChecklist:z.boolean(),includeExternalFiles:z.boolean().default(true),routingStripMode:z.enum(['FIRST_COPY_ONLY','ALL_COPIES','NONE'])});
export const pdfDefaults = {duplicateCopies:true,includeDividers:true,includeCoverChecklist:false,includeExternalFiles:true,routingStripMode:'FIRST_COPY_ONLY' as const};
export const EXTERNAL_DOC_SLOTS = [...BINDER_IDS, 'OTHER'] as const;
export type ExternalDocSlot = typeof EXTERNAL_DOC_SLOTS[number];
export const ExternalFileSchema = z.object({
  id: z.string().uuid(),
  slotId: z.enum(EXTERNAL_DOC_SLOTS),
  name: z.string().min(1).max(240),
  originalName: z.string().min(1).max(240).optional(),
  label: z.string().max(240).default(''),
  pages: z.number().int().positive().max(200),
  bytes: z.number().int().positive(),
  uploadedAt: z.string(),
  includeInExport: z.boolean().default(true),
});
export type ExternalFile = z.infer<typeof ExternalFileSchema>;
const LEGACY_STATUS_MAP:Record<string,string>={
  RESERVING_NUMBERS:'PREPARING_APPROVAL',
  READY_TO_GENERATE:'PREPARING_APPROVAL',
  DRAFTED:'ROUTING_SIGNATURES',
  COMPLETED:'COMPLETED',
};
export const CaseWorkStatusSchema = z.preprocess(
  v => (typeof v === 'string' && v in LEGACY_STATUS_MAP ? LEGACY_STATUS_MAP[v] : v),
  z.enum(['PREPARING_APPROVAL','ROUTING_SIGNATURES','ACCRUAL_DEBT','PAYMENT_VOUCHER','COMPLETED']),
);
export type CaseWorkStatus = z.infer<typeof CaseWorkStatusSchema>;
export const WorkflowStageReminderSchema = z.object({
  stage: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  enabled: z.boolean().default(false),
  remindDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(''),
  note: z.string().max(300).default(''),
  lastNotifiedAt: z.string().optional(),
});
export type WorkflowStageReminder = z.infer<typeof WorkflowStageReminderSchema>;

export const CaseTrackerSchema = z.object({
  status:CaseWorkStatusSchema.default('PREPARING_APPROVAL'),
  workMonth:z.string().regex(/^(\d{4}-\d{2})?$/).default(''),
  exportSignDate:z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(''),
  hardDeadline:z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional(),
  sortOrder:z.number().int().positive().max(99999).nullable().default(null),
  note:z.string().max(1000).default(''),
  workflowReminders:z.array(WorkflowStageReminderSchema).max(4).default([]),
});
export type CaseTracker = z.infer<typeof CaseTrackerSchema>;
export const defaultCaseTracker = ():CaseTracker => ({status:'PREPARING_APPROVAL',workMonth:'',exportSignDate:'',hardDeadline:'',sortOrder:null,note:'',workflowReminders:[]});
export const StoredCaseSchema = z.object({caseInput:DraftCaseSchema,agency:AgencyConfigSchema,version:z.number().int().nonnegative(),updatedAt:z.string(),dueAcknowledged:z.boolean().default(false),pdfDefaults:PdfDefaultsSchema.default(pdfDefaults),tracker:CaseTrackerSchema.default({status:'PREPARING_APPROVAL',workMonth:'',exportSignDate:'',hardDeadline:'',sortOrder:null,note:'',workflowReminders:[]}),externalFiles:z.array(ExternalFileSchema).max(100).default([])});
export type StoredCase = z.infer<typeof StoredCaseSchema>;
export interface RegistryEntry {track:NumberTrack;yearBE:number;runningNo:string}
export const RegistrySchema = z.array(z.object({track:z.enum(['INTERNAL_MEMO','MUNICIPAL_ORDER','ANNOUNCEMENT','EXTERNAL_LETTER','PURCHASE_ORDER']),yearBE:z.number().int(),runningNo:z.string().regex(/^\d+$/)}));
export const defaultPurposeForType = (type:'BUY'|'HIRE'|'RENT', divisionName:string) =>
  type==='BUY'
    ? `เพื่อใช้ในการปฏิบัติงานและให้บริการประชาชนของ${divisionName}`
    : type==='RENT'
      ? `เพื่อใช้ในการจัดกิจกรรมและการปฏิบัติงานของ${divisionName} ให้เป็นไปด้วยความเรียบร้อย`
      : `เพื่อให้การดำเนินงานและบำรุงรักษาทรัพย์สินของ${divisionName} เป็นไปด้วยความเรียบร้อย`;
export function newCase(master=emptyMaster(), procurementType:'BUY'|'HIRE'|'RENT'='BUY'):StoredCase {
  const defaultFiscalYear=new Date().getFullYear()+543+(new Date().getMonth()>=9?1:0);
  const buyCategories=new Set(['ค่าวัสดุ','ค่าครุภัณฑ์']);
  const hireCategories=new Set(['ค่าใช้สอย','ค่าที่ดินและสิ่งก่อสร้าง']);
  const matchedBudget=master.budgetLines.find(b=>procurementType==='BUY'?buyCategories.has(b.categoryGroup):hireCategories.has(b.categoryGroup));
  const fallbackBudget=master.budgetLines[0];
  const budgetLine=matchedBudget
    ? structuredClone(matchedBudget)
    : procurementType==='BUY'&&fallbackBudget
      ? structuredClone(fallbackBudget)
      : {
          id:crypto.randomUUID(),
          fiscalYearBE:fallbackBudget?.fiscalYearBE??defaultFiscalYear,
          planName:fallbackBudget?.planName??'',
          workName:fallbackBudget?.workName??'',
          categoryGroup:procurementType==='BUY'?'ค่าวัสดุ':'ค่าใช้สอย',
          categoryType:procurementType==='BUY'?'':procurementType==='RENT'?'รายจ่ายเกี่ยวเนื่องกับการปฏิบัติราชการที่ไม่เข้าลักษณะรายจ่ายงบรายจ่ายอื่น ๆ':'รายจ่ายเพื่อให้ได้มาซึ่งบริการ',
          allocatedAmount:0,transferInAmount:0,transferOutAmount:0,
        };
  const input:DraftCase = {
    id:crypto.randomUUID(),procurementType,penaltyRatePercent:procurementType==='BUY'?.2:.1,workflowModeOverride:'AUTO',itemDisplayMode:'AUTO',itemDetailScope:'COUNT_ONLY',itemListStyle:'NUMBERED',manualDocumentOverrides:[],
    budgetLine,
    budgetSpentBefore:0,purposeText:defaultPurposeForType(procurementType,master.agency.divisionName),
    items:[{id:crypto.randomUUID(),description:'',quantity:1,unit:procurementType==='BUY'?'ชิ้น':procurementType==='RENT'?'รายการ':'งาน',unitPrice:0}],
    vendor:structuredClone(master.vendors[0]??{id:crypto.randomUUID(),shopName:'',contactPersonName:'',contactPersonTitle:'ผู้จัดการ',businessTypeTag:procurementType==='BUY'?'ขายส่ง,ขายปลีก,ให้บริการ,ผู้ผลิต':'ให้บริการ',address:'',phone:'',taxId:'',isVatRegistered:true,isSmeRegistered:false}),
    deliveryDays:3,installmentCount:1,warrantyYears:null,warrantyText:'',minPenaltyPerDay:100,inspectorMode:'SINGLE',inspectors:[{fullName:'',position:'',role:'INSPECTOR'}],
    inspectionResult:{isCorrect:true,isComplete:true,hasPenalty:false},
    signatories:Object.fromEntries(Object.keys(SIGNATORIES).map(k=>[k,structuredClone(master.people.find(p=>p.id===master.signatories[k as keyof typeof SIGNATORIES])??blankPerson(k))])) as DraftCase['signatories'],
    docs:{...Object.fromEntries(MEMO_TRACK.map(k=>[k,{runningNo:'',date:''}])) as Pick<DraftCase['docs'],typeof MEMO_TRACK[number]>,doc6_2_inspectorOrder:{},doc8_winnerAnnouncement:{},doc9_contractNotice:{},doc10_purchaseOrder:{}},attachments:{photoPaths:[]},
  };
  return {caseInput:input,agency:structuredClone(master.agency),version:0,updatedAt:'',dueAcknowledged:false,pdfDefaults:{...pdfDefaults},tracker:defaultCaseTracker(),externalFiles:[]};
}
export const TIMELINE = [
  ['1','doc1_approvePrinciple','ขออนุมัติหลักการ',1,'INTERNAL_MEMO'],['2','doc2_assignSpec','มอบหมายกำหนดคุณลักษณะ',1,'INTERNAL_MEMO'],['3','doc3_reportSpec','รายงานกำหนดคุณลักษณะ',1,'INTERNAL_MEMO'],
  ['6.1','doc6_1_purchaseRequest','รายงานขอซื้อ / จ้าง',2,'INTERNAL_MEMO'],['6.2','doc6_2_inspectorOrder','คำสั่งแต่งตั้งผู้ตรวจรับ',2,'MUNICIPAL_ORDER'],['7','doc7_evalReport','รายงานพิจารณาผล',2,'INTERNAL_MEMO'],['8','doc8_winnerAnnouncement','ทะเบียนประกาศ (ไม่พิมพ์เลข)',2,'ANNOUNCEMENT'],['9','doc9_contractNotice','หนังสือแจ้งผู้ชนะ',2,'EXTERNAL_LETTER'],['10','doc10_purchaseOrder','ใบสั่งซื้อ / จ้าง',2,'PURCHASE_ORDER'],
  ['11.1','doc11_1_inspectionReport','รายงานผลตรวจรับ',3,'INTERNAL_MEMO'],['12','doc12_finalSummary','รายละเอียดวิธีการ / ตั้งหนี้',3,'INTERNAL_MEMO'],['13','doc13_disbursement','ขออนุมัติเบิกจ่ายเงิน',4,'INTERNAL_MEMO'],
] as const;
export type TimelineKey = typeof TIMELINE[number][1];
export function cleanForExport(input:DraftCase):unknown {
  // Optional blanks are omitted, never replaced with fake dates or numbers.
  const normalizeField = (k: string, val: unknown): unknown => {
    if (typeof val === 'string' && (k === 'taxId' || k === 'runningNo' || k === 'registryLogNo')) {
      return val.replace(/[๐-๙]/g, d => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d))).replace(/[\s-]+/g, '');
    }
    return val;
  };
  const clean=(v:unknown):unknown=>Array.isArray(v)?v.map(clean):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,val])=>[k,normalizeField(k,val)]).filter(([k,val])=>val!==''||!['date','runningNo','registryLogNo','laasDate','laasPurchaseReportNo','laasContractNo','egpProjectNo','inspectionControlNo','deliveryDate','smeExpiryDate','projectTitleShort','warrantyText','councilSessionText','councilMeetingDate','budgetRefNo','projectItemName','customBudgetBasis'].includes(String(k))).map(([k,val])=>[k,clean(val)])):v;
  const cleaned=clean(input) as Record<string,unknown>;
  if(Array.isArray(cleaned.specAssignees)){
    const valid=(cleaned.specAssignees as Array<{fullName?:string;position?:string}>).filter(m=>m&&m.fullName?.trim()&&m.position?.trim());
    if(valid.length)cleaned.specAssignees=valid;
    else delete cleaned.specAssignees;
  }
  if(cleaned.specAttachment&&typeof cleaned.specAttachment==='object'){
    const sa=cleaned.specAttachment as {mode?:string;title?:string;sections?:Array<{id?:string;heading?:string;details?:string}>};
    if(!sa.mode||sa.mode==='NONE'){
      delete cleaned.specAttachment;
    }else{
      if(!sa.title||!sa.title.trim())delete sa.title;
      if(Array.isArray(sa.sections)){
        sa.sections=sa.sections.filter(sec=>sec&&(sec.heading?.trim()||sec.details?.trim()));
      }
    }
  }
  if(Array.isArray(cleaned.torExtraConditions)){
    const valid=(cleaned.torExtraConditions as unknown[]).filter((s): s is string => typeof s==='string' && s.trim().length>0).map(s=>s.trim());
    if(valid.length)cleaned.torExtraConditions=valid;
    else delete cleaned.torExtraConditions;
  }
  return cleaned;
}
export function evaluateDraft(input:DraftCase){
  const parsed=ProcurementCaseInputSchema.safeParse(cleanForExport(input));
  const issues:ValidationIssue[]=parsed.success?[]:parsed.error.issues.map(i=>({code:'MISSING_OR_INVALID',severity:'ERROR',docIds:[],field:i.path.join('.'),messageTh:`${fieldLabel(i.path.join('.'))}: ยังไม่ครบหรือรูปแบบไม่ถูกต้อง กรุณาตรวจข้อมูล`}));
  if(!parsed.success&&!input.docs.doc1_approvePrinciple.date&&!input.docs.doc1_approvePrinciple.unreserved){
    issues.push({code:'MISSING_REFERENCE',severity:'ERROR',docIds:['1'],field:'docs.doc1_approvePrinciple.date',messageTh:'เอกสาร 1 ยังไม่ระบุวันที่'});
  }
  let computed:ReturnType<typeof computeProcurementCase>|null=null;
  if(parsed.success)try{computed=computeProcurementCase(parsed.data);issues.push(...validateProcurementCase(computed));}catch(e){issues.push({code:'CALCULATION',severity:'ERROR',docIds:['10'],field:'docs.doc10_purchaseOrder.date',messageTh:e instanceof Error?e.message:'คำนวณไม่ได้'});}
  if(computed){
    const generated=new Set(buildBinderManifest(computed).filter(r=>r.source==='GENERATED').map(r=>String(r.docId)));
    for(const [docId,key] of TIMELINE)if(generated.has(docId)||['6.2','10'].includes(docId)){
      const row=input.docs[key],number='registryLogNo' in row?row.registryLogNo:('runningNo' in row?row.runningNo:undefined);
      const isUnreserved=Boolean(row.unreserved);
      const checks:Array<[string,string|undefined]> = key==='doc8_winnerAnnouncement' ? [['date',row.date]] : [['date',row.date],['runningNo',number]];
      for(const [field,value] of checks){
        if(!value){
          if(isUnreserved){
            if(field==='runningNo'||key==='doc8_winnerAnnouncement')issues.push({code:'UNRESERVED_NUMBER',severity:'INFO',docIds:[docId],field:`docs.${key}.${field}`,messageTh:`เอกสาร ${docId} ยังไม่ได้จองเลข (เว้นจุดไข่ปลาไว้เติมภายหลัง)`});
          }else{
            issues.push({code:'MISSING_REFERENCE',severity:'ERROR',docIds:[docId],field:`docs.${key}.${field}`,messageTh:`เอกสาร ${docId} ยังไม่ระบุ${field==='date'?'วันที่':'เลขที่ / เลขทะเบียน'}`});
          }
        }
      }
    }
    if(input.docs.doc2_assignSpec.docFormat==='ORDER'&&!input.docs.doc2_assignSpec.yearBE)issues.push({code:'MISSING_REFERENCE',severity:'ERROR',docIds:['2'],field:'docs.doc2_assignSpec.yearBE',messageTh:'กรอกปี พ.ศ. ของคำสั่งแต่งตั้งเจ้าหน้าที่กำหนดคุณลักษณะ'});
    if(!input.docs.doc6_2_inspectorOrder.yearBE)issues.push({code:'MISSING_REFERENCE',severity:'ERROR',docIds:['6.2'],field:'docs.doc6_2_inspectorOrder.yearBE',messageTh:'กรอกปี พ.ศ. ของคำสั่งแต่งตั้งผู้ตรวจรับ'});
    if(!input.docs.doc10_purchaseOrder.fiscalYearBE)issues.push({code:'MISSING_REFERENCE',severity:'ERROR',docIds:['10'],field:'docs.doc10_purchaseOrder.fiscalYearBE',messageTh:'กรอกปีงบประมาณของใบสั่งซื้อ / จ้าง'});
  }
  return {computed,issues};
}
export function fieldLabel(path:string){
  const fields:Record<string,string>={fullName:'ชื่อ-สกุล',position:'ตำแหน่ง',shopName:'ชื่อร้าน',contactPersonName:'ผู้ติดต่อ',address:'ที่อยู่',phone:'โทรศัพท์',taxId:'เลขผู้เสียภาษี 13 หลัก',fiscalYearBE:'ปีงบประมาณ',yearBE:'ปี พ.ศ.',planName:'แผนงาน',workName:'งาน',categoryGroup:'หมวดรายจ่าย',categoryType:'ประเภทรายจ่าย',allocatedAmount:'วงเงินตั้งไว้',transferInAmount:'โอนเพิ่ม',transferOutAmount:'โอนลด',description:'รายละเอียดสินค้า',quantity:'จำนวน',unit:'หน่วย',unitPrice:'ราคาต่อหน่วย',purposeText:'เหตุผลและความจำเป็น',budgetSpentBefore:'เบิกแล้วก่อนรายการนี้',date:'วันที่',runningNo:'เลขที่หนังสือ',deliveryDays:'จำนวนวันส่งมอบ',installmentCount:'จำนวนงวดงาน',warrantyText:'ระยะเวลารับประกันความชำรุดบกพร่อง',penaltyRatePercent:'อัตราค่าปรับ',minPenaltyPerDay:'ค่าปรับขั้นต่ำ',deliveryDate:'วันที่ส่งมอบจริง',smeExpiryDate:'วันหมดอายุ SME'};
  const parts=path.split('.'),last=parts.at(-1)!,prefix=parts[0]==='signatories'?SIGNATORIES[parts[1] as keyof typeof SIGNATORIES]:parts[0]==='items'?`รายการ ${Number(parts[1])+1}`:parts[0]==='inspectors'?`ผู้ตรวจรับ ${Number(parts[1])+1}`:parts[0]==='docs'?`เอกสาร ${TIMELINE.find(r=>r[1]===parts[1])?.[0]??'LAAS / e-GP'}`:parts[0]==='vendor'?'ร้านค้า':parts[0]==='budgetLine'?'งบประมาณ':'';
  return [prefix,fields[last]??'ข้อมูลหลัก'].filter(Boolean).join(' · ');
}
export function cloneCaseSafely(source:StoredCase):StoredCase {
  const result=structuredClone(source),blank=newCase();result.caseInput.id=crypto.randomUUID();result.caseInput.docs=blank.caseInput.docs;result.caseInput.attachments={photoPaths:[]};result.caseInput.inspectionResult={isCorrect:true,isComplete:true,hasPenalty:false};result.caseInput.budgetSpentBefore=0;result.version=0;result.updatedAt='';result.dueAcknowledged=false;result.tracker=defaultCaseTracker();result.externalFiles=[];return result;
}
/** Creates the next monthly installment claim from an existing service/hire contract while preserving the original PO/contract reference and clearing inspection/disbursement running numbers. */
export function cloneNextMonthlyInstallment(source:StoredCase):StoredCase {
  const result=structuredClone(source);
  const thaiMonths=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const curMonth=result.tracker?.workMonth||result.caseInput.docs.doc11_1_inspectionReport.date?.slice(0,7)||result.caseInput.docs.doc10_purchaseOrder.date?.slice(0,7)||new Date().toISOString().slice(0,7);
  const [yNum,mNum]=curMonth.split('-').map(Number);
  const nextDateObj=new Date(Date.UTC(yNum||new Date().getFullYear(),(mNum||1),1));
  const nextYear=nextDateObj.getUTCFullYear();
  const nextMonthIdx=nextDateObj.getUTCMonth(); // 0-11
  const nextMonthKey=`${nextYear}-${String(nextMonthIdx+1).padStart(2,'0')}`;
  const lastDayOfMonth=new Date(Date.UTC(nextYear,nextMonthIdx+1,0));
  const lastDayIso=lastDayOfMonth.toISOString().slice(0,10);
  const inspectIso=nextWorkingDay(lastDayIso);
  const nextMonthLabel=`${thaiMonths[nextMonthIdx]} ${nextYear+543}`;

  const rawTitle=(result.caseInput.projectTitleShort||'').trim();
  const instMatch=rawTitle.match(/\(งวดที่\s*(\d+)[^)]*\)\s*$/);
  const nextInstNo=instMatch?Number(instMatch[1])+1:2;
  const baseTitle=instMatch?rawTitle.replace(/\s*\(งวดที่\s*\d+[^)]*\)\s*$/,'').trim():rawTitle;
  result.caseInput.projectTitleShort=`${baseTitle} (งวดที่ ${nextInstNo} ประจำเดือน ${nextMonthLabel})`.trim();

  result.caseInput.id=crypto.randomUUID();
  result.caseInput.docs.doc11_1_inspectionReport={runningNo:'',date:inspectIso,unreserved:true};
  result.caseInput.docs.doc12_finalSummary={runningNo:'',date:inspectIso,unreserved:true};
  result.caseInput.docs.doc13_disbursement={runningNo:'',date:inspectIso,unreserved:true};
  result.caseInput.attachments={photoPaths:[]};
  result.caseInput.inspectionResult={isCorrect:true,isComplete:true,hasPenalty:false,deliveryDate:lastDayIso};
  result.version=0;
  result.updatedAt='';
  result.dueAcknowledged=false;
  result.externalFiles=[];
  result.tracker={
    ...defaultCaseTracker(),
    workMonth:nextMonthKey,
    note:`เบิกจ่ายงวดที่ ${nextInstNo} ประจำเดือน ${nextMonthLabel}`,
  };
  return result;
}
export function getTimelineTrack(input:DraftCase,key:TimelineKey,defaultTrack:NumberTrack):NumberTrack{
  if(key==='doc2_assignSpec'&&input.docs.doc2_assignSpec.docFormat==='ORDER')return 'MUNICIPAL_ORDER';
  return defaultTrack;
}
export function registryEntries(input:DraftCase):RegistryEntry[]{
  return TIMELINE.flatMap(([,key,, ,defaultTrack])=>{const track=getTimelineTrack(input,key,defaultTrack),row=input.docs[key],runningNo=key==='doc8_winnerAnnouncement'?input.docs.doc8_winnerAnnouncement.registryLogNo:('runningNo' in row?row.runningNo:undefined),yearBE=key==='doc10_purchaseOrder'?input.docs.doc10_purchaseOrder.fiscalYearBE:key==='doc6_2_inspectorOrder'?input.docs.doc6_2_inspectorOrder.yearBE:key==='doc2_assignSpec'&&input.docs.doc2_assignSpec.docFormat==='ORDER'?(input.docs.doc2_assignSpec.yearBE??(row.date?Number(row.date.slice(0,4))+543:undefined)):row.date?Number(row.date.slice(0,4))+543:undefined;return runningNo&&/^\d+$/.test(runningNo)&&yearBE?[{track,yearBE,runningNo}]:[];});
}
export function suggestNumbers(input:DraftCase,registry:RegistryEntry[]){
  const result=structuredClone(input),used=[...registry,...registryEntries(input)];
  for(const [,key,,,defaultTrack] of TIMELINE){
    const track=getTimelineTrack(result,key,defaultTrack),row=result.docs[key],f=key==='doc8_winnerAnnouncement'?'registryLogNo':'runningNo',record=row as Record<string,string|number|boolean|undefined>;
    if(record.unreserved||record[f])continue;
    const year=key==='doc10_purchaseOrder'?(result.docs.doc10_purchaseOrder.fiscalYearBE??result.budgetLine.fiscalYearBE):key==='doc6_2_inspectorOrder'?(result.docs.doc6_2_inspectorOrder.yearBE??(row.date?Number(row.date.slice(0,4))+543:undefined)):key==='doc2_assignSpec'&&result.docs.doc2_assignSpec.docFormat==='ORDER'?(result.docs.doc2_assignSpec.yearBE??(row.date?Number(row.date.slice(0,4))+543:undefined)):row.date?Number(row.date.slice(0,4))+543:undefined;
    if(!year)continue;const runningNo=suggestNextNumber(used,track,year);record[f]=runningNo;used.push({track,yearBE:year,runningNo});
  }return result;
}
export function smartTimeline(input:DraftCase){
  const result=structuredClone(input),start=result.docs.doc1_approvePrinciple.date;
  if(!start)throw Error('กรอกวันเริ่มต้นของเอกสาร 1 ก่อน');
  let prior=start;
  for(const [,key,,stage] of TIMELINE){const row=result.docs[key];if(!row.date){const target=stage===1?prior:stage===2?result.docs.doc3_reportSpec.date!:stage===3?addCalendarDays(result.docs.doc10_purchaseOrder.date!,result.deliveryDays):result.docs.doc12_finalSummary.date!;row.date=nextWorkingDay(target>prior?target:prior);}prior=row.date;}
  result.docs.laasDate ||= result.docs.doc6_1_purchaseRequest.date;
  if(result.docs.doc2_assignSpec.docFormat==='ORDER'&&result.docs.doc2_assignSpec.date){
    result.docs.doc2_assignSpec.yearBE ||= Number(result.docs.doc2_assignSpec.date.slice(0,4))+543;
  }
  result.docs.doc6_2_inspectorOrder.yearBE ||= Number(result.docs.doc6_2_inspectorOrder.date!.slice(0,4))+543;
  result.docs.doc10_purchaseOrder.fiscalYearBE ||= result.budgetLine.fiscalYearBE;
  return result;
}
