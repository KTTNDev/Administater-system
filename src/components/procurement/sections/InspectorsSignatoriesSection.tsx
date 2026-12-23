import {Plus, ShieldAlert, Trash2, UserCheck, Users} from 'lucide-react';
import {formatMayorTitle} from '@/lib/mayor-title';
import {ACTING_LINE_OPTIONS, DEFAULT_ACTING_LINE, formatPersonPosition} from '@/lib/official-position';
import {SIGNATORIES} from '@/lib/procurement/workspace/model';
import {QuickSaveCatalogButton} from '@/components/shared/FormCatalogControls';
import {Check,Field,formAmounts,type EditorProps} from '../fields';

export function InspectorsSignatoriesSection({
  record,
  master,
  update,
  onQuickSavePerson,
}: EditorProps & {
  onQuickSavePerson?: (person: {fullName: string; position: string; actingLine?: string; actingTarget?: string}) => Promise<void> | void;
}){
  const d=record.caseInput,grandTotal=formAmounts(d.items,d.vendor.isVatRegistered).grandTotal,locked=grandTotal>100000,over5000=grandTotal>5000;
  const doc2Fmt=d.docs.doc2_assignSpec.docFormat??'MEMO';
  const setDoc2Fmt=(nextFmt:'MEMO'|'ORDER')=>update(n=>{
    n.caseInput.docs.doc2_assignSpec.docFormat=nextFmt;
    if(nextFmt==='ORDER'&&!n.caseInput.docs.doc2_assignSpec.yearBE){
      const dt=n.caseInput.docs.doc2_assignSpec.date;
      n.caseInput.docs.doc2_assignSpec.yearBE=dt?Number(dt.slice(0,4))+543:n.caseInput.budgetLine.fiscalYearBE;
    }
  });
  const setMode=(committee:boolean)=>update(n=>{
    n.caseInput.inspectorMode=committee?'COMMITTEE_3':'SINGLE';
    n.caseInput.inspectors=Array.from({length:committee?3:1},(_,i)=>({...n.caseInput.inspectors[i]??{fullName:'',position:''},role:committee?(i===0?'CHAIRPERSON':'MEMBER'):'INSPECTOR'}));
  });

  const specList = d.specAssignees ?? [];
  const specMode: 'DEFAULT' | 'SINGLE' | 'COMMITTEE' =
    specList.length === 0 ? 'DEFAULT' : specList.length === 1 ? 'SINGLE' : 'COMMITTEE';
  const setSpecMode = (mode: 'DEFAULT' | 'SINGLE' | 'COMMITTEE') =>
    update(n => {
      if (mode === 'DEFAULT') {
        n.caseInput.specAssignees = undefined;
        return;
      }
      const prev = n.caseInput.specAssignees ?? [];
      if (mode === 'SINGLE') {
        const first = prev[0] ?? {
          personId: n.caseInput.signatories.procurementOfficer.id,
          fullName: n.caseInput.signatories.procurementOfficer.fullName,
          position: n.caseInput.signatories.procurementOfficer.position,
          role: 'INSPECTOR' as const,
        };
        n.caseInput.specAssignees = [{...first, role: 'INSPECTOR'}];
      } else {
        const count = Math.max(3, prev.length);
        n.caseInput.specAssignees = Array.from({length: count}, (_, i) => ({
          ...(prev[i] ?? {fullName: '', position: ''}),
          role: i === 0 ? 'CHAIRPERSON' : 'MEMBER',
        }));
      }
    });
  const addSpecMember = () =>
    update(n => {
      const prev = n.caseInput.specAssignees ?? [];
      if (prev.length >= 15) return;
      n.caseInput.specAssignees = [...prev, {fullName: '', position: '', role: 'MEMBER'}];
    });
  const removeSpecMember = (index: number) =>
    update(n => {
      const prev = n.caseInput.specAssignees ?? [];
      if (prev.length <= 3) return;
      const next = prev.filter((_, idx) => idx !== index);
      n.caseInput.specAssignees = next.map((m, i) => ({
        ...m,
        role: i === 0 ? 'CHAIRPERSON' : 'MEMBER',
      }));
    });

  return (
    <section className="pw-card" id="pw-section-people">
      <h2>3 · ผู้ตรวจรับและผู้ลงนาม</h2>

      <fieldset>
        <legend>ผู้กำหนดรายละเอียดคุณลักษณะเฉพาะ / TOR (เอกสารข้อ 2, 3 และ 4.1)</legend>
        <div className="pw-grid">
          <label className="pw-field">
            รูปแบบเอกสารข้อ 2 (มอบหมายกำหนดคุณลักษณะ)
            <select
              aria-label="รูปแบบเอกสารข้อ 2 ในส่วนผู้กำหนดคุณลักษณะ"
              value={locked ? 'ORDER' : doc2Fmt}
              disabled={locked}
              onChange={e => setDoc2Fmt(e.target.value === 'ORDER' ? 'ORDER' : 'MEMO')}
            >
              <option value="MEMO">บันทึกข้อความ (เลขบันทึกภายใน)</option>
              <option value="ORDER">คำสั่งเทศบาล (เลขคำสั่ง)</option>
            </select>
          </label>
          <label className="pw-field">
            ผู้รับผิดชอบกำหนดคุณลักษณะเฉพาะ (TOR)
            <select
              id="pw-specMode"
              aria-label="รูปแบบผู้กำหนดคุณลักษณะเฉพาะ"
              value={locked ? 'COMMITTEE' : specMode}
              disabled={locked}
              onChange={e => setSpecMode(e.target.value as 'DEFAULT' | 'SINGLE' | 'COMMITTEE')}
            >
              <option value="DEFAULT">ใช้เจ้าหน้าที่พัสดุ (ผู้เสนอ) ตามค่าเริ่มต้น</option>
              <option value="SINGLE">กำหนดเจ้าหน้าที่ผู้รับผิดชอบ 1 คน</option>
              <option value="COMMITTEE">แต่งตั้งคณะกรรมการกำหนดคุณลักษณะ (3 คนขึ้นไป)</option>
            </select>
          </label>
        </div>
        {(locked || doc2Fmt === 'ORDER') && (
          <div style={{margin: '6px 0 8px'}}>
            <Check
              label="แสดงตาราง/รายการในคำสั่งแต่งตั้งฯ ข้อ 2 (ค่าเริ่มต้นไม่ใส่ · เลือกเฉพาะกรณีพิเศษ)"
              checked={Boolean(d.docs.doc2_assignSpec.includeItemsInOrder)}
              onChange={v =>
                update(n => {
                  n.caseInput.docs.doc2_assignSpec.includeItemsInOrder = v;
                })
              }
            />
          </div>
        )}
        {locked ? (
          <div className="pw-alert-strip">
            <ShieldAlert size={15} strokeWidth={1.75} style={{flexShrink: 0}} />
            <span>วงเงินเกิน 100,000 บาท ต้องจัดทำเอกสารข้อ 2 เป็นคำสั่งเทศบาล และแต่งตั้งคณะกรรมการ TOR อย่างน้อย 3 คนขึ้นไป</span>
          </div>
        ) : over5000 ? (
          <div className="pw-alert-strip is-info">
            <Users size={15} strokeWidth={1.75} style={{flexShrink: 0}} />
            <span>วงเงินเกิน 5,000 บาท แนะนำจัดทำเอกสารข้อ 2 เป็นคำสั่งเทศบาล (สามารถสลับเป็นบันทึกข้อความได้)</span>
          </div>
        ) : null}
        {specList.map((p, i) => {
          const matchedSpec =
            master.people.find(v => v.id === p.personId && v.fullName.trim() === p.fullName.trim()) ??
            master.people.find(v => v.fullName.trim() === p.fullName.trim());
          return (
          <fieldset key={i}>
            <legend>
              {specList.length === 1
                ? 'เจ้าหน้าที่กำหนดคุณลักษณะเฉพาะ'
                : i === 0
                  ? 'ประธานกรรมการ'
                  : i === specList.length - 1
                    ? 'กรรมการและเลขานุการ'
                    : `กรรมการ ${i}`}
            </legend>
            <div className="pw-grid">
              <label className="pw-field pw-wide">
                เลือกบุคลากร
                <select
                  aria-label={`เลือกผู้กำหนดคุณลักษณะ ${i + 1}`}
                  value={matchedSpec?.id ?? ''}
                  onChange={e => {
                    const person = master.people.find(v => v.id === e.target.value);
                    if (person) {
                      update(n => {
                        if (!n.caseInput.specAssignees) return;
                        n.caseInput.specAssignees[i] = {
                          personId: person.id,
                          fullName: person.fullName,
                          position: person.position,
                          role: p.role,
                        };
                      });
                    }
                  }}
                >
                  <option value="">กรอกเอง / เลือกบุคลากร</option>
                  {master.people.map((v, idx) => (
                    <option value={v.id} key={`${v.id}-${idx}`}>{v.fullName}</option>
                  ))}
                </select>
              </label>
              <Field
                path={`specAssignees.${i}.fullName`}
                label={`ชื่อผู้กำหนดคุณลักษณะ ${i + 1}`}
                value={p.fullName}
                example="นาย…"
                onChange={v =>
                  update(n => {
                    const cur = n.caseInput.specAssignees?.[i];
                    if (!cur) return;
                    cur.fullName = v;
                    const linked = master.people.find(m => m.id === cur.personId);
                    if (linked && linked.fullName.trim() !== v.trim()) cur.personId = undefined;
                  })
                }
              />
              <Field
                path={`specAssignees.${i}.position`}
                label={`ตำแหน่งผู้กำหนดคุณลักษณะ ${i + 1}`}
                value={p.position}
                example="นักวิชาการคอมพิวเตอร์…"
                onChange={v => update(n => { if (n.caseInput.specAssignees?.[i]) n.caseInput.specAssignees[i].position = v; })}
              />
            </div>
            <div style={{marginTop: '0.5rem', display: 'flex', justifyContent: 'flex-end', gap: 6}}>
              <QuickSaveCatalogButton
                kind="person"
                label={p.fullName}
                meta={{position: p.position}}
                buttonText="เก็บชื่อลงฐานข้อมูล"
                onBeforeSave={() => onQuickSavePerson?.({fullName: p.fullName, position: p.position})}
              />
              {specList.length > 3 && i > 0 && (
                <button
                  type="button"
                  className="pw-btn"
                  onClick={() => removeSpecMember(i)}
                  style={{display: 'inline-flex', alignItems: 'center', gap: 4}}
                >
                  <Trash2 size={13} strokeWidth={1.75} />
                  ลบกรรมการ
                </button>
              )}
            </div>
          </fieldset>
        );
        })}
        {specMode === 'COMMITTEE' && (
          <div className="pw-committee-bar">
            <span style={{display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 500}}>
              <Users size={14} strokeWidth={1.75} />
              คณะกรรมการ TOR ปัจจุบัน <strong style={{fontVariantNumeric: 'tabular-nums'}}>{specList.length}</strong> คน (สูงสุด 15 คน)
            </span>
            <button
              type="button"
              className="pw-btn"
              disabled={specList.length >= 15}
              onClick={addSpecMember}
              style={{display: 'inline-flex', alignItems: 'center', gap: 4}}
            >
              <Plus size={14} strokeWidth={1.75} />
              เพิ่มกรรมการ TOR
            </button>
          </div>
        )}
      </fieldset>

      <label className="pw-field">
        รูปแบบผู้ตรวจรับ
        <select id="pw-inspectorMode" value={d.inspectorMode} disabled={locked} onChange={e=>setMode(e.target.value==='COMMITTEE_3')}>
          <option value="SINGLE">ผู้ตรวจรับคนเดียว</option>
          <option value="COMMITTEE_3">คณะกรรมการ 3 คน</option>
        </select>
      </label>
      {locked&&<p className="pw-warning">วงเงินเกิน 100,000 บาท ใช้ประธาน 1 คน และกรรมการ 2 คน</p>}
      {d.inspectors.map((p,i)=>{const matchedIns=master.people.find(v=>v.id===p.personId&&v.fullName.trim()===p.fullName.trim())??master.people.find(v=>v.fullName.trim()===p.fullName.trim());return <fieldset key={i}><legend>{d.inspectorMode==='SINGLE'?'ผู้ตรวจรับ':i===0?'ประธานกรรมการ':`กรรมการ ${i}`}</legend><div className="pw-grid"><label className="pw-field pw-wide">เลือกบุคลากร<select aria-label={`เลือกผู้ตรวจรับ ${i+1}`} value={matchedIns?.id??''} onChange={e=>{const person=master.people.find(v=>v.id===e.target.value);if(person)update(n=>{n.caseInput.inspectors[i]={personId:person.id,fullName:person.fullName,position:person.position,role:p.role};});}}><option value="">กรอกเอง / เลือกบุคลากร</option>{master.people.map((v,idx)=><option value={v.id} key={`${v.id}-${idx}`}>{v.fullName}</option>)}</select></label><Field path={`inspectors.${i}.fullName`} label={`ชื่อผู้ตรวจรับ ${i+1}`} value={p.fullName} example="นาย…" onChange={v=>update(n=>{const cur=n.caseInput.inspectors[i];cur.fullName=v;const linked=master.people.find(m=>m.id===cur.personId);if(linked&&linked.fullName.trim()!==v.trim())cur.personId=undefined;})}/><Field path={`inspectors.${i}.position`} label={`ตำแหน่งผู้ตรวจรับ ${i+1}`} value={p.position} example="นักพัฒนาชุมชน…" onChange={v=>update(n=>{n.caseInput.inspectors[i].position=v;})}/></div><div style={{marginTop:'0.45rem',display:'flex',justifyContent:'flex-end'}}><QuickSaveCatalogButton kind="person" label={p.fullName} meta={{position:p.position}} buttonText="เก็บชื่อลงฐานข้อมูล" onBeforeSave={()=>onQuickSavePerson?.({fullName:p.fullName,position:p.position})}/></div></fieldset>;})}
      <details open><summary>ลำดับผู้ลงนาม 4 จุด · ใช้ร่วมกันทุกเอกสาร</summary>{(Object.keys(SIGNATORIES) as Array<keyof typeof SIGNATORIES>).map(key=>{const s=d.signatories[key];const matchedSig=master.people.find(p=>p.id===s.id&&p.fullName.trim()===s.fullName.trim())??master.people.find(p=>p.fullName.trim()===s.fullName.trim());const effectiveActing=s.actingLine?.trim()||(s.actingTarget?.trim()?DEFAULT_ACTING_LINE:'');const hasCustomActing=Boolean(effectiveActing&&!(ACTING_LINE_OPTIONS as readonly string[]).includes(effectiveActing));return <fieldset key={key}><legend>{SIGNATORIES[key]}</legend><div className="pw-row" style={{alignItems:'flex-end',gap:8}}><label className="pw-field pw-grow">เลือกผู้ลงนาม<select aria-label={'เลือก'+SIGNATORIES[key]} value={matchedSig?.id??''} onChange={e=>{const person=master.people.find(p=>p.id===e.target.value);if(person)update(n=>{const cloned=structuredClone(person);if(cloned.actingTarget?.trim()&&!cloned.actingLine?.trim())cloned.actingLine=DEFAULT_ACTING_LINE;n.caseInput.signatories[key]=cloned;});}}><option value="">กรอกเอง / เลือกบุคลากร</option>{master.people.map((p,idx)=><option key={`${p.id}-${idx}`} value={p.id}>{p.fullName}</option>)}</select></label><QuickSaveCatalogButton kind="person" label={s.fullName} meta={{position:s.position,actingLine:effectiveActing||undefined,actingTarget:s.actingTarget}} buttonText="เก็บชื่อลงฐานข้อมูล" onBeforeSave={()=>onQuickSavePerson?.({...s,actingLine:effectiveActing||undefined})}/></div><div className="pw-grid"><Field path={`signatories.${key}.fullName`} label="ชื่อผู้ลงนาม" value={s.fullName??''} onChange={v=>update(n=>{n.caseInput.signatories[key].fullName=v;const linked=master.people.find(m=>m.id===n.caseInput.signatories[key].id);if(linked&&linked.fullName.trim()!==v.trim())n.caseInput.signatories[key].id=crypto.randomUUID();})}/><Field path={`signatories.${key}.position`} label="ตำแหน่ง" value={s.position??''} onChange={v=>update(n=>{n.caseInput.signatories[key].position=v;})}/><label className="pw-field">คำสั่งปฏิบัติ / รักษาราชการแทน<select aria-label="คำสั่งปฏิบัติ / รักษาราชการแทน" value={effectiveActing} onChange={e=>{const v=e.target.value;update(n=>{n.caseInput.signatories[key].actingLine=v;});}}><option value="">ตำแหน่งตัวเอง (ไม่ปฏิบัติแทน)</option>{ACTING_LINE_OPTIONS.map(opt=><option key={opt} value={opt}>{opt}</option>)}{hasCustomActing&&<option value={effectiveActing}>{effectiveActing}</option>}</select></label><Field path={`signatories.${key}.actingTarget`} label="ตำแหน่งที่ปฏิบัติแทน" value={s.actingTarget??''} onChange={v=>update(n=>{n.caseInput.signatories[key].actingTarget=v;if(v.trim()&&!n.caseInput.signatories[key].actingLine?.trim()){n.caseInput.signatories[key].actingLine=DEFAULT_ACTING_LINE;}else if(!v.trim()&&(ACTING_LINE_OPTIONS as readonly string[]).includes(n.caseInput.signatories[key].actingLine?.trim()??'')){n.caseInput.signatories[key].actingLine='';}})}/></div></fieldset>;})}</details>
      <details open style={{marginTop:10,border:'1px solid var(--t-border)',borderRadius:10,padding:'10px 12px',background:'var(--t-surface)'}}>
        <summary style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,cursor:'pointer',fontWeight:600,fontSize:13.5,color:'var(--t-text)'}}>
          <span style={{display:'inline-flex',alignItems:'center',gap:7}}>
            <UserCheck size={15} strokeWidth={1.75}/>
            ช่องความเห็นผู้มีอำนาจ · รายงานขอซื้อ/ขอจ้าง (เอกสาร 6.1)
          </span>
          <span style={{fontSize:12,fontWeight:500,fontVariantNumeric:'tabular-nums',color:'var(--t-accent)'}}>
            {d.doc61Opinions?.enabled!==false
              ? `แสดง ${[d.doc61Opinions?.showDirector!==false,d.doc61Opinions?.showClerk!==false,d.doc61Opinions?.showMayor!==false].filter(Boolean).length}/3 ท่าน`
              : 'ปิดอยู่'}
          </span>
        </summary>
        <div style={{marginTop:10,display:'flex',flexDirection:'column',gap:8}}>
          <Check
            label="แสดงช่องความเห็นผู้มีอำนาจลงความเห็นท้ายรายงานขอซื้อ/ขอจ้าง (เอกสาร 6.1)"
            checked={d.doc61Opinions?.enabled!==false}
            onChange={v=>update(n=>{
              const prev=n.caseInput.doc61Opinions??{};
              n.caseInput.doc61Opinions={
                enabled:v,
                showDirector:prev.showDirector??true,
                showClerk:prev.showClerk??true,
                showMayor:prev.showMayor??true,
              };
            })}
          />
          {d.doc61Opinions?.enabled!==false&&(
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:8}}>
              {([
                {key:'showDirector' as const,heading:'1. ความเห็นของหัวหน้าเจ้าหน้าที่',person:d.signatories.divisionDirector},
                {key:'showClerk' as const,heading:'2. ความเห็นของปลัดเทศบาล',person:d.signatories.municipalClerk},
                {key:'showMayor' as const,heading:`3. ความเห็นของ${formatMayorTitle(record.agency.municipalityName)}`,person:d.signatories.mayor},
              ]).map(slot=>{
                const checked=d.doc61Opinions?.[slot.key]!==false;
                return (
                  <label key={slot.key} style={{display:'flex',alignItems:'flex-start',gap:8,padding:'8px 10px',borderRadius:8,border:`1px solid ${checked?'var(--t-accent)':'var(--t-border)'}`,background:checked?'var(--t-bg)':'transparent',cursor:'pointer'}}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={e=>update(n=>{
                        n.caseInput.doc61Opinions={
                          ...(n.caseInput.doc61Opinions??{enabled:true}),
                          [slot.key]:e.target.checked,
                        };
                      })}
                      style={{width:15,height:15,marginTop:2,flexShrink:0,accentColor:'var(--t-accent)'}}
                    />
                    <span style={{display:'flex',flexDirection:'column',gap:2,minWidth:0}}>
                      <strong style={{fontSize:12.5,color:'var(--t-text)'}}>{slot.heading}</strong>
                      <span style={{fontSize:12.5,color:'var(--t-text)'}}>{slot.person.fullName||'(ยังไม่ระบุชื่อ)'}</span>
                      <small style={{fontSize:11.5,color:'var(--t-text-muted)',whiteSpace:'pre-line'}}>{formatPersonPosition(slot.person)}</small>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
