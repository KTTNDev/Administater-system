'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight,Check,ChevronDown,Download,ExternalLink,FileCheck2,Layers,Maximize2,MoreHorizontal,Pencil,RefreshCw,SlidersHorizontal,Trash2,Upload,UserCheck} from 'lucide-react';
import dynamic from 'next/dynamic';
import {saveDocument} from '@/app/actions';
import type {Draft,SavedDraft} from '@/lib/document';
import type {ResolvedDocOpinionConfig} from '@/lib/procurement/core/mapper';
import type {ExternalFile} from '@/lib/procurement/workspace/model';
import {replaceTypoInDraft} from '@/lib/thai-spellcheck';
import {procurementFetch} from '@/lib/procurement/storage/client-request';
import {SpellcheckPopover,SpellcheckToolbarPill,addIgnoredSpellWord,loadIgnoredSpellWords,type ActiveTypoPopup} from '@/components/ui/SpellcheckControls';
const AttachmentPreview=dynamic(()=>import('@/components/attachment-editor').then(m=>m.AttachmentPreview));
export function CoreA4Preview({caseId,docId,docTitle,docIds,draft,editedInCore,loading,opinionConfig,onUpdateOpinions,signedFiles=[],uploadingSigned=false,onUploadSigned,onUpdateSigned,onDeleteSigned,formJumpTargets,onJumpForm,onSelectDoc,onJumpBinder,onReload,onCreate,onEdit,onSyncOne,onReplaceTypoInCase,onDownload,onOpenFullscreen}:{caseId:string;docId:string;docTitle?:string;docIds?:string[];draft?:SavedDraft|null;editedInCore?:boolean;loading:boolean;opinionConfig?:ResolvedDocOpinionConfig;onUpdateOpinions?:(next:ResolvedDocOpinionConfig)=>Promise<void>|void;signedFiles?:ExternalFile[];uploadingSigned?:boolean;onUploadSigned?:(files:File[])=>Promise<void>|void;onUpdateSigned?:(fileId:string,patch:Partial<Pick<ExternalFile,'label'|'includeInExport'>>)=>void;onDeleteSigned?:(fileId:string)=>void;formJumpTargets?:Array<{label:string;fieldPath:string}>;onJumpForm?:(fieldPath:string)=>void;onSelectDoc?:(id:string)=>void;onJumpBinder?:()=>void;onReload:()=>void;onCreate:()=>void;onEdit:()=>void;onSyncOne?:()=>void;onReplaceTypoInCase?:(wrong:string,replacement:string)=>Promise<boolean>;onDownload:(kind:'pdf'|'docx')=>void;onOpenFullscreen?:(mode:'single'|'all')=>void}){
 const frame=useRef<HTMLIFrameElement>(null),container=useRef<HTMLDivElement>(null);
 const [html,setHtml]=useState(''),[error,setError]=useState(''),[ready,setReady]=useState(false),[pages,setPages]=useState(0),[height,setHeight]=useState(1123),[width,setWidth]=useState(480),[fit,setFit]=useState(true),[showFitControls,setShowFitControls]=useState(false),[savingFit,setSavingFit]=useState(false);
 const [spellEnabled,setSpellEnabled]=useState(true),[typoCount,setTypoCount]=useState(0),[activeTypo,setActiveTypo]=useState<ActiveTypoPopup|null>(null),[ignoredWords,setIgnoredWords]=useState<string[]>(()=>loadIgnoredSpellWords());
 const scale=fit?Math.min(1,width/794):1;
 const scaleRef=useRef(scale);scaleRef.current=scale;
 async function handleReplaceTypo(wrong:string,replacement:string){
  if(!draft||savingFit)return;
  setSavingFit(true);setError('');setActiveTypo(null);
  try{
   if(onReplaceTypoInCase){
    const handledInCase=await onReplaceTypoInCase(wrong,replacement);
    if(handledInCase){onReload();return;}
   }
   const {id,version,createdAt,updatedAt,...rest}=draft;
   void createdAt;void updatedAt;
   const nextDraft=replaceTypoInDraft(rest,wrong,replacement);
   const res=await saveDocument(nextDraft,id,version);
   if(!res.ok)throw new Error(res.error||'บันทึกการแก้คำผิดไม่สำเร็จ');
   onReload();
  }catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{setSavingFit(false);}
 }
 function syncSpellConfig(nextEnabled:boolean,nextIgnored:string[]){
  frame.current?.contentWindow?.postMessage({type:'sarabun-spellcheck-config',enabled:nextEnabled,ignoredWords:nextIgnored},'*');
 }
 function handleIgnoreTypo(wrong:string){
  const next=addIgnoredSpellWord(wrong);
  setIgnoredWords(next);
  setActiveTypo(null);
  syncSpellConfig(spellEnabled,next);
 }
 const currentPreset=draft?.pageFit?.preset??'normal';
 async function applyPageFit(nextFit:Draft['pageFit']){
  if(!draft||savingFit)return;
  setSavingFit(true);setError('');
  try{
   const res=await procurementFetch('/api/procurement/core-drafts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'page-fit',caseId,docId,pageFit:nextFit})});
   if(!res.ok){const j=await res.json().catch(()=>({}));throw new Error(j.error||'บันทึกการจัดหน้าไม่สำเร็จ');}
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
  const message=(event:MessageEvent)=>{
   if(event.source!==frame.current?.contentWindow||event.data?.source!=='sarabun-preview')return;
   const data=event.data;
   if(data.type==='spellcheck-summary'){setTypoCount(Number(data.count)||0);return;}
   if(data.type==='typo-click'){
    const fRect=frame.current?.getBoundingClientRect();
    const s=scaleRef.current||1;
    const x=fRect?(fRect.left+((data.rect?.left??0)+(data.rect?.width??0)/2)*s):window.innerWidth/2;
    const y=fRect?(fRect.top+(data.rect?.bottom??0)*s):window.innerHeight/2;
    setActiveTypo({wrong:String(data.wrong||''),suggestions:Array.isArray(data.suggestions)?data.suggestions:[],reason:String(data.reason||''),x,y});
    return;
   }
   if(data.error||!Number.isFinite(data.height)||data.height<=0){setError('จัดหน้าร่างไม่สำเร็จ กรุณาเปิดตรวจในระบบร่างหนังสือ');return;}
   setPages(data.pages);setHeight(data.height);setReady(true);
   if(data.overflow||data.missingOverlayPages?.length)setError('มีข้อความหรือวัตถุเกินหน้า กรุณาเปิดแก้ไขร่างและตรวจตำแหน่งก่อนส่งออก');
   syncSpellConfig(spellEnabled,ignoredWords);
  };
  window.addEventListener('message',message);return()=>window.removeEventListener('message',message);
 },[spellEnabled,ignoredWords]);
 useEffect(()=>{if(!html||ready)return;const timer=setTimeout(()=>setError('ตัวอย่างยังจัดหน้าไม่เสร็จ กรุณาโหลดฉบับล่าสุดหรือตรวจในระบบร่างหนังสือ'),25000);return()=>clearTimeout(timer);},[html,ready]);
 useEffect(()=>{
  const panel=document.getElementById('pw-preview-panel');
  if(panel)panel.querySelectorAll('details[open]').forEach(el=>el.removeAttribute('open'));
 },[docId]);
 useEffect(()=>{
  const onDown=(e:MouseEvent)=>{
   const panel=document.getElementById('pw-preview-panel');
   if(!panel)return;
   panel.querySelectorAll('details[open]').forEach(el=>{if(!el.contains(e.target as Node))el.removeAttribute('open');});
  };
  document.addEventListener('mousedown',onDown);
  return()=>document.removeEventListener('mousedown',onDown);
 },[]);
 const list=docIds&&docIds.length?docIds:[],idx=list.indexOf(docId);
 const prevId=idx>0?list[idx-1]:undefined,nextId=idx>=0&&idx<list.length-1?list[idx+1]:undefined;
 const activeOpinionCount=opinionConfig&&opinionConfig.enabled?[opinionConfig.showDirector,opinionConfig.showClerk,opinionConfig.showMayor].filter(Boolean).length:0;
 const presetLabel=currentPreset==='compact'?'กระชับ':currentPreset==='fit1'?'ย่อ 1 หน้า':'มาตรฐาน';
 const popoverBoxStyle:React.CSSProperties={position:'absolute',top:'calc(100% + 6px)',left:0,zIndex:60,minWidth:210,background:'var(--t-surface,#FFFFFF)',border:'1px solid var(--t-border-strong,#CBD5E1)',borderRadius:10,boxShadow:'0 10px 28px rgba(15,23,42,0.14)',padding:8,display:'flex',flexDirection:'column',gap:6};
 return <section id="pw-preview-panel" className="pw-card pw-preview" aria-label="ตัวอย่างร่างฉบับจริง">
  {/* Row 1: Fixed navigation + primary actions (0px shift across Core/External docs) */}
  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,paddingBottom:7,borderBottom:'1px solid var(--t-border,#E2E8F0)'}}>
    <div style={{display:'inline-flex',alignItems:'center',gap:6,minWidth:0,flex:'1 1 auto'}}>
      {list.length>1&&onSelectDoc&&<div className="pw-preview-stepper" role="group" aria-label="เปลี่ยนฉบับตัวอย่าง" style={{flexShrink:0}}><button type="button" disabled={loading||!prevId} title={prevId?`ก่อนหน้า (${prevId==='OTHER'?'อื่นๆ':prevId})`:undefined} onClick={()=>prevId&&onSelectDoc(prevId)}>‹</button><button type="button" disabled={loading||!nextId} title={nextId?`ถัดไป (${nextId==='OTHER'?'อื่นๆ':nextId})`:undefined} onClick={()=>nextId&&onSelectDoc(nextId)}>›</button></div>}
      <span className="pw-binder-num" style={{flexShrink:0}}>{docId}</span>
      <strong title={docTitle?`เอกสาร ${docId} · ${docTitle}`:`เอกสาร ${docId}`} style={{fontSize:13,lineHeight:1.25,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis',minWidth:0}}>{docTitle||`เอกสาร ${docId}`}</strong>
    </div>
    <div style={{display:'inline-flex',alignItems:'center',gap:4,flexShrink:0}}>
      <button type="button" className="pw-primary" disabled={!draft||loading} onClick={onEdit} style={{display:'inline-flex',alignItems:'center',gap:4,padding:'4px 9px',fontSize:12}}><Pencil size={12} strokeWidth={1.85}/><span>แก้ไข</span></button>
      <details style={{position:'relative'}}>
        <summary aria-label="ดาวน์โหลดฉบับนี้" style={{listStyle:'none',display:'inline-flex',alignItems:'center',gap:4,padding:'4px 8px',fontSize:12,border:'1px solid var(--t-border-strong,#CBD5E1)',borderRadius:7,background:'var(--t-surface,#FFFFFF)',cursor:'pointer',fontWeight:600}}><Download size={12} strokeWidth={1.85}/><span>ส่งออก</span><ChevronDown size={11}/></summary>
        <div style={{...popoverBoxStyle,left:'auto',right:0,minWidth:156,padding:5,gap:2}}>
          <button type="button" disabled={!draft||loading} style={{justifyContent:'flex-start',border:'none',background:'transparent',textAlign:'left',padding:'6px 8px',fontSize:12}} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onDownload('pdf');}}>ดาวน์โหลด PDF</button>
          <button type="button" disabled={!draft||loading} style={{justifyContent:'flex-start',border:'none',background:'transparent',textAlign:'left',padding:'6px 8px',fontSize:12}} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onDownload('docx');}}>ดาวน์โหลด Word (.docx)</button>
        </div>
      </details>
      {onOpenFullscreen&&<button type="button" disabled={!draft||loading} onClick={()=>onOpenFullscreen('single')} title="เปิดดูเอกสารเต็มจอ" aria-label="เต็มจอ" style={{display:'inline-flex',alignItems:'center',padding:'5px 7px'}}><Maximize2 size={13} strokeWidth={1.75}/></button>}
      <details style={{position:'relative'}}>
        <summary aria-label="ตัวเลือกเพิ่มเติมของตัวอย่าง" title="เพิ่มเติม" style={{listStyle:'none',display:'inline-flex',alignItems:'center',padding:'5px 7px',border:'1px solid var(--t-border-strong,#CBD5E1)',borderRadius:7,background:'var(--t-surface,#FFFFFF)',cursor:'pointer'}}><MoreHorizontal size={13} strokeWidth={1.75}/></summary>
        <div style={{...popoverBoxStyle,left:'auto',right:0,minWidth:196,padding:5,gap:2}}>
          {onSyncOne&&<button type="button" disabled={!draft||loading} style={{display:'flex',alignItems:'center',gap:6,border:'none',background:'transparent',textAlign:'left',padding:'6px 8px',fontSize:12}} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onSyncOne();}}><RefreshCw size={12.5}/><span>อัปเดตฉบับนี้จากฟอร์ม</span></button>}
          <button type="button" disabled={loading} style={{display:'flex',alignItems:'center',gap:6,border:'none',background:'transparent',textAlign:'left',padding:'6px 8px',fontSize:12}} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onReload();}}><RefreshCw size={12.5}/><span>โหลดฉบับล่าสุด</span></button>
          <button type="button" style={{display:'flex',alignItems:'center',gap:6,border:'none',background:'transparent',textAlign:'left',padding:'6px 8px',fontSize:12}} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');setFit(!fit);}}><span>ซูม: {fit?'สลับเป็น 100%':'สลับเป็นพอดีจอ'}</span></button>
          {onOpenFullscreen&&<button type="button" disabled={loading} style={{display:'flex',alignItems:'center',gap:6,border:'none',background:'transparent',textAlign:'left',padding:'6px 8px',fontSize:12}} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onOpenFullscreen('all');}}><Layers size={12.5}/><span>ดูรวมทุกฉบับ</span></button>}
          {onJumpBinder&&<button type="button" style={{display:'flex',alignItems:'center',gap:6,border:'none',background:'transparent',textAlign:'left',padding:'6px 8px',fontSize:12}} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onJumpBinder();}}><span>เปิดการเรียงแฟ้ม</span></button>}
          {draft&&<div style={{fontSize:11,color:'var(--t-muted,#64748B)',padding:'4px 8px',borderTop:'1px solid var(--t-border,#E2E8F0)',marginTop:2}}>รุ่น {draft.version} · {editedInCore?'แก้แยกในหน้าเขียน':'ซิงค์อัตโนมัติ'}</div>}
        </div>
      </details>
    </div>
  </div>
  {/* Row 2: Calm 4-chip context bar with popovers */}
  {draft&&<div style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6}}>
    <div style={{display:'inline-flex',alignItems:'center',gap:5,flexWrap:'wrap'}}>
      {draft.type==='internal'&&opinionConfig&&onUpdateOpinions&&<details style={{position:'relative'}}>
        <summary
          aria-label="ตั้งค่าผู้ลงความเห็น"
          style={{
            listStyle:'none',display:'inline-flex',alignItems:'center',gap:4,fontSize:11.5,fontWeight:600,padding:'3px 9px',borderRadius:999,cursor:'pointer',
            border:opinionConfig.enabled?'1px solid #15803D':'1px solid var(--t-border-strong,#CBD5E1)',
            background:opinionConfig.enabled?'var(--t-accent-soft-bg,#ECFDF5)':'var(--t-surface,#FFFFFF)',
            color:opinionConfig.enabled?'#15803D':'var(--t-muted,#64748B)',
          }}
        >
          <UserCheck size={12} strokeWidth={1.85}/>
          <span>ผู้ลงความเห็น: {opinionConfig.enabled?`${activeOpinionCount} คน`:'ซ่อน'}</span>
          <ChevronDown size={11}/>
        </summary>
        <div style={popoverBoxStyle}>
          <button
            type="button"
            disabled={loading||savingFit}
            aria-pressed={opinionConfig.enabled}
            onClick={()=>void onUpdateOpinions({...opinionConfig,enabled:!opinionConfig.enabled})}
            style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'5px 8px',fontSize:12,fontWeight:600,borderRadius:7,border:'1px solid var(--t-border-strong,#CBD5E1)',background:opinionConfig.enabled?'var(--t-accent-soft-bg,#ECFDF5)':'var(--t-bg,#F8FAFC)',color:opinionConfig.enabled?'#15803D':'var(--t-ink,#1E293B)'}}
          >
            <span>แสดงช่องผู้ลงความเห็น</span>
            <span>{opinionConfig.enabled?'เปิดอยู่':'ปิดอยู่'}</span>
          </button>
          {opinionConfig.enabled&&<div style={{display:'flex',flexDirection:'column',gap:3,paddingTop:2}}>
            {([['showDirector','1. ผอ.กอง (หัวหน้าเจ้าหน้าที่)'],['showClerk','2. ปลัดเทศบาล'],['showMayor','3. นายกเทศมนตรี']] as const).map(([key,label])=>{
              const active=opinionConfig[key];
              return <button
                key={key}
                type="button"
                disabled={loading||savingFit}
                aria-pressed={active}
                onClick={()=>void onUpdateOpinions({...opinionConfig,[key]:!active})}
                style={{display:'flex',alignItems:'center',gap:6,padding:'4px 7px',fontSize:12,border:'none',borderRadius:6,background:active?'#EFF6FF':'transparent',color:active?'#05386B':'var(--t-muted,#64748B)',textAlign:'left'}}
              >
                <span style={{width:14,display:'inline-flex',justifyContent:'center'}}>{active&&<Check size={12} strokeWidth={2.2}/>}</span>
                <span>{label}</span>
              </button>;
            })}
          </div>}
        </div>
      </details>}

      <details style={{position:'relative'}}>
        <summary
          aria-label="ตั้งค่าการจัดหน้า"
          style={{listStyle:'none',display:'inline-flex',alignItems:'center',gap:4,fontSize:11.5,fontWeight:600,padding:'3px 9px',borderRadius:999,cursor:'pointer',border:'1px solid var(--t-border-strong,#CBD5E1)',background:'var(--t-surface,#FFFFFF)',color:'var(--t-ink,#1E293B)'}}
        >
          <SlidersHorizontal size={11.5} strokeWidth={1.75}/>
          <span>จัดหน้า: {presetLabel}</span>
          <ChevronDown size={11}/>
        </summary>
        <div style={{...popoverBoxStyle,minWidth:250}}>
          <div style={{display:'flex',gap:4}}>
            <button type="button" disabled={loading||savingFit} className={currentPreset==='normal'?'pw-primary':undefined} style={{flex:1,fontSize:11.5,padding:'4px 6px'}} onClick={()=>void applyPageFit(undefined)}>มาตรฐาน</button>
            <button type="button" disabled={loading||savingFit} className={currentPreset==='compact'?'pw-primary':undefined} style={{flex:1,fontSize:11.5,padding:'4px 6px'}} onClick={()=>void applyPageFit({preset:'compact',lineHeight:0.96,marginBottomMm:15,signSpaceLh:2.8,paragraphGapPt:4})}>กระชับ</button>
            <button type="button" disabled={loading||savingFit} className={currentPreset==='fit1'?'pw-primary':undefined} style={{flex:1,fontSize:11.5,padding:'4px 6px'}} onClick={()=>void applyPageFit({preset:'fit1',lineHeight:0.93,marginBottomMm:10,signSpaceLh:2.0,paragraphGapPt:2})}>ย่อ 1 หน้า</button>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6,paddingTop:4,borderTop:'1px solid var(--t-border,#E2E8F0)'}}>
            <label className="pw-field" style={{fontSize:11}}>ขอบล่าง (มม.)<input type="number" min={10} max={25} step={1} disabled={savingFit} value={draft.pageFit?.marginBottomMm??(currentPreset==='compact'?15:currentPreset==='fit1'?10:20)} onChange={e=>{const v=Number(e.target.value);if(Number.isFinite(v)&&v>=10&&v<=25)void applyPageFit({preset:currentPreset,...draft.pageFit,marginBottomMm:v});}}/></label>
            <label className="pw-field" style={{fontSize:11}}>ระยะบรรทัด<input type="number" min={0.88} max={1.25} step={0.02} disabled={savingFit} value={draft.pageFit?.lineHeight??(currentPreset==='compact'?0.96:currentPreset==='fit1'?0.93:1)} onChange={e=>{const v=Number(e.target.value);if(Number.isFinite(v)&&v>=0.88&&v<=1.25)void applyPageFit({preset:currentPreset,...draft.pageFit,lineHeight:v});}}/></label>
            <label className="pw-field" style={{fontSize:11}}>ช่องเซ็น (บรรทัด)<input type="number" min={1.5} max={4.5} step={0.2} disabled={savingFit} value={draft.pageFit?.signSpaceLh??(currentPreset==='compact'?2.8:currentPreset==='fit1'?2.0:4)} onChange={e=>{const v=Number(e.target.value);if(Number.isFinite(v)&&v>=1.5&&v<=4.5)void applyPageFit({preset:currentPreset,...draft.pageFit,signSpaceLh:v});}}/></label>
            <label className="pw-field" style={{fontSize:11}}>ระยะหัวข้อ (pt)<input type="number" min={0} max={6} step={1} disabled={savingFit} value={draft.pageFit?.paragraphGapPt??(currentPreset==='compact'?4:currentPreset==='fit1'?2:6)} onChange={e=>{const v=Number(e.target.value);if(Number.isFinite(v)&&v>=0&&v<=6)void applyPageFit({preset:currentPreset,...draft.pageFit,paragraphGapPt:v});}}/></label>
          </div>
          <small style={{fontSize:10.5,color:'var(--t-muted,#64748B)'}}>คงขนาดอักษร 16 pt และขอบบน-ซ้าย-ขวาตามระเบียบ</small>
        </div>
      </details>

      <SpellcheckToolbarPill
        enabled={spellEnabled}
        count={typoCount}
        busy={loading||savingFit}
        onToggleEnabled={()=>{
          const next=!spellEnabled;
          setSpellEnabled(next);
          setActiveTypo(null);
          syncSpellConfig(next,ignoredWords);
        }}
      />

      {editedInCore&&onSyncOne&&(
        <button
          type="button"
          disabled={loading||savingFit}
          onClick={onSyncOne}
          title="ฉบับนี้เคยถูกแก้แยกไว้ จึงไม่ถูกเขียนทับอัตโนมัติตอนบันทึกฟอร์ม · คลิกเพื่อดึงข้อมูลล่าสุดจากฟอร์มมาอัปเดต"
          style={{
            display:'inline-flex',alignItems:'center',gap:4,fontSize:11.5,fontWeight:600,padding:'3px 9px',borderRadius:999,
            border:'1px solid #F59E0B',background:'#FEF3C7',color:'#92400E',cursor:'pointer',
          }}
        >
          <RefreshCw size={11.5} strokeWidth={2}/>
          <span>อัปเดตจากฟอร์ม</span>
        </button>
      )}

      {onUploadSigned&&<details style={{position:'relative'}}>
        <summary
          aria-label={`แนบไฟล์สแกนฉบับลงนามแล้วของเอกสาร ${docId}`}
          style={{
            listStyle:'none',display:'inline-flex',alignItems:'center',gap:4,fontSize:11.5,fontWeight:600,padding:'3px 9px',borderRadius:999,cursor:'pointer',fontVariantNumeric:'tabular-nums',
            border:signedFiles.length>0?'1px solid #15803D':'1px solid var(--t-border-strong,#CBD5E1)',
            background:signedFiles.length>0?'var(--t-accent-soft-bg,#ECFDF5)':'var(--t-surface,#FFFFFF)',
            color:signedFiles.length>0?'#15803D':'var(--t-ink,#1E293B)',
          }}
        >
          <FileCheck2 size={12} strokeWidth={1.85}/>
          <span>{uploadingSigned?'กำลังอัปโหลด…':signedFiles.length>0?`ฉบับเซ็นแล้ว (${signedFiles.length})`:'แนบฉบับเซ็น'}</span>
          <ChevronDown size={11}/>
        </summary>
        <div style={{...popoverBoxStyle,minWidth:280,maxWidth:340}}>
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6}}>
            <strong style={{fontSize:12}}>ไฟล์สแกนฉบับลงนามแล้ว · เอกสาร {docId}</strong>
            <span style={{fontSize:11,color:'var(--t-muted,#64748B)',fontVariantNumeric:'tabular-nums'}}>{signedFiles.length} ไฟล์</span>
          </div>
          <label
            style={{
              display:'flex',alignItems:'center',justifyContent:'center',gap:6,padding:'7px 10px',borderRadius:8,
              border:'1px dashed #087c68',background:'#f4faf6',color:'#065f46',fontSize:12,fontWeight:600,cursor:uploadingSigned?'wait':'pointer',
            }}
          >
            <Upload size={13} strokeWidth={1.85}/>
            <span>{uploadingSigned?'กำลังจัดเก็บไฟล์สแกน…':'อัปโหลด PDF / รูปสแกนฉบับลงนาม'}</span>
            <input
              type="file"
              multiple
              accept="application/pdf,image/jpeg,image/png,image/webp"
              disabled={loading||uploadingSigned}
              style={{display:'none'}}
              onChange={e=>{
                const picked=Array.from(e.currentTarget.files||[]);
                e.currentTarget.value='';
                if(picked.length)void onUploadSigned(picked);
              }}
            />
          </label>
          {signedFiles.length===0?(
            <small style={{fontSize:11,color:'var(--t-muted,#64748B)',lineHeight:1.45}}>
              เก็บไฟล์สแกนหลังเสนอเซ็นแยกตามเลขหัวข้อ ({docId}) เพื่อค้นย้อนหลังหรือรวมชุดส่งออกได้ทันที
            </small>
          ):(
            <div style={{display:'flex',flexDirection:'column',gap:5,maxHeight:200,overflowY:'auto'}}>
              {signedFiles.map(file=>(
                <div key={file.id} style={{display:'flex',flexDirection:'column',gap:4,padding:'6px 8px',borderRadius:7,border:'1px solid var(--t-border,#E2E8F0)',background:'var(--t-bg,#F8FAFC)'}}>
                  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6}}>
                    <a
                      href={`/api/attachments/${file.id}`}
                      target="_blank"
                      rel="noreferrer"
                      title={file.originalName||file.name}
                      style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:12,fontWeight:600,color:'#05386B',minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',textDecoration:'none'}}
                    >
                      <span style={{overflow:'hidden',textOverflow:'ellipsis'}}>{file.label||file.originalName||file.name}</span>
                      <ExternalLink size={11} style={{flexShrink:0}}/>
                    </a>
                    {onDeleteSigned&&(
                      <button
                        type="button"
                        aria-label={`ลบไฟล์ ${file.name}`}
                        title="ลบไฟล์สแกนนี้"
                        onClick={()=>onDeleteSigned(file.id)}
                        style={{border:'none',background:'transparent',color:'#B91C1C',padding:3,minHeight:0,cursor:'pointer',display:'inline-flex'}}
                      >
                        <Trash2 size={12.5} strokeWidth={1.75}/>
                      </button>
                    )}
                  </div>
                  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6,fontSize:11,color:'var(--t-muted,#64748B)'}}>
                    <span style={{fontVariantNumeric:'tabular-nums'}}>{file.pages} หน้า</span>
                    {onUpdateSigned&&(
                      <label style={{display:'inline-flex',alignItems:'center',gap:4,cursor:'pointer',fontSize:11}}>
                        <input
                          type="checkbox"
                          checked={file.includeInExport}
                          onChange={e=>onUpdateSigned(file.id,{includeInExport:e.target.checked})}
                          style={{width:13,height:13,minHeight:0,margin:0}}
                        />
                        <span>รวมใน PDF ส่งออก</span>
                      </label>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </details>}
    </div>

    {formJumpTargets&&formJumpTargets.length>0&&onJumpForm&&<details style={{position:'relative'}}>
      <summary
        aria-label="ไปที่ช่องกรอกของฉบับนี้"
        style={{listStyle:'none',display:'inline-flex',alignItems:'center',gap:3,fontSize:11.5,fontWeight:600,padding:'3px 9px',borderRadius:999,cursor:'pointer',border:'1px solid var(--t-border-strong,#CBD5E1)',background:'var(--t-surface,#FFFFFF)',color:'var(--t-accent-strong,#05386B)'}}
      >
        <span>ไปที่ฟอร์ม</span>
        <ChevronDown size={11}/>
      </summary>
      <div style={{...popoverBoxStyle,left:'auto',right:0,minWidth:176,padding:5,gap:2}}>
        {formJumpTargets.map(target=><button
          key={target.fieldPath}
          type="button"
          style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6,border:'none',background:'transparent',textAlign:'left',padding:'6px 8px',fontSize:12,color:'var(--t-accent-strong,#05386B)'}}
          onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onJumpForm(target.fieldPath);}}
        >
          <span>{target.label}</span>
          <ArrowUpRight size={12} strokeWidth={1.85}/>
        </button>)}
      </div>
    </details>}
  </div>}
  <div className="pw-preview-canvas" ref={container}>{!draft?<div><p>{loading?'กำลังเปิดร่างฉบับจริง…':'ยังไม่มีร่างฉบับนี้ กรุณาสร้างชุดร่างก่อนดูตัวอย่าง'}</p>{!loading&&<button type="button" className="pw-primary" onClick={onCreate}>สร้างชุดร่างเพื่อดูตัวอย่าง</button>}</div>:<>{error&&<p className="pw-error" role="alert">{error}</p>}{!ready&&!error&&<p role="status">กำลังจัดหน้าจากร่างที่บันทึก…</p>}{html&&<div style={{width:Math.floor(794*scale),height:Math.ceil(height*scale),margin:'0 auto',overflow:'hidden'}}><iframe ref={frame} title={`ตัวอย่างเอกสาร ${docId}`} sandbox="allow-scripts allow-modals" srcDoc={html} style={{width:794,height,transform:`scale(${scale})`,transformOrigin:'top left'}}/></div>}<AttachmentPreview files={draft.attachmentFiles}/></>}</div>
  <small>TH Sarabun IT๙ · A4 · ตัวอย่าง {pages||'—'} หน้า{draft?.attachmentFiles.length?` · แนบ ${draft.attachmentFiles.reduce((n,a)=>n+a.pages,0)} หน้า`:''} · ใช้ฉบับเดียวกันสำหรับ Preview / PDF / Word</small>
  <SpellcheckPopover
   typo={activeTypo}
   busy={savingFit}
   onReplace={(wrong,replacement)=>void handleReplaceTypo(wrong,replacement)}
   onIgnore={handleIgnoreTypo}
   onClose={()=>setActiveTypo(null)}
  />
 </section>;
}
