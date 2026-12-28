// Original vector chess pieces, shared by both boards.
const ChessPieces=(()=>{
  const base='<path d="M13 37h22l2 4H11z"/><path d="M11 41h26v3H11z"/>';
  const shapes={
    p:'<circle cx="24" cy="12" r="5.5"/><path d="M19 19h10l2 4-3 3 3 8 3 3H14l3-3 3-8-3-3z"/>',
    r:'<path d="M12 7h5v5h4V7h6v5h4V7h5v10l-5 4 1 12 3 4H13l3-4 1-12-5-4z"/><path class="piece-line" d="M17 18h14M17 32h14"/>',
    n:'<path d="M13 37c0-7 4-11 9-15l-6 2-5-3 4-6 5-5 1-6 5 5c9 1 14 8 13 17l-3 11z"/><path class="piece-line" d="M27 12c6 4 8 10 7 16M17 19l4-2"/><circle class="piece-detail" cx="21" cy="14" r="1.6"/>',
    b:'<path d="M24 5c-2 5-9 9-9 15 0 4 3 7 7 9l-4 5-4 3h20l-4-3-4-5c4-2 7-5 7-9 0-5-4-9-7-12l-5 9-3-2 6-10z"/><path class="piece-line" d="M18 30h12"/>',
    q:'<path d="M11 14l7 7 2-11 4 10 4-10 2 11 7-7-5 16 2 5 2 2H12l2-2 2-5z"/><circle cx="10" cy="11" r="2.5"/><circle cx="20" cy="7" r="2.5"/><circle cx="28" cy="7" r="2.5"/><circle cx="38" cy="11" r="2.5"/><path class="piece-line" d="M16 29h16"/>',
    k:'<path d="M22 4h4v4h4v4h-4v5h-4v-5h-4V8h4z"/><path d="M24 17c-5-5-12-3-13 3-1 4 3 8 6 11l-3 4-2 2h24l-2-2-3-4c3-3 7-7 6-11-1-6-8-8-13-3z"/><path class="piece-line" d="M17 30h14M24 18v9"/>'
  };
  function render(cell,p){
    if(!p)return;
    const shape=shapes[p.toLowerCase()];if(!shape)return;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 48 48');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','chess-piece '+(p===p.toUpperCase()?'white-piece':'black-piece'));
    svg.innerHTML=shape+base;
    cell.append(svg);
  }
  return {render};
})();
