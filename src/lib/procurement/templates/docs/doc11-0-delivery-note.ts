import {formatMayorTitle} from '../../../mayor-title';
import {documentModel, paragraph as p, cluster, dateText, signatory, type TemplateContext} from '../helpers';

export function buildDoc110(x: TemplateContext) {
  const {c, agency: a, terms: t} = x;
  const deliveryDate = c.deliveryDate || c.docs.doc11_1_inspectionReport.date || '';
  const poDate = dateText(c.docs.doc10_purchaseOrder.date);

  const doc = documentModel(x, '11.0', 'CUSTOM_FORM', 'ใบส่งมอบงานและแจ้งหนี้', [
    p(`เรียน ${formatMayorTitle(a.municipalityName)}`),
    p(
      `ตามที่ ${a.divisionName} ${a.municipalityName} ได้ตกลง${t.shortVerb}กับ ${c.vendor.shopName} ดำเนินการ${t.actionVerb}${x.title} จำนวน ${x.count} รายการ ตาม${t.orderDocTitle} เลขที่ ${x.poNumber} ลงวันที่ ${poDate} เป็นจำนวนเงินทั้งสิ้น ${x.total} บาท (${x.amountWords}) นั้น`,
    ),
    p(`บัดนี้ ข้าพเจ้าได้ดำเนินการตาม${t.orderDocTitle} เลขที่ ${x.poNumber} ลงวันที่ ${poDate} เสร็จเรียบร้อยครบถ้วนแล้ว ตั้งแต่วันที่ ${dateText(deliveryDate)}`),
    p(`จึงเรียนมาเพื่อโปรดพิจารณาตรวจรับงาน และดำเนินการเบิกจ่ายเงินให้แก่ข้าพเจ้า เป็นจำนวนเงินทั้งสิ้น ${x.total} บาท (${x.amountWords})`),
    cluster(['ขอแสดงความนับถือ'], [
      signatory(
        {
          id: 'vendor',
          fullName: c.vendor.contactPersonName || c.vendor.shopName,
          position: c.vendor.contactPersonTitle ? `${c.vendor.contactPersonTitle} ${c.vendor.shopName}` : c.vendor.shopName,
        },
        t.counterpartyLabel,
      ),
    ]),
  ]);
  doc.header.lines.push(`${c.vendor.shopName} · ${c.vendor.address}`, `วันที่ ${dateText(deliveryDate)}`);
  return doc;
}
