import {documentModel, paragraph as p, cluster, dateText, moneyText, signatory, type TemplateContext} from '../helpers';
import {toThaiDigits} from '../../formatting';

export function buildDoc101(x: TemplateContext) {
  const {c, agency: a, terms: t} = x;
  const poDate = dateText(c.docs.doc10_purchaseOrder.date);
  const itemLines = c.items.map((it, idx) => {
    const dur = it.durationQty && it.durationQty > 1 ? ` × ${toThaiDigits(it.durationQty)} ${it.durationUnit || 'วัน'}` : '';
    return `${toThaiDigits(idx + 1)}. ${it.description} จำนวน ${toThaiDigits(it.quantity)} ${it.unit}${dur} ราคาหน่วยละ ${moneyText(it.unitPrice)} บาท`;
  });
  const extraConds = (c.torExtraConditions ?? []).map(s => s.trim()).filter(Boolean);
  const detailLines = [
    ...itemLines,
    ...extraConds.map((line, i) => `1.${toThaiDigits(i + 1)} ${line}`),
  ];

  const doc = documentModel(x, '10.1', 'CUSTOM_FORM', `รายละเอียดแนบท้าย${t.orderDocTitle} เลขที่ ${x.poNumber}`, [
    p('**รายละเอียดทั่วไป**'),
    p(`**ข้อ ๑.** ผู้ว่าจ้างตกลง${t.shortVerb}และ${t.counterpartyLabel}ตกลงรับดำเนินการ${t.actionVerb}${x.title} จำนวน ${x.count} รายการ ${c.purposeText.trim()} ตามรายละเอียดดังนี้`),
    ...detailLines.map(line => p(line)),
    p(`**ข้อ ๒.** ในการดำเนินการครั้งนี้ผู้ว่าจ้างตกลงราคาในวงเงิน ${x.total} บาท (${x.amountWords}) ซึ่งได้รวมภาษีอากรและค่าใช้จ่ายทั้งปวงไว้ด้วยแล้ว`),
    p(`**ข้อ ๓.** ${t.counterpartyLabel}สัญญาว่าจะจัดหาพัสดุ/บุคลากรที่มีคุณภาพครบถ้วนตามมาตรฐานรายละเอียดในข้อ ๑`),
    p(`**ข้อ ๔.** ${t.counterpartyLabel}จะดำเนินการและส่งมอบงานให้แล้วเสร็จภายใน ${toThaiDigits(c.deliveryDays)} วัน นับถัดจากวันลงนามใน${t.orderDocTitle} (${poDate})`),
    p(`**ข้อ ๕.** ผู้ว่าจ้างจะจ่ายเงินให้แก่${t.counterpartyLabel}เมื่อ${t.counterpartyLabel}ดำเนินการแล้วเสร็จและ${x.inspectorTitle}ได้ตรวจรับไว้ถูกต้องครบถ้วนแล้ว หากไม่สามารถดำเนินการให้แล้วเสร็จภายในกำหนดเวลา ${t.counterpartyLabel}ยินยอมชำระค่าปรับเป็นรายวันในอัตราร้อยละ ${toThaiDigits(c.penaltyRatePercent.toFixed(2))} ของราคา${t.penaltyBaseLabel}ที่ยังไม่ได้รับมอบ แต่ต้องไม่ต่ำกว่าวันละ ${moneyText(c.minPenaltyPerDay)} บาท`),
    p('บันทึกตกลงนี้ทำขึ้นสองฉบับ มีข้อความตรงกัน จึงได้ลงลายมือชื่อพร้อมประทับตรา (ถ้ามี) ไว้เป็นสำคัญต่อหน้าพยานและต่างยึดถือไว้ฝ่ายละฉบับ'),
    cluster([], [
      signatory(c.signatories.divisionDirector, t.buyerLabel),
      signatory(
        {id: 'vendor', fullName: c.vendor.contactPersonName || c.vendor.shopName, position: c.vendor.shopName},
        t.counterpartyLabel,
      ),
      signatory(c.signatories.procurementOfficer, 'พยาน'),
    ]),
  ]);
  doc.header.lines.push(`${t.actionVerb}${x.title} จำนวน ${x.count} รายการ`, `โดยวิธีเฉพาะเจาะจง · ${a.municipalityName}`);
  return doc;
}
