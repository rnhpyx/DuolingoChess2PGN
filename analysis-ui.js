(()=>{
  const el=id=>document.getElementById(id), ns='http://www.w3.org/2000/svg';
  const labels=['Brilliant','Great','Best','Good','Inaccuracy','Mistake','Blunder'];
  const pieceNames={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
  let game=null,results=[],selected=0,engine=null,busy=false,runId=0,variation=null,picked=-1;
  function message(s){el('analysis-status').textContent=s;}
  function lineBase(){return Math.max(0,selected-1);}
  function controls(){
    for(const id of ['analysis-start','analyze-current','analyze-paste','analysis-time','analysis-mode','wasm-file'])el(id).disabled=busy;
    el('analysis-stop').disabled=!busy;
    const atStart=variation?variation.step===0:!game||selected===0;
    const atEnd=variation?variation.step===variation.moves.length:!game||selected===game.moves.length;
    el('analysis-first').disabled=el('analysis-prev').disabled=atStart;
    el('analysis-next').disabled=el('analysis-last').disabled=atEnd;
    el('return-game').hidden=!variation;
    el('explore-current').disabled=!!variation||!results[lineBase()]?.lines?.[0]?.pv?.length;
  }
  function select(i){
    if(!game)return;
    variation=null;picked=-1;
    selected=Math.max(0,Math.min(game.moves.length,i));renderPosition();drawGraph();highlight();controls();
  }
  function position(){
    return variation?variation.states[variation.step]:(game?game.positions[selected]:Chess.initial());
  }
  function openVariation(base,pv=[]){
    const start=game?game.positions[base]:Chess.initial();
    variation={base,states:[start],moves:[],step:0,engineLine:true};
    let s=start;
    for(const u of pv.slice(0,24)){
      const m=AnalysisCore.fromUci(s,u);if(!m)break;
      variation.moves.push({m,san:Chess.san(s,m)});s=Chess.apply(s,m);variation.states.push(s);
    }
    variation.step=variation.moves.length?1:0;picked=-1;renderPosition();controls();
  }
  function variationStep(step){
    if(!variation)return;
    variation.step=Math.max(0,Math.min(variation.moves.length,step));picked=-1;renderPosition();controls();
  }
  function returnGame(){
    variation=null;picked=-1;renderPosition();controls();
  }
  function playSquare(from,to){
    const s=position(),options=Chess.legal(s).filter(m=>m.from===from&&m.to===to);
    if(!options.length)return false;
    const m=options.find(m=>!m.promo||m.promo===el('promotion-choice').value)||options[0];
    if(!variation)variation={base:selected,states:[s],moves:[],step:0};
    variation.moves.length=variation.step;variation.states.length=variation.step+1;
    variation.moves.push({m,san:Chess.san(s,m)});variation.states.push(Chess.apply(s,m));
    variation.step++;picked=-1;renderPosition();controls();return true;
  }
  function chooseSquare(i,keyboard=false){
    if(i<0||i>=64)return;
    if(picked>=0&&picked!==i&&playSquare(picked,i)){
      if(keyboard){const cell=el('analysis-board').children[i];cell.tabIndex=0;cell.focus();}
      return;
    }
    const s=position(),p=s.b[i];
    picked=p&&Chess.color(p)===s.turn&&picked!==i?i:-1;
    paintSelection();
  }
  function paintSelection(){
    const board=el('analysis-board'),legal=picked<0?[]:Chess.legal(position()).filter(m=>m.from===picked);
    for(const cell of board.children){
      const i=Number(cell.dataset.square);
      cell.classList.toggle('piece-selected',i===picked);
      cell.classList.toggle('legal-target',legal.some(m=>m.to===i));
      cell.classList.toggle('capture-target',legal.some(m=>m.to===i)&&!!position().b[i]);
    }
  }
  function updateAdvantage(){
    const score=variation?.step?null:results[variation?variation.base:selected]?.lines?.[0]?.score,bar=el('advantage-bar');
    const percent=AnalysisCore.whitePercent(score);
    el('advantage-white').style.height=percent+'%';
    const value=score?.terminal?(score.mate>0?'+#':'−#'):AnalysisCore.display(score);
    el('advantage-value').textContent=value;
    bar.classList.toggle('black-ahead',!!score&&percent<50);
    bar.setAttribute('aria-valuenow',String(Math.round(percent)));
    const description=score?'White’s evaluation '+value:'Not evaluated';
    bar.setAttribute('aria-valuetext',description);bar.title=description;
  }
  function updateOpening(){
    const gameMatch=game?Opening.lookup(game.positions.slice(0,41)):null;
    let positions=game?game.positions.slice(0,Math.min(selected,40)+1):[Chess.initial()];
    let moves=game?game.moves.slice(0,Math.min(selected,40)):[];
    el('opening-context').textContent=variation?'VARIATION POSITION':'POSITION OPENING';
    if(variation){
      positions=(game?game.positions.slice(0,variation.base+1):[Chess.initial()])
        .concat(variation.states.slice(1,variation.step+1));
      moves=(game?game.moves.slice(0,variation.base):[]).concat(variation.moves.slice(0,variation.step));
    }
    const match=Opening.lookup(positions),name=el('opening-name'),info=el('opening-info'),idea=el('opening-idea');
    const gameLabel=el('game-opening');
    gameLabel.hidden=!gameMatch||gameMatch.name===match?.name;
    gameLabel.textContent=gameMatch?'Game opening: '+gameMatch.name+' (ECO '+gameMatch.eco+')':'';
    if(!match){
      name.textContent='No opening identified yet';info.textContent='Play or select moves to identify the opening.';
      idea.hidden=true;el('opening-line').hidden=true;return;
    }
    name.textContent=match.name;
    const line=moves.slice(0,match.ply).map((m,i)=>(i%2?'':(Math.floor(i/2)+1)+'. ')+m.san).join(' ');
    const ply=match.ply-1;
    info.textContent='ECO '+match.eco+' · Matched at '+(Math.floor(ply/2)+1)+(ply%2?'... ':'. ')+moves[ply].san;
    el('opening-line').hidden=false;el('opening-moves').textContent=line;
    const explanation=Opening.idea(match.name);
    idea.textContent=explanation;idea.hidden=!explanation;
  }
  function updatePlayers(){
    let positions=game?game.positions.slice(0,selected+1):[Chess.initial()];
    let moves=game?game.moves.slice(0,selected):[];
    if(variation){
      positions=(game?game.positions.slice(0,variation.base+1):[Chess.initial()])
        .concat(variation.states.slice(1,variation.step+1));
      moves=(game?game.moves.slice(0,variation.base):[]).concat(variation.moves.slice(0,variation.step));
    }
    const taken=AnalysisCore.captured(positions,moves),balance=AnalysisCore.material(position(),'w');
    for(const side of ['w','b']){
      const white=side==='w',label=white?'White':'Black',strip=el(white?'white-player':'black-player');
      const headers=game?.headers||{},name=headers[label],elo=headers[label+'Elo'];
      const nameEl=strip.querySelector('.player-name'),rating=strip.querySelector('.player-rating');
      nameEl.textContent=name&&name!=='?'?name:label;nameEl.title=nameEl.textContent;
      rating.textContent=elo&&/^\d+$/.test(elo)?'('+elo+')':'';
      const captures=strip.querySelector('.player-captures');captures.replaceChildren();
      const descriptions=[];
      for(const type of ['q','r','b','n','p']){
        const count=taken[side].filter(p=>p===type).length;if(!count)continue;
        const victim=white?type:type.toUpperCase();
        const icon=document.createElement('span');icon.className='captured-piece';
        ChessPieces.render(icon,victim);
        if(count>1){const n=document.createElement('small');n.textContent='×'+count;icon.append(n);}
        captures.append(icon);descriptions.push(count+' '+(white?'black ':'white ')+pieceNames[type]+(count>1?'s':''));
      }
      if(!descriptions.length){const none=document.createElement('span');none.className='no-captures';none.textContent='No captures';captures.append(none);}
      captures.setAttribute('aria-label',label+' captured '+(descriptions.join(', ')||'no pieces'));
      captures.title=captures.getAttribute('aria-label');
      const lead=strip.querySelector('.material-lead'),adv=white?balance:-balance;
      lead.hidden=adv<=0;lead.textContent=adv>0?'+'+adv+' material':'';
      lead.title='Material advantage in pawn units';
    }
  }
  function engineOptions(){
    el('full-engine-file').hidden=!(el('analysis-mode').value==='full'&&location.protocol==='file:');
  }
  function renderPosition(){
    updateAdvantage();updateOpening();updatePlayers();
    const board=el('analysis-board');board.replaceChildren();
    const s=position(),last=variation?(variation.moves[variation.step-1]?.m||null):(game&&selected?game.moves[selected-1].m:null);
    for(let i=0;i<64;i++){
      const cell=document.createElement('button');cell.type='button';cell.dataset.square=i;cell.tabIndex=i===0?0:-1;
      cell.className='cell '+((Math.floor(i/8)+i%8)%2?'dark':'light')+(last&&(i===last.from||i===last.to)?' last':'');
      ChessPieces.render(cell,s.b[i]);cell.title=Chess.square(i);
      const p=s.b[i];
      cell.setAttribute('aria-label',Chess.square(i)+' '+(p?(Chess.color(p)==='w'?'White ':'Black ')+pieceNames[p.toLowerCase()]:'empty'));
      if(i%8===0){
        const rank=document.createElement('span');rank.className='square-coordinate rank';
        rank.textContent=String(8-Math.floor(i/8));cell.append(rank);
      }
      if(i>=56){
        const file=document.createElement('span');file.className='square-coordinate file';
        file.textContent='abcdefgh'[i%8];cell.append(file);
      }
      board.append(cell);
    }
    paintSelection();
    el('analysis-index').textContent=variation?'Variation '+variation.step+' / '+variation.moves.length:selected===0?'Starting position':'After '+moveName(selected-1);
    if(variation){
      const detail=el('analysis-detail');detail.replaceChildren();
      const h=document.createElement('h3');h.textContent=variation.engineLine&&game&&variation.base<game.moves.length
        ?'Engine line before '+moveName(variation.base):'Exploring variation';detail.append(h);
      const p=document.createElement('p');p.textContent=variation.moves.slice(0,variation.step).map(m=>m.san).join(' ')||'Choose a legal move on the board.';detail.append(p);
      const note=document.createElement('p');note.textContent='Exploratory positions are not evaluated. Return to game to restore the review.';detail.append(note);
      return;
    }
    if(!game){el('analysis-detail').textContent='Select a move after analysis.';return;}
    const detail=el('analysis-detail');detail.replaceChildren();
    const heading=document.createElement('h3');
    if(!selected){heading.textContent='Starting position';detail.append(heading);return;}
    const i=selected-1,move=game.moves[i],c=AnalysisCore.classify(game,i,results);
    heading.textContent=moveName(i)+(c?' · '+c.label:'');detail.append(heading);
    if(!c){const p=document.createElement('p');p.textContent='Engine analysis is pending.';detail.append(p);return;}
    heading.className='label-'+c.label.toLowerCase();
    const reason=document.createElement('p');reason.textContent=c.reason;detail.append(reason);
    const evals=document.createElement('p');
    evals.textContent='White’s evaluation '+AnalysisCore.display(c.before)+' → '+AnalysisCore.display(c.after)+
      ' · estimated loss '+(c.loss/100).toFixed(2)+' for '+(move.side==='w'?'White':'Black')+'.';
    detail.append(evals);
    const line=document.createElement('p'),best=results[i]?.lines?.[0];
    if(best){line.textContent='Engine line before this move: '+AnalysisCore.lineSan(game.positions[i],best.pv)+
      ' · depth '+best.depth+'.';detail.append(line);}
    if(best?.pv?.length){
      const explore=document.createElement('button');explore.textContent='Explore this suggested line';
      explore.onclick=()=>openVariation(i,best.pv);detail.append(explore);
    }
    if(!c.isBest&&best){const alt=document.createElement('p');alt.textContent='Engine’s first choice '+AnalysisCore.lineSan(game.positions[i],best.pv,1)+'.';detail.append(alt);}
  }
  function moveName(i){return (Math.floor(i/2)+1)+(i%2?'...':'.')+' '+game.moves[i].san;}
  function drawGraph(){
    const svg=el('eval-graph');svg.replaceChildren();
    function node(tag,attrs){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));svg.append(n);return n;}
    node('line',{x1:0,y1:75,x2:600,y2:75,stroke:'#61737c','stroke-width':1});
    if(!game||!results.length)return;
    const n=game.moves.length||1,points=[];
    for(let i=0;i<results.length;i++){
      const score=results[i]?.lines?.[0]?.score;if(!score)continue;
      const val=Math.max(-500,Math.min(500,AnalysisCore.numeric(score)));
      points.push([i/n*600,75-val/500*65]);
    }
    if(points.length){
      node('polyline',{points:points.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#78d6ad','stroke-width':2.5,'stroke-linejoin':'round'});
      const p=points[selected];if(p)node('circle',{cx:p[0],cy:p[1],r:5,fill:'#f8cb55'});
    }
  }
  function renderMoves(){
    const list=el('analysis-moves');list.replaceChildren();
    if(!game)return;
    game.moves.forEach((m,i)=>{
      const b=document.createElement('button'),c=AnalysisCore.classify(game,i,results);
      b.className='analysis-move'+(selected===i+1?' selected':'');
      b.dataset.position=i+1;
      const name=document.createElement('span');name.textContent=moveName(i);b.append(name);
      if(c){const tag=document.createElement('small');tag.className='label-'+c.label.toLowerCase();tag.textContent=c.label;b.append(tag);}
      b.onclick=()=>select(i+1);list.append(b);
    });
    const counts=Object.fromEntries(labels.map(l=>[l,0]));
    game.moves.forEach((_,i)=>{const c=AnalysisCore.classify(game,i,results);if(c)counts[c.label]++;});
    const summary=el('analysis-summary');summary.replaceChildren();
    for(const l of labels)if(counts[l]){const chip=document.createElement('span');chip.className='label-'+l.toLowerCase();chip.textContent=l+' '+counts[l];summary.append(chip);}
  }
  function highlight(){
    for(const b of el('analysis-moves').children)b.classList.toggle('selected',Number(b.dataset.position)===selected);
  }
  function load(text){
    const parsed=AnalysisCore.parse(text);
    game=parsed;results=[];selected=0;variation=null;picked=-1;
    renderMoves();renderPosition();drawGraph();controls();
  }
  async function run(){
    if(!game||busy)return;
    const mode=el('analysis-mode').value,file=el('wasm-file').files[0];
    if(mode==='full'&&location.protocol==='file:'&&!file){
      message('Select the full Stockfish 19 WASM file, or choose Lite.');return;
    }
    const id=++runId;busy=true;results=[];selected=0;variation=null;picked=-1;controls();renderMoves();renderPosition();drawGraph();
    const ms=Number(el('analysis-time').value),total=game.positions.length;
    el('analysis-progress').value=0;message('Starting Stockfish…');
    try{
      const created=await LocalEngine.create(mode,file);
      if(id!==runId){created.close();return;}
      engine=created;
      for(let i=0;i<total;i++){
        if(id!==runId)return;
        message('Analyzing position '+(i+1)+' / '+total+'…');
        const s=game.positions[i];
        let result;
        if(!Chess.legal(s).length){
          const k=s.b.indexOf(s.turn==='w'?'K':'k');
          const check=Chess.attacks(s.b,k,s.turn==='w'?'b':'w');
          const score=check?{mate:s.turn==='w'?-1:1,terminal:true}:{cp:0};
          result={lines:[{score,depth:0,pv:[]}]};
        }else result=await engine.analyze(s,ms);
        if(!result.lines.length)throw Error('Engine returned no evaluation.');
        results[i]=result;el('analysis-progress').value=(i+1)/total;
        if(i===selected)updateAdvantage();
        if(i%5===0||i===total-1)drawGraph();
      }
      renderMoves();if(!variation)select(selected);
      message('Analysis complete. Select any move to inspect its evaluation and engine line.');
    }catch(e){if(id===runId)message('Analysis failed. '+e.message);}
    finally{
      if(id===runId){engine?.close();engine=null;busy=false;controls();}
    }
  }
  function startText(text){
    if(busy)return;
    try{load(text);run();}catch(e){message(e.message);}
  }
  el('analyze-current').onclick=()=>{el('analysis').scrollIntoView({behavior:'smooth'});startText(el('pgn').value);};
  el('analyze-paste').onclick=()=>startText(el('analysis-pgn').value);
  el('analysis-start').onclick=()=>{
    if(game)run();
    else startText(el('analysis-pgn').value.trim()||el('pgn').value);
  };
  el('analysis-stop').onclick=()=>{
    runId++;engine?.close();engine=null;busy=false;message('Analysis stopped. Start again to rerun.');controls();
  };
  el('analysis-mode').onchange=engineOptions;
  el('analysis-first').onclick=()=>variation?variationStep(0):select(0);
  el('analysis-prev').onclick=()=>variation?variationStep(variation.step-1):select(selected-1);
  el('analysis-next').onclick=()=>variation?variationStep(variation.step+1):select(selected+1);
  el('analysis-last').onclick=()=>variation?variationStep(variation.moves.length):select(game?.moves.length||0);
  el('return-game').onclick=returnGame;
  el('explore-current').onclick=()=>{
    const base=lineBase();openVariation(base,results[base]?.lines?.[0]?.pv||[]);
  };
  const board=el('analysis-board');let down=null;
  const square=target=>{const cell=target?.closest?.('.cell');return cell&&board.contains(cell)?Number(cell.dataset.square):-1;};
  board.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    const i=square(e.target);if(i<0)return;
    down={i,id:e.pointerId};board.setPointerCapture(e.pointerId);
    const s=position();
    if(s.b[i]&&Chess.color(s.b[i])===s.turn&&picked!==i){picked=i;paintSelection();}
    e.preventDefault();
  });
  board.addEventListener('pointerup',e=>{
    if(!down||down.id!==e.pointerId)return;
    const from=down.i,to=square(document.elementFromPoint(e.clientX,e.clientY));down=null;
    if(board.hasPointerCapture(e.pointerId))board.releasePointerCapture(e.pointerId);
    if(to<0)return;
    if(from!==to){
      if(!playSquare(from,to))chooseSquare(to);
    }else{
      const s=position(),p=s.b[from];
      if(p&&Chess.color(p)===s.turn){picked=from;paintSelection();}
      else chooseSquare(from);
    }
  });
  board.addEventListener('pointercancel',()=>{down=null;});
  board.addEventListener('click',e=>{if(e.detail===0)chooseSquare(square(e.target),true);});
  board.addEventListener('keydown',e=>{
    const i=square(e.target),delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8}[e.key];
    if(i<0||delta===undefined)return;
    e.preventDefault();
    if((delta===-1&&i%8===0)||(delta===1&&i%8===7))return;
    const next=i+delta;if(next<0||next>=64)return;
    board.children[i].tabIndex=-1;board.children[next].tabIndex=0;board.children[next].focus();
  });
  el('eval-graph').onclick=e=>{
    if(!game)return;
    const r=e.currentTarget.getBoundingClientRect();
    select(Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*game.moves.length));
  };
  engineOptions();controls();renderPosition();drawGraph();
})();
