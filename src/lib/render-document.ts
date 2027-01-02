import {inlineBody} from './body-typography';
import {formatOfficialPosition} from './official-position';
import {defaultThaiPairs} from './thai-dictionary';
import {thaiLayoutScript} from './thai-layout';
import {thaiSpellcheckScript} from './thai-spellcheck';
import {parseCustomTableToken} from './custom-table';
import {previewOverlayScript} from "./preview-overlays";
import { type Draft, type SavedDraft, type MinutesPartFilter, thaiDate, thaiDateWithWeekday, formatMeetingTime, documentYear, numerals, bodySections } from "./document";
import { resolvePhotosPerPage, resolvePhotoSheetClass, resolveAppendixSheetClass } from "./appendix-layout";
import { calculateWithholdingTax, splitTaxIdDigits } from "./withholding-tax";
import { template } from "./templates";
import { formatBudgetCell, parseBudgetCell, planActionLabel, planChangeBannerPrefix } from "./plan-defaults";
import {procurementLayoutStyles} from './procurement/core/layout-styles';
import { resolveCaseTokensForDraft } from "./cases/resolver";
import type { CaseFolder, LinkedModuleSummary } from "./cases/types";
export type DocumentCaseRenderContext = {
  folder: CaseFolder;
  draftsById: ReadonlyMap<string, SavedDraft | Draft>;
  highlightBlanks?: boolean;
  linkedSummaries?: ReadonlyMap<string, LinkedModuleSummary>;
};
export type DocumentAssets = { thaiTerms?:string[]; regular: string; bold: string; italic?:string; boldItalic?:string; garuda: string; routingStamp: string; copyMark: string };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const isTableRule=(line:string)=>/^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim());
const stripThaiMarks=(s:string)=>s.replace(/[*_]/g,'').replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g,'').trim();
const clampInt=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(n)));
export function computeProcurementColWidths(head:string[],bodyRows:string[][]):number[]|null{
  if(head.length<3)return null;
  const maxBodyLen=(col:number)=>bodyRows.reduce((m,row)=>Math.max(m,...(row[col]||'').split(/\r?\n|<br\s*\/?>/i).map(line=>stripThaiMarks(line).length)),0);
  const widths:Array<number|null>=head.map((rawH,col)=>{
    const h=rawH.replace(/[*_]/g,'').trim(),len=maxBodyLen(col),allDash=bodyRows.length>0&&bodyRows.every(row=>{const v=stripThaiMarks(row[col]||'');return !v||v==='-';});
    if(col===0&&/ลำดับ/.test(h))return len<=2?8:len<=4?9:10;
    if(/จำนวน/.test(h)&&!/เงิน/.test(h))return clampInt(8+len*0.7,9,12);
    if(/^หน่วย/.test(h))return clampInt(7+len*0.85,9,13);
    if(/ราคา/.test(h))return allDash?11:clampInt(8+Math.max(len,6)*0.78,12,16);
    if(/เป็นเงิน|จำนวนเงิน/.test(h))return clampInt(7+Math.max(len,7)*0.82,12,17);
    if(/ผลการตรวจรับ|ตรวจรับ|ครบถ้วน/.test(h))return 17;
    if(/ผู้ยื่นข้อเสนอ|ผู้เสนอราคา/.test(h))return clampInt(16+len*0.42,21,28);
    return null;
  });
  let primaryIdx=widths.findIndex(w=>w===null);
  if(primaryIdx<0)primaryIdx=head.findIndex(h=>/รายการ|รายละเอียด/.test(h));
  if(primaryIdx<0)primaryIdx=1;
  // Fill any secondary null columns with moderate widths before giving remainder to primary
  for(let i=0;i<widths.length;i++){if(widths[i]===null&&i!==primaryIdx)widths[i]=clampInt(10+maxBodyLen(i)*0.5,12,24);}
  const used=widths.reduce<number>((sum,w,i)=>sum+(i===primaryIdx?0:(w??0)),0);
  if(used>72){
    const scale=72/used;
    for(let i=0;i<widths.length;i++){if(i!==primaryIdx&&widths[i]!==null)widths[i]=Math.max(6,Math.floor(widths[i]!*scale));}
  }
  const finalUsed=widths.reduce<number>((sum,w,i)=>sum+(i===primaryIdx?0:(w??0)),0);
  widths[primaryIdx]=Math.max(28,100-finalUsed);
  return widths.map(w=>w??10);
}
const cells=(line:string)=>line.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(x=>x.trim().replace(/\\([\\|])/g,'$1'));
export function documentHtml(rawDraft: Draft, assets: DocumentAssets, appendixImages:Record<string,string>={}, options:{wordParagraphs?:boolean;bodyBlocks?:string[];caseContext?:DocumentCaseRenderContext;minutesPart?:MinutesPartFilter}={}): string {
  const d = options.caseContext
    ? resolveCaseTokensForDraft(rawDraft, options.caseContext.folder, options.caseContext.draftsById, {
        highlightBlanks: options.caseContext.highlightBlanks,
        linkedSummaries: options.caseContext.linkedSummaries,
      })
    : rawDraft;
  const e=(s:string)=>escapeHtml(numerals(s,d.numeralStyle)), t=template(d.type), date=thaiDate(d.date), blocks:string[]=[], inspectionFootnotes:string[]=[];
  const procurement=d.type==='other'&&d.layout.startsWith('procurement-');
  const assetRegister=d.type==='other'&&d.layout==='asset-register-landscape';
  const spendingPlan=d.type==='other'&&d.layout==='spending-plan-quarterly';
  const proposerOnly=!!d.procurementSource;
  const automaticSigner=!d.hideSignature&&(!proposerOnly||['internal','memorandum','external','order','announcement'].includes(d.type));
  const photos=(procurement&&d.layout==='procurement-photos')||(d.type==='minutes'&&d.minutesPack.enabled&&d.minutesPack.includePhotos);const indexedAppendix=d.appendixImages.map((item,index)=>({item,index,free:item.xMm!==undefined&&item.yMm!==undefined}));const gridAppendix=indexedAppendix.filter(entry=>!entry.free);const freeAppendix=indexedAppendix.filter(entry=>entry.free);
  const centeredHeaderTypes=['order','regulation','rule','announcement','statement','news'];
  const explicitSubtitles=centeredHeaderTypes.includes(d.type)?(d.headerSubtitle?d.headerSubtitle.split(/\r?\n/):d.procurementForm?.headingLines??[]).map(line=>line.trim()).filter(Boolean):[];
  const legacyPreludeCount=!explicitSubtitles.length&&d.bodyMode==='free'&&!d.contentBlocks.length&&((d.type==='announcement'&&d.procurementSource?.docId==='8')||(d.type==='order'&&d.procurementSource?.docId==='6.2'))?(()=>{const lines=d.body.split(/\n/);let n=0;if(d.type==='order'){if(lines.length>n+1&&/^สำหรับการ\S/.test(lines[n].trim()))n++;if(lines.length>n+1&&/^ของ\S/.test(lines[n].trim()))n++;}else if(lines.length>1&&/^ของ\S/.test(lines[0].trim()))n=1;return n;})():0;
  const headerSubtitleLines=explicitSubtitles.length?explicitSubtitles:legacyPreludeCount?d.body.split(/\n/).slice(0,legacyPreludeCount).map(line=>line.trim()).filter(Boolean):[];
  const inline=(s:string)=>inlineBody(s,e);
  const renderSpecSig=(name:string,posLines:string[],role:string,opts:{compactSpace?:boolean;twoCol?:boolean;uniformFontPt?:number}={})=>{
    const twoCol=!!opts.twoCol;
    const dots=twoCol?'..........................':'..............................';
    const fontStyle=opts.uniformFontPt?` style="font-size:${opts.uniformFontPt}pt"`:'';
    return `<div class="signature spec-signature${opts.compactSpace?' spec-signature-compact':''}${twoCol?' spec-signature-2col':''}"${fontStyle}><div class="sign-space"></div><p class="signature-role-line">(ลงชื่อ) <span class="sig-dots">${dots}</span> ${e(role)}</p><p class="spec-sig-sub">(${e(name)})</p>${posLines.length?`<p class="spec-sig-sub">${e(posLines.join('\n'))}</p>`:''}</div>`;
  };
  const committeeFontPt=(people:Array<{name:string;position:string}>,twoCol:boolean)=>{
    if(!twoCol)return undefined;
    const maxLen=people.reduce((m,p)=>Math.max(m,stripThaiMarks(`(${p.name})`).length,...p.position.split(/\r?\n/).map(l=>stripThaiMarks(l).length)),0);
    return maxLen>32?14:15;
  };
  const p=(content:string,cls="") => blocks.push(`<p class="${cls}">${content || "&nbsp;"}</p>`);
  const field=(label:string,value:string,cls="") => p(`<span class="label">${e(label)}</span> ${cls==="memo-field"?`<span class="memo-value">${e(value)||'&nbsp;'}</span>`:e(value)}`,cls);
  const inlineItemMatch=(line:string)=>{const m=line.trim().match(/^([๐-๙0-9]+\.)\s+(.+)\s+(จำนวน)\s+([๐-๙0-9,]+(?:\.[๐-๙0-9]+)?)\s+(\S+(?:\s+\S+){0,2})$/);return m&&m[5].length<=24?m:null;};const budgetLedgerLabel=/^(?:ตั้งไว้|โอนเพิ่ม|โอนลด|รวมเป็นเงิน|เบิกจ่ายแล้ว|คงเหลือ|ยอดคงเหลือ|งบประมาณ)/;const splitBudgetAmt=(raw:string)=>{const t=raw.trim();if(!t||t==='-')return [t||'-',''];const m=t.match(/^([๐-๙0-9,]+(?:\.[๐-๙0-9]+)?)\s*(บาท)?$/);return m?[m[1],'บาท']:[t,''];};const budgetLedgerHtml=(rows:string[][])=>`<table class="document-table budget-ledger-summary"><colgroup><col style="width:19%"><col style="width:21%"><col style="width:11%"><col style="width:19%"><col style="width:22%"><col style="width:8%"></colgroup><tbody>${rows.map(r=>{const [a1,u1]=splitBudgetAmt(r[1]||''),[a2,u2]=splitBudgetAmt(r[3]||'');return `<tr><td>${inline(r[0]||'')}</td><td class="money">${inline(a1)}</td><td>${inline(u1)}</td><td>${inline(r[2]||'')}</td><td class="money">${inline(a2)}</td><td>${inline(u2)}</td></tr>`;}).join('')}</tbody></table>`;const budgetPipeRow=(line:string)=>{if(!line.includes('|'))return null;const c=cells(line);return c.length===4&&budgetLedgerLabel.test(c[0].trim())?c:null;};
  const formattedLines=(text:string,cls="body-text")=>{
    const lines=text.split(/\n/);
    for(let i=0;i<lines.length;i++){
      if(lines[i].trim()===''){
        const prevLine=i>0?lines[i-1].trim():'';
        const nextLine=i+1<lines.length?lines[i+1].trim():'';
        if(prevLine.startsWith('## ')||nextLine.startsWith('## '))continue;
      }
      const sigMatch=lines[i].trim().match(/^\[\[APPENDIX_SIGNATURES:([\s\S]+)\]\]$/);
      if(sigMatch){
        try{
          const list=JSON.parse(sigMatch[1]) as Array<{name:string;position:string;role:string}>;
          if(Array.isArray(list)&&list.length){
            const isCom=list.length>1;
            blocks.push(`<div class="appendix-signatures-block${isCom?' is-committee':''}">${list.map(s=>renderSpecSig(s.name,(s.position||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean),s.role||'',{compactSpace:isCom})).join('')}</div>`);
          }
        }catch{}
        continue;
      }
      const customTable=parseCustomTableToken(lines[i]);
      if(customTable){
        const marginStyle=customTable.align==='center'?'margin-left:auto;margin-right:auto;':customTable.align==='right'?'margin-left:auto;margin-right:0;':'margin-left:0;margin-right:auto;';
        const colgroup=`<colgroup>${customTable.colWidths.map(w=>`<col style="width:${w}%">`).join('')}</colgroup>`;
        const renderCustomRow=(row:typeof customTable.rows[number],isHead:boolean)=>{
          const tag=isHead?'th':'td';
          return `<tr>${row.map(cell=>{
            if(cell.hidden)return '';
            const attrs=[
              cell.colSpan&&cell.colSpan>1?` colspan="${cell.colSpan}"`:'',
              cell.rowSpan&&cell.rowSpan>1?` rowspan="${cell.rowSpan}"`:'',
              cell.align?` style="text-align:${cell.align}"`:'',
            ].join('');
            const textHtml=cell.text.split(/\r?\n|<br\s*\/?>/i).map(part=>inline(part)).join('<br>');
            return `<${tag}${attrs}>${cell.bold&&!isHead?`<strong>${textHtml}</strong>`:textHtml}</${tag}>`;
          }).join('')}</tr>`;
        };
        const hasHead=customTable.headerRow&&customTable.rows.length>0;
        const headCount=hasHead?Math.min(customTable.rows.length,Math.max(1,...customTable.rows[0].map(c=>c.rowSpan||1))):0;
        const theadHtml=headCount?`<thead>${customTable.rows.slice(0,headCount).map(r=>renderCustomRow(r,true)).join('')}</thead>`:'';
        const bodyRows=customTable.rows.slice(headCount);
        const tbodyHtml=`<tbody>${bodyRows.map(row=>renderCustomRow(row,false)).join('')}</tbody>`;
        blocks.push(`<table class="document-table custom-table${spendingPlan?' spending-plan-table':''}${customTable.compact?' custom-table-compact':''}${!customTable.bordered?' custom-table-borderless':''}" style="width:${customTable.widthPct}%;font-size:${customTable.fontPt}pt;${marginStyle}">${colgroup}${theadHtml}${tbodyHtml}</table>`);
        continue;
      }
      if(i+1<lines.length&&lines[i].includes('|')&&isTableRule(lines[i+1])){
        const head=cells(lines[i]);i+=2;const rows:string[][]=[];
        while(i<lines.length&&lines[i].includes('|'))rows.push(cells(lines[i++]));i--;
        if(spendingPlan){
        const titleLines=(d.headerSubtitle?d.headerSubtitle.split(/\r?\n/):[d.organization,d.subject]).map(line=>line.trim()).filter(Boolean);
        if(titleLines.length){
          blocks.push(`<div class="spending-plan-heading">${titleLines.map(line=>`<p class="spending-plan-title">${e(line)}</p>`).join('')}</div>`);
        }
        body();
        if(d.otherShowSignatures&&!d.hideSignature){
          const left={name:d.signer,position:d.position};
          const right=d.proposers[0]||{name:'',position:''};
          const renderSpSign=(person:{name:string;position:string},defaultRole:string)=>{
            const posLines=person.position.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
            const roleLine=posLines.length>1&&/^(ผู้รายงาน|หัวหน้าหน่วยงาน|ผู้จัดทำ|ผู้ตรวจสอบ|ผู้อนุมัติ)/.test(posLines[0])?posLines.shift()!:defaultRole;
            const posText=posLines.join(' ');
            const dots=roleLine.length>10?'.............................................':'..................................................';
            return `ลงชื่อ${dots}${e(roleLine)}<br>(${e(person.name.trim()||'............................................')})${posText?`<br>ตำแหน่ง&nbsp;&nbsp;&nbsp;${e(posText)}`:''}`;
          };
          blocks.push(`<div class="spending-plan-signatures"><table class="document-table spending-plan-sign-table"><colgroup><col style="width:50%"><col style="width:50%"></colgroup><tbody><tr><td>${renderSpSign(left,'ผู้รายงาน')}</td><td>${renderSpSign(right,'หัวหน้าหน่วยงาน')}</td></tr></tbody></table></div>`);
        }
        break;
      }
      if(assetRegister){
          const is12=head.length===12;
          const is8=head.length===8;
          const arColWidths=is12?[3.5,11,18.5,4,8.5,8.5,6.5,8.5,6,10.5,6,8.5]:is8?[5,14,26,6,12,11,14,12]:head.map(()=>Number((100/Math.max(1,head.length)).toFixed(2)));
          const arColgroup=`<colgroup>${arColWidths.map(w=>`<col style="width:${w}%">`).join('')}</colgroup>`;
          const isMoneyVal=(value:string)=>/^[*_]*[๐-๙0-9,]+(?:\.[๐-๙0-9]{2})[*_]*$/.test(value.trim());
          const arCellCls=(colIdx:number,val:string)=>{
            if(colIdx===2)return ' class="ar-left"';
            if(colIdx===5)return isMoneyVal(val)?' class="ar-money"':' class="ar-center"';
            if(colIdx===1)return ' class="ar-center ar-code"';
            if(colIdx===4)return ' class="ar-center ar-nowrap"';
            return ' class="ar-center"';
          };
          const isArSummary=(row:string[])=>row.some(cell=>/^[*_]*\s*รวม(?:ทั้งสิ้น|รายการ|ครุภัณฑ์)/.test((cell||'').trim()));
          const arBody=rows.map(row=>{
            const sum=isArSummary(row);
            return `<tr${sum?' class="ar-summary-row" data-procurement-footer="true"':''}>${head.map((_,n)=>`<td${arCellCls(n,row[n]||'')}>${inline(row[n]||'')}</td>`).join('')}</tr>`;
          }).join('');
          const arHead=head.map(cell=>`<th>${cell.split(/<br\s*\/?>/i).map(part=>inline(part.trim())).join('<br>')}</th>`).join('');
          blocks.push(`<table class="document-table asset-register-table${is12?' asset-register-12':is8?' asset-register-8':''}">${arColgroup}<thead><tr>${arHead}</tr></thead><tbody>${arBody}</tbody></table>`);
          continue;
        }
        const po=procurement&&d.layout==='procurement-po'&&head.length===6;
        const lastCol=head.length-1;
        const isMoney=(value:string)=>/^[*_]*[๐-๙0-9,]+(?:\.[๐-๙0-9]{2})[*_]*$/.test(value.trim());
        const isSummaryRow=(row:string[])=>head.length>=3&&!!row[0]&&!!row[lastCol]&&row.slice(1,lastCol).every(value=>!value)&&/^[*_]*\s*(?:รวม|ภาษี|ยอดรวม|ทั้งสิ้น|ส่วนลด|ค่าขนส่ง|สุทธิ)/.test(row[0].trim());
        let summaryStart=rows.length;
        while(summaryStart>1&&isSummaryRow(rows[summaryStart-1]))summaryStart--;
        const cellHtml=(raw:string)=>raw.split(/<br\s*\/?>/i).map(part=>inline(part)).join('<br>');
        const rowMarkup=(row:string[],index:number)=>{
          // Generated totals keep their label/amount and amount-in-words in merged cells.
          const populated=row.map((value,index)=>({value,index})).filter(cell=>cell.value);
          if(po&&populated[0]?.index===0&&populated.length<=2&&populated.every(cell=>cell.index===0||cell.index===5))return `<tr class="procurement-total"><td class="table-total-label" colspan="${populated.length===1?6:5}">${inline(row[0])}</td>${populated.length===2?`<td class="money">${inline(row[5])}</td>`:''}</tr>`;
          if(index>=summaryStart)return `<tr class="table-total" data-procurement-footer="true"><td class="table-total-label" colspan="${lastCol}">${inline(row[0])}</td><td class="money">${inline(row[lastCol])}</td></tr>`;
          return `<tr>${head.map((_,n)=>`<td${isMoney(row[n]||'')?' class="money"':''}>${cellHtml(row[n]||'')}</td>`).join('')}</tr>`;
        };
        const wordsIndex=po?rows.findIndex(row=>/^\(.+\)$/.test(row[0])&&row.slice(1).every(value=>!value)):-1;
        const totals=wordsIndex>=0?rows.slice(wordsIndex+1):[];
        const mergedTotals=totals.length>0&&totals.every(row=>row[0]&&row[5]&&row.slice(1,5).every(value=>!value));
        const tableBody=mergedTotals?rows.slice(0,wordsIndex).map((row,idx)=>rowMarkup(row,idx)).join('')+totals.map((row,index)=>`<tr class="procurement-total" data-procurement-footer="true">${index===0?`<td class="procurement-words" colspan="3" rowspan="${totals.length}">${inline(rows[wordsIndex][0])}</td>`:''}<td class="table-total-label" colspan="2">${inline(row[0])}</td><td class="money">${inline(row[5])}</td></tr>`).join(''):rows.map((row,idx)=>rowMarkup(row,idx)).join('');
        if(!procurement&&head.length===4&&rows.length>0&&rows.every(r=>budgetLedgerLabel.test((r[0]||'').trim()))&&((head[0]==='รายการ'&&head[1].includes('จำนวนเงิน'))||head.every(h=>!h.trim()))){blocks.push(budgetLedgerHtml(rows));continue;}
        const isProcurementTable=Boolean(d.procurementSource)||procurement;
        const autoWidths=isProcurementTable?computeProcurementColWidths(head,rows.slice(0,wordsIndex>=0?wordsIndex:summaryStart)):null;
        const colgroupHtml=autoWidths?`<colgroup>${autoWidths.map(w=>`<col style="width:${w}%">`).join('')}</colgroup>`:'';
        const isQtyUnit4=isProcurementTable&&head.length===4&&/ลำดับ/.test(head[0])&&/จำนวน/.test(head[2])&&/หน่วย/.test(head[3]);
        const isInspectionChecklist=isProcurementTable&&head.length===5&&/ลำดับ/.test(head[0])&&/จำนวน/.test(head[2])&&/หน่วย/.test(head[3])&&/ตรวจรับ/.test(head[4]);
        blocks.push(`<table class="document-table${isProcurementTable?' procurement-auto-fit':''}${isQtyUnit4?' procurement-qty-4':''}${isInspectionChecklist?' procurement-inspection-checklist':''}${po?' procurement-items':''}${procurement&&d.layout==='procurement-tor'?' procurement-tor-items':''}">${colgroupHtml}<thead><tr>${head.map(cell=>`<th>${inline(cell)}</th>`).join('')}</tr></thead><tbody>${tableBody}</tbody></table>`);
      }else if(lines[i].startsWith("## "))p(inline(lines[i].slice(3)),procurement&&d.layout==='procurement-tor'&&/^[๐-๙0-9]+\.[๐-๙0-9]+/.test(lines[i].slice(3).trim())?"title body-subheading tor-sub-heading":"title body-subheading");else if(!procurement&&budgetPipeRow(lines[i])){const ledgerRows:string[][]=[];while(i<lines.length){const r=budgetPipeRow(lines[i]);if(!r)break;ledgerRows.push(r);i++;}i--;blocks.push(budgetLedgerHtml(ledgerRows));}else if(!procurement&&inlineItemMatch(lines[i])){const itemRows:string[]=[];while(i<lines.length){const m=inlineItemMatch(lines[i]);if(!m)break;itemRows.push(`<tr><td>${inline(m[1])}</td><td>${inline(m[2])}</td><td>${inline(m[3])}</td><td>${inline(m[4])}</td><td>${inline(m[5])}</td></tr>`);i++;}i--;blocks.push(`<table class="document-table inline-item-list"><colgroup><col style="width:5%"><col style="width:62%"><col style="width:9%"><col style="width:9%"><col style="width:15%"></colgroup><tbody>${itemRows.join('')}</tbody></table>`);}else{const trimmedLine=lines[i].trim();if(procurement&&d.layout==='procurement-inspection'&&(/^(?:หมายเหตุ\s*:|เลขที่โครงการ|เลขคุมสัญญา|เลขคุมตรวจรับ)/.test(trimmedLine))){inspectionFootnotes.push(trimmedLine);continue;}const isInspLabel=procurement&&d.layout==='procurement-inspection'&&(['ผลการตรวจรับ','ค่าปรับ','๑. ผลการตรวจรับ','๒. ค่าปรับ','๓. การเบิกจ่ายเงิน'].includes(trimmedLine)||/^[๑๒๓123]\.\s*(?:ผลการตรวจรับ|ค่าปรับ|การเบิกจ่ายเงิน)/.test(trimmedLine));const isInspDisburse=procurement&&d.layout==='procurement-inspection'&&/^เบิกจ่ายเงิน\s+เป็นจำนวนเงินทั้งสิ้น/.test(trimmedLine);const subCheck=procurement&&d.layout==='procurement-inspection'&&/^[☑☐]\s*(?:ไม่)?ครบถ้วนตามสัญญา/.test(trimmedLine);const torSubItem=procurement&&d.layout==='procurement-tor'&&/^[๐-๙0-9]+\.[๐-๙0-9]+\.[๐-๙0-9]+(?:\s|$)/.test(trimmedLine);const torLevel1=procurement&&d.layout==='procurement-tor'&&!torSubItem&&/^[๐-๙0-9]+\.[๐-๙0-9]+(?:\s|$)/.test(trimmedLine);const lineCls=isInspLabel?'procurement-check-label':isInspDisburse?'procurement-disburse-line':subCheck?`${cls} procurement-subcheck`:torSubItem?`${cls} tor-sub-item`:torLevel1?`${cls} tor-level1-item`:cls;const finalCls=/^จึงเรียนมาเพื่อ/.test(trimmedLine)?`${lineCls} closing-lead`:lineCls;p(procurement&&/^[☑☐]/.test(lines[i])?`<span class="procurement-checkbox">${inline(lines[i])}</span>`:inline(lines[i]),finalCls);}
    }
  };
  const body=() => options.bodyBlocks ? blocks.push(...options.bodyBlocks) : d.contentBlocks.length&&!(d.type==='minutes'&&d.minutesMode==='agenda')?d.contentBlocks.forEach(b=>{
    if(b.kind==='line')p(`<span class="budget-label">${inline(b.label)}</span><span>${inline(b.text)}</span>`,"budget-line");
    else if(b.kind==='budget-money')p(`<span>${inline(b.label)}</span><span>เป็นเงิน</span><span>${inline(b.text)}</span><span>บาท</span>`,"budget-money");
    else p(inline(b.text),b.kind==='heading'?"title budget-heading":b.kind==='budget-detail'?"budget-detail":b.kind==='budget-spec'?"budget-spec":"body-text");
  }):(()=>{const sections=bodySections(d);return legacyPreludeCount&&sections.length?[{...sections[0],text:sections[0].text.split(/\n/).slice(legacyPreludeCount).join('\n')},...sections.slice(1)]:sections;})().filter(s=>s.text.trim()||(d.type==='minutes'&&d.minutesMode==='agenda'&&s.title)).forEach(s=>{if(s.speaker){const speaker=s.speaker;s.text.split(/\n+/).forEach((text,index)=>p((index===0?'<span class="minutes-speaker-person">'+e(speaker.name)+(speaker.role?'<br>'+e(speaker.role):'')+'</span>':'')+inline(text),'body-text minutes-speech'));return;}if(d.type==='minutes'&&d.minutesPack.enabled&&s.title==='ที่ประชุม'&&s.text.trim()){s.text.split(/\n+/).forEach((text,index)=>p((index===0?'<span class="minutes-speaker-person">ที่ประชุม</span>':'')+inline(text),'body-text minutes-speech'));return;}if(s.title&&(d.sectionHeadings||d.type==='minutes'&&d.minutesMode==='agenda'))p(inline(s.title),d.bodyMode==='structured'&&!(d.type==='minutes'&&d.minutesMode==='agenda')?"title structured-section-title":d.type==='minutes'?"title minutes-section-title":"title");if(s.text.trim())formattedLines(s.text);});
  const signatureMarkup=()=>{if(!automaticSigner)return '';const torRoleRe=/^(เจ้าหน้าที่กำหนดรายละเอียดคุณลักษณะเฉพาะฯ|เจ้าหน้าที่กำหนดคุณลักษณะเฉพาะฯ|ประธานกรรมการกำหนดคุณลักษณะเฉพาะฯ|ผู้ตรวจรับพัสดุ|ประธานกรรมการ|กรรมการและเลขานุการ|กรรมการตรวจรับพัสดุ|กรรมการ)$/;const posLines=d.position.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);const roleIdx=posLines.findIndex(line=>torRoleRe.test(line));const isDoc3=d.procurementSource?.docId==='3';const isDoc111=d.procurementSource?.docId==='11.1';if(isDoc3||isDoc111||roleIdx>=0){const isMultiCommittee=isDoc3||isDoc111;const people=isMultiCommittee?[{name:d.signer,position:d.position},...d.proposers].filter(p=>p.name.trim()||p.position.trim()):[{name:d.signer,position:d.position}];const isCommittee=people.length>1;const items=people.map((person,index)=>{const lines=person.position.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);const idx=lines.findIndex(line=>torRoleRe.test(line));const role=idx>=0?lines.splice(idx,1)[0]:(isDoc111?(isCommittee?(index===0?'ประธานกรรมการ':'กรรมการ'):'ผู้ตรวจรับพัสดุ'):(isCommittee?(index===0?'ประธานกรรมการ':index===people.length-1?'กรรมการและเลขานุการ':'กรรมการ'):'เจ้าหน้าที่กำหนดรายละเอียดคุณลักษณะเฉพาะฯ'));return renderSpecSig(person.name,lines,role,{compactSpace:isCommittee,twoCol:isMultiCommittee&&isCommittee,uniformFontPt:committeeFontPt(people,isMultiCommittee&&isCommittee)});});if(isMultiCommittee&&isCommittee)return `<div class="spec-committee-signatures${people.length>2?' spec-committee-staggered':''}">${items.join('')}</div>`;return items.join('');}return `<div class="signature"><div class="sign-space"></div><p>(${e(d.signer)})</p><p>${e(formatOfficialPosition(d.position))}</p></div>`;};
  const signature=() => blocks.push(signatureMarkup());
  const procurementSignatures=()=>{if(d.hideSignature)return '';if(d.layout==='procurement-tor'){return '';}if(d.layout==='procurement-po'){const raw=[{name:d.signer,position:d.position},...d.proposers].filter(person=>person.name.trim()||person.position.trim());if(!raw.length)return '';return `<div class="procurement-signatures po-signatures">${raw.map((person,index)=>{const roleLines=formatOfficialPosition(person.position).split(/\r?\n/).map(line=>line.trim()).filter(Boolean);const last=roleLines.at(-1)||'';const role=/^(ผู้สั่งซื้อ|ผู้สั่งจ้าง|ผู้ซื้อ|ผู้ว่าจ้าง|ผู้รับใบสั่งซื้อ|ผู้รับใบสั่งจ้าง)$/.test(last)?roleLines.pop()!:(index===0?'ผู้สั่งซื้อ':'ผู้รับใบสั่งซื้อ');const sigDate=d.procurementForm?.signatureDates[index]||'';return `<div class="signature"><div class="sign-space"></div><p class="signature-role-line">(ลงชื่อ) <span class="sig-dots">.............................</span> ${e(role)}</p><p>(${e(person.name)})</p>${roleLines.length?`<p>${e(roleLines.join('\n'))}</p>`:''}${sigDate?`<p>${e(sigDate)}</p>`:''}</div>`;}).join('')}</div>`;}if(d.layout==='procurement-inspection'||d.layout==='procurement-photos'){const raw=[{name:d.signer,position:d.position},...d.proposers].filter(person=>person.name.trim()||person.position.trim());const people=raw.length?raw:[{name:'',position:'ผู้ตรวจรับพัสดุ'}];const dots=d.layout==='procurement-photos'&&people.length>1?'........................':'........................................';return `<div class="procurement-signatures inspection-signatures${d.layout==='procurement-photos'?' photo-signatures':''}${people.length>1?' inspection-committee':''}">${people.map(person=>{const roleLines=formatOfficialPosition(person.position).split(/\r?\n/).map(line=>line.trim()).filter(Boolean);const last=roleLines.at(-1)||'';const role=/^(ผู้ตรวจรับพัสดุ|ประธานกรรมการ|กรรมการ|กรรมการตรวจรับพัสดุ)$/.test(last)?roleLines.pop()!:'ผู้ตรวจรับพัสดุ';return `<div class="signature"><div class="sign-space"></div><p class="signature-role-line">(ลงชื่อ) <span class="sig-dots">${dots}</span> ${e(role)}</p><p>(${e(person.name)})</p>${roleLines.length?`<p>${e(roleLines.join('\n'))}</p>`:''}</div>`;}).join('')}</div>`;}return proposerOnly?'':`<div class="procurement-signatures">${[{name:d.signer,position:d.position},...d.proposers].map((person,index)=>`<div class="signature"><div class="sign-space"></div><p>ลงชื่อ ................................................</p><p>(${e(person.name)})</p><p>${e(formatOfficialPosition(person.position))}</p>${d.procurementForm?.signatureDates[index]?`<p>${e(d.procurementForm.signatureDates[index])}</p>`:''}</div>`).join('')}</div>`;};
  const contact=() => { if(d.department) p(e(d.department),"contact"); if(d.phone) field("โทร.",d.phone); if(d.email) p(`<span class="label">ไปรษณีย์อิเล็กทรอนิกส์</span> ${escapeHtml(d.email)}`); };
  // The bundled 2320×1811 scan includes white margins and speckles. The CSS
  // viewport (498,324,1194,1340) measures the emblem, not the scan's outer box.
  const emblem = `<span class="garuda" role="img" aria-label="ตราครุฑ"><img class="garuda-source" src="${assets.garuda}" alt="" /></span>`;
  const attachmentLabel=(file:Draft['attachmentFiles'][number])=>`${file.showNameInDocument===false?'เอกสารแนบ':file.description} จำนวน ${file.quantity} ${file.unit}`;
  const enclosures=[
    ...d.appendixPages.map((page,index)=>`${page.title.split(/\r?\n/)[0]?.trim()||`เอกสารแนบท้ายฉบับที่ ${index+1}`} จำนวน 1 ฉบับ`),
    ...(d.appendixImages.length?[`${d.appendixTitle.trim()||"ภาพประกอบเอกสารแนบท้าย"} จำนวน ${Math.ceil(d.appendixImages.length/resolvePhotosPerPage(d.appendixLayout,d.appendixImages.length,'appendix'))} แผ่น`]:[]),
    ...d.attachmentFiles.map(attachmentLabel),
    ...d.additionalEnclosures.split(/\r?\n/).map(item=>item.trim()).filter(Boolean),
  ];
  const enclosureField=()=>enclosures.forEach((item,index)=>p(`<span class="label">${index===0?e("สิ่งที่ส่งมาด้วย"):""}</span><span class="enclosure-value">${enclosures.length>1?`${e(String(index+1))}. `:""}${e(item)}</span>`,index===0?"enclosure-row enclosure-first":"enclosure-row"));
  switch(d.type) {
    case "external":
      blocks.push(`<div class="letter-head">${emblem}<div class="letter-number">ที่ ${e(d.number)}</div><div class="letter-agency">${e(d.organization)}<br>${e(d.address)}</div></div>`);
      p(e(date),"date"); field("เรื่อง",d.subject); field(d.salutation,d.recipient);
      if(d.reference) field("อ้างถึง",d.reference); enclosureField();
      body(); blocks.push(`<div class="signoff-group"><p class="closing">${e(d.closing)||"&nbsp;"}</p>${signatureMarkup()}</div>`); contact(); if(d.copies) field("สำเนาส่ง",d.copies); break;
    case "internal": case "memorandum":
      blocks.push(`<div class="memo-head">${d.type==="internal"||d.memoEmblem?emblem:""}<strong><span class="memo-title-text">บันทึก<span class="memo-kho">ข้อความ</span></span></strong></div>`);
      field("ส่วนราชการ",[d.department.trim()&&d.organization.trim()&&d.department.includes(d.organization.trim())?d.department.trim():[d.department.trim(),d.organization.trim()].filter(Boolean).join(" "),d.phone?"โทร. "+d.phone:""].filter(Boolean).join("  "),"memo-field");
      blocks.push(`<div class="memo-row"><p class="memo-field"><b>ที่</b><span class="memo-value">${e(d.number)||'&nbsp;'}</span></p><p class="memo-field"><b>วันที่</b><span class="memo-value">${e(date)||'&nbsp;'}</span></p></div>`);
      field("เรื่อง",d.subject,"memo-field"); field(d.salutation,d.recipient,"salutation"); body(); if(d.attachmentFiles.length)p(e(d.attachmentPhrase+" ได้แก่ "+d.attachmentFiles.map((a,i)=>`${i+1}. ${attachmentLabel(a)}`).join("; ")),"body-text"); if(!options.bodyBlocks)signature(); break;
    case "stamped":
      blocks.push(`<div class="letter-head">${emblem}<div class="letter-number">ที่ ${e(d.number)}</div></div>`);
      field("ถึง",d.recipient); body(); p(e(d.organization),"closing"); p(e(date),"closing");
      p("[พื้นที่ประทับตราส่วนราชการ และลงชื่อย่อกำกับตรา]","stamp-placeholder"); contact(); break;
    case "order": case "regulation": case "rule": case "announcement": case "statement": case "news":
      if(t.mark) blocks.push(`<div class="center-emblem">${emblem}</div>`);
      p(`${e(t.name)}${e(d.organization)}`,"center title");
      if(d.type==="order") p(`ที่ ${e(d.number)}`,"center");
      p(`${d.type==="regulation"||d.type==="rule"?'ว่าด้วย':'เรื่อง'} ${e(d.subject)}`,headerSubtitleLines.length?"center title header-subject-has-sub":"center title");
      headerSubtitleLines.forEach((line,index)=>p(e(line),index===headerSubtitleLines.length-1?"center title header-subtitle header-subtitle-last":"center title header-subtitle"));
      if((d.type==="regulation"||d.type==="rule")&&d.number)p(`(ฉบับที่ ${e(d.number)})`,"center");
      if((d.type==="regulation" || d.type==="rule")&&d.date) p(`พ.ศ. ${e(String(documentYear(d.date,"calendar")))}`,"center");
      if(d.type==="statement" && d.number) p(`ฉบับที่ ${e(d.number)}`,"center");
      p("____________________","center divider"); body();
      if(d.effectiveDate) p(e(d.effectiveDate),"body-text");
      if(d.type==="news" || d.type==="statement") { p(e(d.organization),"closing"); p(e(date),"closing"); }
      else { const isOrdAnn=d.type==="order"||d.type==="announcement"; p(`${d.type==="order"?"สั่ง": "ประกาศ"} ณ วันที่ ${e(date)}`,isOrdAnn?"issued issued-official":"issued"); if(d.type==="order"&&d.orderReceivedBy)p(`รับคำสั่ง${e(d.orderReceivedBy)}`,"received-order");signature(); } break;
    case "certificate":
      blocks.push(`<div class="letter-head">${emblem}<div class="letter-number">ที่ ${e(d.number)}</div><div class="letter-agency">${e(d.organization)}<br>${e(d.address)}</div></div>`);
      body(); p(`ให้ไว้ ณ วันที่ ${e(date)}`,"issued"); signature();
      if(d.certificatePhotoArea) blocks.push(`<div class="certificate-photo-area"><div class="certificate-photo">รูปถ่าย<br>(ถ้ามี)<br>${e("ขนาด 4 × 6 ซม.")}</div><p>ลงชื่อ ................................................</p><p>(${e(d.certificateRecipient)})</p><p>ผู้ได้รับการรับรอง</p><p class="certificate-seal">(ประทับตราชื่อส่วนราชการ)</p></div>`);
      break;
    case "minutes": {
      if(d.minutesPack.enabled){
        const pack=d.minutesPack;
        const part:MinutesPartFilter=options.minutesPart??'all';
        const showAttendance=pack.includeAttendance&&(part==='all'||part==='attendance');
        const showAgenda=pack.includeAgenda&&(part==='all'||part==='agenda');
        const showMinutes=pack.includeMinutes&&(part==='all'||part==='minutes');
        const showPhotos=pack.includePhotos&&gridAppendix.length>0&&(part==='all'||part==='minutes');
        const committeeName=pack.committeeName.trim()||d.minutesTitle.trim()||d.subject.trim();
        const projectName=pack.projectName.trim()||(pack.committeeName.trim()?d.subject.trim():'');
        const procurementMethod=pack.procurementMethod.trim();
        const fiscalYear=pack.fiscalYear.trim()||(d.date?String(documentYear(d.date,'fiscal')):'');
        const weekdayDate=thaiDateWithWeekday(d.date)||date;
        const startTimeText=formatMeetingTime(d.startTime);
        const endTimeText=formatMeetingTime(d.endTime);
        const dateLine=[weekdayDate,startTimeText?`เวลา ${startTimeText}`:'',d.meetingNo.trim()?`ครั้งที่ ${d.meetingNo.trim()}`:''].filter(Boolean).join(' ');
        const locationLine=d.location.trim()?`ณ ${d.location.trim()}`:'';
        const splitName=(full:string)=>{
          const trimmed=full.trim().replace(/\s+/g,' ');
          const lastSpace=trimmed.lastIndexOf(' ');
          return lastSpace>0?[trimmed.slice(0,lastSpace),trimmed.slice(lastSpace+1)]:[trimmed,''];
        };
        const renderPackHeader=(titleLine:string,includeFiscalYear:boolean)=>{
          p(e(titleLine),'center title minutes-pack-head minutes-doc-start');
          if(committeeName)p(e(committeeName),'center title minutes-pack-head');
          if(projectName)p(e(projectName),'center title minutes-pack-head');
          if(procurementMethod)p(e(procurementMethod),'center title minutes-pack-head');
          if(includeFiscalYear&&fiscalYear)p(e(`ประจำปีงบประมาณ พ.ศ. ${fiscalYear}`),'center title minutes-pack-head');
          if(dateLine)p(e(dateLine),'center minutes-pack-meta');
          if(locationLine)p(e(locationLine),'center minutes-pack-meta minutes-pack-meta-last');
        };
        if(showAttendance){
          renderPackHeader(pack.attendanceTitle.trim()||'ใบเซ็นชื่อการประชุม',true);
          const signInMembers=d.meetingMembers.filter(m=>m.status!=='absent'&&(m.name.trim()||m.role.trim()||m.position.trim()));
          const rows=signInMembers.length?signInMembers:[{name:'',position:'',role:'ประธานกรรมการ',status:'present' as const,note:''},{name:'',position:'',role:'กรรมการ',status:'present' as const,note:''},{name:'',position:'',role:'กรรมการและเลขานุการ',status:'present' as const,note:''}];
          blocks.push(`<table class="document-table minutes-signin-table"><colgroup><col style="width:10%"><col style="width:22%"><col style="width:18%"><col style="width:26%"><col style="width:24%"></colgroup><thead><tr><th>ลำดับ</th><th colspan="2">ชื่อ - นามสกุล</th><th>ตำแหน่ง</th><th>ลายมือชื่อ</th></tr></thead><tbody>${rows.map((m,i)=>{const [first,last]=splitName(m.name);return `<tr><td class="minutes-signin-no">${e(String(i+1))}</td><td class="minutes-signin-first">${e(first)||'&nbsp;'}</td><td class="minutes-signin-last">${e(last)||'&nbsp;'}</td><td>${e(m.role||m.position)||'&nbsp;'}</td><td>&nbsp;</td></tr>`;}).join('')}</tbody></table>`);
        }
        if(showAgenda){
          renderPackHeader('ระเบียบวาระการประชุม',true);
          const agendas=d.meetingAgenda.length?d.meetingAgenda:[{title:'เรื่องที่ประธานแจ้งให้ที่ประชุมทราบ',agendaSummary:'',discussion:'',resolution:'',resolutionLabel:'ที่ประชุม' as const},{title:'เรื่องรับรองรายงานการประชุม',agendaSummary:'',discussion:'',resolution:'',resolutionLabel:'ที่ประชุม' as const},{title:'เรื่องเพื่อพิจารณา',agendaSummary:'',discussion:'',resolution:'',resolutionLabel:'ที่ประชุม' as const},{title:'เรื่องอื่นๆ (ถ้ามี)',agendaSummary:'',discussion:'',resolution:'',resolutionLabel:'ที่ประชุม' as const}];
          agendas.forEach((a,i)=>{
            blocks.push(`<p class="minutes-agenda-row"><span class="minutes-agenda-label">${e(`ระเบียบวาระที่ ${i+1}`)}</span><span class="minutes-agenda-title">${e(a.title)}</span></p>`);
            const summary=(a.agendaSummary||'').trim();
            if(summary){
              summary.split(/\r?\n/).filter(l=>l.trim()).forEach(line=>p(inline(line),'minutes-agenda-summary'));
            }else if(pack.agendaEmptyStyle==='none'){
              p(e('-ไม่มี-'),'minutes-agenda-summary');
            }else{
              const dots='.'.repeat(145);
              blocks.push(`<p class="minutes-agenda-dots">${dots}</p><p class="minutes-agenda-dots">${dots}</p><p class="minutes-agenda-dots">${dots}</p>`);
            }
          });
        }
        if(showMinutes){
          renderPackHeader('รายงานการประชุม',false);
          const present=d.meetingMembers.filter(m=>m.status==='present'&&(m.name.trim()||m.role.trim()||m.position.trim()));
          if(present.length){
            p(e('ผู้มาประชุม'),'title minutes-roster-label');
            blocks.push(`<table class="document-table minutes-attendee-list"><colgroup><col style="width:10%"><col style="width:48%"><col style="width:42%"></colgroup><tbody>${present.map((m,i)=>`<tr><td class="minutes-att-no">${e(String(i+1))}.</td><td>${e(m.name)}</td><td>${e(m.role||m.position)}</td></tr>`).join('')}</tbody></table>`);
          }else if(d.attendees.trim()){
            field('ผู้มาประชุม',d.attendees);
          }
          const absent=d.meetingMembers.filter(m=>m.status==='absent'&&m.name.trim()).map(m=>[m.name,m.role||m.position,m.note?'เหตุผล: '+m.note:''].filter(Boolean).join('  '));
          const absentText=[...absent,d.absentees.trim()].filter(Boolean).join('\n');
          if(absentText)field('ผู้ไม่มาประชุม',absentText);
          const participants=d.meetingMembers.filter(m=>m.status==='participant'&&m.name.trim()).map(m=>[m.name,m.role||m.position].filter(Boolean).join('  '));
          const participantsText=[...participants,d.participants.trim()].filter(Boolean).join('\n');
          if(participantsText)field('ผู้เข้าร่วมประชุม',participantsText);
          if(startTimeText)field('เริ่มประชุมเวลา',startTimeText);
          body();
          if(enclosures.length&&!showPhotos){p('เอกสารประกอบการประชุม','title');enclosures.forEach((item,index)=>p(e(`${index+1}. ${item}`)));}
          if(endTimeText)field('เลิกประชุมเวลา',endTimeText);
          const packSigners:{name:string;lineRole:string;subLabel:string}[]=[];
          if(d.recorder.trim()||d.recorderRole.trim()){
            packSigners.push({name:d.recorder,lineRole:d.recorderPosition.trim()||'กรรมการและเลขานุการ',subLabel:d.recorderRole.trim()||'ผู้จดรายงานการประชุม'});
          }
          if(pack.reviewerName.trim()){
            packSigners.push({name:pack.reviewerName,lineRole:pack.reviewerRole.trim()||'ประธานกรรมการ',subLabel:pack.reviewerLabel.trim()||'ผู้ตรวจรายงานการประชุม'});
          }
          for(const extra of d.meetingSigners){
            if(extra.name.trim()||extra.role.trim()){
              packSigners.push({name:extra.name,lineRole:extra.role.trim(),subLabel:extra.position.trim()});
            }
          }
          for(const person of packSigners){
            blocks.push(`<div class="signature minutes-signature minutes-pack-signature"><div class="sign-space"></div><p class="signature-role-line">ลงชื่อ .......................................... ${e(person.lineRole)}</p><p>(${e(person.name)})</p>${person.subLabel?`<p>${e(person.subLabel)}</p>`:''}</div>`);
          }
        }
        if(showPhotos){
          const perPage=resolvePhotosPerPage(d.appendixLayout,gridAppendix.length,'minutes');
          const sheetCls=resolvePhotoSheetClass(d.appendixLayout,perPage);
          const sheetCount=Math.max(1,Math.ceil(gridAppendix.length/perPage));
          const reporterName=pack.photoReporterName.trim()||d.recorder.trim();
          const reporterRole=pack.photoReporterRole.trim()||d.recorderPosition.trim()||'กรรมการและเลขานุการ';
          const photoHeadHtml=`<div class="minutes-photo-heading"><p class="center title minutes-pack-head">${e(pack.photoTitle.trim()||'สำเนาภาพถ่ายแนบท้ายรายงานการประชุม')}</p>${committeeName?`<p class="center title minutes-pack-head">${e(committeeName)}</p>`:''}${projectName?`<p class="center title minutes-pack-head">${e(projectName)}</p>`:''}${procurementMethod?`<p class="center title minutes-pack-head">${e(procurementMethod)}</p>`:''}</div>`;
          for(let sheet=0;sheet<sheetCount;sheet++){
            const batch=gridAppendix.slice(sheet*perPage,(sheet+1)*perPage);
            const isLast=sheet===sheetCount-1;
            const gridHtml=batch.map(({item,index})=>`<figure class="appendix-draggable minutes-photo-item" data-appendix-id="${item.id}" data-appendix-width="${item.widthMm}"><div class="minutes-photo-frame">${appendixImages[item.id]?`<span class="appendix-img-wrap" style="width:${item.widthMm}mm"><img src="${escapeHtml(appendixImages[item.id])}" alt="${e(`ภาพที่ ${index+1}`)}"></span>`:'<p class="appendix-image-missing">กำลังโหลดภาพแนบท้าย</p>'}</div>${item.caption?`<figcaption>${e(item.caption)}</figcaption>`:''}</figure>`).join('');
            const sigHtml=isLast?`<div class="signature minutes-photo-signature"><div class="sign-space"></div><p class="signature-role-line">ลงชื่อ...................................................................ผู้รายงาน</p><p>(${e(reporterName)})</p>${reporterRole?`<p>${e(reporterRole)}</p>`:''}</div>`:'';
            blocks.push(`<section class="appendix-sheet minutes-photo-sheet ${sheetCls}">${photoHeadHtml}<div class="minutes-photo-grid">${gridHtml}</div>${sigHtml}</section>`);
          }
        }
        break;
      }
      if(d.minutesTitle.trim()){p(e(d.minutesTitle),"center title");p(e(d.subject),"center title");}
      else p(`รายงานการประชุม${e(d.subject)}`,"center title");
      p(`ครั้งที่ ${e(d.meetingNo)}`,"center");p(`เมื่อ ${e(date)}`,"center");p(`ณ ${e(d.location)}`,"center");p("____________________","center divider");
      if(d.minutesAttendanceMode==='table'){
        const attendanceTable=(status:'present'|'participant',label:string)=>{
          const members=d.meetingMembers.filter(m=>m.status===status);if(!members.length)return;
          p(e(label),'title minutes-roster-heading');
          blocks.push(`<table class="document-table minutes-attendance"><thead><tr><th style="width:10%">ลำดับ</th><th style="width:25%">ชื่อ - สกุล</th><th style="width:30%">ตำแหน่ง / หน้าที่</th><th style="width:20%">ลายมือชื่อ</th><th style="width:15%">หมายเหตุ</th></tr></thead><tbody>${members.map((m,i)=>`<tr><td>${e(String(i+1))}</td><td>${e(m.name)}</td><td>${e(m.position)}${m.role?'<br>'+e(m.role):''}</td><td>&nbsp;</td><td>${e(m.note)}</td></tr>`).join('')}</tbody></table>`);
        };
        attendanceTable('present','ผู้มาประชุม');if(d.attendees.trim())field('ผู้มาประชุมเพิ่มเติม',d.attendees);
        const absent=d.meetingMembers.filter(m=>m.status==='absent').map(m=>[m.name,m.position,m.role,m.note?'เหตุผล: '+m.note:''].filter(Boolean).join('  '));
        field('ผู้ไม่มาประชุม',[...absent,d.absentees].filter(Boolean).join('\n')||'ไม่มี');
        attendanceTable('participant','ผู้เข้าร่วมประชุม');if(d.participants.trim()||!d.meetingMembers.some(m=>m.status==='participant'))field('ผู้เข้าร่วมประชุม',d.participants||'ไม่มี');
      }else{field('ผู้มาประชุม',d.attendees);field('ผู้ไม่มาประชุม',d.absentees||'ไม่มี');field('ผู้เข้าร่วมประชุม',d.participants||'ไม่มี');}
      field('เริ่มประชุมเวลา',d.startTime);body();
      if(enclosures.length){p('เอกสารประกอบการประชุม','title');enclosures.forEach((item,index)=>p(e(`${index+1}. ${item}`)));}
      field('เลิกประชุมเวลา',d.endTime);
      if(d.minutesAttendanceMode==='table'||d.recorderPosition||d.meetingSigners.length){
        const people=[{name:d.recorder,position:d.recorderPosition,role:d.recorderRole},...d.meetingSigners];
        for(const person of people)blocks.push(`<div class="signature minutes-signature"><div class="sign-space"></div><p>ลงชื่อ ................................................</p><p>(${e(person.name)})</p>${person.position?`<p>${e(person.position)}</p>`:''}<p>${e(person.role)}</p></div>`);
      }else p(`${e(d.recorder)}\n${e(d.recorderRole)}`,"closing");
      break;
    }
    case "blank": {
      if(d.headerSubtitle.trim())p(e(d.headerSubtitle),"center title");
      body();
      if(d.otherShowSignatures)signature();
      break;
    }
    case "tor": {
      const tdoc=d.torDoc;
      if(tdoc.headingPrefix.trim())p(e(tdoc.headingPrefix.trim()),"center title tor-doc-head");
      if(d.subject.trim())p(e(d.subject.trim()),"center title tor-doc-head");
      p("*******************","center tor-doc-divider");
      for(const sec of bodySections(d)){
        const isSub=/^4\.[12]\s/.test(sec.title);
        p(inline(sec.title),isSub?"title tor-doc-subheading":"title tor-doc-heading");
        if(sec.text.trim())formattedLines(sec.text,"body-text tor-doc-body");
      }
      break;
    }
    case "plan": {
      const pd=d.planDoc;
      const isP03=pd.formKind==='p03';
      const isCompare=pd.actionMode==='change'||pd.actionMode==='edit';
      const actionLabel=planActionLabel(pd.actionMode);
      const badgeLabel=isP03?'แบบ ผ.03':'แบบ ผ.02';
      const orgName=d.organization.trim()||'เทศบาลตำบลฉลอง';
      const periodText=pd.planPeriod.trim()||'2566 - 2570';
      const roundText=pd.roundNo.trim();
      const yrs=pd.years;
      const dot=(val:string,fallback='................................................................')=>val.trim()?e(val.trim()):fallback;

      // Top-right form badge + centered official title block
      blocks.push(`<div class="plan-top-bar"><span class="plan-badge">${e(badgeLabel)}</span></div>`);
      if(isP03){
        p(e('บัญชีครุภัณฑ์'),'center title plan-title-line');
        p(e('สำหรับที่ไม่ได้ดำเนินการจัดทำเป็นโครงการพัฒนาท้องถิ่น'),'center title plan-title-line');
      }else{
        p(e('รายละเอียดโครงการพัฒนา'),'center title plan-title-line');
      }
      p(e(`แผนพัฒนาท้องถิ่น (พ.ศ. ${periodText}) ${actionLabel}${roundText?` ครั้งที่ ${roundText}`:''}`),'center title plan-title-line');
      p(e(orgName),isP03?'center title plan-title-line':'center title plan-title-line plan-title-last');

      // Strategic / Category header block
      if(isP03){
        p(e('ประเภทครุภัณฑ์'),'center title plan-title-line plan-title-last');
        p(`${e('1. ประเภทครุภัณฑ์')} ${dot(pd.assetCategory,'....................................')}`,'title plan-meta-line plan-meta-indent1');
        p(`${e('1.1 กลยุทธ์')} ${dot(pd.assetStrategy,'การพัฒนาและปรับปรุงเครื่องมือ เครื่องใช้ สิ่งอำนวยความสะดวกและอาคารสถานที่')}`,'title plan-meta-line plan-meta-indent2');
        p(`${e('(1) แผนงาน')} ${dot(pd.assetWorkPlan,'.....................................................')}`,'title plan-meta-line plan-meta-indent3 plan-meta-last');
      }else{
        p(`${e('ก. ยุทธศาสตร์ชาติ 20 ปี ยุทธศาสตร์ที่')} ${dot(pd.nationalStrategy)}`,'title plan-meta-line');
        p(`${e('ข. แผนพัฒนาเศรษฐกิจและสังคมแห่งชาติ ฉบับที่ 13 หมุดหมายที่')} ${dot(pd.nesdpMilestone)}`,'title plan-meta-line');
        p(`${e('ค. Sustainable Development Goals : SDGs เป้าหมายที่')} ${dot(pd.sdgGoal)}`,'title plan-meta-line');
        p(`${e('ง. ยุทธศาสตร์จังหวัดภูเก็ต ยุทธศาสตร์ที่')} ${dot(pd.provinceStrategy)}`,'title plan-meta-line');
        p(`${e('จ. ยุทธศาสตร์การพัฒนาของ อปท.ในเขตจังหวัดภูเก็ต ยุทธศาสตร์ที่')} ${dot(pd.localProvinceStrategy)}`,'title plan-meta-line');
        if(pd.actionMode==='edit'){
          p(`${e('(ของเดิม) ยุทธศาสตร์')}${e(orgName)} ${e('ที่')} ${dot(pd.municipalityStrategy)}`,'title plan-meta-line plan-meta-indent1');
          p(`${e('(ขอแก้ไขเป็น) ยุทธศาสตร์')}${e(orgName)} ${e('ที่')} ${dot(pd.municipalityStrategyNew)}`,'title plan-meta-line plan-meta-indent1');
        }else{
          p(`${e('ยุทธศาสตร์')}${e(orgName)} ${e('ที่')} ${dot(pd.municipalityStrategy)}`,'title plan-meta-line plan-meta-indent1');
        }
        p(`${e('1.1 กลยุทธ์')} ${dot(pd.strategySub)}`,'title plan-meta-line plan-meta-indent2');
        p(`${e('(1) แผนงาน')} ${dot(pd.workPlan)}`,'title plan-meta-line plan-meta-indent3 plan-meta-last');
      }

      // Table colgroup & 2-row thead
      const colgroup=isP03
        ?'<colgroup><col style="width:4%"><col style="width:15%"><col style="width:24%"><col style="width:6%"><col style="width:6%"><col style="width:6%"><col style="width:6%"><col style="width:7%"><col style="width:17%"><col style="width:9%"></colgroup>'
        :'<colgroup><col style="width:4%"><col style="width:13%"><col style="width:12%"><col style="width:14%"><col style="width:6%"><col style="width:6%"><col style="width:6%"><col style="width:6%"><col style="width:7%"><col style="width:9%"><col style="width:10%"><col style="width:7%"></colgroup>';
      const yearHeaders=yrs.map(yr=>`<th>${e(yr)}<br>${e('(บาท)')}</th>`).join('');
      const thead=isP03
        ?`<thead><tr><th rowspan="2">${e('ที่')}</th><th rowspan="2">${e('ครุภัณฑ์')}</th><th rowspan="2">${e('เป้าหมาย')}<br>${e('(ผลผลิตของครุภัณฑ์)')}</th><th colspan="5">${e('งบประมาณ')}</th><th rowspan="2">${e('ผลที่คาดว่าจะได้รับ')}</th><th rowspan="2">${e('หน่วยงานรับผิดชอบหลัก')}</th></tr><tr>${yearHeaders}</tr></thead>`
        :`<thead><tr><th rowspan="2">${e('ลำดับที่')}</th><th rowspan="2">${e('โครงการ')}</th><th rowspan="2">${e('วัตถุประสงค์')}</th><th rowspan="2">${e('เป้าหมาย')}<br>${e('(ผลผลิตของโครงการ)')}</th><th colspan="5">${e('งบประมาณ')}</th><th rowspan="2">${e('ตัวชี้วัด')}<br>${e('(KPI)')}</th><th rowspan="2">${e('ผลที่คาดว่าจะได้รับ')}</th><th rowspan="2">${e('หน่วยงานรับผิดชอบหลัก')}</th></tr><tr>${yearHeaders}</tr></thead>`;

      const fmtCell=(v:string)=>v.trim()?inline(v.trim()):'&nbsp;';
      const fmtMoney=(v:string)=>{
        const trimmed=v.trim();
        if(!trimmed||trimmed==='-')return '-';
        const n=parseBudgetCell(trimmed);
        return n>0?e(formatBudgetCell(n)):e(trimmed);
      };
      const renderDataCells=(row:typeof pd.items[number]['current'])=>{
        const budgets=[row.y1,row.y2,row.y3,row.y4,row.y5].map(v=>`<td class="plan-money">${fmtMoney(v)}</td>`).join('');
        if(isP03){
          return `<td>${fmtCell(row.name)}</td><td>${fmtCell(row.target)}</td>${budgets}<td>${fmtCell(row.outcome)}</td><td class="plan-agency">${fmtCell(row.agency)}</td>`;
        }
        return `<td>${fmtCell(row.name)}</td><td>${fmtCell(row.objective)}</td><td>${fmtCell(row.target)}</td>${budgets}<td>${fmtCell(row.kpi)}</td><td>${fmtCell(row.outcome)}</td><td class="plan-agency">${fmtCell(row.agency)}</td>`;
      };

      const bodyRows:string[]=[];
      const items=pd.items;
      if(!isCompare){
        const yearCounts=[0,0,0,0,0];
        const yearTotals=[0,0,0,0,0];
        items.forEach((it,idx)=>{
          const vals=[it.current.y1,it.current.y2,it.current.y3,it.current.y4,it.current.y5];
          vals.forEach((v,yi)=>{
            const n=parseBudgetCell(v);
            if(n>0){yearCounts[yi]++;yearTotals[yi]+=n;}
          });
          bodyRows.push(`<tr><td class="plan-no">${e(String(idx+1))}</td>${renderDataCells(it.current)}</tr>`);
        });
        const leadSpan=isP03?3:4;
        const tailSpan=isP03?2:3;
        const countLabel=isP03?'รวมรายการ':'รวมโครงการ';
        bodyRows.push(`<tr class="plan-summary-row" data-procurement-footer="true"><td colspan="${leadSpan}" class="plan-summary-label">${e(countLabel)}</td>${yearCounts.map(c=>`<td class="plan-money">${c?e(String(c)):'-'}</td>`).join('')}<td colspan="${tailSpan}">&nbsp;</td></tr>`);
        bodyRows.push(`<tr class="plan-summary-row" data-procurement-footer="true"><td colspan="${leadSpan}" class="plan-summary-label">${e('รวมงบประมาณ')}</td>${yearTotals.map(t=>`<td class="plan-money">${t?e(formatBudgetCell(t)):'-'}</td>`).join('')}<td colspan="${tailSpan}">&nbsp;</td></tr>`);
      }else{
        const spanCols=isP03?9:11;
        const changePrefix=planChangeBannerPrefix(pd.actionMode);
        items.forEach((it,idx)=>{
          const oldPage=it.oldRefPage.trim()?e(it.oldRefPage.trim()):'........';
          const oldOrd=it.oldRefOrder.trim()?e(it.oldRefOrder.trim()):'.........';
          const oldEd=it.oldRefEdition.trim()?e(it.oldRefEdition.trim()):'........................';
          const newPage=it.newRefPage.trim()?e(it.newRefPage.trim()):'........';
          const newOrd=it.newRefOrder.trim()?e(it.newRefOrder.trim()):'.........';
          const newEd=it.newRefEdition.trim()?e(it.newRefEdition.trim()):(roundText?e(roundText):'....../25...');
          bodyRows.push(`<tr data-row-group="4"><td rowspan="4" class="plan-no">${e(String(idx+1))}</td><td colspan="${spanCols}" class="plan-banner"><span class="plan-banner-tag">${e('ของเดิม')}</span> ${e('หน้าที่')} ${oldPage} ${e('ลำดับที่')} ${oldOrd} ${e(`แผนพัฒนาท้องถิ่น (พ.ศ. ${periodText})`)} ${oldEd}</td></tr>`);
          bodyRows.push(`<tr>${renderDataCells(it.oldData)}</tr>`);
          bodyRows.push(`<tr><td colspan="${spanCols}" class="plan-banner"><span class="plan-banner-tag">${e(changePrefix)}</span> ${e('หน้าที่')} ${newPage} ${e('ลำดับที่')} ${newOrd} ${e(`แผนพัฒนาท้องถิ่น (พ.ศ. ${periodText}) ครั้งที่`)} ${newEd}</td></tr>`);
          bodyRows.push(`<tr>${renderDataCells(it.current)}</tr>`);
        });
      }

      blocks.push(`<table class="document-table plan-table">${colgroup}${thead}<tbody>${bodyRows.join('')}</tbody></table>`);
      if(pd.note.trim()||isCompare){
        const noteText=pd.note.trim()||(pd.actionMode==='edit'
          ?'........................................................................................................................'
          :'........................................................................................................................');
        p(`<strong>${e('หมายเหตุ :')}</strong> ${inline(noteText)}`,'plan-note');
      }
      break;
    }
    case "withholding-tax": {
      const wt=d.withholdingTaxDoc;
      const calc=calculateWithholdingTax(wt);
      const thaiMonths=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
      const splitIso=(iso?:string)=>{
        if(!iso||!/^\d{4}-\d{2}-\d{2}$/.test(iso))return {day:'',month:'',year:''};
        const [yy,mm,dd]=iso.split('-').map(Number);
        return {day:String(dd),month:thaiMonths[mm-1]||'',year:String(yy+543)};
      };
      const fmtAmt=(n:number)=>n>0?e(n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})):'-';
      const renderBoxes=(raw:string)=>`<table class="wht-boxes"><tbody><tr>${splitTaxIdDigits(raw).map(ch=>`<td>${ch?e(ch):'&nbsp;'}</td>`).join('')}</tr></tbody></table>`;
      const vDate=splitIso(wt.voucherDate);
      const cDate=splitIso(wt.contractDate);
      const pDate=splitIso(wt.payDate);
      const payDateShort=pDate.day?e(`${pDate.day}/${Number(wt.payDate.slice(5,7))}/${pDate.year}`):'';
      const isJuristic=wt.payeeType==='juristic';
      const incomeCell=fmtAmt(calc.incomeAmount);
      const taxCell=calc.taxAmount>0?fmtAmt(calc.taxAmount):(calc.isExempt?e('ยกเว้น'):'-');
      const totalIncomeCell=fmtAmt(calc.incomeAmount);
      const totalTaxCell=calc.taxAmount>0?fmtAmt(calc.taxAmount):'-';
      const signerName=wt.signerName.trim()||d.signer.trim();
      const signerPos=wt.signerPosition.trim()||d.position.trim();

      blocks.push(`<div class="wht-title">${e('ใบรับรองการหักภาษี ณ ที่จ่าย')}</div>`);
      blocks.push(`<div class="wht-form-code">${e(wt.formCode||'แบบ 4235')}</div>`);

      blocks.push(`<div class="wht-sec-head">${e('ผู้มีหน้าที่หักภาษี ณ ที่จ่าย :')}</div>`);
      blocks.push(`<div class="wht-row"><span class="wht-lbl">${e('ส่วนราชการ')}</span><span class="wht-fill">${e(wt.payerName||d.organization)}</span><span class="wht-lbl">${e('เลขประจำตัวผู้เสียภาษีอากร')}</span>${renderBoxes(wt.payerTaxId)}</div>`);
      blocks.push(`<div class="wht-row"><span class="wht-lbl">${e('ที่อยู่')}</span><span class="wht-fill">${e(wt.payerAddress||d.address)}</span></div>`);

      blocks.push(`<div class="wht-row wht-indent"><span class="wht-lbl">${e('ขอรับรองว่า ได้หักภาษี ณ ที่จ่าย ตามเอกสารขอเบิกเงินเลขที่')}</span><span class="wht-fill">${e(wt.voucherNo)}</span></div>`);
      blocks.push(`<div class="wht-row"><span class="wht-lbl">${e('ลงวันที่')}</span><span class="wht-fill wht-w-sm">${e(vDate.day)}</span><span class="wht-lbl">${e('เดือน')}</span><span class="wht-fill wht-w-md">${e(vDate.month)}</span><span class="wht-lbl">${e('พ.ศ.')}</span><span class="wht-fill wht-w-sm">${e(vDate.year)}</span><span class="wht-lbl">${e('ตามสัญญา เลขที่')}</span><span class="wht-fill">${e(wt.contractNo)}</span></div>`);
      blocks.push(`<div class="wht-row"><span class="wht-fill">${e(wt.incomeDescription)}</span><span class="wht-lbl">${e('ลงวันที่')}</span><span class="wht-fill wht-w-sm">${e(cDate.day)}</span><span class="wht-lbl">${e('เดือน')}</span><span class="wht-fill wht-w-md">${e(cDate.month)}</span><span class="wht-lbl">${e('พ.ศ.')}</span><span class="wht-fill wht-w-sm">${e(cDate.year)}</span></div>`);

      blocks.push(`<div class="wht-row wht-gap-top"><span class="wht-sec-head-inline">${e('ผู้ถูกหักภาษี ณ ที่จ่าย')}</span><span class="wht-lbl wht-ml-auto">${e('เลขที่ประจำตัวประชาชน')}</span>${renderBoxes(isJuristic?'':(wt.payeeCitizenId||wt.payeeTaxId))}</div>`);
      blocks.push(`<div class="wht-row"><span class="wht-lbl">${e('ชื่อ')}</span><span class="wht-fill">${e(wt.payeeName)}</span><span class="wht-lbl wht-lbl-2line">${e('เลขประจำตัวผู้')}<br>${e('เสียภาษีอากร')}</span>${renderBoxes(isJuristic?wt.payeeTaxId:'')}</div>`);
      blocks.push(`<div class="wht-row"><span class="wht-lbl">${e('ที่อยู่')}</span><span class="wht-fill">${e(wt.payeeAddress)}</span></div>`);
      blocks.push(`<div class="wht-row wht-indent"><span class="wht-lbl">${e('และได้โอนสิทธิเรียกร้องในเงินดังกล่าวให้แก่')}</span><span class="wht-fill">${e(wt.assigneeName)}</span></div>`);
      blocks.push(`<div class="wht-row"><span class="wht-lbl">${e('ที่อยู่')}</span><span class="wht-fill">${e(wt.assigneeAddress)}</span></div>`);

      blocks.push(`<table class="document-table wht-table"><colgroup><col style="width:20%"><col style="width:32%"><col style="width:12%"><col style="width:19%"><col style="width:17%"></colgroup><thead><tr><th>${e('ประเภทภาษี')}</th><th>${e('ประเภทเงินได้ที่จ่าย')}</th><th>${e('วันเดือนปี')}<br>${e('ที่จ่าย')}</th><th>${e('จำนวนเงินได้')}<br>${e('(บาท)')}</th><th>${e('ภาษี')}<br>${e('(บาท)')}</th></tr></thead><tbody>` +
        `<tr><td>${e('ภาษีเงินได้นิติบุคคล')}</td><td>${isJuristic?e(wt.incomeDescription):''}</td><td class="wht-center">${isJuristic?payDateShort:''}</td><td class="wht-num">${isJuristic?incomeCell:'-'}</td><td class="wht-num">${isJuristic?taxCell:'-'}</td></tr>` +
        `<tr><td>${e('ภาษีเงินได้บุคคลธรรมดา')}</td><td>${!isJuristic?e(wt.incomeDescription):''}</td><td class="wht-center">${!isJuristic?payDateShort:''}</td><td class="wht-num">${!isJuristic?incomeCell:'-'}</td><td class="wht-num">${!isJuristic?taxCell:'-'}</td></tr>` +
        `<tr><td>${e('ค่าปรับ')}</td><td></td><td></td><td class="wht-num">${calc.penaltyAmount>0?fmtAmt(calc.penaltyAmount):'-'}</td><td class="wht-num">-</td></tr>` +
        `<tr class="wht-total-row"><td class="wht-no-border"></td><td class="wht-no-border"></td><td class="wht-no-border wht-total-lbl">${e('รวม')}</td><td class="wht-num wht-double">${totalIncomeCell}</td><td class="wht-num wht-double">${totalTaxCell}</td></tr>` +
      `</tbody></table>`);

      blocks.push(`<div class="wht-row wht-gap-top"><span class="wht-lbl">${e('รวมเงินภาษี (ตัวอักษร)')}</span><span class="wht-fill">${e(`(${calc.taxWords})`)}</span></div>`);
      if(calc.isExempt){
        blocks.push(`<div class="wht-exempt-note">${e(`* ${calc.exemptReason}`)}</div>`);
      }

      blocks.push(`<div class="wht-sign-block">` +
        `<div class="wht-row"><span class="wht-lbl">${e('ลงชื่อ')}</span><span class="wht-fill"></span></div>` +
        `<div class="wht-sign-paren">(${signerName?e(signerName):'...................................................................'})</div>` +
        `<div class="wht-row"><span class="wht-lbl">${e('ตำแหน่ง')}</span><span class="wht-fill">${e(signerPos)}</span></div>` +
      `</div>`);
      break;
    }
    case "other": {
      if(spendingPlan){
        const titleLines=(d.headerSubtitle?d.headerSubtitle.split(/\r?\n/):[d.organization,d.subject]).map(line=>line.trim()).filter(Boolean);
        if(titleLines.length){
          blocks.push(`<div class="spending-plan-heading">${titleLines.map(line=>`<p class="spending-plan-title">${e(line)}</p>`).join('')}</div>`);
        }
        body();
        if(d.otherShowSignatures&&!d.hideSignature){
          const left={name:d.signer,position:d.position};
          const right=d.proposers[0]||{name:'',position:''};
          const renderSpSign=(person:{name:string;position:string},defaultRole:string)=>{
            const posLines=person.position.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
            const roleLine=posLines.length>1&&/^(ผู้รายงาน|หัวหน้าหน่วยงาน|ผู้จัดทำ|ผู้ตรวจสอบ|ผู้อนุมัติ)/.test(posLines[0])?posLines.shift()!:defaultRole;
            const posText=posLines.join(' ');
            const dots=roleLine.length>10?'.............................................':'..................................................';
            return `ลงชื่อ${dots}${e(roleLine)}<br>(${e(person.name.trim()||'............................................')})${posText?`<br>ตำแหน่ง&nbsp;&nbsp;&nbsp;${e(posText)}`:''}`;
          };
          blocks.push(`<div class="spending-plan-signatures"><table class="document-table spending-plan-sign-table"><colgroup><col style="width:50%"><col style="width:50%"></colgroup><tbody><tr><td>${renderSpSign(left,'ผู้รายงาน')}</td><td>${renderSpSign(right,'หัวหน้าหน่วยงาน')}</td></tr></tbody></table></div>`);
        }
        break;
      }
      if(assetRegister){
        const titleLines=[d.subject.trim(),...(d.headerSubtitle?d.headerSubtitle.split(/\r?\n/).map(line=>line.trim()).filter(Boolean):[])].filter(Boolean);
        if(titleLines.length){
          blocks.push(`<div class="asset-register-heading" data-repeat-header="true">${titleLines.map((line,idx)=>`<p class="${idx===0?'asset-register-title':'asset-register-subtitle'}">${e(line)}</p>`).join('')}</div>`);
        }
        body();
        if(d.otherShowSignatures&&!d.hideSignature){
          const renderSignCell=(person:{name:string;position:string},defaultRole:string)=>{
            const posLines=person.position.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
            const roleLine=posLines.length>1&&/^(ประธานกรรมการ|กรรมการ|กรรมการและเลขานุการ|เจ้าหน้าที่พัสดุ)/.test(posLines[0])?posLines.shift()!:defaultRole;
            const posHtml=posLines.map(line=>e(line)).join('<br>');
            const dots=roleLine==='ประธานกรรมการ'?'...............................................................':'..............................................................';
            return `ลงชื่อ${dots}${e(roleLine)}<br>(${e(person.name.trim()||'............................................')})${posHtml?`<br>${posHtml}`:''}`;
          };
          const signRows:string[]=[];
          if(d.signer.trim()||d.position.trim()){
            signRows.push(`<tr><td colspan="2" class="ar-sign-cell ar-sign-chair">${renderSignCell({name:d.signer,position:d.position},'ประธานกรรมการ')}</td></tr>`);
          }
          const members=d.proposers.filter(person=>person.name.trim()||person.position.trim());
          for(let m=0;m<members.length;m+=2){
            const left=members[m],right=members[m+1];
            if(left&&right){
              signRows.push(`<tr><td class="ar-sign-cell">${renderSignCell(left,'กรรมการ')}</td><td class="ar-sign-cell">${renderSignCell(right,'กรรมการ')}</td></tr>`);
            }else if(left){
              signRows.push(`<tr><td colspan="2" class="ar-sign-cell">${renderSignCell(left,'กรรมการ')}</td></tr>`);
            }
          }
          if(signRows.length){
            blocks.push(`<div class="asset-register-signatures"><table class="document-table asset-register-sign-table"><colgroup><col style="width:50%"><col style="width:50%"></colgroup><tbody>${signRows.join('')}</tbody></table></div>`);
          }
        }
        break;
      }
      if(!procurement){if(d.subject.trim())p(e(d.subject),"center title");if(d.organization.trim())p(e(d.organization),"center");if(date.trim())p(e(date),"center");body();if(d.otherShowSignatures&&!d.hideSignature)signature();break;}
      const heading=()=>`<header class="procurement-heading">${d.layout==='procurement-po'?`<div class="center-emblem">${emblem}</div>`:''}<h1>${e(d.subject)}</h1>${(d.procurementForm?.headingLines??[]).filter(line=>!photos).map(line=>`<p>${e(line)}</p>`).join('')}</header>`;
      if(photos){
        const start=blocks.length;body();const certification=blocks.splice(start).join('');
        const perPage=resolvePhotosPerPage(d.appendixLayout,gridAppendix.length||d.appendixImages.length,'procurement');const sheetCls=resolvePhotoSheetClass(d.appendixLayout,perPage);const sheetCount=Math.max(1,Math.ceil(gridAppendix.length/perPage),...freeAppendix.map(entry=>entry.item.page??1));const caption=(d.appendixTitle||d.procurementForm?.headingLines.join('\n')||'').split('\n').filter(line=>line!==d.subject).join('\n');
        for(let sheet=0;sheet<sheetCount;sheet++){
          const batch=gridAppendix.slice(sheet*perPage,(sheet+1)*perPage);
          const bodyGrid=batch.length?batch.map(({item,index})=>`<figure class="appendix-draggable" data-appendix-id="${item.id}" data-appendix-width="${item.widthMm}"><div class="procurement-photo-frame">${appendixImages[item.id]?`<span class="appendix-img-wrap" style="width:${item.widthMm}mm"><img src="${escapeHtml(appendixImages[item.id])}" alt="${e(`ภาพที่ ${index+1}`)}"></span>`:'<p class="procurement-photo-placeholder">ยังไม่ได้โหลดภาพประกอบ</p>'}</div><figcaption>${e(`ภาพที่ ${index+1}`)}${item.caption?` ${e(item.caption)}`:''}</figcaption></figure>`).join(''):d.appendixImages.length?'':'<p class="procurement-photo-placeholder">ยังไม่มีรูปภาพประกอบ — เพิ่มภาพในส่วนเอกสารแนบท้าย</p>';
          blocks.push(`<section class="appendix-sheet procurement-photo-sheet ${sheetCls}">${heading()}${caption?`<p class="procurement-photo-caption">${e(caption)}</p>`:''}<div class="procurement-photo-grid">${bodyGrid}</div><div class="procurement-photo-certification">${certification}${procurementSignatures()}</div></section>`);
        }
      }else{
        blocks.push(heading());
        if(d.procurementForm?.metadataColumns.length)blocks.push(`<div class="procurement-metadata">${d.procurementForm.metadataColumns.map(column=>`<div>${column.map(line=>`<p>${e(line)}</p>`).join('')}</div>`).join('')}</div>`);
        body();blocks.push(procurementSignatures());
        if(inspectionFootnotes.length){blocks.push(`<div class="inspection-footnote">${inspectionFootnotes.map((line,idx)=>`<p class="${idx===0?'inspection-footnote-first':'inspection-footnote-cont'}">${inline(line)}</p>`).join('')}</div>`);}
      }
      break;
    }
  }
  const allowReviewArea=["internal","memorandum"].includes(d.type)||((d.type==='other'||d.type==='blank')&&d.otherShowSignatures&&!procurement&&!assetRegister&&!spendingPlan);
  if(!d.hideSignature&&!proposerOnly&&allowReviewArea) {
    for(const person of d.proposers) blocks.push(`<div class="signature"><div class="sign-space"></div><p>(${e(person.name)})</p><p>${e(formatOfficialPosition(person.position))}</p></div>`);
  }
  if((!proposerOnly||d.opinions.length>0)&&allowReviewArea) {
    const opinionCls=d.procurementSource?'opinion procurement-opinion':'opinion';
    for(const opinion of d.opinions) blocks.push(`<div class="${opinionCls}"><p class="title">${e(opinion.title)}</p>${opinion.comment.trim()?`<p>${e(opinion.comment)}</p>`:Array.from({length:opinion.lines},()=>'<div class="opinion-line"></div>').join('')}<div class="opinion-sign"><p>ลงชื่อ ................................................</p><p>(${e(opinion.name)||'................................................'})</p><p>${e(formatOfficialPosition(opinion.position))}</p>${opinion.showDate!==false?'<p>วันที่ ................................................</p>':''}</div></div>`);
  }
  if(d.productionMark && d.type !== "external") blocks.push(`<div class="production"><p>........................ ${e(d.drafter)} / ร่าง</p><p>........................ ${e(d.typist)} / พิมพ์</p><p>........................ ${e(d.checker)} / ตรวจ</p></div>`);
  for(const [index,page] of d.appendixPages.entries()){
    const titleLines=(page.title||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    blocks.push(titleLines.length>1?`<div class="appendix-page-start appendix-header-block"><h1 class="appendix-title-main">${e(titleLines[0])}</h1>${titleLines.slice(1).map(l=>`<p class="appendix-subtitle">${e(l)}</p>`).join('')}<div class="appendix-divider"></div></div>`:`<h1 class="appendix-page-start">${e(titleLines[0]||`เอกสารแนบท้าย ${String(index+1)}`)}</h1>`);
    formattedLines(page.body,'appendix-text');
  }
  const appPerPage=resolvePhotosPerPage(d.appendixLayout,gridAppendix.length,'appendix');
  for(let start=0;!photos&&start<gridAppendix.length;start+=appPerPage){
    const pair=gridAppendix.slice(start,start+appPerPage).map(({item,index})=>({item,index,orientation:(item.width/item.height>=1?"landscape":"portrait") as "landscape"|"portrait"}));
    const layout=resolveAppendixSheetClass(d.appendixLayout,pair.map(image=>image.orientation));
    if(layout==="mixed-pair")pair.sort((a,b)=>a.orientation===b.orientation?0:a.orientation==="landscape"?-1:1);
    blocks.push(`<section class="appendix-sheet ${layout}"><h1 class="appendix-heading">${e(d.appendixTitle)||"เอกสารแนบท้าย"}</h1><div class="appendix-figures">${pair.map(({item,index,orientation})=>`<figure class="appendix-figure ${orientation} appendix-draggable" data-appendix-id="${item.id}" data-appendix-width="${item.widthMm}">${appendixImages[item.id]?`<span class="appendix-img-wrap" style="width:${item.widthMm}mm"><img class="appendix-image" src="${escapeHtml(appendixImages[item.id])}" alt="ภาพแนบท้ายที่ ${index+1}"></span>`:`<div class="appendix-image-missing">กำลังโหลดภาพแนบท้าย</div>`}<figcaption>ภาพที่ ${e(String(index+1))}${item.caption?` ${e(item.caption)}`:""}</figcaption></figure>`).join("")}</div></section>`);
  }
  const overlayData=JSON.stringify(d.floatingItems.map(item=>item.kind==="image"?{...item,source:appendixImages[item.image.id]||""}:item)).replaceAll("<","\\u003c");const freeAppendixData=JSON.stringify(freeAppendix.map(({item,index})=>({id:item.id,page:item.page??1,xMm:item.xMm!,yMm:item.yMm!,widthMm:item.widthMm,alt:`ภาพที่ ${numerals(String(index+1),d.numeralStyle)}`,caption:`ภาพที่ ${numerals(String(index+1),d.numeralStyle)}${item.caption?` ${numerals(item.caption,d.numeralStyle)}`:''}`,source:appendixImages[item.id]||""}))).replaceAll("<","\\u003c");
  const compact=d.type==="internal"||d.type==="memorandum";
  const isLandscape=d.type==="plan"||assetRegister;
  const pf=d.pageFit;
  const pfPreset=pf?.preset??'normal';
  const pfActive=Boolean(pf&&(pfPreset!=='normal'||pf.lineHeight!==undefined||pf.marginBottomMm!==undefined||pf.signSpaceLh!==undefined||pf.paragraphGapPt!==undefined));
  const pfLineHeight=pf?.lineHeight??(pfPreset==='compact'?0.96:pfPreset==='fit1'?0.93:undefined);
  const pfBottomMm=isLandscape?14:(pf?.marginBottomMm??(pfPreset==='compact'?15:pfPreset==='fit1'?10:20));
  const pfExtraMm=isLandscape?0:Math.max(0,20-pfBottomMm);
  const pfSignLh=pf?.signSpaceLh??(pfPreset==='compact'?2.8:pfPreset==='fit1'?2.0:undefined);
  const pfGapPt=pf?.paragraphGapPt??(pfPreset==='compact'?4:pfPreset==='fit1'?2:undefined);
  const procTorSigners=(procurement&&d.layout==='procurement-tor'&&!d.hideSignature)?(()=>{const raw=[{name:d.signer,position:d.position},...d.proposers].filter(p=>p.name.trim()||p.position.trim());const people=raw.length?raw:[{name:'',position:'เจ้าหน้าที่กำหนดรายละเอียดคุณลักษณะเฉพาะฯ'}];const rolePattern=/^(เจ้าหน้าที่กำหนดรายละเอียดคุณลักษณะเฉพาะฯ|เจ้าหน้าที่กำหนดคุณลักษณะเฉพาะฯ|ประธานกรรมการกำหนดคุณลักษณะเฉพาะฯ|ประธานกรรมการ|กรรมการและเลขานุการ|กรรมการ)$/;const isCommittee=people.length>1;return people.map((person,index)=>{const posLines=person.position.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);const roleIdx=posLines.findIndex(l=>rolePattern.test(l));const role=roleIdx>=0?posLines.splice(roleIdx,1)[0]:(isCommittee?(index===0?'ประธานกรรมการ':index===people.length-1?'กรรมการและเลขานุการ':'กรรมการ'):'เจ้าหน้าที่กำหนดรายละเอียดคุณลักษณะเฉพาะฯ');return {name:person.name,role,position:''};});})():[];
  const torSigners=d.type==="tor"?d.torDoc.signers.filter(s=>s.name.trim()||s.role.trim()||s.position.trim()):procTorSigners;
  const isProcTor=procurement&&d.layout==='procurement-tor';
  const torCols=Math.min(2,torSigners.length);
  const torFooterRows=torSigners.length?Math.ceil(torSigners.length/2):0;
  const torFooterReserveMm=torFooterRows?(isProcTor?(torFooterRows===1?18:torFooterRows*16+2):torFooterRows*24+8):0;
  const torFooterDots='..........................';
  const torFooterHtml=torSigners.length?`<div class="tor-page-footer tor-cols-${torCols}${torSigners.length>=3&&torSigners.length%2===1?' tor-staggered':''}">${torSigners.map(s=>{const roleText=s.role.trim();return `<div class="tor-page-signer"><p class="tor-sign-line">(ลงชื่อ) <span class="sig-dots">${torFooterDots}</span> ${e(roleText)}</p><p>(${e(s.name.trim()||'................................')})</p>${s.position.trim()?`<p>${e(s.position.trim())}</p>`:''}</div>`;}).join('')}</div>`:'';
  const isProcInspChecklist=d.procurementSource?.docId==='11.1'&&d.appendixPages.length>0;
  const procInspSigners=isProcInspChecklist?(()=>{const raw=[{name:d.signer,position:d.position},...d.proposers].filter(p=>p.name.trim()||p.position.trim());const people=raw.length?raw:[{name:'',position:'ผู้ตรวจรับพัสดุ'}];const rolePattern=/^(ผู้ตรวจรับพัสดุ|ประธานกรรมการ|กรรมการและเลขานุการ|กรรมการตรวจรับพัสดุ|กรรมการ)$/;const isCommittee=people.length>1;return people.map((person,index)=>{const posLines=person.position.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);const roleIdx=posLines.findIndex(l=>rolePattern.test(l));const role=roleIdx>=0?posLines.splice(roleIdx,1)[0]:(isCommittee?(index===0?'ประธานกรรมการ':'กรรมการ'):'ผู้ตรวจรับพัสดุ');return {name:person.name,role};});})():[];
  const inspFooterCols=Math.min(2,procInspSigners.length);
  const inspFooterRows=procInspSigners.length?Math.ceil(procInspSigners.length/2):0;
  const inspFooterReserveMm=inspFooterRows?(inspFooterRows===1?18:inspFooterRows*16+2):0;
  const inspFooterHtml=procInspSigners.length?`<div class="tor-page-footer tor-cols-${inspFooterCols}${procInspSigners.length>=3&&procInspSigners.length%2===1?' tor-staggered':''}">${procInspSigners.map(s=>`<div class="tor-page-signer"><p class="tor-sign-line">(ลงชื่อ) <span class="sig-dots">..........................</span> ${e(s.role.trim())}</p><p>(${e(s.name.trim()||'................................')})</p></div>`).join('')}</div>`:'';
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(d.subject)}</title>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
  <style>
  @font-face{font-family:DocumentThai;src:url('${assets.regular}') format('truetype');font-weight:400;font-display:block}
  @font-face{font-family:DocumentThai;src:url('${assets.bold}') format('truetype');font-weight:700;font-display:block}
  ${assets.italic?`@font-face{font-family:DocumentThai;src:url('${assets.italic}') format('truetype');font-style:italic;font-weight:400;font-display:block}`:''}
  ${assets.boldItalic?`@font-face{font-family:DocumentThai;src:url('${assets.boldItalic}') format('truetype');font-style:italic;font-weight:700;font-display:block}`:''}
  *{box-sizing:border-box}html,body{margin:0;padding:0}body{background:#e8edec;color:#111;font-family:DocumentThai,serif;font-size:16pt;line-height:${pfLineHeight??'normal'}}
  .page{--center-inset:${isLandscape?'4mm':'10mm'};position:relative;width:${isLandscape?'297mm':'210mm'};height:${isLandscape?'210mm':'297mm'};background:white;margin:0 auto 7mm;padding:${isLandscape?'14mm 14mm 14mm 18mm':`25mm 20mm ${pfBottomMm}mm 30mm`};break-after:page;overflow:hidden}
  .page:first-child,.counterpart-first-page{padding-top:${isLandscape?14:d.firstPageTop==='25'?25:15}mm}.page:last-child{margin-bottom:0;break-after:auto}
  .content{height:${isLandscape?'182mm':`${240+pfExtraMm}mm`};display:flow-root}.page:first-child .content,.counterpart-first-page .content{height:${isLandscape?182:(d.firstPageTop==='25'?240:250)+pfExtraMm}mm}
  p{margin:0 0 6pt;white-space:pre-wrap;overflow-wrap:anywhere;orphans:2;widows:2}u{text-decoration-thickness:0.65pt;text-underline-offset:2pt}.body-text{text-indent:25mm;margin-top:0;margin-bottom:0}
  .body-text,.appendix-text{text-align:justify;text-justify:inter-character;text-align-last:start;white-space:normal;word-break:normal;line-break:auto;overflow-wrap:break-word;hyphens:none}
  .body-subheading{text-indent:0;margin-top:6pt;margin-bottom:0;break-after:avoid;line-height:1}.closing-lead{margin-top:6pt!important}.memo-document .body-subheading{text-indent:25mm}.body-subheading+.body-text,.structured-section-title+.body-text,.minutes-section-title+.body-text,.title+.body-text{margin-top:0}.body-text.paragraph-continues,.appendix-text.paragraph-continues{text-align-last:justify}
  .garuda{position:relative;display:inline-block;overflow:hidden;flex-shrink:0;height:30mm;width:calc(30mm * 1194 / 1340)}.garuda-source{position:absolute;max-width:none;width:calc(100% * 2320 / 1194);height:calc(100% * 1811 / 1340);left:calc(-100% * 498 / 1194);top:calc(-100% * 324 / 1340)}.letter-head{position:relative;min-height:38mm;padding-top:23mm;margin-bottom:6pt;display:flex;justify-content:space-between;gap:8mm}
  .letter-head .garuda{position:absolute;top:0;left:calc(50% - 5mm);transform:translateX(-50%)}.letter-number{max-width:50%}.letter-agency{width:65mm;padding-left:10mm;white-space:pre-wrap;overflow-wrap:anywhere}
  .date{margin-left:75mm}.memo-head{padding-right:var(--center-inset);position:relative;height:${d.urgency!=="ปกติ"?27:18}mm;display:flex;align-items:flex-end;justify-content:center;margin-bottom:3pt}
  .memo-head strong{flex:1;min-width:0;text-align:center;font-size:29pt;line-height:35pt}.memo-head .garuda{position:absolute;height:15mm;width:calc(15mm * 1194 / 1340);left:0;top:0}
  .memo-field{display:flex;align-items:baseline;gap:2mm}.memo-value{flex:1;min-width:0;position:relative;white-space:pre-wrap;overflow-wrap:anywhere}.document-dot-guide{position:absolute;left:0;right:0;bottom:-6pt;overflow:hidden;white-space:nowrap;text-align:left;text-indent:0;font:400 16pt/normal DocumentThai,serif;color:#111;letter-spacing:0;pointer-events:none;user-select:none}.memo-dot-guide{bottom:auto}.memo-field .label,.memo-field b{font-size:20pt;font-weight:700;white-space:nowrap}.memo-row{display:flex;gap:1.5mm}.memo-row p:first-child{width:49%}.memo-row p:last-child{flex:1}.memo-row p:last-child .memo-value{padding-left:4mm}
  .enclosure-row{display:grid;grid-template-columns:31mm minmax(0,1fr);gap:2mm;break-inside:avoid;text-indent:0;white-space:pre-wrap}.enclosure-row .label{white-space:nowrap}.enclosure-value{min-width:0;overflow-wrap:anywhere}.closing,.signature{white-space:pre-wrap}.closing{margin-top:12pt}.signature{break-inside:avoid;margin-left:70mm;text-align:center}.sign-space{height:4lh}.signature p{margin:0;white-space:pre-wrap}.signature .signature-role-line{white-space:nowrap}.spec-signature{margin-left:auto;width:112mm;text-align:center}.spec-signature-compact .sign-space{height:2.2lh}.spec-signature-2col{width:100%}.spec-signature .spec-sig-sub{margin:0;white-space:pre-wrap;line-height:1.15;text-align:center}.spec-committee-signatures{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2mm 4mm;margin-top:4pt;font-size:15pt;break-inside:avoid;page-break-inside:avoid}.spec-committee-signatures .spec-signature{margin-left:0;width:100%;min-width:0}.spec-committee-signatures.spec-committee-staggered .spec-signature:first-child:nth-last-child(odd){grid-column:1/-1;width:96mm;justify-self:center}.appendix-header-block{text-align:center;margin:0 0 8pt;margin-right:var(--center-inset);break-after:avoid}.appendix-header-block .appendix-title-main,.appendix-header-block .appendix-subtitle{font-size:16pt;font-weight:700;margin:0;line-height:1.25}.appendix-divider{width:68mm;border-bottom:1pt solid #111;margin:5pt auto 4pt}.appendix-signatures-block{margin-top:8pt;break-inside:avoid}.appendix-signatures-block .spec-signature{margin:0 auto;width:116mm}.appendix-signatures-block.is-committee{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2mm 4mm}.appendix-signatures-block.is-committee .spec-signature{margin:0;width:100%}.appendix-signatures-block.is-committee .spec-signature:first-child:nth-last-child(odd){grid-column:1/-1;width:96mm;justify-self:center}.contact{margin-top:3lh}
  .budget-line{display:flex;gap:4mm;text-indent:0}.budget-label{flex:0 0 53mm;font-weight:bold}.budget-line>span:last-child{flex:1;min-width:0}.center{text-align:center;margin-right:var(--center-inset)}.title{font-weight:700}.content>.title:not(.center){margin-top:6pt;margin-bottom:0;break-after:avoid}.header-subject-has-sub,.header-subtitle{margin-bottom:0}.header-subtitle-last{margin-bottom:6pt}.structured-section-title{margin-left:25mm;margin-top:6pt;margin-bottom:0;text-decoration:underline;text-decoration-thickness:0.65pt;text-underline-offset:2pt;break-after:avoid}.center-emblem{text-align:center;margin-right:var(--center-inset);margin-bottom:8pt}.issued{margin-left:70mm;text-align:center;text-indent:0;margin-top:12pt}.divider{margin-bottom:12pt}
  .urgency{font-weight:bold;font-size:32pt;color:#f00;position:absolute;left:${compact?52:30}mm;top:${d.copyMark!=="none"?29:16}mm;line-height:1}.copy-mark{position:absolute;left:50%;top:1mm;transform:translateX(-50%);width:38mm;height:auto;z-index:21;pointer-events:none}.copy-mark-text{left:0;right:0;width:auto;transform:none;text-align:center;white-space:nowrap;font-size:32pt;font-weight:bold;color:#174890}.routing-stamp{position:absolute;right:5mm;bottom:5mm;width:82mm;height:auto;z-index:21;pointer-events:none}.counterpart-start{display:none}.opinion{margin-top:8mm;break-inside:avoid}.opinion-line{position:relative;height:8mm}.opinion-sign{margin-top:8mm;text-align:center;margin-left:70mm}.opinion-sign p{margin-bottom:0}.production{margin:12mm 0 0 auto;width:85mm;break-inside:avoid}.production p{margin-bottom:2mm}.stamp-placeholder{margin:8mm 0 0 70mm;text-align:center;color:#777;font-size:14pt}
  .continuation-cue{position:absolute;right:20mm;bottom:20mm;max-width:90mm;text-align:right;white-space:nowrap;font-size:16pt;line-height:normal}.page-number{position:absolute;top:${isLandscape?'5mm':'14mm'};left:0;right:0;text-align:center}.security{position:absolute;top:1mm;left:0;right:0;text-align:center;color:#f00;font-weight:700;font-size:32pt;line-height:1}.security.bottom{top:auto;bottom:2mm}
  .minutes-attendance td{min-height:12mm;padding:7pt 4pt}.minutes-attendance td:first-child{text-align:center}.minutes-attendance th:first-child{white-space:nowrap}.minutes-roster-heading{text-decoration:underline;text-decoration-thickness:0.65pt;text-underline-offset:2pt}.minutes-section-title{margin-top:6pt;margin-bottom:0}.minutes-signature{width:100mm;margin-left:auto;margin-top:6pt}.minutes-signature .sign-space{height:12mm}
  .minutes-pack-head{margin-bottom:0;line-height:1.25}.minutes-pack-meta{margin-bottom:0;line-height:1.25}.minutes-pack-meta-last{margin-bottom:10pt}
  .minutes-signin-table{font-size:16pt;margin-top:6pt}.minutes-signin-table th{background:transparent;padding:5pt 4pt}.minutes-signin-table td{padding:8pt 5pt;vertical-align:middle}.minutes-signin-no{text-align:center}.minutes-signin-first{border-right:0!important;padding-right:2pt}.minutes-signin-last{border-left:0!important;padding-left:2pt}
  .minutes-agenda-row{display:flex;gap:4mm;margin:6pt 0 0;font-weight:700;break-after:avoid}.minutes-agenda-label{flex:0 0 34mm;white-space:nowrap}.minutes-agenda-title{flex:1;min-width:0}
  .minutes-agenda-summary{margin:0 0 4pt;padding-left:20mm;text-indent:0}.minutes-agenda-dots{margin:0 0 4pt;padding-left:14mm;text-indent:0;letter-spacing:0;white-space:nowrap;overflow:hidden}
  .minutes-roster-label{margin:4pt 0 2pt}.minutes-attendee-list{width:calc(100% - 12mm);margin:0 0 6pt 12mm;font-size:16pt}.minutes-attendee-list td{border:0;padding:1pt 4pt;vertical-align:top}.minutes-att-no{text-align:right;padding-right:4pt}
  .minutes-pack-signature{width:110mm;margin-left:auto;margin-top:8pt}.minutes-pack-signature .sign-space{height:10mm}
  .minutes-photo-sheet{gap:4mm}.minutes-photo-heading p{margin-bottom:0;line-height:1.2}.minutes-photo-grid{flex:1;min-height:0;display:grid;grid-template-columns:1fr;align-content:center;gap:5mm}.minutes-photo-sheet.photo-columns .minutes-photo-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:4mm 5mm}.minutes-photo-item{margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.5mm;text-align:center;min-height:0}.minutes-photo-frame{width:100%;display:flex;align-items:center;justify-content:center}.minutes-photo-frame img{max-height:82mm;width:100%;object-fit:contain}.minutes-photo-sheet.photo-layout-1 .minutes-photo-frame img{max-height:155mm}.minutes-photo-sheet.photo-layout-2-cols .minutes-photo-frame img{max-height:140mm}.minutes-photo-sheet.photo-layout-3-stack .minutes-photo-grid{gap:3mm}.minutes-photo-sheet.photo-layout-3-stack .minutes-photo-frame img{max-height:48mm}.minutes-photo-sheet.photo-layout-3-top1-bottom2 .minutes-photo-item:first-child{grid-column:1/-1}.minutes-photo-sheet.photo-layout-3-top1-bottom2 .minutes-photo-frame img,.minutes-photo-sheet.photo-layout-4 .minutes-photo-frame img{max-height:72mm}.minutes-photo-sheet.photo-layout-6-2x3 .minutes-photo-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:2.5mm 4mm}.minutes-photo-sheet.photo-layout-6-2x3 .minutes-photo-frame img{max-height:46mm}.minutes-photo-sheet.photo-layout-6-3x2 .minutes-photo-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:3mm 3.5mm}.minutes-photo-sheet.photo-layout-6-3x2 .minutes-photo-frame img{max-height:68mm}.minutes-photo-sheet.photo-layout-6-2x3 figcaption,.minutes-photo-sheet.photo-layout-6-3x2 figcaption{font-size:13.5pt;line-height:1.05}.minutes-photo-signature{flex:none;width:115mm;margin:2mm 0 0 auto;text-align:center}.minutes-photo-signature .sign-space{height:8mm}.minutes-photo-signature p{margin:0;line-height:1.15}
  .budget-document{line-height:normal}.budget-document p{margin-bottom:0}.budget-document .body-text{text-indent:25mm}
  .budget-document .memo-field{margin-bottom:6pt}.budget-document .memo-row .memo-field{margin-bottom:6pt}.budget-document .memo-head{margin-bottom:6pt}
  .budget-document .budget-heading{margin-top:6pt;text-indent:25.4mm}.budget-document .budget-line{margin-left:25.4mm;gap:0;line-height:18.1pt}.budget-document .budget-label{flex-basis:25.4mm;font-weight:400}
  .budget-money{display:grid;grid-template-columns:50.8mm 15mm minmax(0,1fr) 8mm;column-gap:2mm;margin-left:50.8mm;text-indent:0}.budget-money>span:nth-child(3){text-align:right}.document-table{width:100%;border-collapse:collapse;table-layout:fixed;margin:6pt 0;break-inside:avoid;font-size:15pt}.document-table th,.document-table td{border:1px solid #555;padding:4pt 6pt;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}.document-table th{font-weight:700;text-align:center;background:#f2f2f2}.document-table .table-total-label{text-align:right}.document-table .money{text-align:right;white-space:nowrap}.document-table.inline-item-list{width:calc(100% - 25mm);margin:0 0 0 25mm;font-size:16pt;line-height:1;break-inside:auto}.document-table.inline-item-list td{border:0;padding:0 3pt 0 0;vertical-align:top;white-space:normal;overflow-wrap:break-word}.document-table.inline-item-list td:first-child{padding-right:2pt;white-space:nowrap}.document-table.inline-item-list td:nth-child(3){padding-left:6pt;padding-right:2pt;white-space:nowrap}.document-table.inline-item-list td:nth-child(4){text-align:right;padding-right:6pt;white-space:nowrap}.document-table.inline-item-list td:nth-child(5){white-space:nowrap}.document-table.budget-ledger-summary{width:calc(100% - 46mm);margin:4pt 18mm 4pt 28mm;font-size:16pt;line-height:1;break-inside:avoid}.document-table.budget-ledger-summary td{border:0;padding:0 3pt 0 0;vertical-align:top;white-space:nowrap}.document-table.budget-ledger-summary td:nth-child(2),.document-table.budget-ledger-summary td:nth-child(5){text-align:right;padding-right:5pt}.document-table.budget-ledger-summary td:nth-child(3){padding-right:8pt}.budget-document .document-table{margin-left:25.4mm;width:calc(100% - 25.4mm)}
  .document-table.custom-table{margin-top:4pt;margin-bottom:4pt;line-height:1.18}.document-table.custom-table-compact th,.document-table.custom-table-compact td{padding:2pt 4pt;line-height:1.1}.document-table.custom-table-borderless th,.document-table.custom-table-borderless td{border:0;background:transparent}
  .document-table.procurement-auto-fit{break-inside:auto;font-size:14.5pt;line-height:1.15}.document-table.procurement-auto-fit th,.document-table.procurement-auto-fit td{padding:3pt 4pt}.document-table.procurement-auto-fit th:first-child,.document-table.procurement-auto-fit.procurement-qty-4 th:nth-child(3),.document-table.procurement-auto-fit.procurement-qty-4 th:nth-child(4),.document-table.procurement-auto-fit.procurement-inspection-checklist th:nth-child(3),.document-table.procurement-auto-fit.procurement-inspection-checklist th:nth-child(4),.document-table.procurement-auto-fit.procurement-inspection-checklist th:nth-child(5){white-space:nowrap}.document-table.procurement-auto-fit.procurement-qty-4 td:first-child,.document-table.procurement-auto-fit.procurement-qty-4 td:nth-child(3),.document-table.procurement-auto-fit.procurement-qty-4 td:nth-child(4),.document-table.procurement-auto-fit.procurement-inspection-checklist td:first-child,.document-table.procurement-auto-fit.procurement-inspection-checklist td:nth-child(3),.document-table.procurement-auto-fit.procurement-inspection-checklist td:nth-child(4),.document-table.procurement-auto-fit.procurement-inspection-checklist td:nth-child(5){text-align:center}.document-table.procurement-auto-fit.procurement-inspection-checklist td:nth-child(5){white-space:nowrap}
  .budget-detail{margin-left:50.8mm;text-indent:0}.budget-spec{margin-left:55mm;text-indent:0}
  .budget-document .opinion{margin-top:5mm}.budget-document .opinion-line{height:6mm}.budget-document .opinion-sign{margin-top:10mm}.budget-document .opinion-sign p:first-child,.budget-document .opinion-sign p:last-child{display:none}
  .correspondence .content>p{margin-bottom:0}.correspondence .content>p:not(:where(.memo-field,.body-text)){margin-top:6pt}.correspondence .content>.body-text{margin-top:0;margin-bottom:0}.correspondence .content>:not(.body-text,.body-subheading,.structured-section-title,.budget-heading,.document-table)+.body-text{margin-top:6pt}.content>.body-subheading:first-child,.content>.structured-section-title:first-child,.content>.minutes-section-title:first-child{margin-top:0}.correspondence .content>.enclosure-row{margin-top:0!important}.correspondence .content>.enclosure-row.enclosure-first{margin-top:6pt!important}.correspondence .content>.date{margin-top:0}.correspondence .content>.contact{margin-top:3lh}.correspondence .contact~p{margin-top:0}.correspondence .memo-field{margin-bottom:0}.correspondence .memo-head strong{line-height:35pt}.correspondence .body-text,.correspondence .body-subheading,.correspondence .structured-section-title{line-height:1}.correspondence .body-text{text-indent:25mm}.correspondence .sign-space{height:4lh}.signoff-group{display:flow-root;break-inside:avoid;page-break-inside:avoid}.signoff-group>.closing{margin-left:75mm;text-align:left;margin-top:12pt;width:max-content;max-width:calc(100% - 75mm)}.signoff-group .signature{margin-left:0;min-width:60mm;width:max-content;max-width:85mm;text-align:center}.correspondence .content>.signoff-group+.contact{margin-top:6pt}.correspondence .content>.contact~p{margin-top:6pt}.external-document .urgency{top:27mm!important}.external-document .security:not(.bottom){top:1mm;left:115mm;right:20mm;text-align:left}body.compact-signoff.correspondence .page:first-child .content>.body-text,body.compact-signoff.correspondence .counterpart-first-page .content>.body-text{margin-top:0;line-height:1}
  .received-order{margin:6pt 0 0 70mm;text-align:center;break-after:avoid}.issued{margin-left:70mm;text-align:center;text-indent:0;margin-top:12pt}.issued.issued-official{margin-left:48mm;text-align:left;text-indent:0;margin-top:6pt}.official-order-doc .content>.signature{margin-left:58mm;width:75mm;text-align:center}
  .certificate-photo-area{position:relative;margin-top:18mm;width:100mm;break-inside:avoid}.certificate-photo{width:40mm;height:60mm;border:1px solid #555;display:flex;flex-direction:column;justify-content:center;text-align:center;margin:0 0 6pt 10mm}.certificate-photo-area p{width:60mm;text-align:center;margin-bottom:0}.certificate-photo-area .certificate-seal{position:absolute;left:53mm;top:59mm;width:47mm;font-size:14pt}
  .appendix-page-start{text-align:center;font-size:20pt;font-weight:700;line-height:1.15;margin:0 var(--center-inset) 8mm 0;break-after:avoid}.appendix-text{font-size:16pt;line-height:1.2;margin-bottom:6pt}
  .appendix-sheet{height:100%;min-height:100%;display:flex;flex-direction:column;gap:6mm;break-inside:avoid;overflow:hidden}.appendix-heading{flex:none;margin:0 var(--center-inset) 1mm 0;text-align:center;font-size:20pt;font-weight:700;text-decoration:underline}.appendix-figures{flex:1;min-height:0;display:grid;grid-template-columns:1fr;align-content:center;gap:9mm}.appendix-figure{min-width:0;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.5mm;margin:0;text-align:center}.appendix-image{display:block;max-width:100%;height:auto;object-fit:contain}.appendix-figure figcaption{font-size:16pt;line-height:1.1}.appendix-image-missing{width:100%;height:50mm;display:grid;place-items:center;background:#f1f4f2;color:#66766d}.appendix-sheet.landscape-pair .appendix-figure img{max-height:98mm}.appendix-sheet.portrait-pair .appendix-figures{grid-template-columns:repeat(2,minmax(0,1fr));gap:8mm}.appendix-sheet.portrait-pair .appendix-figure img{max-height:145mm}.appendix-sheet.mixed-pair .appendix-figures{grid-template-columns:repeat(2,minmax(0,1fr));gap:5mm 8mm}.appendix-sheet.mixed-pair .appendix-figure.landscape{grid-column:1/-1}.appendix-sheet.mixed-pair .appendix-figure.landscape img{max-height:78mm}.appendix-sheet.mixed-pair .appendix-figure.portrait{grid-column:1/-1;width:80mm;justify-self:center}.appendix-sheet.mixed-pair .appendix-figure.portrait img{max-height:112mm}.appendix-sheet.single-image .appendix-figure img{max-height:190mm}.appendix-sheet.grid-3-stack .appendix-figures{grid-template-columns:1fr;gap:4mm}.appendix-sheet.grid-3-stack .appendix-figure img{max-height:60mm}.appendix-sheet.grid-3-top1-bottom2 .appendix-figures{grid-template-columns:repeat(2,minmax(0,1fr));gap:5mm 6mm}.appendix-sheet.grid-3-top1-bottom2 .appendix-figure:first-child{grid-column:1/-1}.appendix-sheet.grid-3-top1-bottom2 .appendix-figure img{max-height:92mm}.appendix-sheet.grid-4 .appendix-figures{grid-template-columns:repeat(2,minmax(0,1fr));gap:5mm 6mm}.appendix-sheet.grid-4 .appendix-figure img{max-height:92mm}.appendix-sheet.grid-6-2x3 .appendix-figures{grid-template-columns:repeat(2,minmax(0,1fr));gap:3.5mm 5mm}.appendix-sheet.grid-6-2x3 .appendix-figure img{max-height:58mm}.appendix-sheet.grid-6-3x2 .appendix-figures{grid-template-columns:repeat(3,minmax(0,1fr));gap:5mm 4mm}.appendix-sheet.grid-6-3x2 .appendix-figure img{max-height:88mm}.appendix-sheet.grid-6-2x3 .appendix-figure figcaption,.appendix-sheet.grid-6-3x2 .appendix-figure figcaption{font-size:14pt;line-height:1.05}
  .floating-item{position:absolute;z-index:24;background:transparent;border:0;padding:0;margin:0;overflow-wrap:anywhere;white-space:pre-wrap;line-height:1.15;cursor:move;touch-action:none}.floating-item img{display:block;width:100%;height:auto;pointer-events:none}.floating-item:focus-visible{outline:1px dashed #17685b}@media print{.floating-item{cursor:auto;outline:0!important}}
  .floating-item.overlay-selected{outline:1px dashed #176fa8}.overlay-resize{display:none;position:absolute;right:-6px;bottom:-6px;width:14px;height:14px;padding:0;border:2px solid white;background:#176fa8;box-shadow:0 0 0 1px #176fa8;cursor:nwse-resize;touch-action:none;z-index:26}.overlay-selected .overlay-resize{display:block}.placing-overlay .page,.placing-overlay .page *{cursor:crosshair!important}.appendix-img-wrap{position:relative;display:inline-flex;align-items:center;justify-content:center;max-width:100%;max-height:100%}.appendix-img-wrap img{display:block;width:100%;height:auto;max-height:100%;object-fit:contain;pointer-events:none}.floating-appendix{margin:0;display:flex;flex-direction:column;align-items:center;gap:1.5mm;text-align:center}.floating-appendix figcaption{font-size:16pt;line-height:1.1;white-space:normal;overflow-wrap:anywhere}.appendix-draggable{cursor:move;touch-action:none}.appendix-draggable:focus{outline:none}.appendix-draggable:hover .appendix-img-wrap,.floating-item:hover{outline:1px dashed rgba(23,111,168,.55)}.appendix-draggable.overlay-selected .appendix-img-wrap{outline:1.5px dashed #176fa8}@media print{.overlay-resize{display:none!important}.floating-item.overlay-selected,.floating-item:hover,.appendix-draggable .appendix-img-wrap{outline:0!important}.appendix-draggable{cursor:auto}}
  #source{display:none}.thai-keep{white-space:nowrap;word-break:keep-all;overflow-wrap:normal}.sarabun-typo{background:rgba(220,38,38,.09);color:inherit;text-decoration:underline wavy #dc2626;text-decoration-thickness:1.25px;text-underline-offset:2px;border-radius:2px;cursor:pointer}.sarabun-typo:hover{background:rgba(220,38,38,.18)}@media print{@page{size:${isLandscape?'A4 landscape':'A4'};margin:0}body{background:white}.page{margin:0;box-shadow:none}.sarabun-typo{background:transparent!important;text-decoration:none!important;cursor:auto}}
  .security-control{position:absolute;bottom:13mm;left:30mm;right:20mm;font-size:12pt;line-height:1;display:flex;justify-content:space-between;gap:5mm}.security-control span:first-child{max-width:100mm;overflow-wrap:anywhere}
  .procurement-opinion{margin-top:6mm}.procurement-opinion .opinion-line{height:6mm}.procurement-opinion .opinion-sign{margin-top:16mm}.procurement-opinion .opinion-sign p{line-height:1.05}.external-footer-motto{position:absolute;left:30mm;right:20mm;bottom:14mm;text-align:center;font-size:20pt;font-weight:700;font-style:italic;line-height:1.15;margin:0}
  .continuation-note{position:absolute;left:30mm;right:20mm;bottom:5mm;font-size:14pt;line-height:1.08}.continuation-note p{margin:0;text-indent:0;white-space:normal;overflow-wrap:anywhere;text-align:left}
  .minutes-speech{display:flow-root;padding-left:40mm;text-indent:0;text-align:justify;white-space:normal}.minutes-speaker-person{float:left;width:36mm;margin-left:-40mm;font-weight:700;text-align:left;overflow-wrap:anywhere}
  .tor-doc-head{margin-bottom:0;line-height:1.22}.tor-doc-divider{margin-top:2pt;margin-bottom:8pt;line-height:1}.tor-doc-heading{margin:6pt 0 0;text-indent:0;break-after:avoid}.tor-doc-subheading{margin:6pt 0 0;padding-left:14mm;text-indent:0;break-after:avoid}.tor-doc-body{text-indent:25mm;margin-top:0;margin-bottom:0}
  .tor-page-footer{position:absolute;left:24mm;right:18mm;bottom:10mm;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6mm 4mm;font-size:16pt;line-height:1.15;z-index:12}.tor-page-footer.tor-cols-1{grid-template-columns:minmax(0,1fr);justify-items:end}.tor-page-footer.tor-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.tor-page-footer.tor-staggered .tor-page-signer:first-child:nth-last-child(odd){grid-column:1/-1;width:96mm;justify-self:center}
  .tor-page-signer{text-align:center;min-width:0}.tor-page-signer p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}.tor-page-signer .tor-sign-line{white-space:nowrap}
  .plan-top-bar{display:flex;justify-content:flex-end;margin:0 0 2pt}.plan-badge{display:inline-block;border:1px solid #111;padding:1pt 10pt;font-size:15pt;font-weight:700;line-height:1.15}
  .plan-title-line{margin:0;line-height:1.15;font-size:16pt}.plan-title-last{margin-bottom:5pt}
  .plan-meta-line{margin:0;line-height:1.18;font-size:15pt;text-indent:0}.plan-meta-indent1{padding-left:6mm}.plan-meta-indent2{padding-left:12mm}.plan-meta-indent3{padding-left:18mm}.plan-meta-last{margin-bottom:4pt}
  .document-table.plan-table{margin:4pt 0 6pt;font-size:13.5pt;line-height:1.12;border-color:#111}.document-table.plan-table th,.document-table.plan-table td{border:1px solid #111;padding:3pt 4pt;vertical-align:top}.document-table.plan-table th{background:#ffffff;font-weight:700;text-align:center;vertical-align:middle}
  .plan-table .plan-no{text-align:center;vertical-align:top}.plan-table .plan-money{text-align:right;white-space:nowrap}.plan-table .plan-agency{text-align:center}.plan-table .plan-banner{font-weight:400;padding:2.5pt 5pt}.plan-table .plan-banner-tag{font-weight:700;text-decoration:underline;text-underline-offset:2pt}
  .plan-table .plan-summary-row td{font-weight:700}.plan-table .plan-summary-label{text-align:center}
  .plan-note{margin:8pt 0 0;font-size:14pt;line-height:1.25;text-indent:0;display:block;clear:both;padding-bottom:2pt}
  .asset-register-document .page{padding:10mm 8mm 10mm 10mm;--center-inset:2mm}
  .asset-register-document .page:first-child,.asset-register-document .counterpart-first-page{padding-top:10mm}
  .asset-register-document .content,.asset-register-document .page:first-child .content,.asset-register-document .counterpart-first-page .content{height:190mm}
  .asset-register-document .page-number{top:2.5mm;font-size:13pt}
  .asset-register-heading{margin:0 var(--center-inset) 4pt 0;text-align:center}
  .asset-register-title{margin:0;font-size:16pt;font-weight:700;line-height:1.18;text-align:center}
  .asset-register-subtitle{margin:0;font-size:15pt;font-weight:700;line-height:1.18;text-align:center}
  .document-table.asset-register-table{margin:3pt 0 4pt;font-size:13pt;line-height:1.14;border-color:#000}
  .document-table.asset-register-table.asset-register-8{font-size:14pt;line-height:1.18}
  .document-table.asset-register-table th,.document-table.asset-register-table td{border:1px solid #000;padding:2pt 3.5pt;vertical-align:middle}
  .document-table.asset-register-table th{background:#ffffff;font-weight:700;text-align:center;line-height:1.12;padding:3pt 3pt}
  .document-table.asset-register-table td.ar-center{text-align:center}
  .document-table.asset-register-table td.ar-left{text-align:left}
  .document-table.asset-register-table td.ar-money{text-align:right;white-space:nowrap}
  .document-table.asset-register-table td.ar-nowrap{white-space:nowrap}
  .document-table.asset-register-table td.ar-code{white-space:nowrap;font-size:12.5pt}
  .document-table.asset-register-table.asset-register-8 td.ar-code{font-size:13.5pt}
  .document-table.asset-register-table tr.ar-summary-row td{font-weight:700}
  .asset-register-signatures{margin-top:8pt;break-inside:avoid;page-break-inside:avoid}
  .document-table.asset-register-sign-table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0;font-size:14pt;line-height:1.35}
  .document-table.asset-register-sign-table td{border:0;padding:4pt 8pt;text-align:center;vertical-align:top;white-space:pre-wrap}
  .document-table.asset-register-sign-table td.ar-sign-chair{padding-bottom:14pt}
  .spending-plan-document .page{padding:14mm 14mm 14mm 16mm;--center-inset:2mm}
  .spending-plan-document .page:first-child,.spending-plan-document .counterpart-first-page{padding-top:14mm}
  .spending-plan-document .content,.spending-plan-document .page:first-child .content,.spending-plan-document .counterpart-first-page .content{height:269mm}
  .spending-plan-heading{margin:0 var(--center-inset) 8pt 0;text-align:center}
  .spending-plan-title{margin:0;font-size:16pt;font-weight:700;line-height:1.26;text-align:center}
  .document-table.spending-plan-table{margin:6pt 0 12pt;font-size:15pt;line-height:1.18;border-color:#000}
  .document-table.spending-plan-table th,.document-table.spending-plan-table td{border:1px solid #000;padding:3pt 5pt;vertical-align:middle}
  .document-table.spending-plan-table th{background:#ffffff;font-weight:700;text-align:center}
  .spending-plan-document .body-text{text-indent:0;margin-bottom:6pt;font-size:15pt}
  .spending-plan-signatures{margin-top:22pt;break-inside:avoid;page-break-inside:avoid}
  .document-table.spending-plan-sign-table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0;font-size:15pt;line-height:1.45}
  .document-table.spending-plan-sign-table td{border:0;padding:4pt 6pt;text-align:center;vertical-align:top;white-space:pre-wrap}
  .wht-4235-document .page{padding:14mm 14mm 14mm 16mm;--center-inset:2mm}
  .wht-4235-document .page:first-child,.wht-4235-document .counterpart-first-page{padding-top:14mm}
  .wht-4235-document .content,.wht-4235-document .page:first-child .content,.wht-4235-document .counterpart-first-page .content{height:269mm}
  .wht-title{text-align:center;font-size:20pt;font-weight:700;line-height:1.2;margin:0 var(--center-inset) 2pt 0}
  .wht-form-code{text-align:right;font-size:15pt;font-weight:700;margin:0 0 6pt}
  .wht-sec-head{font-size:15.5pt;font-weight:700;margin:4pt 0 2pt}
  .wht-sec-head-inline{font-size:15.5pt;font-weight:700;white-space:nowrap}
  .wht-row{display:flex;align-items:flex-end;gap:4pt;margin:2.5pt 0;font-size:15pt;line-height:1.25}
  .wht-indent{padding-left:14mm}
  .wht-gap-top{margin-top:8pt}
  .wht-ml-auto{margin-left:auto}
  .wht-lbl{white-space:nowrap;flex-shrink:0}
  .wht-lbl-2line{line-height:1.05;font-size:13.5pt;text-align:center}
  .wht-fill{flex:1 1 0;min-width:16mm;border-bottom:1pt dotted #111;padding:0 4pt 1pt;text-align:center;min-height:18pt}
  .wht-w-sm{flex:0 0 18mm;min-width:18mm}
  .wht-w-md{flex:0 0 34mm;min-width:34mm}
  .wht-boxes{border-collapse:collapse;flex-shrink:0;margin:0}
  .wht-boxes td{width:5.4mm;height:7mm;border:1pt solid #111;text-align:center;vertical-align:middle;font-size:15pt;font-weight:700;padding:0;line-height:1}
  .document-table.wht-table{margin:10pt 0 6pt;font-size:15pt;line-height:1.25;border-color:#111}
  .document-table.wht-table th{background:#E2F0D9;border:1pt solid #111;padding:4pt 4pt;font-weight:700;text-align:center;vertical-align:middle}
  .document-table.wht-table td{border:1pt solid #111;padding:6pt 5pt;vertical-align:middle;height:28pt}
  .document-table.wht-table td.wht-center{text-align:center}
  .document-table.wht-table td.wht-num{text-align:right;white-space:nowrap}
  .document-table.wht-table tr.wht-total-row td.wht-no-border{border:0!important;background:transparent}
  .document-table.wht-table tr.wht-total-row td.wht-total-lbl{text-align:right;font-weight:700;padding-right:8pt}
  .document-table.wht-table tr.wht-total-row td.wht-double{font-weight:700;border-bottom:3pt double #111!important;height:22pt;padding:3pt 5pt}
  .wht-exempt-note{font-size:13.5pt;color:#333;margin:2pt 0 0 10mm}
  .wht-sign-block{margin:16mm 0 0 84mm;width:88mm;font-size:15pt}
  .wht-sign-paren{text-align:center;margin:4pt 0 4pt 12mm}
  ${torFooterReserveMm?`.tor-document .content,.procurement-tor .content{height:${240-torFooterReserveMm}mm}.tor-document .page:first-child .content,.tor-document .counterpart-first-page .content,.procurement-tor .page:first-child .content,.procurement-tor .counterpart-first-page .content{height:${(d.firstPageTop==='25'?240:250)-torFooterReserveMm}mm}.procurement-tor .tor-page-footer{left:22mm;right:18mm;bottom:14mm;font-size:16pt;gap:6mm 4mm;line-height:1.15}.procurement-tor .tor-page-footer.tor-staggered .tor-page-signer:first-child:nth-last-child(odd){grid-column:1/-1;width:96mm;justify-self:center}.procurement-tor .tor-last-page-signatures{margin-top:22mm;break-inside:avoid}.procurement-tor .tor-page-footer.tor-page-footer-inline{position:static;left:auto;right:auto;bottom:auto;width:100%}.procurement-tor .continuation-note{bottom:4mm;font-size:12pt;line-height:1.05}`:''}
  ${inspFooterReserveMm?`.procurement-insp-checklist .page.appendix-flow-page .content{height:${240-inspFooterReserveMm}mm}.procurement-insp-checklist .tor-page-footer{left:22mm;right:18mm;bottom:14mm;font-size:14.5pt;gap:6mm 4mm;line-height:1.15}.procurement-insp-checklist .tor-page-footer.tor-staggered .tor-page-signer:first-child:nth-last-child(odd){grid-column:1/-1;width:96mm;justify-self:center}.procurement-insp-checklist .tor-last-page-signatures{margin-top:16mm;break-inside:avoid}.procurement-insp-checklist .tor-page-footer.tor-page-footer-inline{position:static;left:auto;right:auto;bottom:auto;width:100%}.procurement-insp-checklist .page.appendix-flow-page .continuation-note{bottom:4mm;font-size:12pt;line-height:1.05}`:''}
  ${procurement?procurementLayoutStyles:''}
  ${pfActive?`${pfLineHeight?`.correspondence .body-text,.correspondence .body-subheading,.correspondence .structured-section-title,.body-text{line-height:${pfLineHeight}!important}`:''}${pfSignLh?`.sign-space,.correspondence .sign-space,.spec-signature-compact .sign-space{height:${pfSignLh}lh!important}`:''}${pfGapPt!==undefined?`.correspondence .content>p:not(:where(.memo-field,.body-text)){margin-top:${pfGapPt}pt}.correspondence .content>:not(.body-text,.body-subheading,.structured-section-title,.budget-heading,.document-table)+.body-text{margin-top:${pfGapPt}pt}.body-subheading{margin-top:${pfGapPt}pt}.closing-lead{margin-top:${Math.min(6,pfGapPt+1)}pt!important}${pfGapPt<=2?'.memo-head{margin-bottom:1pt}':''}`:''}`:''}
  ${procurement&&d.layout==='procurement-po'?`.procurement-po:not(.procurement-multipage) .page:first-child .content,.procurement-po:not(.procurement-multipage) .counterpart-first-page .content{height:${d.firstPageTop==='25'?252:262}mm}`:''}
</style></head><body class="${d.type==="external"?"external-document correspondence ":["internal","memorandum"].includes(d.type)?"memo-document correspondence ":d.type==="tor"?"tor-document ":d.type==="withholding-tax"?"wht-4235-document ":(d.type==="order"||d.type==="announcement")?"official-order-doc ":""}${assetRegister?"asset-register-document ":""}${spendingPlan?"spending-plan-document ":""}${isProcInspChecklist?"procurement-insp-checklist ":""}${d.layout==='budget-reference'?'budget-document':procurement?`procurement-document ${d.layout}`:''}"><div id="security-owner" hidden>${e(d.organization)}</div><div id="source">${blocks.join("")}</div><main id="pages"></main>
  <script>
  window.addEventListener('message',event=>{if(event.source===parent&&event.data==='sarabun-print')window.print()});
  (async()=>{ await Promise.all([document.fonts.load('16pt DocumentThai'),document.fonts.load('bold 16pt DocumentThai')]); await document.fonts.ready; await Promise.all(Array.from(document.images).map(i=>i.decode().catch(()=>{})));
  const overlays=${overlayData};const freeAppendix=${freeAppendixData};const root=document.getElementById('pages');let content;let count=0;let copyPages=0;let docPages=0;let overflow=false;let isCopy=false;let inAppendix=false;
  const next=(copy=isCopy,resetDoc=false)=>{count++;copyPages=copy?(isCopy?copyPages+1:1):1;docPages=resetDoc||(!isCopy&&copy)?1:docPages+1;isCopy=copy;const page=document.createElement('section');page.className='page'+(copy?' counterpart-page':'')+(inAppendix?' appendix-flow-page':'');if(copy){page.dataset.copyCounterpart='true';if(copyPages===1)page.classList.add('counterpart-first-page')}if(resetDoc)page.classList.add('counterpart-first-page');const localPage=copy?copyPages:count;page.dataset.overlayPage=String(localPage);if(docPages>1){const n=document.createElement('div');n.className='page-number';n.textContent='- '+docPages+' -';page.append(n)}
  ${d.confidentiality!=="ปกติ"?`for(const cls of ['security','security bottom']){const s=document.createElement('div');s.className=cls;s.textContent=${JSON.stringify(d.confidentiality)};page.append(s)}`:""}
  ${d.urgency!=="ปกติ"?`if((!copy&&count===1)||(copy&&copyPages===1)){const s=document.createElement('div');s.className='urgency';s.textContent=${JSON.stringify(d.urgency)};page.append(s)}`:""}
  ${d.copyMark!=="none"?`if(${d.copyMark==="สำเนาคู่ฉบับ"?"copy&&copyPages===1":"!copy&&count===1"}){const s=document.createElement('${d.copyMark==="สำเนาคู่ฉบับ"?"img":"div"}');s.className='copy-mark${d.copyMark==="สำเนาคู่ฉบับ"?"":" copy-mark-text"}';${d.copyMark==="สำเนาคู่ฉบับ"?`s.src=${JSON.stringify(assets.copyMark)};s.alt='สำเนาคู่ฉบับ';`:`s.textContent=${JSON.stringify(d.copyMark)};`}page.append(s)}`:""}
  ${d.type==="external"?`if((copy&&copyPages===1)||(!copy&&count===1&&${JSON.stringify(d.productionMark&&d.copyMark!=="สำเนาคู่ฉบับ")})){const s=document.createElement('img');s.className='routing-stamp';s.alt='ตราร่างและตรวจทาน';s.src=${JSON.stringify(assets.routingStamp)};page.append(s)}`:""}
  if(${JSON.stringify(d.numeralStyle)}==='thai'){const n=page.querySelector('.page-number');if(n)n.textContent=n.textContent.replace(/[0-9]/g,c=>'๐๑๒๓๔๕๖๗๘๙'[Number(c)])}
  for(const item of overlays.filter(item=>item.page===localPage)){const node=document.createElement('div');node.className='floating-item';node.dataset.overlayId=item.id;node.style.left=item.xMm+'mm';node.style.top=item.yMm+'mm';node.style.width=item.widthMm+'mm';if(item.kind==='text'){node.textContent=item.text;node.style.fontSize=item.fontPt+'pt';node.style.fontWeight=item.bold?'700':'400';if(item.color)node.style.color=item.color;node.setAttribute('aria-label','กล่องข้อความอิสระ')}else if(item.source){const img=document.createElement('img');img.src=item.source;img.alt=item.image.name;node.append(img);node.setAttribute('aria-label',item.purpose==='signature'?'ภาพลายเซ็น':'ภาพอิสระ')}else continue;page.append(node)}
  for(const item of freeAppendix.filter(item=>item.page===localPage)){if(!item.source)continue;const fig=document.createElement('figure');fig.className='floating-item floating-appendix';fig.dataset.appendixId=item.id;fig.style.left=item.xMm+'mm';fig.style.top=item.yMm+'mm';fig.style.width=item.widthMm+'mm';fig.setAttribute('aria-label',item.alt);const img=document.createElement('img');img.src=item.source;img.alt=item.alt;fig.append(img);if(item.caption){const cap=document.createElement('figcaption');cap.textContent=item.caption;fig.append(cap)}page.append(fig)}
  content=document.createElement('div');content.className='content';page.append(content);root.append(page)};
  const fits=()=>content.scrollHeight<=content.clientHeight+1;
  ${thaiLayoutScript(assets.thaiTerms||defaultThaiPairs)}
  const sourceNodes=Array.from(document.getElementById('source').children).map(node=>node.cloneNode(true));
  const repeatHeaderEl=document.querySelector('#source [data-repeat-header="true"]')?.cloneNode(true)||null;
  // An iframe may run before its parent has completed layout. Zero-sized pages
  // falsely make every paragraph fit; wait for measurable paper before splitting.
  const waitForPaper=async()=>{for(let attempt=0;attempt<120&&(content.clientHeight<1||content.clientWidth<1);attempt++)await new Promise(resolve=>setTimeout(resolve,16));if(content.clientHeight<1||content.clientWidth<1)throw new Error('Paper is not measurable')};
  const paginate=async(nodes,copy=false)=>{inAppendix=false;next(copy,true);await waitForPaper();for(let nodeIdx=0;nodeIdx<nodes.length;nodeIdx++){const node=nodes[nodeIdx];if(node.classList.contains('appendix-page-start'))inAppendix=true;else if(node.classList.contains('appendix-sheet'))inAppendix=false;if((node.classList.contains('appendix-sheet')||node.classList.contains('appendix-page-start'))&&content.children.length)next(copy);if(node.classList.contains('minutes-doc-start')&&content.children.length)next(copy,true);content.append(node);
    // Meeting headings need room for the next lines, rather than sitting alone at a page foot.
    const isSecHeading=el=>!!el&&(el.classList.contains('body-subheading')||el.classList.contains('structured-section-title')||el.classList.contains('minutes-section-title')||el.classList.contains('tor-doc-heading')||el.classList.contains('tor-doc-subheading')||(el.classList.contains('title')&&!el.classList.contains('center')));
    if(isSecHeading(node)&&content.children.length>1){const prevEl=node.previousElementSibling;const usedRatio=prevEl&&content.clientHeight>0?(prevEl.getBoundingClientRect().bottom-content.getBoundingClientRect().top)/content.clientHeight:0;const lh=parseFloat(getComputedStyle(node).lineHeight)||parseFloat(getComputedStyle(node).fontSize)*1.2;const probe=document.createElement('div');probe.style.height=(lh*2.4)+'px';content.append(probe);let shouldMove=!fits();probe.remove();if(!shouldMove){let peek=nodeIdx+1;const stacked=[];while(peek<nodes.length&&isSecHeading(nodes[peek])){stacked.push(nodes[peek]);peek++;}const firstContent=nodes[peek];if(firstContent){const clones=stacked.map(el=>el.cloneNode(true));if(firstContent.tagName==='P'&&usedRatio>=0.80){clones.push(firstContent.cloneNode(true));content.append(...clones);if(!fits())shouldMove=true;clones.forEach(c=>c.remove());}else if(firstContent.tagName==='TABLE'){const tblClone=firstContent.cloneNode(true);if(usedRatio<0.80){const tb=tblClone.querySelector('tbody');if(tb&&tb.children.length>1){while(tb.children.length>1)tb.lastElementChild.remove();}}clones.push(tblClone);content.append(...clones);if(!fits())shouldMove=true;clones.forEach(c=>c.remove());}}}if(shouldMove){const carry=[node];node.remove();while(content.children.length>1&&isSecHeading(content.lastElementChild)){const prev=content.lastElementChild;prev.remove();carry.unshift(prev);}next(copy);content.append(...carry)}}
    if(fits())continue;node.remove();
    if((node.classList.contains('procurement-signatures')||node.classList.contains('spec-committee-signatures'))&&content.children.length){
      // A signatory page must carry the final authored paragraph as context.
      const tail=content.lastElementChild;
      if(tail?.matches('p.body-text')){
        const prevHeading=tail.previousElementSibling?.matches('.body-subheading')?tail.previousElementSibling:null;
        const carry=prevHeading?[prevHeading,tail]:[tail];
        const probe=document.createElement('div');probe.style.position='absolute';probe.style.visibility='hidden';probe.style.width=content.clientWidth+'px';probe.append(...carry.map(el=>el.cloneNode(true)),node.cloneNode(true));content.append(probe);
        const together=probe.getBoundingClientRect().height<=content.clientHeight;probe.remove();
        if(together){carry.forEach(el=>el.remove());next(copy);content.append(...carry,node);continue;}
      }
    }
    if(!node.classList.contains('body-text')&&!node.classList.contains('appendix-text')&&node.tagName!=='TABLE'){if(content.children.length)next(copy);content.append(node);if(fits())continue;node.remove();}
    if(node.tagName==='TABLE'){
      const tableRows=Array.from(node.querySelectorAll('tbody tr')).map(row=>row.cloneNode(true));
      if(!tableRows.length){content.append(node);overflow=true;continue}
      let tablePartNumber=0;
      const createTablePart=()=>{const isContinued=tablePartNumber++>0;if(isContinued&&repeatHeaderEl&&${JSON.stringify(assetRegister)})content.append(repeatHeaderEl.cloneNode(true));const part=node.cloneNode(false),head=node.querySelector('thead'),cols=node.querySelector('colgroup');if(cols)part.append(cols.cloneNode(true));if(head){const repeated=head.cloneNode(true);if(isContinued&&${JSON.stringify(procurement||Boolean(d.procurementSource))}){const row=document.createElement('tr'),cell=document.createElement('th');cell.colSpan=head.rows[0]?.cells.length||1;cell.textContent='ตารางรายการ (ต่อ)';row.append(cell);repeated.prepend(row)}part.append(repeated)}const body=document.createElement('tbody');part.append(body);content.append(part);return {part,body}};
      let part=createTablePart();
      const isSubRow=r=>!r.hasAttribute('data-procurement-footer')&&r.cells.length>=2&&!(r.cells[0]?.textContent||'').trim()&&!!(r.cells[1]?.textContent||'').trim();
      const splitMultiLineRow=(row,targetBody)=>{
        if(!isSubRow(row))return null;
        const cell=row.cells[1],parts=cell.innerHTML.split(/<br[^>]*>/i);
        if(parts.length<4)return null;
        const minFirst=Math.max(2,Math.ceil(parts.length*0.5));
        let lo=minFirst,hi=parts.length-2,best=0;
        const probe=row.cloneNode(true);
        targetBody.append(probe);
        while(lo<=hi){
          const mid=Math.floor((lo+hi)/2);
          probe.cells[1].innerHTML=parts.slice(0,mid).join('<br>');
          if(fits()){best=mid;lo=mid+1;}else hi=mid-1;
        }
        probe.remove();
        if(best<minFirst||parts.length-best<2)return null;
        const topRow=row.cloneNode(true),botRow=row.cloneNode(true);
        topRow.cells[1].innerHTML=parts.slice(0,best).join('<br>');
        botRow.cells[1].innerHTML=parts.slice(best).join('<br>');
        return [topRow,botRow];
      };
      for(let index=0;index<tableRows.length;){const row=tableRows[index],grpSize=Number(row.getAttribute('data-row-group'))||1,group=row.hasAttribute('data-procurement-footer')?tableRows.slice(index):tableRows.slice(index,index+grpSize);if(grpSize===1&&!row.hasAttribute('data-procurement-footer')&&!isSubRow(row)&&part.body.children.length>0){let subCount=0;while(index+1+subCount<tableRows.length&&isSubRow(tableRows[index+1+subCount]))subCount++;if(subCount>0){const firstSub=tableRows[index+1];const firstSubLines=firstSub.cells[1].innerHTML.split(/<br[^>]*>/i);let canStartHere=false;if(firstSubLines.length>=4){const minFirst=Math.max(2,Math.ceil(firstSubLines.length*0.5));const subProbe=firstSub.cloneNode(true);subProbe.cells[1].innerHTML=firstSubLines.slice(0,minFirst).join('<br>');part.body.append(row,subProbe);canStartHere=fits();row.remove();subProbe.remove();}else{const minKeep=Math.min(1+subCount,2),lookahead=tableRows.slice(index,index+minKeep);part.body.append(...lookahead);canStartHere=fits();lookahead.forEach(r=>r.remove());}if(!canStartHere){next(copy);part=createTablePart();}}}index+=group.length;part.body.append(...group);if(fits())continue;group.forEach(r=>r.remove());if(group.length===1){const split=splitMultiLineRow(group[0],part.body);if(split){part.body.append(split[0]);tableRows.splice(index,0,split[1]);next(copy);part=createTablePart();continue;}}if(!part.body.children.length)part.part.remove();next(copy);part=createTablePart();part.body.append(...group);if(!fits())overflow=true}
      continue;
    }
    if(node.tagName!=='P'){content.append(node);overflow=true;continue}
    if(content.children.length){const prevEl=content.lastElementChild;const usedRatio=prevEl&&content.clientHeight>0?(prevEl.getBoundingClientRect().bottom-content.getBoundingClientRect().top)/content.clientHeight:0;if(usedRatio>=0.80){const probe=node.cloneNode(true);probe.style.position='absolute';probe.style.visibility='hidden';probe.style.width=content.clientWidth+'px';content.append(probe);const nodeH=probe.getBoundingClientRect().height;probe.remove();if(nodeH<=content.clientHeight*0.38){next(copy);content.append(node);if(fits())continue;node.remove();}}}
    ${options.wordParagraphs ? `// Word must keep one logical paragraph, even when it flows across pages.
    content.append(node);continue;` : ''}
    const segmenter=new Intl.Segmenter('th',{granularity:'word'});const words=Array.from(node.textContent.matchAll(/\\S+\\s*|\\s+/g),match=>match[0]).flatMap(token=>/[\\u0E00-\\u0E7F]/.test(token)?Array.from(segmenter.segment(token),part=>part.segment):[token]);node.remove();let offset=0;
    let boundaries=[0];for(const word of words)boundaries.push(boundaries[boundaries.length-1]+word.length);
    const protectedRanges=keepRanges(node.textContent);boundaries=boundaries.filter(n=>!protectedRanges.some(r=>n>r.start&&n<r.end));const unitCount=boundaries.length-1;
    const textNodes=[],walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);while(walker.nextNode())textNodes.push(walker.currentNode);
    const point=index=>{let remaining=index;for(const textNode of textNodes){if(remaining<=textNode.textContent.length)return [textNode,remaining];remaining-=textNode.textContent.length}const last=textNodes[textNodes.length-1];return [last,last.textContent.length]};
    const fragment=(from,to)=>{const range=document.createRange(),start=point(boundaries[from]),end=point(boundaries[to]);range.setStart(start[0],start[1]);range.setEnd(end[0],end[1]);return range.cloneContents()};
    while(offset<unitCount){const part=node.cloneNode(false);content.append(part);let low=1,high=unitCount-offset,best=0;
      while(low<=high){const mid=Math.floor((low+high)/2);part.replaceChildren(fragment(offset,offset+mid));if(fits()){best=mid;low=mid+1}else high=mid-1}
      if(best===0){part.remove();if(!content.children.length){overflow=true;part.replaceChildren(fragment(offset,offset+1));content.append(part);offset++}next(copy);continue}
      part.replaceChildren(fragment(offset,offset+best));if(offset>0)part.style.textIndent='0';offset+=best;part.classList.toggle('paragraph-continues',offset<unitCount);if(offset<unitCount)next(copy);
    }
  }};
  await paginate(sourceNodes,false);${!photos?`const maxFreeApp=Math.max(0,...freeAppendix.map(i=>i.page));while(count<maxFreeApp){next(false);const sec=document.createElement('section');sec.className='appendix-sheet';const h=document.createElement('h1');h.className='appendix-heading';h.textContent=${JSON.stringify(numerals(d.appendixTitle||'เอกสารแนบท้าย',d.numeralStyle))};sec.append(h);content.append(sec);}`:''}
  ${procurement&&d.layout==='procurement-po'?`// A short PO may use the full printable area. Multi-page forms reserve room for the continuation cue.
  if(root.children.length>1){document.body.classList.add('procurement-multipage');root.replaceChildren();count=0;copyPages=0;isCopy=false;overflow=false;await paginate(sourceNodes.map(node=>node.cloneNode(true)),false)}`:''}
  ${d.type==="external"?`if(root.querySelector('.signoff-group')?.closest('.page')!==root.firstElementChild){document.body.classList.add('compact-signoff');const retryNodes=sourceNodes.map(node=>node.cloneNode(true));root.replaceChildren();count=0;copyPages=0;isCopy=false;overflow=false;await paginate(retryNodes,false)}`:""}
  ${d.copyMark==="สำเนาคู่ฉบับ"?`await paginate(sourceNodes.map(node=>node.cloneNode(true)),true);`:""}
  await Promise.all(Array.from(root.querySelectorAll('img')).map(i=>i.decode().catch(()=>{})));
  root.querySelectorAll('.page').forEach(page=>{const stamp=page.querySelector('.copy-mark:not(.copy-mark-text)'),garuda=page.querySelector('.garuda');if(!stamp||!garuda)return;const p=page.getBoundingClientRect(),g=garuda.getBoundingClientRect(),gap=96/25.4;stamp.style.top=Math.round(g.top-p.top-stamp.getBoundingClientRect().height-gap)+'px'});
  // Align วันที่ and the proposer column to ข in ข้อความ, measured with the actual embedded font.
  let memoAnchorMm,memoSigCenterMm;
  root.querySelectorAll('.memo-head').forEach(head=>{
    const content=head.closest('.content'),anchor=head.querySelector('.memo-kho');if(!content||!anchor)return;
    const x=anchor.getBoundingClientRect().left,c=content.getBoundingClientRect(),gap=1.5*96/25.4;
    const row=content.querySelector('.memo-row');if(row){row.firstElementChild.style.width=Math.max(0,x-c.left-gap)+'px';row.firstElementChild.style.flex='0 0 '+Math.max(0,x-c.left-gap)+'px';}
    const signature=Array.from(content.children).find(el=>el.classList.contains('signature'));
    const alignMemoSig=(sig,c,x)=>{const pxMm=96/25.4;if(sig.classList.contains('spec-signature')){const w=Math.min(112*pxMm,c.width);sig.style.marginLeft=Math.max(0,c.width-w)+'px';sig.style.width=w+'px';return;}const w=Math.min(75*pxMm,c.width);sig.style.width=w+'px';const nameP=sig.querySelector('p');if(nameP&&nameP.firstChild&&!sig.querySelector('.sig-dots')){const range=document.createRange();range.selectNodeContents(nameP);const tW=range.getBoundingClientRect().width;if(tW>0){const desired=(x-c.left)-(w-tW)/2,clamped=Math.max(0,Math.min(c.width-w,desired));sig.style.marginLeft=clamped.toFixed(2)+'px';const page=c.left?sig.closest('.page'):null;if(page&&memoSigCenterMm===undefined)memoSigCenterMm=(c.left+clamped+w/2-page.getBoundingClientRect().left)/pxMm;return;}}sig.style.marginLeft=Math.max(0,x-c.left)+'px';sig.style.width=Math.max(10,Math.min(75*pxMm,c.right-x))+'px';};
    if(signature)alignMemoSig(signature,c,x);
    const page=content.closest('.page');memoAnchorMm=(x-page.getBoundingClientRect().left)*25.4/96;
  });
  if(memoAnchorMm!==undefined)root.querySelectorAll('.content>.signature').forEach(signature=>{
    const content=signature.parentElement,c=content.getBoundingClientRect(),page=content.closest('.page'),x=page.getBoundingClientRect().left+memoAnchorMm*96/25.4;
    if(signature.classList.contains('spec-signature')){const w=Math.min(112*96/25.4,c.width);signature.style.marginLeft=Math.max(0,c.width-w)+'px';signature.style.width=w+'px';}else{const pxMm=96/25.4,w=Math.min(75*pxMm,c.width);signature.style.width=w+'px';if(memoSigCenterMm!==undefined){const centerX=page.getBoundingClientRect().left+memoSigCenterMm*pxMm;signature.style.marginLeft=Math.max(0,Math.min(c.width-w,centerX-c.left-w/2)).toFixed(2)+'px';return;}const nameP=signature.querySelector('p');if(nameP&&nameP.firstChild&&!signature.querySelector('.sig-dots')){const range=document.createRange();range.selectNodeContents(nameP);const tW=range.getBoundingClientRect().width;if(tW>0){const desired=(x-c.left)-(w-tW)/2,clamped=Math.max(0,Math.min(c.width-w,desired));signature.style.marginLeft=clamped.toFixed(2)+'px';memoSigCenterMm=(c.left+clamped+w/2-page.getBoundingClientRect().left)/pxMm;return;}}signature.style.marginLeft=Math.max(0,x-c.left)+'px';signature.style.width=Math.max(10,Math.min(75*pxMm,c.right-x))+'px';}
  });
  if(memoAnchorMm!==undefined)root.querySelectorAll('.opinion-sign').forEach(box=>{const content=box.closest('.content'),page=box.closest('.page');if(!content||!page)return;const c=content.getBoundingClientRect(),pxMm=96/25.4,x=page.getBoundingClientRect().left+memoAnchorMm*pxMm,w=Math.min(75*pxMm,c.width);box.style.width=w+'px';if(memoSigCenterMm!==undefined){const centerX=page.getBoundingClientRect().left+memoSigCenterMm*pxMm;box.style.marginLeft=Math.max(0,Math.min(c.width-w,centerX-c.left-w/2)).toFixed(2)+'px';return;}const nameP=Array.from(box.querySelectorAll('p')).find(p=>p.textContent.trim().startsWith('('))||box.querySelector('p');if(nameP&&nameP.firstChild){const range=document.createRange();range.selectNodeContents(nameP);const tW=range.getBoundingClientRect().width;if(tW>0){const desired=(x-c.left)-(w-tW)/2,clamped=Math.max(0,Math.min(c.width-w,desired));box.style.marginLeft=clamped.toFixed(2)+'px';memoSigCenterMm=(c.left+clamped+w/2-page.getBoundingClientRect().left)/pxMm;return;}}box.style.marginLeft=Math.max(0,x-c.left)+'px';});
  root.querySelectorAll('.signoff-group').forEach(group=>{const closing=group.querySelector('.closing'),signature=group.querySelector('.signature'),content=group.closest('.content');if(!closing||!signature||!content)return;const closeBox=closing.getBoundingClientRect(),contentBox=content.getBoundingClientRect(),signatureWidth=signature.getBoundingClientRect().width;signature.style.marginLeft=Math.round(closeBox.left+closeBox.width/2-contentBox.left-signatureWidth/2)+'px'});
  ${d.type==="external"&&d.footerMotto.trim()?`(()=>{const normals=Array.from(root.children).filter(p=>!p.classList.contains('counterpart-page'));const copies=Array.from(root.children).filter(p=>p.classList.contains('counterpart-page'));for(const target of [normals.at(-1),copies.at(-1)].filter(Boolean)){const m=document.createElement('div');m.className='external-footer-motto';m.textContent=${JSON.stringify(numerals(d.footerMotto.trim(),d.numeralStyle))};target.append(m);}})();` : ''}
  ${d.confidentiality!=="ปกติ"?`Array.from(root.children).forEach((page,index)=>{const c=document.createElement('div');c.className='security-control';const owner=document.createElement('span');owner.textContent=document.getElementById('security-owner').textContent;const info=document.createElement('span');info.textContent='ชุดที่ ${d.secretSetNumber}/${d.secretSetTotal} · หน้า '+(index+1)+'/'+count;if(${JSON.stringify(d.numeralStyle)}==='thai')info.textContent=info.textContent.replace(/[0-9]/g,c=>'๐๑๒๓๔๕๖๗๘๙'[Number(c)]);c.append(owner,info);page.append(c);if(c.getBoundingClientRect().top<page.querySelector('.content').getBoundingClientRect().bottom)overflow=true})`:""}
  document.getElementById('security-owner').remove();
  const pageList=Array.from(root.children);
  ${compact||procurement?`for(const page of pageList){if(Number(page.dataset.overlayPage)<=1)continue;const content=page.querySelector('.content');if(!${JSON.stringify(procurement)}&&content.firstElementChild?.matches('.appendix-sheet,.appendix-page-start'))continue;const note=document.createElement('div');note.className='continuation-note';for(const text of ${JSON.stringify([numerals([`${compact?'ใบต่อบันทึกข้อความ':'ใบต่อเอกสาร'} เรื่อง `+(d.subject||'[เรื่อง]'),d.number?'ที่ '+d.number:'',date?'ลงวันที่ '+date:''].filter(Boolean).join(' '),d.numeralStyle)])}){const line=document.createElement('p');line.textContent=text;note.append(line)}page.append(note);}`:''}
  ${torFooterHtml?(isProcTor?`(()=>{const torPages=pageList.filter(p=>{const c=p.querySelector('.content');return !c?.firstElementChild?.matches('.appendix-sheet,.appendix-page-start');});const lastTor=torPages[torPages.length-1];for(const page of torPages){if(page===lastTor){const c=page.querySelector('.content');const wrap=document.createElement('div');wrap.className='tor-last-page-signatures';wrap.innerHTML=${JSON.stringify(torFooterHtml)};const foot=wrap.firstElementChild;if(foot)foot.classList.add('tor-page-footer-inline');const lastChild=c.lastElementChild;c.style.height='auto';c.append(wrap);const pxMm=96/25.4,pageBox=page.getBoundingClientRect(),noteEl=page.querySelector('.continuation-note'),limitY=noteEl?noteEl.getBoundingClientRect().top-3*pxMm:pageBox.bottom-14*pxMm,wrapBox=wrap.getBoundingClientRect();if(wrapBox.bottom>limitY&&lastChild){const availMm=(limitY-lastChild.getBoundingClientRect().bottom)/pxMm,sigMm=wrapBox.height/pxMm;wrap.style.marginTop=Math.max(8,Math.min(22,availMm-sigMm))+'mm';}}else{page.insertAdjacentHTML('beforeend',${JSON.stringify(torFooterHtml)});}}})();`:`for(const page of pageList){const c=page.querySelector('.content');if(c?.firstElementChild?.matches('.appendix-sheet,.appendix-page-start'))continue;page.insertAdjacentHTML('beforeend',${JSON.stringify(torFooterHtml)});}`):''}
  ${inspFooterHtml?`(()=>{const inspPages=pageList.filter(p=>p.classList.contains('appendix-flow-page'));const lastInsp=inspPages[inspPages.length-1];for(const page of inspPages){if(page===lastInsp){const c=page.querySelector('.content');const wrap=document.createElement('div');wrap.className='tor-last-page-signatures';wrap.innerHTML=${JSON.stringify(inspFooterHtml)};const foot=wrap.firstElementChild;if(foot)foot.classList.add('tor-page-footer-inline');const lastChild=c.lastElementChild;c.style.height='auto';c.append(wrap);const pxMm=96/25.4,pageBox=page.getBoundingClientRect(),noteEl=page.querySelector('.continuation-note'),limitY=noteEl?noteEl.getBoundingClientRect().top-3*pxMm:pageBox.bottom-14*pxMm,wrapBox=wrap.getBoundingClientRect();if(wrapBox.bottom>limitY&&lastChild){const availMm=(limitY-lastChild.getBoundingClientRect().bottom)/pxMm,sigMm=wrapBox.height/pxMm;wrap.style.marginTop=Math.max(8,Math.min(16,availMm-sigMm))+'mm';}}else{page.insertAdjacentHTML('beforeend',${JSON.stringify(inspFooterHtml)});}}})();`:''}
  if(document.body.classList.contains('official-order-doc')){const pxMm=96/25.4;for(const sigBox of root.querySelectorAll('.content>.signature')){const content=sigBox.parentElement,nameP=sigBox.querySelector('p');if(!content||!nameP||!nameP.firstChild)continue;const cRect=content.getBoundingClientRect(),bRect=sigBox.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(nameP);const tRect=range.getBoundingClientRect();if(bRect.width<=0||tRect.width<=0)continue;const desiredMargin=75*pxMm-(bRect.width-tRect.width)/2;const clamped=Math.max(0,Math.min(cRect.width-bRect.width,desiredMargin));sigBox.style.marginLeft=clamped.toFixed(2)+'px';}}
  for(const foot of root.querySelectorAll('.tor-page-footer')){const signers=Array.from(foot.querySelectorAll('.tor-page-signer'));if(signers.length<=1)continue;for(const pt of [16,15.5,15,14.5,14,13.5]){foot.style.fontSize=pt+'pt';const overflows=signers.some(s=>Array.from(s.querySelectorAll('p')).some(p=>p.scrollWidth>s.clientWidth+1));if(!overflows)break;}}
  for(const sigBox of root.querySelectorAll('.signature,.tor-page-signer')){const dotsEl=sigBox.querySelector('.sig-dots');if(!dotsEl)continue;const boxRect=sigBox.getBoundingClientRect(),dotsRect=dotsEl.getBoundingClientRect();if(boxRect.width<=0||dotsRect.width<=0)continue;const delta=(boxRect.left+boxRect.width/2)-(dotsRect.left+dotsRect.width/2);if(Math.abs(delta)<0.5)continue;const subs=Array.from(sigBox.querySelectorAll('p')).filter(el=>!el.contains(dotsEl));for(const sub of subs){const beforeH=sub.getBoundingClientRect().height;sub.style.paddingLeft='0px';sub.style.paddingRight='0px';sub.style.position='';sub.style.left='';if(delta>0)sub.style.paddingRight=(delta*2).toFixed(2)+'px';else sub.style.paddingLeft=(-delta*2).toFixed(2)+'px';if(sub.getBoundingClientRect().height>beforeH+2){sub.style.paddingLeft='0px';sub.style.paddingRight='0px';sub.style.position='relative';sub.style.left=(-delta).toFixed(2)+'px';}}}
  if(!${JSON.stringify(assetRegister)}) for(let i=0;i<pageList.length-1;i++){
    if(!pageList[i].dataset.copyCounterpart&&pageList[i+1].dataset.copyCounterpart)continue;
    const following=pageList[i+1].querySelector('.content');
    if(following.firstElementChild?.classList.contains('appendix-page-start')||following.firstElementChild?.classList.contains('appendix-sheet')||following.firstElementChild?.classList.contains('minutes-doc-start')||(document.body.classList.contains('procurement-insp-checklist')&&pageList[i].classList.contains('appendix-flow-page')))continue;
    const first=Array.from(following.querySelectorAll('p,b,strong')).find(n=>!n.closest('.tor-last-page-signatures,.tor-page-footer')&&n.textContent.trim());
    const text=(first?first.textContent:following.textContent).trim();
    const segments=Array.from(new Intl.Segmenter('th',{granularity:'word'}).segment(text)).filter(s=>s.isWordLike);
    if(text){const end=segments[Math.min(2,segments.length-1)];const cue=document.createElement('div');cue.className='continuation-cue';cue.textContent=text.slice(0,end?end.index+end.segment.length:24).trim()+'...';pageList[i].append(cue);const note=pageList[i].querySelector('.continuation-note');const torFoot=pageList[i].querySelector('.tor-page-footer');const curContent=pageList[i].querySelector('.content');const lastEl=curContent?.lastElementChild;if(torFoot&&lastEl){const pxMm=96/25.4;const pageBox=pageList[i].getBoundingClientRect();const lastBox=lastEl.getBoundingClientRect();const footBox=torFoot.getBoundingClientRect();const cueH=cue.getBoundingClientRect().height;const desiredTop=lastBox.bottom-pageBox.top+1*pxMm;const maxTop=footBox.top-pageBox.top-cueH-4*pxMm;cue.style.bottom='auto';cue.style.top=(Math.min(desiredTop,maxTop)/pxMm)+'mm';}else if(torFoot)cue.style.bottom=(10+torFoot.getBoundingClientRect().height/(96/25.4)+4)+'mm';else if(note)cue.style.bottom=Math.max(20,6+note.getBoundingClientRect().height/(96/25.4)+2)+'mm';
    while(cue.scrollWidth>cue.clientWidth+1&&cue.textContent.length>4){const chars=Array.from(cue.textContent.slice(0,-3));chars.pop();cue.textContent=chars.join('')+'...';}}
  }
  const production=root.querySelector('.production');if(production){const parentBox=production.parentElement.getBoundingClientRect(),box=production.getBoundingClientRect();const gap=parentBox.bottom-box.bottom;if(gap>0)production.style.marginTop=(parseFloat(getComputedStyle(production).marginTop)+gap)+'px'}
  ${previewOverlayScript}
  const originalPages=root.querySelectorAll('.page:not(.counterpart-page)').length;
  const missingOverlayPages=[...new Set([...overlays,...freeAppendix].filter(item=>item.page>originalPages).map(item=>item.page))].sort((a,b)=>a-b);
  window.__missingOverlayPages=missingOverlayPages;
  for(const span of root.querySelectorAll('.thai-keep')){const block=span.closest('p,td,figcaption');if(block&&span.getBoundingClientRect().width>block.getBoundingClientRect().width+1)overflow=true;}
  // Use the same period glyph as signature blanks, without adding dots to saved text.
  const dotCanvas=document.createElement('canvas'),dotContext=dotCanvas.getContext('2d');dotContext.font='16pt DocumentThai';
  const dotAdvance=dotContext.measureText('.').width,underlineShift=2*(96/72);
  for(const field of root.querySelectorAll('.memo-value,.opinion-line')){
    const fieldRect=field.getBoundingClientRect(),dots='.'.repeat(Math.max(0,Math.floor((field.clientWidth||fieldRect.width)/dotAdvance)));
    if(field.classList.contains('opinion-line')){const guide=document.createElement('span');guide.className='document-dot-guide';guide.setAttribute('aria-hidden','true');guide.textContent=dots;field.append(guide);continue;}
    const lineTops=[];const walker=document.createTreeWalker(field,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){const range=document.createRange();range.selectNodeContents(walker.currentNode);for(const rect of range.getClientRects()){if(rect.height<1)continue;if(!lineTops.some(top=>Math.abs(top-rect.top)<4))lineTops.push(rect.top);}}
    lineTops.sort((a,b)=>a-b);if(!lineTops.length)lineTops.push(fieldRect.top);
    for(const top of lineTops){const guide=document.createElement('span');guide.className='document-dot-guide memo-dot-guide';guide.setAttribute('aria-hidden','true');guide.textContent=dots;guide.style.top=(top-fieldRect.top+underlineShift)+'px';field.append(guide);}

  }
  for(const line of root.querySelectorAll('.minutes-agenda-dots')){const cs=getComputedStyle(line);const avail=Math.max(0,line.clientWidth-(parseFloat(cs.paddingLeft)||0)-(parseFloat(cs.paddingRight)||0));line.textContent='.'.repeat(Math.max(10,Math.floor(avail/dotAdvance)));}
  if(document.body.classList.contains('spending-plan-document')){for(const para of root.querySelectorAll('.content p.body-text')){const cs=getComputedStyle(para);const avail=Math.max(0,para.clientWidth-(parseFloat(cs.paddingLeft)||0)-(parseFloat(cs.paddingRight)||0));dotContext.font=(cs.fontSize||'15pt')+' DocumentThai';const adv=dotContext.measureText('.').width||dotAdvance;const fullDots='.'.repeat(Math.max(20,Math.floor(avail/adv)));const tw=document.createTreeWalker(para,NodeFilter.SHOW_TEXT);let tn;while((tn=tw.nextNode())){const s=(tn.textContent||'').trim();if(s.length>=20&&!/[^.]/.test(s)){tn.textContent=fullDots;}}}}
  document.getElementById('source').remove();window.__paginationDone=true;window.__pageCount=count;window.__overflow=overflow;
  parent.postMessage({source:'sarabun-preview',memoAnchorMm,pages:count,height:document.body.scrollHeight,overflow,missingOverlayPages,compactSignoff:document.body.classList.contains('compact-signoff')},'*');
  ${options.wordParagraphs?'':thaiSpellcheckScript()}
  })().catch(()=>{window.__paginationError=true;parent.postMessage({source:'sarabun-preview',error:true},'*')});
  </script></body></html>`;
}
