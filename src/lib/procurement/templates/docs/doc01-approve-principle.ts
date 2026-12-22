import {toThaiDigits} from '../../formatting';
import {memo, paragraph as p, itemsDetailBlocks, resolveDocItemDisplay, needsAttachment, cluster, signatory, approvalBoxes, text, type TemplateContext} from '../helpers';

export const DOC1_REGULATION_PRESETS = [
  'ระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐ ข้อ ๒๒ ข้อ ๒๘ ข้อ ๗๘ ข้อ ๗๙ และข้อ ๘๖',
  'ระเบียบกระทรวงมหาดไทย ว่าด้วยค่าใช้จ่ายในการจัดงาน การจัดกิจกรรมสาธารณะ การส่งเสริมกีฬา และการแข่งขันกีฬาขององค์กรปกครองส่วนท้องถิ่น พ.ศ. ๒๕๖๔',
  'หนังสือคณะกรรมการวินิจฉัยปัญหาการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ ด่วนที่สุด ที่ กค (กวจ) ๐๔๐๕.๒/ว ๑๑๙ ลงวันที่ ๗ มีนาคม ๒๕๖๑ เรื่อง แนวทางการปฏิบัติในการดำเนินการจัดหาพัสดุที่เกี่ยวกับค่าใช้จ่ายในการบริหารงาน ค่าใช้จ่ายในการฝึกอบรม การจัดงาน และการประชุมของหน่วยงานของรัฐ',
  'ระเบียบกระทรวงมหาดไทย ว่าด้วยค่าใช้จ่ายในการฝึกอบรม และการเข้ารับการฝึกอบรมขององค์กรปกครองส่วนท้องถิ่น พ.ศ. ๒๕๕๗',
  'หนังสือคณะกรรมการวินิจฉัยปัญหาการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ ด่วนที่สุด ที่ กค (กวจ) ๐๔๐๕.๒/ว ๘๐๔ เรื่อง แนวทางปฏิบัติการจัดซื้อจัดจ้างพัสดุไม่เกิน ๕๐,๐๐๐ บาท',
] as const;

export function buildDoc01FactsText(params: {
  divisionName: string;
  actionVerb: string;
  title: string;
  countText: string;
  factsIntro?: string;
  factsClosing?: string;
  hasAttachTable?: boolean;
  allItemsScope?: boolean;
}): string {
  const introRaw = params.factsIntro?.trim() || '';
  const lead = introRaw
    ? introRaw.startsWith('เนื่องจาก')
      ? `${introRaw} `
      : `เนื่องจาก ${params.divisionName} ${introRaw} `
    : `เนื่องจาก ${params.divisionName} `;
  const closing =
    params.factsClosing?.trim() ||
    `เพื่อใช้ในการปฏิบัติงานราชการภายในสำนักงาน${params.divisionName}`;
  const tail = params.hasAttachTable
    ? ' ตามรายละเอียดที่แนบมาพร้อมนี้'
    : params.allItemsScope
      ? ' โดยมีรายละเอียดดังนี้'
      : '';
  return `${lead}มีความจำเป็นต้อง${params.actionVerb}${params.title} จำนวน ${params.countText} รายการ ${closing}${tail}`;
}

export function buildDoc01(x: TemplateContext) {
  const {c, agency: a, terms: t} = x;
  const cfg = c.doc1Config;
  const extraFacts = cfg?.extraFacts?.trim() || '';
  const hasCustomAttachTable = Boolean(cfg?.enableAttachmentTable);
  const placement = cfg?.itemsPlacement ?? 'AUTO';
  const {scope: doc1Scope} = resolveDocItemDisplay(x, '1');
  const attachGeneratedItems =
    !hasCustomAttachTable &&
    doc1Scope === 'ALL_ITEMS' &&
    (placement === 'ATTACHED' || (placement === 'AUTO' && needsAttachment(x)));
  const hasAttachTable = hasCustomAttachTable || attachGeneratedItems;
  const regs = (cfg?.regulations ?? []).map(r => r.trim()).filter(Boolean);
  const regBlocks =
    regs.length > 1
      ? regs.map((line, i) => p(`${toThaiDigits(i + 1)}. ${line}`, i === 0 ? 'ข้อระเบียบและกฎหมาย' : undefined))
      : [p(regs[0] || DOC1_REGULATION_PRESETS[0], 'ข้อระเบียบและกฎหมาย')];

  const factBlocks = [
    p(
      buildDoc01FactsText({
        divisionName: a.divisionName,
        actionVerb: t.actionVerb,
        title: x.title,
        countText: x.count,
        factsIntro: cfg?.factsIntro,
        factsClosing: cfg?.factsClosing,
        hasAttachTable,
        allItemsScope: doc1Scope === 'ALL_ITEMS' && !hasAttachTable,
      }),
      'ข้อเท็จจริง',
    ),
    ...(extraFacts ? extraFacts.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => p(line)) : []),
    ...(attachGeneratedItems || hasCustomAttachTable ? [] : itemsDetailBlocks(x, {includeTotal: true, docId: '1'})),
  ];

  const proposalBlocks = [
    p('เพื่อให้เจ้าหน้าที่พัสดุดำเนินงานเป็นไปอย่างถูกต้องตามระเบียบฯ ข้างต้น เห็นควรดำเนินการ ดังนี้', 'ข้อพิจารณาและข้อเสนอ'),
    p(`**${t.action}กรณีวิธีเฉพาะเจาะจง**`),
    p(`๑. อนุมัติ${t.action} โดยวิธีเฉพาะเจาะจง\n๒. อนุมัติรายงานขอ${t.shortVerb}\n๓. อนุมัติรายงานผลการพิจารณาและอนุมัติสั่ง${t.shortVerb}\n๔. อนุมัติให้เบิกจ่ายเงินแก่เจ้าหนี้ต่อไป`),
    ...(cfg?.includeW119Proposal
      ? [
          p('**กรณีใช้ระเบียบรายงานเกี่ยวกับค่าใช้จ่ายในการบริหารงานของหน่วยงานของรัฐ**'),
          p(`๑. อนุมัติรายงานขอความเห็นชอบ${t.action}\n๒. อนุมัติให้เบิกจ่ายเงินแก่เจ้าหน้าที่ต่อไป`),
        ]
      : []),
  ];

  const doc = memo(x, '1', `ขออนุมัติ${t.action}ตามระเบียบพัสดุ`, [
    p(x.budgetNarrative, 'เรื่องเดิม'),
    ...factBlocks,
    p(c.purposeText, 'เหตุผลและความจำเป็น'),
    ...regBlocks,
    ...proposalBlocks,
    cluster(
      ['จึงเรียนมาเพื่อโปรดทราบ และพิจารณาอนุมัติดำเนินการต่อไป'],
      [signatory({...c.signatories.procurementOfficer, position: '', actingLine: undefined, actingTarget: undefined}, 'เจ้าหน้าที่พัสดุ')],
      approvalBoxes(x, 3, '1'),
    ),
  ]);

  if (attachGeneratedItems) {
    doc.pages.push({
      purpose: 'attachment',
      heading: ['รายละเอียดแนบท้ายค่าใช้จ่าย', text(`${x.title} จำนวน ${x.count} รายการ`)],
      blocks: [
        p(`แนบท้ายบันทึกขออนุมัติ${t.action} ที่ ${doc.header.number} ลงวันที่ ${doc.header.date}`, undefined, false),
        ...itemsDetailBlocks(x, {includeTotal: true, docId: '1'}),
      ],
    });
  }

  return doc;
}
