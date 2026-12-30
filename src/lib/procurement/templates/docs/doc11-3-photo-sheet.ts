import {documentModel, cluster, inspectorSignatures, text, type TemplateContext} from '../helpers';
import {resolvePhotosPerPage} from '../../../appendix-layout';
import type {DocumentPage} from '../ir';
export function buildDoc113(x: TemplateContext) {
  const caption = text(x.c.attachments.photoCaptionOverride ?? `${x.title} จำนวน ${x.count} รายการ`);
  const photos = x.c.attachments.photoPaths;
  const layout = x.c.attachments.photoLayout ?? 'auto';
  const perPage = resolvePhotosPerPage(layout, photos.length, 'procurement');
  const columns = layout === '1-per-page' || layout === 'stack' || layout === '3-stack'
    ? 1
    : layout === '6-grid-3x2'
      ? 3
      : layout === 'auto' && photos.length <= 2
        ? 1
        : 2;
  const maxHeightCm = perPage >= 6 ? 5.2 : perPage === 3 && layout === '3-stack' ? 5.2 : perPage === 1 ? 14 : photos.length <= 2 && layout === 'auto' ? 9.5 : 8.5;
  const pages: DocumentPage[] = [];
  for (let start = 0; start < Math.max(photos.length, 1); start += perPage) {
    const batch = photos.slice(start, start + perPage);
    pages.push({purpose: 'photos', ...(start ? {heading: ['รูปภาพประกอบ (ต่อ)', caption]} : {}), blocks: [{kind: 'photo-grid', photos: batch.map((source, i) => ({source, alt: text(`ภาพประกอบ ${start + i + 1} ${caption}`)})), columns, maxHeightCm}]});
  }
  pages[pages.length - 1].blocks.push(cluster(['ขอรับรองว่าเป็นเอกสารที่ถูกต้อง'], inspectorSignatures(x)));
  const doc = documentModel(x, '11.3', 'PHOTO_SHEET', 'รูปภาพประกอบ', []);
  doc.header.lines.push(caption);
  doc.pages = pages;
  return doc;
}
