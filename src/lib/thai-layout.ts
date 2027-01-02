// Runs inside the preview/export iframe; saved draft text is never changed.
export function thaiLayoutScript(terms:string[]){
 const safe=JSON.stringify([...new Set(terms.filter(Boolean))].sort((a,b)=>b.length-a.length)).replaceAll('<','\\u003c');
 return String.raw`
const keepTerms=__TERMS__;
const headingPhrases=[
 'ประจำปี(?:งบประมาณ)?(?:\\s*พ\\.ศ\\.)?\\s*[๐-๙0-9]{4}',
 'จำนวน\\s+[๐-๙0-9,]+(?:\\.[๐-๙0-9]+)?\\s+[\\u0E00-\\u0E7F]{1,18}',
];
const staticParts=keepTerms.map(s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&'));
const staticPattern=staticParts.length?new RegExp(staticParts.join('|'),'gu'):null;
const headingParts=[...headingPhrases,...staticParts];
const headingPattern=headingParts.length?new RegExp(headingParts.join('|'),'gu'):null;
const keepRanges=(text,pattern)=>{
 if(!pattern)return [];
 const raw=Array.from(text.matchAll(pattern),m=>({start:m.index,end:m.index+m[0].length}));
 const merged=[];
 for(const r of raw){if(!merged.length||r.start>=merged[merged.length-1].end)merged.push(r);}
 return merged;
};
let keepId=0;
for(const block of document.querySelectorAll('#source h1,#source h2,#source p,#source td,#source figcaption')){
 if(block.querySelector('h1,h2,p,td,figcaption')||block.closest('.asset-register-table'))continue;
 const isMajorHeading=block.matches('h1,h2,.title,.spending-plan-title,.asset-register-title,.appendix-subtitle')||Boolean(block.closest('.procurement-heading'));
 const pattern=isMajorHeading?headingPattern:staticPattern;
 for(const match of keepRanges(block.textContent,pattern).reverse()){
  const nodes=[],walk=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);while(walk.nextNode())nodes.push(walk.currentNode);
  const point=index=>{for(const node of nodes){if(index<=node.textContent.length)return [node,index];index-=node.textContent.length;}const last=nodes[nodes.length-1];return [last,last.textContent.length];};
  const range=document.createRange(),a=point(match.start),b=point(match.end);range.setStart(a[0],a[1]);range.setEnd(b[0],b[1]);
  const span=document.createElement('span');span.className='thai-keep';span.dataset.keepId=String(++keepId);span.append(range.extractContents());range.insertNode(span);
 }
}
`.replace('__TERMS__',safe);
}
