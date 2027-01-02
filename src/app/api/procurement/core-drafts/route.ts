import {z} from 'zod';
import {requireUser} from '@/lib/auth';
import {DuplicateNumberError} from '@/lib/db';
import {bindProcurementCoreDrafts,listCoreDraftBindings,saveProcurementDraftPageFit,CoreSyncConflict} from '@/lib/procurement/core/bindings';
import {documentSchema} from '@/lib/document';
import {ConflictError} from '@/lib/procurement/storage/sqlite';
import {guardExportRequest,readExportJson,exportFailure,PRIVATE_HEADERS} from '@/lib/procurement/exporters/api';
import {CORE_DOC_IDS} from '@/lib/procurement/core/mapper';
export const runtime='nodejs';
export async function GET(request:Request){
  try{await requireUser();}catch{return Response.json({error:'กรุณาเข้าสู่ระบบใหม่'},{status:401,headers:PRIVATE_HEADERS});}
  try{const id=z.string().min(1).max(200).parse(new URL(request.url).searchParams.get('caseId'));return Response.json(listCoreDraftBindings(id),{headers:PRIVATE_HEADERS});}catch(e){return exportFailure(e);}
}
export async function POST(request:Request){
  try{
    await guardExportRequest(request);
    const raw=await readExportJson(request);
    if(raw&&typeof raw==='object'&&(raw as {mode?:unknown}).mode==='page-fit'){
      const pfInput=z.object({mode:z.literal('page-fit'),caseId:z.string().min(1).max(200),docId:z.enum(CORE_DOC_IDS),pageFit:documentSchema.shape.pageFit}).parse(raw);
      return Response.json(saveProcurementDraftPageFit(pfInput.caseId,pfInput.docId,pfInput.pageFit),{headers:PRIVATE_HEADERS});
    }
    const input=z.object({caseId:z.string().min(1).max(200),caseVersion:z.number().int().positive(),mode:z.enum(['create','sync']),expectedVersions:z.record(z.string(),z.number().int().positive()).optional(),docIds:z.array(z.enum(CORE_DOC_IDS)).max(20).optional(),skipEditedInCore:z.boolean().optional(),allowDuplicateNumber:z.boolean().optional()}).parse(raw);
    return Response.json(await bindProcurementCoreDrafts(input.caseId,input.caseVersion,input.mode,input.expectedVersions,{docIds:input.docIds,skipEditedInCore:input.skipEditedInCore,allowDuplicateNumber:input.allowDuplicateNumber}),{headers:PRIVATE_HEADERS});
  }catch(e){
    if(e instanceof DuplicateNumberError)return Response.json({error:e.message,code:e.code},{status:409,headers:PRIVATE_HEADERS});
    if(e instanceof ConflictError||e instanceof CoreSyncConflict)return Response.json({error:e.message},{status:409,headers:PRIVATE_HEADERS});
    return exportFailure(e);
  }
}
