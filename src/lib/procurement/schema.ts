import { z } from 'zod';
import { APPENDIX_LAYOUTS } from '../appendix-layout';
export const ISODateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => { const d = new Date(s + 'T00:00:00Z'); return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s && s >= '1900-01-01' && s <= '2199-12-31'; }, 'วันที่ ISO ไม่ถูกต้อง');
const text = z.string().trim().min(1), money = z.number().finite().nonnegative().max(999999999.99).refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 0.0001, 'จำนวนเงินไม่เกินสองตำแหน่ง');
export const AgencyConfigSchema = z.object({ municipalityName: text, officeTitle: text, divisionName: text, sectionName: text, subDepartmentFooter: text, phoneDisplay: text, phoneShort: text, fax: z.string(), externalAddressLine: text, deliveryAddressFull: text, poAgencyAddress: text, codes: z.object({ internalMemoPrefix: text, externalLetterPrefix: text, poPrefix: text }).strict() }).strict();
export const PersonSchema = z.object({ id: text, fullName: text, position: text, actingLine: z.string().optional(), actingTarget: z.string().optional() }).strict();
export const SignatoryChainSchema = z.object({ procurementOfficer: PersonSchema, divisionDirector: PersonSchema, municipalClerk: PersonSchema, mayor: PersonSchema }).strict();
export const VendorSchema = z.object({ id: text, shopName: text, contactPersonName: text, contactPersonTitle: text.default('ผู้จัดการ'), businessTypeTag: text.default('ขายส่ง,ขายปลีก,ให้บริการ,ผู้ผลิต'), address: text, phone: text, taxId: z.string().regex(/^\d{13}$/), isVatRegistered: z.boolean(), isSmeRegistered: z.boolean().default(false), smeExpiryDate: ISODateSchema.optional() }).strict();
export const BudgetSourceTypeSchema = z.enum([
  'ANNUAL_BUDGET',
  'COUNCIL_ACCUMULATED',
  'COUNCIL_NEW_ITEM',
  'COUNCIL_TRANSFER_IN',
  'COUNCIL_TRANSFER_OUT',
  'COUNCIL_TRANSFER',
  'EXEC_TRANSFER',
  'SUPPLEMENTARY_BUDGET',
  'CUSTOM',
]);
export const BudgetLineSchema = z.object({ id: text, fiscalYearBE: z.number().int().min(2400).max(2742), sourceType: BudgetSourceTypeSchema.optional(), councilSessionKind: z.enum(['ORDINARY', 'EXTRAORDINARY']).optional(), councilSessionNo: z.number().int().min(1).max(20).optional(), councilMeetingNo: z.number().int().min(1).max(20).optional(), councilSessionYearBE: z.number().int().min(2400).max(2742).optional(), councilSessionText: z.string().trim().max(200).optional(), councilMeetingDate: ISODateSchema.optional(), budgetRefNo: z.string().trim().max(120).optional(), projectItemName: z.string().trim().max(300).optional(), customBudgetBasis: z.string().trim().max(1500).optional(), planName: text, workName: text, categoryGroup: text, categoryType: text, allocatedAmount: money, transferInAmount: money.default(0), transferOutAmount: money.default(0) }).strict();
export const SpecAttachmentSectionSchema = z.object({
  id: text,
  heading: z.string().max(300).default(''),
  details: z.string().max(12000).default(''),
}).strict();
export const SpecAttachmentSchema = z.object({
  mode: z.enum(['NONE', 'CREATE_DOC', 'UPLOAD_FILE']).default('NONE'),
  title: z.string().trim().max(300).optional(),
  sections: z.array(SpecAttachmentSectionSchema).max(50).default([]),
}).strict();
export const DocOpinionConfigSchema = z.object({
  enabled: z.boolean().optional(),
  showDirector: z.boolean().optional(),
  showClerk: z.boolean().optional(),
  showMayor: z.boolean().optional(),
}).strict();
export const Doc1ConfigSchema = z.object({
  factsIntro: z.string().max(4000).optional(),
  factsClosing: z.string().max(4000).optional(),
  extraFacts: z.string().max(8000).optional(),
  itemsPlacement: z.enum(['AUTO', 'INLINE', 'ATTACHED']).optional(),
  regulations: z.array(z.string().trim().min(1).max(1000)).max(15).optional(),
  includeW119Proposal: z.boolean().optional(),
  showApprovalOpinions: z.boolean().optional(),
  enableAttachmentTable: z.boolean().optional(),
  attachmentTitle: z.string().max(400).optional(),
  attachmentSubtitle: z.string().max(600).optional(),
  attachmentTableBody: z.string().max(50000).optional(),
  attachmentNote: z.string().max(1000).optional(),
}).strict();
export const TorConfigSchema = z.object({
  backgroundText: z.string().max(4000).optional(),
  objectiveText: z.string().max(2000).optional(),
  deliveryScheduleText: z.string().max(1000).optional(),
  paymentText: z.string().max(1000).optional(),
}).strict();
export const NegotiationRecordSchema = z.object({
  enabled: z.boolean().default(false),
  quotationDate: ISODateSchema.optional(),
  negotiationDate: ISODateSchema.optional(),
  outcome: z.enum(['CONFIRM_PRICE', 'REDUCE_PRICE', 'BLANK']).default('CONFIRM_PRICE'),
  reducedPrice: money.optional(),
}).strict();
export const PoAttachmentSchema = z.object({
  enabled: z.boolean().default(false),
  title: z.string().trim().max(300).optional(),
  specificDetails: z.string().max(4000).optional(),
  clauses: z.array(z.string().trim().max(1000)).max(30).optional(),
}).strict();
export const SubItemDetailSchema = z.object({ quantity: z.number().finite().nonnegative().max(1000000).optional(), unit: z.string().trim().max(80).optional(), unitPrice: money.optional(), total: money.optional() }).strict();
export const LineItemSchema = z.object({ id: text, description: text, quantity: z.number().finite().positive().max(1000000), unit: text, durationQty: z.number().finite().positive().max(100000).optional(), durationUnit: z.string().trim().max(40).optional(), unitPrice: money, pricingMode: z.enum(['UNIT', 'LUMP_SUM']).optional(), lumpSumTotal: money.optional(), subItems: z.array(z.string().max(1000)).max(100).optional(), subItemDetails: z.array(SubItemDetailSchema.nullable()).max(100).optional() }).strict();
export const InspectorMemberSchema = z.object({ personId: text.optional(), fullName: text, position: text, role: z.enum(['INSPECTOR', 'CHAIRPERSON', 'MEMBER']) }).strict();
export const RegistryEntrySchema = z.object({ runningNo: z.string().regex(/^\d+$/).optional(), date: ISODateSchema.optional(), unreserved: z.boolean().optional() }).strict();
export const DocumentNumberAndDateSchema = z.object({ doc1_approvePrinciple: RegistryEntrySchema.default({}), doc2_assignSpec: RegistryEntrySchema.extend({ docFormat: z.enum(['MEMO', 'ORDER']).default('MEMO'), yearBE: z.number().int().min(2400).max(2742).optional(), includeItemsInOrder: z.boolean().optional() }).default({ docFormat: 'MEMO' }), doc3_reportSpec: RegistryEntrySchema.default({}), doc6_1_purchaseRequest: RegistryEntrySchema.default({}), doc7_evalReport: RegistryEntrySchema.default({}), doc11_1_inspectionReport: RegistryEntrySchema.default({}), doc12_finalSummary: RegistryEntrySchema.default({}), doc13_disbursement: RegistryEntrySchema.default({}), doc6_2_inspectorOrder: RegistryEntrySchema.extend({ yearBE: z.number().int().min(2400).max(2742).optional() }), doc8_winnerAnnouncement: z.object({ registryLogNo: z.string().regex(/^\d+$/).optional(), date: ISODateSchema.optional(), unreserved: z.boolean().optional() }).strict(), doc9_contractNotice: RegistryEntrySchema, doc10_purchaseOrder: RegistryEntrySchema.extend({ fiscalYearBE: z.number().int().min(2400).max(2742).optional() }), laasPurchaseReportNo: text.optional(), laasContractNo: text.optional(), laasDate: ISODateSchema.optional(), egpProjectNo: text.optional(), inspectionControlNo: z.string().optional() }).strict();
export const MasterDataSchema = z.object({ agency: AgencyConfigSchema, signatories: SignatoryChainSchema, vendors: z.array(VendorSchema), budgetLines: z.array(BudgetLineSchema) }).strict();
export const ProcurementCaseInputSchema = z.object({ id: text, procurementType: z.enum(['BUY', 'HIRE', 'RENT']), workflowModeOverride: z.enum(['AUTO', 'MANUAL_UNDER_5000', 'EGP_OVER_5000']).default('AUTO'), itemDisplayMode: z.enum(['AUTO', 'INLINE', 'ATTACHED']).default('AUTO'), itemDetailScope: z.enum(['COUNT_ONLY', 'ALL_ITEMS']).default('COUNT_ONLY'), itemListStyle: z.enum(['NUMBERED', 'TABLE']).default('NUMBERED'), docItemDisplayOverrides: z.record(z.string(), z.enum(['INHERIT', 'COUNT_ONLY', 'ALL_ITEMS_NUMBERED', 'ALL_ITEMS_TABLE'])).optional(), specAttachment: SpecAttachmentSchema.optional(), doc1Config: Doc1ConfigSchema.optional(), doc61Opinions: DocOpinionConfigSchema.optional(), docOpinions: z.record(z.string(), DocOpinionConfigSchema).optional(), negotiationRecord: NegotiationRecordSchema.optional(), poAttachment: PoAttachmentSchema.optional(), manualDocumentOverrides: z.array(z.string()).default([]), budgetLine: BudgetLineSchema, budgetSpentBefore: money, projectTitleShort: text.optional(), subProjectTitle: z.string().trim().max(300).optional(), purposeText: text, items: z.array(LineItemSchema).min(1).max(1000).refine(a => new Set(a.map(i => i.id)).size === a.length, 'รหัสรายการซ้ำ'), vendor: VendorSchema, deliveryDays: z.number().int().positive().max(3660).default(3), deliveryLocation: z.string().trim().max(500).optional(), torExtraConditions: z.array(z.string().trim().max(1000)).max(30).optional(), torConfig: TorConfigSchema.optional(), installmentCount: z.number().int().positive().max(120).default(1), warrantyYears: z.number().finite().nonnegative().nullable().default(null), warrantyText: z.string().trim().max(200).optional(), penaltyRatePercent: z.number().finite().positive().max(100).optional(), minPenaltyPerDay: money.default(100), inspectorMode: z.enum(['SINGLE', 'COMMITTEE_3']).default('SINGLE'), inspectors: z.array(InspectorMemberSchema).min(1), specAssignees: z.array(InspectorMemberSchema).max(15).optional(), inspectionResult: z.object({ isCorrect: z.boolean().default(true), isComplete: z.boolean().default(true), hasPenalty: z.boolean().default(false), deliveryDate: ISODateSchema.optional(), includeChecklistCover: z.boolean().optional(), includeDeliveryNoteDraft: z.boolean().optional(), itemChecks: z.record(z.string(), z.boolean()).optional() }).strict(), signatories: SignatoryChainSchema, docs: DocumentNumberAndDateSchema, attachments: z.object({ photoPaths: z.array(z.string()).default([]), photoCaptionOverride: z.string().optional(), photoLayout: z.enum(APPENDIX_LAYOUTS).optional() }).strict().default({ photoPaths: [] }) }).strict();
export const ProjectInputSchema = ProcurementCaseInputSchema;
export const DocRegistrySchema = DocumentNumberAndDateSchema;
