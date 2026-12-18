import { initialRating, updateRating, displayRating, pickPuzzle } from './rating.js';

export const key='mentor-practice-v1';
export const levels={standard:'Standard',hard:'Schwer',extra:'Extra schwer'};
export const topics={fork:'Gabel',pin:'Fesselung',skewer:'Spieß',discoveredAttack:'Abzugsangriff',
  deflection:'Ablenkung',attraction:'Hinlenkung',sacrifice:'Opfer',hangingPiece:'Ungedeckte Figur',
  defensiveMove:'Verteidigung',quietMove:'Stiller Zug',kingsideAttack:'Königsangriff',
  promotion:'Umwandlung',mate:'Schachmatt',endgame:'Endspiel',pawnEndgame:'Bauernendspiel',
  rookEndgame:'Turmendspiel',opening:'Eröffnung',middlegame:'Mittelspiel'};
export const modes={rated:'Gewertet',theme:'Themen',errors:'Fehler'};
export const fresh=()=>({version:1,rating:initialRating(),mode:'rated',difficulty:'standard',
  theme:'fork',active:{},seen:[],misses:{},history:[],streak:0});
export function dueIds(data,now=Date.now()) {
  return Object.keys(data.misses).filter(k=>data.misses[k].due<=now)
    .sort((a,b)=>data.misses[a].due-data.misses[b].due);
}
export function deal(data, bank, now=Date.now()) {
  const {mode,active,theme,rating,difficulty}=data, prev=active[mode]?.id;
  let puzzle;
  if(mode==='errors') {
    const ids=dueIds(data,now);
    puzzle=bank.find(p=>p.id===(ids.find(id=>id!==prev)||ids[0]));
  } else {
    const excluded=new Set(data.seen);
    // An unfinished rated position must never leak through a theme exercise.
    for(const slot of Object.values(active)) if(slot) excluded.add(slot.id);
    const pool=mode==='theme'?bank.filter(p=>p.themes.includes(theme)):bank;
    puzzle=pickPuzzle(pool,excluded,rating,difficulty);
    if(!puzzle && mode==='theme') {
      puzzle=pickPuzzle(pool,new Set([prev,active.rated?.id]),rating,difficulty);
    }
  }
  if(!puzzle){delete active[mode];return;}
  if(mode==='theme'&&!data.seen.includes(puzzle.id)) data.seen.push(puzzle.id);
  active[mode]={id:puzzle.id,step:0,result:null,done:false,hint:0,reveal:false,delta:0,finishMove:null};
}
// Settle on the first failure or full clean solution. A correction cannot settle twice.
export function settle(data,p,won,now=Date.now()) {
  const a=data.active[data.mode];
  if(a.result!==null) return;
  a.result=won;
  if(data.mode==='rated'&&!data.seen.includes(p.id)) {
    const before=displayRating(data.rating);
    data.rating=updateRating(data.rating,p,won,now);
    a.delta=displayRating(data.rating)-before;
    data.history.push([p.id,won,now,Math.round(data.rating.r)]);
    data.streak=won?data.streak+1:0;
    data.seen.push(p.id);
  }
  if(!won) {
    // A missed review can be attempted again, but not on an endless same-puzzle loop.
    data.misses[p.id]={stage:0,due:data.mode==='errors'?now+600000:now};
  } else if(data.mode==='errors') {
    const stage=(data.misses[p.id]?.stage||0)+1;
    if(stage>=4) delete data.misses[p.id];
    else data.misses[p.id]={stage,due:now+[0,1,3,7][stage]*86400000};
  }
}
export function validate(data,byId) {
  function check(ok){if(!ok) throw Error('Speicherstand unvollständig oder ungültig.');}
  const finite=Number.isFinite, int=Number.isSafeInteger;
  const known=id=>typeof id==='string'&&byId.has(id);
  check(data?.version===1&&Object.hasOwn(modes,data.mode)&&Object.hasOwn(levels,data.difficulty)&&Object.hasOwn(topics,data.theme));
  const r=data.rating;
  check(r&&[r.r,r.rd,r.offset,r.last].every(finite)&&r.r>=0&&r.r<=10000&&r.rd>0&&r.rd<=350&&Math.abs(r.offset)<10000);
  check(!r.anchor||(int(r.anchor.value)&&int(r.anchor.n)));
  check(int(r.n)&&int(r.wins)&&int(data.streak)&&Array.isArray(data.history)&&data.history.length===r.n);
  check(Array.isArray(data.seen)&&data.seen.length<=byId.size&&data.seen.every(known));
  const seen=new Set(data.seen);
  check(data.history.every(h=>Array.isArray(h)&&seen.has(h[0])&&typeof h[1]==='boolean'&&finite(h[2])&&finite(h[3])));
  check(typeof data.misses==='object'&&typeof data.active==='object'&&!Array.isArray(data.misses)&&!Array.isArray(data.active));
  for(const [id,m] of Object.entries(data.misses)) check(known(id)&&int(m.stage)&&m.stage>=0&&m.stage<4&&finite(m.due));
  for(const [mode,a] of Object.entries(data.active)) {
    check(Object.hasOwn(modes,mode)&&known(a.id)&&[null,false,true].includes(a.result)&&typeof a.done==='boolean'&&typeof a.reveal==='boolean');
    check(int(a.step)&&a.step>=0&&a.step*2<byId.get(a.id).moves.length&&[0,1,2].includes(a.hint)&&int(a.delta));
    check(a.finishMove===null||typeof a.finishMove==='string'&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(a.finishMove));
  }
  return data;
}
