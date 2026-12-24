const assert=require('node:assert/strict');
require('../score-ocr.js');const G=require('../score-geometry.js');
const word=(text,x,y,w=text.length*9,h=20)=>({text,bbox:{x0:x,y0:y,x1:x+w,y1:y+h},confidence:97});
const phrase=(text,y)=>{let x=100;return text.split(' ').map(t=>{const w=word(t,x,y);x=w.bbox.x1+8;return w;});};
// Synthetic screenshot mimics the actual OCR failure: status bar, page badge,
// broken title, title-case isolated chords, verse gap, and a missing chord.
const words=[word('14:55',20,10),...phrase('1 di 1',100),...phrase('T SCE !',150)];
const lyrics=['Una parola di prova','Questa frase di prova','Ancora parole qui','Un secondo testo','Altre parole ancora','Ultima frase di prova'];
for(let i=0;i<lyrics.length;i++){
 const y=250+i*60+(i>=3?32:0);
 if(i!==4)words.push(word(i===1?'Mi':'La',120,y-28,22,18));
 words.push(...phrase(lyrics[i],y));
}
const supplementalWords=[word('Mi',120,282,22,18), // overlap existing, ignore
 word('Re',160,250+4*60+32-28,22,18), // new measured chord
 word('La',100,250,22,18), // lyric, ignore
 word('Do',600,65,22,18)]; // UI, ignore
const result=G.parseGeometry({words,supplementalWords});
const lines=result.sections.flatMap(s=>s.lines);
assert.equal(lines.length,6);assert.deepEqual(lines.map(l=>l.marked),lyrics);
assert.equal(result.sections.length,2);assert.equal(result.diagnostics.versesInferredFromSpacing,true);
assert.equal(lines[1].anchors[0].chord,'MI');assert.equal(lines[4].anchors[0].chord,'RE');
assert.equal(result.diagnostics.recoveredFromSecondPass,1);assert.equal(result.diagnostics.totalAnchored,6);
assert.equal(lines[4].anchors[0].needsReview,true);
assert.equal(lines[4].anchors[0].sourceX,160);
// An unrecognised chord is not fabricated from surrounding harmonic content.
const missing=G.parseGeometry({words});assert.equal(missing.sections.flatMap(s=>s.lines)[4].anchors.length,0);
console.log('PASS geometry: UI artefacts, title-case single chord, verse gap, measured second-pass recovery, no fabricated chord');
