'use client';
import {useEffect,useRef,useState} from 'react';
import {Layers,Maximize2,SlidersHorizontal} from 'lucide-react';
import dynamic from 'next/dynamic';
import {saveDocument} from '@/app/actions';
import type {Draft,SavedDraft} from '@/lib/document';
import {procurementFetch} from '@/lib/procurement/storage/client-request';
const AttachmentPreview=dynamic(()=>import('@/components/attachment-editor').then(m=>m.AttachmentPreview));
export function CoreA4Preview({caseId,docId,docTitle,docIds,draft,loading,onSelectDoc,onJumpBinder,onReload,onCreate,onEdit,onSyncOne,onDownload,onOpenFullscreen}:{caseId:string;docId:string;docTitle?:string;docIds?:string[];draft?:SavedDraft|null;loading:boolean;onSelectDoc?:(id:string)=>void;onJumpBinder?:()=>void;onReload:()=>void;onCreate:()=>void;onEdit:()=>void;onSyncOne?:()=>void;onDownload:(kind:'pdf'|'docx')=>void;onOpenFullscreen?:(mode:'single'|'all')=>void}){
 const frame=useRef<HTMLIFrameElement>(null),container=useRef<HTMLDivElement>(null);
 const [html,setHtml]=useState(''),[error,setError]=useState(''),[ready,setReady]=useState(false),[pages,setPages]=useState(0),[height,setHeight]=useState(1123),[width,setWidth]=useState(480),[fit,setFit]=useState(true),[showFitControls,setShowFitControls]=useState(false),[savingFit,setSavingFit]=useState(false);
 const currentPreset=draft?.pageFit?.preset??'normal';
 async function applyPageFit(nextFit:Draft['pageFit']){
  if(!draft||savingFit)return;
  setSavingFit(true);setError('');
  try{
   const {id,version,createdAt,updatedAt,...rest}=draft;
   void createdAt;void updatedAt;
   const res=await saveDocument({...rest,pageFit:nextFit},id,version);
   if(!res.ok)throw new Error(res.error||'บันทึกการจัดหน้าไม่สำเร็จ');
   onReload();
  }catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{setSavingFit(false);}
 }
 useEffect(()=>{const el=container.current;if(!el)return;const observer=new ResizeObserver(([entry])=>setWidth(entry.contentRect.width));observer.observe(el);return()=>observer.disconnect();},[]);
 useEffect(()=>{
  setHtml('');setReady(false);setError('');setPages(0);setHeight(1123);if(!draft)return;
  const controller=new AbortController();
  procurementFetch('/api/procurement/preview-html',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({caseId,docId,expectedVersions:{[docId]:draft.version}})}).then(async response=>{
   if(!response.ok){const data=await response.json();throw Error(data.error||data.issues?.map((i:{messageTh:string})=>i.messageTh).join('; ')||'เปิดร่างฉบับจริงไม่สำเร็จ');}
   const result=await response.text();if(!controller.signal.aborted)setHtml(result);
  }).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:String(e));});
  return()=>controller.abort();
 },[caseId,docId,draft]);
 useEffect(()=>{
  const message=(event:MessageEvent)=>{if(event.source!==frame.current?.contentWindow||event.data?.source!=='sarabun-preview')return;const data=event.data;if(data.error||!Number.isFinite(data.height)||data.height<=0){setError('จัดหน้าร่างไม่สำเร็จ กรุณาเปิดตรวจในระบบร่างหนังสือ');return;}setPages(data.pages);setHeight(data.height);setReady(true);if(data.overflow||data.missingOverlayPages?.length)setError('มีข้อความหรือวัตถุเกินหน้า กรุณาเปิดแก้ไขร่างและตรวจตำแหน่งก่อนส่งออก');};
  window.addEventListener('message',message);return()=>window.removeEventListener('message',message);
 },[]);
 useEffect(()=>{if(!html||ready)return;const timer=setTimeout(()=>setError('ตัวอย่างยังจัดหน้าไม่เสร็จ กรุณาโหลดฉบับล่าสุดหรือตรวจในระบบร่างหนังสือ'),25000);return()=>clearTimeout(timer);},[html,ready]);
 const scale=fit?Math.min(1,width/794):1;
 const list=docIds&&docIds.length?docIds:[],idx=list.indexOf(docId);
 const prevId=idx>0?list[idx-1]:undefined,nextId=idx>=0&&idx<list.length-1?list[idx+1]:undefined;
 return <section id="pw-preview-panel" className="pw-card pw-preview" aria-label="ตัวอย่างร่างฉบับจริง">
  <div className="pw-preview-head">
    <div className="pw-preview-title">
      <span className="pw-binder-num">{docId}</span>
      <div>
        <strong>ตัวอย่าง A4 · เอกสาร {docId}</strong>
        {docTitle&&<small className="pw-muted">{docTitle}</small>}
      </div>
    </div>
    <div className="pw-row">
      {list.length>1&&onSelectDoc&&<div className="pw-preview-stepper" role="group" aria-label="เปลี่ยนฉบับตัวอย่าง"><button type="button" disabled={loading||!prevId} title={prevId?`ก่อนหน้า (${prevId==='OTHER'?'อื่นๆ':prevId})`:undefined} onClick={()=>prevId&&onSelectDoc(prevId)}>‹ ก่อนหน้า</button><button type="button" disabled={loading||!nextId} title={nextId?`ถัดไป (${nextId==='OTHER'?'อื่นๆ':nextId})`:undefined} onClick={()=>nextId&&onSelectDoc(nextId)}>ถัดไป ›</button></div>}
      {onJumpBinder&&<button type="button" onClick={onJumpBinder}>↑ การเรียงแฟ้ม</button>}
      <button type="button" onClick={onReload} disabled={loading}>โหลดฉบับล่าสุด</button>
      <button type="button" onClick={()=>setFit(!fit)}>{fit?'100%':'พอดีจอ'}</button>
      {onOpenFullscreen&&<button type="button" disabled={!draft||loading} onClick={()=>onOpenFullscreen('single')} title="เปิดดูเอกสารเต็มจอ" style={{display:'inline-flex',alignItems:'center',gap:4}}><Maximize2 size={13} strokeWidth={1.75}/>เต็มจอ</button>}
      {onOpenFullscreen&&<button type="button" disabled={loading} onClick={()=>onOpenFullscreen('all')} title="ดูภาพรวมเอกสารทุกฉบับในหน้าเดียว" style={{display:'inline-flex',alignItems:'center',gap:4}}><Layers size={13} strokeWidth={1.75}/>รวมทุกฉบับ</button>}
    </div>
  </div>
  <p className="pw-hint">ฉบับที่บันทึกในระบบร่างหนังสือ{draft?` · รุ่น ${draft.version}`:''} · การเปลี่ยนข้อมูลกลางจะไม่ทับฉบับนี้จนกว่าจะสั่งอัปเดตชุดร่าง</p>
  <div className="pw-row"><button type="button" className="pw-primary" disabled={!draft||loading} onClick={onEdit}>แก้ไขฉบับนี้</button>{onSyncOne&&<button type="button" disabled={!draft||loading} onClick={onSyncOne} title="อัปเดตเฉพาะฉบับนี้จากข้อมูลในฟอร์มล่าสุด">อัปเดตฉบับนี้จากฟอร์ม</button>}<button type="button" disabled={!draft||loading} onClick={()=>onDownload('pdf')}>โหลดฉบับนี้ PDF</button><button type="button" disabled={!draft||loading} onClick={()=>onDownload('docx')}>โหลดฉบับนี้ Word</button></div>
  {draft&&<div style={{display:'flex',flexDirection:'column',gap:6,padding:'7px 10px',borderRadius:8,border:'1px solid var(--t-border)',background:'var(--t-bg)'}}>
   <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6}}>
    <div style={{display:'inline-flex',alignItems:'center',gap:4,flexWrap:'wrap'}}>
     <span style={{fontSize:12,fontWeight:600,color:'var(--t-text-muted)',marginRight:2}}>จัดหน้า:</span>
     <button type="button" disabled={loading||savingFit} className={currentPreset==='normal'?'pw-primary':undefined} style={{fontSize:12,padding:'3px 8px'}} onClick={()=>void applyPageFit(undefined)}>มาตรฐาน</button>
     <button type="button" disabled={loading||savingFit} className={currentPreset==='compact'?'pw-primary':undefined} style={{fontSize:12,padding:'3px 8px'}} onClick={()=>void applyPageFit({preset:'compact',lineHeight:0.96,marginBottomMm:15,signSpaceLh:2.8,paragraphGapPt:4})}>กระชับ</button>
     <button type="button" disabled={loading||savingFit} className={currentPreset==='fit1'?'pw-primary':undefined} style={{fontSize:12,padding:'3px 8px'}} onClick={()=>void applyPageFit({preset:'fit1',lineHeight:0.93,marginBottomMm:10,signSpaceLh:2.0,paragraphGapPt:2})}>ย่อลง 1 หน้า</button>
    </div>
    <button type="button" disabled={loading||savingFit} onClick={()=>setShowFitControls(v=>!v)} style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:12,padding:'3px 8px'}}>
     <SlidersHorizontal size={12} strokeWidth={1.75}/> {showFitControls?'ซ่อนตัวปรับ':'ปรับละเอียด'}
    </button>
   </div>
   {showFitControls&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(108px,1fr))',gap:6,paddingTop:4,borderTop:'1px solid var(--t-border)'}}>
    <label className="pw-field" style={{fontSize:11.5}}>ขอบล่าง (มม.)<input type="number" min={10} max={25} step={1} disabled={savingFit} value={draft.pageFit?.marginBottomMm??(currentPreset==='compact'?15:currentPreset==='fit1'?10:20)} onChange={e=>{const v=Number(e.target.value);if(Number.isFinite(v)&&v>=10&&v<=25)void applyPageFit({preset:currentPreset,...draft.pageFit,marginBottomMm:v});}}/></label>
    <label className="pw-field" style={{fontSize:11.5}}>ระยะบรรทัด<input type="number" min={0.88} max={1.25} step={0.02} disabled={savingFit} value={draft.pageFit?.lineHeight??(currentPreset==='compact'?0.96:currentPreset==='fit1'?0.93:1)} onChange={e=>{const v=Number(e.target.value);if(Number.isFinite(v)&&v>=0.88&&v<=1.25)void applyPageFit({preset:currentPreset,...draft.pageFit,lineHeight:v});}}/></label>
    <label className="pw-field" style={{fontSize:11.5}}>ช่องเซ็น (บรรทัด)<input type="number" min={1.5} max={4.5} step={0.2} disabled={savingFit} value={draft.pageFit?.signSpaceLh??(currentPreset==='compact'?2.8:currentPreset==='fit1'?2.0:4)} onChange={e=>{const v=Number(e.target.value);if(Number.isFinite(v)&&v>=1.5&&v<=4.5)void applyPageFit({preset:currentPreset,...draft.pageFit,signSpaceLh:v});}}/></label>
    <label className="pw-field" style={{fontSize:11.5}}>ระยะหัวข้อ (pt)<input type="number" min={0} max={6} step={1} disabled={savingFit} value={draft.pageFit?.paragraphGapPt??(currentPreset==='compact'?4:currentPreset==='fit1'?2:6)} onChange={e=>{const v=Number(e.target.value);if(Number.isFinite(v)&&v>=0&&v<=6)void applyPageFit({preset:currentPreset,...draft.pageFit,paragraphGapPt:v});}}/></label>
    <small style={{gridColumn:'1 / -1',fontSize:11,color:'var(--t-text-muted)'}}>คงขนาดอักษร 16 pt · กั้นหน้า 3 ซม. · กั้นหลัง 2 ซม. · ขอบบนตามระเบียบงานสารบรรณ</small>
   </div>}
  </div>}
  <div className="pw-preview-canvas" ref={container}>{!draft?<div><p>{loading?'กำลังเปิดร่างฉบับจริง…':'ยังไม่มีร่างฉบับนี้ กรุณาสร้างชุดร่างก่อนดูตัวอย่าง'}</p>{!loading&&<button type="button" className="pw-primary" onClick={onCreate}>สร้างชุดร่างเพื่อดูตัวอย่าง</button>}</div>:<>{error&&<p className="pw-error" role="alert">{error}</p>}{!ready&&!error&&<p role="status">กำลังจัดหน้าจากร่างที่บันทึก…</p>}{html&&<div style={{width:Math.floor(794*scale),height:Math.ceil(height*scale),margin:'0 auto',overflow:'hidden'}}><iframe ref={frame} title={`ตัวอย่างเอกสาร ${docId}`} sandbox="allow-scripts allow-modals" srcDoc={html} style={{width:794,height,transform:`scale(${scale})`,transformOrigin:'top left'}}/></div>}<AttachmentPreview files={draft.attachmentFiles}/></>}</div>
  <small>TH Sarabun IT๙ · A4 · ตัวอย่าง {pages||'—'} หน้า{draft?.attachmentFiles.length?` · แนบ ${draft.attachmentFiles.reduce((n,a)=>n+a.pages,0)} หน้า`:''} · ใช้ฉบับเดียวกันสำหรับ Preview / PDF / Word</small>
 </section>;
}
