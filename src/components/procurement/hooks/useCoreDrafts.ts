'use client';
import {useEffect,useRef,useState} from 'react';
import type {SavedDraft} from '@/lib/document';
import type {LinkedCoreDraft} from '@/lib/procurement/core/bindings';
import {CORE_DRAFT_SAVED} from '@/lib/core-draft-events';
import {procurementJson} from '@/lib/procurement/storage/client-request';
import {appAlert,appChoice,appConfirm} from '@/components/ui/AppDialogProvider';

async function api(caseId:string,body?:unknown):Promise<LinkedCoreDraft[]>{
  return procurementJson<LinkedCoreDraft[]>('/api/procurement/core-drafts'+(body?'':`?caseId=${encodeURIComponent(caseId)}`),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'},'เชื่อมร่างหนังสือไม่สำเร็จ',120000);
}
export function useCoreDrafts({caseId,disabled,flush,onBusy,onOpenDocument,onDraftsChanged}:{caseId?:string;disabled:boolean;flush:()=>Promise<number|undefined>;onBusy:(value:boolean)=>void;onOpenDocument?:(draft:SavedDraft)=>boolean|void;onDraftsChanged?:(drafts:SavedDraft[])=>void}){
  const [links,setLinks]=useState<LinkedCoreDraft[]>([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[opening,setOpening]=useState<SavedDraft|null>(null);
  const lock=useRef(false),generation=useRef(0);
  useEffect(()=>{if(opening&&!busy&&!disabled&&onOpenDocument?.(opening)!==false)setOpening(null);},[opening,busy,disabled,onOpenDocument]);
  useEffect(()=>{
    const epoch=++generation.current;setLinks([]);setError('');setMessage('');setOpening(null);setLoading(!!caseId);
    if(caseId)api(caseId).then(rows=>{if(epoch===generation.current)setLinks(rows);}).catch(e=>{if(epoch===generation.current)setError(String(e));}).finally(()=>{if(epoch===generation.current)setLoading(false);});
    return()=>{generation.current++;};
  },[caseId]);
  function publish(rows:LinkedCoreDraft[]){setLinks(rows);onDraftsChanged?.(rows.flatMap(row=>row.draft?[row.draft]:[]));}
  async function perform(action:(id:string,version:number,allowDuplicateNumber:boolean)=>Promise<void>){
    if(!caseId||disabled||lock.current)return;
    lock.current=true;setBusy(true);onBusy(true);setError('');setMessage('');
    try{
      const version=await flush();
      if(!version)throw Error('กรุณาบันทึกข้อมูลหลักของงานก่อนสร้างร่าง');
      try{
        await action(caseId,version,false);
      }catch(firstErr){
        const errCode=(firstErr as Error&{code?:string})?.code;
        const firstMsg=firstErr instanceof Error?firstErr.message:String(firstErr);
        if(errCode==='DUPLICATE_NUMBER'||firstMsg.includes('ซ้ำกับ')||firstMsg.includes('เลขที่หนังสือซ้ำ')){
          const parts=firstMsg.split(/;\s*/).map(s=>s.trim()).filter(Boolean);
          const proceed=await appConfirm({
            title:'พบเลขที่หนังสือซ้ำในระบบ',
            description:'ระบบตรวจพบเลขที่หนังสือซ้ำตามจุดด้านล่าง คุณสามารถกลับไปแก้เลขที่ลายแทง หรือเลือก "ยืนยันสร้างต่อแม้เลขซ้ำ" ได้ทันที (ไม่ส่งผลกระทบต่อฐานข้อมูลหรือไฟล์เอกสาร)',
            warnings:parts.length?parts.map((p,idx)=>`${idx+1}. ${p}`):[firstMsg],
            variant:'warning',
            confirmLabel:'ยืนยันสร้างต่อแม้เลขซ้ำ',
            cancelLabel:'กลับไปแก้เลข',
          });
          if(!proceed){
            setError(firstMsg);
            return;
          }
          await action(caseId,version,true);
        }else{
          throw firstErr;
        }
      }
    }
    catch(e){
      const msg=e instanceof Error?e.message:String(e);
      setError(msg);
      const parts=msg.split(/;\s*/).map(s=>s.trim()).filter(Boolean);
      void appAlert({
        title:'ไม่สามารถสร้างหรือเปิดชุดร่างเอกสารได้',
        description:'ระบบพบปัญหาที่ต้องแก้ไขก่อนสร้างชุดร่างเอกสารดังนี้',
        warnings:parts.length?parts.map((p,idx)=>`${idx+1}. ${p}`):[msg],
        variant:'danger',
        confirmLabel:'รับทราบ',
      });
    }
    finally{lock.current=false;setBusy(false);onBusy(false);}
  }
  async function saveSet(){await perform(async(id,version,allowDuplicateNumber)=>{
    let rows=await api(id);const existing=rows.length>0;
    const editedRows=rows.filter(r=>r.editedInCore);
    const untouchedCount=rows.length-editedRows.length;
    let skipEditedInCore=false;
    if(existing){
      if(editedRows.length>0&&untouchedCount>0){
        const choice=await appChoice({
          title:`อัปเดตชุดร่างเอกสารทั้ง ${rows.length} ฉบับ`,
          description:`ตรวจพบ ${editedRows.length} ฉบับที่เคยแก้ไขไว้ในหน้าเขียนหนังสือ เลือกได้ว่าจะอัปเดตทั้งชุดให้ข้อมูลตรงกันเป็นเอกภาพ หรือข้ามฉบับที่แก้เองไว้`,
          warnings:[
            `ฉบับที่เคยแก้ในหน้าเขียน (${editedRows.length} ฉบับ): ${editedRows.map(r=>r.draft?.subject?.slice(0,36)||r.doc_id).join(', ')}`,
            'ลายเซ็นอิเล็กทรอนิกส์ กล่องข้อความ (Text Box) รูปภาพ และไฟล์แนบเดิมจะยังคงอยู่ครบถ้วนทุกฉบับ',
          ],
          variant:'warning',
          confirmLabel:`อัปเดตทั้งชุดครบ ${rows.length} ฉบับ`,
          secondaryLabel:`ข้ามฉบับที่แก้เอง (อัปเดต ${untouchedCount} ฉบับ)`,
          cancelLabel:'ยกเลิก',
        });
        if(choice==='cancel')return;
        skipEditedInCore=choice==='secondary';
      }else{
        const ok=await appConfirm({
          title:'ยืนยันการซิงก์เนื้อหาชุดร่างเอกสารใหม่',
          description:'ระบบจะอัปเดตหัวหนังสือ เนื้อหา รายการสินค้า และชื่อผู้ลงนามในชุดร่างเอกสารจัดซื้อจัดจ้างจากข้อมูลกลางล่าสุดของโครงการนี้',
          warnings:[
            editedRows.length>0
              ?`ทั้ง ${editedRows.length} ฉบับเคยถูกแก้ไขไว้ในหน้าเขียนแล้ว หากยืนยันจะเขียนทับด้วยข้อมูลจากฟอร์ม`
              :'ข้อความในหัวหนังสือหรือเนื้อหาที่คุณเคยแก้ไขเองใน Editor จะถูกเขียนทับด้วยข้อมูลกลางล่าสุด',
            'ลายเซ็นอิเล็กทรอนิกส์ กล่องข้อความ (Text Box) รูปภาพ และไฟล์แนบเดิมจะยังคงอยู่ครบถ้วน',
          ],
          variant:'warning',
          confirmLabel:'อัปเดตเนื้อหาชุดร่าง',
          cancelLabel:'ยกเลิก',
        });
        if(!ok)return;
      }
    }
    if(rows.length<15)rows=await api(id,{caseId:id,caseVersion:version,mode:'create',allowDuplicateNumber});
    if(existing)rows=await api(id,{caseId:id,caseVersion:version,mode:'sync',skipEditedInCore,allowDuplicateNumber,expectedVersions:Object.fromEntries(rows.filter(row=>row.draft).map(row=>[row.doc_id,row.draft!.version]))});
    publish(rows);setMessage(existing?(skipEditedInCore?`อัปเดตเฉพาะ ${untouchedCount} ฉบับที่ยังไม่แก้เองแล้ว (ปกป้อง ${editedRows.length} ฉบับที่แก้ในหน้าเขียนไว้ครบ)`:'อัปเดตเนื้อหาแล้ว โดยเก็บลายเซ็น Text Box รูปภาพ และไฟล์แนบเดิมไว้'):'เชื่อมร่างครบ 15 ฉบับแล้ว เปิดแก้ไขได้ในระบบร่างหนังสือ');
    const warnings=[...new Set(rows.flatMap(row=>row.localFileWarning?[row.localFileWarning]:[]))];
    if(warnings.length)setError('บันทึกฐานข้อมูลแล้ว แต่ทำสำเนาไฟล์ในเครื่องไม่ครบ: '+warnings.join('; '));
  });}
  async function open(docId:string){await perform(async(id,version,allowDuplicateNumber)=>{
    let rows=await api(id);
    // Opening creates missing links once and never implicitly Syncs edited Core content.
    if(!rows.some(row=>row.doc_id===docId))rows=await api(id,{caseId:id,caseVersion:version,mode:'create',allowDuplicateNumber});
    publish(rows);const draft=rows.find(row=>row.doc_id===docId)?.draft;
    if(!draft)throw Error('ร่างอยู่ในถังขยะ กรุณากู้คืนร่างเดิมก่อนเปิด');
    setOpening(draft);
  });}
  async function quickSyncAfterSave(caseVersion:number):Promise<{synced:boolean;updatedCount:number;skippedCount:number;error?:string}>{
    if(!caseId||lock.current)return {synced:false,updatedCount:0,skippedCount:0};
    lock.current=true;setBusy(true);onBusy(true);setError('');
    try{
      const rows=await api(caseId);
      if(!rows.length)return {synced:false,updatedCount:0,skippedCount:0};
      const editedCount=rows.filter(r=>r.editedInCore).length;
      const untouchedCount=rows.length-editedCount;
      if(untouchedCount===0)return {synced:false,updatedCount:0,skippedCount:editedCount};
      const nextRows=await api(caseId,{
        caseId,
        caseVersion,
        mode:'sync',
        skipEditedInCore:true,
        allowDuplicateNumber:true,
        expectedVersions:Object.fromEntries(rows.filter(row=>row.draft).map(row=>[row.doc_id,row.draft!.version])),
      });
      publish(nextRows);
      return {synced:true,updatedCount:untouchedCount,skippedCount:editedCount};
    }catch(e){
      return {synced:false,updatedCount:0,skippedCount:0,error:e instanceof Error?e.message:String(e)};
    }finally{
      lock.current=false;setBusy(false);onBusy(false);
    }
  }
  async function syncOne(docId:string){await perform(async(id,version,allowDuplicateNumber)=>{
    let rows=await api(id);
    const target=rows.find(r=>r.doc_id===docId);
    if(!target?.draft){
      rows=await api(id,{caseId:id,caseVersion:version,mode:'create',allowDuplicateNumber});
      publish(rows);setMessage(`สร้างร่างเอกสาร ${docId} แล้ว`);return;
    }
    if(target.editedInCore){
      const ok=await appConfirm({
        title:`อัปเดตเอกสาร ${docId} จากข้อมูลฟอร์มล่าสุด`,
        description:`เอกสาร ${docId} เคยถูกแก้ไขไว้ในหน้าเขียนหนังสือ หากยืนยัน ระบบจะอัปเดตเนื้อหาและตารางจากข้อมูลฟอร์มล่าสุดมาทับ`,
        warnings:['ลายเซ็นอิเล็กทรอนิกส์ กล่องข้อความ (Text Box) รูปภาพ และไฟล์แนบเดิมจะยังคงอยู่ครบถ้วน'],
        variant:'warning',
        confirmLabel:`อัปเดตเอกสาร ${docId}`,
        cancelLabel:'ยกเลิก',
      });
      if(!ok)return;
    }
    rows=await api(id,{caseId:id,caseVersion:version,mode:'sync',docIds:[docId],skipEditedInCore:false,allowDuplicateNumber,expectedVersions:Object.fromEntries(rows.filter(row=>row.draft).map(row=>[row.doc_id,row.draft!.version]))});
    publish(rows);setMessage(`อัปเดตเอกสาร ${docId} จากข้อมูลฟอร์มล่าสุดแล้ว`);
  });}
  async function reload(){if(!caseId||lock.current)return;const epoch=generation.current;setLoading(true);try{const rows=await api(caseId);if(epoch===generation.current){setLinks(rows);setError('');return rows;}}catch(e){if(epoch===generation.current)setError(String(e));}finally{if(epoch===generation.current)setLoading(false);}}
  useEffect(()=>{
    if(!caseId)return;
    const refresh=()=>{if(document.visibilityState==='visible')void reload();};
    const storage=(event:StorageEvent)=>{if(event.key===CORE_DRAFT_SAVED)refresh();};
    window.addEventListener('focus',refresh);window.addEventListener(CORE_DRAFT_SAVED,refresh);window.addEventListener('storage',storage);document.addEventListener('visibilitychange',refresh);
    return()=>{window.removeEventListener('focus',refresh);window.removeEventListener(CORE_DRAFT_SAVED,refresh);window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',refresh);};
  },[caseId]);
  return {links,busy,loading,error,message,saveSet,quickSyncAfterSave,syncOne,open,reload};
}
export type CoreDraftController=ReturnType<typeof useCoreDrafts>;
