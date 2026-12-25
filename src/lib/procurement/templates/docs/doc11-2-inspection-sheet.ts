import {documentModel, paragraph as p, cluster, inspectorSignatures, dateText, text, type TemplateContext} from '../helpers';
export function buildDoc112(x: TemplateContext) {
  const {c, agency: a, terms: t} = x, r = c.inspectionResult;
  const projectPhrase = x.title.startsWith(t.actionVerb) ? x.title : `${t.actionVerb}${x.title}`;
  const divisionSuffix = x.title.includes(a.divisionName) ? '' : ` (${a.divisionName})`;
  const noteLines = [
    c.docs.egpProjectNo?.trim() ? `เลขที่โครงการ ${text(c.docs.egpProjectNo.trim())}` : '',
    c.docs.laasContractNo?.trim() ? `เลขคุมสัญญา ${text(c.docs.laasContractNo.trim())}` : '',
    c.docs.inspectionControlNo?.trim() ? `เลขคุมตรวจรับ ${text(c.docs.inspectionControlNo.trim())}` : '',
  ].filter(Boolean);
  const noteBlocks = noteLines.length
    ? [
        p(`หมายเหตุ : ${noteLines[0]}`, undefined, false),
        ...noteLines.slice(1).map(line => p(line, undefined, false)),
      ]
    : [];
  const doc = documentModel(x, '11.2', 'INSPECTION_SHEET', `ใบตรวจรับการ${t.action}`, [
    p(`ตาม ${t.orderDocTitle} เลขที่ ${x.poNumber} ลงวันที่ ${dateText(c.docs.doc10_purchaseOrder.date)} ${a.municipalityName} ได้ตกลง${t.actionVerb} กับ ${c.vendor.shopName} สำหรับโครงการ${projectPhrase} จำนวน ${x.count} รายการ${divisionSuffix} โดยวิธีเฉพาะเจาะจง เป็นจำนวนเงินทั้งสิ้น ${x.total} บาท (${x.amountWords})`),
    p(`${x.inspectorTitle} ได้ตรวจรับงาน แล้ว ผลปรากฏ ดังนี้`),
    {kind: 'checkboxes', groups: [
      {label: '๑. ผลการตรวจรับ', choices: [{text: 'ถูกต้อง', checked: r.isCorrect}, {text: 'ครบถ้วนตามสัญญา', checked: r.isComplete}, {text: 'ไม่ครบถ้วนตามสัญญา', checked: !r.isComplete}]},
      {label: '๒. ค่าปรับ', choices: [{text: 'มีค่าปรับ', checked: r.hasPenalty}, {text: 'ไม่มีค่าปรับ', checked: !r.hasPenalty}]},
    ]},
    p('๓. การเบิกจ่ายเงิน', undefined, false),
    p(`เบิกจ่ายเงิน เป็นจำนวนเงินทั้งสิ้น ${x.total} บาท`, undefined, false),
    cluster([], inspectorSignatures(x)),
    ...noteBlocks,
  ]);
  doc.header.lines.push(`วันที่ ${dateText(c.docs.doc11_1_inspectionReport.date)}`);
  return doc;
}
