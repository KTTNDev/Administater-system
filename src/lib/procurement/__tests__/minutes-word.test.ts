import JSZip from 'jszip';
import {describe, expect, it} from 'vitest';
import {newDraft} from '../../document';
import {renderWord} from '../../word';

describe('meeting minutes Word export uses borderless 2-col table for speaker turns', () => {
  it('renders speaker discussion as borderless <w:tbl> with zero floating textboxes', async () => {
    const draft = newDraft('minutes');
    draft.subject = 'รายงานการประชุมคณะกรรมการตรวจรับพัสดุ';
    draft.minutesMode = 'agenda';
    draft.meetingAgenda = [
      {
        title: 'เรื่องที่ประธานแจ้งให้ที่ประชุมทราบ',
        discussion: '',
        resolution: 'รับทราบ',
        resolutionLabel: 'มติที่ประชุม',
        speeches: [
          {
            speaker: 'นายสมชาย ใจดี',
            role: 'ประธานกรรมการ',
            text: 'ขอเปิดการประชุมและชี้แจงรายละเอียดโครงการให้คณะกรรมการทราบโดยทั่วกัน',
          },
          {
            speaker: 'นางสาวอมรรัตน์ บูรณะเจริญวิทย์',
            role: 'กรรมการ',
            text: 'เห็นชอบตามรายละเอียดที่เสนอและขอให้ดำเนินการตามระเบียบต่อไป',
          },
        ],
      },
    ];

    const buf = await renderWord(draft);
    const zip = await JSZip.loadAsync(buf);
    const rawXml = await zip.file('word/document.xml')!.async('string');
    const xml = rawXml.replace(/\u200B/g, '');

    // Speaker names & speech text must be inside a borderless table (<w:tbl> with w:val="none")
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('w:val="none"');
    expect(xml).toContain('นายสมชาย ใจดี');
    expect(xml).toContain('นางสาวอมรรัตน์ บูรณะเจริญวิทย์');
    expect(xml).toContain('ขอเปิดการประชุมและชี้แจงรายละเอียดโครงการ');
    expect(xml).toContain('เห็นชอบตามรายละเอียดที่เสนอ');

    // Speaker names must NOT be placed inside floating frames (<w:framePr>)
    const frameMatches = xml.match(/<w:p>[^]*?<w:framePr[^]*?<\/w:p>/g) ?? [];
    for (const framePara of frameMatches) {
      expect(framePara).not.toContain('นายสมชาย ใจดี');
      expect(framePara).not.toContain('นางสาวอมรรัตน์ บูรณะเจริญวิทย์');
    }
  }, 30000);
});
