import {documentModel, paragraph as p, inspectorList, cluster, signatory, dateText, text, routingStrip, type TemplateContext} from '../helpers';
export function buildDoc062(x: TemplateContext) {
  const {c, agency: a, terms: t} = x;
  const hasDoc61Ref = Boolean(
    !c.docs.doc6_1_purchaseRequest.unreserved &&
      x.numbers.doc6_1_purchaseRequest &&
      c.docs.doc6_1_purchaseRequest.date,
  );
  const opening = hasDoc61Ref
    ? `ตามที่ ${a.municipalityName} ได้เห็นชอบรายงานขอ${t.shortVerb}เพื่อดำเนินการ${x.actionTitle} จำนวน ${x.count} รายการ โดยวิธีเฉพาะเจาะจง ตามบันทึกข้อความ${a.divisionName} ที่ ${x.numbers.doc6_1_purchaseRequest} ลงวันที่ ${dateText(c.docs.doc6_1_purchaseRequest.date)} นั้น เพื่อให้การตรวจรับพัสดุเป็นไปตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐ จึงแต่งตั้ง${x.inspectorTitle} ดังต่อไปนี้`
    : `ด้วย ${a.municipalityName} มีความประสงค์จะดำเนินการ${x.actionTitle} จำนวน ${x.count} รายการ โดยวิธีเฉพาะเจาะจง เพื่อให้การตรวจรับพัสดุเป็นไปตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐ จึงแต่งตั้ง${x.inspectorTitle} ดังต่อไปนี้`;
  const doc = documentModel(x, '6.2', 'ORDER', `คำสั่ง${a.municipalityName}`, [
    p(opening),
    ...inspectorList(x),
    p('**อำนาจและหน้าที่** ทำการตรวจรับพัสดุให้เป็นไปตามเงื่อนไขของสัญญาหรือข้อตกลงนั้น'),
    cluster([`สั่ง ณ วันที่ ${dateText(c.docs.doc6_2_inspectorOrder.date)}`], [signatory(c.signatories.mayor)]),
  ]);
  doc.header.lines = [text(`คำสั่ง${a.municipalityName}`), text(`ที่ ${x.numbers.doc6_2_inspectorOrder || '........'}`), text(`เรื่อง แต่งตั้ง${x.inspectorTitle}`), text(`สำหรับการ${x.actionTitle} จำนวน ${x.count} รายการ`), text(`ของ${a.divisionName} ${a.municipalityName} โดยวิธีเฉพาะเจาะจง`), '................................................................'];
  doc.routingStrip = routingStrip(x);
  return doc;
}
