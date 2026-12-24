// CANTORIA experimental AI conversion core. No keys, no OAuth tokens, no billing fallback.
// Native iOS transport must enforce verified per-user OAuth and keep tokens outside WKWebView.
export const PROMPT_URL = "https://raw.githubusercontent.com/gulinodesign-maker/CANTORIA/cantoria-ai-prompt/CANTORIA-PROMPT.md";
export const MODEL_URL = "https://raw.githubusercontent.com/gulinodesign-maker/CANTORIA/cantoria-ai-prompt/CANTORIA-MODELLO.cantoria.json";
const ROLES = new Set(["Ingresso","Atto penitenziale","Gloria","Salmo","Alleluia","Offertorio","Santo","Agnello di Dio","Comunione","Ringraziamento","Canto finale",""]);
const KINDS = new Set(["intro","verse","chorus","outro"]);
const fail = msg => { throw new Error(msg); };
const isObj = x => x !== null && typeof x === "object" && !Array.isArray(x);
const safeString = (x, max) => typeof x === "string" && x.length <= max;
const requiredText = (x,max) => safeString(x,max) && x.trim().length > 0;
const chord = x => requiredText(x,40) && /^[A-Z0-9#♯♭b+\-°øΔ()/\s.]+$/i.test(x);
function cells(marked) {
  let index=0;
  const result=[];
  // Exact tokenization of the CANTORIA v106 parseSyllables function.
  for(const chunk of marked.split(/(\s+)/)){
    if(!chunk)continue;
    if(/^\s+$/.test(chunk)){index+=chunk.length;continue;}
    for(const syl of chunk.split("|")){
      if(!syl)continue;
      result.push({start:index,end:index+syl.length});
      index+=syl.length;
    }
  }
  return result;
}
function cleanAnchor(a, positions) {
  if(!isObj(a)||!Number.isInteger(a.slot)||!positions[a.slot]||!chord(a.chord))fail("Ancoraggio non valido");
  const {start,end}=positions[a.slot];
  if(a.anchorCharacterIndex!==undefined&&a.anchorCharacterIndex!==null&&
    (!Number.isInteger(a.anchorCharacterIndex)||a.anchorCharacterIndex<start||a.anchorCharacterIndex>=end))fail("Indice carattere incoerente con slot");
  return {slot:a.slot,chord:a.chord,anchorCharacterIndex:a.anchorCharacterIndex??start};
}
function chordList(value) {
  if(!Array.isArray(value)||value.length>500||!value.every(chord))fail("Accordi strumentali non validi");
  return value.slice();
}
export function validateSongJSON(raw, {now=()=>new Date(),id=()=>globalThis.crypto.randomUUID()}={}) {
  if(typeof raw!=="string"||raw.length>3000000)fail("Risposta JSON troppo grande o assente");
  let p;try{p=JSON.parse(raw);}catch{fail("Risposta non JSON");}
  if(!isObj(p)||p.format!=="cantoria-song"||p.formatVersion!==1||!isObj(p.song))fail("Formato CANTORIA non valido");
  const s=p.song;
  if(!requiredText(s.title,160)||!safeString(s.author,160)||!safeString(s.key,80)||!ROLES.has(s.liturgicalRole))fail("Metadati non validi");
  if(!Array.isArray(s.sections)||!s.sections.length||s.sections.length>200)fail("Sezioni non valide");
  let lineCount=0, anchorCount=0, instrumentalCount=0;
  const sections=s.sections.map(sec=>{
    if(!isObj(sec)||!KINDS.has(sec.kind)||!requiredText(sec.name,160)||!Array.isArray(sec.lines)||sec.lines.length>500)fail("Sezione non valida");
    const result={id:id(),kind:sec.kind,name:sec.name,lines:sec.lines.map(line=>{
      if(!isObj(line)||!safeString(line.marked,2000)||!Array.isArray(line.anchors)||line.anchors.length>500)fail("Riga non valida");
      const positions=cells(line.marked);
      const anchors=line.anchors.map(a=>cleanAnchor(a,positions));
      let prev=-1;
      for(const a of anchors){
        if(a.anchorCharacterIndex<prev)fail("Ordine degli accordi incoerente");
        prev=a.anchorCharacterIndex;
      }
      ++lineCount;anchorCount+=anchors.length;
      return {marked:line.marked,anchors};
    })};
    if(sec.chordsOnly!==undefined){result.chordsOnly=chordList(sec.chordsOnly);instrumentalCount+=result.chordsOnly.length;}
    if(sec.chordRows!==undefined){if(!Array.isArray(sec.chordRows)||sec.chordRows.length>500)fail("Righe strumentali non valide");result.chordRows=sec.chordRows.map(chordList);instrumentalCount+=result.chordRows.reduce((n,r)=>n+r.length,0);}
    if(!result.lines.some(l=>l.marked.trim())&&!result.chordsOnly?.length&&!result.chordRows?.some(r=>r.length))fail("Sezione vuota");
    return result;
  });
  const timestamp=now().toISOString();
  const song={id:id(),title:s.title.trim(),subtitle:safeString(s.subtitle,400)?s.subtitle:"",key:s.key,source:"Trascrizione da fotografia (IA)",verified:false,sections,author:s.author.trim(),liturgicalRole:s.liturgicalRole,savedAt:timestamp};
  return {payload:{format:"cantoria-song",formatVersion:1,exportedAt:timestamp,song},counts:{sections:sections.length,lines:lineCount,anchors:anchorCount,instrumental:instrumentalCount},needsReview:true};
}
export function visibleModels(catalog) {
  if(!Array.isArray(catalog?.models))fail("Catalogo modelli non valido");
  return catalog.models.filter(m=>m?.visibility==="list"&&requiredText(m.slug,160)&&requiredText(m.display_name,160)).map(m=>({slug:m.slug,label:m.display_name}));
}
export async function makeRequest({model,catalog,photos,prompt,reference,allowWebSearch=false}) {
  if(!visibleModels(catalog).some(m=>m.slug===model))fail("Modello non disponibile per questo account");
  if(!Array.isArray(photos)||!photos.length||photos.length>12||!photos.every(p=>typeof p==="string"&&p.length<=2200000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(p)))fail("Fotografie non valide");
  if(!requiredText(prompt,50000)||!requiredText(reference,50000))fail("Prompt o modello tecnico non disponibili");
  validateSongJSON(reference);
  const apiInstructions= [
    "Modalità API CANTORIA: restituisci un solo oggetto JSON completo, senza Markdown, link, allegati o testo esterno.",
    "Il modello tecnico è fornito di seguito come testo. Non scaricare il file e non cercare spartiti. Usa esclusivamente il materiale musicale effettivamente visibile nelle foto dell’utente. Non ricostruire parti coperte o mancanti.",
    "La ricerca online, se disponibile, deve servire esclusivamente per verificare metadati.",
    "Non dichiarare di aver usato Python, generato un file su disco o verificato l’app. Non inventare dati.",
    "Lascia verified=false. Se titolo, autore o ruolo sono incerti, non inventarli. Se il titolo è assente usa una descrizione neutra."
  ].join("\n");
  return {model,store:false,stream:true,input:[
    {role:"developer",content:prompt+"\n\n"+apiInstructions+"\n\nMODELLO TECNICO:\n"+reference},
    {role:"user",content:[{type:"input_text",text:"Converti le foto fornite nel formato CANTORIA."},...photos.map(image_url=>({type:"input_image",image_url,detail:"high"}))]}
  ],...(allowWebSearch?{tools:[{type:"web_search"}]}:{})};
}
// Consumes already decoded Responses SSE events. Rejects any terminal non-success.
// No automatic retries or substitution of a more expensive model.
export async function collectResponse(events,{onStage=()=>{}}={}) {
  let output="", final=false, usage=null;
  onStage("analisi");
  for await (const event of events) {
    if(final)fail("Evento inatteso dopo il completamento");
    if(event.type==="response.output_text.delta"){
      if(typeof event.delta!=="string")fail("Risposta testuale non valida");
      output+=event.delta;
      if(output.length>3000000)fail("Risposta troppo grande");
      onStage("trascrizione");
    }
    else if(event.type==="response.completed"){ final=true; usage=event.response?.usage??null; }
    else if(["response.failed","response.incomplete","error","response.refusal.delta","response.refusal.done"].includes(event.type)){
      const code=event.response?.error?.code||event.code||event.type;
      fail("Analisi non completata: "+String(code).slice(0,120));
    }
  }
  if(!final||!output)fail("Risposta interrotta");
  onStage("validazione");
  const result=validateSongJSON(output);
  onStage("pronto");
  return {...result,usage};
}
