const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const base=path.join(__dirname,'..');
require(path.join(base,'cantoria-ai-runtime.js'));require(path.join(base,'cantoria-ai-weights.js'));require(path.join(base,'cantoria-ai-models.js'));const ai=require(path.join(base,'cantoria-ai-page.js'));
(async()=>{
 const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'cantoria-ai-fixture.json')));
 const gray=zlib.inflateSync(Buffer.from(fixture.grayDeflate,'base64'));
 const result=await ai.analyzeRaster(gray,fixture.width,fixture.height);
 assert.equal(result.lyricLines,3);assert.ok(result.diagnostics.recognizedChords>=5);
 assert.match(result.transcription,/\[DO\]/);assert.match(result.transcription,/\[SOL\]/);
 const blank=await ai.analyzeRaster(new Uint8Array(100*100).fill(255),100,100);
 assert.equal(blank.transcription,'');assert.equal(blank.lyricLines,0);
 await assert.rejects(ai.analyzeRaster(gray,fixture.width,fixture.height,{cancelled:()=>true}),/annullata/);
 const names=['cantoria-ai-weights.js','cantoria-ai-runtime.js','cantoria-ai-models.js','cantoria-ai-page.js','index.html','release.json','sw.js'];
 for(const n of names)assert.equal(fs.readFileSync(path.join(base,n)).compare(fs.readFileSync(path.join(base,'ios/App/App/public',n))),0,n);
 console.log('PASS: real offline inference, layout, generic synthetic fixture, blank, cancellation and native payload parity.',result.diagnostics);
})().catch(err=>{console.error(err);process.exit(1)});
