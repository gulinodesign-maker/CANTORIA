const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict');const base=path.join(__dirname,'..');
require(path.join(base,'cantoria-ai-runtime.js'));require(path.join(base,'cantoria-ai-weights.js'));const F=require(path.join(base,'cantoria-ai-models.js'));
const files=new Map();let fail=false;const storage={get:async k=>structuredClone(files.get(k)),put:async(k,v)=>{if(fail)throw Error('quota');files.set(k,structuredClone(v));}};
(async()=>{
 for(const val of ['','abc','test È '+ 'z'.repeat(10000)])assert.equal(F.sha256(val),crypto.createHash('sha256').update(val).digest('hex'));
 let m=F.createManager(storage);global.CantoriaAIModels=m;const ai=require(path.join(base,'cantoria-ai-page.js'));await m.load();assert.equal(m.status().version,'0.3');
 const baseline=await m.exportActive(),sample=F.seal('0.3.1-test',global.CantoriaAIWeights),text=JSON.stringify(sample);assert.equal(F.parse(text).version,'0.3.1-test');assert.equal(await m.importText(text),true);assert.equal(m.status().previous,'0.3');assert.equal(m.status().version,'0.3.1-test');
 const oldSnapshot=await m.snapshot();assert.equal(await m.importText(text),false);assert.equal(m.status().previous,'0.3');
 for(const invalid of ['alert(1)',JSON.stringify({...sample,engineVersion:2}),JSON.stringify({...sample,sha256:'0'.repeat(64)}),JSON.stringify({...sample,models:{...sample.models,glyph:{...sample.models.glyph,classes:['<script>','B']}}}), 'x'.repeat(F.MAX_BYTES+1)]){await assert.rejects(m.importText(invalid));assert.equal(m.status().version,'0.3.1-test');}
 fail=true;await assert.rejects(m.reset(),/quota/);assert.equal(m.status().version,'0.3.1-test');fail=false;
 m=F.createManager(storage);global.CantoriaAIModels=m;await m.load();assert.equal(m.status().version,'0.3.1-test');assert.equal(m.status().previous,'0.3');
 const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'cantoria-ai-fixture.json')));const gray=zlib.inflateSync(Buffer.from(fixture.grayDeflate,'base64'));
 const result=await ai.analyzeRaster(gray,fixture.width,fixture.height);assert.equal(result.model,'Cantoria AI 0.3.1-test');assert.equal(result.diagnostics.modelDigest,sample.sha256);assert.equal(result.lyricLines,3);
 assert.equal(await m.restore(),true);assert.equal(m.status().version,'0.3');assert.equal(m.status().previous,'0.3.1-test');assert.equal(oldSnapshot.version,'0.3.1-test');
 assert.equal(await m.restore(),true);assert.equal(await m.reset(),true);assert.equal(m.status().builtin,true);assert.equal(await m.restore(),true);assert.equal(m.status().builtin,false);
 await m.saveReport({testId:'test',modelDigest:sample.sha256});m=F.createManager(storage);await m.load();assert.equal(m.getReport().testId,'test');assert.equal(m.status().reportAvailable,true);
 files.set('models',{active:{corrupt:true},previous:null,hasPrevious:true});m=F.createManager(storage);await m.load();assert.equal(m.status().builtin,true);assert.ok(m.status().warning);
 assert.equal(baseline.sha256,F.seal('0.3',global.CantoriaAIWeights).sha256);
 console.log('PASS: checksum, valid import, incompatible/corrupt/code/oversize rejection, atomic failure, restart, real inference with imported version, rollback, factory, report and fallback.');
})().catch(err=>{console.error(err);process.exit(1)});
