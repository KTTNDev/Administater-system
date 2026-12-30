import {Fragment,useState} from 'react';
import {CornerDownRight,FilePlus2,FileText,History,IndentDecrease,IndentIncrease,Plus,Trash2,Upload} from 'lucide-react';
import {QuickSaveCatalogButton,useFormCatalog} from '@/components/shared/FormCatalogControls';
import {toThaiBahtText} from '@/lib/procurement/formatting';
import type {ExternalFile,StoredCase} from '@/lib/procurement/workspace/model';
import {Field,formAmounts,Check,money,type EditorProps} from '../fields';
import {PriceHistoryModal} from '../modals/PriceHistoryModal';
import {TorPresetPicker} from '../TorPresetPicker';
export function ItemsVendorSection({record,master,update,onAddVendor,onQuickSaveVendor,specFiles=[],uploadingSpec=false,onUploadSpecFiles,onPreviewSpec}:EditorProps&{onAddVendor:()=>void;onQuickSaveVendor?:(vendor:StoredCase['caseInput']['vendor'])=>Promise<void>|void;specFiles?:ExternalFile[];uploadingSpec?:boolean;onUploadSpecFiles?:(files:File[])=>void;onPreviewSpec?:()=>void}){
 const d=record.caseInput,hire=d.procurementType==='HIRE',rent=d.procurementType==='RENT',totals=formAmounts(d.items,d.vendor.isVatRegistered),[vendorOpen,setVendorOpen]=useState(!d.vendor.shopName),[priceHistoryOpen,setPriceHistoryOpen]=useState(false);
 const catalog=useFormCatalog();
 const matchedVendor=master.vendors.find(v=>v.id===d.vendor.id&&v.shopName.trim()===d.vendor.shopName.trim())??master.vendors.find(v=>v.shopName.trim()===d.vendor.shopName.trim());
 return <section className="pw-card" id="pw-section-items"><h2>{hire?'2 · รายการงานจ้างและผู้รับจ้าง':rent?'2 · รายการเช่าและผู้ให้เช่า':'2 · รายการและร้านค้า'}</h2><div className="pw-row"><label className="pw-field pw-grow">{hire?'เลือกผู้รับจ้าง / ร้านค้า':rent?'เลือกผู้ให้เช่า / ร้านค้า':'เลือกร้านค้า'}<select aria-label="เลือกร้านค้า" value={matchedVendor?matchedVendor.id:''} onChange={e=>{const v=master.vendors.find(v=>v.id===e.target.value);if(v)update(n=>{n.caseInput.vendor=structuredClone(v);});}}><option value="">{hire?'กรอกเอง หรือเลือกผู้รับจ้าง / ร้านค้า':rent?'กรอกเอง หรือเลือกผู้ให้เช่า / ร้านค้า':'กรอกเอง หรือเลือกร้านค้า'}</option>{master.vendors.map((v,idx)=><option key={`${v.id}-${idx}`} value={v.id}>{v.shopName}</option>)}</select></label><button type="button" onClick={onAddVendor}>{hire?'+ เพิ่มผู้รับจ้าง / ร้านค้าใหม่':rent?'+ เพิ่มผู้ให้เช่า / ร้านค้าใหม่':'+ เพิ่มร้านค้าใหม่'}</button></div>
 <details open={vendorOpen} onToggle={e=>setVendorOpen(e.currentTarget.open)}><summary>{hire?'รายละเอียดผู้รับจ้าง':rent?'รายละเอียดผู้ให้เช่า':'รายละเอียดร้านค้า'} · {d.vendor.shopName||(hire?'กรอกข้อมูลผู้รับจ้าง':rent?'กรอกข้อมูลผู้ให้เช่า':'กรอกข้อมูลร้านค้า')} · คลิกเพื่อแก้ไข</summary><div className="pw-grid">{([['shopName',hire?'ชื่อผู้รับจ้าง / ร้านค้า':rent?'ชื่อผู้ให้เช่า / สถานที่':'ชื่อร้าน',hire?'ร้านช่างแอร์ฉลองเซอร์วิส':rent?'โรงแรม / ศูนย์ประชุมฉลอง':'ร้านดินสอสี'],['contactPersonName','ผู้เสนอราคา / ผู้ติดต่อ','นาย…'],['contactPersonTitle','ตำแหน่งผู้ติดต่อ','ผู้จัดการ'],['address',hire?'ที่อยู่ผู้รับจ้าง':rent?'ที่อยู่ผู้ให้เช่า':'ที่อยู่ร้าน','99 หมู่ 4…'],['phone','โทรศัพท์','0800000000'],['taxId','เลขประจำตัวผู้เสียภาษี (13 หลัก)','1234567890123'],['businessTypeTag','ประเภทธุรกิจ',hire||rent?'ให้บริการ':'ขายปลีก']] as const).map(([key,label,example])=><Field key={key} path={'vendor.'+key} label={label} value={d.vendor[key]} example={example} onChange={v=>update(n=>{n.caseInput.vendor[key]=key==='taxId'?v.replace(/[๐-๙]/g,ch=>String('๐๑๒๓๔๕๖๗๘๙'.indexOf(ch))).replace(/[\s-]+/g,'').slice(0,13):v;if(key==='shopName'){const curMaster=master.vendors.find(m=>m.id===n.caseInput.vendor.id);if(curMaster&&curMaster.shopName.trim()!==v.trim())n.caseInput.vendor.id=crypto.randomUUID();}})}/>)}
 <Check label="จดทะเบียน VAT (ราคารวม VAT 7%)" checked={d.vendor.isVatRegistered} onChange={v=>update(n=>{n.caseInput.vendor.isVatRegistered=v;})}/><Check label="ขึ้นทะเบียน SME" checked={d.vendor.isSmeRegistered} onChange={v=>update(n=>{n.caseInput.vendor.isSmeRegistered=v;})}/>{d.vendor.isSmeRegistered&&<Field path="vendor.smeExpiryDate" label="SME หมดอายุ" type="date" value={d.vendor.smeExpiryDate??''} onChange={v=>update(n=>{n.caseInput.vendor.smeExpiryDate=v;})}/>}</div>
 <div style={{marginTop:8,display:'flex',justifyContent:'flex-end'}}><QuickSaveCatalogButton kind="place" label={d.vendor.shopName} meta={{address:d.vendor.address}} buttonText={hire?'เก็บผู้รับจ้างลงฐานข้อมูล':rent?'เก็บสถานที่/ผู้ให้เช่าลงฐานข้อมูล':'เก็บร้านค้าลงฐานข้อมูล'} onBeforeSave={()=>onQuickSaveVendor?.(d.vendor)}/></div>
 </details><div className="pw-table-scroll"><table className="pw-items"><thead><tr><th>{hire?'รายละเอียดงานจ้าง':rent?'รายละเอียดรายการเช่า':'ชื่อรายการ'}</th><th>จำนวน</th><th>หน่วย</th><th>ราคา / หน่วย</th><th>รวม (บาท)</th><th/></tr></thead><tbody>{d.items.map((item,i)=>{const isLump=item.pricingMode==='LUMP_SUM',subs=item.subItems??[],subDetails=item.subItemDetails??[],canSplitDash=/\s-\s|\n/.test(item.description);
 const patchSubDetail=(si:number,patch:{quantity?:number;unit?:string;unitPrice?:number;total?:number})=>update(n=>{
  const cur=n.caseInput.items[i];
  const len=(cur.subItems??[]).length;
  const details=Array.from({length:len},(_,idx)=>cur.subItemDetails?.[idx]??null);
  const next={...(details[si]??{}),...patch};
  if(next.quantity===undefined||Number.isNaN(next.quantity))delete next.quantity;
  if(!next.unit)delete next.unit;
  if(next.unitPrice===undefined||Number.isNaN(next.unitPrice))delete next.unitPrice;
  if(next.total===undefined||Number.isNaN(next.total))delete next.total;
  details[si]=Object.keys(next).length?next:null;
  cur.subItemDetails=details.some(Boolean)?details:undefined;
 });
 const subSum=subs.reduce((sum,_s,si)=>{
  const m=subDetails[si];
  if(!m)return sum;
  const t=m.total!==undefined&&m.total>0?m.total:(m.quantity&&m.unitPrice?m.quantity*m.unitPrice:0);
  return sum+t;
 },0);
 return <Fragment key={item.id}>
  <tr>
   <td>
    <textarea id={`pw-items.${i}.description`} aria-label={`รายการ ${i+1}`} rows={2} placeholder={hire?'ตัวอย่าง: จ้างเหมาซ่อมแซมเครื่องปรับอากาศ (กรอกงานจ้างจริง)':rent?'ตัวอย่าง: เช่าห้องประชุมพร้อมเครื่องเสียง 1 วัน (กรอกรายการเช่าจริง)':'ตัวอย่าง: ตลับเมตร (กรอกสินค้าจริง)'} value={item.description} onChange={e=>update(n=>{n.caseInput.items[i].description=e.target.value;})}/>
    <div style={{display:'flex',flexWrap:'wrap',gap:6,marginTop:5}}>
     <button type="button" onClick={()=>update(n=>{n.caseInput.items[i].subItems=[...(n.caseInput.items[i].subItems??[]),''];if(n.caseInput.items[i].subItemDetails)n.caseInput.items[i].subItemDetails!.push(null);})} style={{display:'inline-flex',alignItems:'center',gap:4,height:24,minHeight:24,padding:'0 8px',fontSize:11.5,borderRadius:6,border:'1px solid var(--t-border-strong, #CBD5E1)',background:'var(--t-surface, #FFFFFF)',color:'var(--t-ink-soft, #334155)',cursor:'pointer'}}><Plus size={12} strokeWidth={2}/>เพิ่มข้อย่อย{subs.length>0?` (${subs.length})`:''}</button>
     {canSplitDash&&<button type="button" title="แยกข้อความที่มีเครื่องหมาย - หรือขึ้นบรรทัดใหม่ ออกมาเป็นข้อย่อยอัตโนมัติ" onClick={()=>update(n=>{const raw=n.caseInput.items[i].description;const parts=raw.includes('\n')?raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean):raw.split(/\s+-\s+/).map(s=>s.trim()).filter(Boolean);if(parts.length>1){n.caseInput.items[i].description=parts[0];n.caseInput.items[i].subItems=[...(n.caseInput.items[i].subItems??[]),...parts.slice(1).map(s=>s.replace(/^[-•–—]\s*/,''))];}})} style={{display:'inline-flex',alignItems:'center',gap:4,height:24,minHeight:24,padding:'0 8px',fontSize:11.5,borderRadius:6,border:'1px dashed var(--t-accent-strong, #168055)',background:'var(--t-accent-soft, #ECFDF5)',color:'var(--t-accent-ink, #065F46)',cursor:'pointer'}}>แยกเป็นข้อย่อยอัตโนมัติ</button>}
    </div>
   </td>
   <td>
    <div style={{display:'grid',gap:4}}>
     <input id={`pw-items.${i}.quantity`} aria-label={`จำนวน ${i+1}`} type="number" step="any" value={item.quantity} onChange={e=>update(n=>{n.caseInput.items[i].quantity=Number(e.target.value);})}/>
     {item.durationQty&&item.durationQty>0?(
      <div style={{display:'flex',alignItems:'center',gap:3}}>
       <span style={{fontSize:11,fontWeight:700,color:'var(--t-accent, #1F5B48)'}}>×</span>
       <input aria-label={`จำนวนระยะเวลา ${i+1}`} type="number" step="any" min={0.01} value={item.durationQty} onChange={e=>update(n=>{n.caseInput.items[i].durationQty=Number(e.target.value)||undefined;})} style={{width:52,height:24,minHeight:24,fontSize:12,padding:'0 4px'}}/>
       <button type="button" title="ยกเลิกตัวคูณระยะเวลา/ครั้ง" onClick={()=>update(n=>{delete n.caseInput.items[i].durationQty;delete n.caseInput.items[i].durationUnit;})} style={{height:22,minHeight:22,padding:'0 5px',fontSize:11}}>×</button>
      </div>
     ):(
      <button type="button" title="เพิ่มตัวคูณระยะเวลา/จำนวนวัน เช่น 2 คัน × 7 วัน" onClick={()=>update(n=>{n.caseInput.items[i].durationQty=1;n.caseInput.items[i].durationUnit='วัน';})} style={{height:22,minHeight:22,padding:'0 5px',fontSize:10.5,borderRadius:5,border:'1px dashed var(--t-border-strong, #CBD5E1)',background:'transparent',color:'var(--t-muted, #64748B)',cursor:'pointer',whiteSpace:'nowrap'}}>+ × วัน/ครั้ง</button>
     )}
    </div>
   </td>
   <td>
    <div style={{display:'grid',gap:4}}>
     <input id={`pw-items.${i}.unit`} aria-label={`หน่วย ${i+1}`} type="text" value={item.unit} onChange={e=>update(n=>{n.caseInput.items[i].unit=e.target.value;})}/>
     {item.durationQty&&item.durationQty>0&&(
      <input aria-label={`หน่วยระยะเวลา ${i+1}`} type="text" placeholder="วัน/เดือน/ครั้ง" value={item.durationUnit??'วัน'} onChange={e=>update(n=>{n.caseInput.items[i].durationUnit=e.target.value;})} style={{height:24,minHeight:24,fontSize:12,padding:'0 5px'}}/>
     )}
    </div>
   </td>
   <td><div style={{display:'grid',gap:4}}>{isLump?<span style={{display:'inline-flex',alignItems:'center',justifyContent:'center',height:30,borderRadius:6,border:'1px dashed var(--t-border-strong, #CBD5E1)',background:'var(--t-surface-subtle, #F8FAFC)',color:'var(--t-muted, #64748B)',fontSize:11.5}}>เหมา (ไม่ระบุ)</span>:<input id={`pw-items.${i}.unitPrice`} aria-label={`ราคาต่อหน่วย ${i+1}`} type="number" step="any" value={item.unitPrice} onChange={e=>update(n=>{n.caseInput.items[i].unitPrice=Number(e.target.value);})}/>}<button type="button" onClick={()=>update(n=>{const cur=n.caseInput.items[i];if(cur.pricingMode==='LUMP_SUM'){cur.pricingMode='UNIT';}else{cur.pricingMode='LUMP_SUM';cur.lumpSumTotal=cur.lumpSumTotal??(Number(cur.quantity)*Number(cur.unitPrice)||0);}})} style={{height:22,minHeight:22,padding:'0 6px',fontSize:11,borderRadius:5,border:'1px solid var(--t-border-strong, #CBD5E1)',background:isLump?'var(--t-accent-soft, #ECFDF5)':'var(--t-surface, #FFFFFF)',color:isLump?'var(--t-accent-ink, #065F46)':'var(--t-muted, #475569)',cursor:'pointer'}}>{isLump?'เปลี่ยนเป็นคิดต่อหน่วย':'กรอกยอดรวมเอง'}</button></div></td>
   <td><div style={{display:'grid',gap:4}}>{isLump?<input id={`pw-items.${i}.lumpSumTotal`} aria-label={`ยอดรวม ${i+1}`} type="number" step="any" value={item.lumpSumTotal??0} onChange={e=>update(n=>{n.caseInput.items[i].lumpSumTotal=Number(e.target.value);})}/>:<span>{money(totals.lineTotals[i])}</span>}{subSum>0&&<button type="button" title="นำยอดรวมของข้อย่อยทั้งหมดมาตั้งเป็นยอดรวมรายการหลักนี้" onClick={()=>update(n=>{const cur=n.caseInput.items[i];cur.pricingMode='LUMP_SUM';cur.lumpSumTotal=Math.round(subSum*100)/100;})} style={{height:22,minHeight:22,padding:'0 6px',fontSize:10.5,borderRadius:5,border:'1px dashed var(--t-accent-strong, #168055)',background:'var(--t-accent-soft, #ECFDF5)',color:'var(--t-accent-ink, #065F46)',cursor:'pointer',whiteSpace:'nowrap'}}>ดึงยอดข้อย่อย ({money(subSum)})</button>}</div></td>
   <td><div style={{display:'inline-flex',gap:4,alignItems:'center'}}><QuickSaveCatalogButton kind="item" compact label={item.description} meta={{unit:item.unit,unitPrice:isLump?(Number(item.lumpSumTotal)||undefined):(Number(item.unitPrice)||undefined)}}/><button aria-label={`ลบรายการ ${i+1}`} disabled={d.items.length===1} onClick={()=>update(n=>{n.caseInput.items.splice(i,1);})}>×</button></div></td>
  </tr>
  {subs.map((sub,si)=>{
   const nested=/^\s{2,}|\t/.test(sub),cleanVal=nested?sub.replace(/^\s+/,''):sub;
   const meta=subDetails[si]??null;
   const autoSubTotal=meta?.total!==undefined?meta.total:(meta?.quantity&&meta?.unitPrice?Math.round(meta.quantity*meta.unitPrice*100)/100:undefined);
   return <tr key={`${item.id}-sub-${si}`} style={{background:'var(--t-surface-subtle, rgba(148,163,184,0.06))'}}>
    <td style={{paddingLeft:nested?30:14}}>
     <div style={{display:'flex',alignItems:'center',gap:4}}>
      <span style={{color:nested?'var(--t-accent-ink, #065F46)':'var(--t-muted, #64748B)',fontWeight:600,fontSize:12,minWidth:10,textAlign:'center'}}>{nested?'•':'-'}</span>
      <input aria-label={`ข้อย่อย ${i+1}.${si+1}`} value={cleanVal} placeholder={nested?`ข้อย่อยระดับ 2 เช่น รองรับไม่น้อยกว่า 320 คน`:`ข้อย่อยที่ ${si+1} เช่น กลองชุด 2 ชุด`} onChange={e=>update(n=>{const list=[...(n.caseInput.items[i].subItems??[])];list[si]=nested?`  ${e.target.value}`:e.target.value;n.caseInput.items[i].subItems=list;})} style={{flex:1,minWidth:0,height:28,minHeight:28,fontSize:12.5}}/>
      <button type="button" title={nested?'เลื่อนออกเป็นข้อย่อยระดับ 1':'ย่อหน้าเข้าเป็นข้อย่อยระดับ 2'} aria-label={nested?'เลื่อนออกระดับ 1':'ย่อหน้าเข้าระดับ 2'} onClick={()=>update(n=>{const list=[...(n.caseInput.items[i].subItems??[])];const cur=list[si]??'';list[si]=/^\s{2,}|\t/.test(cur)?cur.replace(/^\s+/,''):`  ${cur.trimStart()}`;n.caseInput.items[i].subItems=list;})} style={{display:'inline-flex',alignItems:'center',justifyContent:'center',height:26,minHeight:26,width:26,padding:0}}>{nested?<IndentDecrease size={13} strokeWidth={1.75}/>:<IndentIncrease size={13} strokeWidth={1.75}/>}</button>
      {!nested&&<button type="button" title="เพิ่มข้อย่อยซ้อนใต้ข้อนี้" aria-label={`เพิ่มข้อย่อยซ้อนใต้ข้อ ${i+1}.${si+1}`} onClick={()=>update(n=>{const cur=n.caseInput.items[i];const list=[...(cur.subItems??[])];list.splice(si+1,0,'  ');cur.subItems=list;if(cur.subItemDetails){const dl=[...cur.subItemDetails];dl.splice(si+1,0,null);cur.subItemDetails=dl;}})} style={{display:'inline-flex',alignItems:'center',justifyContent:'center',height:26,minHeight:26,width:26,padding:0}}><CornerDownRight size={13} strokeWidth={1.75}/></button>}
     </div>
    </td>
    <td><input aria-label={`จำนวนข้อย่อย ${i+1}.${si+1}`} type="number" step="any" placeholder="-" value={meta?.quantity??''} onChange={e=>patchSubDetail(si,{quantity:e.target.value===''?undefined:Number(e.target.value)})} style={{height:28,minHeight:28,fontSize:12.5}}/></td>
    <td><input aria-label={`หน่วยข้อย่อย ${i+1}.${si+1}`} type="text" placeholder="หน่วย" value={meta?.unit??''} onChange={e=>patchSubDetail(si,{unit:e.target.value||undefined})} style={{height:28,minHeight:28,fontSize:12.5}}/></td>
    <td><input aria-label={`ราคาข้อย่อย ${i+1}.${si+1}`} type="number" step="any" placeholder="-" value={meta?.unitPrice??''} onChange={e=>patchSubDetail(si,{unitPrice:e.target.value===''?undefined:Number(e.target.value)})} style={{height:28,minHeight:28,fontSize:12.5}}/></td>
    <td><input aria-label={`รวมข้อย่อย ${i+1}.${si+1}`} type="number" step="any" placeholder={autoSubTotal!==undefined?String(autoSubTotal):'-'} value={meta?.total??''} onChange={e=>patchSubDetail(si,{total:e.target.value===''?undefined:Number(e.target.value)})} style={{height:28,minHeight:28,fontSize:12.5}}/></td>
    <td><button type="button" aria-label={`ลบข้อย่อย ${i+1}.${si+1}`} onClick={()=>update(n=>{const cur=n.caseInput.items[i];const list=[...(cur.subItems??[])];list.splice(si,1);cur.subItems=list.length?list:undefined;if(cur.subItemDetails){const dl=[...cur.subItemDetails];dl.splice(si,1);cur.subItemDetails=dl.some(Boolean)?dl:undefined;}})} style={{height:26,minHeight:26,padding:'0 6px'}}>×</button></td>
   </tr>;
  })}
 </Fragment>;})}</tbody></table></div>
 <div className="pw-row" style={{gap:8,flexWrap:'wrap',alignItems:'center'}}><button type="button" onClick={()=>update(n=>{n.caseInput.items.push({id:crypto.randomUUID(),description:'',quantity:1,unit:hire?'งาน':rent?'รายการ':'ชิ้น',unitPrice:0});})}>{hire?'+ เพิ่มรายการงานจ้าง':rent?'+ เพิ่มรายการเช่า':'+ เพิ่มรายการสินค้า'}</button>{catalog.items.length>0&&<select aria-label="ดึงรายการจากฐานข้อมูล" value="" onChange={e=>{const picked=catalog.items.find(it=>it.id===e.target.value);if(!picked)return;update(n=>{const emptyIdx=n.caseInput.items.findIndex(it=>!it.description.trim()&&Number(it.unitPrice)===0);const row={description:picked.label,unit:picked.meta.unit||(hire?'งาน':rent?'รายการ':'ชิ้น'),unitPrice:picked.meta.unitPrice??0};if(emptyIdx>=0){n.caseInput.items[emptyIdx]={...n.caseInput.items[emptyIdx],...row};}else{n.caseInput.items.push({id:crypto.randomUUID(),quantity:1,...row});}});}} style={{maxWidth:240}}><option value="">ดึงรายการจากฐานข้อมูล ({catalog.items.length})</option>{catalog.items.map(it=><option key={it.id} value={it.id}>{it.label}{it.meta.unitPrice?` · ${money(it.meta.unitPrice)} บาท`:''}</option>)}</select>}<button type="button" onClick={()=>setPriceHistoryOpen(true)} style={{display:'inline-flex',alignItems:'center',gap:6}}><History size={14} strokeWidth={1.75}/>ดูประวัติราคาเคยซื้อ</button></div>
 {priceHistoryOpen&&<PriceHistoryModal onClose={()=>setPriceHistoryOpen(false)} onPickItem={picked=>update(n=>{const emptyIdx=n.caseInput.items.findIndex(it=>!it.description.trim()&&Number(it.unitPrice)===0);if(emptyIdx>=0){n.caseInput.items[emptyIdx]={...n.caseInput.items[emptyIdx],description:picked.description,unit:picked.unit,unitPrice:picked.unitPrice};}else{n.caseInput.items.push({id:crypto.randomUUID(),description:picked.description,quantity:1,unit:picked.unit,unitPrice:picked.unitPrice});}})}/>}
 <div className="pw-total" data-testid="totals"><strong>จำนวน {d.items.length} รายการ</strong><span>{hire?'มูลค่างานจ้าง ':rent?'มูลค่าเช่า ':'มูลค่าสินค้า '}{money(totals.subtotalExclVat)}</span><span>VAT 7% {money(totals.vatAmount)}</span><strong>รวมทั้งสิ้น {money(totals.grandTotal)} บาท</strong><p className={totals.error?'pw-error':undefined}>{totals.error||toThaiBahtText(totals.grandTotal)}</p></div>
 {(()=>{const mode=d.itemDisplayMode??'AUTO',scope=d.itemDetailScope??'COUNT_ONLY',style=d.itemListStyle??'NUMBERED',sa=d.specAttachment??{mode:'NONE' as const,title:'',sections:[]};
   const defaultAttachTitle=hire?'รายละเอียดขอบเขตของงานจ้างแนบท้าย':rent?'รายละเอียดเงื่อนไขและรายการเช่าแนบท้าย':'รายละเอียดคุณลักษณะเฉพาะแนบท้าย';
   const setSpecMode=(nextMode:'NONE'|'CREATE_DOC'|'UPLOAD_FILE')=>update(n=>{
     const cur=n.caseInput.specAttachment??{mode:'NONE' as const,title:'',sections:[]};
     const nextSections=nextMode==='CREATE_DOC'&&(!cur.sections||cur.sections.length===0)
       ? n.caseInput.items.map((it,idx)=>({id:crypto.randomUUID(),heading:`${idx+1}. ${it.description||'รายการที่ '+(idx+1)}${it.quantity?` จำนวน ${it.quantity} ${it.unit}`:''}`,details:''}))
       : (cur.sections??[]);
     n.caseInput.specAttachment={mode:nextMode,title:cur.title||defaultAttachTitle,sections:nextSections};
   });
   return <>
     <fieldset style={{marginTop:12}}>
       <legend>รายละเอียดตามเอกสารแนบท้าย (กรณีรายละเอียด{hire?'งานจ้าง':rent?'การเช่า':'สินค้า/ครุภัณฑ์'}ยาวมาก)</legend>
       <div className="pw-grid">
         <label className="pw-field pw-wide">
           <span>รูปแบบรายละเอียดหลัก</span>
           <select aria-label="รูปแบบรายละเอียดตามเอกสารแนบท้าย" value={sa.mode} onChange={e=>setSpecMode(e.target.value as 'NONE'|'CREATE_DOC'|'UPLOAD_FILE')}>
             <option value="NONE">ใช้รายการจากตารางด้านบนโดยตรง (ค่าเริ่มต้น)</option>
             <option value="CREATE_DOC">รายละเอียดตามเอกสารแนบท้าย · สร้างหน้าเอกสารในระบบ (ใส่หัวข้อและรายละเอียดเป็นข้อๆ)</option>
             <option value="UPLOAD_FILE">รายละเอียดตามเอกสารแนบท้าย · อัปโหลดไฟล์แนบท้าย (PDF / รูปภาพ)</option>
           </select>
         </label>
       </div>
       {sa.mode==='CREATE_DOC'&&<div style={{display:'grid',gap:10,marginTop:8}}>
         <div className="pw-row" style={{justifyContent:'space-between',alignItems:'flex-end',gap:8}}>
           <label className="pw-field pw-grow">
             <span>ชื่อหัวเรื่องเอกสารแนบท้าย</span>
             <input value={sa.title??''} placeholder={defaultAttachTitle} onChange={e=>update(n=>{if(!n.caseInput.specAttachment)n.caseInput.specAttachment={mode:'CREATE_DOC',title:'',sections:[]};n.caseInput.specAttachment.title=e.target.value;})}/>
           </label>
           <button type="button" onClick={()=>update(n=>{
             const cur=n.caseInput.specAttachment??{mode:'CREATE_DOC' as const,title:defaultAttachTitle,sections:[]};
             cur.sections=n.caseInput.items.map((it,idx)=>({
               id:crypto.randomUUID(),
               heading:`${idx+1}. ${it.description||'รายการที่ '+(idx+1)} จำนวน ${it.quantity} ${it.unit} เป็นเงิน ${money(totals.lineTotals[idx]??it.quantity*it.unitPrice)} บาท`,
               details:cur.sections?.[idx]?.details??'',
             }));
             n.caseInput.specAttachment={...cur,mode:'CREATE_DOC'};
           })} style={{display:'inline-flex',alignItems:'center',gap:5}}>
             <FilePlus2 size={14} strokeWidth={1.75}/>ดึงหัวข้อจากตารางรายการ
           </button>
         </div>
         {(sa.sections??[]).map((sec,idx)=><div key={sec.id} style={{padding:'10px 12px',borderRadius:8,border:'1px solid var(--t-border, #E4E4E7)',background:'var(--t-surface, #FFFFFF)',display:'grid',gap:8}}>
           <div className="pw-row" style={{justifyContent:'space-between',gap:8}}>
             <label className="pw-field pw-grow">
               <span>หัวข้อที่ {idx+1}</span>
               <input value={sec.heading} placeholder={`เช่น ${idx+1}. เครื่องคอมพิวเตอร์ All In One จำนวน 2 เครื่อง`} onChange={e=>update(n=>{const list=n.caseInput.specAttachment?.sections;if(list?.[idx])list[idx].heading=e.target.value;})}/>
             </label>
             <button type="button" aria-label={`ลบหัวข้อที่ ${idx+1}`} onClick={()=>update(n=>{n.caseInput.specAttachment?.sections?.splice(idx,1);})} style={{alignSelf:'flex-end',display:'inline-flex',alignItems:'center',gap:4}}>
               <Trash2 size={13} strokeWidth={1.75}/>ลบ
             </button>
           </div>
           <label className="pw-field">
             <span>รายละเอียดเป็นข้อๆ (ขึ้นบรรทัดใหม่ทีละข้อ เช่น - ข้อกำหนดที่ 1)</span>
             <textarea rows={4} value={sec.details} placeholder={'- คุณลักษณะหรือขอบเขตงานข้อย่อยที่ 1\n- คุณลักษณะหรือขอบเขตงานข้อย่อยที่ 2\n- เงื่อนไขการรับประกัน/การส่งมอบ'} onChange={e=>update(n=>{const list=n.caseInput.specAttachment?.sections;if(list?.[idx])list[idx].details=e.target.value;})}/>
           </label>
         </div>)}
         <div className="pw-row" style={{gap:8}}>
           <button type="button" onClick={()=>update(n=>{
             const cur=n.caseInput.specAttachment??{mode:'CREATE_DOC' as const,title:defaultAttachTitle,sections:[]};
             cur.sections=[...(cur.sections??[]),{id:crypto.randomUUID(),heading:`${(cur.sections?.length??0)+1}. `,details:''}];
             n.caseInput.specAttachment={...cur,mode:'CREATE_DOC'};
           })} style={{display:'inline-flex',alignItems:'center',gap:5}}>
             <Plus size={14} strokeWidth={1.75}/>เพิ่มหัวข้อรายละเอียดแนบท้าย
           </button>
           {onPreviewSpec&&<button type="button" onClick={onPreviewSpec} style={{display:'inline-flex',alignItems:'center',gap:5}}>
             <FileText size={14} strokeWidth={1.75}/>ดูตัวอย่างเอกสารแนบท้าย (ข้อ 4.1)
           </button>}
         </div>
       </div>}
       {sa.mode==='UPLOAD_FILE'&&<div style={{display:'grid',gap:8,marginTop:8}}>
         <label className="pw-field">
           <span>ชื่อเอกสารแนบท้าย (ใช้อ้างอิงในรายงานขอ{hire?'จ้าง':rent?'เช่า':'ซื้อ'} และใบสั่ง{hire?'จ้าง':rent?'เช่า':'ซื้อ'})</span>
           <input value={sa.title??''} placeholder={defaultAttachTitle} onChange={e=>update(n=>{if(!n.caseInput.specAttachment)n.caseInput.specAttachment={mode:'UPLOAD_FILE',title:'',sections:[]};n.caseInput.specAttachment.title=e.target.value;})}/>
         </label>
         <div className="pw-row" style={{gap:8,alignItems:'center',flexWrap:'wrap'}}>
           {onUploadSpecFiles&&<label className="pw-binder-upload" style={{display:'inline-flex',alignItems:'center',gap:6,padding:'6px 12px',borderRadius:7,fontSize:12.5,fontWeight:600}}>
             <Upload size={14} strokeWidth={1.75}/>
             <span>{uploadingSpec?'กำลังอัปโหลด…':'เลือกไฟล์เอกสารแนบท้าย (PDF / รูปภาพ)'}</span>
             <input type="file" accept=".pdf,image/*" multiple disabled={uploadingSpec} onChange={e=>{const picked=Array.from(e.target.files??[]);e.target.value='';if(picked.length)onUploadSpecFiles(picked);}}/>
           </label>}
           {onPreviewSpec&&specFiles.length>0&&<button type="button" onClick={onPreviewSpec} style={{display:'inline-flex',alignItems:'center',gap:5}}>
             <FileText size={14} strokeWidth={1.75}/>จัดการ/ดูไฟล์แนบ ({specFiles.length} ไฟล์)
           </button>}
         </div>
         {specFiles.length>0?<ul style={{margin:0,paddingLeft:18,fontSize:12,color:'var(--t-ink, #171717)'}}>{specFiles.map(f=><li key={f.id}>{f.label||f.originalName||f.name} ({f.pages} หน้า)</li>)}</ul>:<small className="pw-muted">ยังไม่มีไฟล์แนบท้ายในช่อง 4.1 — อัปโหลดไฟล์ PDF หรือรูปภาพเพื่อให้ระบบรวมเข้าเล่ม PDF อัตโนมัติ</small>}
       </div>}
     </fieldset>
     <div className="pw-grid" style={{marginTop:10}}>
       <label className="pw-field"><span>การแสดงรายการในเอกสารทั้งชุด (ค่าหลัก)</span><select aria-label="ขอบเขตการแสดงรายการในเอกสาร" value={scope} onChange={e=>update(n=>{n.caseInput.itemDetailScope=e.target.value as 'COUNT_ONLY'|'ALL_ITEMS';})}><option value="COUNT_ONLY">แสดงเฉพาะจำนวนรวม (เช่น จำนวน {d.items.length} รายการ · กะทัดรัด)</option><option value="ALL_ITEMS">แสดงรายการทั้งหมดพร้อมจำนวนและราคา (แบบชุดเอกสารละเอียด)</option></select></label>
       {scope==='ALL_ITEMS'?<label className="pw-field"><span>รูปแบบการจัดวางรายการ (ค่าหลัก)</span><select aria-label="รูปแบบการจัดวางรายการ" value={style} onChange={e=>update(n=>{n.caseInput.itemListStyle=e.target.value as 'NUMBERED'|'TABLE';})}><option value="NUMBERED">แสดงเป็นข้อ (รายการที่ ๑, รายการที่ ๒, ...)</option><option value="TABLE">แสดงเป็นตาราง (ลำดับ · รายการ · จำนวน · ราคา)</option></select></label>:<div/>}
       <label className="pw-field pw-wide"><span>การแสดงรายการในข้อ 2 (รายงานขอ{hire?'จ้าง':rent?'เช่า':'ซื้อ'} 6.1)</span><select aria-label="การแสดงรายการในข้อ 2" value={mode} onChange={e=>update(n=>{n.caseInput.itemDisplayMode=e.target.value as 'AUTO'|'INLINE'|'ATTACHED';})}><option value="AUTO">อัตโนมัติ (พิมพ์ในข้อ 2 เมื่อไม่เกิน 3 รายการ / แนบท้ายเมื่อยาวกว่า)</option><option value="INLINE">พิมพ์รายการในข้อ 2 โดยตรง</option><option value="ATTACHED">แนบตารางท้ายเอกสาร</option></select></label>
     </div>
     {(()=>{
       const overrides=d.docItemDisplayOverrides??{};
       const docChoices:Array<{id:'1'|'2'|'6.1'|'8'|'13';label:string}>=[
         {id:'1',label:'เอกสาร 1 · บันทึกขออนุมัติจัดซื้อ/จัดจ้าง'},
         {id:'2',label:'เอกสาร 2 · มอบหมาย / คำสั่งกำหนดคุณลักษณะ'},
         {id:'6.1',label:`เอกสาร 6.1 · รายงานขอ${hire?'จ้าง':rent?'เช่า':'ซื้อ'}`},
         {id:'8',label:'เอกสาร 8 · ประกาศผู้ชนะการเสนอราคา'},
         {id:'13',label:'เอกสาร 13 · ขออนุมัติเบิกจ่ายเงิน'},
       ];
       const activeOverrideCount=docChoices.filter(c=>overrides[c.id]&&overrides[c.id]!=='INHERIT').length;
       return <details open={activeOverrideCount>0} style={{marginTop:10,padding:'10px 12px',borderRadius:8,border:'1px solid var(--t-border, #E2E8F0)',background:'var(--t-surface-subtle, #F8FAFC)'}}>
         <summary style={{cursor:'pointer',fontWeight:600,fontSize:13,display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}>
           <span>กำหนดรูปแบบรายการแยกตามเอกสารแต่ละฉบับ {activeOverrideCount>0?`(กำหนดแยกไว้ ${activeOverrideCount} ฉบับ)`:'(ใช้ค่าหลักทั้งชุด)'}</span>
         </summary>
         <div className="pw-grid" style={{marginTop:10}}>
           {docChoices.map(doc=>{
             const val=overrides[doc.id]??'INHERIT';
             return <label key={doc.id} className="pw-field">
               <span>{doc.label}</span>
               <select aria-label={`รูปแบบรายการ ${doc.label}`} value={val} onChange={e=>{
                 const nextVal=e.target.value as 'INHERIT'|'COUNT_ONLY'|'ALL_ITEMS_NUMBERED'|'ALL_ITEMS_TABLE';
                 update(n=>{
                   const cur={...(n.caseInput.docItemDisplayOverrides??{})};
                   if(nextVal==='INHERIT')delete cur[doc.id];
                   else cur[doc.id]=nextVal;
                   n.caseInput.docItemDisplayOverrides=Object.keys(cur).length?cur:undefined;
                 });
               }}>
                 <option value="INHERIT">ตามค่าหลักทั้งชุด ({scope==='COUNT_ONLY'?'เฉพาะจำนวนรวม':style==='TABLE'?'รายการทั้งหมด · ตาราง':'รายการทั้งหมด · เป็นข้อ'})</option>
                 <option value="COUNT_ONLY">แสดงเฉพาะจำนวนรวม (เช่น จำนวน {d.items.length} รายการ)</option>
                 <option value="ALL_ITEMS_NUMBERED">แสดงรายการทั้งหมด · แบบข้อ (รายการที่ ๑, ๒, ...)</option>
                 <option value="ALL_ITEMS_TABLE">แสดงรายการทั้งหมด · แบบตาราง</option>
               </select>
             </label>;
           })}
         </div>
         {activeOverrideCount>0&&<div style={{marginTop:8,display:'flex',justifyContent:'flex-end'}}>
           <button type="button" onClick={()=>update(n=>{n.caseInput.docItemDisplayOverrides=undefined;})} style={{fontSize:12,padding:'4px 10px'}}>รีเซ็ตทุกฉบับให้ใช้ค่าหลักทั้งชุด</button>
         </div>}
       </details>;
     })()}
     <div style={{marginTop:10,display:'flex',flexDirection:'column',gap:8,padding:'10px 12px',borderRadius:9,border:'1px solid var(--t-border, #D8E0E8)',background:'var(--t-surface, #F8FAFC)'}}>
       <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}>
         <span style={{display:'inline-flex',alignItems:'center',gap:6,fontWeight:600,fontSize:13,color:'var(--t-ink, #1E293B)'}}>
           <FileText size={14} strokeWidth={1.75}/>
           เงื่อนไขของงาน{hire?'จ้าง':rent?'เช่า':'ซื้อ'}เพิ่มเติม (เอกสาร 4.1 TOR ข้อ 4.2.3 เป็นต้นไป)
         </span>
         <button
           type="button"
           onClick={()=>update(n=>{n.caseInput.torExtraConditions=[...(n.caseInput.torExtraConditions??[]),''];})}
           style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:12,padding:'4px 10px'}}
         >
           <Plus size={13} strokeWidth={1.75}/> เพิ่มข้อ 4.2.{3+(d.torExtraConditions?.length??0)}
         </button>
       </div>
       <TorPresetPicker
         currentClauses={d.torExtraConditions??[]}
         onApply={next=>update(n=>{n.caseInput.torExtraConditions=next.length?next:undefined;})}
       />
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
   </>;})()}</section>;
}
