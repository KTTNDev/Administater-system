import {toThaiDigits} from '../../formatting';
import {memo, paragraph as p, itemsDetailBlocks, cluster, signatory, approvalBoxes, text, type TemplateContext} from '../helpers';

export const DOC1_REGULATION_PRESETS = [
  'ระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐ ข้อ ๒๒ ข้อ ๒๘ ข้อ ๗๘ ข้อ ๗๙ และข้อ ๘๖',
  'ระเบียบกระทรวงมหาดไทย ว่าด้วยค่าใช้จ่ายในการจัดงาน การจัดกิจกรรมสาธารณะ การส่งเสริมกีฬา และการแข่งขันกีฬาขององค์กรปกครองส่วนท้องถิ่น พ.ศ. ๒๕๖๔',
  'หนังสือคณะกรรมการวินิจฉัยปัญหาการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ ด่วนที่สุด ที่ กค (กวจ) ๐๔๐๕.๒/ว ๑๑๙ ลงวันที่ ๗ มีนาคม ๒๕๖๑ เรื่อง แนวทางการปฏิบัติในการดำเนินการจัดหาพัสดุที่เกี่ยวกับค่าใช้จ่ายในการบริหารงาน ค่าใช้จ่ายในการฝึกอบรม การจัดงาน และการประชุมของหน่วยงานของรัฐ',
  'ระเบียบกระทรวงมหาดไทย ว่าด้วยค่าใช้จ่ายในการฝึกอบรม และการเข้ารับการฝึกอบรมขององค์กรปกครองส่วนท้องถิ่น พ.ศ. ๒๕๕๗',
  'หนังสือคณะกรรมการวินิจฉัยปัญหาการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ ด่วนที่สุด ที่ กค (กวจ) ๐๔๐๕.๒/ว ๘๐๔ เรื่อง แนวทางปฏิบัติการจัดซื้อจัดจ้างพัสดุไม่เกิน ๕๐,๐๐๐ บาท',
] as const;

export function buildDoc01(x: TemplateContext) {
  const {c, agency: a, terms: t} = x;
  const cfg = c.doc1Config;
  const extraFacts = cfg?.extraFacts?.trim() || '';
  const hasAttachTable = Boolean(cfg?.enableAttachmentTable);
  const regs = (cfg?.regulations ?? []).map(r => r.trim()).filter(Boolean);
  const regBlocks =
    regs.length > 1
      ? regs.map((line, i) => p(`${toThaiDigits(i + 1)}. ${line}`, i === 0 ? 'ข้อระเบียบและกฎหมาย' : undefined))
      : [p(regs[0] || DOC1_REGULATION_PRESETS[0], 'ข้อระเบียบและกฎหมาย')];

  const factBlocks = [
    p(
      `เนื่องจาก ${a.divisionName} มีความจำเป็นต้อง${t.actionVerb}${x.title} จำนวน ${x.count} รายการ เพื่อใช้ในการปฏิบัติงานราชการภายในสำนักงาน${a.divisionName}${hasAttachTable ? ' ตามรายละเอียดที่แนบมาพร้อมนี้' : c.itemDetailScope === 'ALL_ITEMS' ? ' โดยมีรายละเอียดดังนี้' : ''}`,
      'ข้อเท็จจริง',
    ),
    ...(extraFacts ? extraFacts.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => p(line)) : []),
    ...itemsDetailBlocks(x, {includeTotal: true}),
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

  return doc;
}
