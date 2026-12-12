const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),a=html.indexOf('function importJSON('),b=html.indexOf('const CANTORIA_FILE_VERSION',a);
assert.ok(a>=0&&b>a);
const store={songs:[],masses:[],flowTexts:{'2026-12-06|roman|gospel':'Testo precedente'}};
const ctx={store,normalizedSong:s=>({...s}),refreshDetectedKey:()=>{}};
vm.runInNewContext(html.slice(a,b),ctx);
const roundtrip=backup=>ctx.applyBackup(ctx.importJSON(JSON.stringify(backup)));
roundtrip({songs:[],masses:[{id:'m'}]});
assert.equal(store.flowTexts['2026-12-06|roman|gospel'],'Testo precedente');
roundtrip({songs:[{id:'s'}],masses:[{id:'m'}],flowTexts:{'2026-12-06|roman|gospel':'Lettura di prova\nSeconda riga','2026-12-06|ambrosian|gospel':'Testo ambrosiano',constructor:'ignore',bad:5}});
assert.deepEqual(JSON.parse(JSON.stringify(store)),{
  songs:[{id:'s'}],masses:[{id:'m'}],flowTexts:{'2026-12-06|roman|gospel':'Lettura di prova\nSeconda riga','2026-12-06|ambrosian|gospel':'Testo ambrosiano'}
});
assert.throws(()=>roundtrip({songs:[],masses:[],flowTexts:[]}),/non validi/);
assert.match(html,/const data=importJSON\(await file\.text\(\)\);applyBackup\(data\);persist\(\);/);
console.log('PASS: backup restores manual readings, old backups preserve existing readings.');
