import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import {createSharedMirrorRenderer} from '../shared-mirror-renderer';
import {listSpendingPlanCoreBindings, listSpendingPlans} from './storage';
import {buildUnifiedFilename} from '../export-filename';
import {MIRROR_CATEGORIES, mirrorCategoryDir} from '../mirror-paths';

export interface SpendingPlanMirrorOptions {
  targetRoot: string;
  includeWord: boolean;
  includePdf: boolean;
  planId?: string;
}

export interface SpendingPlanMirrorResult {
  targetRoot: string;
  baseDir: string;
  plansProcessed: number;
  filesWritten: number;
  filesSkipped: number;
  errors: Array<{planTitle: string; item: string; message: string}>;
  durationMs: number;
  syncedAt: string;
}

interface MirrorMeta {
  schemaVersion: 1;
  items: Record<string, {version?: number; updatedAt?: string; wordFile?: string; pdfFile?: string}>;
}

function safeSegment(value: string, maxLen = 72): string {
  let clean = String(value || '')
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, maxLen)
    .replace(/[. ]+$/g, '');
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(clean)) {
    clean = '_' + clean;
  }
  return clean || 'ไม่ระบุชื่อ';
}

function atomicWrite(targetPath: string, data: Buffer | string): void {
  fs.mkdirSync(path.dirname(targetPath), {recursive: true});
  const tmp = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, targetPath);
  } catch (err) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      // ignore
    }
    throw err;
  }
}

function readMeta(metaPath: string): MirrorMeta {
  try {
    const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    if (parsed && parsed.schemaVersion === 1 && parsed.items && typeof parsed.items === 'object') {
      return parsed as MirrorMeta;
    }
  } catch {
    // ignore
  }
  return {schemaVersion: 1, items: {}};
}

export async function mirrorSpendingPlansToDisk(
  options: SpendingPlanMirrorOptions,
): Promise<SpendingPlanMirrorResult> {
  const started = Date.now();
  const baseDir = options.targetRoot;
  fs.mkdirSync(baseDir, {recursive: true});

  const allPlans = listSpendingPlans();
  const targetPlans = options.planId
    ? allPlans.filter(p => p.planInput.id === options.planId)
    : allPlans;

  const renderer = createSharedMirrorRenderer();
  let filesWritten = 0;
  let filesSkipped = 0;
  const errors: Array<{planTitle: string; item: string; message: string}> = [];

  try {
    for (const stored of targetPlans) {
      const p = stored.planInput;
      const planCatDir = mirrorCategoryDir(
        options.targetRoot,
        MIRROR_CATEGORIES.SPENDING_PLANS,
        p.fiscalYearBE,
      );
      const planTitle = `ไตรมาส_${p.quarter}_${p.divisionName}`;
      const planDir = path.join(planCatDir, safeSegment(planTitle, 64));
      fs.mkdirSync(planDir, {recursive: true});

      const metaPath = path.join(planDir, '.sarabun-mirror.json');
      const meta = readMeta(metaPath);
      const bindings = listSpendingPlanCoreBindings(p.id);

      let unitIdx = 1;
      for (const b of bindings) {
        if (!b.draft) continue;
        const seqCode = b.doc_key === 'memo' ? '00' : String(unitIdx++).padStart(2, '0');
        const baseName = buildUnifiedFilename({
          seqCode,
          docType: b.doc_key === 'memo' ? 'บันทึก' : 'แผนใช้เงิน',
          workType: 'แผนใช้เงิน',
          shortTitle: b.doc_key === 'memo' ? p.divisionName : b.draft.subject,
          extraTag: `Q${p.quarter}`,
          fiscalYearBE: p.fiscalYearBE,
          date: b.draft.date,
          titleMaxLen: 28,
        });
        const key = `${b.doc_key}:${b.draft.id}`;
        const prev = meta.items[key];
        const unchanged = prev && prev.version === b.draft.version && prev.updatedAt === b.draft.updatedAt;

        if (options.includeWord) {
          const wordName = `${baseName}.docx`;
          const wordPath = path.join(planDir, wordName);
          if (unchanged && prev.wordFile === wordName && fs.existsSync(wordPath)) {
            filesSkipped += 1;
          } else {
            try {
              const buf = await renderer.renderWord(b.draft);
              atomicWrite(wordPath, buf);
              meta.items[key] = {...meta.items[key], version: b.draft.version, updatedAt: b.draft.updatedAt, wordFile: wordName};
              filesWritten += 1;
            } catch (e) {
              errors.push({planTitle, item: wordName, message: e instanceof Error ? e.message : 'สร้าง Word ไม่สำเร็จ'});
            }
          }
        }
        if (options.includePdf) {
          const pdfName = `PDF/${baseName}.pdf`;
          const pdfPath = path.join(planDir, pdfName);
          if (unchanged && prev.pdfFile === pdfName && fs.existsSync(pdfPath)) {
            filesSkipped += 1;
          } else {
            try {
              const buf = await renderer.renderPdf(b.draft);
              atomicWrite(pdfPath, buf);
              if (prev?.pdfFile && prev.pdfFile !== pdfName) {
                const oldPdf = path.join(planDir, prev.pdfFile);
                if (fs.existsSync(oldPdf)) {
                  try {
                    fs.unlinkSync(oldPdf);
                  } catch {
                    // ignore
                  }
                }
              }
              meta.items[key] = {...meta.items[key], version: b.draft.version, updatedAt: b.draft.updatedAt, pdfFile: pdfName};
              filesWritten += 1;
            } catch (e) {
              errors.push({planTitle, item: pdfName, message: e instanceof Error ? e.message : 'สร้าง PDF ไม่สำเร็จ'});
            }
          }
        }
      }
      atomicWrite(metaPath, JSON.stringify(meta, null, 2));
    }
  } finally {
    await renderer.close();
  }

  return {
    targetRoot: options.targetRoot,
    baseDir,
    plansProcessed: targetPlans.length,
    filesWritten,
    filesSkipped,
    errors,
    durationMs: Date.now() - started,
    syncedAt: new Date().toISOString(),
  };
}
