/* Cantoria AI 0.5 — offline raster segmentation and learned glyph/chord inference.
   Does not perform staff-note recognition, use a lyric database or call external services. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const med=a=>{a=[...a].sort((a,b)=>a-b);return a.length?a[Math.floor(a.length/2)]:0;};
const bbox=cs=>({x0:Math.min(...cs.map(c=>c.x0)),y0:Math.min(...cs.map(c=>c.y0)),x1:Math.max(...cs.map(c=>c.x1)),y1:Math.max(...cs.map(c=>c.y1))});
const delay=()=>new Promise(r=>setTimeout(r,0));
function extract(gray,w,h,b,pad=2){
 const x0=Math.max(0,b.x0-pad),x1=Math.min(w,b.x1+pad),y0=Math.max(0,b.y0-pad),y1=Math.min(h,b.y1+pad),W=x1-x0,H=y1-y0;
 const a=new Uint8Array(W*H);for(let y=0;y<H;y++)a.set(gray.subarray((y+y0)*w+x0,(y+y0)*w+x1),y*W);
 return [a,W,H];
}
function threshold(gray,w,h){
 const sw=w+1,integ=new Float64Array(sw*(h+1));for(let y=0;y<h;y++){let sum=0;for(let x=0;x<w;x++){sum+=gray[y*w+x];integ[(y+1)*sw+x+1]=integ[y*sw+x+1]+sum;}}
 const mask=new Uint8Array(w*h),r=Math.max(10,Math.round(Math.max(w,h)/105));
 for(let y=0;y<h;y++){let a=Math.max(0,y-r),b=Math.min(h,y+r+1);for(let x=0;x<w;x++){const c=Math.max(0,x-r),d=Math.min(w,x+r+1),mean=(integ[b*sw+d]-integ[b*sw+c]-integ[a*sw+d]+integ[a*sw+c])/((b-a)*(d-c));mask[y*w+x]=mean-gray[y*w+x]>Math.max(14,mean*.095)&&gray[y*w+x]<217?1:0;}}
 return mask;
}
function paperBounds(gray,w,h){
 // Long dark separators (folder, table edge, binding) can divide a photo.
 // Choose the lighter broad interval; otherwise leave full image unchanged.
 const series=[];for(let x=0;x<w;x+=Math.max(1,Math.floor(w/200))){let dark=0,t=0,sum=0;for(let y=Math.floor(h*.12);y<h*.9;y+=Math.max(1,Math.floor(h/160))){const v=gray[y*w+x];dark+=v<100;sum+=v;t++;}series.push({x,dark:dark/t,mean:sum/t});}
 let bands=[],start=-1;for(let i=0;i<=series.length;i++){if(i<series.length&&series[i].dark>.67){if(start<0)start=i;}else if(start>=0){if((i-start)/series.length>.055)bands.push([start,i]);start=-1;}}
 if(!bands.length)return [0,w];
 const parts=[];let left=0;for(const [a,b] of bands){if(a-left>series.length*.18)parts.push([left,a]);left=b;}if(series.length-left>series.length*.18)parts.push([left,series.length]);
 if(!parts.length)return [0,w];
 const scored=parts.map(([a,b])=>({a,b,mean:series.slice(a,b).reduce((s,c)=>s+c.mean,0)/(b-a)})).sort((a,b)=>b.mean-a.mean);
 if(scored[0].mean<145||scored.length>1&&scored[0].mean-scored[1].mean<12)return [0,w];
 return [Math.max(0,series[scored[0].a].x-2),Math.min(w,series[scored[0].b]?.x??w)];
}
function components(mask,w,h){
 const seen=new Uint8Array(mask.length),q=new Int32Array(mask.length),out=[];let serial=0;
 for(let i=0;i<mask.length;i++){if(!mask[i]||seen[i])continue;let head=0,end=1;q[0]=i;seen[i]=1;let x0=w,x1=0,y0=h,y1=0;
  while(head<end){let at=q[head++],x=at%w,y=Math.floor(at/w);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy;if(nx<0||nx>=w||ny<0||ny>=h)continue;let j=ny*w+nx;if(mask[j]&&!seen[j]){seen[j]=1;q[end++]=j;}}}
  const cw=x1-x0,ch=y1-y0;
  if(end>=3&&cw>=1&&ch>=2&&ch<=Math.min(100,h*.055)&&cw<=Math.min(175,w*.12)&&end/(cw*ch)>=.07&&cw/ch<8)out.push({id:serial++,x0,y0,x1,y1,w:cw,h:ch,n:end,cx:(x0+x1)/2,cy:(y0+y1)/2});
  if(out.length>18000)throw Error('Sfondo troppo complesso: ritaglia il foglio e riprova.');
 }return out;
}
function estimateSlope(cs,w,h){
 // Angles assessed only on plausible components. Maximize concentration along horizontal baselines.
 const set=cs.filter(c=>c.h>=Math.max(5,h*.004)&&c.h<=h*.035&&c.w/c.h>.1&&c.w/c.h<2.8&&c.n>=7);
 if(set.length<15)return 0;
 let best=-1,bs=0;const k=Math.max(2,Math.round(med(set.map(c=>c.h))*.30));
 for(let a=-0.065;a<=.066;a+=.005){const bins=new Map();for(const c of set){const v=Math.round((c.cy-a*(c.cx-w/2))/k);bins.set(v,(bins.get(v)||0)+1);}
  let score=0;for(const n of bins.values())score+=Math.min(n,70)**2;
  if(score>best){best=score;bs=a;}}
 return bs;
}
function groupRows(cs,w,h){
 const main=cs.filter(c=>c.h>=Math.max(4,h*.0035)&&c.w/c.h<3.6&&c.n>=6);
 if(!main.length)return [];
 const slope=estimateSlope(main,w,h);for(const c of cs)c.yy=c.cy-slope*(c.cx-w/2);
 const rows=[];
 for(const c of [...main].sort((a,b)=>b.h-a.h)){
  let best=null,dist=Infinity;
  for(const r of rows){const d=Math.abs(c.yy-r.cy);if(d<=Math.max(3,Math.max(r.h,c.h)*.43)&&d<dist){dist=d;best=r;}}
  if(!best){rows.push({cs:[c],cy:c.yy,h:c.h});continue;}
  best.cs.push(c);best.cy=med(best.cs.map(c=>c.yy));best.h=med(best.cs.map(c=>c.h));
 }
 // Small diacritics / punctuation by measured proximity; don't promote isolated marks.
 const attached=new Set(main.map(c=>c.id));
 for(const c of cs){if(attached.has(c.id))continue;let best=null,v=Infinity;
  for(const r of rows){const d=Math.abs(c.yy-r.cy);if(d>r.h*.95)continue;const dx=Math.min(...r.cs.map(k=>Math.max(0,c.x0-k.x1,k.x0-c.x1)));if(dx<r.h*.35&&d+dx<v){v=d+dx;best=r;}}
  if(best)best.cs.push(c);
 }
 return rows.sort((a,b)=>a.cy-b.cy).map(r=>({...r,cs:r.cs.sort((a,b)=>a.x0-b.x0)}));
}
function wordGroups(row,limit=1){
 const chunks=[];let prev=null;
 // Between-character gaps are substantially smaller than word spacing.
 const h=row.h;for(const c of row.cs){if(c.h>h*2.6||c.w>h*4)continue;const gap=prev?c.x0-prev.x1:Infinity;if(!prev||gap>Math.max(2,h*.33)*limit)chunks.push([c]);else chunks.at(-1).push(c);prev=prev&&prev.x1>c.x1?prev:c;}
 return chunks;
}
function charGroups(cs,rowH){
 const a=[];for(const c of cs){let target=null;
  for(let i=a.length-1;i>=0;i--){const b=bbox(a[i]);const overlap=Math.min(b.x1,c.x1)-Math.max(b.x0,c.x0);if(overlap>Math.min(b.x1-b.x0,c.w)*.25){target=a[i];break;}if(c.x0-b.x1>rowH*.22)break;}
  if(target)target.push(c);else a.push([c]);
 }return a.map(bbox).sort((a,b)=>a.x0-b.x0);
}
function charCandidate(gray,w,h,b,row,model){
 const bh=b.y1-b.y0,bw=b.x1-b.x0;
 if(bh<row.h*.37&&bw<row.h*.45){const cy=(b.y0+b.y1)/2;return {text:cy<row.cy-row.h*.15?"'":'.',bbox:b,confidence:65,uncertain:true};}
 const p=model.predictGray(...extract(gray,w,h,b,Math.max(1,Math.round(row.h*.1))));
 return {text:p.candidate||'?',bbox:b,confidence:Math.round(100*p.confidence),uncertain:!p.accepted};
}
function splitWide(gray,w,h,b,r,mask){
 const bw=b.x1-b.x0,bh=b.y1-b.y0;if(bw<Math.max(bh*1.14,r.h*1.05))return [b];
 const n=Math.min(4,Math.max(2,Math.round(bw/(r.h*.60)))),projection=[];for(let x=b.x0;x<b.x1;x++){let v=0;for(let y=b.y0;y<b.y1;y++)v+=mask[y*w+x];projection.push(v);}
 const cuts=[b.x0];let prev=0;
 for(let k=1;k<n;k++){let target=bw*k/n;let start=Math.max(prev+Math.round(r.h*.24),Math.floor(target-r.h*.23)),end=Math.min(bw-3,Math.ceil(target+r.h*.23));let best=-1,score=Infinity;for(let x=start;x<=end;x++){let s=projection[x]+Math.abs(x-target)*.16;if(s<score){score=s;best=x;}}if(best<0||projection[best]>Math.max(3,bh*.32))continue;cuts.push(b.x0+best);prev=best;}
 cuts.push(b.x1);return cuts.slice(1).map((x,i)=>({x0:cuts[i],x1:x,y0:b.y0,y1:b.y1}));
}
function draftRow(gray,w,h,mask,row,glyph,chord){
 // Discard distant peripheral fragments (e.g. neighboring page text) from lyric clusters.
 const groups=wordGroups(row),words=[];
 for(const group of groups){const b=bbox(group);if(b.x1-b.x0<2||b.y1-b.y0<3)continue;
  const chars=charGroups(group,row.h).flatMap(bb=>splitWide(gray,w,h,bb,row,mask)).map(bb=>charCandidate(gray,w,h,bb,row,glyph));
  const text=chars.map(c=>c.text).join(''),p=(b.x1-b.x0)/(b.y1-b.y0)<7&&chars.length<=8?chord.predictGray(...extract(gray,w,h,b,2)):null;
  if(!text.trim())continue;words.push({text,bbox:b,symbols:chars.map(c=>({text:c.text,bbox:c.bbox})),confidence:Math.round(chars.reduce((a,c)=>a+c.confidence,0)/chars.length),uncertain:chars.filter(c=>c.uncertain).length,chars:chars.length,chord:p});
 }
 if(!words.length)return null;
 const chordWords=wordGroups(row,1.8).map(group=>{const b=bbox(group),bw=b.x1-b.x0,bh=b.y1-b.y0;if(bw/bh>6.8||group.length>9)return null;const p=chord.predictGray(...extract(gray,w,h,b,Math.max(2,Math.round(row.h*.1))));const overlapping=words.filter(x=>x.bbox.x0>=b.x0-1&&x.bbox.x1<=b.x1+1);const broad={bbox:b,text:overlapping.map(x=>x.text).join(''),chord:p,confidence:100*p.confidence,symbols:[],chars:overlapping.reduce((a,x)=>a+x.chars,0)};
  // Neighbouring tight printed chord tokens can fall into the same broad band.
  // Prefer independently accepted narrow crops where both are spatially distinct.
  const recognised=overlapping.filter(x=>x.chord?.accepted);
  const separable=overlapping.length>1&&recognised.length===overlapping.length&&overlapping.every(x=>x.chars>=1);
  if(separable||!p.accepted&&recognised.length>=1&&overlapping.length>1)return overlapping.map(x=>({...x,symbols:[]}));
  return [broad];}).filter(Boolean).flat();
 return {...row,words,chordWords,bbox:bbox(words.map(x=>x.bbox)),text:words.map(x=>x.text).join(' '),chars:words.reduce((a,x)=>a+x.chars,0),uncertain:words.reduce((a,x)=>a+x.uncertain,0),confidence:words.reduce((a,x)=>a+x.confidence*x.chars,0)/words.reduce((a,x)=>a+x.chars,0)};
}
function rowAsChords(row,next,context=false,params){
 const band=row.chordWords?.length?row.chordWords:row.words;
 const n=band.length,valid=band.filter(x=>x.chord?.accepted);if(!n)return null;
 const nextPlausible=next&&next.bbox.y0-row.bbox.y1<Math.max(row.h,next.h)*2.0&&next.bbox.x0<row.bbox.x1+row.h*2&&next.bbox.x1>row.bbox.x0-row.h&&next.chars>=5;
 // Require model evidence; lowercase lyric words matching a single note are not enough.
 const textLooksChord=w=>/^(?:[A-G]|DO|RE|MI|FA|SOL|LA|SI)(?:[#b♯♭]?)(?:[0-9mM+\-\/]*|maj7|sus4)$/i.test(w.text);
 const uppercase=band.filter(w=>/^[A-Z]/.test(w.text)).length;
 const direct=valid.length&&((valid.length>=2&&valid.length/n>=params.chordRowRatio)||(n===1&&nextPlausible&&row.chars<=5&&(uppercase||textLooksChord(band[0])))||(nextPlausible&&valid.length/n>=.5&&row.chars/n<=5&&row.h<=next.h*1.3));
 // On a sheet with several positively identified chord bands, a short
 // sparse band immediately above a substantial lyric row may be handwritten
 // but unreadable. Preserve unresolved slots instead of corrupting the lyrics.
 const sparse=nextPlausible&&next.chars>=12&&row.chars<=10&&n<=4&&
   (band.length>=2&&band.some((x,i)=>i>0&&x.bbox.x0-band[i-1].bbox.x1>row.h*.8));
 if(!direct&&!(context&&sparse))return null;
 return band.map(w=>({...w,text:w.chord?.accepted?w.chord.label:'?',confidence:w.chord?.accepted?100*w.chord.confidence:0,symbols:[]}));
}
function classifyRows(rows,params){
 // Pick a persistent main text column by the number of long, confident row clusters.
 const starts=[];for(const r of rows){let group=[];function add(){if(group.reduce((n,x)=>n+x.chars,0)>=10)starts.push({x:group[0].bbox.x0,h:r.h});group=[];}
 for(const word of r.words){if(group.length&&word.bbox.x0-group.at(-1).bbox.x1>r.h*3.2)add();group.push(word);}add();}
 let col=null,count=0;
 for(const p of starts){let hits=starts.filter(t=>Math.abs(p.x-t.x)<Math.max(t.h,p.h)*1.8).length;if(hits>count){count=hits;col=p;}}
 if(count>=5&&col){for(const r of rows){const kept=r.words.filter(x=>x.bbox.x1>=col.x-col.h*2);
  if(!kept.length){r.words=[];r.chordWords=[];r.chars=0;continue;}
  // Keep contiguous lyrical words; skip visually separate snippets on a neighbouring page.
  let stop=kept.length;for(let i=1;i<kept.length;i++)if(kept[i].bbox.x0-kept[i-1].bbox.x1>r.h*3.5&&kept.slice(0,i).reduce((t,x)=>t+x.chars,0)>=8){stop=i;break;}
  if(stop<kept.length)kept.splice(stop);r.words=kept;r.bbox=bbox(kept.map(x=>x.bbox));r.text=kept.map(x=>x.text).join(' ');r.chars=kept.reduce((a,x)=>a+x.chars,0);r.confidence=kept.reduce((a,x)=>a+x.confidence*x.chars,0)/r.chars;r.uncertain=kept.reduce((a,x)=>a+x.uncertain,0);
  r.chordWords=r.chordWords.filter(x=>x.bbox.x0>=col.x-col.h*2&&x.bbox.x0<=r.bbox.x1+1);
 }}
 // Ignore very unreliable graphic fragments; retain short local chord rows near usable text.
 const cleaned=rows.filter(r=>r.chars>=2&&r.confidence>=params.minRowConfidence&&r.bbox.x1-r.bbox.x0>=r.h*.7);
 const out=[];let uncertain=0,chars=0,recognizedChords=0;
 const established=cleaned.filter((r,i)=>rowAsChords(r,cleaned[i+1],false,params)).length>=3;
 for(let i=0;i<cleaned.length;i++){const r=cleaned[i],next=cleaned[i+1],band=rowAsChords(r,next,established,params);
  if(band){recognizedChords+=band.filter(x=>x.text!=='?').length;out.push({...r,kind:'chords',words:band});continue;}
  if(r.chars<params.minTextCharacters||r.confidence<params.minTextConfidence||r.uncertain/r.chars>params.maxUncertainFraction)continue;
  chars+=r.chars;uncertain+=r.uncertain;out.push({...r,kind:'lyrics'});
 }
 // Remove clearly disconnected header/footer artefacts, but only when
 // multiple measured chord/lyric pairs identify the music block.
 const indices=out.flatMap((r,i)=>r.kind==='chords'&&out[i+1]?.kind==='lyrics'?[i]:[]);
 let selected=out,title='';if(indices.length>=3){const first=indices[0],last=indices.at(-1)+1;const gaps=out.slice(1).map((r,i)=>r.bbox.y0-out[i].bbox.y0).filter(v=>v>0);const typical=med(gaps)||20;let lo=first,hi=last;while(lo>0&&out[lo].bbox.y0-out[lo-1].bbox.y1<typical*1.35&&out[lo-1].confidence>=80)lo--;while(hi+1<out.length&&out[hi+1].bbox.y0-out[hi].bbox.y1<typical*1.9)hi++;selected=out.slice(lo,hi+1);
 // Only a clearly printed upper-case line above all music may suggest title metadata.
 const header=out.slice(0,lo).filter(r=>r.kind==='lyrics'&&r.confidence>=88&&r.chars>=7&&r.chars<=65&&/^[A-ZÀ-Ý][A-ZÀ-Ý '’.,-]+$/.test(r.text.trim())&&r.text.trim().includes(' ')).at(-1);
 if(header)title=header.text.trim();
 }
 chars=selected.filter(x=>x.kind==='lyrics').reduce((n,r)=>n+r.chars,0);uncertain=selected.filter(x=>x.kind==='lyrics').reduce((n,r)=>n+r.uncertain,0);recognizedChords=selected.filter(x=>x.kind==='chords').reduce((n,r)=>n+r.words.filter(w=>w.text!=='?').length,0);
 return {rows:selected,chars,uncertain,recognizedChords,title};
}
function refineWords(result,words){
 const mid=b=>(b.y0+b.y1)/2;
 const bands=new Map(), updated=[];
 for(const w of words){
  const b=w.bbox;
  if(!b||!(w.confidence>=65)||!w.text||b.x1<=b.x0||b.y1<=b.y0)continue;
  const r=result.rows.reduce((a,t)=>!a||Math.abs(mid(t.bbox)-mid(b))<Math.abs(mid(a.bbox)-mid(b))?t:a,null);
  if(!r||r.kind!=='lyrics'||Math.abs(mid(r.bbox)-mid(b))>r.h*.72||b.x1<r.bbox.x0-r.h||b.x0>r.bbox.x1+r.h)continue;
  if(!bands.has(r))bands.set(r,[]);
  bands.get(r).push(w);
 }
 for(const [r,ws] of bands){
  ws.sort((a,b)=>a.bbox.x0-b.bbox.x0);
  const text=ws.map(w=>w.text).join(' ');
  if(text.length<r.text.length*.72||text.length>r.text.length*1.45||!/[a-zÀ-ÿ]{3}/i.test(text)||ws[0].bbox.x0>r.bbox.x0+r.h||ws.at(-1).bbox.x1<r.bbox.x1-r.h)continue;
  if(ws.some((w,i)=>i&&w.bbox.x0<ws[i-1].bbox.x1-r.h*.2))continue;
  const originals=r.words.flatMap(w=>w.symbols);
  r.words=ws.map(w=>{
   if(w.symbols?.length&&w.symbols.map(s=>s.text).join('')===w.text)return w;
   const letters=Array.from(w.text),b=w.bbox;
   const local=originals.filter(s=>{const x=(s.bbox.x0+s.bbox.x1)/2;return x>=b.x0&&x<=b.x1});
   return {...w,symbols:letters.map((text,i)=>({text,bbox:local.length===letters.length?local[i].bbox:{...b,x0:b.x0+(b.x1-b.x0)*i/letters.length,x1:b.x0+(b.x1-b.x0)*(i+1)/letters.length},estimated:local.length!==letters.length}))};
  });
  r.text=text;r.bbox=bbox(ws.map(w=>w.bbox));updated.push(r);
 }
 return updated.length;
}
function toTranscription(result){
 const lines=[],lyrics=[],anchors=[];let pending=[],previous=null;
 for(const row of result.rows){
  if(row.kind==='chords'){pending.push(...row.words);previous=row;continue;}
  // Use only measured character centres. An uncertain chord gets a '?' token, never a guessed pitch.
  if(pending.length&&previous&&row.bbox.y0-previous.bbox.y1>Math.max(row.h,previous.h)*3){lines.push(pending.map(c=>'['+c.text+']').join(' '));pending=[];}
  const chars=[];let text='';
  for(const word of row.words){if(text)text+=' ';for(const s of word.symbols){chars.push({index:text.length,x:(s.bbox.x0+s.bbox.x1)/2});text+=s.text;}}
  if(!text.trim())continue;
  const byIndex=new Map();
  for(const c of pending){const x=c.bbox.x0;if(x<row.bbox.x0-row.h*1.5||x>row.bbox.x1+row.h*1.5||!chars.length){lines.push('['+c.text+']');continue;}const best=chars.reduce((a,b)=>Math.abs(b.x-x)<Math.abs(a.x-x)?b:a);const a=byIndex.get(best.index)||[];a.push(c.text);byIndex.set(best.index,a);anchors.push({symbol:c.text,index:best.index,x,needsReview:true});}
  pending=[];previous=null;
  // A section heading is emitted only if explicitly detected; otherwise generic label (not invented lyric).
  if(/^(?:STROFA(?:\s+[IVX\d]+)?|RITORNELLO|RIT[.]?|INTRO|FINALE|PONTE)\s*$/i.test(text.trim())){lines.push('# '+text.trim().toUpperCase().replace(/^RIT[.]?$/,'RITORNELLO'));continue;}
  let decorated='';for(let i=0;i<text.length;i++)decorated+=(byIndex.get(i)||[]).map(x=>'['+x+']').join('')+text[i];
  lines.push(decorated);lyrics.push(text);
 }
 if(pending.length)lines.push(pending.map(c=>'['+c.text+']').join(' '));
 return {transcription:lines.length?(/^#/.test(lines[0])?'':'# STROFA\n')+lines.join('\n'):'',lyricLines:lyrics.length,anchors};
}
async function analyzeRaster(gray,w,h,options={}){
 if(!(gray instanceof Uint8Array)||gray.length!==w*h||w<20||h<20||w*h>5_000_000)throw Error('Immagine non valida per Cantoria AI.');
 const check=()=>{if(options.cancelled?.())throw Error('Analisi annullata.');};
 const progress=(v,s)=>options.progress?.(v,s);
 const snapshot=await root.CantoriaAIModels.snapshot();check();
 progress(7,'Cantoria AI · segmentazione della pagina');await delay();check();
 const mask=threshold(gray,w,h), bounds=paperBounds(gray,w,h);if(bounds[0]>0||bounds[1]<w){for(let y=0;y<h;y++){mask.fill(0,y*w,y*w+bounds[0]);mask.fill(0,y*w+bounds[1],(y+1)*w);}}const cs=components(mask,w,h),rows=groupRows(cs,w,h);
 progress(24,'Cantoria AI · lettura di testo e accordi');await delay();check();
 if(rows.length>350)throw Error('Troppi elementi nella foto: ritaglia lo spartito.');
 const {chord,glyph,parameters}=snapshot,draft=[];
 for(let i=0;i<rows.length;i++){check();if(rows[i].cs.length>=2){const r=draftRow(gray,w,h,mask,rows[i],glyph,chord);if(r)draft.push(r);}if(i%4===0){progress(24+Math.round(64*i/Math.max(1,rows.length)),'Cantoria AI · lettura '+(i+1)+'/'+rows.length);await delay();}}
 progress(92,'Cantoria AI · associazione geometrica');await delay();check();
 const result=classifyRows(draft,parameters);
 let refinedRows=0;
 if(options.readWords){
  progress(94,'Cantoria AI · verifica delle parole in italiano');
  const words=await options.readWords();check();
  if(words.length)refinedRows=refineWords(result,words);
 }
 const transcribed=toTranscription(result);
 return {...transcribed,title:result.title||'',model:snapshot.label,diagnostics:{readerVersion:"0.5",refinedRows,modelVersion:snapshot.version,modelDigest:snapshot.digest,sourceMethod:'cantoria-ai-local',candidateRows:rows.length,paperBounds:bounds,lyricLines:transcribed.lyricLines,readCharacters:result.chars,uncertainCharacters:result.uncertain,recognizedChords:result.recognizedChords,prototype:true},rows:result.rows};
}
async function recognize(image,options={}){
 const start=Date.now();if(typeof image!=='string'||!/^data:image\//i.test(image))throw Error('Fotografia non valida.');
 const im=await new Promise((resolve,reject)=>{const a=new Image();a.onload=()=>resolve(a);a.onerror=()=>reject(Error('Impossibile leggere la fotografia.'));a.src=image;});
 const scale=Math.min(1,2200/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.round(im.naturalWidth*scale),h=Math.round(im.naturalHeight*scale);
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Elaborazione immagine non disponibile.');
 ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(im,0,0,w,h);const gray=root.CantoriaAIRuntime.grayFromRGBA(ctx.getImageData(0,0,w,h).data);
 canvas.width=canvas.height=1;
 const readWords=async()=>{
  const native=root.Capacitor?.Plugins?.CantoriaOCRLocal;
  if(!native?.recognize)return [];
  let timer;
  try{
   const data=await Promise.race([native.recognize({image,lyricsOnly:true}),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),15000)})]);
   if(!data?.words?.length)return [];
   const scaleBox=b=>({x0:b.x0*scale,x1:b.x1*scale,y0:b.y0*scale,y1:b.y1*scale});
   return data.words.map(v=>({...v,bbox:scaleBox(v.bbox),symbols:(v.symbols||[]).map(s=>({...s,bbox:scaleBox(s.bbox)}))}));
  }catch{return [];}finally{clearTimeout(timer);}
 };
 const r=await analyzeRaster(gray,w,h,{...options,readWords});return {...r,rawResponse:r.transcription,seconds:(Date.now()-start)/1000};
}
root.CantoriaAI=Object.freeze({recognize,analyzeRaster,ready:()=>!!root.CantoriaAIModels&&!!root.CantoriaAIRuntime});
if(typeof module!=='undefined'&&module.exports)module.exports={...root.CantoriaAI,refineWords,toTranscription};
})(typeof window!=='undefined'?window:globalThis);
