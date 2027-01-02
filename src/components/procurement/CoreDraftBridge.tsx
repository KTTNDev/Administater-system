'use client';
import type {CoreDraftController} from './hooks/useCoreDrafts';

export function CoreDraftBridge({controller:c,disabled,onRequestCreate}:{controller:CoreDraftController;disabled:boolean;onRequestCreate?:()=>void}){
  const busy=disabled||c.busy||c.loading;
  const needsCreation=c.links.length===0&&!c.loading;
  const hasBanner=needsCreation||c.busy||c.loading||Boolean(c.error)||Boolean(c.message);
  if(!hasBanner)return null;
  return (
    <section className="pw-card pw-bridge" aria-label="สถานะชุดร่างเอกสาร" style={{padding:'8px 12px'}}>
      {needsCreation&&(
        <div className="pw-row pw-bridge-bar">
          <button type="button" className="pw-primary" disabled={busy} onClick={()=>{if(onRequestCreate)onRequestCreate();else void c.saveSet();}}>สร้างชุดร่างเอกสาร (15 ฉบับ)</button>
          <span className="pw-bridge-count" style={{fontSize:12.5,color:'var(--t-muted,#64748B)'}}>ยังไม่ได้สร้างชุดร่างเอกสารสำหรับงานนี้</span>
        </div>
      )}
      {(c.busy||c.loading)&&<p className="pw-bridge-status" role="status">{c.busy?'กำลังเตรียมชุดร่างเอกสาร…':'กำลังโหลดชุดร่างเอกสาร…'}</p>}
      {c.error&&<p role="alert" className="pw-error pw-bridge-status">{c.error}</p>}
      {c.message&&<p className="pw-bridge-status pw-info" role="status">{c.message}</p>}
    </section>
  );
}
