
import {BudgetTaxonomyField} from '@/components/budget-taxonomy-field';
import {categoryOptionGroups,planOptionGroups,shouldResetTypeForCategory,shouldResetWorkForPlan,typeOptionGroups,workOptionGroups} from '@/lib/budget-taxonomy';
import {buildBudgetTexts} from '@/lib/procurement/templates/helpers';
import {defaultCaseTracker,defaultPurposeForType,type CaseWorkStatus} from '@/lib/procurement/workspace/model';
import {deriveCaseMonthKey,formatThaiMonthYear,NOTE_QUICK_CHIPS,summarizeCaseNumbers,WORK_STATUS_LIST} from '@/lib/procurement/workspace/tracker';
import {Field,formAmounts,money,type EditorProps} from '../fields';
import {Doc1ConfigPanel} from './Doc1ConfigPanel';
export function JobBudgetSection({record,master,update}:EditorProps){
  const d=record.caseInput,b=d.budgetLine,hire=d.procurementType==='HIRE',rent=d.procurementType==='RENT',division=record.agency.divisionName,total=formAmounts(d.items,d.vendor.isVatRegistered).grandTotal,allocated=b.allocatedAmount+b.transferInAmount-b.transferOutAmount,before=allocated-d.budgetSpentBefore;
  const purposePresets=hire
    ? [
        `เพื่อให้การดำเนินงานและบำรุงรักษาทรัพย์สินของ${division} เป็นไปด้วยความเรียบร้อย`,
        `เพื่อซ่อมแซมบำรุงรักษาครุภัณฑ์ของ${division} ให้สามารถใช้งานได้ตามปกติ`,
        `เพื่อจัดจ้างเหมาบริการสนับสนุนการปฏิบัติงานและให้บริการประชาชนของ${division}`,
      ]
    : rent
      ? [
          `เพื่อใช้ในการจัดกิจกรรมและการปฏิบัติงานของ${division} ให้เป็นไปด้วยความเรียบร้อย`,
          `เพื่อใช้เป็นสถานที่และอุปกรณ์ประกอบการจัดโครงการอบรมของ${division}`,
          `เพื่อใช้ในการเดินทางและสนับสนุนภารกิจลงพื้นที่ของ${division}`,
        ]
      : [
          `เพื่อใช้ในการปฏิบัติงานและให้บริการประชาชนของ${division}`,
          `เพื่อจัดหาวัสดุสำหรับใช้ในภารกิจประจำของ${division}`,
          `เพื่อจัดหาครุภัณฑ์สนับสนุนการปฏิบัติงานของ${division}`,
        ];
  function switchType(nextType:'BUY'|'HIRE'|'RENT'){
    if(nextType===d.procurementType)return;
    update(n=>{
      const prev=n.caseInput.procurementType;
      n.caseInput.procurementType=nextType;
      n.caseInput.penaltyRatePercent=nextType==='BUY'?.2:.1;
      const oldDefaultPurpose=defaultPurposeForType(prev,n.agency.divisionName);
      if(!n.caseInput.purposeText.trim()||n.caseInput.purposeText.trim()===oldDefaultPurpose)n.caseInput.purposeText=defaultPurposeForType(nextType,n.agency.divisionName);
      if(n.caseInput.budgetLine.allocatedAmount===0){
        if(nextType==='HIRE'&&(!n.caseInput.budgetLine.categoryGroup||n.caseInput.budgetLine.categoryGroup==='ค่าวัสดุ')){n.caseInput.budgetLine.categoryGroup='ค่าใช้สอย';if(!n.caseInput.budgetLine.categoryType)n.caseInput.budgetLine.categoryType='รายจ่ายเพื่อให้ได้มาซึ่งบริการ';}
        else if(nextType==='RENT'&&(!n.caseInput.budgetLine.categoryGroup||n.caseInput.budgetLine.categoryGroup==='ค่าวัสดุ')){n.caseInput.budgetLine.categoryGroup='ค่าใช้สอย';if(!n.caseInput.budgetLine.categoryType)n.caseInput.budgetLine.categoryType='รายจ่ายเกี่ยวเนื่องกับการปฏิบัติราชการที่ไม่เข้าลักษณะรายจ่ายงบรายจ่ายอื่น ๆ';}
        else if(nextType==='BUY'&&(!n.caseInput.budgetLine.categoryGroup||n.caseInput.budgetLine.categoryGroup==='ค่าใช้สอย')){n.caseInput.budgetLine.categoryGroup='ค่าวัสดุ';if(n.caseInput.budgetLine.categoryType==='รายจ่ายเพื่อให้ได้มาซึ่งบริการ'||n.caseInput.budgetLine.categoryType==='รายจ่ายเกี่ยวเนื่องกับการปฏิบัติราชการที่ไม่เข้าลักษณะรายจ่ายงบรายจ่ายอื่น ๆ')n.caseInput.budgetLine.categoryType='';}
      }
      if(n.caseInput.items.length===1&&!n.caseInput.items[0].description.trim()&&['','ชิ้น','งาน','รายการ'].includes(n.caseInput.items[0].unit))n.caseInput.items[0].unit=nextType==='BUY'?'ชิ้น':nextType==='RENT'?'รายการ':'งาน';
    });
  }
  return <section className="pw-card" id="pw-section-job">
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap',marginBottom:8}}>
      <div style={{display:'inline-flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
        <h2 style={{margin:0}}>1 · งานและงบประมาณ</h2>
        <div className="pw-type-segmented" role="group" aria-label="ประเภทงาน">
          <button type="button" aria-pressed={!hire&&!rent} title="ซื้อสินค้า วัสดุ ครุภัณฑ์ · ใบสั่งซื้อ · ค่าปรับ 0.20%" onClick={()=>switchType('BUY')}>จัดซื้อ</button>
          <button type="button" aria-pressed={hire} title="จ้างเหมาบริการ ซ่อมแซม ก่อสร้าง · ใบสั่งจ้าง · ค่าปรับ 0.10%" onClick={()=>switchType('HIRE')}>จัดจ้าง</button>
          <button type="button" aria-pressed={rent} title="เช่าสถานที่ ห้องประชุม รถยนต์ อุปกรณ์ · ใบสั่งเช่า · ค่าปรับ 0.10%" onClick={()=>switchType('RENT')}>เช่า</button>
        </div>
        <span style={{fontSize:11,color:'var(--t-muted,#64748B)',whiteSpace:'nowrap'}}>{hire?'ใบสั่งจ้าง · ค่าปรับ 0.10%':rent?'ใบสั่งเช่า · ค่าปรับ 0.10%':'ใบสั่งซื้อ · ค่าปรับ 0.20%'}</span>
      </div>
      <select aria-label="เลือกงบประมาณที่บันทึกไว้" title="โหลดข้อมูลจากงบประมาณที่บันทึกไว้" value={(master.budgetLines.find(v=>v.id===b.id&&v.planName.trim()===b.planName.trim()&&v.categoryType.trim()===b.categoryType.trim()))?.id??''} onChange={e=>{const selected=master.budgetLines.find(v=>v.id===e.target.value);if(selected)update(n=>{n.caseInput.budgetLine=structuredClone(selected);});}} style={{maxWidth:240,minHeight:28,padding:'3px 7px',fontSize:11.5,border:'1px solid #d7dfdc',borderRadius:6,background:'#fff'}}><option value="">โหลดงบที่บันทึกไว้…</option>{master.budgetLines.map((v,idx)=><option key={`${v.id}-${idx}`} value={v.id}>{v.fiscalYearBE} · {v.categoryType} · {v.planName}</option>)}</select>
    </div>

    <div className="pw-grid">
    <div className="pw-wide pw-grid-job-meta">
      <Field path="projectTitleShort" label="ชื่อเรื่องย่อ" value={d.projectTitleShort??''} example={hire?'จ้างเหมาซ่อมแซมเครื่องปรับอากาศ':rent?'ห้องประชุมและอุปกรณ์จัดอบรม':'วัสดุสำนักงาน'} onChange={v=>update(n=>{n.caseInput.projectTitleShort=v;})}/>
      <Field path="budgetLine.fiscalYearBE" label="ปีงบ พ.ศ." value={b.fiscalYearBE} example="2570" type="number" onChange={v=>update(n=>{n.caseInput.budgetLine.fiscalYearBE=Number(v);})}/>
      <label className="pw-field"><span>ที่มาของงบ</span><select aria-label="ที่มาของงบประมาณ" value={b.sourceType??'ANNUAL_BUDGET'} onChange={e=>{const next=e.target.value as typeof b.sourceType;update(n=>{n.caseInput.budgetLine.sourceType=next;if(next&&next.startsWith('COUNCIL_')){n.caseInput.budgetLine.councilSessionKind ||= 'ORDINARY';n.caseInput.budgetLine.councilSessionNo ||= 1;n.caseInput.budgetLine.councilSessionYearBE ||= n.caseInput.budgetLine.fiscalYearBE;}});}}>
        <option value="ANNUAL_BUDGET">เทศบัญญัติงบประมาณรายจ่ายประจำปี</option>
        <option value="COUNCIL_NEW_ITEM">มติสภาเทศบาล · โอนตั้งจ่ายเป็นรายการใหม่</option>
        <option value="COUNCIL_ACCUMULATED">มติสภาเทศบาล · จ่ายขาดเงินสะสม</option>
        <option value="COUNCIL_TRANSFER_IN">มติสภาเทศบาล · โอนเพิ่มเงินงบประมาณ</option>
        <option value="COUNCIL_TRANSFER_OUT">มติสภาเทศบาล · โอนลด/เปลี่ยนแปลงงบประมาณ</option>
        <option value="COUNCIL_TRANSFER">มติสภาเทศบาล · โอนเงินงบประมาณ (ทั่วไป)</option>
        <option value="EXEC_TRANSFER">อนุมัติผู้บริหาร (นายกฯ) · โอนเงินงบประมาณ</option>
        <option value="SUPPLEMENTARY_BUDGET">เทศบัญญัติงบประมาณรายจ่ายเพิ่มเติม</option>
        <option value="CUSTOM">เงินอุดหนุนเฉพาะกิจ / ระบุข้อความที่มาเอง</option>
      </select></label>
    </div>
    {(b.sourceType==='COUNCIL_ACCUMULATED'||b.sourceType==='COUNCIL_NEW_ITEM'||b.sourceType==='COUNCIL_TRANSFER_IN'||b.sourceType==='COUNCIL_TRANSFER_OUT'||b.sourceType==='COUNCIL_TRANSFER')&&<div className="pw-field pw-wide" style={{padding:'8px 10px',borderRadius:8,border:'1px solid var(--t-border, #E4E4E7)',background:'var(--t-surface-subtle, #F8F9FA)'}}>
      <div className="pw-grid">
        <label className="pw-field"><span>ประเภทสมัยประชุมสภา</span><select aria-label="ประเภทสมัยประชุมสภา" value={b.councilSessionKind??'ORDINARY'} onChange={e=>{const kind=e.target.value as 'ORDINARY'|'EXTRAORDINARY';update(n=>{n.caseInput.budgetLine.councilSessionKind=kind;if(kind==='ORDINARY'&&(n.caseInput.budgetLine.councilSessionNo??1)>4)n.caseInput.budgetLine.councilSessionNo=4;});}}><option value="ORDINARY">สมัยสามัญ (สูงสุด 4 สมัย/ปี)</option><option value="EXTRAORDINARY">สมัยวิสามัญ (เรียกประชุมพิเศษ)</option></select></label>
        <label className="pw-field"><span>สมัยที่</span><select aria-label="สมัยที่ประชุม" value={b.councilSessionNo??1} onChange={e=>update(n=>{n.caseInput.budgetLine.councilSessionNo=Number(e.target.value);})}>{(b.councilSessionKind==='EXTRAORDINARY'?[1,2,3,4,5,6,7,8,9,10]:[1,2,3,4]).map(num=><option key={num} value={num}>สมัยที่ {num}</option>)}</select></label>
        <label className="pw-field"><span>ครั้งที่ประชุม</span><select aria-label="ครั้งที่ประชุม" value={b.councilMeetingNo??''} onChange={e=>update(n=>{n.caseInput.budgetLine.councilMeetingNo=e.target.value?Number(e.target.value):undefined;})}><option value="">ไม่ระบุครั้งที่</option>{[1,2,3,4,5].map(num=><option key={num} value={num}>ครั้งที่ {num}</option>)}</select></label>
        <Field path="budgetLine.councilSessionYearBE" label="ประจำปี พ.ศ." type="number" value={b.councilSessionYearBE??b.fiscalYearBE} example="2569" onChange={v=>update(n=>{n.caseInput.budgetLine.councilSessionYearBE=v?Number(v):undefined;})}/>
        <Field path="budgetLine.councilMeetingDate" label="วันที่ประชุมสภา" type="date" value={b.councilMeetingDate??''} onChange={v=>update(n=>{n.caseInput.budgetLine.councilMeetingDate=v;if(v&&/^\d{4}-\d{2}-\d{2}$/.test(v))n.caseInput.budgetLine.councilSessionYearBE=Number(v.slice(0,4))+543;})}/>
      </div>
    </div>}
    {b.sourceType==='EXEC_TRANSFER'&&<>
      <Field path="budgetLine.budgetRefNo" label="เลขที่บันทึกอนุมัติโอน" value={b.budgetRefNo??''} example="ภก 52906/..." onChange={v=>update(n=>{n.caseInput.budgetLine.budgetRefNo=v;})}/>
      <Field path="budgetLine.councilMeetingDate" label="วันที่อนุมัติโอน" type="date" value={b.councilMeetingDate??''} onChange={v=>update(n=>{n.caseInput.budgetLine.councilMeetingDate=v;})}/>
    </>}
    {b.sourceType==='SUPPLEMENTARY_BUDGET'&&<Field path="budgetLine.budgetRefNo" label="ฉบับที่ (เทศบัญญัติเพิ่มเติม)" value={b.budgetRefNo??''} example="1" onChange={v=>update(n=>{n.caseInput.budgetLine.budgetRefNo=v;})}/>}
    {b.sourceType==='CUSTOM'&&<div className="pw-field pw-wide"><label htmlFor="pw-budgetLine.customBudgetBasis"><span>ข้อความที่มาของงบประมาณ</span></label><textarea id="pw-budgetLine.customBudgetBasis" rows={2} value={b.customBudgetBasis??''} placeholder="ตัวอย่าง: ตามที่ประชุมสภาเทศบาลตำบล... เมื่อคราวประชุมสมัยสามัญ สมัยที่ 4 ประจำปี พ.ศ. 2569..." onChange={e=>update(n=>{n.caseInput.budgetLine.customBudgetBasis=e.target.value;})}/></div>}
    {b.sourceType&&b.sourceType!=='ANNUAL_BUDGET'&&<div className="pw-field pw-wide" style={{padding:'6px 9px',borderRadius:7,border:'1px dashed var(--t-border-strong, #CBD5E1)',background:'var(--t-surface, #FFFFFF)',fontSize:11.5,lineHeight:1.5,color:'var(--t-ink, #171717)'}}>
      <span style={{fontSize:10.5,fontWeight:600,color:'var(--t-muted, #64748B)',display:'block',marginBottom:1}}>ตัวอย่าง "เรื่องเดิม" ({d.items.length} รายการ):</span>
      {buildBudgetTexts(b,record.agency,{totalBudget:allocated,budgetRemainingBefore:before,itemCount:d.items.length}).budgetNarrative}
    </div>}
    <BudgetTaxonomyField className="pw-field" id="pw-budgetLine.planName" name="budgetLine.planName" label="แผนงาน" value={b.planName} placeholder="เลือกหรือพิมพ์แผนงาน" groups={planOptionGroups()} onChange={v=>update(n=>{n.caseInput.budgetLine.planName=v;})} onSelect={v=>update(n=>{n.caseInput.budgetLine.planName=v;if(shouldResetWorkForPlan(v,n.caseInput.budgetLine.workName))n.caseInput.budgetLine.workName='';})}/>
    <BudgetTaxonomyField className="pw-field" id="pw-budgetLine.workName" name="budgetLine.workName" label="งาน" value={b.workName} placeholder="เลือกหรือพิมพ์งานตามแผนงาน" groups={workOptionGroups(b.planName)} onChange={v=>update(n=>{n.caseInput.budgetLine.workName=v;})}/>
    <BudgetTaxonomyField className="pw-field" id="pw-budgetLine.categoryGroup" name="budgetLine.categoryGroup" label="หมวดรายจ่าย" value={b.categoryGroup} placeholder={hire?'เช่น ค่าใช้สอย':'เช่น ค่าวัสดุ'} groups={categoryOptionGroups()} onChange={v=>update(n=>{n.caseInput.budgetLine.categoryGroup=v;})} onSelect={v=>update(n=>{n.caseInput.budgetLine.categoryGroup=v;if(shouldResetTypeForCategory(v,n.caseInput.budgetLine.categoryType))n.caseInput.budgetLine.categoryType='';})}/>
    <BudgetTaxonomyField className="pw-field" id="pw-budgetLine.categoryType" name="budgetLine.categoryType" label="ประเภทรายจ่าย" value={b.categoryType} placeholder={hire?'เช่น รายจ่ายเพื่อให้ได้มาซึ่งบริการ':'เช่น วัสดุสำนักงาน'} groups={typeOptionGroups(b.categoryGroup)} onChange={v=>update(n=>{n.caseInput.budgetLine.categoryType=v;})}/>
    <Field path="budgetLine.projectItemName" label="โครงการตามเทศบัญญัติ" value={b.projectItemName??''} example="โครงการก่อสร้างถนน..." onChange={v=>update(n=>{n.caseInput.budgetLine.projectItemName=v;})}/>
    <Field path="subProjectTitle" label="กิจกรรมย่อย (หัวเอกสารแนบท้าย)" value={d.subProjectTitle??''} example="หลักสูตร / กิจกรรมย่อย..." onChange={v=>update(n=>{n.caseInput.subProjectTitle=v||undefined;})}/>
    <div className="pw-wide pw-grid-4">
      {([['allocatedAmount','ตั้งไว้ (บาท)','300000'],['transferInAmount','โอนเพิ่ม','0'],['transferOutAmount','โอนลด','0']] as const).map(([key,label,example])=><Field key={key} path={'budgetLine.'+key} label={label} value={b[key]} example={example} type="number" onChange={v=>update(n=>{n.caseInput.budgetLine[key]=Number(v);})}/>)}
      <Field path="budgetSpentBefore" label="เบิกแล้วก่อนหน้า" value={d.budgetSpentBefore} type="number" example="0" onChange={v=>update(n=>{n.caseInput.budgetSpentBefore=Number(v);})}/>
    </div>
    <div className="pw-field pw-wide"><label htmlFor="pw-purposeText"><span>เหตุผล / ความจำเป็น</span></label><textarea id="pw-purposeText" value={d.purposeText} placeholder={hire?'เพื่อซ่อมแซมบำรุงรักษา / จัดจ้างเหมาบริการ…':'เพื่อใช้ในการปฏิบัติงานของกอง…'} rows={2} onChange={e=>update(n=>{n.caseInput.purposeText=e.target.value;})}/><div className="pw-chips" aria-label="ข้อความเหตุผลสำเร็จรูป">{purposePresets.map(text=><button key={text} type="button" onClick={()=>update(n=>{n.caseInput.purposeText=text;})}>{text.length>42?text.slice(0,42)+'…':text}</button>)}</div></div>
  </div>
  <dl className="pw-ledger" aria-label="สรุปงบประมาณ">{[['ตั้งไว้',allocated],['เบิกแล้ว',d.budgetSpentBefore],['คงเหลือก่อนเบิก',before],['ขอเบิกครั้งนี้',total],['คงเหลือยกไป',before-total]].map(([label,value])=><div key={label} className={Number(value)<0?'pw-error':''}><dt>{label}</dt><dd>{money(Number(value))}</dd></div>)}</dl>
  {(()=>{const tracker=record.tracker??defaultCaseTracker(),nums=summarizeCaseNumbers(record),autoMonth=deriveCaseMonthKey({...record,tracker:{...tracker,workMonth:''}});return <details style={{marginTop:6,padding:'6px 10px',border:'1px solid #e0e7e2',borderRadius:7,background:'#fafcfb'}}><summary style={{fontWeight:600,color:'#385747'}}>ติดตามงาน &amp; บันทึกช่วยจำ ({WORK_STATUS_LIST.find(s=>s.value===tracker.status)?.label??tracker.status} · เลข {nums.filled}/{nums.total})</summary><div className="pw-grid" style={{marginTop:6}}>
    <label className="pw-field"><span>ขั้นตอนงานปัจจุบัน</span><select aria-label="ขั้นตอนงานปัจจุบัน" value={tracker.status} onChange={e=>update(n=>{n.tracker={...(n.tracker??defaultCaseTracker()),status:e.target.value as CaseWorkStatus};})}>{WORK_STATUS_LIST.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
    <label className="pw-field"><span>วันกำหนดเสนอเซ็น</span><input type="date" aria-label="วันกำหนด Export เอกสารเพื่อเสนอเซ็น" value={tracker.exportSignDate??''} onChange={e=>update(n=>{n.tracker={...(n.tracker??defaultCaseTracker()),exportSignDate:e.target.value};})}/></label>
    <label className="pw-field"><span>ลำดับในทะเบียนคุม</span><input type="number" min={1} max={99999} placeholder="อัตโนมัติ" aria-label="ลำดับงานในทะเบียนคุม" value={tracker.sortOrder??''} onChange={e=>{const raw=e.target.value.trim();const num=raw?Math.max(1,Math.min(99999,Math.floor(Number(raw)))):null;update(n=>{n.tracker={...(n.tracker??defaultCaseTracker()),sortOrder:num&&Number.isFinite(num)?num:null};});}}/></label>
    <label className="pw-field"><span>เดือนที่ดำเนินงาน</span><input type="month" aria-label="เดือนที่ดำเนินงาน" value={tracker.workMonth} onChange={e=>update(n=>{n.tracker={...(n.tracker??defaultCaseTracker()),workMonth:e.target.value};})}/><small className="pw-muted">{tracker.workMonth?formatThaiMonthYear(tracker.workMonth):`อัตโนมัติ (${formatThaiMonthYear(autoMonth)})`}</small></label>
    <div className="pw-field pw-wide"><label htmlFor="pw-tracker-note"><span>บันทึกช่วยจำ (Note)</span></label><textarea id="pw-tracker-note" rows={2} value={tracker.note} placeholder="เช่น จองเลขสมุดคุมครบแล้ว รอเสนอ ผอ.กอง เซ็น" onChange={e=>update(n=>{n.tracker={...(n.tracker??defaultCaseTracker()),note:e.target.value};})}/><div className="pw-chips" aria-label="ข้อความบันทึกช่วยจำด่วนในฟอร์ม">{NOTE_QUICK_CHIPS.map(chip=><button key={chip} type="button" onClick={()=>update(n=>{const cur=n.tracker??defaultCaseTracker(),prev=cur.note.trim();n.tracker={...cur,note:!prev?chip:prev.includes(chip)?prev:`${prev} · ${chip}`};})}>+ {chip}</button>)}</div></div>
  </div></details>;})()}
  <Doc1ConfigPanel record={record} update={update}/>
  <details style={{marginTop:4}}><summary>ตัวเลือกขั้นสูง · แนวทางดำเนินงาน</summary><label className="pw-field">แนวทาง<select value={d.workflowModeOverride} onChange={e=>update(n=>{n.caseInput.workflowModeOverride=e.target.value as typeof d.workflowModeOverride;})}><option value="AUTO">สร้างครบทุกฉบับ 15 ฉบับ (ค่าเริ่มต้น)</option><option value="MANUAL_UNDER_5000">พิมพ์มือครบชุด 15 ฉบับ (ยืนยันเอง)</option><option value="EGP_OVER_5000">โหมด e-GP (ซ่อน 8 ฉบับที่ออกในระบบ e-GP)</option></select></label></details></section>;
}
