import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const base=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
for(const rel of ['index.html','ios/App/App/public/index.html']){
 const html=fs.readFileSync(path.join(base,rel),'utf8');
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/\bsrc=/.test(m[1]))new Function(m[2]);
 assert.match(html,/function photoOcrFormHTML\(inReader=false\)/);
 assert.match(html,/if\(action==='recognize-photo'\)\{recognizePhotoText\(\);return;\}/);
 assert.match(html,/data-action="toggle-ai-acquisition"/);
 assert.match(html,/class="primary-btn ai-start" disabled/);
 assert.match(html,/id="aiAcquisitionCost">Non disponibile/);
 const start=html.indexOf('// Build 108: selectable AI acquisition UI;');
 const end=html.indexOf('function photoOcrFormHTML',start);
 assert.ok(start>=0&&end>start);
 new Function(html.slice(start,end)+`
  const assert=arguments[0];
  const slider={setAttribute(k,v){this[k]=v}},selection={},ticks=AI_ACQUISITION_LEVELS.map((_,i)=>({dataset:{aiLevel:String(i)},setAttribute(k,v){this[k]=v}}));
  const root={querySelector(q){return q==='#aiAcquisitionLevel'?slider:selection},querySelectorAll(){return ticks}};
  assert.equal(aiLevelSelection(-1),2);assert.equal(aiLevelSelection(4),2);
  assert.match(aiAcquisitionPanelHTML(),/Sol · Alta/);
  assert.match(aiAcquisitionPanelHTML(),/ hidden/);
  for(let i=0;i<4;i++){setAiAcquisitionLevel(String(i),root);assert.equal(slider.value,String(i));assert.ok(selection.textContent.includes(AI_ACQUISITION_LEVELS[i].name));assert.equal(ticks.filter(t=>t['aria-current']==='true').length,1);assert.equal(ticks[i]['aria-current'],'true')}
  const panel={hidden:true},document={getElementById(){return panel}},button={setAttribute(k,v){this[k]=v}};
  toggleAiAcquisition(button);assert.equal(panel.hidden,false);assert.equal(button['aria-expanded'],'true');
  toggleAiAcquisition(button);assert.equal(panel.hidden,true);assert.equal(button['aria-expanded'],'false');
 `)(assert);
 console.log(rel+': OK');
}
for(const rel of ['release.json','ios/App/App/public/release.json'])assert.equal(JSON.parse(fs.readFileSync(path.join(base,rel))).build,108);
console.log('Build 108: controlli interfaccia e versioni superati.');
