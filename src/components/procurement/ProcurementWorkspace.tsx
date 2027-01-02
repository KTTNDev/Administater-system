'use client';
import {useEffect,useRef,useState} from 'react';
import {showShortcutToast,useSaveShortcut} from '@/lib/save-shortcut';
import type {SavedDraft} from '@/lib/document';
import type {DocumentAssets} from '@/lib/render-document';
import {CoreDraftBridge} from './CoreDraftBridge';
import {useCoreDrafts} from './hooks/useCoreDrafts';

import {resolveDocOpinionConfig,type ResolvedDocOpinionConfig} from '@/lib/procurement/core/mapper';
import {buildBinderManifest} from '@/lib/procurement/manifest';
import {getProcurementTerms} from '@/lib/procurement/calculations';
import {ProcurementCaseInputSchema} from '@/lib/procurement/schema';
import {procurementRepository} from '@/lib/procurement/storage/repository';
import {cleanForExport,cloneCaseSafely,cloneNextMonthlyInstallment,defaultCaseTracker,newCase,PdfDefaultsSchema,TIMELINE,type ExternalDocSlot,type ExternalFile,type RegistryEntry,type StoredCase} from '@/lib/procurement/workspace/model';
import {sampleCase,sampleHireCase} from '@/lib/procurement/workspace/samples';
import type {ValidationIssue} from '@/lib/procurement/types';
import type {GeneratedDocId} from '@/lib/procurement/templates/ir';

import type {PdfBinderOptions} from '@/lib/procurement/exporters/profiles';
import {useProcurementCase} from './hooks/useProcurementCase';
import {ProcurementCaseList} from './ProcurementCaseList';
import {CircularProcurementWorkspace} from './CircularProcurementWorkspace';
import {TopCommandBar} from './TopCommandBar';
import {JobBudgetSection} from './sections/JobBudgetSection';
import {ItemsVendorSection} from './sections/ItemsVendorSection';
import {normalizeCatalogKey} from '@/lib/form-catalog';
import {InspectorsSignatoriesSection} from './sections/InspectorsSignatoriesSection';
import {TimelineNumberingSection} from './sections/TimelineNumberingSection';
import {ProcurementWorkflowBoard} from './sections/ProcurementWorkflowBoard';
import {InspectionPhotosSection} from './sections/InspectionPhotosSection';
import {ValidationPanel} from './right-pane/ValidationPanel';
import {BinderNavigator} from './right-pane/BinderNavigator';
import {CoreA4Preview} from './right-pane/CoreA4Preview';
import {FullscreenPreviewModal} from './right-pane/FullscreenPreviewModal';
import {ExternalSlotPreview} from './right-pane/ExternalSlotPreview';
import {MasterDataDrawer} from './modals/MasterDataDrawer';
import {AiProcurementImportModal} from './modals/AiProcurementImportModal';
import {BlockingErrorModal} from './modals/BlockingErrorModal';
import {ExportPdfModal} from './modals/ExportPdfModal';
import {formAmounts} from './fields';
import {BackgroundActivityPill} from '../ui/BackgroundActivityPill';
import {ResizableSplitPane} from '../ui/ResizableSplitPane';
import {WorkLockHistoryBar} from '../ui/WorkLockHistoryBar';
import type {WorkLock} from '@/lib/work-lock-history';
import {WorkspaceLoading} from '../workspace-loading';
import {SafeDeleteDialog} from '../ui/SafeDeleteDialog';
import {appConfirm} from '../ui/AppDialogProvider';
import {procurementFetch,procurementJson} from '@/lib/procurement/storage/client-request';
import './workspace.css';
type ExportJob={kind:'pdf';options:PdfBinderOptions}|{kind:'docx';single:boolean};
const sections=[['workflow','ลายแทงออกเลข'],['job','1 งานและงบ'],['items','2 รายการ / ร้านค้า'],['people','3 ผู้ลงนาม'],['timeline','4 เลขที่ / วันที่'],['inspection','5 ตรวจรับ / รูป']] as const;
const sourceLabels:Record<string,string>={VENDOR_EXTERNAL:'ร้านค้า',LAAS_EXTERNAL:'ระบบ e-LAAS',EGP_EXTERNAL:'ระบบ e-GP',OTHER:'หลักฐานเพิ่มเติม'};
export function ProcurementWorkspace({assets,requestedCase,onRequestedCaseHandled,requestedCircularCase,onRequestedCircularHandled,returnToCaseFolder,onReturnToCaseFolder,onDirty,onBusy,onArchive,onOpenDocument,onDraftsChanged}:{department:string;assets:DocumentAssets;requestedCase?:{caseId:string;docId?:string}|null;onRequestedCaseHandled?:()=>void;requestedCircularCase?:{caseId:string;docId?:string}|null;onRequestedCircularHandled?:()=>void;returnToCaseFolder?:{folderId:string;folderTitle:string;itemId?:string}|null;onReturnToCaseFolder?:()=>void;onDirty:(v:boolean)=>void;onBusy:(v:boolean)=>void;onArchive:()=>void;onOpenDocument?:(draft:SavedDraft)=>boolean|void;onDraftsChanged?:(drafts:SavedDraft[])=>void}){
 const state=useProcurementCase(onDirty,onBusy),{record,update,computed,issues}=state;
 const [circularMode,setCircularMode]=useState(false);
 const [tab,setTab]=useState('job'),[selected,setSelected]=useState<ExternalDocSlot>('1'),[masterTab,setMasterTab]=useState<string|null>(null),[pdf,setPdf]=useState(false),[blocking,setBlocking]=useState<ExportJob|'CREATE_DRAFTS'|null>(null),[exporting,setExporting]=useState(false),[uploading,setUploading]=useState(false),[uploadingSlot,setUploadingSlot]=useState<string|null>(null),[extUploadError,setExtUploadError]=useState(''),[message,setMessage]=useState(''),[registry,setRegistry]=useState<RegistryEntry[]>([]),[commitInput,setCommitInput]=useState<StoredCase['caseInput']|null>(null);
 const [linking,setLinking]=useState(false);
 const [aiImportOpen,setAiImportOpen]=useState(false);
 const [deleteCaseOpen,setDeleteCaseOpen]=useState(false);
 const [workLock,setWorkLock]=useState<WorkLock|null>(null);
 const [fullscreenPreview,setFullscreenPreview]=useState<'single'|'all'|null>(null);
 const core=useCoreDrafts({caseId:record?.caseInput.id,disabled:state.saving||exporting||uploading,flush:state.flush,onBusy:setLinking,onOpenDocument,onDraftsChanged});
 const requestedUrlCase=useRef(false);
 useEffect(()=>{if(!state.ready||!requestedCircularCase)return;setCircularMode(true);},[state.ready,requestedCircularCase]);
 useEffect(()=>{if(!state.ready||!requestedCase)return;setCircularMode(false);let active=true;procurementRepository.getCase(requestedCase.caseId).then(async next=>{if(!active)return;if(!next)throw Error('ไม่พบงานจัดซื้อจัดจ้าง');await open(next,requestedCase.docId);onRequestedCaseHandled?.();}).catch(e=>{if(active){report(e);onRequestedCaseHandled?.();}});return()=>{active=false;};},[state.ready,requestedCase]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(!state.ready||requestedUrlCase.current||requestedCase)return;const query=new URLSearchParams(location.search),id=query.get('coreCase');if(!id)return;let active=true;procurementRepository.getCase(id).then(async next=>{if(!active)return;requestedUrlCase.current=true;if(!next)throw Error('ไม่พบงานจัดซื้อจัดจ้าง');await open(next,query.get('doc')||undefined);if(query.get('tab')==='timeline')setTab('timeline');}).catch(e=>{if(active)report(e);});return()=>{active=false;};},[state.ready,requestedCase]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{procurementRepository.getNumberingRegistry().then(setRegistry).catch(e=>state.setError(String(e)));},[]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{onBusy(state.saving||exporting||uploading||linking);},[onBusy,state.saving,exporting,uploading,linking]);
 useEffect(()=>{if(selected!=='OTHER'&&computed&&!buildBinderManifest(computed).some(r=>r.docId===selected))setSelected('1');},[computed,selected]);
 const total=record?formAmounts(record.caseInput.items,record.caseInput.vendor.isVatRegistered).grandTotal:0;
 const prevTotalRef=useRef<{caseId:string;total:number}>({caseId:'',total:0});
 useEffect(()=>{if(record&&total>100000&&record.caseInput.inspectorMode!=='COMMITTEE_3')update(n=>{n.caseInput.inspectorMode='COMMITTEE_3';n.caseInput.inspectors=Array.from({length:3},(_,i)=>({...n.caseInput.inspectors[i]??{fullName:'',position:''},role:i===0?'CHAIRPERSON':'MEMBER'}));});},[total,record?.caseInput.inspectorMode]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(record&&total>100000&&(record.caseInput.specAssignees?.length??0)<3)update(n=>{const prev=n.caseInput.specAssignees??[];n.caseInput.specAssignees=Array.from({length:3},(_,i)=>({...prev[i]??{fullName:'',position:''},role:i===0?'CHAIRPERSON':'MEMBER'}));});},[total,record?.caseInput.specAssignees?.length]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{
  if(!record)return;
  const caseId=record.caseInput.id;
  const prev=prevTotalRef.current;
  const crossedOver5000=prev.caseId===caseId&&prev.total<=5000&&total>5000;
  prevTotalRef.current={caseId,total};
  const doc2Fmt=record.caseInput.docs.doc2_assignSpec.docFormat??'MEMO';
  if((total>100000||crossedOver5000)&&doc2Fmt!=='ORDER'){
   update(n=>{
    n.caseInput.docs.doc2_assignSpec.docFormat='ORDER';
    if(!n.caseInput.docs.doc2_assignSpec.yearBE){
     const dt=n.caseInput.docs.doc2_assignSpec.date;
     n.caseInput.docs.doc2_assignSpec.yearBE=dt?Number(dt.slice(0,4))+543:n.caseInput.budgetLine.fiscalYearBE;
    }
   });
  }
 },[total,record?.caseInput.id,record?.caseInput.docs.doc2_assignSpec.docFormat]); // eslint-disable-line react-hooks/exhaustive-deps
 const busy=state.saving||exporting||uploading||linking;
 function startNew(type:'BUY'|'HIRE'|'RENT'='BUY'){const next=newCase(state.master.data,type);try{const defaults=PdfDefaultsSchema.safeParse(JSON.parse(localStorage.getItem('sarabun.procurement.pdf-defaults')||'null'));if(defaults.success)next.pdfDefaults=defaults.data;}catch{}return open(next);}
 function report(e:unknown){state.setError(e instanceof Error?e.message:String(e));}
 async function open(next:StoredCase,initialDocId?:string,initialTab='job'){try{await state.open(next);setSelected((initialDocId as ExternalDocSlot)||'1');setTab(initialTab);setCommitInput(null);setMessage('');setExtUploadError('');state.setError('');return true;}catch(e){report(e);return false;}}
 async function uploadExternalFiles(slotId:ExternalDocSlot,picked:File[],scrollToPreview=false){
  if(!record||!picked.length||uploading)return;
  if(picked.length>10){setExtUploadError('อัปโหลดได้ไม่เกิน 10 ไฟล์ต่อครั้ง');return;}
  const oversized=picked.find(f=>f.size>20*1024*1024);
  if(oversized){setExtUploadError(`${oversized.name}: ไฟล์มีขนาดเกิน 20 MB`);return;}
  const existingCount=(record.externalFiles??[]).length;
  if(existingCount+picked.length>100){setExtUploadError('แนบไฟล์หลักฐานภายนอกได้สูงสุด 100 ไฟล์ต่องาน');return;}
  setUploading(true);setUploadingSlot(slotId);setExtUploadError('');setSelected(slotId);
  if(scrollToPreview)requestAnimationFrame(()=>{document.getElementById('pw-preview-panel')?.scrollIntoView({behavior:'instant',block:'start'});});
  try{
   const form=new FormData();
   picked.forEach(file=>form.append('files[]',file));
   const uploaded=await procurementJson<Array<Omit<ExternalFile,'slotId'|'includeInExport'>>>('/api/procurement/external-files',{method:'POST',body:form},'อัปโหลดไฟล์หลักฐานไม่สำเร็จ');
   const added:ExternalFile[]=uploaded.map(item=>({...item,slotId,includeInExport:true}));
   update(n=>{n.externalFiles=[...(n.externalFiles??[]),...added];});
   const pages=added.reduce((s,f)=>s+f.pages,0);
   setMessage(`แนบไฟล์เข้าช่อง ${slotId==='OTHER'?'อื่นๆ (หลักฐานเพิ่มเติม)':slotId} เรียบร้อยแล้ว (${added.length} ไฟล์ · ${pages} หน้า) — ระบบจะรวมเข้าชุดเดียวกันเมื่อส่งออก PDF / ZIP`);
  }catch(e){setExtUploadError(e instanceof Error?e.message:String(e));}
  finally{setUploading(false);setUploadingSlot(null);}
 }
 function updateExternalFile(fileId:string,patch:Partial<Pick<ExternalFile,'label'|'includeInExport'>>){
  update(n=>{n.externalFiles=(n.externalFiles??[]).map(f=>f.id===fileId?{...f,...patch}:f);});
 }
 function moveExternalFile(fileId:string,direction:-1|1){
  update(n=>{
   const all=[...(n.externalFiles??[])];
   const target=all.find(f=>f.id===fileId);if(!target)return;
   const slotIndices=all.map((f,i)=>f.slotId===target.slotId?i:-1).filter(i=>i>=0);
   const pos=slotIndices.findIndex(i=>all[i].id===fileId);
   const swapPos=pos+direction;
   if(pos<0||swapPos<0||swapPos>=slotIndices.length)return;
   const a=slotIndices[pos],b=slotIndices[swapPos];
   [all[a],all[b]]=[all[b],all[a]];
   n.externalFiles=all;
  });
 }
 function deleteExternalFile(fileId:string){
  update(n=>{n.externalFiles=(n.externalFiles??[]).filter(f=>f.id!==fileId);});
 }
 function fieldFor(issue:ValidationIssue){if(issue.field)return issue.field;if(issue.code==='BUDGET_EXCEEDED')return 'budgetSpentBefore';if(issue.code==='INSPECTOR_COMMITTEE_REQUIRED')return 'inspectorMode';if(issue.code==='SPEC_COMMITTEE_REQUIRED')return 'specAssignees.0.fullName';if(issue.code==='DOC2_ORDER_REQUIRED'||issue.code==='DOC2_ORDER_RECOMMENDED')return 'docs.doc2_assignSpec.docFormat';if(issue.code==='PENALTY_RATE_NONSTANDARD')return 'penaltyRatePercent';if(issue.code==='DUE_DATE_ON_HOLIDAY')return 'due';const row=TIMELINE.find(r=>r[0]===issue.docIds.at(-1));return row?`docs.${row[1]}.${issue.code==='MEMO_NUMBER_OUT_OF_ORDER'?'runningNo':'date'}`:'purposeText';}
 function jumpToField(path:string){
   const section=path==='due'||path.startsWith('docs')||path==='inspectionResult.deliveryDate'?'timeline':path.startsWith('vendor')||path.startsWith('items')?'items':path.startsWith('signatories')||path.startsWith('inspector')||path.startsWith('specAssignees')?'people':path==='penaltyRatePercent'||path.startsWith('inspectionResult')?'inspection':'job';
   setTab(section);
   const focusTarget=()=>{
     const target=document.getElementById('pw-'+path);
     if(!target)return false;
     let p:HTMLElement|null=target.parentElement;
     while(p){if(p.tagName==='DETAILS')p.setAttribute('open','');p=p.parentElement;}
     target.scrollIntoView({block:'center',behavior:'instant'});
     target.focus({preventScroll:true});
     target.classList.remove('pw-field-flash');
     void target.offsetWidth;
     target.classList.add('pw-field-flash');
     setTimeout(()=>target.classList.remove('pw-field-flash'),2600);
     return true;
   };
   requestAnimationFrame(()=>{if(!focusTarget())setTimeout(()=>{focusTarget();},100);});
 }
 function jump(issue:ValidationIssue){jumpToField(fieldFor(issue));}
 function fix(issue:ValidationIssue){update(n=>{if(issue.code==='DUE_DATE_ON_HOLIDAY')n.dueAcknowledged=true;else if(issue.code==='PENALTY_RATE_NONSTANDARD')n.caseInput.penaltyRatePercent=n.caseInput.procurementType==='BUY'?.2:.1;else if(issue.code==='DATE_ON_NON_WORKING_DAY'&&issue.suggestedFix){const row=TIMELINE.find(r=>r[0]===issue.docIds[0]);if(row)n.caseInput.docs[row[1]].date=issue.suggestedFix;else if(issue.docIds[0]==='5.1')n.caseInput.docs.laasDate=issue.suggestedFix;}});if(issue.code==='DUE_DATE_ON_HOLIDAY')setTab('timeline');}
 async function doExport(job:ExportJob,allow=false){if(!record)return;setExporting(true);setBlocking(null);setPdf(false);state.setError('');const snapshot=structuredClone(record);try{const version=await state.flush();const links=await core.reload();if(!links)throw Error('โหลดร่างฉบับล่าสุดไม่สำเร็จ กรุณาลองอีกครั้ง');const response=await procurementFetch('/api/procurement/export/'+job.kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({caseId:snapshot.caseInput.id,caseVersion:version,expectedVersions:Object.fromEntries(links.filter(row=>row.draft).map(row=>[row.doc_id,row.draft!.version])),allowExportWithErrors:allow,...job.kind==='pdf'?{options:job.options}:job.single?{mode:'SINGLE_DOC',docId:selected}:{mode:'ZIP_ALL'}})},180000);if(!response.ok){const data=await response.json();throw Error(data.issues?.map((i:ValidationIssue)=>i.messageTh).join('; ')||'ส่งออกไม่สำเร็จ');}const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a'),ext=job.kind==='pdf'?'pdf':job.single?'docx':'zip',title=snapshot.caseInput.projectTitleShort||snapshot.caseInput.budgetLine.categoryType;const singleLabel=selected==='OTHER'?'เอกสารหลักฐานเพิ่มเติม':(computed?buildBinderManifest(computed).find(row=>row.docId===selected)?.title||selected:selected);link.href=url;link.download=`${total.toFixed(2)} ${title}${(job.kind==='docx'&&job.single)||(job.kind==='pdf'&&job.options.profile.mode==='SINGLE_DOC')?' '+singleLabel:''}${allow?' (ฉบับร่าง)':''}.${ext}`.replace(/[\\/:*?"<>|]/g,'-');document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);const mergedExtCount=Number(response.headers.get('X-External-File-Count')||'0');setMessage(job.kind==='pdf'&&mergedExtCount>0?`ส่งออก PDF ชุดรวมสำเร็จ (รวมไฟล์หลักฐานภายนอก ${mergedExtCount} ไฟล์) กรุณาตรวจ PDF ก่อนพิมพ์`:'ส่งออกสำเร็จ กรุณาตรวจไฟล์ก่อนพิมพ์');if(!allow&&(job.kind==='docx'&&!job.single||job.kind==='pdf'&&job.options.profile.mode!=='SINGLE_DOC')){setCommitInput(snapshot.caseInput);if(!snapshot.tracker?.exportSignDate){const d=new Date();const todayIso=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;update(n=>{const cur=n.tracker??defaultCaseTracker();if(!cur.exportSignDate)n.tracker={...cur,exportSignDate:todayIso};});}}}catch(e){report(e);}finally{setExporting(false);}}
 function requestExport(job:ExportJob){if(issues.some(i=>i.severity==='ERROR')){setBlocking(job);return;}void doExport(job);}
 async function archiveCaseLocal(){if(!record)return;setExporting(true);state.setError('');try{await state.flush();const res=await procurementFetch('/api/handover-archive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'archiveProcurementCase',caseId:record.caseInput.id,includePdf:false})},180000);const data=await res.json();if(!res.ok)throw Error(data.error||data.issues?.map((i:ValidationIssue)=>i.messageTh).join('; ')||'จัดเก็บลงโฟลเดอร์ไม่สำเร็จ');setMessage(`จัดเก็บแฟ้ม Word ลงโฟลเดอร์แล้ว: ${data.folder} (สร้างใหม่ ${data.created} · อัปเดต ${data.updated} · เหมือนเดิม ${data.unchanged})`);}catch(e){report(e);}finally{setExporting(false);}}
 function requestPdf(){if(issues.some(i=>i.severity==='ERROR'))setBlocking({kind:'pdf',options:{...record!.pdfDefaults,profile:{mode:'FULL_BINDER'}}});else setPdf(true);}
 async function finishEntry(){
   const blockingErrors=issues.filter(i=>i.severity==='ERROR');
   if(blockingErrors.length>0){
     state.setError(`ยังสร้างชุดร่างเอกสารไม่ได้ (${blockingErrors.length} จุด): `+blockingErrors.map(i=>i.messageTh).join(' · '));
     setBlocking('CREATE_DRAFTS');
     return;
   }
   void core.saveSet();
 }
 async function clone(){if(!record)return;const next=cloneCaseSafely(record);if(await open(next))setMessage('คัดลอกโครงสร้างงานเดิมแล้ว และล้างเลขที่หนังสือ วันที่ และรูปภาพเก่าออกทั้งหมดเพื่อป้องกันข้อมูลค้าง · กรุณากรอกยอดเบิกแล้วก่อนรายการนี้ใหม่');}
 async function cloneNextMonth(){if(!record)return;const next=cloneNextMonthlyInstallment(record);if(await open(next))setMessage('สร้างงวดเบิกเดือนถัดไปแล้ว (คงเลขใบสั่งจ้าง/คู่ค้า/กรรมการเดิม และเลื่อนวันส่งมอบ-ตรวจรับ-เบิกจ่ายเป็นเดือนถัดไป) · กดบันทึกเพื่อสร้างชุดเอกสารงวดนี้ได้เลย');}
 async function saveAndSyncDrafts(fromShortcut=false){
  if(!record)return;
  try{
   const version=await state.flush();
   if(!version)return;
   const suffix=fromShortcut?' (Ctrl+S)':'';
   if(core.links.length>0){
    const validForSync=ProcurementCaseInputSchema.safeParse(cleanForExport(record.caseInput)).success;
    if(validForSync){
     const res=await core.quickSyncAfterSave(version);
     if(res.synced){
      const msg=res.skippedCount>0
       ?`บันทึกข้อมูลและอัปเดตร่าง ${res.updatedCount} ฉบับแล้ว (ข้าม ${res.skippedCount} ฉบับที่แก้เองในหน้าเขียน)${suffix}`
       :`บันทึกข้อมูลและอัปเดตชุดร่างเอกสารแล้ว${suffix}`;
      setMessage(msg);showShortcutToast(msg);return;
     }
     if(res.skippedCount>0&&!res.error){
      const msg=`บันทึกข้อมูลงานแล้ว (ร่างทั้ง ${res.skippedCount} ฉบับถูกแก้ไขเองไว้ จึงไม่ได้เขียนทับ)${suffix}`;
      setMessage(msg);showShortcutToast(msg);return;
     }
    }
    const msg=`บันทึกข้อมูลงานแล้ว (ยังไม่อัปเดตร่างเพราะข้อมูลยังไม่ครบถ้วน)${suffix}`;
    setMessage(msg);showShortcutToast(msg);return;
   }
   const msg=`บันทึกข้อมูลงานจัดซื้อจัดจ้างเรียบร้อยแล้ว${suffix}`;
   setMessage(msg);showShortcutToast(msg);
  }catch(e){report(e);}
 }
 useSaveShortcut(()=>{void saveAndSyncDrafts(true);},Boolean(record)&&masterTab===null);
 async function quickSavePersonToMaster(person:{fullName:string;position:string;actingLine?:string;actingTarget?:string}){
  const name=person.fullName.trim(),pos=person.position.trim();
  if(!name)return;
  const target=person.actingTarget?.trim();
  const acting=person.actingLine?.trim()||(target?'ปฏิบัติราชการแทน':undefined);
  try{
   const nextData=structuredClone(state.master.data);
   const key=normalizeCatalogKey(name);
   const idx=nextData.people.findIndex(p=>normalizeCatalogKey(p.fullName)===key);
   if(idx>=0){
    nextData.people[idx]={...nextData.people[idx],fullName:name,position:pos||nextData.people[idx].position||'เจ้าหน้าที่',actingLine:acting||nextData.people[idx].actingLine,actingTarget:target||nextData.people[idx].actingTarget};
   }else{
    nextData.people.push({id:crypto.randomUUID(),fullName:name,position:pos||'เจ้าหน้าที่',...(acting?{actingLine:acting}:{}),...(target?{actingTarget:target}:{})});
   }
   const saved=await procurementRepository.saveMasterData({data:nextData,version:state.master.version});
   state.setMaster(saved);
  }catch{}
 }
 async function quickSaveVendorToMaster(vendor:StoredCase['caseInput']['vendor']){
  const shopName=vendor.shopName.trim();
  if(!shopName)return;
  try{
   const nextData=structuredClone(state.master.data);
   const key=normalizeCatalogKey(shopName);
   const idx=nextData.vendors.findIndex(v=>normalizeCatalogKey(v.shopName)===key);
   const assignedId=idx>=0?nextData.vendors[idx].id:crypto.randomUUID();
   const cleanVendor={
    id:assignedId,
    shopName,
    contactPersonName:vendor.contactPersonName.trim()||'-',
    contactPersonTitle:vendor.contactPersonTitle.trim()||'ผู้จัดการ',
    businessTypeTag:vendor.businessTypeTag.trim()||'ขายปลีก',
    address:vendor.address.trim()||'-',
    phone:vendor.phone.trim()||'-',
    taxId:/^\d{13}$/.test(vendor.taxId.trim())?vendor.taxId.trim():'0000000000000',
    isVatRegistered:vendor.isVatRegistered,
    isSmeRegistered:vendor.isSmeRegistered,
    ...(vendor.smeExpiryDate&&/^\d{4}-\d{2}-\d{2}$/.test(vendor.smeExpiryDate)?{smeExpiryDate:vendor.smeExpiryDate}:{}),
   };
   if(idx>=0)nextData.vendors[idx]=cleanVendor;
   else nextData.vendors.push(cleanVendor);
   const saved=await procurementRepository.saveMasterData({data:nextData,version:state.master.version});
   state.setMaster(saved);
   update(n=>{if(normalizeCatalogKey(n.caseInput.vendor.shopName)===key)n.caseInput.vendor.id=assignedId;});
  }catch{}
 }
 const masterModal=masterTab!==null&&<MasterDataDrawer record={state.master} initialTab={masterTab} onSave={state.setMaster} onClose={()=>setMasterTab(null)}/>;
 if(!state.ready)return <div className="pw-workspace">{state.error?<><p role="alert">{state.error}</p><button onClick={()=>location.reload()}>ลองใหม่</button></>:<WorkspaceLoading label="กำลังโหลดระบบจัดซื้อจัดจ้าง…"/>}</div>;
 if(circularMode&&!record){
  return (
    <CircularProcurementWorkspace
      master={state.master.data}
      assets={assets}
      requestedCircularCase={requestedCircularCase}
      onRequestedCircularHandled={onRequestedCircularHandled}
      returnToCaseFolder={returnToCaseFolder}
      onReturnToCaseFolder={onReturnToCaseFolder}
      onBackToNormal={()=>setCircularMode(false)}
      onDirty={onDirty}
      onBusy={onBusy}
      onOpenDocument={onOpenDocument}
      onDraftsChanged={onDraftsChanged}
    />
  );
 }
 if(!record){
  return (
    <>
      <BackgroundActivityPill visible={busy} label="กำลังเปิดงานจัดซื้อจัดจ้าง…"/>
      <ProcurementCaseList
        cases={state.cases}
        error={state.error}
        busy={busy}
        onStartNew={type=>void startNew(type)}
        onOpenCirculars={()=>setCircularMode(true)}
        onOpenAiImport={()=>setAiImportOpen(true)}
        onOpen={r=>void open(r)}
        onOpenWorkflow={r=>void open(r,undefined,'workflow')}
        onQuickSave={async updated=>{await state.quickSaveCase(updated);}}
        onOpenMaster={()=>setMasterTab('agency')}
        onOpenArchive={onArchive}
        onOpenSample={kind=>void open(kind==='hire'?sampleHireCase():sampleCase(kind==='1520'?1520:22890))}
      >
        {masterModal}
        {aiImportOpen&&(
          <AiProcurementImportModal
            master={state.master.data}
            onCreateCase={async next=>{
              await open(next,undefined,'job');
              setMessage(`สร้างโครงการจาก AI สำเร็จ (${next.caseInput.items.length} รายการ · แนบไฟล์ ${next.externalFiles.length} ไฟล์) กรุณาตรวจสอบข้อมูลและเลขที่หนังสือ`);
            }}
            onClose={()=>setAiImportOpen(false)}
          />
        )}
      </ProcurementCaseList>
    </>
  );
 }
 const mode=record.caseInput.workflowModeOverride==='AUTO'?(total<=5000?'MANUAL_UNDER_5000':'EGP_OVER_5000'):record.caseInput.workflowModeOverride;
 const editor={record,master:state.master.data,update};
 const linkedDocIds=new Set(core.links.filter(row=>row.draft).map(row=>row.doc_id));
 const externalFiles=record.externalFiles??[];
 const terms=getProcurementTerms(record.caseInput.procurementType);
 const activeManifest=buildBinderManifest(computed??{workflowMode:mode,workflowModeOverride:record.caseInput.workflowModeOverride,manualDocumentOverrides:record.caseInput.manualDocumentOverrides,terms,inspectorBindings:Object.fromEntries(['6.1','6.2','11.1','11.2','11.3'].map(id=>[id,record.caseInput.inspectors])),penaltyRatePercent:record.caseInput.penaltyRatePercent??terms.defaultPenaltyRatePercent,docs:record.caseInput.docs});
 const allSlotIds:ExternalDocSlot[]=[...activeManifest.map(row=>row.docId),'OTHER'];
 const selectedRow=activeManifest.find(row=>row.docId===selected);
 const isSelectedExternal=selected==='OTHER'||(!!selectedRow&&selectedRow.source!=='GENERATED');
 const selectedDocTitle=selected==='OTHER'?'เอกสารหลักฐานเพิ่มเติม (ต่อท้ายแฟ้ม)':selectedRow?.title;
 const selectedSlotFiles=externalFiles.filter(f=>f.slotId===selected);
 function selectPreview(id:ExternalDocSlot,scrollToPreview=false){setSelected(id);setExtUploadError('');if(scrollToPreview)requestAnimationFrame(()=>{const el=document.getElementById('pw-preview-panel');if(!el)return;const rect=el.getBoundingClientRect();if(rect.top>window.innerHeight-260||rect.bottom<120)el.scrollIntoView({behavior:'instant',block:'start'});});}
 function jumpToBinder(){window.dispatchEvent(new CustomEvent('sarabun:open-binder-popup'));}
 async function replaceTypoInCaseAndSync(wrong:string,replacement:string):Promise<boolean>{
  if(!record||!wrong||wrong===replacement)return false;
  const swapDeep=(val:unknown):{next:unknown;changed:boolean}=>{
   if(typeof val==='string'){
    if(val.includes(wrong))return {next:val.split(wrong).join(replacement),changed:true};
    return {next:val,changed:false};
   }
   if(Array.isArray(val)){
    let changed=false;
    const next=val.map(item=>{const r=swapDeep(item);if(r.changed)changed=true;return r.next;});
    return {next,changed};
   }
   if(val&&typeof val==='object'){
    let changed=false;
    const out:Record<string,unknown>={};
    for(const [k,v] of Object.entries(val)){
     if(k==='photoPaths'||k==='id'||k==='personId'){out[k]=v;continue;}
     const r=swapDeep(v);if(r.changed)changed=true;out[k]=r.next;
    }
    return {next:out,changed};
   }
   return {next:val,changed:false};
  };
  const replaced=swapDeep(record.caseInput);
  if(!replaced.changed)return false;
  update(n=>{n.caseInput=replaced.next as typeof n.caseInput;});
  await new Promise(r=>setTimeout(r,30));
  await saveAndSyncDrafts(true);
  setMessage(`แก้คำผิด "${wrong}" → "${replacement}" ในฟอร์มและอัปเดตเอกสารแล้ว`);
  return true;
 }
 async function updateDocOpinionsFromPreview(docId:string,next:ResolvedDocOpinionConfig){
  if(!record||workLock)return;
  update(n=>{
   n.caseInput.docOpinions={...(n.caseInput.docOpinions??{}),[docId]:next};
   if(docId==='1'){
    n.caseInput.doc1Config={...(n.caseInput.doc1Config??{}),showApprovalOpinions:next.enabled};
   }else if(docId==='6.1'){
    n.caseInput.doc61Opinions=next;
   }
  });
  await new Promise(r=>setTimeout(r,30));
  await core.syncOne(docId);
 }
 function previewFormJumpTargets(docId:string):Array<{label:string;fieldPath:string}>{
  const timelineRow=TIMELINE.find(r=>r[0]===docId);
  const numJump=timelineRow?[{label:'เลขที่/วันที่',fieldPath:`docs.${timelineRow[1]}.runningNo`}]:[];
  if(docId==='1')return [{label:'งาน/งบ/เหตุผล',fieldPath:'purposeText'},...numJump,{label:'ผู้ลงนาม',fieldPath:'signatories.divisionDirector.fullName'}];
  if(docId==='2'||docId==='3')return [{label:'ผู้กำหนด TOR',fieldPath:'specAssignees.0.fullName'},...numJump];
  if(docId==='4.1')return [{label:'รายการ/เงื่อนไข TOR',fieldPath:'items.0.description'},{label:'กำหนดส่งมอบ',fieldPath:'deliveryDays'}];
  if(docId==='6.2')return [{label:'กรรมการตรวจรับ',fieldPath:'inspectorMode'},...numJump];
  if(docId==='10')return [{label:'รายการ/คู่ค้า',fieldPath:'vendor.shopName'},...numJump];
  if(docId==='11.1'||docId==='11.2'||docId==='11.3')return [{label:'ผลตรวจรับ/รูป',fieldPath:'inspectionResult.deliveryDate'},{label:'กรรมการตรวจรับ',fieldPath:'inspectorMode'}];
  return [{label:'ผู้ลงนาม',fieldPath:'signatories.divisionDirector.fullName'},...numJump];
 }
 return <div className="pw-workspace" aria-busy={exporting}><BackgroundActivityPill visible={exporting||uploading||linking} label={exporting?'กำลังสร้างไฟล์เอกสารจัดซื้อจัดจ้าง…':uploading?'กำลังอัปโหลดไฟล์หลักฐาน…':'กำลังเชื่อมต่อร่างหนังสือ…'}/>{returnToCaseFolder&&onReturnToCaseFolder&&<div className="pw-banner pw-info" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}><span>เปิดจากแฟ้มงาน: <strong>{returnToCaseFolder.folderTitle}</strong></span><button type="button" className="pw-primary" disabled={busy} onClick={async()=>{await state.flush().catch(report);onReturnToCaseFolder();}}>กลับแฟ้มงาน</button></div>}<TopCommandBar procurementType={record.caseInput.procurementType} title={record.caseInput.projectTitleShort??''} mode={record.caseInput.workflowModeOverride==='EGP_OVER_5000'?'e-GP (7 ฉบับ)':'ชุดเอกสาร 19 ฉบับ'} saving={state.saving} dirty={state.dirty} busy={busy} locked={Boolean(workLock)} canDownloadSingleWord={!isSelectedExternal} linkedCount={core.links.length} canUndo={!!state.history.length} extraControls={record.version>0?<WorkLockHistoryBar module="procurement" entityId={record.caseInput.id} refreshKey={record.version} onLockChange={setWorkLock} onRestored={()=>void state.reload().catch(report)} compact/>:null} onSyncDrafts={()=>void finishEntry()} onUndo={state.undo} onBack={()=>{void state.close().catch(report);}} onSave={()=>{void saveAndSyncDrafts(false);}} onClone={()=>void clone()} onCloneNextMonth={()=>void cloneNextMonth()} onMaster={()=>setMasterTab('agency')} onPdf={requestPdf} onWord={single=>requestExport({kind:'docx',single})} onArchiveLocal={()=>void archiveCaseLocal()}/>
 {workLock&&<p className="pw-banner" role="status" style={{background:'#FEF3C7',borderLeft:'3px solid #D97706',color:'#92400E',fontWeight:600}}>งานนี้ถูกล็อคอยู่{workLock.reason?` (${workLock.reason})`:''} — ป้องกันการแก้ไขและลบโดยไม่ตั้งใจ (ยังดูตัวอย่างและส่งออก PDF/Word ได้ตามปกติ · กด "ล็อคอยู่" ด้านบนเพื่อปลดล็อค)</p>}
 {state.error&&<p className="pw-banner pw-error" role="alert">{state.error} <button onClick={()=>void state.flush().catch(report)}>ลองบันทึกอีกครั้ง</button>{record.version>0&&<button disabled={busy} onClick={async()=>{const ok=await appConfirm({title:'โหลดข้อมูลล่าสุดจากฐานข้อมูล?',description:'ระบบจะดึงข้อมูลฉบับที่บันทึกล่าสุดจากฐานข้อมูลกลับมาแสดงแทนข้อมูลในหน้าจอนี้',warnings:['การแก้ไขที่ยังไม่ได้บันทึกในหน้าต่างนี้ทั้งหมดจะถูกยกเลิกและไม่สามารถกู้คืนได้'],variant:'warning',confirmLabel:'โหลดข้อมูลล่าสุด',cancelLabel:'ยกเลิก'});if(ok)void state.reload().catch(report);}}>เปิดข้อมูลที่บันทึกล่าสุด</button>}</p>}{message&&<p className="pw-banner pw-info" role="status">{message}</p>}{exporting&&<p className="pw-banner" role="status">กำลังจัดหน้าและสร้างไฟล์ โปรดรอสักครู่…</p>}
 {commitInput&&<div className="pw-card pw-row"><strong>บันทึกเลขที่หนังสือล่าสุดลงทะเบียนคุมเลขรัน?</strong><button onClick={async()=>{try{setRegistry(await procurementRepository.advanceNumberingRegistry(commitInput));setCommitInput(null);setMessage('บันทึกทะเบียนคุมเลขรันแล้ว งานถัดไปจะเสนอเลขใหม่ตามทะเบียนทั้ง 5 ประเภท');}catch(e){report(e);}}}>บันทึกเลขลงทะเบียน</button><button onClick={()=>setCommitInput(null)}>ภายหลัง</button></div>}
 <CoreDraftBridge controller={core} disabled={busy} onRequestCreate={()=>void finishEntry()}/>
 <BinderNavigator input={record.caseInput} agency={record.agency} computed={computed} selected={selected} linkedDocIds={linkedDocIds} externalFiles={externalFiles} uploadingSlot={uploadingSlot} onSelect={id=>selectPreview(id,true)} onOpenDraft={id=>void core.open(id)} onJumpField={jumpToField} onQuickUpload={(slotId,picked)=>void uploadExternalFiles(slotId,picked,true)} busy={busy||core.loading} onOverride={(id,value)=>update(n=>{n.caseInput.manualDocumentOverrides=value?[...n.caseInput.manualDocumentOverrides,id]:n.caseInput.manualDocumentOverrides.filter(v=>v!==id);})}/>
 <ResizableSplitPane storageKey="sarabun-split:procurement" defaultShare={55} minShare={24} maxShare={76} minLeftPx={320} minRightPx={320} stickyRight className="pw-split" ariaLabel="ปรับขนาดพื้นที่ฟอร์มและตัวอย่างเอกสารจัดซื้อจัดจ้าง" left={<div className="pw-form"><nav className="pw-tabs" aria-label="ขั้นตอนกรอกข้อมูล">{sections.map(([id,label])=><button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{id==='items'&&record.caseInput.procurementType==='HIRE'?'2 รายการงานจ้าง / ผู้รับจ้าง':label}</button>)}</nav>
 {tab==='workflow'&&<fieldset disabled={Boolean(workLock)} style={{border:0,padding:0,margin:0,minWidth:0}}><ProcurementWorkflowBoard {...editor} computed={computed} registry={registry} busy={busy} onFlush={state.flush} onError={state.setError} onMessage={setMessage}/></fieldset>} {tab==='job'&&<fieldset disabled={Boolean(workLock)} style={{border:0,padding:0,margin:0,minWidth:0}}><JobBudgetSection {...editor}/></fieldset>} {tab==='items'&&<fieldset disabled={Boolean(workLock)} style={{border:0,padding:0,margin:0,minWidth:0}}><ItemsVendorSection {...editor} onAddVendor={()=>setMasterTab('vendors')} onQuickSaveVendor={quickSaveVendorToMaster} specFiles={externalFiles.filter(f=>f.slotId==='4.1')} uploadingSpec={uploadingSlot==='4.1'} onUploadSpecFiles={files=>void uploadExternalFiles('4.1',files,false)} onPreviewSpec={()=>{selectPreview('4.1',true);}}/></fieldset>} {tab==='people'&&<fieldset disabled={Boolean(workLock)} style={{border:0,padding:0,margin:0,minWidth:0}}><InspectorsSignatoriesSection {...editor} onQuickSavePerson={quickSavePersonToMaster}/></fieldset>} {tab==='timeline'&&<fieldset disabled={Boolean(workLock)} style={{border:0,padding:0,margin:0,minWidth:0}}><TimelineNumberingSection {...editor} computed={computed} registry={registry} onError={state.setError}/></fieldset>} {tab==='inspection'&&<fieldset disabled={Boolean(workLock)} style={{border:0,padding:0,margin:0,minWidth:0}}><InspectionPhotosSection {...editor} computed={computed} onUploadBusy={setUploading}/></fieldset>}
 <footer className="pw-row"><button disabled={busy||tab===sections[0][0]} onClick={()=>{const index=sections.findIndex(([id])=>id===tab);setTab(sections[Math.max(0,index-1)][0]);}}>ก่อนหน้า</button><button disabled={busy||core.loading||Boolean(workLock)} className="pw-primary" onClick={()=>{const index=sections.findIndex(([id])=>id===tab);if(index===sections.length-1){void finishEntry();return;}setTab(sections[index+1][0]);}}>{tab===sections.at(-1)![0]?'ตรวจและสร้างชุดร่าง':'ถัดไป'}</button><button disabled={busy||Boolean(workLock)} onClick={()=>setDeleteCaseOpen(true)}>ลบงานนี้</button></footer></div>} right={<aside className="pw-right"><ValidationPanel issues={issues} dueAcknowledged={record.dueAcknowledged} onJump={jump} onFix={fix}/>{isSelectedExternal?<ExternalSlotPreview slotId={selected} slotTitle={selectedDocTitle||'เอกสารภายนอก'} sourceLabel={selected==='OTHER'?sourceLabels.OTHER:(sourceLabels[selectedRow?.source??'']||'เอกสารภายนอก')} slotIds={allSlotIds} files={selectedSlotFiles} busy={busy||core.loading} uploading={uploadingSlot===selected} uploadError={extUploadError} onSelectSlot={id=>selectPreview(id,false)} onJumpBinder={jumpToBinder} onUpload={(slotId,picked)=>uploadExternalFiles(slotId,picked,false)} onUpdateFile={updateExternalFile} onMoveFile={moveExternalFile} onDeleteFile={deleteExternalFile} onDownloadSlotPdf={()=>requestExport({kind:'pdf',options:{...record.pdfDefaults,includeExternalFiles:true,profile:{mode:'SINGLE_DOC',docId:selected}}})}/>:<CoreA4Preview caseId={record.caseInput.id} docId={selected} docTitle={selectedDocTitle} docIds={allSlotIds} draft={core.links.find(row=>row.doc_id===selected)?.draft} editedInCore={Boolean(core.links.find(row=>row.doc_id===selected)?.editedInCore)} loading={core.loading||core.busy} opinionConfig={resolveDocOpinionConfig(record.caseInput,selected)} onUpdateOpinions={workLock?undefined:next=>updateDocOpinionsFromPreview(selected,next)} signedFiles={selectedSlotFiles} uploadingSigned={uploadingSlot===selected} onUploadSigned={workLock?undefined:picked=>uploadExternalFiles(selected,picked,false)} onUpdateSigned={workLock?undefined:updateExternalFile} onDeleteSigned={workLock?undefined:deleteExternalFile} formJumpTargets={previewFormJumpTargets(selected)} onJumpForm={jumpToField} onSelectDoc={id=>selectPreview(id as ExternalDocSlot,false)} onJumpBinder={jumpToBinder} onReload={()=>void core.reload()} onCreate={finishEntry} onEdit={()=>void core.open(selected)} onSyncOne={()=>void core.syncOne(selected)} onReplaceTypoInCase={replaceTypoInCaseAndSync} onDownload={kind=>requestExport(kind==='pdf'?{kind,options:{...record.pdfDefaults,profile:{mode:'SINGLE_DOC',docId:selected}}}:{kind,single:true})} onOpenFullscreen={mode=>setFullscreenPreview(mode)}/>}</aside>}/>
 {fullscreenPreview&&<FullscreenPreviewModal open={true} caseId={record.caseInput.id} links={core.links} docTitles={Object.fromEntries(activeManifest.map(row=>[row.docId,row.title]))} activeDocId={selected} initialMode={fullscreenPreview} onSelectDoc={id=>setSelected(id as ExternalDocSlot)} onEditDoc={id=>void core.open(id)} onDownloadDoc={(id,kind)=>requestExport(kind==='pdf'?{kind,options:{...record.pdfDefaults,profile:{mode:'SINGLE_DOC',docId:id as GeneratedDocId}}}:{kind,single:true})} onClose={()=>setFullscreenPreview(null)}/>}
 {masterModal}{pdf&&<ExportPdfModal defaults={record.pdfDefaults} docId={selected} externalFiles={externalFiles} onClose={()=>setPdf(false)} onExport={options=>{update(n=>{const nextDefaults={duplicateCopies:options.duplicateCopies??true,includeDividers:options.includeDividers??true,includeCoverChecklist:options.includeCoverChecklist??false,includeExternalFiles:options.includeExternalFiles??true,routingStripMode:options.routingStripMode??'FIRST_COPY_ONLY'};n.pdfDefaults=nextDefaults;try{localStorage.setItem('sarabun.procurement.pdf-defaults',JSON.stringify(nextDefaults));}catch{}});requestExport({kind:'pdf',options});}}/>}{blocking&&<BlockingErrorModal title={blocking==='CREATE_DRAFTS'?'ยังสร้างชุดร่างเอกสารไม่ได้ — คลิกแต่ละข้อเพื่อไปแก้ไขตรงจุด':'พบข้อผิดพลาดก่อนส่งออก — คลิกแต่ละข้อเพื่อไปแก้ไขตรงจุด'} issues={issues} canOverride={ProcurementCaseInputSchema.safeParse(cleanForExport(record.caseInput)).success} showOverride={blocking!=='CREATE_DRAFTS'} fieldForIssue={fieldFor} onJumpIssue={jump} onClose={()=>setBlocking(null)} onOverride={blocking!=='CREATE_DRAFTS'?()=>void doExport(blocking,true):undefined}/>}<SafeDeleteDialog open={deleteCaseOpen} title="ยืนยันการลบงานจัดซื้อจัดจ้าง" itemName={record.caseInput.projectTitleShort||record.caseInput.budgetLine.categoryType||'งานจัดซื้อจัดจ้าง'} description="ข้อมูลงานจัดซื้อจัดจ้างนี้จะถูกลบออกจากรายการ" busy={busy} onCancel={()=>setDeleteCaseOpen(false)} onConfirm={async()=>{setDeleteCaseOpen(false);await state.remove().catch(report);}}/></div>;
}
