(() => {
const boards=[
 ['Walnuss','#f0d9b5','#b58863','#e4c96a'],
 ['Salbei','#edf0d5','#789469','#f7e660'],
 ['Atlantik','#dce9ef','#6386a1','#ffd167'],
 ['Schiefer','#d7d9de','#707687','#97f1df'],
 ['Terrakotta','#ffe7ce','#bf7866','#ffe466'],
 ['Lavendel','#f0e5f4','#9582aa','#f9d56e']
];
const styles=['Klassik','Studio','Münzen'], sounds=['Holz','Glas','Synth'], taps=['Aus','Leicht','Deutlich'];
const original={...NAME}, defaults={board:0,pieces:0,sound:0,volume:60,tap:1,theme:0};
const key='mentor-style-1', settings={...defaults};
try{
 const saved=JSON.parse(localStorage.getItem(key));
 for(const [k,max] of Object.entries({board:5,pieces:2,sound:2,volume:100,tap:2,theme:2}))
   if(Number.isInteger(saved?.[k])&&saved[k]>=0&&saved[k]<=max)settings[k]=saved[k];
}catch{}
const shapes={
 p:'M12 36L14 32Q20 29 19 21A7 7 0 1 1 26 21Q25 29 31 32L33 36Z',
 r:'M9 8H15V14H20V8H25V14H30V8H36V19L31 23V31L35 36H10L14 31V23L9 19Z',
 n:'M9 36L14 30Q24 27 23 19L13 25L7 21L15 10L14 5L21 8L25 5Q38 14 34 31L37 36Z',
 b:'M10 36Q13 31 19 29Q6 21 22.5 5Q39 21 26 29Q32 31 35 36Z',
 q:'M7 12L15 20L16 9L22.5 19L29 9L30 20L38 12L32 31L35 36H10L13 31Z',
 k:'M20 5H25V10H30V14H25V19Q35 12 37 21Q38 26 31 31L34 36H11L14 31Q7 26 8 21Q10 12 20 19V14H15V10H20Z'
};
const defs=document.querySelector('svg defs');
for(const [pc,id] of Object.entries(original)){
 const white=pc===pc.toUpperCase(),kind=pc.toLowerCase(),fill=white?'#fffdf4':'#20232b',edge=white?'#262933':'#faf4e5';
 const detail={n:'M17 14h1',b:'M28 13L21 21',r:'M15 22H30',q:'M14 30H31',k:'M15 30H30',p:'M17 26H28'}[kind];
 const mark='<path d="'+shapes[kind]+'" stroke-linejoin="round"/><path d="M10 39H35" stroke-width="3"/><path d="'+detail+'" fill="none" stroke="'+edge+'" stroke-width="2.5"/>';
 defs.insertAdjacentHTML('beforeend','<g id="studio-'+id+'" fill="'+fill+'" stroke="'+edge+'" stroke-width="1.5" stroke-linecap="round">'+mark+'</g>'+
 '<g id="coin-'+id+'"><circle cx="22.5" cy="22.5" r="20" fill="'+fill+'" stroke="'+edge+'" stroke-width="1.6"/><circle cx="22.5" cy="22.5" r="17.5" fill="none" stroke="'+edge+'" opacity=".5"/><g transform="translate(6.75 6.75) scale(.7)" fill="'+edge+'" stroke="'+edge+'" stroke-linecap="round">'+mark.replace('stroke="'+edge+'"','stroke="'+fill+'"')+'</g></g>');
}
const el=id=>document.getElementById(id);
function piece(pc,i){return ['','studio-','coin-'][i]+original[pc];}
const media=matchMedia('(prefers-color-scheme: dark)');
function theme(i){
 const dark=i===2||(i===0&&media.matches);
 document.documentElement.classList.toggle('dark',dark);
 document.querySelector('meta[name=theme-color]').content=dark?'#171a1e':'#f7f4ee';
}
media.addEventListener('change',()=>theme(settings.theme));
function apply(){
 theme(settings.theme);
 window.palette=boards[settings.board];
 for(const pc of Object.keys(NAME))NAME[pc]=piece(pc,settings.pieces);
 document.querySelectorAll('.sndb').forEach(b=>b.textContent=SND?'Ton an':'Ton aus');
 window.dispatchEvent(new Event('mentor-style'));
}
const gate=document.createElement('input');
gate.type='checkbox';gate.setAttribute('switch','');gate.tabIndex=-1;
gate.setAttribute('aria-hidden','true');gate.style.cssText='position:fixed;opacity:0;pointer-events:none;left:0;top:0;width:1px;height:1px';
document.body.append(gate);
function vibrate(kind,level){
 if(!level)return;
 try{
  if(typeof navigator.vibrate==='function'){
   const t=level===1?12:32;
   navigator.vibrate(kind==='win'?[t,48,t*2]:kind==='err'?[t,35,t]:t);
  }else if('switch' in gate)gate.click();
 }catch{}
}
function play(kind,options){
 if(!options.volume)return;
 try{
  AC=AC||new(window.AudioContext||window.webkitAudioContext)();
  if(AC.state!=='running')AC.resume().catch(()=>{});
  const [wave,base,tail]=[['sine',440,.085],['sine',740,.31],['triangle',330,.17]][options.sound];
  const notes={win:[1,1.26,1.5],err:[.58,.43],cap:[.78,1.3],chk:[1,1.5],mov:[1]}[kind];
  notes.forEach((n,i)=>{
   const at=AC.currentTime+i*(kind==='cap'?.032:.09),osc=AC.createOscillator(),gain=AC.createGain();
   osc.type=wave;osc.frequency.setValueAtTime(base*n,at);
   if(options.sound===0)osc.frequency.exponentialRampToValueAtTime(base*n*.34,at+.054);
   gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.24*options.volume/100,at+.004);
   gain.gain.exponentialRampToValueAtTime(.0001,at+tail);
   osc.connect(gain);gain.connect(AC.destination);osc.start(at);osc.stop(at+tail+.01);
  });
 }catch{}
}
window.snd=(x,reply=false)=>{
 const kind=['win','mov','err','cap','chk'].includes(x)?x:/[+#]/.test(x)?'chk':x.includes('x')?'cap':'mov';
 if(!reply)vibrate(kind,settings.tap);
 if(SND)play(kind,settings);
};
window.mentorComplete=()=>snd('win');
window.sndTog=()=>{
 SND=!SND;
 if(SND&&!settings.volume)settings.volume=60;
 persist();apply();if(SND)play('mov',settings);
};
function persist(){
 try{localStorage.setItem(key,JSON.stringify(settings));localStorage.setItem('snd',SND?'1':'0');return true;}catch{return false;}
}
apply();
const dlg=document.createElement('dialog');dlg.id='studio';dlg.setAttribute('aria-labelledby','studioTitle');
document.body.append(dlg);
const options=(key,list,thumb=()=> '')=>'<div class="choices">'+list.map((label,i)=>'<button data-field="'+key+'" data-index="'+i+'">'+thumb(i)+label+'</button>').join('')+'</div>';
dlg.innerHTML='<header><strong id="studioTitle">Einstellungen · v4</strong><button id="dismiss" aria-label="Abbrechen">×</button></header>'+
 '<div class="fields"><h3>Darstellung</h3>'+options('theme',['System','Hell','Dunkel'])+
 '<h3>Haptik</h3>'+options('tap',taps)+'<p id="support"></p><button id="testTap">Haptik testen</button>'+
 '<h3>Brett &amp; Figuren</h3><svg id="sample" viewBox="0 0 270 90" aria-label="Brettvorschau"></svg>'+
 '<h3>Brett</h3>'+options('board',boards.map(b=>b[0]),i=>'<i style="--a:'+boards[i][1]+';--b:'+boards[i][2]+'"></i>')+
 '<h3>Figuren</h3>'+options('pieces',styles,i=>'<svg viewBox="0 0 90 45"><use href="#'+piece('N',i)+'"/><use x="45" href="#'+piece('k',i)+'"/></svg>')+
 '<h3>Klänge <input id="audioOn" aria-label="Ton aktiv" type="checkbox" switch></h3>'+options('sound',sounds)+
 '<label class="volume">Lautstärke <input id="loud" type="range" min="0" max="100"><output id="vol"></output></label>'+
 '<button id="tryWin">Erfolg testen</button> <button id="restore">Standard</button></div>'+
 '<footer><button id="accept">Übernehmen</button></footer>';
let draft;
dlg.addEventListener('close',()=>theme(settings.theme));
el('testTap').onclick=()=>vibrate('win',draft.tap);
function preview(){
 theme(draft.theme);el('testTap').disabled=!draft.tap;

 const [,light,dark]=boards[draft.board];
 el('sample').innerHTML=[...'rnbqkpPNBQKR'].map((pc,i)=>{
  const x=i%6*45,y=i<6?0:45;
  return '<rect x="'+x+'" y="'+y+'" width="45" height="45" fill="'+((i%2===0)===(i<6)?light:dark)+'"/><use x="'+x+'" y="'+y+'" href="#'+piece(pc,draft.pieces)+'"/>';
 }).join('');
 dlg.querySelectorAll('[data-field]').forEach(b=>b.setAttribute('aria-pressed',String(draft[b.dataset.field]===+b.dataset.index)));
 el('loud').value=draft.volume;el('vol').textContent=draft.volume+' %';el('audioOn').checked=draft.enabled;
 el('support').textContent=typeof navigator.vibrate==='function'?'Bei eigenen Zügen, Fehlern und Erfolg.':'switch' in gate?'iPhone: Safari unterstützt nur Schalterimpulse. Eine Vibration bei Zügen ist nicht garantiert.':'Dieser Browser unterstützt keine Haptik.';
}
el('customize').onclick=()=>{draft={...settings,enabled:SND};preview();dlg.showModal();dlg.querySelector('.fields').scrollTop=0;};
el('dismiss').onclick=()=>dlg.close();
el('restore').onclick=()=>{draft={...defaults,enabled:true};preview();};
el('audioOn').onchange=e=>{draft.enabled=e.target.checked;if(draft.enabled&&!draft.volume)draft.volume=60;preview();if(draft.enabled)play('mov',draft);};
el('loud').oninput=e=>{draft.volume=+e.target.value;draft.enabled=draft.volume>0;preview();};
el('loud').onchange=()=>play('mov',draft);
el('tryWin').onclick=()=>{if(draft.enabled)play('win',draft);vibrate('win',draft.tap);};
dlg.querySelectorAll('[data-field]').forEach(b=>b.onclick=()=>{
 const field=b.dataset.field;draft[field]=+b.dataset.index;
 if(field==='sound'){draft.enabled=true;if(!draft.volume)draft.volume=60;play('mov',draft);}
 if(field==='tap')vibrate('win',draft.tap);
 preview();
});
el('accept').onclick=()=>{
 const {enabled,...prefs}=draft;Object.assign(settings,prefs);SND=enabled;
 apply();dlg.close();if(!persist())alert('Auswahl gilt nur für diese Sitzung. Der lokale Speicher ist gesperrt.');
};
})();
