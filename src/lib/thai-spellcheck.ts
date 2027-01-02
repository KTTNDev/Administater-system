import type { Draft } from './document';

export interface TypoRule {
  wrong: string;
  suggestions: readonly string[];
  reason: string;
}

export interface SpellcheckMatch {
  wrong: string;
  suggestions: string[];
  reason: string;
  index: number;
  length: number;
}

/**
 * Curated Thai government / sarabun / procurement typo dictionary.
 * Strictly high-precision mistakes so real official terms never false-positive.
 */
export const THAI_TYPO_DICTIONARY: readonly TypoRule[] = [
  // คำราชการและกฎหมายที่สะกดผิดบ่อย
  { wrong: 'ปรากฎ', suggestions: ['ปรากฏ'], reason: 'สะกดผิด (ใช้ ฏ ชฎา)' },
  { wrong: 'อนุญาติ', suggestions: ['อนุญาต'], reason: 'สะกดผิด (ไม่มีสระอิ)' },
  { wrong: 'อณุญาต', suggestions: ['อนุญาต'], reason: 'สะกดผิด (ใช้ น หนู)' },
  { wrong: 'อณุญาติ', suggestions: ['อนุญาต'], reason: 'สะกดผิด' },
  { wrong: 'สังเกตุ', suggestions: ['สังเกต'], reason: 'สะกดผิด (ไม่มีสระอุ)' },
  { wrong: 'กฏหมาย', suggestions: ['กฎหมาย'], reason: 'สะกดผิด (ใช้ ฎ ชฎา)' },
  { wrong: 'กฏกระทรวง', suggestions: ['กฎกระทรวง'], reason: 'สะกดผิด (ใช้ ฎ ชฎา)' },
  { wrong: 'กฏระเบียบ', suggestions: ['กฎระเบียบ'], reason: 'สะกดผิด (ใช้ ฎ ชฎา)' },
  { wrong: 'ราษฏร', suggestions: ['ราษฎร'], reason: 'สะกดผิด (ใช้ ฎ ชฎา)' },
  { wrong: 'มาตราฐาน', suggestions: ['มาตรฐาน'], reason: 'สะกดผิด (ไม่มีสระอา)' },
  { wrong: 'ปฎิบัติ', suggestions: ['ปฏิบัติ'], reason: 'สะกดผิด (ใช้ ฏ ปฏัก)' },
  { wrong: 'ปฏิบิติ', suggestions: ['ปฏิบัติ'], reason: 'พิมพ์ผิด' },
  { wrong: 'ปฏิบัตงาน', suggestions: ['ปฏิบัติงาน'], reason: 'พิมพ์ตกสระอิ' },
  { wrong: 'เซ็นต์', suggestions: ['เซ็น'], reason: 'สะกดผิด (ไม่มี ต์)' },
  { wrong: 'อัพเดท', suggestions: ['อัปเดต'], reason: 'ทับศัพท์ตามราชบัณฑิตฯ' },
  { wrong: 'อัพโหลด', suggestions: ['อัปโหลด'], reason: 'ทับศัพท์ตามราชบัณฑิตฯ' },
  { wrong: 'คลีนิค', suggestions: ['คลินิก'], reason: 'สะกดผิด' },
  { wrong: 'คลินิค', suggestions: ['คลินิก'], reason: 'สะกดผิด' },
  { wrong: 'เทคโนโลยี่', suggestions: ['เทคโนโลยี'], reason: 'สะกดผิด (ไม่มีไม้เอก)' },
  { wrong: 'อีเมลล์', suggestions: ['อีเมล'], reason: 'ทับศัพท์ตามราชบัณฑิตฯ' },
  { wrong: 'สัมนา', suggestions: ['สัมมนา'], reason: 'พิมพ์ตก ม ม้า' },
  { wrong: 'วิเคราะ', suggestions: ['วิเคราะห์'], reason: 'พิมพ์ตก ห์' },
  { wrong: 'พิจราณา', suggestions: ['พิจารณา'], reason: 'พิมพ์สลับตัวอักษร' },
  { wrong: 'อิสระภาพ', suggestions: ['อิสรภาพ'], reason: 'สะกดผิด (ไม่มีสระอะ)' },
  { wrong: 'โอกาศ', suggestions: ['โอกาส'], reason: 'สะกดผิด (ใช้ ส เสือ)' },
  { wrong: 'ประสานงาน์', suggestions: ['ประสานงาน'], reason: 'พิมพ์เกินการันต์' },
  { wrong: 'ประสปการณ์', suggestions: ['ประสบการณ์'], reason: 'สะกดผิด (ใช้ บ ใบไม้)' },
  { wrong: 'ศักยภาภ', suggestions: ['ศักยภาพ'], reason: 'สะกดผิด (ใช้ พ พาน)' },
  { wrong: 'บุคลกร', suggestions: ['บุคลากร'], reason: 'พิมพ์ตกสระอา' },
  { wrong: 'ข้าราขการ', suggestions: ['ข้าราชการ'], reason: 'พิมพ์ผิด' },
  { wrong: 'ราชกาน', suggestions: ['ราชการ'], reason: 'พิมพ์ผิด' },
  { wrong: 'เทศบาร', suggestions: ['เทศบาล'], reason: 'พิมพ์ผิด' },
  { wrong: 'เทศบาณ', suggestions: ['เทศบาล'], reason: 'พิมพ์ผิด' },
  { wrong: 'ตำบณ', suggestions: ['ตำบล'], reason: 'พิมพ์ผิด' },
  { wrong: 'จังหวัค', suggestions: ['จังหวัด'], reason: 'พิมพ์ผิด' },
  { wrong: 'กระทรง', suggestions: ['กระทรวง'], reason: 'พิมพ์ตก ว แหวน' },
  { wrong: 'ระเบียบกระทรวงการครัง', suggestions: ['ระเบียบกระทรวงการคลัง'], reason: 'สะกดผิด (ใช้ ล ลิง)' },

  // คำจัดซื้อจัดจ้าง & พัสดุที่พิมพ์ผิดบ่อย
  { wrong: 'งบประมาน', suggestions: ['งบประมาณ'], reason: 'สะกดผิด (ใช้ ณ เณร)' },
  { wrong: 'ประมานการ', suggestions: ['ประมาณการ'], reason: 'สะกดผิด (ใช้ ณ เณร)' },
  { wrong: 'คุณลักษณะฉะเพาะ', suggestions: ['คุณลักษณะเฉพาะ'], reason: 'สะกดผิด' },
  { wrong: 'คุณลักษณะเฉพราะ', suggestions: ['คุณลักษณะเฉพาะ'], reason: 'พิมพ์เกิน ร เรือ' },
  { wrong: 'ครุภัณท์', suggestions: ['ครุภัณฑ์'], reason: 'สะกดผิด (ใช้ ฑ์)' },
  { wrong: 'ครุภันฑ์', suggestions: ['ครุภัณฑ์'], reason: 'สะกดผิด (ใช้ ณ เณร)' },
  { wrong: 'พัศดุ', suggestions: ['พัสดุ'], reason: 'สะกดผิด (ใช้ ส เสือ)' },
  { wrong: 'นักพัฒา', suggestions: ['นักพัฒนา'], reason: 'พิมพ์ตก น หนู' },
  { wrong: 'ความเข้าแข็ง', suggestions: ['ความเข้มแข็ง'], reason: 'พิมพ์ผิด' },
  { wrong: 'เช่ารถนต์', suggestions: ['เช่ารถยนต์'], reason: 'พิมพ์ตก ย ยักษ์' },
  { wrong: 'รถนต์', suggestions: ['รถยนต์'], reason: 'พิมพ์ตก ย ยักษ์' },
  { wrong: 'น้ำมันเชื่อเพลิง', suggestions: ['น้ำมันเชื้อเพลิง'], reason: 'พิมพ์ผิด (ใช้ไม้โท)' },
  { wrong: 'ค่าเชื่อเพลิง', suggestions: ['ค่าเชื้อเพลิง'], reason: 'พิมพ์ผิด (ใช้ไม้โท)' },
  { wrong: 'ประกันภั้ย', suggestions: ['ประกันภัย'], reason: 'พิมพ์เกินไม้หันอากาศ' },
  { wrong: 'อุบัติเหต', suggestions: ['อุบัติเหตุ'], reason: 'พิมพ์ตกสระอุ' },
  { wrong: 'บิรการ', suggestions: ['บริการ'], reason: 'พิมพ์สลับตัวอักษร' },
  { wrong: 'จำนวนเงืน', suggestions: ['จำนวนเงิน'], reason: 'พิมพ์ผิด' },
  { wrong: 'ผู้รับจ่าง', suggestions: ['ผู้รับจ้าง'], reason: 'พิมพ์ผิด (ใช้ไม้โท)' },
  { wrong: 'ใบสั่งจ่าง', suggestions: ['ใบสั่งจ้าง'], reason: 'พิมพ์ผิด (ใช้ไม้โท)' },
  { wrong: 'ใบสั่งซื่อ', suggestions: ['ใบสั่งซื้อ'], reason: 'พิมพ์ผิด (ใช้ไม้โท)' },
  { wrong: 'ตรวจรัป', suggestions: ['ตรวจรับ'], reason: 'พิมพ์ผิด' },
  { wrong: 'เบิกจาย', suggestions: ['เบิกจ่าย'], reason: 'พิมพ์ตกไม้เอก' },
  { wrong: 'คำสั่งแต่งตั่ง', suggestions: ['คำสั่งแต่งตั้ง'], reason: 'พิมพ์ผิด (ใช้ไม้โท)' },
  { wrong: 'ผู้ชนำ', suggestions: ['ผู้ชนะ'], reason: 'พิมพ์ผิด' },
  { wrong: 'ทรายสปอร์ต', suggestions: ['ทรานสปอร์ต'], reason: 'พิมพ์ผิด' },

  // ชื่อเดือนที่พิมพ์ผิดบ่อย
  { wrong: 'มกราคตม', suggestions: ['มกราคม'], reason: 'พิมพ์เกิน ต เต่า' },
  { wrong: 'กุมภาพันท์', suggestions: ['กุมภาพันธ์'], reason: 'สะกดผิด (ใช้ ธ์)' },
  { wrong: 'กุมพาพันธ์', suggestions: ['กุมภาพันธ์'], reason: 'สะกดผิด (ใช้ ภ สำเภา)' },
  { wrong: 'เมษาายน', suggestions: ['เมษายน'], reason: 'พิมพ์สระอาซ้ำ' },
  { wrong: 'พฤษพาคม', suggestions: ['พฤษภาคม'], reason: 'สะกดผิด (ใช้ ภ สำเภา)' },
  { wrong: 'กรกฏาคม', suggestions: ['กรกฎาคม'], reason: 'สะกดผิด (ใช้ ฎ ชฎา)' },
  { wrong: 'กันยายนต์', suggestions: ['กันยายน'], reason: 'พิมพ์เกิน ต์' },
  { wrong: 'พฤศจิกายนต์', suggestions: ['พฤศจิกายน'], reason: 'พิมพ์เกิน ต์' },

  // คำซ้ำที่หลุดบ่อย
  { wrong: 'จ้างจ้าง', suggestions: ['จ้าง'], reason: 'คำซ้ำ' },
  { wrong: 'ซื้อซื้อ', suggestions: ['ซื้อ'], reason: 'คำซ้ำ' },
  { wrong: 'เช่าเช่า', suggestions: ['เช่า'], reason: 'คำซ้ำ' },
  { wrong: 'การการ', suggestions: ['การ'], reason: 'คำซ้ำ' },
  { wrong: 'ของของ', suggestions: ['ของ'], reason: 'คำซ้ำ' },
];

/**
 * Pure TypeScript spellchecker (used in unit tests and server-side checks).
 * Matches dictionary entries + structural Thai Unicode mistakes (เเ -> แ, duplicate marks, swapped tone/vowel).
 */
export function scanThaiTypos(text: string, ignoredWords: ReadonlySet<string> = new Set()): SpellcheckMatch[] {
  const matches: SpellcheckMatch[] = [];

  // 1. Dictionary matches (skip if surrounding text already equals a valid suggestion!)
  for (const rule of THAI_TYPO_DICTIONARY) {
    if (ignoredWords.has(rule.wrong)) continue;
    let idx = text.indexOf(rule.wrong);
    while (idx !== -1) {
      const alreadyCorrect = rule.suggestions.some(sug => sug.length > rule.wrong.length && text.startsWith(sug, idx));
      if (!alreadyCorrect) {
        matches.push({
          wrong: rule.wrong,
          suggestions: [...rule.suggestions],
          reason: rule.reason,
          index: idx,
          length: rule.wrong.length,
        });
      }
      idx = text.indexOf(rule.wrong, idx + rule.wrong.length);
    }
  }

  // 2. Two 'เ' typed instead of 'แ' (e.g. เเบบ -> แบบ)
  for (const m of text.matchAll(/[\u0E00-\u0E7F]*เเ[\u0E00-\u0E7F]*/g)) {
    const wrong = m[0];
    if (ignoredWords.has(wrong)) continue;
    matches.push({
      wrong,
      suggestions: [wrong.replaceAll('เเ', 'แ')],
      reason: 'พิมพ์ เเ แทน แ',
      index: m.index ?? 0,
      length: wrong.length,
    });
  }

  // 3. Duplicate Thai tone/vowel marks (e.g. ่่, ้้, ิิ, ีี, ัั, ุุ, ูู, ์์)
  for (const m of text.matchAll(/[\u0E00-\u0E7F]*([\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])\1[\u0E00-\u0E7F]*/g)) {
    const wrong = m[0];
    if (ignoredWords.has(wrong)) continue;
    const fixed = wrong.replace(/([\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])\1+/g, '$1');
    matches.push({
      wrong,
      suggestions: [fixed],
      reason: 'สระหรือวรรณยุกต์ซ้อน',
      index: m.index ?? 0,
      length: wrong.length,
    });
  }

  // 4. Misordered tone mark before above/below vowel (e.g. ่ี -> ี่)
  for (const m of text.matchAll(/[\u0E00-\u0E7F]*[\u0E48-\u0E4B][\u0E31\u0E34-\u0E3A][\u0E00-\u0E7F]*/g)) {
    const wrong = m[0];
    if (ignoredWords.has(wrong)) continue;
    const fixed = wrong.replace(/([\u0E48-\u0E4B])([\u0E31\u0E34-\u0E3A])/g, '$2$1');
    matches.push({
      wrong,
      suggestions: [fixed],
      reason: 'ลำดับสระและวรรณยุกต์สลับกัน',
      index: m.index ?? 0,
      length: wrong.length,
    });
  }

  // Sort by index & drop overlaps (earliest/longest wins)
  matches.sort((a, b) => a.index - b.index || b.length - a.length);
  const merged: SpellcheckMatch[] = [];
  for (const item of matches) {
    const prev = merged[merged.length - 1];
    if (!prev || item.index >= prev.index + prev.length) {
      merged.push(item);
    }
  }
  return merged;
}

/** Replaces a typo cleanly across all editable text fields of a Core Draft. */
export function replaceTypoInDraft(draft: Draft, wrong: string, replacement: string): Draft {
  if (!wrong || wrong === replacement) return draft;
  const swap = (s: string) => (s.includes(wrong) ? s.split(wrong).join(replacement) : s);
  return {
    ...draft,
    subject: swap(draft.subject),
    headerSubtitle: swap(draft.headerSubtitle),
    recipient: swap(draft.recipient),
    reference: swap(draft.reference),
    attachments: swap(draft.attachments),
    additionalEnclosures: swap(draft.additionalEnclosures),
    appendixTitle: swap(draft.appendixTitle),
    body: swap(draft.body),
    closing: swap(draft.closing),
    signer: swap(draft.signer),
    position: swap(draft.position),
    proposers: draft.proposers.map(p => ({ ...p, name: swap(p.name), position: swap(p.position) })),
    opinions: draft.opinions.map(o => ({ ...o, title: swap(o.title), comment: swap(o.comment), name: swap(o.name), position: swap(o.position) })),
    appendixPages: draft.appendixPages.map(p => ({ ...p, title: swap(p.title), body: swap(p.body) })),
    appendixImages: draft.appendixImages.map(img => ({ ...img, caption: swap(img.caption) })),
    floatingItems: draft.floatingItems.map(item =>
      item.kind === 'text' ? { ...item, text: swap(item.text) } : item,
    ),
  };
}

/**
 * Generates the lightweight client script injected into the A4 preview iframe.
 * Highlights typos with red wavy underlines on screen ONLY (hidden in @media print).
 */
export function thaiSpellcheckScript(): string {
  const dictJson = JSON.stringify(
    THAI_TYPO_DICTIONARY.map(r => [r.wrong, r.suggestions, r.reason]),
  ).replaceAll('<', '\\u003c');

  return String.raw`
(()=>{
  const DICT=__DICT__;
  let enabled=true;
  let ignored=new Set();

  const findMatches=(text)=>{
    const out=[];
    for(const [wrong,suggestions,reason] of DICT){
      if(ignored.has(wrong))continue;
      let i=text.indexOf(wrong);
      while(i!==-1){
        const alreadyCorrect=suggestions.some(sug=>sug.length>wrong.length&&text.startsWith(sug,i));
        if(!alreadyCorrect)out.push({wrong,suggestions,reason,index:i,length:wrong.length});
        i=text.indexOf(wrong,i+wrong.length);
      }
    }
    for(const m of text.matchAll(/[\u0E00-\u0E7F]*เเ[\u0E00-\u0E7F]*/g)){
      const wrong=m[0];if(ignored.has(wrong))continue;
      out.push({wrong,suggestions:[wrong.replaceAll('เเ','แ')],reason:'พิมพ์ เเ แทน แ',index:m.index||0,length:wrong.length});
    }
    for(const m of text.matchAll(/[\u0E00-\u0E7F]*([\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])\1[\u0E00-\u0E7F]*/g)){
      const wrong=m[0];if(ignored.has(wrong))continue;
      const fixed=wrong.replace(/([\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])\1+/g,'$1');
      out.push({wrong,suggestions:[fixed],reason:'สระหรือวรรณยุกต์ซ้อน',index:m.index||0,length:wrong.length});
    }
    for(const m of text.matchAll(/[\u0E00-\u0E7F]*[\u0E48-\u0E4B][\u0E31\u0E34-\u0E3A][\u0E00-\u0E7F]*/g)){
      const wrong=m[0];if(ignored.has(wrong))continue;
      const fixed=wrong.replace(/([\u0E48-\u0E4B])([\u0E31\u0E34-\u0E3A])/g,'$2$1');
      out.push({wrong,suggestions:[fixed],reason:'ลำดับสระและวรรณยุกต์สลับกัน',index:m.index||0,length:wrong.length});
    }
    out.sort((a,b)=>a.index-b.index||b.length-a.length);
    const merged=[];
    for(const item of out){const prev=merged[merged.length-1];if(!prev||item.index>=prev.index+prev.length)merged.push(item);}
    return merged;
  };

  const clearMarks=()=>{
    for(const mark of Array.from(document.querySelectorAll('mark.sarabun-typo'))){
      const parent=mark.parentNode;
      if(!parent)continue;
      parent.replaceChild(document.createTextNode(mark.textContent||''),mark);
      parent.normalize();
    }
  };

  const runScan=()=>{
    clearMarks();
    const found=[];
    if(!enabled){
      parent.postMessage({source:'sarabun-preview',type:'spellcheck-summary',count:0,items:[]},'*');
      return;
    }
    const pagesRoot=document.getElementById('pages');
    if(!pagesRoot)return;
    const walker=document.createTreeWalker(pagesRoot,NodeFilter.SHOW_TEXT);
    const textNodes=[];
    while(walker.nextNode()){
      const tn=walker.currentNode;
      const el=tn.parentElement;
      if(!el||!tn.textContent||!tn.textContent.trim())continue;
      if(el.closest('.page-number,.continuation-cue,.continuation-note,.document-dot-guide,.overlay-resize'))continue;
      textNodes.push(tn);
    }
    for(const tn of textNodes){
      const txt=tn.textContent||'';
      const matches=findMatches(txt);
      if(!matches.length)continue;
      const frag=document.createDocumentFragment();
      let cursor=0;
      for(const m of matches){
        if(m.index>cursor)frag.append(document.createTextNode(txt.slice(cursor,m.index)));
        const mark=document.createElement('mark');
        mark.className='sarabun-typo';
        mark.textContent=m.wrong;
        mark.title='คำผิด: '+m.wrong+' → '+m.suggestions.join(', ')+' (คลิกเพื่อแก้)';
        mark.dataset.typoWrong=m.wrong;
        mark.dataset.typoSuggest=JSON.stringify(m.suggestions);
        mark.dataset.typoReason=m.reason;
        frag.append(mark);
        found.push({wrong:m.wrong,suggestions:m.suggestions,reason:m.reason});
        cursor=m.index+m.length;
      }
      if(cursor<txt.length)frag.append(document.createTextNode(txt.slice(cursor)));
      tn.parentNode?.replaceChild(frag,tn);
    }
    parent.postMessage({source:'sarabun-preview',type:'spellcheck-summary',count:found.length,items:found},'*');
  };

  document.addEventListener('click',ev=>{
    const target=ev.target;
    const mark=target&&target.closest?target.closest('mark.sarabun-typo'):null;
    if(!mark)return;
    ev.preventDefault();
    ev.stopPropagation();
    const r=mark.getBoundingClientRect();
    let suggestions=[];
    try{suggestions=JSON.parse(mark.dataset.typoSuggest||'[]');}catch{}
    parent.postMessage({
      source:'sarabun-preview',
      type:'typo-click',
      wrong:mark.dataset.typoWrong||mark.textContent||'',
      suggestions,
      reason:mark.dataset.typoReason||'',
      rect:{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height},
    },'*');
  },true);

  window.addEventListener('message',ev=>{
    if(ev.source!==parent||!ev.data||ev.data.type!=='sarabun-spellcheck-config')return;
    if(typeof ev.data.enabled==='boolean')enabled=ev.data.enabled;
    if(Array.isArray(ev.data.ignoredWords))ignored=new Set(ev.data.ignoredWords.filter(w=>typeof w==='string'));
    runScan();
  });

  window.__sarabunRunSpellcheck=runScan;
  runScan();
})();
`.replace('__DICT__', dictJson);
}
