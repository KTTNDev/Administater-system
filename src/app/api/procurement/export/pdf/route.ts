import {z} from 'zod';
import {archiveProcurementAssets} from '@/lib/handover-archive/archive-service';
import {guardExportRequest,readExportJson,exportFailure,PRIVATE_HEADERS,contentDisposition} from '@/lib/procurement/exporters/api';
import {PdfBinderOptionsSchema} from '@/lib/procurement/exporters/profiles';
import {coreOutputFields} from '@/lib/procurement/core/output-schema';
import {buildProcurementExportFilename} from '@/lib/export-filename';
import {sqliteRepository} from '@/lib/procurement/storage/sqlite';
export const runtime='nodejs';
const schema=z.object({...coreOutputFields,options:PdfBinderOptionsSchema}).strict();
export async function POST(request:Request){try{
 if(process.env.NEXT_PUBLIC_APP_MODE==='INVENTORY_ONLY'){
  return Response.json({error:'การพิมพ์ PDF รองรับเฉพาะโหมด PC Local กรุณาสั่งพิมพ์จากเครื่องคอมพิวเตอร์สำนักงาน'},{status:501,headers:PRIVATE_HEADERS});
 }
 await guardExportRequest(request);
 const {corePdfBinder}=await import('@/lib/procurement/core/output');
 const input=schema.parse(await readExportJson(request)),result=await corePdfBinder(input,input.options);
 const rec=sqliteRepository.getCase(input.caseId);
 let pdfFilename='แฟ้มรวม_จัดซื้อจัดจ้าง.pdf';
 if(rec){
  const ci=rec.caseInput;
  const shortTitle=ci.projectTitleShort?.trim()||ci.budgetLine.projectItemName?.trim()||ci.budgetLine.categoryType?.trim()||'จัดซื้อจัดจ้าง';
  pdfFilename=input.options.profile.mode==='SINGLE_DOC'
   ? buildProcurementExportFilename({docId:input.options.profile.docId,procurementType:ci.procurementType,doc2Format:ci.docs.doc2_assignSpec?.docFormat,shortTitle,fiscalYearBE:ci.budgetLine.fiscalYearBE,ext:'pdf'})
   : buildProcurementExportFilename({bundleKind:'PDF_BINDER',procurementType:ci.procurementType,shortTitle,fiscalYearBE:ci.budgetLine.fiscalYearBE,ext:'pdf'});
 }
 try{
  if(rec){
   if(input.options.profile.mode==='SINGLE_DOC'){
    archiveProcurementAssets(rec,{singlePdf:{docId:input.options.profile.docId,title:pdfFilename.replace(/\.pdf$/i,''),bytes:result.bytes}});
   }else{
    archiveProcurementAssets(rec,{binderPdf:{filename:pdfFilename,bytes:result.bytes}});
   }
  }
 }catch{}
 return new Response(new Uint8Array(result.bytes),{headers:{...PRIVATE_HEADERS,'Content-Type':'application/pdf','Content-Disposition':contentDisposition(pdfFilename),'X-Page-Count':String(result.pageCount),'X-External-File-Count':String(result.externalFileCount),'X-Document-Engine':'core-draft'}});
}catch(error){return exportFailure(error);}}
