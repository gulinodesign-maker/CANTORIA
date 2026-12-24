import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const base=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
for(const rel of ['index.html','ios/App/App/public/index.html']){
 const html=fs.readFileSync(path.join(base,rel),'utf8');
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/\bsrc=/.test(m[1]))new Function(m[2]);
 assert.match(html,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)!important;grid-template-rows:repeat\(2,1fr\)/);
 assert.match(html,/if\(action==='recognize-photo'\)\{recognizePhotoText\(\);return;\}/);
 const a=html.indexOf('// Build 109: generic'),b=html.indexOf('function photoSectionsFromText',a);
 const c=html.indexOf('function captureHTML()'),d=html.indexOf('function updateDiagnosticPanel',c);
 assert.ok(a>=0&&b>a&&c>=0&&d>c);
 new Function(html.slice(a,b)+html.slice(c,d)+`
  const assert=arguments[0],state={ocrText:'',geometryDraft:null,ocrBusy:false,photoURL:null},escapeAttr=s=>s,escape=s=>s,momentOptions=[];
  for(const photoURL of [null,'data:image/png;base64,abc']){
   state.photoURL=photoURL;
   const html=captureHTML(),grid=html.slice(html.indexOf('<div class="photo-capture-actions">'),html.indexOf('</div>'));
   assert.equal((grid.match(/class="outline-btn photo-capture-choice"/g)||[]).length,4);
   assert.equal((grid.match(/class="flat-ui-icon"/g)||[]).length,4);
   assert.equal((html.match(/id="aiAcquisitionPanel"/g)||[]).length,1);
   assert.equal((html.match(/data-action="toggle-ai-acquisition"/g)||[]).length,1);
   for(const label of ['Scatta una foto','Scegli una foto','Importa brano','Acquisizione AI'])assert.ok(grid.includes(label));
   assert.doesNotMatch(html,/Luna|Terra|Sol ·|Astra/);
  }
  assert.match(captureHTML(),/data-action="recognize-photo"/);
  assert.match(aiAcquisitionPanelHTML(),/Non disponibile/);
  assert.match(aiAcquisitionPanelHTML(),/class="primary-btn ai-start" disabled/);
  assert.equal((photoOcrFormHTML(true).match(/id="aiAcquisitionPanel"/g)||[]).length,1);
  assert.doesNotMatch(photoOcrFormHTML(false),/id="aiAcquisitionPanel"/);
  const slider={setAttribute(k,v){this[k]=v}},selection={},ticks=AI_ACQUISITION_LEVELS.map((_,i)=>({dataset:{aiLevel:String(i)},setAttribute(k,v){this[k]=v}}));
  const root={querySelector(q){return q==='#aiAcquisitionLevel'?slider:selection},querySelectorAll(){return ticks}};
  for(let i=0;i<4;i++){setAiAcquisitionLevel(String(i),root);assert.equal(slider.value,String(i));assert.equal(selection.textContent,AI_ACQUISITION_LEVELS[i].name);assert.equal(ticks.filter(t=>t['aria-current']==='true').length,1);assert.equal(ticks[i]['aria-current'],'true')}
  const panel={hidden:true},document={getElementById(){return panel}},button={setAttribute(k,v){this[k]=v}};
  toggleAiAcquisition(button);assert.equal(panel.hidden,false);assert.equal(button['aria-expanded'],'true');
  toggleAiAcquisition(button);assert.equal(panel.hidden,true);assert.equal(button['aria-expanded'],'false');
 `)(assert);
 console.log(rel+': OK');
}
for(const rel of ['release.json','ios/App/App/public/release.json'])assert.equal(JSON.parse(fs.readFileSync(path.join(base,rel))).build,109);
console.log('Build 109: controlli griglia, selettore e versioni superati.');
