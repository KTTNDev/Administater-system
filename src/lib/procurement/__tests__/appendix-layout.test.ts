import { describe, expect, it } from 'vitest';
import {
  APPENDIX_LAYOUTS,
  resolveAppendixSheetClass,
  resolvePhotoSheetClass,
  resolvePhotosPerPage,
} from '../../appendix-layout';
import { documentSchema } from '../../document';
import { documentHtml } from '../../render-document';
import { mapProcurementCaseToDrafts, syncProcurementDraft } from '../core/mapper';
import { defaultAgency } from '../presets/default-agency';
import { templateFixture } from './templates-fixtures';

const TEST_ASSETS = {
  regular: '',
  bold: '',
  garuda: '',
  routingStamp: '',
  copyMark: '',
};

function makeAppendixImages(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    name: `photo-${i + 1}.jpg`,
    mime: 'image/jpeg' as const,
    bytes: 1024,
    width: 1200,
    height: 900,
    caption: `คำบรรยาย ${i + 1}`,
    widthMm: 150,
  }));
}

describe('appendix-layout (1 to 6 photos per A4 sheet)', () => {
  it('resolves photos per page for all 9 layouts across modes', () => {
    expect(resolvePhotosPerPage('auto', 2, 'procurement')).toBe(2);
    expect(resolvePhotosPerPage('auto', 5, 'procurement')).toBe(4);
    expect(resolvePhotosPerPage('auto', 6, 'appendix')).toBe(2);
    expect(resolvePhotosPerPage('1-per-page', 6, 'procurement')).toBe(1);
    expect(resolvePhotosPerPage('stack', 6, 'procurement')).toBe(2);
    expect(resolvePhotosPerPage('columns', 6, 'procurement')).toBe(2);
    expect(resolvePhotosPerPage('3-stack', 6, 'procurement')).toBe(3);
    expect(resolvePhotosPerPage('3-top1-bottom2', 6, 'procurement')).toBe(3);
    expect(resolvePhotosPerPage('4-grid', 6, 'procurement')).toBe(4);
    expect(resolvePhotosPerPage('6-grid-2x3', 6, 'procurement')).toBe(6);
    expect(resolvePhotosPerPage('6-grid-3x2', 6, 'procurement')).toBe(6);
  });

  it('renders Core appendix sheets with correct page counts for 1, 2, 3, 4, and 6 photos per page', () => {
    const images = makeAppendixImages(6);
    const sources = Object.fromEntries(images.map(img => [img.id, 'data:image/jpeg;base64,/9j/']));

    const cases: Array<[typeof APPENDIX_LAYOUTS[number], number, string]> = [
      ['1-per-page', 6, 'single-image'],
      ['stack', 3, 'landscape-pair'],
      ['columns', 3, 'portrait-pair'],
      ['3-stack', 2, 'grid-3-stack'],
      ['3-top1-bottom2', 2, 'grid-3-top1-bottom2'],
      ['4-grid', 2, 'grid-4'],
      ['6-grid-2x3', 1, 'grid-6-2x3'],
      ['6-grid-3x2', 1, 'grid-6-3x2'],
    ];

    for (const [layout, expectedSheets, expectedClass] of cases) {
      const draft = documentSchema.parse({
        type: 'internal',
        subject: 'ทดสอบแนบรูป',
        appendixLayout: layout,
        appendixImages: images,
      });
      const html = documentHtml(draft, TEST_ASSETS, sources);
      const sheetMatches = html.match(/<section class="appendix-sheet /g) ?? [];
      expect(sheetMatches.length).toBe(expectedSheets);
      expect(html).toContain(`appendix-sheet ${expectedClass}`);
    }
  });

  it('maps and syncs procurement photoLayout into Doc 11.3 and renders 6 photos on 1 A4 sheet', () => {
    const input = templateFixture(22890);
    input.attachments.photoLayout = '6-grid-2x3';
    const mapped = mapProcurementCaseToDrafts(input, defaultAgency);
    const doc113 = mapped.find(d => d.docId === '11.3')!;
    expect(doc113.draft.appendixLayout).toBe('6-grid-2x3');

    const images = makeAppendixImages(6);
    const sources = Object.fromEntries(images.map(img => [img.id, 'data:image/jpeg;base64,/9j/']));
    const html = documentHtml({ ...doc113.draft, appendixImages: images }, TEST_ASSETS, sources);
    const sheetMatches = html.match(/<section class="appendix-sheet procurement-photo-sheet /g) ?? [];
    expect(sheetMatches.length).toBe(1);
    expect(html).toContain('photo-layout-6-2x3');

    // Syncing a changed photoLayout updates an existing Doc 11.3 Core draft.
    const nextInput = structuredClone(input);
    nextInput.attachments.photoLayout = '3-top1-bottom2';
    const next113 = mapProcurementCaseToDrafts(nextInput, defaultAgency).find(d => d.docId === '11.3')!;
    const synced = syncProcurementDraft({ ...doc113.draft, appendixImages: images }, next113.draft);
    expect(synced.appendixLayout).toBe('3-top1-bottom2');
    expect(synced.appendixImages.length).toBe(6);
  });

  it('keeps backward compatibility with legacy auto/stack/columns values', () => {
    expect(resolvePhotoSheetClass('auto', 2)).toBe('photo-layout-2-stack');
    expect(resolvePhotoSheetClass('auto', 4)).toBe('photo-columns photo-layout-4');
    expect(resolveAppendixSheetClass('auto', ['landscape', 'landscape'])).toBe('landscape-pair');
    expect(resolveAppendixSheetClass('auto', ['portrait', 'portrait'])).toBe('portrait-pair');
    expect(resolveAppendixSheetClass('auto', ['landscape', 'portrait'])).toBe('mixed-pair');
  });
});
