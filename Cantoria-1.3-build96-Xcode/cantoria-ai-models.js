/* Cantoria AI model packages: data only, no executable code, no network. */
(function(root){'use strict';
const FORMAT='cantoria-ai-model',ENGINE=1,MAX_BYTES=2*1024*1024;
const PARAMS=Object.freeze({minRowConfidence:43,minTextConfidence:58,maxUncertainFraction:.53,minTextCharacters:4,chordRowRatio:.55});
const RANGES={minRowConfidence:[30,85],minTextConfidence:[40,95],maxUncertainFraction:[.1,.8],minTextCharacters:[2,12],chordRowRatio:[.4,1]};
const clone=x=>JSON.parse(JSON.stringify(x));
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(x,k));
const assert=(ok,message)=>{if(!ok)throw Error(message);};
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':plain(x)?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
// Portable SHA-256 for WKWebView custom schemes (SubtleCrypto may be unavailable).
function sha256(text){
 const bytes=new TextEncoder().encode(text),len=bytes.length,buf=new Uint8Array(Math.ceil((len+9)/64)*64);buf.set(bytes);buf[len]=128;
 const dv=new DataView(buf.buffer);dv.setUint32(buf.length-4,(len*8)>>>0);dv.setUint32(buf.length-8,Math.floor(len*8/4294967296));
 const k=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
 const h=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]),w=new Uint32Array(64),ror=(x,n)=>(x>>>n)|(x<<(32-n));
 for(let off=0;off<buf.length;off+=64){for(let i=0;i<16;i++)w[i]=dv.getUint32(off+4*i);for(let i=16;i<64;i++){let x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(ror(x,7)^ror(x,18)^(x>>>3))+w[i-7]+(ror(y,17)^ror(y,19)^(y>>>10)))>>>0;}
  let [a,b,c,d,e,f,g,j]=h;for(let i=0;i<64;i++){const t1=(j+(ror(e,6)^ror(e,11)^ror(e,25))+((e&f)^(~e&g))+k[i]+w[i])>>>0,t2=((ror(a,2)^ror(a,13)^ror(a,22))+((a&b)^(a&c)^(b&c)))>>>0;j=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}
  for(const [i,v] of [a,b,c,d,e,f,g,j].entries())h[i]=(h[i]+v)>>>0;}
 return Array.from(h,x=>x.toString(16).padStart(8,'0')).join('');
}
function validateParameters(p){assert(exact(p,Object.keys(PARAMS)),'Parametri del modello non riconosciuti.');for(const [key,[lo,hi]] of Object.entries(RANGES)){assert(Number.isFinite(p[key])&&p[key]>=lo&&p[key]<=hi&&(key!=='minTextCharacters'||Number.isInteger(p[key])),'Parametro non valido: '+key);}return p;}
function cleanModel(raw){const {version,name,kind,input,classes,layers,confidenceThreshold}=raw;return {version,name,kind,input,classes,layers,confidenceThreshold};}
function validateModel(m,kind){
 assert(exact(m,['version','name','kind','input','classes','layers','confidenceThreshold']),'Struttura del classificatore non valida.');
 const reference=root.CantoriaAIWeights[kind];assert(m.version===reference.version&&m.kind===reference.kind&&canonical(m.input)===canonical(reference.input),'Classificatore incompatibile con il motore installato.');
 assert(typeof m.name==='string'&&m.name.length>0&&m.name.length<=100&&!/[\x00-\x1f<>]/.test(m.name),'Nome classificatore non valido.');
 assert(Number.isFinite(m.confidenceThreshold)&&m.confidenceThreshold>=.3&&m.confidenceThreshold<=1,'Soglia di confidenza non valida.');
 assert(Array.isArray(m.classes)&&m.classes.length>=2&&m.classes.length<=256&&new Set(m.classes).size===m.classes.length,'Vocabolario non valido.');
 const glyph=/^[\p{L}\p{N}\p{P}]$/u,chord=/^(?:[A-G]|DO|RE|MI|FA|SOL|LA|SI)(?:[#b♯♭])?(?:m|min|maj|dim|aug|sus|add|M|[-+°ø\d]){0,6}(?:\/(?:[A-G]|DO|RE|MI|FA|SOL|LA|SI)[#b♯♭]?)?$/i;
 for(const c of m.classes)assert(typeof c==='string'&&c.length<=18&&(c==='__UNKNOWN__'&&kind==='chord'||(kind==='glyph'?glyph:chord).test(c))&&!/[\[\]{}<>]/.test(c),'Etichetta non valida.');
 assert(Array.isArray(m.layers)&&m.layers.length>=2&&m.layers.length<=3,'Architettura non supportata.');
 let input=m.input.features,total=0;
 for(const l of m.layers){assert(exact(l,['shape','scale','bias','weightInt8Base64'])&&Array.isArray(l.shape)&&l.shape.length===2&&l.shape[0]===input&&Number.isInteger(l.shape[1])&&l.shape[1]>=2&&l.shape[1]<=256,'Dimensioni dei pesi non valide.');const n=input*l.shape[1];total+=n;assert(total<=450000,'Modello troppo grande per questo motore.');assert(Number.isFinite(l.scale)&&l.scale>0&&l.scale<=1&&Array.isArray(l.bias)&&l.bias.length===l.shape[1]&&l.bias.every(v=>Number.isFinite(v)&&Math.abs(v)<=1000),'Parametri numerici non validi.');assert(typeof l.weightInt8Base64==='string'&&l.weightInt8Base64.length===4*Math.ceil(n/3)&&/^[A-Za-z0-9+/]+={0,2}$/.test(l.weightInt8Base64)&&atob(l.weightInt8Base64).length===n,'Pesi non validi.');input=l.shape[1];}
 assert(input===m.classes.length,'Vocabolario e rete non corrispondono.');return m;
}
function seal(version,models,parameters=PARAMS){const body={format:FORMAT,formatVersion:1,engineVersion:ENGINE,version,models:{glyph:cleanModel(models.glyph),chord:cleanModel(models.chord)},parameters:clone(parameters)};return {...body,sha256:sha256(canonical(body))};}
function activatePackage(p){
 assert(exact(p,['format','formatVersion','engineVersion','version','models','parameters','sha256'])&&p.format===FORMAT&&p.formatVersion===1&&p.engineVersion===ENGINE,'File non compatibile: serve un pacchetto Cantoria AI per il motore 1.');
 assert(typeof p.version==='string'&&/^\d{1,3}\.\d{1,3}(?:\.\d{1,3})?(?:-[a-zA-Z0-9.-]{1,24})?$/.test(p.version),'Versione modello non valida.');
 assert(exact(p.models,['glyph','chord']),'Il pacchetto deve contenere testo e accordi.');validateModel(p.models.glyph,'glyph');validateModel(p.models.chord,'chord');validateParameters(p.parameters);
 assert(typeof p.sha256==='string'&&/^[a-f0-9]{64}$/.test(p.sha256),'Checksum mancante o non valido.');const {sha256:checksum,...body}=p;assert(sha256(canonical(body))===checksum,'File danneggiato: checksum non corrispondente.');
 const pkg=clone(p),rt=root.CantoriaAIRuntime;const glyph=rt.createClassifier(pkg.models.glyph),chord=rt.createClassifier(pkg.models.chord);
 for(const [classifier,model] of [[glyph,pkg.models.glyph],[chord,pkg.models.chord]]){const r=classifier.predictFeatures(new Float32Array(model.input.features));assert(Number.isFinite(r.confidence),'Modello numericamente non valido.');}
 return {pkg,glyph,chord,parameters:Object.freeze(pkg.parameters),version:pkg.version,digest:pkg.sha256,label:'Cantoria AI '+pkg.version};
}
function parse(text){assert(typeof text==='string'&&new TextEncoder().encode(text).length<=MAX_BYTES,'File modello troppo grande (massimo 2 MB).');let p;try{p=JSON.parse(text);}catch(_){throw Error('Il file deve essere JSON, non codice eseguibile.');}return activatePackage(p);}
// One atomic IndexedDB transaction for both active and rollback; independent of song storage.
function browserStorage(){let dbPromise;function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{if(!root.indexedDB){reject(Error('Memoria modelli non disponibile.'));return;}const req=root.indexedDB.open('cantoria-ai-models-v1',1);req.onupgradeneeded=()=>{req.result.createObjectStore('data');};req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result);};req.onerror=()=>reject(req.error||Error('Impossibile aprire memoria modelli.'));req.onblocked=()=>reject(Error('Memoria modelli occupata.'));});return dbPromise;}
 async function transaction(key,value,write){const d=await db();return new Promise((resolve,reject)=>{let result;const tx=d.transaction('data',write?'readwrite':'readonly');const s=tx.objectStore('data'),req=write?s.put(value,key):s.get(key);req.onsuccess=()=>{result=req.result;};tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Impossibile salvare il modello.'));});}return {get:k=>transaction(k,null,false),put:(k,v)=>transaction(k,v,true)};}
function createManager(storage){
 const builtin=activatePackage(seal('0.3',root.CantoriaAIWeights));let active=builtin,previous=null,hasPrevious=false,loading=true,warning='',pending=null,busy=false,report=null;
 const resolve=p=>p===null?builtin:activatePackage(p),encode=x=>x===builtin?null:x.pkg;
 const load=()=>pending||(pending=(async()=>{try{const record=await storage.get('models');if(record){assert(exact(record,['active','previous','hasPrevious'])&&typeof record.hasPrevious==='boolean','Memoria modelli non valida.');const next=resolve(record.active);let back=null;try{if(record.hasPrevious)back=resolve(record.previous);}catch(_){warning='Modello precedente non valido: ripristino di fabbrica disponibile.';}active=next;previous=back;hasPrevious=!!back;}try{report=await storage.get('report')||null;}catch(_){} }catch(err){warning='Modello incluso attivo. '+String(err?.message||err);active=builtin;previous=null;hasPrevious=false;}finally{loading=false;}return active;})());
 async function commit(next){await storage.put('models',{active:encode(next),previous:encode(active),hasPrevious:true});previous=active;hasPrevious=true;active=next;warning='';}
 async function change(work){if(busy)throw Error('Aggiornamento già in corso.');busy=true;try{await load();return await work();}finally{busy=false;}}
 return Object.freeze({load,snapshot:async()=>{await load();return active;},status:()=>({version:active.version,digest:active.digest,bytes:new TextEncoder().encode(JSON.stringify(active.pkg)).length,builtin:active===builtin,previous:hasPrevious?previous.version:null,loading,warning,reportAvailable:!!report}),
  importText:text=>change(async()=>{const next=parse(text);if(next.digest===active.digest)return false;await commit(next);return true;}),
  restore:()=>change(async()=>{if(!hasPrevious)throw Error('Nessun modello precedente.');await commit(previous);return true;}),
  reset:()=>change(async()=>{if(active===builtin)return false;await commit(builtin);return true;}),
  exportActive:async()=>{await load();return clone(active.pkg);},
  saveReport:async r=>{await load();report=clone(r);try{await storage.put('report',report);}catch(_){}},getReport:()=>report?clone(report):null
 });
}
const api={FORMAT,ENGINE,MAX_BYTES,PARAMS,seal,parse,sha256,canonical,createManager};root.CantoriaAIModelFormat=Object.freeze(api);root.CantoriaAIModels=createManager(browserStorage());
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
