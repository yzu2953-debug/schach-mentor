import { Chess } from './chess.js';

// Expand only the active CC0 puzzle. All positions, legal moves and SAN come
// from the rules engine. The source provides one continuation, not a search.
function play(board, uci) {
  const move = board.move({from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4]});
  if (move.lan !== uci) throw new Error('Invalid UCI move: ' + uci);
  return {uci, san: move.san, fen: move.after};
}

export function buildLine(p) {
  const board = new Chess(p.before);
  const intro = play(board, p.last);
  if (intro.fen !== p.fen || p.moves.length % 2 !== 1) throw new Error('Invalid puzzle: ' + p.id);
  const side = board.turn(), steps = [], line = [];
  for (let i = 0; i < p.moves.length; i += 2) {
    const best = p.moves[i], fen = board.fen(), legal = [], answers = {};
    for (const move of board.moves({verbose: true})) {
      legal.push(move.lan);
      const mate = move.san.endsWith('#');
      if (mate || move.lan === best) {
        answers[move.lan] = {san: move.san, fen: move.after, terminal: mate || i === p.moves.length - 1};
      }
    }
    const turn = play(board, best);
    const step = {fen, legal, best, answers, san: turn.san};
    steps.push(step);
    line.push(turn);
    if (p.moves[i+1]) {
      step.reply = play(board, p.moves[i+1]);
      line.push(step.reply);
    }
  }
  return {side, steps, line, intro, ...explain(p, line)};
}

const name = {p:'Bauer', n:'Springer', b:'Läufer', r:'Turm', q:'Dame', k:'König'};
const object = {p:'den Bauern', n:'den Springer', b:'den Läufer', r:'den Turm', q:'die Dame', k:'den König'};
const value = {p:1, n:3, b:3, r:5, q:9, k:100};
const subject = type => (type === 'q' ? 'Die ' : 'Der ') + name[type];
const pieces = board => board.board().flat().filter(Boolean);
const point = (file, rank) => 'abcdefgh'[file] + rank;
const fileOf = sq => sq.charCodeAt(0) - 97;
function adjacent(a, b) {
  return Math.max(Math.abs(fileOf(a)-fileOf(b)), Math.abs(a[1]-b[1])) === 1;
}

// Derive the mate pattern from the actual board, also for alternate solutions.
function explainMate(board, us, n) {
  const them = board.turn(), [king] = board.findPiece({color:them,type:'k'});
  const checkers = board.attackers(king, us);
  const pieceAt = sq => subject(board.get(sq).type) + ' auf ' + sq;
  const title = 'Matt in ' + n;
  if (checkers.length > 1) {
    const [a,b] = checkers;
    return {title:'Matt durch Doppelschach', note:pieceAt(a) + ' und ' + (board.get(b).type === 'q' ? 'die ' : 'der ') + name[board.get(b).type] + ' auf ' + b +
      ' bieten gleichzeitig Schach. Nur ein Königszug könnte helfen, aber von ' + king + ' gibt es kein Fluchtfeld.'};
  }
  const sq = checkers[0], type = board.get(sq).type;
  const intro = pieceAt(sq) + ' setzt den König auf ' + king + ' matt. ';
  const guard = board.attackers(sq, us)[0];
  if (guard && adjacent(king,sq)) {
    return {title, note:intro + pieceAt(guard) + ' deckt ' + sq + '. Deshalb kann der König dort nicht schlagen.'};
  }
  const neighbours = [];
  for (let f = 0; f < 8; f++) for (let r = 1; r <= 8; r++) {
    const to = point(f,r);
    if (adjacent(king,to)) neighbours.push(to);
  }
  const blocked = neighbours.filter(to => board.get(to)?.color === them);
  if (blocked.length === neighbours.length && type === 'n') {
    return {title:'Ersticktes Matt', note:intro + 'Die eigenen Figuren nehmen dem König jedes Fluchtfeld. Ein Springerschach lässt sich nicht blockieren.'};
  }
  if ('rq'.includes(type) && king[1] === sq[1] && king[1] === (them === 'w' ? '1' : '8') &&
      neighbours.every(to => to[1] === king[1] || blocked.includes(to))) {
    return {title:'Grundreihenmatt', note:intro + 'Die eigenen Figuren auf ' + blocked.join(', ') + ' versperren den Weg von der Grundreihe.'};
  }
  for (const to of neighbours) {
    if (board.get(to)) continue;
    const support = board.attackers(to, us).find(q => q !== sq);
    if (support) return {title, note:intro + pieceAt(support) + ' kontrolliert ' + to + ' und nimmt dem König dieses Fluchtfeld.'};
  }
  return {title, note:intro + (blocked.length ? 'Auf ' + blocked[0] + ' steht dem König eine eigene Figur im Weg.' :
    'Der König kann weder ausweichen noch das Schach abwehren.')};
}

// Prefer a geometrically verified double attack which explains the next capture.
function fork(board, move, next) {
  if (!next?.captured || next.from !== move.to) return null;
  const targets = pieces(board).filter(t => t.color !== move.color &&
    board.attackers(t.square, move.color).includes(move.to));
  const taken = targets.find(t => t.square === next.to && t.type === next.captured);
  const other = targets.filter(t => t !== taken).sort((a,b) => value[b.type]-value[a.type])[0];
  if (!taken || !other) return null;
  return {title:'Gabel', note:subject(board.get(move.to).type) + ' auf ' + move.to + ' greift gleichzeitig ' +
    object[other.type] + ' auf ' + other.square + ' und ' + object[taken.type] + ' auf ' + taken.square +
    ' an. Nach der Antwort schlägst du auf ' + taken.square + '.'};
}

function rayTargets(board, attacker, df, dr) {
  let f = fileOf(attacker.square), r = Number(attacker.square[1]);
  const hits = [];
  while (hits.length < 2) {
    f += df; r += dr;
    if (f < 0 || f > 7 || r < 1 || r > 8) break;
    const square = point(f,r), p = board.get(square);
    if (!p) continue;
    if (p.color === attacker.color) break;
    hits.push({...p,square});
  }
  return hits;
}

function alignment(board, us, tags, reply, next) {
  for (const a of pieces(board).filter(t => t.color === us && 'brq'.includes(t.type))) {
    for (const df of [-1,0,1]) for (const dr of [-1,0,1]) {
      if ((!df && !dr) || (a.type === 'b' && (!df || !dr)) || (a.type === 'r' && df && dr)) continue;
      const [front, back] = rayTargets(board, a, df, dr);
      if (!back) continue;
      if (tags.includes('skewer') && reply?.from === front.square && next?.from === a.square && next.to === back.square) {
        return {title:'Spieß',note:subject(a.type) + ' auf ' + a.square + ' greift ' + object[front.type] + ' auf ' +
          front.square + ' an. Sobald das Feld frei ist, schlägst du ' + object[back.type] + ' dahinter auf ' + back.square + '.'};
      }
      if (tags.includes('pin') && back.type === 'k') {
        return {title:'Fesselung',note:subject(a.type) + ' auf ' + a.square + ' fesselt ' + object[front.type] + ' auf ' +
          front.square + '. Ein Zug aus der Linie würde den König auf ' + back.square + ' ins Schach stellen.'};
      }
    }
  }
  return null;
}

const topics = {
  pin:'Fesselung', skewer:'Spieß', deflection:'Ablenkung', attraction:'Hinlenkung', intermezzo:'Zwischenzug',
  capturingDefender:'Verteidiger ausschalten', hangingPiece:'Ungedeckte Figur', discoveredAttack:'Abzugsangriff',
  trappedPiece:'Gefangene Figur', clearance:'Räumung', sacrifice:'Opfer', fork:'Gabel', interference:'Unterbrechung',
  defensiveMove:'Verteidigung', quietMove:'Stiller Zug', advancedPawn:'Vorgeschobener Bauer', zugzwang:'Zugzwang',
  kingsideAttack:'Angriff am Königsflügel', queensideAttack:'Angriff am Damenflügel', exposedKing:'Offener König',
  rookEndgame:'Turmendspiel', bishopEndgame:'Läuferendspiel', pawnEndgame:'Bauernendspiel', knightEndgame:'Springerendspiel',
  queenEndgame:'Damenendspiel', endgame:'Endspiel', opening:'Eröffnung', middlegame:'Mittelspiel'
};

export function explain(p, line) {
  const board = new Chess(p.fen), us = board.turn(), tags = p.themes || [];
  const moves = line.map(({uci}) => board.move({from:uci.slice(0,2), to:uci.slice(2,4), promotion:uci[4]}));
  if (board.isCheckmate()) return explainMate(board, us, (moves.length + 1)/2);
  const own = moves.filter(m => m.color === us);
  const last = own.at(-1), promo = own.find(m => m.promotion), ep = own.find(m => m.isEnPassant());
  if (ep) return {title:'En passant',note:'Der Bauer auf ' + ep.from + ' zieht nach ' + ep.to + ' und schlägt dabei den Bauern auf ' +
    ep.to[0] + ep.from[1] + '. Das geht nur direkt nach dessen Doppelschritt.'};
  if (promo) return {title:promo.promotion === 'q' ? 'Umwandlung' : 'Unterverwandlung',
    note:'Auf ' + promo.to + ' wird dein Bauer ' + (promo.promotion === 'q' ? 'zur Dame' : 'zum ' + name[promo.promotion]) +
      '. Welche Felder kontrolliert die neue Figur sofort?'};
  for (let i = 0; i < moves.length; i += 2) {
    const m = moves[i], next = moves[i+2];
    const after = new Chess(m.after);
    if (tags.includes('fork')) {
      const result = fork(after,m,next);
      if (result) return result;
    }
    if (tags.includes('pin') || tags.includes('skewer')) {
      const result = alignment(after,us,tags,moves[i+1],next);
      if (result) return result;
    }
    if (next?.captured && tags.some(t => ['capturingDefender','deflection','discoveredAttack'].includes(t))) {
      const before = new Chess(m.before), reply = moves[i+1], enemy = after.turn();
      const defending = before.attackers(next.to,enemy);
      if (m.captured && defending.includes(m.to) && tags.includes('capturingDefender')) {
        return {title:'Verteidiger ausschalten',note:'Mit ' + m.san + ' schlägst du ' + object[m.captured] + ' auf ' +
          m.to + '. Diese Figur hat ' + next.to + ' gedeckt. Nach ' + reply.san + ' kannst du dort schlagen.'};
      }
      if (defending.includes(reply.from) && !new Chess(reply.after).attackers(next.to,enemy).includes(reply.to)
          && tags.includes('deflection')) {
        return {title:'Ablenkung',note:'Nach ' + m.san + ' zieht ' + (reply.piece === 'q' ? 'die ' : 'der ') +
          name[reply.piece] + ' von ' + reply.from + ' nach ' + reply.to + ' und deckt ' + next.to +
          ' nicht mehr. Genau dort schlägst du mit ' + next.san + '.'};
      }
      if (after.get(next.to)?.color === enemy && next.from !== m.to && after.attackers(next.to,us).includes(next.from)
          && !before.attackers(next.to,us).includes(next.from) && tags.includes('discoveredAttack')) {
        return {title:'Abzugsangriff',note:'Mit ' + m.san + ' räumst du ' + m.from + '. ' +
          subject(next.piece) + ' auf ' + next.from + ' greift jetzt ' + object[after.get(next.to).type] +
          ' auf ' + next.to + ' an. Nach ' + reply.san + ' folgt ' + next.san + '.'};
      }
    }
    if (after.isCheck() && !m.isKingsideCastle() && !m.isQueensideCastle()) {
      const [king] = after.findPiece({color:after.turn(),type:'k'});
      const attacker = after.attackers(king,us).find(q => q !== m.to);
      if (attacker) return {title:after.attackers(king,us).length > 1 ? 'Doppelschach' : 'Abzugsschach',
        note:'Mit dem Zug von ' + m.from + ' nach ' + m.to + ' öffnest du die Linie zum König auf ' + king +
          '. ' + subject(after.get(attacker).type) + ' auf ' + attacker + ' gibt jetzt Schach.'};
    }
  }
  // Some lines stop at a double attack or insert another forcing move
  // before the capture. Name the two verified targets without promising a win.
  if (tags.includes('fork')) {
    for (const m of own) {
      const after = new Chess(m.after);
      const targets = pieces(after).filter(t => t.color !== us && value[t.type] >= 3 &&
        after.attackers(t.square, us).includes(m.to)).sort((a,b) => value[b.type]-value[a.type]);
      if (targets.length >= 2) {
        const [a,b] = targets;
        return {title:'Gabel',note:subject(after.get(m.to).type) + ' auf ' + m.to +
          ' greift gleichzeitig ' + object[a.type] + ' auf ' + a.square + ' und ' +
          object[b.type] + ' auf ' + b.square + ' an. Welche Drohung muss zuerst beantwortet werden?'};
      }
    }
  }
  const title = topics[Object.keys(topics).find(k => tags.includes(k))] || 'Taktik';
  const check = own.find(m => m.san.endsWith('+'));
  const capture = own.filter(m => m.captured).sort((a,b) => value[b.captured]-value[a.captured])[0];
  if (capture) {
    const take = 'Du schlägst mit ' + capture.san + ' ' + object[capture.captured] + ' auf ' + capture.to + '.';
    if (check && own.indexOf(check) < own.indexOf(capture)) return {title,note:check.san + ' erzwingt eine Antwort auf das Schach. ' + take};
    const before = new Chess(capture.before);
    if (!before.isAttacked(capture.to, us === 'w' ? 'b' : 'w')) return {title,note:take + ' Vor dem Schlag war ' + capture.to + ' ungedeckt.'};
    const reply = moves[moves.indexOf(capture)+1];
    if (reply?.captured && reply.to === capture.to) return {title,note:take + ' Rechne den Rückschlag ' + reply.san + ' mit ein, bevor du den Tausch bewertest.'};
    if (!moves.some(m => m.promotion)) {
      const net = moves.reduce((n,m) => n + (m.color === us ? 1 : -1) * (value[m.captured] || 0),0);
      if (net > 0) return {title,note:take + ' Bis hierhin hast du im Tausch etwa ' +
        (net === 1 ? 'einen Bauernwert' : net + ' Bauernwerte') + ' gewonnen. Kann dein Gegner noch zurückschlagen?'};
    }
    return {title,note:take + ' Vergleiche das Material vor und nach der Zugfolge. Was hat die Gegenseite dafür bekommen?'};
  }
  if (check) return {title,note:check.san + ' gibt Schach. Prüfe, wie sich nach der Antwort die Stellung des gegnerischen Königs verändert.'};
  return {title,note:subject(last.piece) + ' zieht von ' + last.from + ' nach ' + last.to +
    '. Vergleiche die Stellung vor und nach diesem Zug. Welche Felder kontrollierst du jetzt zusätzlich?'};
}
