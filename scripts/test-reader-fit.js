/* Screen-fit and chord-pill interaction regression.
   Pure mocks reproduce measurable DOM widths without changing the iOS app. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const editor=require('../score-editor.js');
const html=fs.readFileSync('index.html','utf8');
const js=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(js,'Inline JavaScript must exist');
new vm.Script(js);

const start=js.indexOf('function fitSongToDisplay(){');
const end=js.indexOf('// Bind chord positions AFTER',start);
assert.ok(start>=0&&end>start,'Full-song fitting function missing');
const fitCode=js.slice(start,end);
const longest='Frutto della nostra terra, del lavoro di ogni uomo';
const song={sections:[
 {lines:[{marked:'Un sacrificio gradito a Te.'}]},
 {lines:[{marked:longest},{marked:'Benedetto sei il Signore'}]}
]};
let font='',layoutWidth=330;
const col={get clientWidth(){return layoutWidth;},querySelector(){return {}}};
const layer={
 classList:{contains(){return false;}},
 querySelector(sel){return sel==='.sheet-column'?col:null;},
 style:{setProperty(key,value){if(key==='--reader-font')font=value;}},
 dataset:{}
};
const ctx={document:{
 querySelector(sel){return sel==='#readerLayer'?layer:null;},
 createElement(tag){assert.equal(tag,'canvas');return {getContext(){return {font:'',measureText(text){return {width:text.length*11};}}}}}
},window:{CantoriaEditor:editor},currentSong(){return song;},
getComputedStyle(){return {marginLeft:'7px'}},
Math};
vm.createContext(ctx);vm.runInContext(fitCode,ctx);
vm.runInContext('fitSongToDisplay()',ctx);
const widest=Number(layer.dataset.longestWidth);
assert.equal(widest,longest.length*11,'Longest line must be measured across ALL sections');
const narrowFont=parseFloat(font);
assert.ok(narrowFont>0&&narrowFont<26);
assert.ok(widest*narrowFont/26<=layoutWidth-7-8,
 'The actual longest lyric must fit the usable column width');
layoutWidth=620;vm.runInContext('fitSongToDisplay()',ctx);
const wideFont=parseFloat(font);
assert.ok(wideFont>=narrowFont&&wideFont<=26);
assert.equal(font,wideFont.toFixed(2)+'px');
assert.ok(!html.includes('width:max-content!important'),'Reader must never grow beyond the viewport');
assert.ok(html.includes('overflow-x:hidden!important'));
assert.ok(html.includes('fitSongToDisplay();alignChords();'),'Fit MUST precede chord positioning');
assert.ok(html.includes('font-size:var(--reader-font)!important'));

const pstart=js.indexOf('function alignChords(scope=document){');
const pend=js.indexOf('function render(){',pstart);
assert.ok(pstart>=0&&pend>pstart);
const placementCode=js.slice(pstart,pend);
const makeLabel=(sourceRatio,baseWidth)=>({
 dataset:{sourceRatio:String(sourceRatio)},
 style:{},
 getBoundingClientRect(){return {width:baseWidth*((parseFloat(this.style.fontSize)||13)/13)}}
});
const labels=[makeLabel(.75,70),makeLabel(.8,70),makeLabel(.87,70),makeLabel(.93,70)];
const band={
 clientWidth:240,style:{},
 getBoundingClientRect(){return {left:0}},
 querySelectorAll(sel){assert.equal(sel,'.chord-label');return labels}
};
const row={querySelector(sel){return sel==='.chord-band'?band:null}};
const placementContext={
 document:{},
 getComputedStyle(){return {fontSize:'13px'}},
 Math,
 readerCharRect(){return null}
};
vm.createContext(placementContext);vm.runInContext(placementCode,placementContext);
placementContext.scope={querySelectorAll(){return [row]}};
vm.runInContext('alignChords(scope)',placementContext);
const positions=labels.map(label=>({
 x:parseFloat(label.style.left),
 width:label.getBoundingClientRect().width
})).sort((a,b)=>a.x-b.x);
assert.ok(positions.every(p=>p.x>=0&&p.x+p.width<=240.1),'All chords must stay in the pill');
for(let i=1;i<positions.length;i++)
 assert.ok(positions[i].x>=positions[i-1].x+positions[i-1].width-.11,
  'Chords cannot overlap, especially not vertically');
assert.equal(band.style.width,'100%');
assert.ok(labels.every(l=>l.style.top==='50%'),'Pill chord labels must be vertically centered');

for(const requirement of [
 'data-action="edit-band"','function chordBandEditModal(m)',
 "target.dataset.action==='edit-band'",
 '#readerPaper .chord-band[data-action="edit-band"]',
 "action==='select-band-chord'","action==='add-band-chord'",
 "if(m.ai===-1)row.push(chord)"
])assert.ok(html.includes(requirement),'Chord-pill interaction missing: '+requirement);
// Distinguish a press directly on a note from a press on blank pill surface.
const gestureStart=js.indexOf(' const activate=(target)=>{',js.indexOf('function setupLongPress(){'));
const gestureEnd=js.indexOf(" root.addEventListener('pointerdown',e=>{",gestureStart);
assert.ok(gestureStart>=0&&gestureEnd>gestureStart);
const gestureState={modal:null};
const openChordCalls=[],renders=[];
const gestureContext={
 window:{CantoriaMIDIFollow:{isPlaying:()=>false}},state:gestureState,currentSong(){return {sections:[{lines:[{anchors:[{}]}],chordsOnly:['DO']}]}},
 openChordModal(...args){openChordCalls.push(args)},
 render(){renders.push(true)},
 Number
};
vm.createContext(gestureContext);
vm.runInContext(js.slice(gestureStart,gestureEnd)+'this.simActivate=activate;',gestureContext);
const target=(kind,dataset,hasRow=false)=>({
 dataset,
 classList:{contains(name){return name==='chord-label'&&kind==='chord'}},
 hasAttribute(name){return name==='data-row-index'&&hasRow}
});
gestureContext.simActivate(target('chord',{section:'0',line:'0',chord:'0',action:'edit-chord'}));
assert.deepEqual(openChordCalls.pop(),[0,0,0],'Long-press on accord itself edits the accord');
assert.equal(gestureState.modal,null,'Chord long-press must NOT open the color picker');
gestureContext.simActivate(target('band',{section:'0',line:'0',action:'edit-band'}));
assert.equal(gestureState.modal.type,'row-band-color','Empty pill opens ONLY color picker');
assert.equal(gestureState.modal.li,0);
gestureState.modal=null;
gestureContext.simActivate(target('chord',{section:'0',rowIndex:'-1',chord:'0',action:'edit-chord-only'},true));
assert.equal(gestureState.modal.type,'chord-only-edit','Intro note remains directly editable');
gestureState.modal=null;
gestureContext.simActivate(target('band',{section:'0',rowIndex:'-1',action:'edit-band'},true));
assert.equal(gestureState.modal.type,'row-band-color','Empty intro pill opens its own color');
assert.equal(gestureState.modal.rowIndex,-1);
assert.ok(html.includes('#readerPaper .chord-label.editable, #readerPaper .chord-band[data-action="edit-band"]'),
 'Chord labels must precede band target in pointer handling');

console.log('OK: global longest-phrase font, viewport fitting, chord collision, pill long-press editor');

const arStart=js.indexOf('function validateLitArchive('),arEnd=js.indexOf('function archiveDB(',arStart);
const arCtx={};vm.createContext(arCtx);vm.runInContext(js.slice(arStart,arEnd),arCtx);
const arRaw={format:'cantoria-liturgical-archive',formatVersion:1,version:'test',source:'synthetic',rights:'test',days:{'2026-12-06|roman':'a','2029-12-09|roman':'a','2026-12-06|ambrosian':'b'},celebrations:{a:{gospel:'Test A'},b:{gospel:'Test B'}}};
const ar=arCtx.validateLitArchive(arRaw);
assert.equal(arCtx.archivedFlowText(ar,'2026-12-06','roman','gospel'),'Test A');
assert.equal(arCtx.archivedFlowText(ar,'2029-12-09','roman','gospel'),'Test A');
assert.equal(arCtx.archivedFlowText(ar,'2026-12-06','ambrosian','gospel'),'Test B');
assert.equal(arCtx.archivedFlowText(ar,'2026-12-07','roman','gospel'),'');
assert.throws(()=>arCtx.validateLitArchive({...arRaw,rights:''}));
assert.throws(()=>arCtx.validateLitArchive({...arRaw,days:{'2026-02-31|roman':'a'}}));
console.log('PASS: archive validation, reusable celebrations, rite separation and missing date.');

const navStart=js.indexOf('function readerSwipeKind('),navEnd=js.indexOf('function swipeSong(',navStart);
const navCtx={};vm.createContext(navCtx);vm.runInContext(js.slice(navStart,navEnd),navCtx);
assert.equal(navCtx.readerSwipeKind('song','song:item'),'song');
assert.equal(navCtx.readerSwipeKind(null,'gospel'),'liturgical');
assert.equal(navCtx.boundedSongPage(2,1,3),2);
assert.equal(navCtx.boundedSongPage(0,-1,3),0);
assert.equal(navCtx.boundedSongPage(0,1,3),1);
assert.ok(html.includes('flex:0 0 20%'));
assert.ok(!html.includes('id="litArchiveURL"')&&!html.includes('id="litArchiveFile"'));
console.log('PASS: swipe separation, page boundaries, mini GRAFCET and managed source UI.');

const orderA=js.indexOf('function massItemRole('),orderB=js.indexOf('function massFlowIndex(',orderA);
const orderSongs=['Ingresso','Comunione','Ringraziamento','Canto finale','Alleluia','Offertorio','Comunione'].map((liturgicalRole,i)=>({id:String(i),liturgicalRole}));
const orderMass={items:orderSongs.map(s=>({id:s.id,songId:s.id})),date:'2026-12-13'};
const orderCtx={store:{songs:orderSongs},window:{CantoriaLiturgical:{roleNotes:()=>({skipGloria:true,skipAlleluia:false})}},liturgicalContextFor:()=>({rite:'roman'})};
vm.createContext(orderCtx);vm.runInContext(js.slice(orderA,orderB),orderCtx);
assert.equal(orderCtx.orderedMassItems(orderMass).map(x=>x.id).join(','),'0,4,5,1,6,2,3');
assert.equal(orderCtx.massFlow(orderMass).filter(x=>x.item).map(x=>x.item).join(','),'0,4,5,1,6,2,3');
assert.equal(orderMass.items.map(x=>x.id).join(','),'0,1,2,3,4,5,6');
assert.equal(orderCtx.massItemRank({label:'Acclamazione al Vangelo'},orderMass),orderCtx.massItemRank({label:'Alleluia'},orderMass));
console.log('PASS: stable liturgical sorting, unchanged original data, and GRAFCET order.');
