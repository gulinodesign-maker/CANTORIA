import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSongJSON,visibleModels,makeRequest,collectResponse} from './cantoria-ai-core.mjs';
const sample={format:'cantoria-song',formatVersion:1,song:{title:'Esempio tecnico',author:'',key:'',liturgicalRole:'',sections:[{kind:'verse',name:'TEST',lines:[{marked:'Al|fa  be|ta',anchors:[{slot:2,chord:'DO',anchorCharacterIndex:6}]}]}]}};
const json=()=>JSON.stringify(sample);
const catalog={models:[{slug:'example',display_name:'Test',visibility:'list'},{slug:'hidden',display_name:'Hidden',visibility:'hidden'}]};
test('accepts actual tokenization and retains literal text; not marked verified',()=>{
 const r=validateSongJSON(json()); assert.equal(r.payload.song.sections[0].lines[0].marked,'Al|fa  be|ta');assert.equal(r.payload.song.verified,false);assert.equal(r.counts.anchors,1);
});
test('rejects invalid anchors and role',()=>{
 for(const a of [{slot:4,chord:'DO'},{slot:2,chord:'DO',anchorCharacterIndex:3}]){
 const s=structuredClone(sample);s.song.sections[0].lines[0].anchors=[a];assert.throws(()=>validateSongJSON(JSON.stringify(s)));
 }
 const s=structuredClone(sample);s.song.liturgicalRole='not a role';assert.throws(()=>validateSongJSON(JSON.stringify(s)));
});
test('only visible catalog entries and selected model',async()=>{
 assert.deepEqual(visibleModels(catalog),[{slug:'example',label:'Test'}]);
 const args={catalog,photos:['data:image/png;base64,AAAA'],prompt:'test',reference:json()};
 await assert.rejects(makeRequest({...args,model:'hidden'}));
 const request=await makeRequest({...args,model:'example'});
 assert.equal(request.store,false);assert.equal(request.stream,true);assert.equal(request.input[1].content[1].type,'input_image');
});
test('validates completed streaming response and rejects partial/failed results',async()=>{
 const events=[{type:'response.output_text.delta',delta:json()},{type:'response.completed',response:{usage:{input_tokens:123}}}];
 const stages=[];const r=await collectResponse(events,{onStage:s=>stages.push(s)});
 assert.equal(r.usage.input_tokens,123);assert.deepEqual(stages,['analisi','trascrizione','validazione','pronto']);
 await assert.rejects(collectResponse(events.slice(0,1)));
 await assert.rejects(collectResponse([events[0],{type:'response.failed',response:{error:{code:'subscription_sharing_usage_limit_exceeded'}}}]));
});
test('accepts instrumental sections without inventing notes',()=>{
 const s=structuredClone(sample);s.song.sections=[{kind:'intro',name:'TEST',lines:[],chordsOnly:['DO']}];const r=validateSongJSON(JSON.stringify(s));assert.equal(r.counts.instrumental,1);
});
