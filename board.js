// Retain pointer capture on the SVG across piece and target updates.
export function bindBoard(svg, state, select, move, invalid) {
  function square(e) {
    const rect=svg.getBoundingClientRect();
    let x=Math.floor(8*(e.clientX-rect.left)/rect.width);
    let y=Math.floor(8*(e.clientY-rect.top)/rect.height);
    if (x<0 || y<0 || x>7 || y>7) return null;
    if (state().flip) {x=7-x; y=7-y;}
    return 'abcdefgh'[x]+(8-y);
  }
  let drag=null;
  function canStart(sq) {return state().legal.some(u=>u.startsWith(sq));}
  function choose(to,from) {
    if (!to || state().locked) return;
    if (from && state().legal.some(u=>u.startsWith(from+to))) move(from,to);
    else if(from&&to!==from&&!canStart(to))invalid(from,to);
    else select(canStart(to) ? to : null);
  }
  svg.addEventListener('pointerdown', e=>{
    if (drag || state().locked || e.isPrimary===false || e.button!==0) return;
    const sq=square(e);
    if (!sq) return;
    e.preventDefault();
    drag={sq,id:e.pointerId,x:e.clientX,y:e.clientY,old:state().selected,from:canStart(sq)?sq:null};
    try{svg.setPointerCapture(e.pointerId);}catch{}
    if (drag.from) select(sq);
  });
  svg.addEventListener('pointermove', e=>{
    if (!drag?.from || e.pointerId!==drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5) return;
    drag.moved=true;
    const piece=BST[svg.id]?.get(drag.from);
    if (!piece) return;
    if (!drag.piece) {
      drag.piece=piece;
      piece.parentNode.appendChild(piece);
      piece.classList.add('up','nt');
    }
    const r=svg.getBoundingClientRect();
    piece.setAttribute('transform',`translate(${(e.clientX-r.left)*360/r.width-22.5},${(e.clientY-r.top)*360/r.height-22.5})`);
  });
  function end(e) {
    if (!drag || drag.id!==e.pointerId) return;
    const g=drag; drag=null;
    g.piece?.classList.remove('up','nt');
    if (svg.hasPointerCapture?.(g.id)) svg.releasePointerCapture(g.id);
    if (state().locked) return;
    if (e.type!=='pointerup') return select(g.old);
    const to=square(e);
    if (g.from && (g.moved || g.sq!==to)) {
      if (!to || to===g.from) return select(g.from);
      if (!state().legal.some(u=>u.startsWith(g.from+to))) return invalid(g.from,to);
      return move(g.from,to);
    }
    choose(to,g.old);
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture']) svg.addEventListener(name,end);
  svg.addEventListener('keydown',e=>{
    if (!e.target.dataset.square || !['Enter',' '].includes(e.key)) return;
    e.preventDefault();
    choose(e.target.dataset.square,state().selected);
  });
  return function targets(fen) {
    const {locked,flip}=state(), map=parseFen(fen);
    let group=svg.querySelector('.hitLayer');
    if (!group) {
      group=document.createElementNS(svg.namespaceURI,'g');
      group.setAttribute('class','hitLayer');svg.append(group);
      for (let i=0;i<64;i++) {
        const rect=document.createElementNS(svg.namespaceURI,'rect');
        for (const [k,v] of Object.entries({x:(i%8)*45,y:Math.floor(i/8)*45,width:45,height:45,fill:'transparent',role:'button'})) rect.setAttribute(k,v);
        group.append(rect);
      }
    }
    const names={p:'Bauer',r:'Turm',n:'Springer',b:'Läufer',k:'König',q:'Dame'};
    [...group.children].forEach((rect,i)=>{
      const pos=flip?63-i:i,sq='abcdefgh'[pos%8]+(8-Math.floor(pos/8)),pc=map[sq];
      rect.dataset.square=sq;
      rect.setAttribute('tabindex',locked?'-1':'0');
      rect.setAttribute('aria-disabled',String(locked));
      rect.setAttribute('aria-label',sq+(pc?' '+(pc===pc.toUpperCase()?'Weiß':'Schwarz')+' '+names[pc.toLowerCase()]:''));
    });
  };
}
