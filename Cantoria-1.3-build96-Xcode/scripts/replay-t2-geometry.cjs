// Replays geometry already exported by Cantoria, not raw Apple Vision output.
// Local input only: node scripts/replay-t2-geometry.cjs /path/to/T2.cantoria.json
const fs=require('node:fs');const assert=require('node:assert/strict');require('../score-ocr.js');const G=require('../score-geometry.js');
if(!process.argv[2])throw Error('Indicare il file JSON Cantoria con geometria OCR.');
const song=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).song,rows=[];
for(const line of song.sections.flatMap(s=>s.lines)){
 const b=line.sourceLineBBox,t=line.originalOcrText||line.marked;
 if(!b||!t)continue;
 const words=[...t.matchAll(/\S+/g)].map(m=>({text:m[0],confidence:90,bbox:{...b,x0:b.x0+(b.x1-b.x0)*m.index/t.length,x1:b.x0+(b.x1-b.x0)*(m.index+m[0].length)/t.length}}));
 rows.push({words});if(line.anchors.length)rows.push({words:line.anchors.filter(a=>a.sourceBBox).map(a=>({text:a.sourceSymbol,bbox:a.sourceBBox,confidence:90}))});
}
const r=G.parseGeometry({lines:rows});const summary=r.sections.map(s=>({name:s.name,lines:s.lines.length,chords:s.lines.reduce((a,l)=>a+l.anchors.length,0)}));
console.log(summary,r.diagnostics);
if(song.title==='T2'&&song.photoParserVersion===6){assert.deepEqual(summary.map(s=>s.lines),[7,7]);assert.equal(r.diagnostics.totalAnchored,45);}
