(()=>{
  const el=id=>document.getElementById(id), ns='http://www.w3.org/2000/svg';
  const labels=['Brilliant','Great','Best','Good','Inaccuracy','Mistake','Blunder'];
  let game=null,results=[],selected=0,engine=null,busy=false,runId=0;
  function message(s){el('analysis-status').textContent=s;}
  function controls(){
    for(const id of ['analysis-start','analyze-current','analyze-paste','analysis-time'])el(id).disabled=busy;
    el('analysis-stop').disabled=!busy;
    el('analysis-first').disabled=el('analysis-prev').disabled=!game||selected===0;
    el('analysis-next').disabled=el('analysis-last').disabled=!game||selected===game.moves.length;
  }
  function select(i){
    if(!game)return;
    selected=Math.max(0,Math.min(game.moves.length,i));renderPosition();drawGraph();highlight();controls();
  }
  function renderPosition(){
    const board=el('analysis-board');board.replaceChildren();
    const s=game?game.positions[selected]:Chess.initial(),last=game&&selected?game.moves[selected-1].m:null;
    for(let i=0;i<64;i++){
      const cell=document.createElement('div');
      cell.className='cell '+((Math.floor(i/8)+i%8)%2?'dark':'light')+(last&&(i===last.from||i===last.to)?' last':'');
      ChessPieces.render(cell,s.b[i]);cell.title=Chess.square(i);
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
    el('analysis-index').textContent=selected===0?'Starting position':'After '+moveName(selected-1);
    if(!game)return;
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
    if(best){line.textContent='Engine line '+AnalysisCore.lineSan(game.positions[i],best.pv)+
      ' · depth '+best.depth+'.';detail.append(line);}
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
    game=parsed;results=[];selected=0;
    renderMoves();renderPosition();drawGraph();controls();
  }
  async function run(){
    if(!game||busy)return;
    const id=++runId;busy=true;results=[];selected=0;controls();renderMoves();renderPosition();drawGraph();
    const ms=Number(el('analysis-time').value),total=game.positions.length;
    el('analysis-progress').value=0;message('Starting Stockfish…');
    try{
      const created=await LocalEngine.create();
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
        if(i%5===0||i===total-1)drawGraph();
      }
      renderMoves();select(selected);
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
  el('analysis-first').onclick=()=>select(0);
  el('analysis-prev').onclick=()=>select(selected-1);
  el('analysis-next').onclick=()=>select(selected+1);
  el('analysis-last').onclick=()=>select(game?.moves.length||0);
  el('eval-graph').onclick=e=>{
    if(!game)return;
    const r=e.currentTarget.getBoundingClientRect();
    select(Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*game.moves.length));
  };
  controls();renderPosition();drawGraph();
})();
