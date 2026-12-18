import { Chess } from './chess.js';

const key='mentor-game-pgn-1';
const $=id=>document.getElementById(id);
function parse(text){
  if(!text || text.length>200000) throw Error();
  const game=new Chess();
  game.loadPgn(text.trim());
  const moves=game.history({verbose:true});
  if(!moves.length)throw Error();
  return moves;
}

export function gamePanel(container){
  container.innerHTML=`
    <div id="gameView" hidden>
      <svg id="gameBoard" class="board" viewBox="0 0 360 360" role="img" aria-label="Stellung der Partie"></svg>
      <div id="gameSteps">
        <button id="gameBack">← Zurück</button><span id="gameStep" aria-live="polite"></span><button id="gameNext">Vor →</button>
      </div>
      <div id="gameTools"><button id="gameFlip">Brett drehen</button><button id="gameClear">Entfernen</button></div>
    </div>
    <p id="gameInfo">Lade eine einzelne Partie als PGN von Chess.com. Du kannst sie dann auch offline nachspielen.</p>
    <button id="gamePick">PGN-Datei öffnen</button>
    <input id="gameFile" type="file" accept=".pgn,.txt,application/x-chess-pgn,text/plain" hidden>
    <p id="gameMsg" role="status">Die Partie bleibt auf diesem Gerät.</p>`;
  let moves=[],pos=0,flipped=false;
  function show(reset){
    const last=moves[pos-1];
    $('gameView').hidden=false;
    $('gameInfo').hidden=true;
    $('gamePick').textContent='Andere PGN-Datei öffnen';
    paint('gameBoard',last?last.after:moves[0].before,flipped,{hl:last?[last.from,last.to]:[]},reset);
    $('gameBack').disabled=pos===0;
    $('gameNext').disabled=pos===moves.length;
    $('gameStep').textContent=last?last.san+' · '+pos+'/'+moves.length:'Start';
  }
  $('gameBack').onclick=()=>{if(pos>0){pos--;show(false);}};
  $('gameNext').onclick=()=>{if(pos<moves.length){pos++;show(false);}};
  $('gameFlip').onclick=()=>{flipped=!flipped;show(true);};
  $('gameClear').onclick=()=>{
    if(!confirm('Diese Partie vom Gerät entfernen?'))return;
    try{localStorage.removeItem(key);gamePanel(container);}
    catch{$('gameMsg').textContent='Entfernen ist gerade nicht möglich.';}
  };
  $('gamePick').onclick=()=>$('gameFile').click();
  $('gameFile').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    e.target.value='';
    try{
      if(f.size>200000)throw Error();
      const pgn=await f.text();
      if(!e.target.isConnected)return;
      const next=parse(pgn);
      if(moves.length&&!confirm('Die bisherige Partie auf diesem Gerät ersetzen?'))return;
      moves=next;pos=0;flipped=false;show(true);
      try{localStorage.setItem(key,pgn);$('gameMsg').textContent='Auf diesem Gerät gespeichert.';}
      catch{$('gameMsg').textContent='Speicher voll oder gesperrt. Nur in dieser Ansicht verfügbar.';}
    }catch{$('gameMsg').textContent='Bitte eine gültige PGN mit einer Partie bis 200 KB auswählen.';}
  };
  try{const saved=localStorage.getItem(key);if(saved){moves=parse(saved);show(true);}}
  catch{$('gameMsg').textContent='Die gespeicherte Partie konnte nicht geladen werden.';}
}
