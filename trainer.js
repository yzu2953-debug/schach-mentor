import { gamePanel } from './games.js';
import { buildLine, explain } from './lines.js';
import { bindBoard } from './board.js';
import { displayRating, calibrate } from './rating.js';
import { key, fresh, levels, topics, modes, deal, settle, dueIds, validate } from './practice.js';

const $=id=>document.getElementById(id);
const root=$('vRated');
const paths={
  arrow:'M5 12h14m-6-6 6 6-6 6', next:'m9 6 6 6-6 6',
  chart:'M4 20V4m0 16h16M8 14l4-5 4 2 4-6',
  bulb:'M9 17v-1c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8v1H9Zm1 4h4',
  eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  close:'m6 6 12 12M6 18 18 6', check:'m4 12 5 5L20 6',
};
const icon=k=>`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const options=obj=>Object.entries(obj).map(([v,t])=>`<option value="${v}">${t}</option>`).join('');
const delta=n=>n>0?'+'+n:String(n).replace('-','−');
const shortDate=t=>new Date(t).toLocaleString('de-DE',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const errText='Der lokale Speicher ist gesperrt oder voll. Sichere deinen Stand unter Rätselrating.';
const blankMode=()=>`<div class="rEmpty"><h2 id="rEmptyTitle"></h2><p id="rEmptyNote"></p>
  <button class="primary" data-switch="rated">Gewertet spielen ${icon('arrow')}</button></div>`;
function layout() {
  root.innerHTML=`<div class="rHeading">
    <div class="rTop flex">
      <button id="rProfile" aria-label="Rätselrating, Verlauf und Einstellungen"><span><small>Rätselrating</small><strong id="rValue"></strong></span>${icon('next')}</button>
      <div><small>Serie</small><strong id="rStreak"></strong></div>
      <div><small>Heute richtig</small><strong id="rToday"></strong></div>
    </div>
    <div id="rModes" class="rModes" role="group" aria-label="Trainingsart">
      ${Object.entries(modes).map(([k,v])=>`<button data-switch="${k}">${v}</button>`).join('')}
    </div>
    <p id="rAlert" role="alert" hidden></p>
  </div>
  <div class="rPlay">
    <div id="rEmpty" hidden>${blankMode()}</div>
    <div id="rBoardBlock">
      <div class="turn flex"><span id="rSide" class="rSide"></span>
        <select id="rLevel" aria-label="Schwierigkeit">${options(levels)}</select>
        <select hidden id="rTheme" aria-label="Thema">${options(topics)}</select>
        <span class="minor" id="rRepetition" hidden>Wiederholung</span>
      </div>
      <div class="rBoard"><svg class="board" viewBox="0 0 360 360" id="rbd" role="group" aria-label="Rätselbrett"></svg><div id="mistake" hidden role="alert"></div></div>
      <div id="arrows" hidden><button id="backMove">← Zurück</button><strong id="moveNo"></strong><button id="forwardMove">Vor →</button></div>
    </div>
  </div>
  <div class="rSidePanel">
    <div id="rActions">
      <div id="rStatus" role="status" aria-live="polite"></div>
      <div class="rTools">
        <button id="rHint">${icon('bulb')}<span>Tipp</span></button>
        <button id="rReveal">${icon('eye')}Lösung</button>
      </div>
      <p class="rFoot" id="rRule"></p>
    </div>
    <div id="rEnd" class="rEnd" hidden>
      <div role="status" aria-atomic="true">
        <div class="outcome" id="rOutcome"></div><p class="minor" id="rSummary"></p>
      </div>
      <div class="rLine" id="rReplay" role="group" aria-label="Lösung nachspielen"></div>
      <div class="rExplanation"><h3 id="rMotif"></h3><p id="rNote"></p></div>
      <div class="rForward" id="rForward"><button id="rNext" class="primary">Nächstes Rätsel ${icon('arrow')}</button></div>
      <p class="sources"><a id="rSource" target="_blank" rel="noopener noreferrer">Original auf Lichess</a></p>
    </div>
  </div>
  <div class="rSecondary">
    <div class="rFoot"><button id="rDetails">${icon('chart')} Rating &amp; Verlauf</button><span id="offlineState" role="status">Offline-Speicher wird geprüft …</span></div>
  </div>
  <dialog id="rDialog" aria-labelledby="rDialogTitle">
    <div class="flex"><h2 id="rDialogTitle">Dein Rätselrating</h2><button id="rClose" aria-label="Schließen">${icon('close')}</button></div>
    <div id="rDialogBody"></div>
  </dialog>
  <dialog id="rPromo" aria-labelledby="rPromoTitle"><h2 id="rPromoTitle">Figur wählen</h2><p class="rTools" id="rPieces"></p><button id="rCancel">Abbrechen</button></dialog>`;
}
async function load() {
  const res=await fetch('./puzzles.json');
  if(!res.ok) throw Error('Rätselbank nicht erreichbar');
  const bank=await res.json(), byId=new Map(bank.map(p=>[p.id,p]));
  let data=fresh(), warning='',blocked=false;
  try {
    const saved=localStorage.getItem(key);
    if(saved) data=validate(JSON.parse(saved),byId);
  } catch {
    blocked=true;
    warning='Dein bisheriger Stand konnte nicht gelesen werden. Er bleibt unangetastet. Änderungen sind nur für diese Sitzung verfügbar.';
  }
  layout();
  const status=$('offlineState');
  function offlineState(ready){
    status.classList.toggle('ready',ready);
    status.textContent=ready?'✓ Offline bereit':'Offline-Start noch nicht verfügbar';
    if($('rOffline'))$('rOffline').textContent=ready?
      'Alle 10.000 Rätsel und das Brett sind offline verfügbar.':
      'Öffne die App einmal mit Internet und warte auf „Offline bereit“.';
  }
  async function checkCache(){
    const timeout=setTimeout(()=>offlineState(false),15000);
    try{
      const reg=await window.offlineSetup;
      if(!reg?.active){clearTimeout(timeout);offlineState(false);return;}
      const channel=new MessageChannel();
      channel.port1.onmessage=e=>{clearTimeout(timeout);offlineState(e.data);channel.port1.close();};
      reg.active.postMessage('offline-status',[channel.port2]);
    }catch{clearTimeout(timeout);offlineState(false);}
  }
  checkCache();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkCache();});
  let active,puzzle,solution,review,selected=null,flash='',waiting=null,cacheId=null,stale=false;
  const board=$('rbd');
  function warn(text){$('rAlert').textContent=text;$('rAlert').hidden=!text;}
  warn(warning);
  function save() {
    if(blocked||stale) return;
    try{localStorage.setItem(key,JSON.stringify(data));}catch{warn(errText);}
  }
  window.addEventListener('storage',e=>{
    if(e.key!==key) return;
    stale=true; warn('Der Stand hat sich in einem anderen Fenster geändert. Zum Fortsetzen neu laden.');
    const reload=document.createElement('button');reload.textContent='Neu laden';reload.onclick=()=>location.reload();$('rAlert').append(reload);
  });
  let failTimer,examining=null;
  function clearError(){
    clearTimeout(failTimer);board.classList.remove('failed');$('mistake').hidden=true;
    board.querySelector('.badSquare')?.remove();
  }
  function reject(to,text){
    clearError();void board.getBoundingClientRect();
    board.classList.add('failed');$('mistake').textContent='✕  '+text;$('mistake').hidden=false;
    const [x,y]=sqXY(to,solution.side==='b');
    $('mistake').style.top=y<180?'78%':'12%';
    board.querySelector('.ov').insertAdjacentHTML('beforeend',`<rect class="badSquare" x="${x+2}" y="${y+2}" width="41" height="41" fill="#ed20205c" stroke="#bb1521" stroke-width="4"/>`);
    snd('err');failTimer=setTimeout(clearError,1700);
  }
  const targets=bindBoard(board,()=>({
    flip:solution?.side==='b',locked:examining!==null||stale||!active||active.done||!!waiting||$('rPromo').open,
    selected,legal:active?solution.steps[active.step].legal:[]
  }),sq=>{clearError();selected=sq;draw();},choose,(from,to)=>{
    selected=from;flash='Dieses Feld ist nicht erlaubt. Kein Punktabzug.';render();reject(to,'Zug nicht erlaubt');
  });
  function setSlot(next=false) {
    clearError();examining=null;selected=null;flash='';waiting=null;review=null;
    if(next||!data.active[data.mode]) deal(data,bank);
    active=data.active[data.mode]; puzzle=byId.get(active?.id);
    if(puzzle) {
      solution=buildLine(puzzle);
      if(active.finishMove) {
        const s=solution.steps[active.step],answer=s.answers[active.finishMove];
        if(answer?.terminal && active.finishMove!==s.best) {
          solution.line=[...solution.line.slice(0,2*active.step),{uci:active.finishMove,...answer}];
          Object.assign(solution,explain(puzzle,solution.line));
        }
      }
      if(active.done) review=solution.line.length-1;
    } else solution=null;
    save();render();
  }
  function focusResult() {
    if(root.hidden||!matchMedia('(max-width: 879px)').matches) return;
    const turn=root.querySelector('.turn'),tabs=$('tabs');
    const top=turn.getBoundingClientRect().top-tabs.getBoundingClientRect().bottom;
    if(top>0) window.scrollBy({top,behavior:'instant'});
  }
  window.addEventListener('mentor-style',()=>{cacheId=null;draw();});
  function draw() {
    if(!active) return;
    const {steps,line,side,intro}=solution, s=steps[active.step];
    const prev=active.step?line[2*active.step-1]:intro;
    const last=active.done?line.length-1:active.step*2-1;
    const index=active.done?review:examining??last;
    const state=active.done||examining!==null?(index<0?intro:line[index]):waiting||prev;
    $('arrows').hidden=!!waiting||last<0;
    $('backMove').disabled=index<=-1;$('forwardMove').disabled=index>=last;
    $('moveNo').textContent=(index+1)+' / '+(last+1);
    if(examining!==null)$('rSide').textContent='Rückblick';
    board.classList.toggle('taking',state.san.includes('x'));

    const hl=selected?[selected]:[state.uci.slice(0,2),state.uci.slice(2,4)];
    const dots=selected?s.legal.filter(u=>u.startsWith(selected)).map(u=>u.slice(2,4)):[];
    const hint=examining===null&&!active.done&&!waiting&&active.hint;
    const rings=hint?[{sq:s.best.slice(0,2),c:'line'}]:[];
    const arrows=hint===2?[{u:s.best,c:'#2966a3',m:'ah'}]:[];
    const check=/[+#]$/.test(state.san)?kingSq(parseFen(state.fen),state.fen.split(' ')[1]):null;
    paint('rbd',state.fen,side==='b',{hl,dots,rings,arrows,check},cacheId!==puzzle.id);
    cacheId=puzzle.id;
    targets(state.fen);
    board.classList.toggle('success',active.done&&!active.reveal);
  }
  function render() {
    const midnight=new Date().setHours(0,0,0,0),today=data.history.filter(h=>h[2]>=midnight);
    $('rValue').textContent=displayRating(data.rating);
    $('rStreak').textContent=data.streak;
    $('rToday').textContent=today.filter(h=>h[1]).length+' / '+today.length;
    const due=dueIds(data).length;
    for(const b of $('rModes').children) {
      b.setAttribute('aria-pressed',String(b.dataset.switch===data.mode));
      b.disabled=!!waiting;
      if(b.dataset.switch==='errors') b.textContent='Fehler'+(due?' · '+due:'');
    }
    $('rBoardBlock').hidden=!active;$('rEmpty').hidden=!!active;
    $('rActions').hidden=!active||active.done;$('rEnd').hidden=!active||!active.done;
    if(!active) {
      const empty=data.mode==='errors', pending=Object.values(data.misses).map(m=>m.due);
      $('rEmptyTitle').textContent=empty?'Keine Fehler fällig':'Alle Aufgaben gespielt';
      $('rEmptyNote').textContent=empty?(pending.length?'Nächste Wiederholung am '+shortDate(Math.min(...pending))+' Uhr.':'Sobald du einen Zug verfehlst oder Hilfe nutzt, kannst du die Stellung hier noch einmal üben.'):'Im Themenmodus kannst du bekannte Stellungen erneut lösen.';
      const b=$('rEmpty').querySelector('button');b.dataset.switch=empty?'rated':'theme';b.textContent=empty?'Gewertet spielen':'Themen üben';
      return;
    }
    const black=solution.side==='b';
    $('rSide').textContent=active.done?(review<0?'Startstellung':'Zug '+(review+1)+' von '+solution.line.length):(black?'Schwarz':'Weiß')+' am Zug';
    $('rSide').classList.toggle('black',black);
    $('rLevel').hidden=data.mode!=='rated';$('rLevel').value=data.difficulty;
    $('rTheme').hidden=data.mode!=='theme';$('rTheme').value=data.theme;
    $('rRepetition').hidden=data.mode!=='errors';
    $('rLevel').disabled=$('rTheme').disabled=!!waiting;
    draw();
    if(active.done) return showResult();
    if(examining!==null){
      $('rStatus').textContent='Mit „Vor“ zurück zum aktuellen Zug.';
      $('rHint').disabled=$('rReveal').disabled=true;return;
    }
    const status=$('rStatus');
    status.classList.toggle('error',active.result===false);
    const prev=active.step?solution.line[2*active.step-1]:solution.intro;
    const loss=active.result===false&&data.mode==='rated'?delta(active.delta)+' · ':'';
    status.textContent=loss+(flash||(active.hint?'Achte auf die markierte Figur.':active.result===false?'Versuch es noch einmal.':active.step?'Richtig! Antwort '+prev.san+' · Weiter geht’s.':'Nach '+prev.san+' · Finde den besten Zug.'));
    $('rHint').disabled=active.hint>=2||!!waiting;$('rReveal').disabled=!!waiting;
    $('rHint').querySelector('span').textContent=active.hint?'Zug zeigen':'Tipp';
    $('rRule').textContent=data.mode==='rated'?(active.result===false?'Schon gewertet. Du kannst jetzt frei weiterüben.':'Tipp oder Lösung zählt als Fehlversuch.'):(data.mode==='errors'?'Ohne Wertung. Löse die Stellung erneut ohne Hilfe.':'Themenübung ohne Wertung.');
  }
  function showResult() {
    const {result,reveal,delta:change}=active, {line}=solution;
    const won=result===true;
    const outcome=$('rOutcome');
    outcome.classList.toggle('ok',!reveal);
    const label=reveal?'Lösung':!won?'Nach Korrektur gelöst':line.at(-1).san.endsWith('#')?'Schachmatt!':'Gelöst!';
    outcome.innerHTML=(reveal?'':icon('check'))+label+(data.mode==='rated'?`<span class="delta ${won?'':'loss'}">${delta(change)}</span>`:'');
    const rate=displayRating({...data.rating,r:puzzle.rating});
    const resultNote=won?(data.mode==='errors'?'Wiederholt':'Ohne Hilfe'):'Zur Wiederholung';
    $('rSummary').textContent=`${resultNote} · Rätsel ${rate}${data.mode==='rated'?'':' · ungewertet'}`;
    $('rMotif').textContent=solution.title;$('rNote').textContent=solution.note;
    $('rReplay').innerHTML=[{san:'Start'},...line].map((m,i)=>`<button class="${i%2===0?'reply':''} ${review===i-1?'on':''}" data-ply="${i-1}" aria-pressed="${review===i-1}">${m.san}</button>`).join('');
    $('rSource').href='https://lichess.org/training/'+puzzle.id.slice(8);
    $('rForward').classList.toggle('neutral',reveal);
    $('rNext').innerHTML=(data.mode==='errors'&&!dueIds(data).length?'Wiederholung abschließen':'Nächstes Rätsel')+' '+icon('arrow');
  }
  function choose(from,to) {
    const choices=solution.steps[active.step].legal.filter(u=>u.startsWith(from+to));
    if(choices.length===1) return attempt(choices[0]);
    if(!choices.length) return;
    const names={q:'Dame',r:'Turm',b:'Läufer',n:'Springer'};
    $('rPieces').innerHTML=choices.map(u=>`<button data-uci="${u}">${names[u[4]]}</button>`).join('');
    draw();$('rPromo').showModal();
  }
  $('rCancel').onclick=()=>$('rPromo').close();
  $('rPieces').onclick=e=>{
    const u=e.target.dataset.uci;
    if(u) {$('rPromo').close();attempt(u);}
  };
  function attempt(uci) {
    if(waiting||stale||!active||active.done) return;
    const s=solution.steps[active.step],answer=s.answers[uci];selected=null;
    clearError();if(!answer) {
      settle(data,puzzle,false);flash='Falscher Zug. Versuch es noch einmal.';save();render();reject(uci.slice(2,4),'Falscher Zug');return;
    }
    active.hint=0;flash='';
    if(answer.terminal) {
      active.finishMove=uci;active.done=true;
      settle(data,puzzle,true);setSlot();focusResult();window.mentorComplete?.();
      return;
    }
    waiting={uci,...answer};active.step++;save();
    snd(answer.san);flash='Richtig!';render();
    const previous=waiting;
    setTimeout(()=>{
      if(waiting!==previous) return;
      waiting=null;flash='';if(!root.hidden) snd(s.reply.san,true);render();
    },matchMedia('(prefers-reduced-motion: reduce)').matches?300:answer.san.includes('x')?1100:780);
  }
  $('rHint').onclick=()=>{
    if(stale||waiting||!active||active.done||active.hint>=2) return;
    settle(data,puzzle,false);selected=null;active.hint++;
    flash=active.hint===1?'Zieh mit der markierten Figur.':'Folge dem Pfeil auf dem Brett.';
    save();render();
  };
  $('rReveal').onclick=()=>{
    if(stale||waiting||!active||active.done) return;
    settle(data,puzzle,false);active.reveal=true;active.done=true;setSlot();focusResult();
  };
  function navigate(dir){
    if(!active||waiting||$('arrows').hidden)return;
    const last=active.done?solution.line.length-1:active.step*2-1;
    const n=Math.min(last,Math.max(-1,(active.done?review:examining??last)+dir));
    if(active.done)review=n;else examining=n===last?null:n;
    clearError();selected=null;render();
  }
  $('backMove').onclick=()=>navigate(-1);$('forwardMove').onclick=()=>navigate(1);
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]')||e.target.matches('select,input')||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    navigate(e.key==='ArrowLeft'?-1:1);
  });
  $('rReplay').onclick=e=>{
    const b=e.target.closest('[data-ply]');
    if(b) {review=Number(b.dataset.ply);render();}
  };
  $('rNext').onclick=()=>{if(!stale&&active?.done){setSlot(true);window.scrollTo(0,0);}};
  root.addEventListener('click',e=>{
    const mode=e.target.closest('[data-switch]')?.dataset.switch;
    if(!mode||waiting||stale||(mode===data.mode&&active))return;
    data.mode=mode;
    if(mode==='errors'&&data.active.errors?.done) delete data.active.errors;
    setSlot();window.scrollTo(0,0);
  });
  $('rLevel').onchange=e=>{
    if(stale||waiting) return;
    data.difficulty=e.target.value;
    if(active.result===null&&active.step===0) {
      if(!data.seen.includes(active.id)) data.seen.push(active.id);
      setSlot(true);
    } else {
      save();render();
      if(active.done) $('rSummary').textContent+=' · Ab nächstem Rätsel '+levels[data.difficulty];
      else $('rRule').textContent='Ab dem nächsten Rätsel gilt „'+levels[data.difficulty]+'“.';
    }
  };
  $('rTheme').onchange=e=>{if(!stale&&!waiting){data.theme=e.target.value;setSlot(true);}};
  function chart() {
    const series=data.history.slice(-40).map(h=>h[3]),min=Math.min(...series),max=Math.max(...series);
    if(series.length<2) return '';
    const coords=series.map((r,i)=>[4+312*i/(series.length-1),63-(r-min)*54/(max-min||1)]);
    return `<svg class="rChart" role="img" aria-label="Verlauf der letzten ${series.length} Wertungen" viewBox="0 0 320 72" preserveAspectRatio="none">
      <path d="M4 69H316" stroke="#cbc4b7"/><path d="M${coords.join(' L')}" stroke="#286644" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="316" cy="${coords.at(-1)[1]}" r="3.5" fill="#286644"/></svg>`;
  }
  function weakness() {
    const attempts=data.history.slice(-60);
    const candidates=Object.keys(topics).map(topic=>{
      const relevant=attempts.filter(h=>byId.get(h[0])?.themes.includes(topic));
      const misses=relevant.filter(h=>!h[1]).length;
      return {topic,misses,n:relevant.length,score:(misses+1)/(relevant.length+3)};
    }).filter(t=>t.n>=3&&t.misses>=2);
    return candidates.sort((a,b)=>b.score-a.score||b.n-a.n)[0];
  }
  function dialog(message='') {
    const r=data.rating,anchor=r.anchor,focus=weakness();
    $('rDialogTitle').textContent=`Rätselrating · ${displayRating(r)}`;
    $('rDialogBody').innerHTML=`
      <p class="minor">${r.n<20?'Vorläufige Schätzung · '+r.n+' von 20 zur Einstufung':'Lokale Schätzung · '+r.n+' gewertet'} · ${r.wins} richtig</p>
      ${chart()}
      <div class="rHistory">${data.history.slice(-12).map(h=>h[1]?'<span class="won">✓</span>':'<span class="lost">×</span>').join('')}</div>
      <p class="minor">${r.n?'Zuletzt '+Math.min(12,r.n)+(r.n===1?' Erstversuch · ':' Erstversuche · '):''}${data.seen.length} von ${bank.length.toLocaleString('de-DE')} Rätseln gesehen.</p>
      ${focus?`<div class="rFocus"><strong>${topics[focus.topic]}</strong>
        <p class="minor">Bei ${focus.misses} von ${focus.n} Aufgaben zu diesem Thema hast du zuletzt Hilfe gebraucht oder einen Zug verfehlt.</p>
        <button id="rPracticeWeak">Dieses Thema üben</button></div>`:''}
      <h3>Mit Chess.com abgleichen</h3>
      <p class="minor">${anchor?`Abgeglichen auf ${anchor.value} nach ${anchor.n} Aufgaben.`:'Der Startwert 1350 ist geschätzt.'} Trage am besten nach 20 Aufgaben dein aktuelles Chess.com-Rätselrating ein. Der Abgleich verschiebt die Anzeige. Deine Aufgaben und Ergebnisse bleiben erhalten.</p>
      <form class="flex" id="rForm"><input required type="number" min="100" max="5000" step="1" inputmode="numeric" id="rAnchor" aria-label="Chess.com-Rätselrating" placeholder="Rätselrating"><button>Abgleichen</button></form>
      ${anchor?'<button class="rReviewLink" id="rReset">Abgleich entfernen</button>':''}
      <p class="minor" role="status" id="rSaved"></p>
      <details><summary>So funktioniert die Wertung</summary>
      <p class="minor">Glicko vergleicht deinen ersten Versuch mit der Schwierigkeit der Aufgabe. Löse alle Züge ohne Hilfe. Ein Fehler, Tipp oder Aufdecken zählt einmal als Verlust. Es gibt keinen Zeitabzug. Wiederholungen und Themen bleiben ungewertet.</p>
      <p class="minor">Die 10.000 Stellungen und ihre Ausgangswerte stammen von <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noopener noreferrer">Lichess (CC0)</a>. Beide Plattformen verwenden unterschiedliche Rätselsammlungen. Der Schätzwert ist unabhängig von deinem Chess.com-Konto und misst keine Spielstärke in Partien.</p>
      <p class="minor">Die App prüft die gespeicherte Zugfolge und akzeptiert jedes direkte Matt. Andere Gewinnwege können abweichen. Fehler wiederholst du nach der ersten Korrektur nach einem, drei und sieben Tagen.</p></details>
      <h3>Dein Speicherstand</h3>
      <p class="minor">Fortschritt und Wertung liegen auf diesem Gerät. Sichere sie vor einem Browser- oder Gerätewechsel.</p>
      <div class="rTools"><button id="rExport">Sichern</button><button id="rImport">Laden</button></div>
      <input id="rFile" type="file" accept=".json,application/json" hidden>
      <p class="minor" id="rFileMsg" role="status"></p>
      <h3>Auf dem iPhone</h3>
      <p class="minor">In Safari über „Teilen“ → „Zu Home-Bildschirm hinzufügen“ wählen, „Als Web-App öffnen“ aktivieren und hinzufügen. Öffne danach das neue Symbol mit Internet, bis „Offline bereit“ erscheint.</p>
      <p id="rOffline" class="minor">${window.isSecureContext?'Offline-Status wird geprüft …':'Für diese WLAN-Adresse muss dein Mac im Heimnetz erreichbar sein.'}</p>
      <details><summary>Quellen und Lizenzen</summary>
      <p class="minor">Klassische Figuren von <a href="https://commons.wikimedia.org/wiki/File:Chess_bdt45.svg" target="_blank" rel="noopener noreferrer">Cburnett</a>, als SVG über python-chess eingebettet und für das Brett angepasst. Die Figuren stehen unter <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0</a>. Schachregeln von <a href="./chess.LICENSE.txt">chess.js</a>. Rätsel von Lichess (CC0).</p></details>`;
    $('rSaved').textContent=message;
    if(focus) $('rPracticeWeak').onclick=()=>{
      if(stale||waiting) return;
      $('rDialog').close();data.mode='theme';data.theme=focus.topic;setSlot(true);window.scrollTo(0,0);
    };
    checkCache();
    function sync(value) {
      if(stale) return;
      data.rating=calibrate(data.rating,value);save();render();
      dialog(value===null?'Abgleich entfernt.':'Anzeige abgeglichen.');
    }
    $('rForm').onsubmit=e=>{e.preventDefault();sync($('rAnchor').valueAsNumber);};
    if($('rReset')) $('rReset').onclick=()=>sync(null);
    const allowed=k=>/^(chess-training-v1|pzres|pzi|pos-\d+|snd)$/.test(k);
    $('rExport').onclick=()=>{
      const legacy={};
      try{for(const k of Object.keys(localStorage)) if(allowed(k)) legacy[k]=localStorage.getItem(k);}catch{}
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([JSON.stringify({mentor:1,data,legacy})],{type:'application/json'}));
      link.download='schach-'+new Date().toISOString().slice(0,10)+'.json';
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    };
    $('rImport').onclick=()=>$('rFile').click();
    $('rFile').onchange=async e=>{
      const file=e.target.files[0];if(!file||stale)return;
      try{
        if(file.size>7000000) throw Error();
        const json=JSON.parse(await file.text());
        if(json.mentor!==1) throw Error();
        const incoming=validate(json.data,byId);
        const entries=Object.entries(json.legacy||{}).filter(([k])=>allowed(k));
        for(const [k,v] of entries) {
          if(typeof v!=='string') throw Error();
          if(['chess-training-v1','pzres'].includes(k)) {
            const obj=JSON.parse(v);
            if(!obj||typeof obj!=='object'||Array.isArray(obj)||/[<>]/.test(JSON.stringify(obj))) throw Error();
            if(Object.keys(obj).some(id=>['__proto__','prototype','constructor'].includes(id))) throw Error();
          }else if(!/^\d{1,5}$/.test(v)) throw Error();
        }
        if(!confirm(`Gesicherten Stand mit ${incoming.rating.n} gewerteten Rätseln laden? Der bisherige lokale Stand wird ersetzt.`)) return;
        const saved=[[key,JSON.stringify(incoming)],...entries],old=saved.map(([k])=>[k,localStorage.getItem(k)]);
        try{for(const [k,v] of saved) localStorage.setItem(k,v);}
        catch(error){for(const [k,v] of old) v===null?localStorage.removeItem(k):localStorage.setItem(k,v);throw error;}
        location.reload();
      }catch{$('rFileMsg').textContent='Sicherung konnte nicht geladen werden. Prüfe Datei und verfügbaren Speicher.';}
    };
    if(!$('rDialog').open) $('rDialog').showModal();
  }
  $('rDetails').onclick=$('rProfile').onclick=()=>dialog();
  const routes=$('routes');
  function toggleMenu(open){
    $('extras').hidden=!open;$('more').setAttribute('aria-expanded',String(open));
    if(open) window.scrollTo(0,0);
  }
  $('more').onclick=()=>toggleMenu($('extras').hidden);
  document.addEventListener('click',e=>{if(!e.target.closest('#extras,#more'))toggleMenu(false);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')toggleMenu(false);});
  $('optionsLink').onclick=()=>$('customize').click();
  $('progressLink').onclick=()=>{toggleMenu(false);dialog();};
  $('puzzleHome').onclick=()=>{if(data.mode!=='rated')$('rModes').firstElementChild.click();window.scrollTo(0,0);};
  function showRoutes(game){
    routes.querySelector('h2').textContent=game?'Deine Partien':'Matt & mehr';
    if(game) gamePanel($('routeLinks'));
    else{
      $('routeLinks').innerHTML='<button id="trainMate">Schachmatt üben</button><button id="trainTopics">Alle Themen</button>';
      $('trainMate').onclick=()=>{routes.close();if(waiting||stale)return;
        if(data.theme!=='mate'||!data.active.theme){data.theme='mate';data.mode='theme';setSlot(true);}
        else $('rModes').querySelector('[data-switch="theme"]').click();window.scrollTo(0,0);};
      $('trainTopics').onclick=()=>{routes.close();$('rModes').querySelector('[data-switch="theme"]').click();$('rTheme').focus();};
    }
    routes.showModal();
  }
  $('games').onclick=()=>showRoutes(true);
  $('mates').onclick=()=>showRoutes(false);
  $('rClose').onclick=()=>$('rDialog').close();
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&!stale) {
      if(!active&&data.mode==='errors'&&dueIds(data).length) setSlot();else render();
    }
  });
  setSlot();
}
load().catch(error=>{
  console.error(error);
  root.innerHTML='<p role="alert">Das Rätsel konnte nicht geladen werden. Prüfe die Verbindung und versuche es erneut.</p><button id="rRetry">Erneut laden</button>';
  $('rRetry').onclick=()=>location.reload();
});
