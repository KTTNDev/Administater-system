import {SIGNATORIES} from '@/lib/procurement/workspace/model';
import {Field,formAmounts,type EditorProps} from '../fields';

export function InspectorsSignatoriesSection({record,master,update}:EditorProps){
  const d=record.caseInput,locked=formAmounts(d.items,d.vendor.isVatRegistered).grandTotal>100000;
  const setMode=(committee:boolean)=>update(n=>{
    n.caseInput.inspectorMode=committee?'COMMITTEE_3':'SINGLE';
    n.caseInput.inspectors=Array.from({length:committee?3:1},(_,i)=>({...n.caseInput.inspectors[i]??{fullName:'',position:''},role:committee?(i===0?'CHAIRPERSON':'MEMBER'):'INSPECTOR'}));
  });

  const specList = d.specAssignees ?? [];
  const specMode: 'DEFAULT' | 'SINGLE' | 'COMMITTEE_3' =
    specList.length === 0 ? 'DEFAULT' : specList.length === 1 ? 'SINGLE' : 'COMMITTEE_3';
  const setSpecMode = (mode: 'DEFAULT' | 'SINGLE' | 'COMMITTEE_3') =>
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
        n.caseInput.specAssignees = Array.from({length: 3}, (_, i) => ({
          ...(prev[i] ?? {fullName: '', position: ''}),
          role: i === 0 ? 'CHAIRPERSON' : 'MEMBER',
        }));
      }
    });

  return (
    <section className="pw-card" id="pw-section-people">
      <h2>3 · ผู้ตรวจรับและผู้ลงนาม</h2>

      <fieldset>
        <legend>ผู้กำหนดรายละเอียดคุณลักษณะเฉพาะ (เอกสารข้อ 2 และ 3)</legend>
        <label className="pw-field">
          ผู้รับผิดชอบกำหนดคุณลักษณะเฉพาะ
          <select
            aria-label="รูปแบบผู้กำหนดคุณลักษณะเฉพาะ"
            value={specMode}
            onChange={e => setSpecMode(e.target.value as 'DEFAULT' | 'SINGLE' | 'COMMITTEE_3')}
          >
            <option value="DEFAULT">ใช้เจ้าหน้าที่พัสดุ (ผู้เสนอ) ตามค่าเริ่มต้น</option>
            <option value="SINGLE">กำหนดเจ้าหน้าที่ผู้รับผิดชอบ 1 คน</option>
            <option value="COMMITTEE_3">แต่งตั้งคณะกรรมการกำหนดคุณลักษณะ (3 คน)</option>
          </select>
        </label>
        {specList.map((p, i) => (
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
                  value={p.personId ?? ''}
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
                  {master.people.map(v => (
                    <option value={v.id} key={v.id}>{v.fullName}</option>
                  ))}
                </select>
              </label>
              <Field
                path={`specAssignees.${i}.fullName`}
                label={`ชื่อผู้กำหนดคุณลักษณะ ${i + 1}`}
                value={p.fullName}
                example="นาย…"
                onChange={v => update(n => { if (n.caseInput.specAssignees?.[i]) n.caseInput.specAssignees[i].fullName = v; })}
              />
              <Field
                path={`specAssignees.${i}.position`}
                label={`ตำแหน่งผู้กำหนดคุณลักษณะ ${i + 1}`}
                value={p.position}
                example="นักวิชาการคอมพิวเตอร์…"
                onChange={v => update(n => { if (n.caseInput.specAssignees?.[i]) n.caseInput.specAssignees[i].position = v; })}
              />
            </div>
          </fieldset>
        ))}
      </fieldset>

      <label className="pw-field">
        รูปแบบผู้ตรวจรับ
        <select id="pw-inspectorMode" value={d.inspectorMode} disabled={locked} onChange={e=>setMode(e.target.value==='COMMITTEE_3')}>
          <option value="SINGLE">ผู้ตรวจรับคนเดียว</option>
          <option value="COMMITTEE_3">คณะกรรมการ 3 คน</option>
        </select>
      </label>
      {locked&&<p className="pw-warning">วงเงินเกิน 100,000 บาท ใช้ประธาน 1 คน และกรรมการ 2 คน</p>}
      {d.inspectors.map((p,i)=><fieldset key={i}><legend>{d.inspectorMode==='SINGLE'?'ผู้ตรวจรับ':i===0?'ประธานกรรมการ':`กรรมการ ${i}`}</legend><div className="pw-grid"><label className="pw-field pw-wide">เลือกบุคลากร<select aria-label={`เลือกผู้ตรวจรับ ${i+1}`} value={p.personId??''} onChange={e=>{const person=master.people.find(v=>v.id===e.target.value);if(person)update(n=>{n.caseInput.inspectors[i]={personId:person.id,fullName:person.fullName,position:person.position,role:p.role};});}}><option value="">กรอกเอง / เลือกบุคลากร</option>{master.people.map(v=><option value={v.id} key={v.id}>{v.fullName}</option>)}</select></label><Field path={`inspectors.${i}.fullName`} label={`ชื่อผู้ตรวจรับ ${i+1}`} value={p.fullName} example="นาย…" onChange={v=>update(n=>{n.caseInput.inspectors[i].fullName=v;})}/><Field path={`inspectors.${i}.position`} label={`ตำแหน่งผู้ตรวจรับ ${i+1}`} value={p.position} example="นักพัฒนาชุมชน…" onChange={v=>update(n=>{n.caseInput.inspectors[i].position=v;})}/></div></fieldset>)}
      <details open><summary>ลำดับผู้ลงนาม 4 จุด · ใช้ร่วมกันทุกเอกสาร</summary>{(Object.keys(SIGNATORIES) as Array<keyof typeof SIGNATORIES>).map(key=><fieldset key={key}><legend>{SIGNATORIES[key]}</legend><label className="pw-field">เลือกผู้ลงนาม<select aria-label={'เลือก'+SIGNATORIES[key]} value={master.people.some(p=>p.id===d.signatories[key].id)?d.signatories[key].id:''} onChange={e=>{const person=master.people.find(p=>p.id===e.target.value);if(person)update(n=>{n.caseInput.signatories[key]=structuredClone(person);});}}><option value="">กรอกเอง / เลือกบุคลากร</option>{master.people.map(p=><option key={p.id} value={p.id}>{p.fullName}</option>)}</select></label><div className="pw-grid">{(['fullName','position','actingLine','actingTarget'] as const).map((field,i)=><Field key={field} path={`signatories.${key}.${field}`} label={['ชื่อผู้ลงนาม','ตำแหน่ง','คำสั่งปฏิบัติ / รักษาราชการแทน','ตำแหน่งที่ปฏิบัติแทน'][i]} value={d.signatories[key][field]??''} onChange={v=>update(n=>{n.caseInput.signatories[key][field]=v;})}/>)}</div></fieldset>)}</details>
    </section>
  );
}
