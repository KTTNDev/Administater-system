import {NextResponse} from 'next/server';
import {CatalogKindSchema} from '@/lib/form-catalog';
import {deleteFormCatalog, listFormCatalog, upsertFormCatalog} from '@/lib/form-catalog-db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const {searchParams} = new URL(request.url);
    const kindParam = searchParams.get('kind');
    const kind = kindParam ? CatalogKindSchema.parse(kindParam) : undefined;
    return NextResponse.json({entries: listFormCatalog(kind)});
  } catch (error) {
    return NextResponse.json(
      {error: error instanceof Error ? error.message : 'ไม่สามารถโหลดฐานข้อมูลรายการได้'},
      {status: 400},
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (Array.isArray(body?.entries)) {
      const saved = body.entries.map((item: unknown) => upsertFormCatalog(item));
      return NextResponse.json({entries: saved});
    }
    const entry = upsertFormCatalog(body);
    return NextResponse.json({entry});
  } catch (error) {
    return NextResponse.json(
      {error: error instanceof Error ? error.message : 'บันทึกรายการลงฐานข้อมูลไม่สำเร็จ'},
      {status: 400},
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const {searchParams} = new URL(request.url);
    const id = searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({error: 'ไม่พบรหัสรายการที่ต้องการลบ'}, {status: 400});
    }
    const deleted = deleteFormCatalog(id);
    return NextResponse.json({deleted});
  } catch (error) {
    return NextResponse.json(
      {error: error instanceof Error ? error.message : 'ลบรายการไม่สำเร็จ'},
      {status: 400},
    );
  }
}
