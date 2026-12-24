import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const base=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const fixture={
 text:'DOCUMENTO DI PROVA\nDO\nparola prova',
 words:[
  {text:'DOCUMENTO',bbox:{x0:10,y0:10,x1:100,y1:30},confidence:98},
  {text:'DI',bbox:{x0:110,y0:10,x1:125,y1:30},confidence:98},
  {text:'PROVA',bbox:{x0:135,y0:10,x1:190,y1:30},confidence:98},
  {text:'DO',bbox:{x0:20,y0:60,x1:40,y1:73},confidence:98},
  {text:'parola',bbox:{x0:10,y0:80,x1:65,y1:100},confidence:98},
  {text:'prova',bbox:{x0:72,y0:80,x1:110,y1:100},confidence:98}
 ]
};
for(const rel of ['index.html','ios/App/App/public/index.html']){
 const html=fs.readFileSync(path.join(base,rel),'utf8');
 const inline=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!/\bsrc=/.test(m[1]));
 inline.forEach(m=>new vm.Script(m[2]));
 const main=inline.find(m=>m[2].includes('function captureHTML()'))[2];
 const handlers={};
 const root={innerHTML:'',addEventListener(type,fn){(handlers[type]??=[]).push(fn)},querySelector(){return null},querySelectorAll(){return []}};
 const controls={photoFileInput:{click(){},value:''}};
 const storage=new Map();
 let recognize=async()=>fixture;
 const sandbox={
  console,structuredClone,Date,setTimeout,clearTimeout,setInterval(){},requestAnimationFrame(){},
  navigator:{},location:{protocol:'file:'},
  document:{querySelector:s=>s==='#app'?root:null,querySelectorAll:()=>[],getElementById:id=>controls[id]||null,addEventListener(){},documentElement:{style:{setProperty(){}}}},
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  FormData:class{constructor(form){this.values=form.values||{}}get(k){return this.values[k]??null}},
  FileReader:class{readAsDataURL(f){this.result='data:image/jpeg;base64,YQ==';this.onload()} abort(){}},
  Capacitor:{isNativePlatform:()=>true,Plugins:{CantoriaOCRLocal:{prepareImage:async()=>({image:'data:image/jpeg;base64,YQ=='}),recognize:()=>recognize()}}},
  addEventListener(){},innerWidth:390,innerHeight:844
 };
 sandbox.window=sandbox;
 const context=vm.createContext(sandbox);
 for(const name of ['score-ocr.js','score-geometry.js','score-metadata.js','harmony-analysis.js']){
  vm.runInContext(fs.readFileSync(path.join(base,name),'utf8'),context,{filename:name});
 }
 // Execute the real app code and actual render/submit handlers, skipping only
 // startup's unrelated DOM wiring, archive fetch and release fetch.
 vm.runInContext(main.slice(0,main.lastIndexOf('setupLongPress();')),context,{filename:rel});
 let resolveOCR;
 recognize=()=>new Promise(resolve=>{resolveOCR=resolve});
 vm.runInContext("go('capture');selectCaptureMode('manual');this.acquisition=loadCaptureFile({type:'image/jpeg',size:10})",context);
 for(let i=0;i<20&&!resolveOCR;i++)await Promise.resolve();
 assert.ok(resolveOCR,'native OCR started');
 const pending=root.innerHTML;
 assert.match(pending,/Spartito in analisi/);
 assert.match(pending,/<button id="manualCaptureConfirm"[^>]* disabled>Conferma<\/button>/);
 assert.ok(pending.indexOf('Spartito in analisi')<pending.indexOf('id="manualCaptureConfirm"'));
 assert.ok(pending.indexOf('id="manualCaptureConfirm"')<pending.indexOf('data-action="cancel-capture"'));
 resolveOCR(fixture);
 // Build 112 throws here rendering captureHTML(): momentOptions is undefined.
 await sandbox.acquisition;
 assert.match(root.innerHTML,/id="photoSongForm"/,'real form appears when OCR resolves');
 assert.match(root.innerHTML,/<option value="Comunione"/,'liturgical options are in scope');
 const finished=root.innerHTML;
 assert.match(finished,/<button id="manualCaptureConfirm" type="submit"[^>]*>Conferma<\/button>/);
 assert.doesNotMatch(finished,/<button id="manualCaptureConfirm"[^>]* disabled>/);
 assert.ok(finished.indexOf('id="photoOcrText"')<finished.indexOf('id="manualCaptureConfirm"'));
 assert.ok(finished.indexOf('id="manualCaptureConfirm"')<finished.indexOf('data-action="cancel-capture"'));
 assert.equal(vm.runInContext('manualScoreReady()',context),true);
 // Exercise the real input handler: after changing the lyrics/chord, Confirm
 // must stay enabled and the persisted score must contain the actual changes.
 const original=vm.runInContext('state.ocrText',context);
 assert.match(original,/\[DO\]/);
 controls.manualCaptureConfirm={disabled:false};
 handlers.input[0]({target:{id:'photoOcrText',value:original.replace('[DO]','[RE]').replace('rola','role')}});
 assert.equal(controls.manualCaptureConfirm.disabled,false);
 assert.equal(vm.runInContext('manualScoreReady()',context),true);
 handlers.input[0]({target:{id:'photoOcrText',value:'# STROFA\n[INVALIDO] prova'}});
 assert.equal(controls.manualCaptureConfirm.disabled,true);
 handlers.input[0]({target:{id:'photoOcrText',value:original.replace('[DO]','[RE]').replace('rola','role')}});
 assert.equal(controls.manualCaptureConfirm.disabled,false);
 // Confirm saves exactly one editable song through the actual delegated form handler.
 handlers.submit[0]({preventDefault(){},target:{id:'photoSongForm',values:{photoSongTitle:'Documento di prova',photoSongAuthor:'',photoSongLiturgicalRole:'Comunione'}},submitter:{value:'score'}});
 assert.equal(vm.runInContext('store.songs.length',context),1);
 assert.equal(vm.runInContext('store.songs[0].title',context),'Documento di prova');
 assert.equal(vm.runInContext('store.songs[0].liturgicalRole',context),'Comunione');
 assert.equal(vm.runInContext('store.songs[0].sections.some(s=>s.lines.length)',context),true);
 assert.equal(vm.runInContext('store.songs[0].verified',context),false);
 assert.equal(vm.runInContext('store.songs[0].photoParserVersion',context),7);
 assert.equal(vm.runInContext('store.songs[0].geometryDiagnostics.userEdited',context),true);
 assert.equal(vm.runInContext('store.songs[0].sections.flatMap(s=>s.lines).find(l=>l.marked.replace(/\\|/g,\"\").includes(\"parole\")).anchors[0].chord',context),'RE');
 assert.equal(vm.runInContext('store.songs[0].geometryDiagnostics.manuallyPositioned',context),1);
 assert.equal(vm.runInContext('state.view',context),'library');
 // AI preview remains cancellable without creating a song.
 vm.runInContext("go('capture');selectCaptureMode('ai');this.nextAcquisition=loadCaptureFile({type:'image/jpeg',size:10})",context);
 await sandbox.nextAcquisition;
 assert.match(root.innerHTML,/Avvia analisi AI/);
 assert.ok(root.innerHTML.indexOf('Avvia analisi AI')<root.innerHTML.indexOf('data-action="cancel-ai-acquisition"'));
 handlers.click[0]({target:{closest(){return {dataset:{action:'cancel-ai-acquisition'}}}}});
 assert.equal(vm.runInContext('state.photoURL',context),null);
 assert.equal(vm.runInContext('store.songs.length',context),1);
 // An unavailable geometry draft must not silently save a photo on confirmation.
 recognize=async()=>({text:'',words:[{text:'@',bbox:{x0:1,y0:1,x1:2,y1:2}}]});
 vm.runInContext("selectCaptureMode('manual');this.nextAcquisition=loadCaptureFile({type:'image/jpeg',size:10})",context);
 await sandbox.nextAcquisition;
 assert.match(root.innerHTML,/<button id="manualCaptureConfirm"[^>]* disabled>Conferma<\/button>/);
 assert.match(root.innerHTML,/Salva solo la foto/);
 assert.match(root.innerHTML,/data-action="cancel-capture"/);
 handlers.click[0]({target:{closest(){return {dataset:{action:'cancel-capture'}}}}});
 assert.equal(vm.runInContext('state.photoURL',context),null);
 assert.equal(vm.runInContext('store.songs.length',context),1);
 console.log(rel+': real render, bottom actions, confirm/save and cancellation passed');
}
