import {documentModel, paragraph as p, cluster, approvalBoxes, dateText, signatory, type TemplateContext} from '../helpers';

export function buildDoc071(x: TemplateContext) {
  const {c, agency: a, terms: t} = x;
  const vendor = c.vendor;
  const evalDate = c.docs.doc7_evalReport.date || c.docs.doc6_1_purchaseRequest.date || '';
  const quoteDate = c.docs.doc6_1_purchaseRequest.date || evalDate;

  const doc = documentModel(x, '7.1', 'CUSTOM_FORM', 'บันทึกหลักฐานการต่อรองราคา', [
    p(
      `ตามที่ ${vendor.shopName} ได้ยื่นเอกสารเสนอราคาค่า${t.actionVerb}${x.title} จำนวน ${x.count} รายการ โดยวิธีเฉพาะเจาะจง ตามใบเสนอราคา ลงวันที่ ${dateText(quoteDate)} เสนอราคาเป็นเงินทั้งสิ้น ${x.total} บาท (${x.amountWords}) นั้น`,
    ),
    p('เจ้าหน้าที่ได้เจรจาต่อรองราคากับผู้เสนอราคารายนี้แล้ว ปรากฏผลดังนี้'),
    p(`(  ) ขอยืนยันราคาเดิม เป็นเงิน ${x.total} บาท (${x.amountWords})\n(  ) ยินยอมลดราคาลงเหลือจำนวน ............................................ บาท`),
    p('ทั้งนี้ ข้อเสนอและเงื่อนไขอื่น ๆ ผู้เสนอราคายังคงให้ถือตามใบเสนอราคาและรายละเอียดคุณลักษณะเฉพาะ (TOR) ที่กล่าวข้างต้นทุกประการ พร้อมกันนี้จึงให้ผู้เสนอราคาลงลายมือชื่อไว้เป็นหลักฐาน'),
    cluster(
      [],
      [
        signatory(
          {id: 'vendor', fullName: vendor.contactPersonName || vendor.shopName, position: vendor.contactPersonTitle || vendor.shopName},
          'ผู้เสนอราคา',
        ),
        signatory(c.signatories.procurementOfficer, 'เจ้าหน้าที่ผู้ต่อรองราคา'),
      ],
      approvalBoxes(x, 3, '7.1'),
    ),
  ]);
  doc.header.lines.push(`${a.divisionName} ${a.municipalityName}`, `วันที่ ${dateText(evalDate)}`);
  return doc;
}
