import {memo, paragraph as p, itemsDetailBlocks, cluster, signatory, approvalBoxes, law21, dateText, type TemplateContext} from '../helpers';
import {getSpecAssigneeRoleTitle, resolveSpecAssignees} from './doc02-assign-spec';

export function buildDoc03(x: TemplateContext) {
  const {c, agency: a, terms: t} = x;
  const assignees = resolveSpecAssignees(x);
  const lead = assignees[0];
  const isOrder = c.docs.doc2_assignSpec.docFormat === 'ORDER';
  const roleTitle = getSpecAssigneeRoleTitle(x);
  const referenceLine = isOrder
    ? `ตามคำสั่ง${a.municipalityName} ที่ ${x.numbers.doc2_assignSpec} ลงวันที่ ${dateText(c.docs.doc2_assignSpec.date)} เรื่อง แต่งตั้ง${roleTitle}สำหรับการ${t.actionVerb}${x.title} จำนวน ${x.count} รายการ นั้น`
    : `ตามบันทึกข้อความ${a.divisionName} ที่ ${x.numbers.doc2_assignSpec} ลงวันที่ ${dateText(c.docs.doc2_assignSpec.date)} เรื่อง ขออนุมัติมอบหมายหน้าที่การกำหนดคุณลักษณะเฉพาะค่า${t.actionVerb}${x.title} จำนวน ${x.count} รายการ นั้น`;

  return memo(x, '3', `รายงานผลการจัดทำรายละเอียดคุณลักษณะเฉพาะของ${x.title}ที่${t.actionVerb}`, [
    p(referenceLine, 'เรื่องเดิม'),
    p(`บัดนี้เจ้าหน้าที่จัดทำรายละเอียดคุณลักษณะเฉพาะของพัสดุที่จะ${t.shortVerb}เสร็จเรียบร้อยแล้ว และใช้ราคาอ้างอิงตามกฎกระทรวงกำหนดวงเงินการจัดซื้อจัดจ้างพัสดุโดยวิธีเฉพาะเจาะจงฯ พ.ศ. ๒๕๖๐ ข้อ ๑ การจัดซื้อจัดจ้างสินค้า งานบริการ หรืองานก่อสร้าง ที่มีการผลิต จำหน่าย ก่อสร้าง หรือให้บริการทั่วไป และมีวงเงินในการจัดซื้อจัดจ้างครั้งหนึ่งไม่เกิน ๕๐๐,๐๐๐.- บาท ให้ใช้วิธีเฉพาะเจาะจง${c.itemDetailScope === 'ALL_ITEMS' ? ' โดยมีรายละเอียดดังนี้' : ''}`, 'ข้อเท็จจริง'),
    ...itemsDetailBlocks(x, {includeTotal: true}),
    ...law21(),
    p('เพื่อให้การปฏิบัติงานเป็นไปอย่างเรียบร้อย มีประสิทธิภาพและประสิทธิผล จึงขออนุมัติใช้ประกอบการจัดซื้อจัดจ้างตามรายละเอียดเอกสารแนบมาพร้อมนี้', 'ข้อพิจารณาและข้อเสนอ'),
    cluster(
      ['จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ และแจ้งเจ้าหน้าที่ที่เกี่ยวข้องดำเนินการต่อไป'],
      [
        signatory(
          {id: lead.id, fullName: lead.fullName, position: lead.position},
          assignees.length > 1 ? 'ประธานกรรมการกำหนดคุณลักษณะเฉพาะฯ' : 'เจ้าหน้าที่กำหนดคุณลักษณะเฉพาะฯ',
        ),
      ],
      approvalBoxes(x, 3, '3'),
    ),
  ]);
}
