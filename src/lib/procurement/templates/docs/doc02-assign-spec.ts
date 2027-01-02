import {toThaiDigits} from '../../formatting';
import {
  approvalBoxes,
  cluster,
  dateText,
  documentModel,
  itemsDetailBlocks,
  resolveDocItemDisplay,
  law21,
  memo,
  paragraph as p,
  routingStrip,
  signatory,
  text,
  type TemplateContext,
} from '../helpers';

export function resolveSpecAssignees(x: TemplateContext) {
  const custom = (x.c.specAssignees ?? []).filter(m => m.fullName.trim() && m.position.trim());
  if (custom.length > 0) {
    return custom.map((m, idx) => ({
      id: m.personId ?? `spec-${idx + 1}`,
      fullName: m.fullName.trim(),
      position: m.position.trim(),
      roleLabel:
        custom.length === 1
          ? 'เจ้าหน้าที่กำหนดรายละเอียดคุณลักษณะเฉพาะฯ'
          : m.role === 'CHAIRPERSON' || idx === 0
            ? 'ประธานกรรมการ'
            : idx === custom.length - 1
              ? 'กรรมการและเลขานุการ'
              : 'กรรมการ',
    }));
  }
  const officer = x.c.signatories.procurementOfficer;
  return [
    {
      id: officer.id,
      fullName: officer.fullName,
      position: officer.position,
      roleLabel: 'เจ้าหน้าที่กำหนดรายละเอียดคุณลักษณะเฉพาะฯ',
    },
  ];
}

export function getSpecAssigneeRoleTitle(x: TemplateContext) {
  const assignees = resolveSpecAssignees(x);
  return assignees.length > 1
    ? 'คณะกรรมการกำหนดรายละเอียดคุณลักษณะเฉพาะและราคากลาง'
    : 'เจ้าหน้าที่กำหนดรายละเอียดคุณลักษณะเฉพาะและราคากลาง';
}

export function specAssigneeSignatures(x: TemplateContext, opts?: {includePosition?: boolean}) {
  const assignees = resolveSpecAssignees(x);
  const includePosition = opts?.includePosition ?? false;
  return assignees.map(person => ({
    ...signatory(
      {id: person.id, fullName: person.fullName, position: person.position},
      person.roleLabel,
    ),
    ...(includePosition ? {} : {lines: []}),
  }));
}

export function buildDoc02(x: TemplateContext) {
  const {c, agency: a, terms: t} = x;
  const assignees = resolveSpecAssignees(x);
  const roleTitle = getSpecAssigneeRoleTitle(x);
  const hasDoc1Ref = Boolean(
    !c.docs.doc1_approvePrinciple.unreserved &&
      x.numbers.doc1_approvePrinciple &&
      c.docs.doc1_approvePrinciple.date,
  );
  const doc1RefClause = hasDoc1Ref
    ? `ตามบันทึกข้อความ${a.divisionName} ที่ ${x.numbers.doc1_approvePrinciple} ลงวันที่ ${dateText(c.docs.doc1_approvePrinciple.date)} เรื่อง ขออนุมัติ${x.actionTitle} จำนวน ${x.count} รายการ`
    : '';

  if (c.docs.doc2_assignSpec.docFormat === 'ORDER') {
    const assigneeBlocks = assignees.map((person, i) =>
      p(
        `${toThaiDigits(i + 1)}. ${person.fullName} ตำแหน่ง ${person.position} เป็น${person.roleLabel}`,
        undefined,
        false,
      ),
    );
    const {scope: doc2Scope} = resolveDocItemDisplay(x, '2');
    const explicitOrderOverride = c.docItemDisplayOverrides?.['2'];
    const showItemsInOrder =
      explicitOrderOverride === 'ALL_ITEMS_NUMBERED' || explicitOrderOverride === 'ALL_ITEMS_TABLE'
        ? true
        : explicitOrderOverride === 'COUNT_ONLY'
          ? false
          : Boolean(c.docs.doc2_assignSpec.includeItemsInOrder) && doc2Scope === 'ALL_ITEMS';
    const orderOpening = hasDoc1Ref
      ? `${doc1RefClause} วงเงินงบประมาณ ${x.total} บาท (${x.amountWords}) โดยวิธีเฉพาะเจาะจง${showItemsInOrder ? ' ดังนี้' : ' นั้น'}`
      : `ด้วย ${a.municipalityName} โดย${a.divisionName} มีความประสงค์จะดำเนินการ${x.actionTitle} จำนวน ${x.count} รายการ วงเงินงบประมาณ ${x.total} บาท (${x.amountWords}) โดยวิธีเฉพาะเจาะจง${showItemsInOrder ? ' ดังนี้' : ' นั้น'}`;
    const doc = documentModel(x, '2', 'ORDER', `คำสั่ง${a.municipalityName}`, [
      p(orderOpening),
      ...(showItemsInOrder ? itemsDetailBlocks(x, {includeTotal: false, docId: '2'}) : []),
      p(
        `อาศัยอำนาจตามความในพระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐ และระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐ ข้อ ๒๑ จึงแต่งตั้ง${roleTitle} ดังต่อไปนี้`,
      ),
      ...assigneeBlocks,
      p(
        `**อำนาจและหน้าที่** ดำเนินการจัดทำร่างขอบเขตของงานหรือรายละเอียดคุณลักษณะเฉพาะของพัสดุที่จะดำเนินการ${t.actionVerb} พร้อมกำหนดราคากลางหรือราคาอ้างอิงให้เป็นไปตามกฎหมาย ระเบียบ และหนังสือสั่งการที่เกี่ยวข้อง แล้วรายงานผลต่อ${c.signatories.mayor.position}เพื่อพิจารณาอนุมัติต่อไป`,
      ),
      p('ทั้งนี้ ตั้งแต่บัดนี้เป็นต้นไป'),
      cluster(
        [`สั่ง ณ วันที่ ${dateText(c.docs.doc2_assignSpec.date)}`],
        [signatory(c.signatories.mayor)],
      ),
    ]);
    doc.header.lines = [
      text(`คำสั่ง${a.municipalityName}`),
      text(`ที่ ${x.numbers.doc2_assignSpec || '........'}`),
      text(`เรื่อง แต่งตั้ง${roleTitle}`),
      text(`สำหรับการ${x.actionTitle} จำนวน ${x.count} รายการ`),
      text(`ของ${a.divisionName} ${a.municipalityName} โดยวิธีเฉพาะเจาะจง`),
      '................................................................',
    ];
    doc.routingStrip = routingStrip(x);
    return doc;
  }

  const assigneeText =
    assignees.length === 1
      ? `${assignees[0].fullName} ตำแหน่ง ${assignees[0].position} เป็นเจ้าหน้าที่ โดยให้มีหน้าที่ดำเนินการกำหนดคุณลักษณะเฉพาะค่า${x.actionTitle} จำนวน ${x.count} รายการ`
      : `ผู้มีรายชื่อดังต่อไปนี้ เป็น${roleTitle}สำหรับค่า${x.actionTitle} จำนวน ${x.count} รายการ ได้แก่ ${assignees.map((m, i) => `${toThaiDigits(i + 1)}. ${m.fullName} ตำแหน่ง ${m.position} (${m.roleLabel})`).join(' ')}`;

  const {scope: doc2MemoScope} = resolveDocItemDisplay(x, '2');
  const memoBackground = hasDoc1Ref
    ? `${doc1RefClause} วงเงินงบประมาณ ${x.total} บาท (${x.amountWords}) นั้น`
    : x.budgetNarrative;
  return memo(x, '2', `ขออนุมัติมอบหมายหน้าที่การกำหนดคุณลักษณะเฉพาะค่า${x.actionTitle} จำนวน ${x.count} รายการ`, [
    p(memoBackground, 'เรื่องเดิม'),
    p(`เนื่องจาก ${a.divisionName} ${a.municipalityName} มีความประสงค์จะดำเนินการ${x.actionTitle} จำนวน ${x.count} รายการ โดยวิธีเฉพาะเจาะจง${doc2MemoScope === 'ALL_ITEMS' ? ' โดยมีรายละเอียดดังนี้' : ''}`, 'ข้อเท็จจริง'),
    ...itemsDetailBlocks(x, {includeTotal: true, docId: '2'}),
    ...law21(),
    p(`เพื่อความเป็นระเบียบเรียบร้อย และให้การ${t.actionVerb}เป็นไปด้วยความเรียบร้อยถูกต้องตามพระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐ และระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐ ข้อ ๒๑ จึงมอบหมายให้ ${assigneeText}`, 'ข้อพิจารณาและข้อเสนอ'),
    cluster(['จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ และแจ้งเจ้าหน้าที่ที่เกี่ยวข้องดำเนินการต่อไป'], [signatory(c.signatories.divisionDirector)], approvalBoxes(x, 2, '2')),
  ]);
}
