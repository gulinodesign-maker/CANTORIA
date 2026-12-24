import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const base=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mocks=`
const state={view:'capture',photoURL:null,songId:null,ocrBusy:false,photoTitle:'',photoAuthor:'',photoLiturgicalRole:'',ocrText:''};
const escape=x=>x,escapeAttr=x=>x,momentOptions=[];
function render(){}
function notify(){}
async function loadOcrLibrary(){}
const picker={value:'',click(){}};
const document={getElementById(id){return id==='photoFileInput'?picker:null}};
const image='data:image/jpeg;base64,YQ==';
let readMode='ok',nativeMode='ok',pdfMode='ok',ocrMode='ok',nativeCalls=0,classicCalls=0,webCalls=0,releaseRead,releaseOCR;
const FileReader=class {
 readAsDataURL(file){this.result='data:'+(file.type||'image/jpeg')+';base64,YQ==';if(readMode==='ok')this.onload();else if(readMode==='late')releaseRead=()=>this.onload?.();}
 abort(){}
};
async function compressScorePhoto(){webCalls++;return image}
const result={text:'testo',words:[{text:'testo',bbox:{x0:1,y0:2,x1:4,y1:8}}]};
const window={Capacitor:{isNativePlatform:()=>true,Plugins:{
 CantoriaPDF:{async renderPage({page}){if(pdfMode==='hang')return new Promise(()=>{});return page===-1?{pageCount:1}:{image}}},
 CantoriaOCRLocal:{async prepareImage(){nativeCalls++;if(nativeMode==='fail')throw Error('native fail');return {image}},
 async recognize(){if(ocrMode==='late')return new Promise(resolve=>{releaseOCR=()=>resolve(result)});return result}}
}},CantoriaMetadata:{analyze:()=>({title:'Titolo'})},CantoriaGeometry:{extractRows:()=>[],parseGeometry:()=>({sections:[{kind:'verse',lines:[{marked:'testo',anchors:[]}]}],hasGeometry:true,diagnostics:{totalAnchored:0,needsReview:0}})}};
const console={warn(){},error(){}};
function parseSyllables(marked){return [{text:marked,space:false}]}
`;
const cases=`
return (async()=>{
 const file={type:'image/jpeg',size:10};
 selectCaptureMode('ai');await loadCaptureFile(file);assert.equal(nativeCalls,1);assert.equal(webCalls,0);assert.match(captureHTML(),/data-action="cancel-ai-acquisition"/);resetCaptureFlow();assert.equal(state.photoURL,null);assert.equal(captureMode,'');
 // Native preparation failure falls back to browser decoding and automatic OCR.
 nativeMode='fail';selectCaptureMode('manual');await loadCaptureFile(file);assert.equal(webCalls,1);assert.equal(state.ocrBusy,false);assert.equal(state.geometryDraft.diagnostics.sourceMethod,'apple-vision-bbox');assert.match(captureHTML(),/id="photoSongForm"/);
 // A stalled native file read has a deadline and restores a usable screen.
 resetCaptureFlow();readMode='hang';selectCaptureMode('manual');const read=loadCaptureFile(file);assert.match(captureHTML(),/data-action="cancel-capture"/);await read;assert.equal(captureLoading,false);assert.match(captureMessage,/scaduta/);
 // Cancellation during file read invalidates the old result, allowing a new request.
 readMode='late';selectCaptureMode('manual');const stale=loadCaptureFile(file);resetCaptureFlow();readMode='ok';selectCaptureMode('ai');await loadCaptureFile(file);releaseRead();await stale;assert.equal(captureMode,'ai');assert.equal(state.photoURL,image);
 // PDF native bridge that never resolves must recover.
 resetCaptureFlow();pdfMode='hang';selectCaptureMode('manual');await loadCaptureFile({type:'application/pdf',size:10});assert.equal(captureLoading,false);assert.match(captureMessage,/PDF scaduta/);
 // Cancel OCR, start fresh, and ensure the old Vision result cannot write into the new session.
 resetCaptureFlow();nativeMode='ok';ocrMode='late';selectCaptureMode('manual');const old=loadCaptureFile(file);while(!releaseOCR)await Promise.resolve();assert.equal(state.ocrBusy,true);resetCaptureFlow();assert.equal(state.ocrBusy,false);
 ocrMode='ok';selectCaptureMode('ai');await loadCaptureFile(file);releaseOCR();await old;assert.equal(captureMode,'ai');assert.equal(state.ocrText,'');assert.equal(state.ocrBusy,false);
 return true;
})()
`;
for(const rel of ['index.html','ios/App/App/public/index.html']){
 const html=fs.readFileSync(path.join(base,rel),'utf8');
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/\bsrc=/.test(m[1]))new Function(m[2]);
 const a=html.indexOf('// Build 109: generic'),b=html.indexOf('function updateDiagnosticPanel',a);
 assert.ok(a>=0&&b>a);
 const snippet=html.slice(a,b).replace('CAPTURE_READ_TIMEOUT=15000,CAPTURE_RENDER_TIMEOUT=20000','CAPTURE_READ_TIMEOUT=10,CAPTURE_RENDER_TIMEOUT=10');
 await new Function('assert',mocks+snippet+cases)(assert);
 assert.match(html,/if\(action==='cancel-ai-acquisition'\)/);
 assert.match(html,/if\(action==='cancel-capture'\)/);
 console.log(rel+': build 112 acquisition passed');
}
