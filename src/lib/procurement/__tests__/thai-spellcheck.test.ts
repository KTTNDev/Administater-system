import { describe, expect, it } from 'vitest';
import { documentSchema } from '../../document';
import { replaceTypoInDraft, scanThaiTypos, THAI_TYPO_DICTIONARY } from '../../thai-spellcheck';

describe('thai-spellcheck (dictionary + structural rules + draft replacement)', () => {
  it('detects common Thai government typos from built-in dictionary', () => {
    const sample = 'ผลปรากฎว่า นักพัฒา ได้รับอนุญาติตามกฏหมายและมาตราฐานงบประมาน';
    const hits = scanThaiTypos(sample);
    const wrongs = hits.map(h => h.wrong);
    expect(wrongs).toContain('ปรากฎ');
    expect(wrongs).toContain('นักพัฒา');
    expect(wrongs).toContain('อนุญาติ');
    expect(wrongs).toContain('กฏหมาย');
    expect(wrongs).toContain('มาตราฐาน');
    expect(wrongs).toContain('งบประมาน');
    expect(THAI_TYPO_DICTIONARY.length).toBeGreaterThanOrEqual(60);
  });

  it('detects structural Thai Unicode errors (double เเ -> แ, duplicate marks, swapped tone/vowel, duplicate verb)', () => {
    const sample = 'เเบบฟอร์ม เเก้ไข จ้างจ้าง ข้อมูลทีี่ผิด และคำทีีซ้อน';
    const hits = scanThaiTypos(sample);
    expect(hits.some(h => h.wrong === 'เเบบฟอร์ม' && h.suggestions[0] === 'แบบฟอร์ม')).toBe(true);
    expect(hits.some(h => h.wrong === 'เเก้ไข' && h.suggestions[0] === 'แก้ไข')).toBe(true);
    expect(hits.some(h => h.wrong === 'จ้างจ้าง' && h.suggestions[0] === 'จ้าง')).toBe(true);
    expect(hits.some(h => h.reason === 'สระหรือวรรณยุกต์ซ้อน')).toBe(true);
  });

  it('respects ignored custom dictionary words', () => {
    const hits = scanThaiTypos('ผลปรากฎว่า สังเกตุเห็น', new Set(['ปรากฎ']));
    expect(hits.map(h => h.wrong)).toEqual(['สังเกตุ']);
  });

  it('replaces typos across subject, body, and appendixPages in Core Draft', () => {
    const draft = documentSchema.parse({
      type: 'internal',
      subject: 'ขออนุญาติใช้งบประมาน',
      body: 'ผลปรากฎว่าเรียบร้อยตามมาตราฐาน',
      appendixPages: [
        { id: '00000000-0000-4000-8000-000000000001', title: 'รายละเอียดงบประมาน', body: 'ปรากฎตามแนบ' },
      ],
    });
    const fixed = replaceTypoInDraft(replaceTypoInDraft(draft, 'ปรากฎ', 'ปรากฏ'), 'งบประมาน', 'งบประมาณ');
    expect(fixed.subject).toBe('ขออนุญาติใช้งบประมาณ');
    expect(fixed.body).toBe('ผลปรากฏว่าเรียบร้อยตามมาตราฐาน');
    expect(fixed.appendixPages[0].title).toBe('รายละเอียดงบประมาณ');
    expect(fixed.appendixPages[0].body).toBe('ปรากฏตามแนบ');
  });

  it('never flags any valid suggestion word (zero infinite-loop regressions like อุบัติเหต -> อุบัติเหตุ)', () => {
    for (const rule of THAI_TYPO_DICTIONARY) {
      for (const sug of rule.suggestions) {
        const hits = scanThaiTypos(sug);
        expect(hits, `Suggestion "${sug}" from rule "${rule.wrong}" must produce 0 typos`).toEqual([]);
      }
    }
  });
});
