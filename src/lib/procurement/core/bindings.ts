import 'server-only';
import {randomUUID} from 'node:crypto';
import {db,readDraft,writeDraftBatch} from '../../db';
import type {Draft, SavedDraft} from '../../document';
import {appendixImageTable} from '../../appendix';
import {prepareInspectionPhotos} from '../media/photo-processor';
import {buildAllCoreDocumentModels} from '../templates/build-all';
import {computeProcurementCase} from '../calculations';
import {ProcurementCaseInputSchema} from '../schema';
import {sqliteRepository,ConflictError} from '../storage/sqlite';
import {domainSql} from '../storage/sql-schema';
import {cleanForExport} from '../workspace/model';
import {CORE_DOC_IDS,mapProcurementCaseToDrafts,syncProcurementDraft} from './mapper';
import type {GeneratedDocId} from '../templates/ir';
import {CoreBindingSchema,type CoreBinding} from './model';
export {CoreBindingSchema} from './model';
export type LinkedCoreDraft=CoreBinding&{draft:SavedDraft|null;editedInCore:boolean;localFileWarning?:string|null};
export class CoreSyncConflict extends Error {}
function connection(){const c=db();c.exec(`CREATE TABLE IF NOT EXISTS procurement_core_drafts (${domainSql.procurement_core_drafts})`);const cols=c.prepare('PRAGMA table_info(procurement_core_drafts)').all() as Array<{name:string}>;if(!cols.some(col=>col.name==='synced_draft_version'))c.exec('ALTER TABLE procurement_core_drafts ADD COLUMN synced_draft_version INTEGER');return c;}
export function listCoreDraftBindings(caseId:string):LinkedCoreDraft[]{
  return connection().prepare('SELECT * FROM procurement_core_drafts WHERE case_id=?').all(caseId).map(row=>{
    const link=CoreBindingSchema.parse(row);
    let draft:SavedDraft|null=null;
    // A soft-deleted document remains bound, so create cannot silently replace it.
    if(db().prepare('SELECT id FROM documents WHERE id=? AND deleted_at IS NULL').get(link.draft_id))draft=readDraft(link.draft_id);
    const syncedVer=link.synced_draft_version??null;
    const editedInCore=Boolean(draft&&(syncedVer!==null?draft.version>syncedVer:draft.version>1));
    return {...link,synced_draft_version:syncedVer,editedInCore,draft};
  }).sort((a,b)=>CORE_DOC_IDS.indexOf(a.doc_id)-CORE_DOC_IDS.indexOf(b.doc_id));
}

/** Creates missing links once, or explicitly refreshes existing content. Whole bundle is atomic. */
export async function bindProcurementCoreDrafts(caseId:string,caseVersion:number,mode:'create'|'sync',expectedVersions:Partial<Record<GeneratedDocId,number>>={},options:{docIds?:readonly GeneratedDocId[];skipEditedInCore?:boolean;allowDuplicateNumber?:boolean}={}) {
  const record=sqliteRepository.getCase(caseId);
  if(!record)throw new Error('ไม่พบงานจัดซื้อจัดจ้าง');
  if(record.version!==caseVersion)throw new ConflictError();
  const input=ProcurementCaseInputSchema.parse(cleanForExport(record.caseInput));
  const mapped=mapProcurementCaseToDrafts(input,record.agency);
  const links=listCoreDraftBindings(caseId),byDoc=new Map(links.map(link=>[link.doc_id,link]));
  const selectedSet=options.docIds?new Set(options.docIds):null;
  const targetMapped=selectedSet?mapped.filter(item=>selectedSet.has(item.docId)):mapped;
  if(links.some(link=>!link.draft&&targetMapped.some(m=>m.docId===link.doc_id)))throw new CoreSyncConflict('มีร่างที่ผูกไว้อยู่ในถังขยะ กรุณากู้คืนร่างเดิมก่อนสร้างหรืออัปเดต');
  if(mode==='sync'&&!selectedSet&&links.length!==CORE_DOC_IDS.length)throw new CoreSyncConflict('กรุณาสร้างร่างเอกสารทั้ง 15 ฉบับก่อนอัปเดต');

  const work=targetMapped.filter(item=>{
    const linked=byDoc.get(item.docId);
    if(!linked)return true;
    if(mode!=='sync')return false;
    if(options.skipEditedInCore&&linked.editedInCore)return false;
    return true;
  });
  if(mode==='sync')for(const item of work){const link=byDoc.get(item.docId);if(link&&expectedVersions[link.doc_id]!==undefined&&expectedVersions[link.doc_id]!==link.draft!.version)throw new CoreSyncConflict('ร่างหนังสือเปลี่ยนไปแล้ว กรุณาโหลดรายการล่าสุดและตรวจทานก่อนอัปเดต');}
  const photos:Array<{meta:Draft['appendixImages'][number];buffer:Buffer}>=[];
  const linked113=byDoc.get('11.3');
  const shouldImportPhotos=work.some(item=>item.docId==='11.3')&&(
    !linked113||
    (record.caseInput.attachments.photoPaths.length>0&&(
      (linked113.draft?.appendixImages.length??0)===0||
      (!linked113.editedInCore&&(linked113.draft?.appendixImages.length??0)!==record.caseInput.attachments.photoPaths.length)||
      Boolean(options.docIds?.includes('11.3'))
    ))
  );
  if(shouldImportPhotos){
    const c=computeProcurementCase(cleanForExport(record.caseInput));
    const model=buildAllCoreDocumentModels(c,record.agency).find(model=>model.docId==='11.3')!;
    if(c.attachments.photoPaths.length>50)throw new Error('Core Draft รองรับภาพแนบท้ายไม่เกิน 50 ภาพ กรุณาลดจำนวนภาพก่อนสร้างร่าง');
    const prepared=await prepareInspectionPhotos(model);
    let total=0;
    for(const [index,source] of c.attachments.photoPaths.entries()){
      const image=prepared.get(source)!;total+=image.buffer.length;
      if(image.buffer.length>10*1024*1024||total>100*1024*1024)throw new Error('รูปภาพเกินขนาดที่ Core Draft รองรับ');
      photos.push({buffer:image.buffer,meta:{id:randomUUID(),name:`ภาพประกอบ ${index+1}.jpg`,mime:'image/jpeg',bytes:image.buffer.length,width:image.width,height:image.height,caption:c.attachments.photoCaptionOverride??'',widthMm:image.width>=image.height?165:80}});
    }
    work.find(item=>item.docId==='11.3')!.draft.appendixImages=photos.map(photo=>photo.meta);
  }
  if(!work.length)return links;
  if(photos.length)appendixImageTable();
  const saved=writeDraftBatch(work.map(item=>{
    const linked=byDoc.get(item.docId);
    const reservationOwner={caseId,docId:item.docId};
    const allowDuplicateNumber=options.allowDuplicateNumber;
    if(!linked)return {input:item.draft,reservationOwner,allowDuplicateNumber};
    const synced=syncProcurementDraft(linked.draft!,item.draft);
    if(item.docId==='11.3'&&photos.length>0)synced.appendixImages=photos.map(photo=>photo.meta);
    return {input:synced,id:linked.draft_id,version:linked.draft!.version,reservationOwner,allowDuplicateNumber};
  }),saved=>{
    // Check source/link versions after acquiring the write lock as well as before async photo work.
    const latest=sqliteRepository.getCase(caseId);
    if(!latest||latest.version!==caseVersion)throw new ConflictError();
    const now=new Date().toISOString();
    for(const [i,item] of work.entries()){
      const old=byDoc.get(item.docId);
      if(old){
        const changed=connection().prepare('UPDATE procurement_core_drafts SET source_version=?,synced_draft_version=?,synced_at=? WHERE id=? AND draft_id=? AND source_version=? AND synced_at=?').run(caseVersion,saved[i].version,now,old.id,old.draft_id,old.source_version,old.synced_at);
        if(!changed.changes)throw new CoreSyncConflict('การเชื่อมโยงถูกแก้ไขจากหน้าต่างอื่น กรุณาโหลดรายการล่าสุด');
      }else connection().prepare('INSERT INTO procurement_core_drafts (id,case_id,doc_id,draft_id,copies,source_version,synced_draft_version,synced_at) VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),caseId,item.docId,saved[i].id,item.copies,caseVersion,saved[i].version,now);
    }
    for(const photo of photos)db().prepare('INSERT INTO document_appendix_images VALUES(?,?,?,?,?,?,?)').run(photo.meta.id,photo.meta.name,photo.meta.mime,photo.meta.width,photo.meta.height,photo.buffer,now);
  });
  const warnings=new Map(saved.map(draft=>[draft.id,draft.localFileWarning]));
  return listCoreDraftBindings(caseId).map(link=>({...link,localFileWarning:warnings.get(link.draft_id)}));
}

/** Updates only presentation pageFit without falsely marking an untouched draft as editedInCore. */
export function saveProcurementDraftPageFit(caseId:string,docId:GeneratedDocId,pageFit:Draft['pageFit']){
  const links=listCoreDraftBindings(caseId);
  const target=links.find(l=>l.doc_id===docId);
  if(!target?.draft)throw new Error(`ไม่พบร่างเอกสาร ${docId}`);
  const wasEdited=target.editedInCore;
  const {id,version,createdAt,updatedAt,...rest}=target.draft;
  void createdAt;void updatedAt;
  const [saved]=writeDraftBatch([{
    id,
    version,
    input:{...rest,pageFit},
    reservationOwner:{caseId,docId},
    allowDuplicateNumber:true,
  }],savedList=>{
    if(!wasEdited){
      connection().prepare('UPDATE procurement_core_drafts SET synced_draft_version=? WHERE id=?').run(savedList[0].version,target.id);
    }
  });
  return saved;
}
