// Read the same measured layout used by the preview. Text remains text in DOCX;
// only existing images and uploaded PDF pages are raster images.
export type WordRun = { keepGroup?:string; softBreak?:boolean; tracking?:number; text: string; bold: boolean; italic?: boolean; underline: boolean; size: number; color: string };
export type Box = { x: number; y: number; width: number; height: number };
export type WordParagraph = Box & { kind: 'paragraph'; runs: WordRun[]; align: string; indent: number; line: number; tabs: number[]; keep: boolean; border: boolean; outline?: boolean; guides?: WordParagraph[] };
export type WordTable = Box & { kind: 'table'; columnWidths?:number[]; bordered?:boolean; plainHeader?:boolean; shadedHeader?:boolean; compactCells?:boolean; minutesSpeech?:boolean; rows: { header: boolean; cells: (WordParagraph & {colSpan?:number;rowSpan?:number;verticalAlign?:string})[] }[] };
export type WordImage = Box & { kind: 'image'; source: string; alt: string; crop?: { left: number; right: number; top: number; bottom: number } };
export type WordPage = { width: number; height: number; top: number; bottom?: number; left: number; right: number; copy: boolean; appendix?:boolean; hardBreak?:boolean; hasPageFooter?:boolean; blocks: (WordParagraph | WordTable)[]; overlays: (WordParagraph | WordImage)[] };

// This function runs inside the isolated export browser, not in the editor.
export function extractWordPages(): WordPage[] {
  return Array.from(document.querySelectorAll<HTMLElement>('#pages .page')).map((page, pageIndex) => {
    const pageBox = page.getBoundingClientRect(), content = page.querySelector<HTMLElement>('.content')!;
    const contentBox = content.getBoundingClientRect();
    const box = (el: Element): Box => { const b = el.getBoundingClientRect(); return { x: b.left - pageBox.left, y: b.top - pageBox.top, width: b.width, height: b.height }; };
    const visible = (el: Element) => getComputedStyle(el).display !== 'none';
    const runs = (el: Element): WordRun[] => {
      const result: WordRun[] = [];
      const walk = (node: Node) => {
        if (node instanceof Element && (!visible(node)||node.classList.contains('document-dot-guide')||(node!==el&&node.classList.contains('minutes-speaker-person')))) return;
        if (node.nodeType === Node.TEXT_NODE || node instanceof HTMLBRElement) {
          const parent = node.parentElement!, css = getComputedStyle(parent);
          const rgb = css.color.match(/\d+/g)?.slice(0,3).map(n => Number(n).toString(16).padStart(2,'0')).join('') || '111111';
          result.push({ softBreak:node instanceof HTMLBRElement&&node.hasAttribute('data-soft-break'),tracking:(parseFloat(css.letterSpacing)||0)*.75, keepGroup:parent.closest<HTMLElement>('.thai-keep')?.dataset.keepId, text: node instanceof HTMLBRElement ? '\n' : node.textContent || '', bold: Number(css.fontWeight) >= 600, italic: css.fontStyle === 'italic' || css.fontStyle === 'oblique', underline: css.textDecorationLine.includes('underline') || getComputedStyle(el).textDecorationLine.includes('underline'), size: parseFloat(css.fontSize) * .75, color: rgb });
        } else node.childNodes.forEach((child,index)=>{
          if(index && node instanceof Element && node.matches('.memo-field')) result.push({text:' ',bold:false,underline:false,size:16,color:'111111'});
          walk(child);
        });
      };
      walk(el); return result;
    };
    const para = (el: Element): WordParagraph => {
      const css = getComputedStyle(el), b = box(el), tabs: number[] = [];
      let text = runs(el);
      if (['flex','grid'].includes(css.display) && el.children.length > 1) {
        text = [];
        Array.from(el.children).filter(visible).forEach((child,i) => {
          if(i) { tabs.push(box(child).x-b.x); text.push({text:'\t',bold:false,underline:false,size:16,color:'111111'}); }
          if(el.classList.contains('memo-row') && i===1 && child.children.length>1) {
            const labelEl=child.children[0], valEl=child.children[1], pad=parseFloat(getComputedStyle(valEl).paddingLeft)||0;
            text.push(...runs(labelEl));
            tabs.push(box(valEl).x+pad-b.x);
            text.push({text:'\t',bold:false,underline:false,size:16,color:'111111'});
            text.push(...runs(valEl));
          } else text.push(...runs(child));
        });
      }
      let line = el.classList.contains('opinion-line') ? b.height : parseFloat(css.lineHeight)||parseFloat(css.fontSize)*1.2;
      if(el.matches('.memo-field,.memo-row')) {
        // Header labels are 20 pt while their values are 16 pt. Measuring only
        // the parent's 16 pt compressed rows and put dots through the next label.
        const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        while(walker.nextNode()) {
          if(walker.currentNode.parentElement?.closest('.document-dot-guide'))continue;
          const range=document.createRange();range.selectNodeContents(walker.currentNode);
          for(const rect of range.getClientRects())line=Math.max(line,rect.height);
        }
      }
      // Keep each guide with its own editable paragraph. Page-fixed guides drift
      // onto unrelated text when Word lays out tables or Thai paragraphs differently.
      const guides: WordParagraph[] = Array.from(el.querySelectorAll<HTMLElement>('.document-dot-guide')).map(guide => {
        const g = box(guide);
        return {...g, y:g.y-b.y-Math.max(0,b.height-line), kind:'paragraph', runs:[{text:guide.textContent||'',bold:false,underline:false,size:16,color:'111111'}], align:'left',indent:0,line:g.height,tabs:[],keep:false,border:false};
      });
      return { ...b, guides, kind:'paragraph', runs:text, align:css.textAlign, indent:parseFloat(css.textIndent)||0, line, tabs, keep:el.classList.contains('body-subheading') || el.classList.contains('minutes-section-title') || (!!el.closest('.signature,.signoff-group,.opinion') && !!el.nextElementSibling), border:false };
    };
    const sigGridTable = (container: Element): WordTable | null => {
      const cards = Array.from(container.querySelectorAll<HTMLElement>('.signature,.spec-signature,.tor-page-signer')).filter(visible);
      if (!cards.length) return null;
      const cBox = box(container);
      const isMultiCol = cards.length > 1 && (
        container.classList.contains('spec-committee-signatures') ||
        container.classList.contains('tor-page-footer') ||
        container.classList.contains('po-signatures') ||
        container.classList.contains('inspection-committee') ||
        container.classList.contains('photo-signatures') ||
        container.classList.contains('is-committee')
      );
      const cols = isMultiCol ? 2 : 1;
      const tableW = Math.max(cBox.width, contentBox.width);
      const tableX = Math.min(cBox.x, contentBox.left - pageBox.left);
      const colWidths = cols === 2 ? [tableW / 2, tableW / 2] : [cBox.width];
      const makeCell = (card: HTMLElement, colSpan: number, cellWidth: number): WordParagraph & {colSpan?:number;verticalAlign?:string} => {
        const lines = Array.from(card.querySelectorAll<HTMLElement>('p')).filter(visible);
        const css = getComputedStyle(lines[0] || card);
        const lh = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.2;
        const spaceEl = card.querySelector<HTMLElement>('.sign-space');
        const spaceLines = spaceEl ? Math.max(1, Math.round(spaceEl.getBoundingClientRect().height / Math.max(14, lh))) : 0;
        const cellRuns: WordRun[] = [];
        for (let s = 0; s < spaceLines; s++) {
          cellRuns.push({text: '\n', bold: false, underline: false, size: parseFloat(css.fontSize) * 0.75, color: '111111'});
        }
        lines.forEach((pEl, idx) => {
          if (idx > 0) cellRuns.push({text: '\n', bold: false, underline: false, size: parseFloat(getComputedStyle(pEl).fontSize) * 0.75, color: '111111'});
          cellRuns.push(...runs(pEl));
        });
        return {
          x: 0, y: 0, width: cellWidth, height: card.getBoundingClientRect().height,
          kind: 'paragraph', runs: cellRuns, align: 'center', indent: 0, line: lh,
          tabs: [], keep: true, border: false, colSpan, verticalAlign: 'top',
        };
      };
      const rows: WordTable['rows'] = [];
      const pyramidTop = cols === 2 && cards.length >= 3 && cards.length % 2 === 1;
      const startIdx = pyramidTop ? 1 : 0;
      if (pyramidTop) {
        rows.push({header: false, cells: [makeCell(cards[0], 2, tableW)]});
      }
      for (let i = startIdx; i < cards.length; i += cols) {
        const chunk = cards.slice(i, i + cols);
        if (cols === 2 && chunk.length === 1) {
          rows.push({header: false, cells: [makeCell(chunk[0], 2, tableW)]});
        } else {
          rows.push({header: false, cells: chunk.map((card, j) => makeCell(card, 1, colWidths[j]))});
        }
      }
      return {
        x: cols === 2 ? tableX : cBox.x,
        y: cBox.y,
        width: cols === 2 ? tableW : cBox.width,
        height: cBox.height,
        kind: 'table',
        columnWidths: colWidths,
        bordered: false,
        compactCells: true,
        rows,
      };
    };
    const firstEl = content.firstElementChild;
    const isHardBreak = pageIndex === 0 || page.classList.contains('counterpart-first-page') || !!firstEl?.matches('.appendix-page-start,.appendix-sheet,.minutes-doc-start');
    const hasPageFooter = !!page.querySelector(':scope > .tor-page-footer');
    const result: WordPage = {width:pageBox.width,height:pageBox.height,top:contentBox.top-pageBox.top,bottom:pageBox.bottom-contentBox.bottom,left:contentBox.left-pageBox.left,right:pageBox.right-contentBox.right,copy:page.classList.contains('counterpart-page'),appendix:!!content.querySelector('.appendix-page-start,.appendix-sheet,.appendix-text'),hardBreak:isHardBreak,hasPageFooter,blocks:[],overlays:[]};
    const walk = (el: Element, floating = false) => {
      if(!visible(el)) return;
      if(el.classList.contains('garuda')) {
        const img=el.querySelector('img')!;
        result.overlays.push({...box(el),kind:'image',source:img.src,alt:'ตราครุฑ',crop:{left:498/2320*100,right:(2320-498-1194)/2320*100,top:324/1811*100,bottom:(1811-324-1340)/1811*100}}); return;
      }
      if(el instanceof HTMLImageElement) {
        let b=box(el);
        // object-fit:contain can leave empty space inside an image's CSS box.
        const scale=Math.min(b.width/el.naturalWidth,b.height/el.naturalHeight);
        const w=el.naturalWidth*scale,h=el.naturalHeight*scale;
        b={x:b.x+(b.width-w)/2,y:b.y+(b.height-h)/2,width:w,height:h};
        result.overlays.push({...b,kind:'image',source:el.src,alt:el.alt}); return;
      }
      if(el instanceof HTMLTableElement) {
        const rows=Array.from(el.rows),fullRow=rows.filter(row=>Array.from(row.cells).every(cell=>cell.colSpan===1)).sort((a,b)=>b.cells.length-a.cells.length)[0];
        const cell=rows[0]?.cells[0],css=cell?getComputedStyle(cell):null;
        const th=el.querySelector('thead th'),thBg=th?getComputedStyle(th).backgroundColor:'';
        const shadedHeader=Boolean(thBg&&thBg!=='rgba(0, 0, 0, 0)'&&thBg!=='transparent'&&thBg!=='rgb(255, 255, 255)');
        const compactCells=el.classList.contains('procurement-auto-fit')||!!el.closest('.procurement-document')||el.classList.contains('plan-table')||el.classList.contains('asset-register-table')||el.classList.contains('spending-plan-table');
        result.blocks.push({...box(el),kind:'table',columnWidths:fullRow?Array.from(fullRow.cells).map(cell=>box(cell).width):undefined,bordered:!!css&&css.borderTopStyle!=='none'&&parseFloat(css.borderTopWidth)>0,plainHeader:compactCells&&!shadedHeader,shadedHeader,compactCells,rows:rows.map(row=>({header:!!row.closest('thead'),cells:Array.from(row.cells).map(cell=>({...para(cell),colSpan:cell.colSpan,rowSpan:cell.rowSpan,verticalAlign:getComputedStyle(cell).verticalAlign}))}))}); return;
      }
      if(el.matches('.spec-committee-signatures,.procurement-signatures,.tor-page-footer,.tor-last-page-signatures,.appendix-signatures-block.is-committee')) {
        const tbl = sigGridTable(el);
        if (tbl) { result.blocks.push(tbl); return; }
      }
      if(el.classList.contains('minutes-speech')) {
        const b = box(el);
        const css = getComputedStyle(el);
        const padding = parseFloat(css.paddingLeft) || 151.18; // 40mm default
        const leftW = Math.min(Math.max(padding, 80), b.width * 0.45);
        const rightW = Math.max(40, b.width - leftW);
        const label = el.querySelector<HTMLElement>('.minutes-speaker-person');
        const lh = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.2;
        const leftCell: WordParagraph & {verticalAlign?:string} = label
          ? {...para(label), x: 0, y: 0, width: leftW, align: 'left', indent: 0, keep: false, verticalAlign: 'top'}
          : {x: 0, y: 0, width: leftW, height: lh, kind: 'paragraph', runs: [{text: '', bold: false, underline: false, size: 16, color: '111111'}], align: 'left', indent: 0, line: lh, tabs: [], keep: false, border: false, verticalAlign: 'top'};
        const rightPara = para(el);
        const rightCell: WordParagraph & {verticalAlign?:string} = {
          ...rightPara,
          x: 0,
          y: 0,
          width: rightW,
          indent: 0,
          keep: false,
          verticalAlign: 'top',
        };
        const row = {header: false, cells: [leftCell, rightCell]};
        const prev = result.blocks[result.blocks.length - 1];
        if (prev && prev.kind === 'table' && prev.minutesSpeech && Math.abs(prev.x - b.x) < 4) {
          prev.rows.push(row);
          prev.height = Math.max(prev.height, (b.y + b.height) - prev.y);
        } else {
          result.blocks.push({
            x: b.x,
            y: b.y,
            width: b.width,
            height: b.height,
            kind: 'table',
            columnWidths: [leftW, rightW],
            bordered: false,
            minutesSpeech: true,
            rows: [row],
          });
        }
        return;
      }
      if(el.classList.contains('memo-row')) { result.blocks.push(para(el)); return; }
      const special = floating || el.matches('.letter-head,.appendix-sheet,.certificate-photo-area,.procurement-metadata');
      if(el.matches('p,h1,h2,figcaption,.letter-number,.letter-agency,.opinion-line,.certificate-photo,.plan-badge') || el.matches('.floating-item,.copy-mark-text,.urgency,.security,.page-number,.continuation-cue,.security-control,.external-footer-motto') && !el.querySelector('img') || el.parentElement?.classList.contains('memo-head') && el.tagName==='STRONG') {
        const p=para(el);
        // The header's ข anchor splits DOM spans, but its title remains one editable Word run.
        if(el.parentElement?.classList.contains('memo-head')&&el.tagName==='STRONG'&&p.runs.length)p.runs=[{...p.runs[0],text:p.runs.map(run=>run.text).join('')}];
        if(el.classList.contains('certificate-photo')||el.classList.contains('plan-badge')) p.outline=true;
        (special||el.classList.contains('plan-badge') ? result.overlays : result.blocks).push(p); return;
      }
      Array.from(el.children).forEach(child=>walk(child,special));
    };
    Array.from(page.children).forEach(el=>{
      if(el===content) Array.from(el.children).forEach(child=>walk(child));
      else walk(el,true);
    });
    return result;
  });
}
