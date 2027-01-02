import {formatMayorTitle} from '../../mayor-title';
import {formatPersonPosition} from '../../official-position';
import {documentSchema, type Draft} from '../../document';
import {computeProcurementCase} from '../calculations';
import {formatDocumentNumbers} from '../numbering';
import {AgencyConfigSchema} from '../schema';
import {buildAllCoreDocumentModels} from '../templates/build-all';
import type {DocumentBlock, GeneratedDocId, SignatureBlock} from '../templates/ir';
import type {AgencyConfig, ProcurementCaseInput} from '../types';
import {CORE_DOC_IDS} from './document-ids';
import {toThaiDigits} from '../formatting';
import {detectPayeeType, WithholdingTaxDocSchema} from '../../withholding-tax';
export {CORE_DOC_IDS} from './document-ids';

const registryKeys = {
  '1':'doc1_approvePrinciple','2':'doc2_assignSpec','3':'doc3_reportSpec',
  '6.1':'doc6_1_purchaseRequest','6.2':'doc6_2_inspectorOrder','7':'doc7_evalReport',
  '8':'doc8_winnerAnnouncement','9':'doc9_contractNotice','10':'doc10_purchaseOrder',
  '11.1':'doc11_1_inspectionReport','12':'doc12_finalSummary','13':'doc13_disbursement',
} as const;
export interface MappedProcurementDraft {docId:GeneratedDocId; copies:number; draft:Draft}

export interface ResolvedDocOpinionConfig {
  enabled: boolean;
  showDirector: boolean;
  showClerk: boolean;
  showMayor: boolean;
}

/** Single source of truth for whether a procurement memo shows approval opinion blocks and which roles appear. */
export function resolveDocOpinionConfig(c: Pick<ProcurementCaseInput, 'docOpinions' | 'doc1Config' | 'doc61Opinions'>, docId: string): ResolvedDocOpinionConfig {
  const explicit = c.docOpinions?.[docId];
  if (explicit) {
    return {
      enabled: explicit.enabled !== false,
      showDirector: explicit.showDirector !== false,
      showClerk: explicit.showClerk !== false,
      showMayor: explicit.showMayor !== false,
    };
  }
  if (docId === '1') {
    return {
      enabled: Boolean(c.doc1Config?.showApprovalOpinions),
      showDirector: true,
      showClerk: true,
      showMayor: true,
    };
  }
  if (docId === '6.1') {
    return {
      enabled: c.doc61Opinions?.enabled !== false,
      showDirector: c.doc61Opinions?.showDirector !== false,
      showClerk: c.doc61Opinions?.showClerk !== false,
      showMayor: c.doc61Opinions?.showMayor !== false,
    };
  }
  if (docId === '12') {
    return {enabled: true, showDirector: true, showClerk: true, showMayor: true};
  }
  return {enabled: false, showDirector: true, showClerk: true, showMayor: true};
}

/** An explicit ownership boundary: presentation, overlays, annexes and files belong to the editor. */
export const SYNC_CONTENT_FIELDS = [
  'subject','headerSubtitle','number','date','organization','department','address','phone','recipient','salutation',
  'body','bodyMode','sectionHeadings','contentBlocks','background','facts','legalBasis','consideration','proposal',
  'closing','footerMotto','signer','position','proposers','opinions','procurementForm','withholdingTaxDoc',
] as const satisfies readonly (keyof Draft)[];

/** Pure and non-mutating; callers must persist with the current Core document version. */
export function syncProcurementDraft<T extends Draft>(current:T, generated:Draft):T {
  if(current.procurementSource&&generated.procurementSource&&(current.procurementSource.caseId!==generated.procurementSource.caseId||current.procurementSource.docId!==generated.procurementSource.docId))throw new Error('ร่างหนังสือนี้ไม่ได้มาจากงานและเอกสารเดียวกัน ไม่สามารถ Sync ข้ามงานได้');
  const result=structuredClone(current);
  let changed=false;
  if(current.type!==generated.type){
    result.type=generated.type;changed=true;
  }
  // Explicit Sync also upgrades previously linked generic forms, without replacing editor-owned media.
  if(current.layout==='standard'&&generated.layout.startsWith('procurement-')){
    result.layout=generated.layout;result.firstPageTop=generated.firstPageTop;changed=true;
  }
  // The photo sheet's title is generated content; generated attachment pages merge cleanly while preserving user-added appendixPages.
  const fields=[
    ...SYNC_CONTENT_FIELDS,
    ...(generated.procurementSource?.docId==='11.3'?['appendixTitle','appendixLayout'] as const:[]),
  ];
  for(const key of fields){
    if(JSON.stringify(current[key])!==JSON.stringify(generated[key]))changed=true;
    Object.assign(result,{[key]:structuredClone(generated[key])});
  }
  const isGenAppendix=(id:string)=>id.startsWith('00000000-0000-4000-8000-');
  const nextAppendixPages=[...structuredClone(generated.appendixPages),...structuredClone(current.appendixPages.filter(p=>!isGenAppendix(p.id)))];
  if(JSON.stringify(current.appendixPages)!==JSON.stringify(nextAppendixPages)){
    result.appendixPages=nextAppendixPages;changed=true;
  }
  if(changed)result.status='draft';
  documentSchema.parse(result);
  return result;
}

const position=(s:SignatureBlock)=>[...s.lines,s.label].filter(Boolean).join('\n');
const cell=(text:string)=>text.replace(/\\/g,'\\\\').replace(/\|/g,'\\|').replace(/\r?\n/g,'<br>');
function blockText(block:DocumentBlock):string {
  switch(block.kind){
    case 'paragraph':return [block.heading?`## ${block.heading}`:'',block.text].filter(Boolean).join('\n');
    case 'metadata':return block.columns.map(column=>column.join('\n')).join('\n\n');
    case 'checkboxes':return block.groups.map(group=>[group.label,...group.choices.map(choice=>`${choice.checked?'☑':'☐'} ${choice.text}`)].join('\n')).join('\n\n');
    case 'table':{
      if(!block.bordered&&block.columns.length===4&&block.columns[0]==='รายการ'&&block.columns[1]==='จำนวนเงิน (บาท)'&&!block.footerRows.length){
        return block.rows.map(row=>row.map((v,idx)=>{const val=cell(v.text);return idx%2===1&&val&&val!=='-'&&!val.endsWith('บาท')?`${val} บาท`:val;}).join(' | ')).join('\n');
      }
      const rows=[...block.rows,...block.footerRows].map(row=>{
        const cells=row.flatMap(value=>[cell(value.text),...Array.from({length:(value.colspan??1)-1},()=> '')]);
        return `| ${Array.from({length:block.columns.length},(_,i)=>cells[i]??'').join(' | ')} |`;
      });
      return [block.caption?`## ${block.caption}`:'',`| ${block.columns.map(cell).join(' | ')} |`,`| ${block.columns.map(()=> '---').join(' | ')} |`,...rows].filter(Boolean).join('\n');
    }
    case 'signature-cluster':return block.closing.filter(line=>!line.startsWith('สั่ง ณ วันที่')&&!line.startsWith('ประกาศ ณ วันที่')&&line!=='ขอแสดงความนับถือ').join('\n');
    case 'photo-grid':return ''; // Binary photos are imported once by the binding service, never by Sync.
  }
}

/** Uses Phase 1 calculations and the existing resolved templates; no Word process or I/O. */
export function mapProcurementCaseToDrafts(input:ProcurementCaseInput, agency:AgencyConfig):MappedProcurementDraft[] {
  const c=computeProcurementCase(input),a=AgencyConfigSchema.parse(agency),numbers=formatDocumentNumbers(c.docs,a);
  const models=buildAllCoreDocumentModels(c,a,{poTableMode:'SUMMARY',showRoutingStrip:false});
  return CORE_DOC_IDS.map(docId=>{
    if(docId==='14'){
      const payeeType=detectPayeeType(c.vendor.shopName,c.vendor.taxId);
      const taxBase=c.vendor.isVatRegistered?c.subtotalExclVat:c.grandTotal;
      const poDate=c.docs.doc10_purchaseOrder.date||'';
      const disbDate=c.docs.doc13_disbursement.date||'';
      const poNo=numbers.doc10_purchaseOrder||c.docs.laasContractNo||'';
      const whtDoc=WithholdingTaxDocSchema.parse({
        formCode:'แบบ 4235',
        payerName:a.officeTitle||`สำนักงาน${a.municipalityName}`,
        payerTaxId:'0994000578032',
        payerAddress:a.externalAddressLine||'38 หมู่ที่ 4 ตำบลฉลอง อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83130',
        voucherNo:'',
        voucherDate:disbDate,
        contractNo:poNo,
        contractDate:poDate,
        incomeDescription:`ค่า${c.terms.actionVerb}${c.projectTitleShort}`,
        payeeType,
        payeeName:c.vendor.shopName,
        payeeCitizenId:payeeType==='individual'?(c.vendor.taxId||''):'',
        payeeTaxId:payeeType==='juristic'?(c.vendor.taxId||''):'',
        payeeAddress:c.vendor.address||'',
        payDate:disbDate,
        incomeAmount:taxBase,
        penaltyAmount:0,
        taxRatePercent:1,
        autoCalculate:true,
        signerName:'',
        signerPosition:'',
      });
      const draft=documentSchema.parse({
        type:'withholding-tax',
        subject:`ใบรับรองการหักภาษี ณ ที่จ่าย (${c.vendor.shopName||'แบบ 4235'})`,
        body:toThaiDigits(`ใบรับรองการหักภาษี ณ ที่จ่าย (แบบ 4235) · ${c.vendor.shopName||''} · ${poNo}`),
        date:disbDate||poDate,
        procurementSource:{caseId:c.id,docId:'14'},
        organization:a.officeTitle||a.municipalityName,
        department:a.divisionName,
        address:a.externalAddressLine,
        phone:a.phoneShort,
        numeralStyle:'thai',
        withholdingTaxDoc:whtDoc,
      });
      return {docId:'14' as GeneratedDocId,copies:1,draft};
    }
    const model=models.find(model=>model.docId===docId)!;
    const bodyPages=model.pages.filter(page=>page.purpose!=='attachment');
    const attachmentPages=model.pages.filter(page=>page.purpose==='attachment');
    const allBlocks=bodyPages.flatMap(page=>page.blocks);
    const clusters=allBlocks.filter(block=>block.kind==='signature-cluster');
    const signatures=docId==='4.1'||docId==='3'?(clusters[0]?.signatures??[]):clusters.flatMap(cluster=>cluster.signatures),first=signatures[0];
    const key=docId in registryKeys?registryKeys[docId as keyof typeof registryKeys]:null;
    const date=key?c.docs[key].date??'':docId==='4.1'?c.docs.doc3_reportSpec.date:c.docs.doc11_1_inspectionReport.date??'';
    const type:Draft['type']=model.family==='MEMO'?'internal':model.family==='ORDER'?'order':model.family==='ANNOUNCEMENT'?'announcement':model.family==='EXTERNAL_LETTER'?'external':'other';
    const subject=model.family==='ORDER'?model.header.lines[2].replace(/^เรื่อง\s*/,''):docId==='8'?model.header.lines[1].replace(/^เรื่อง\s*/,''):model.header.subject??model.title;
    const layout=({'4.1':'procurement-tor','10':'procurement-po','11.2':'procurement-inspection','11.3':'procurement-photos'} as const)[docId as '4.1'|'10'|'11.2'|'11.3'];
    const headerSubtitle=toThaiDigits((model.family==='ORDER'?model.header.lines.slice(3,-1):docId==='8'?model.header.lines.slice(2,-1):[]).join('\n'));
    // Core already adds paragraph spacing. Empty separator paragraphs would double it.
    // Attachment pages (purpose === 'attachment') belong in Core appendixPages so they start on a fresh page AFTER signatures/opinions.
    const toThaiOutsideTableTokens=(raw:string)=>raw.split(/(\[\[(?:TABLE|APPENDIX_SIGNATURES):[\s\S]*?\]\])/).map(part=>part.startsWith('[[TABLE:')||part.startsWith('[[APPENDIX_SIGNATURES:')?part:toThaiDigits(part)).join('');
    const body=toThaiOutsideTableTokens(bodyPages.map((page,i)=>[i&&page.heading&&model.family!=='PHOTO_SHEET'?`## ${page.heading.join(' ')}`:'',...page.blocks.filter(block=>!layout||block.kind!=='metadata').map(blockText)].filter(Boolean).join('\n')).filter(Boolean).join('\n'));
    const modelAppendixPages=attachmentPages.map((page,idx)=>{
      const sigClusters=page.blocks.filter((b):b is Extract<DocumentBlock,{kind:'signature-cluster'}>=>b.kind==='signature-cluster');
      const sigList=sigClusters.flatMap(cl=>cl.signatures).map(s=>({name:s.name,position:s.lines.join('\n'),role:s.label}));
      const sigToken=sigList.length?`[[APPENDIX_SIGNATURES:${JSON.stringify(sigList)}]]`:'';
      const contentBody=toThaiOutsideTableTokens(page.blocks.filter(block=>block.kind!=='signature-cluster'&&(!layout||block.kind!=='metadata')).map(blockText).filter(Boolean).join('\n'));
      return {
        id:`00000000-0000-4000-8000-${String(idx+10).padStart(12,'0')}`,
        title:toThaiDigits(page.heading?.join('\n')||'เอกสารแนบท้าย'),
        body:[contentBody,sigToken].filter(Boolean).join('\n'),
      };
    });
    const autoSigner=['internal','external','order','announcement'].includes(type)||docId==='4.1'||docId==='10'||docId==='11.2'||docId==='11.3';
    const multiSigners=docId==='3'||docId==='4.1'||docId==='10'||docId==='11.1'||docId==='11.2'||docId==='11.3'?signatures:[];
    const personPos=(p:typeof c.signatories.mayor)=>formatPersonPosition(p);
    const resolvedOpinionCfg=resolveDocOpinionConfig(c,docId);
    const standardOpinionBoxes=[
      ...(resolvedOpinionCfg.showDirector?[{title:'ความเห็นของหัวหน้าเจ้าหน้าที่',comment:'',name:c.signatories.divisionDirector.fullName,position:personPos(c.signatories.divisionDirector),showDate:false,lines:1}]:[]),
      ...(resolvedOpinionCfg.showClerk?[{title:'ความเห็นของปลัดเทศบาล',comment:'',name:c.signatories.municipalClerk.fullName,position:personPos(c.signatories.municipalClerk),showDate:false,lines:1}]:[]),
      ...(resolvedOpinionCfg.showMayor?[{title:`ความเห็นของ${formatMayorTitle(a.municipalityName)}`,comment:'',name:c.signatories.mayor.fullName,position:personPos(c.signatories.mayor),showDate:false,lines:1}]:[]),
    ];
    const doc12Opinions=type==='internal'&&resolvedOpinionCfg.enabled
      ? (docId==='12'&&!c.docOpinions?.['12']
          ? clusters.flatMap(cluster=>cluster.approvals).map(box=>({
              title:box.heading,
              comment:box.comments.filter(line=>!/^\.+$/.test(line.trim())).join('\n'),
              name:box.signature.name,
              position:position(box.signature),
              showDate:false,
              lines:1,
            }))
          : standardOpinionBoxes)
      : [];
    const doc1AppendixPages=docId==='1'&&c.doc1Config?.enableAttachmentTable?[{
      id:'00000000-0000-4000-8000-000000000001',
      title:toThaiDigits(c.doc1Config.attachmentTitle?.trim()||'รายละเอียดแนบท้ายค่าใช้จ่าย'),
      body:[
        c.doc1Config.attachmentSubtitle?.trim()?toThaiDigits(c.doc1Config.attachmentSubtitle.trim()):'',
        c.doc1Config.attachmentTableBody?.trim()?toThaiOutsideTableTokens(c.doc1Config.attachmentTableBody.trim()):'',
        c.doc1Config.attachmentNote?.trim()?toThaiDigits(c.doc1Config.attachmentNote.trim()):'',
      ].filter(Boolean).join('\n'),
    }]:[];
    const draft=documentSchema.parse({
      type,subject,headerSubtitle,number:key&&key!=='doc8_winnerAnnouncement'?numbers[key]:'',date,procurementSource:{caseId:c.id,docId},
      organization:type==='external'?a.officeTitle:a.municipalityName,department:type==='internal'?docId==='11.1'?(c.inspectorMode==='SINGLE'?'ผู้ตรวจรับพัสดุ':'คณะกรรมการตรวจรับพัสดุ'):[a.sectionName,a.divisionName].join(' '):type==='external'?[a.divisionName,a.subDepartmentFooter].join('\n'):a.divisionName,
      address:a.externalAddressLine,phone:type==='internal'?(docId==='11.1'?'':a.phoneDisplay):type==='external'?[a.phoneShort,a.fax?`โทรสาร ${a.fax}`:''].filter(Boolean).join('\n'):a.phoneShort,recipient:model.header.recipient??'',
      body,bodyMode:'free',numeralStyle:'thai',firstPageTop:layout&&layout!=='procurement-po'?'25':'15',
      ...(layout?{layout,procurementForm:{headingLines:model.header.lines.slice(1).map(toThaiDigits),metadataColumns:allBlocks.filter(block=>block.kind==='metadata').flatMap(block=>block.columns).map(column=>column.map(toThaiDigits)),signatureDates:signatures.map(s=>toThaiDigits(s.date??''))}}:{}),
      closing:type==='external'?'ขอแสดงความนับถือ':'',footerMotto:docId==='9'?'ภูเก็ตสามัคคี ร่วมใจภักดิ์ รักษ์สถาบันพระมหากษัตริย์':'',otherShowSignatures:type==='other',
      // Memo proposers, order/announcement/external authorities, TOR officer, PO buyer/vendor, and inspection-sheet inspectors are automatic; Doc 12 includes all 3 review opinions.
      signer:autoSigner?first?.name??'':'',position:autoSigner&&first?position(first):(docId==='11.2'||docId==='11.3'?'ผู้ตรวจรับพัสดุ':''),
      proposers:multiSigners.slice(1).map(s=>({name:s.name,position:position(s)||'กรรมการ'})),opinions:doc12Opinions,
      appendixPages:[...modelAppendixPages,...doc1AppendixPages],
      appendixTitle:docId==='11.3'?model.header.lines.join('\n'):'',
      appendixLayout:docId==='11.3'?(c.attachments.photoLayout??'auto'):'auto',
    });
    return {docId,copies:model.copies,draft};
  });
}
