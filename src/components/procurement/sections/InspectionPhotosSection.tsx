import {useRef,useState} from 'react';
import {Building2,CheckSquare,ClipboardCheck,FileText,MapPin,Plus,Square,Trash2} from 'lucide-react';
import {QuickSaveCatalogButton,useFormCatalog} from '@/components/shared/FormCatalogControls';
import {AppendixLayoutPicker} from '@/components/ui/AppendixLayoutPicker';
import {groupSubItemsForTable} from '@/lib/procurement/templates/helpers';
import type {ComputedProcurementCase} from '@/lib/procurement/types';
import {Field,Check,money,type EditorProps} from '../fields';
import {procurementJson} from '@/lib/procurement/storage/client-request';
export function InspectionPhotosSection({record,update,computed,onUploadBusy}:EditorProps&{computed:ComputedProcurementCase|null;onUploadBusy:(busy:boolean)=>void}){
 const [uploading,setUploading]=useState(false),[error,setError]=useState(''),input=useRef<HTMLInputElement>(null),d=record.caseInput;
 const catalog=useFormCatalog();
 const placeSuggestions=catalog.places;
 const vendorLocation=[d.vendor.shopName?.trim(),d.vendor.address?.trim()].filter(Boolean).join(' ');
 const includeChecklist=d.inspectionResult.includeChecklistCover!==false;
 const defaultChecked=d.inspectionResult.isCorrect&&d.inspectionResult.isComplete;
 const itemChecks=d.inspectionResult.itemChecks??{};
 const checklistRows=d.items.flatMap((item,i)=>{
  const subs=groupSubItemsForTable(item.subItems);
  return [
   {key:`item-${i}`,label:`${i+1}. ${item.description}`,qty:`${item.quantity} ${item.unit}`,isSub:false},
   ...subs.map((sub,j)=>({key:`item-${i}-sub-${j}`,label:sub.split('\n')[0]??sub,qty:'',isSub:true})),
  ];
 });
 const checkedCount=checklistRows.filter(row=>itemChecks[row.key]??defaultChecked).length;
 const setAllChecks=(val:boolean)=>update(n=>{
  const next:Record<string,boolean>={};
  for(const row of checklistRows)next[row.key]=val;
  n.caseInput.inspectionResult.itemChecks=next;
 });
 const toggleCheck=(key:string)=>update(n=>{
  const cur=n.caseInput.inspectionResult.itemChecks??{};
  const currentVal=cur[key]??(n.caseInput.inspectionResult.isCorrect&&n.caseInput.inspectionResult.isComplete);
  n.caseInput.inspectionResult.itemChecks={...cur,[key]:!currentVal};
 });
 async function upload(files:FileList|File[]){if(!files.length||uploading)return;setUploading(true);onUploadBusy(true);setError('');try{const form=new FormData();Array.from(files).forEach(file=>form.append('files[]',file));const data=await procurementJson<Array<{dataUri:string}>>('/api/procurement/photos',{method:'POST',body:form},'อัปโหลดรูปไม่ได้');update(n=>{n.caseInput.attachments.photoPaths.push(...data.map(p=>p.dataUri));});}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setUploading(false);onUploadBusy(false);if(input.current)input.current.value='';}}
 return <section className="pw-card" id="pw-section-inspection"><h2>5 · สัญญา ผลตรวจรับ และรูปภาพ</h2><div className="pw-grid"><Field path="deliveryDays" label={d.procurementType==='HIRE'?'กำหนดส่งมอบงาน (วันถัดจากลงนาม)':d.procurementType==='RENT'?'กำหนดส่งมอบทรัพย์สินที่เช่า (วันถัดจากลงนาม)':'กำหนดส่งมอบ (วันถัดจากลงนาม)'} type="number" value={d.deliveryDays} step="1" onChange={v=>update(n=>{n.caseInput.deliveryDays=Number(v);n.dueAcknowledged=false;})}/><Field path="installmentCount" label="จำนวนงวดงาน (งวด · แสดงใน TOR ข้อ ๘)" type="number" value={d.installmentCount??1} step="1" example="1" onChange={v=>update(n=>{n.caseInput.installmentCount=Math.max(1,Math.floor(Number(v)||1));})}/><Field path="warrantyText" label="ระยะเวลารับประกันความชำรุดบกพร่อง (ถ้ามี · เว้นว่าง = แสดง -)" value={d.warrantyText!==undefined&&d.warrantyText!==''?d.warrantyText:d.warrantyYears&&d.warrantyYears>0?`${d.warrantyYears} ปี`:''} example="เช่น 1 ปี หรือ 6 เดือน (เว้นว่างหากไม่มี)" onChange={v=>update(n=>{n.caseInput.warrantyText=v;const m=v.trim().match(/^(\d+(?:\.\d+)?)\s*ปี?$/);n.caseInput.warrantyYears=m?Number(m[1]):null;})}/><Field path="penaltyRatePercent" label="อัตราค่าปรับ (%)" type="number" value={d.penaltyRatePercent??(d.procurementType==='BUY'?.2:.1)} onChange={v=>update(n=>{n.caseInput.penaltyRatePercent=v?Number(v):undefined;})}/><Field path="minPenaltyPerDay" label="ค่าปรับขั้นต่ำ / วัน (บาท)" type="number" value={d.minPenaltyPerDay} onChange={v=>update(n=>{n.caseInput.minPenaltyPerDay=Number(v);})}/>
 <div style={{gridColumn:'1 / -1',display:'flex',flexDirection:'column',gap:6}}>
  <label className="pw-field">
   <span>สถานที่ส่งมอบ (เว้นว่าง = ใช้ที่อยู่เทศบาล: {record.agency.deliveryAddressFull})</span>
   <input
    type="text"
    list="pw-delivery-location-list"
    value={d.deliveryLocation??''}
    placeholder={record.agency.deliveryAddressFull}
    onChange={e=>update(n=>{n.caseInput.deliveryLocation=e.target.value||undefined;})}
   />
   <datalist id="pw-delivery-location-list">
    <option value={record.agency.deliveryAddressFull}/>
    {vendorLocation&&<option value={`ณ ${vendorLocation}`}/>}
    {placeSuggestions.map(item=><option key={item.id} value={item.meta?.address?`ณ ${item.label} ${item.meta.address}`:item.label}/>)}
   </datalist>
  </label>
  <div style={{display:'flex',flexWrap:'wrap',gap:6,alignItems:'center'}}>
   <button type="button" onClick={()=>update(n=>{n.caseInput.deliveryLocation=undefined;})} style={{display:'inline-flex',alignItems:'center',gap:5,fontSize:12,padding:'4px 10px'}}>
    <Building2 size={13} strokeWidth={1.75}/> ใช้ที่อยู่เทศบาล (ค่าเริ่มต้น)
   </button>
   {vendorLocation&&<button type="button" onClick={()=>update(n=>{n.caseInput.deliveryLocation=`ณ ${vendorLocation}`;})} style={{display:'inline-flex',alignItems:'center',gap:5,fontSize:12,padding:'4px 10px'}}>
    <MapPin size={13} strokeWidth={1.75}/> ใช้สถานที่{d.procurementType==='RENT'?'ผู้ให้เช่า':d.procurementType==='HIRE'?'ผู้รับจ้าง':'ร้านค้า'}
   </button>}
   <QuickSaveCatalogButton kind="place" label={d.deliveryLocation?.trim()??''} buttonText="เก็บสถานที่ลงฐานข้อมูล"/>
  </div>
 </div>
 <div style={{gridColumn:'1 / -1',display:'flex',flexDirection:'column',gap:8,padding:'10px 12px',borderRadius:9,border:'1px solid var(--t-border, #D8E0E8)',background:'var(--t-surface, #F8FAFC)'}}>
  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}>
   <span style={{display:'inline-flex',alignItems:'center',gap:6,fontWeight:600,fontSize:13,color:'var(--t-ink, #1E293B)'}}>
    <FileText size={14} strokeWidth={1.75}/>
    เงื่อนไขของงาน{d.procurementType==='HIRE'?'จ้าง':d.procurementType==='RENT'?'เช่า':'ซื้อ'}เพิ่มเติม (TOR ข้อ 4.2.3 เป็นต้นไป)
   </span>
   <button
    type="button"
    onClick={()=>update(n=>{n.caseInput.torExtraConditions=[...(n.caseInput.torExtraConditions??[]),''];})}
    style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:12,padding:'4px 10px'}}
   >
    <Plus size={13} strokeWidth={1.75}/> เพิ่มข้อ 4.2.{3+(d.torExtraConditions?.length??0)}
   </button>
  </div>
  {(d.torExtraConditions??[]).length>0&&(
   <div style={{display:'flex',flexDirection:'column',gap:6}}>
    {(d.torExtraConditions??[]).map((clause,idx)=>(
     <div key={idx} style={{display:'flex',alignItems:'flex-start',gap:6}}>
      <span style={{fontSize:12,fontWeight:700,color:'var(--t-muted, #475569)',paddingTop:7,minWidth:34,fontVariantNumeric:'tabular-nums'}}>4.2.{3+idx}</span>
      <textarea
       rows={2}
       value={clause}
       placeholder="ระบุเงื่อนไขเพิ่มเติม เช่น พัสดุที่ส่งมอบต้องเป็นของใหม่ไม่เคยใช้งานมาก่อน หรือเงื่อนไขการติดตั้ง/อบรม..."
       style={{flex:1,minWidth:0}}
       onChange={e=>update(n=>{
        const list=[...(n.caseInput.torExtraConditions??[])];
        list[idx]=e.target.value;
        n.caseInput.torExtraConditions=list;
       })}
      />
      <button
       type="button"
       aria-label={`ลบเงื่อนไขข้อ 4.2.${3+idx}`}
       title="ลบข้อนี้"
       onClick={()=>update(n=>{
        const list=[...(n.caseInput.torExtraConditions??[])];
        list.splice(idx,1);
        n.caseInput.torExtraConditions=list.length?list:undefined;
       })}
       style={{display:'inline-flex',alignItems:'center',justifyContent:'center',padding:'6px 8px',minHeight:32}}
      >
       <Trash2 size={13} strokeWidth={1.75}/>
      </button>
     </div>
    ))}
   </div>
  )}
 </div>
 <Check label={d.procurementType==='HIRE'?'งานจ้างถูกต้องตามขอบเขต':d.procurementType==='RENT'?'ทรัพย์สินที่เช่าถูกต้องตามขอบเขต':'พัสดุถูกต้อง'} checked={d.inspectionResult.isCorrect} onChange={v=>update(n=>{n.caseInput.inspectionResult.isCorrect=v;})}/><Check label={d.procurementType==='HIRE'?'ส่งมอบงานครบถ้วน':d.procurementType==='RENT'?'ส่งมอบทรัพย์สินครบถ้วน':'ส่งมอบครบถ้วน'} checked={d.inspectionResult.isComplete} onChange={v=>update(n=>{n.caseInput.inspectionResult.isComplete=v;})}/><Check label="มีค่าปรับ" checked={d.inspectionResult.hasPenalty} onChange={v=>update(n=>{n.caseInput.inspectionResult.hasPenalty=v;})}/></div>
 {computed&&<p className={computed.lateDays?'pw-warning':'pw-muted'}>ล่าช้า {computed.lateDays} วัน · วันละ {money(computed.dailyPenalty)} บาท · ค่าปรับรวม {money(computed.totalPenalty)} บาท</p>}
 <details open style={{marginTop:10,border:'1px solid var(--t-border)',borderRadius:10,padding:'10px 12px',background:'var(--t-surface)'}}>
  <summary style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,cursor:'pointer',fontWeight:600,fontSize:13.5,color:'var(--t-text)'}}>
   <span style={{display:'inline-flex',alignItems:'center',gap:7}}>
    <ClipboardCheck size={15} strokeWidth={1.75}/>
    ใบปะหน้าตรวจรับรายการตาม TOR (เอกสาร 11.1)
   </span>
   <span style={{fontSize:12,fontWeight:500,fontVariantNumeric:'tabular-nums',color:'var(--t-accent)'}}>
    {includeChecklist?`ตรวจครบ ${checkedCount}/${checklistRows.length} รายการ`:'ปิดการแนบ'}
   </span>
  </summary>
  <div style={{marginTop:10,display:'flex',flexDirection:'column',gap:8}}>
   <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8}}>
    <Check label="แนบใบปะหน้าตรวจรับ (ตาราง TOR + ช่องผลการตรวจรับ + ลายเซ็นกรรมการทุกแผ่น)" checked={includeChecklist} onChange={v=>update(n=>{n.caseInput.inspectionResult.includeChecklistCover=v;})}/>
    {includeChecklist&&<div style={{display:'flex',gap:6}}>
     <button type="button" onClick={()=>setAllChecks(true)} style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:12,padding:'4px 9px'}}>
      <CheckSquare size={13} strokeWidth={1.75}/> ติ๊กครบทั้งหมด
     </button>
     <button type="button" onClick={()=>setAllChecks(false)} style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:12,padding:'4px 9px'}}>
      <Square size={13} strokeWidth={1.75}/> ล้างทั้งหมด
     </button>
    </div>}
   </div>
   {includeChecklist&&<div style={{display:'flex',flexDirection:'column',gap:4,maxHeight:260,overflowY:'auto',border:'1px solid var(--t-border)',borderRadius:8,padding:6,background:'var(--t-bg)'}}>
    {checklistRows.map(row=>{
     const checked=itemChecks[row.key]??defaultChecked;
     return <label key={row.key} style={{display:'flex',alignItems:'center',gap:8,padding:row.isSub?'4px 8px 4px 26px':'6px 8px',borderRadius:6,cursor:'pointer',fontSize:row.isSub?12.5:13,background:checked?'var(--t-surface)':'transparent',color:'var(--t-text)'}}>
      <input type="checkbox" checked={checked} onChange={()=>toggleCheck(row.key)} style={{width:15,height:15,flexShrink:0,accentColor:'var(--t-accent)'}}/>
      <span style={{flex:1,minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',fontWeight:row.isSub?400:600}} title={row.label}>{row.label}</span>
      {row.qty&&<span style={{fontSize:12,color:'var(--t-text-muted)',fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap'}}>{row.qty}</span>}
      <span style={{fontSize:11.5,fontWeight:600,whiteSpace:'nowrap',color:checked?'var(--t-accent)':'var(--t-text-muted)'}}>{checked?'ครบถ้วน':'ไม่ครบ'}</span>
     </label>;
    })}
   </div>}
  </div>
 </details>
 <div className="pw-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void upload(e.dataTransfer.files);}}><label>ลากรูปมาวาง หรือเลือกรูปตรวจรับ<input ref={input} aria-label="รูปตรวจรับ" type="file" multiple accept="image/*" disabled={uploading} onChange={e=>{if(e.target.files)void upload(e.target.files);}}/></label><small>ระบบหมุนภาพและย่อให้อัตโนมัติ · ไม่เกิน 20 รูป / ครั้ง</small></div>{uploading&&<p role="status">กำลังปรับขนาดรูป…</p>}{error&&<p role="alert" className="pw-error">{error}</p>}
 <div style={{marginTop:10,padding:'10px 12px',borderRadius:9,border:'1px solid var(--t-border, #D8E0E8)',background:'var(--t-surface, #F2F4F7)'}}>
  <AppendixLayoutPicker
   value={d.attachments.photoLayout??'auto'}
   onChange={layout=>update(n=>{n.caseInput.attachments.photoLayout=layout;})}
   photoCount={d.attachments.photoPaths.length}
   mode="procurement"
   label="รูปแบบวางรูปตรวจรับ (เอกสาร 11.3 · สูงสุด 6 รูป/แผ่น)"
  />
 </div>
 <div className="pw-thumbnails">{d.attachments.photoPaths.map((src,i)=><figure key={i}><img src={src} alt={`ภาพตรวจรับ ${i+1}`}/><figcaption>ภาพ {i+1}<button aria-label={`เลื่อนภาพ ${i+1} ขึ้น`} disabled={!i} onClick={()=>update(n=>{const photos=n.caseInput.attachments.photoPaths;[photos[i-1],photos[i]]=[photos[i],photos[i-1]];})}>↑</button><button aria-label={`เลื่อนภาพ ${i+1} ลง`} disabled={i===d.attachments.photoPaths.length-1} onClick={()=>update(n=>{const photos=n.caseInput.attachments.photoPaths;[photos[i+1],photos[i]]=[photos[i],photos[i+1]];})}>↓</button><button aria-label={`ลบภาพ ${i+1}`} onClick={()=>update(n=>{n.caseInput.attachments.photoPaths.splice(i,1);})}>ลบ</button></figcaption></figure>)}</div>
 <Field path="attachments.photoCaptionOverride" label="คำบรรยายภาพ (ใช้คำมาตรฐานเมื่อเว้นว่าง)" value={d.attachments.photoCaptionOverride??''} onChange={v=>update(n=>{n.caseInput.attachments.photoCaptionOverride=v;})}/></section>;
}
