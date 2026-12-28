const $ = id => document.getElementById(id);
const video=$('video'), canvas=$('view'), ctx=canvas.getContext('2d',{willReadFrequently:true});
const sample=document.createElement('canvas'); sample.width=Vision.W; sample.height=Vision.W;
const sc=sample.getContext('2d',{willReadFrequently:true});
let rect=null, drag=null, state=Chess.initial(), history=[], baseline=null, baseTime=0, cursor=0;
let running=false, stopRequested=false, pending=null, loaded=false, url=null, bottom='w', templates=null;
let timingPromise=Promise.resolve(null), frameTimes=null;
const glyph={K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
function status(s){$('status').textContent=s;}
function draw(){
  if(loaded && video.readyState>=2) ctx.drawImage(video,0,0,canvas.width,canvas.height);
  else {ctx.fillStyle='#0b1116';ctx.fillRect(0,0,canvas.width,canvas.height);}
  const r=drag||rect;
  if(r){ctx.strokeStyle='#76f0af';ctx.lineWidth=Math.max(2,canvas.width/350);ctx.strokeRect(r.x,r.y,r.w,r.h);
    ctx.globalAlpha=.35;ctx.lineWidth=Math.max(1,canvas.width/800);
    for(let i=1;i<8;i++){ctx.beginPath();ctx.moveTo(r.x+r.w*i/8,r.y);ctx.lineTo(r.x+r.w*i/8,r.y+r.h);ctx.moveTo(r.x,r.y+r.h*i/8);ctx.lineTo(r.x+r.w,r.y+r.h*i/8);ctx.stroke();}ctx.globalAlpha=1;}
  $('time').textContent=(video.currentTime||0).toFixed(2)+' s';$('seek').value=video.currentTime||0;
}
function playback(){
  if(!video.paused&&!running)draw();
  requestAnimationFrame(playback);
}
requestAnimationFrame(playback);
function point(e){const b=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width,(e.clientX-b.left)*canvas.width/b.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-b.top)*canvas.height/b.height))};}
let origin=null;
canvas.onpointerdown=e=>{if(!loaded||running)return;origin=point(e);drag={...origin,w:0,h:0};canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{if(!origin)return;const p=point(e);drag={x:Math.min(origin.x,p.x),y:Math.min(origin.y,p.y),w:Math.abs(p.x-origin.x),h:Math.abs(p.y-origin.y)};draw();};
canvas.onpointerup=e=>{if(!origin)return;origin=null;if(drag&&drag.w>=16&&drag.h>=16){rect=drag;baseline=null;pending=null;$('review').hidden=true;$('calibration').textContent='Board selected. Set the initial position to continue.';}drag=null;draw();};
canvas.onpointercancel=()=>{origin=null;drag=null;draw();};
$('file').onchange=()=>{
  const f=$('file').files[0];if(!f)return;
  stopRequested=true; if(running)return;
  if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);loaded=false;rect=null;baseline=null;pending=null;
  frameTimes=null;timingPromise=MP4Timing.read(f);
  state=Chess.initial();history=[];cursor=0;$('review').hidden=true;$('calibration').textContent='No board selected.';
  $('filename').textContent=f.name;video.src=url;render();
};
video.onloadeddata=()=>{loaded=true;canvas.width=video.videoWidth;canvas.height=video.videoHeight;$('seek').max=video.duration;draw();status('Select the board and seek to the initial position.');};
video.onerror=()=>status('This browser cannot decode the video. Try an H.264 MP4.');
video.ontimeupdate=draw;video.onseeked=draw;video.onplay=()=>{$('play').textContent='Pause';};video.onpause=()=>{$('play').textContent='Play / pause';};
$('play').onclick=()=>{if(!loaded||running)return;if(video.paused)video.play().catch(()=>status('Playback failed.'));else video.pause();};
$('seek').oninput=()=>{if(loaded&&!running){video.pause();video.currentTime=Number($('seek').value);}};
async function seek(t){
  t=Math.max(0,Math.min(t,video.duration-.001));
  if(Math.abs(video.currentTime-t)<.001&&video.readyState>=2)return;
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{video.removeEventListener('seeked',done);reject(Error('Video seek timed out.'));},8000);
    function done(){clearTimeout(timer);resolve();}
    video.addEventListener('seeked',done,{once:true});video.currentTime=t;
  });
}
// Normalize each square against its own background before comparing piece shapes.
function features(){
  if(!rect)throw Error('Select the board first.');
  sc.drawImage(video,rect.x,rect.y,rect.w,rect.h,0,0,Vision.W,Vision.W);
  return Vision.describe(sc.getImageData(0,0,Vision.W,Vision.W).data,bottom);
}
function distances(a,b){return a.map((v,i)=>Vision.distance(v,b[i]));}
function ranked(frame,deep=false){
  const cost=Vision.scorer(frame,templates), original=state.b;
  function score(board){
    let gain=0;
    for(let i=0;i<64;i++)if(board[i]!==original[i])gain+=cost(i,original[i])-cost(i,board[i]);
    return gain;
  }
  const all=Chess.legal(state), single=all.map(m=>{
    const next=Chess.apply(state,m);
    return {seq:[m],next,score:score(next.b)};
  }).sort((a,b)=>b.score-a.score);
  let options=single;
  if(deep){
    const pairs=[];
    for(const a of single)for(const m of Chess.legal(a.next)){
      const next=Chess.apply(a.next,m);
      pairs.push({seq:[...a.seq,m],next,score:score(next.b)-.045});
    }
    pairs.sort((a,b)=>b.score-a.score);
    const triples=[];
    // Extend the strongest two-ply candidates when a recording skipped a position.
    for(const a of pairs.slice(0,12))for(const m of Chess.legal(a.next)){
      const next=Chess.apply(a.next,m);
      triples.push({seq:[...a.seq,m],next,score:score(next.b)-.09});
    }
    options=[...single,...pairs,...triples].sort((a,b)=>b.score-a.score);
  }
  if(!deep)return options.slice(0,2);
  return options.slice(0,12).map(o=>{
    let s=state;const names=[];
    for(const m of o.seq){names.push(Chess.san(s,m));s=Chess.apply(s,m);}
    return {...o,san:names.join(' '),names};
  });
}
function record(m,frame,t,batch=null,inferred=false){
  const legal=Chess.legal(state), san=Chess.san(state,m,legal);
  history.push({state,baseline,baseTime,cursor:frame||batch?baseTime:cursor,san,m,batch,inferred});
  state=Chess.apply(state,m);
  if(san.endsWith('#'))$('result').value=state.turn==='w'?'0-1':'1-0';
  if(frame){baseline=frame;baseTime=t;cursor=t;}
  pending=null;$('review').hidden=true;render();
}
function recordSequence(seq,frame,t){
  const batch=Symbol('sequence');
  seq.forEach((m,i)=>record(m,i===seq.length-1?frame:null,t,batch,seq.length>1));
}
function assess(option,d,frame){
  const cost=Vision.scorer(frame,templates), gains=[], unexplained=[];
  const pieces=Object.keys(templates);
  for(let i=0;i<64;i++){
    const before=state.b[i], after=option.next.b[i];
    if(before!==after){
      gains.push(cost(i,before)-cost(i,after));
    }else if(d[i]>=.075){
      // Highlights can change a square's appearance while its piece stays put.
      // Count a residual only when another piece fits the image substantially better.
      const expected=cost(i,after);
      if(expected>.12&&pieces.some(p=>p!==after&&cost(i,p)<expected-.055))unexplained.push(i);
    }
  }
  return {minGain:gains.length?Math.min(...gains):0,unexplained};
}
function render(){
  const board=$('board');board.replaceChildren();
  const last=history.at(-1)?.m;
  for(let j=0;j<64;j++){
    const i=bottom==='w'?j:63-j, el=document.createElement('div');
    el.className='cell '+((Math.floor(i/8)+i%8)%2?'dark':'light')+(last&&(i===last.from||i===last.to)?' last':'');
    el.textContent=glyph[state.b[i]]||'';el.title=Chess.square(i);board.append(el);
  }
  const legal=Chess.legal(state), select=$('manual');select.replaceChildren();
  legal.map(m=>({m,san:Chess.san(state,m,legal)})).sort((a,b)=>a.san.localeCompare(b.san)).forEach(({m,san})=>{
    const o=new Option(san+' ('+Chess.square(m.from)+'–'+Chess.square(m.to)+')',JSON.stringify(m));select.add(o);
  });
  const tokens=[];
  history.forEach((h,i)=>{
    if(i%2===0)tokens.push((Math.floor(i/2)+1)+'.');
    tokens.push(h.san);
    if(h.inferred&&h.batch!==history[i+1]?.batch&&$('annotate').checked)
      tokens.push('{Inferred across a video transition}');
  });
  const list=$('moves');list.replaceChildren();
  if(!history.length)list.textContent='No moves yet.';
  history.forEach((h,i)=>{
    if(i%2===0)list.append(document.createTextNode((Math.floor(i/2)+1)+'. '));
    const button=document.createElement('button');button.className='move';button.textContent=h.san;
    button.title=h.inferred?'Inferred across a video transition. Seek to preceding reference.':'Seek to reference before this move';
    if(h.inferred)button.textContent+=' ≈';
    button.disabled=running||!loaded;
    button.onclick=async()=>{if(running)return;video.pause();await seek(h.baseTime).catch(()=>{});};
    list.append(button,document.createTextNode(' '));
  });
  const inferredCount=history.filter(h=>h.inferred).length;
  $('inferred').textContent=inferredCount?inferredCount+' moves inferred across transitions (marked ≈). Check these against the video.':'';
  const result=$('result').value;
  $('pgn').value='[Event "Duolingo Chess"]\n[Site "Duolingo"]\n[Date "????.??.??"]\n[Round "?"]\n[White "?"]\n[Black "?"]\n[Result "'+result+'"]\n\n'+(tokens.length?tokens.join(' ')+' ':'')+result+'\n';
  $('progress').value=loaded&&video.duration?Math.min(1,cursor/video.duration):0;
  $('undo').disabled=!history.length||running;
  $('add').disabled=!legal.length||running;
  for(const id of ['file','start','orientation','scan','sync','seek','play'])$(id).disabled=running;
  $('stop').disabled=!running;
}
$('start').onclick=()=>{
  if(!loaded||!rect||running){status('Load a video and select the board first.');return;}
  if(video.seeking){status('Wait for the current video seek to finish.');return;}
  video.pause();bottom=$('orientation').value;state=Chess.initial();history=[];pending=null;
  baseline=features();templates=Vision.train(baseline,state.b);baseTime=cursor=video.currentTime;
  $('review').hidden=true;$('calibration').textContent='Initial position set at '+cursor.toFixed(2)+' s.';
  status('Ready to scan. Confirm the displayed starting position matches the video.');render();
};
function review(frame,t,why,options=ranked(frame,true)){
  pending={frame,t,options};
  $('choices').replaceChildren();
  options.forEach((o,i)=>$('choices').add(new Option(o.san+' · '+o.seq.length+' '+(o.seq.length===1?'ply':'plies'),String(i))));
  $('reason').textContent=why+' at '+t.toFixed(2)+' s. Suggestions include up to three moves and are ordered by visual match.';
  $('review').hidden=false;status('Scan paused for review.');
}
function analyzeFrame(frame,t,track){
  if(history.at(-1)?.san.endsWith('#'))return null;
  const motion=track.prev?Math.max(...distances(track.prev,frame)):Infinity;
  if(motion>.045)track.stableSince=t;
  const d=distances(baseline,frame), sorted=d.slice().sort((a,b)=>b-a);
  track.prev=frame;
  if(sorted[0]<=.075||sorted[1]<=.045){track.candidate=null;track.occluded=false;return null;}
  const opts=ranked(frame), best=opts[0], second=opts[1];
  const rowChanges=Array.from({length:8},(_,r)=>d.slice(r*8,r*8+8).filter(v=>v>=.075).length);
  // Feedback cards can cover a whole rank while the position stays unchanged.
  if((!best||best.score<.075)&&rowChanges.some(n=>n>=4)){
    track.candidate=null;track.stableSince=t;track.occluded=true;
    return {occluded:true};
  }
  track.occluded=false;
  const key=best?JSON.stringify(best.seq[0]):'';
  if(best&&best.score>.075&&(!second||best.score-second.score>.035)&&!best.seq[0].promo){
    if(track.candidate?.key!==key)track.candidate={key,since:t};
    // Confirm the same move across frames even when arrows or highlights change.
    if(t-track.candidate.since>=.08){
      const evidence=assess(best,d,frame);
      // An arrow can cover the vacated square or one unrelated square.
      const strong=best.score>.25&&(!second||best.score-second.score>.10)&&evidence.minGain>.08;
      if((evidence.minGain>-.045&&evidence.unexplained.length<=1)||
          (strong&&evidence.unexplained.length<=5)){
        track.candidate=null;track.stableSince=t;return {seq:best.seq};
      }
    }
  }else{
    track.candidate=null;
  }
  if(track.candidate&&t-track.candidate.since<.5){track.stableSince=t;return null;}
  // Duolingo plays large overlays and piece animations during review. Keep
  // the last accepted position while the image cannot support a legal move.
  if(t-track.stableSince<.8)return null;
  const candidates=ranked(frame,true), first=candidates[0], runner=candidates[1];
  const deepEvidence=first?assess(first,d,frame):null;
  if(first&&first.seq.length>1&&first.score>.10&&(!runner||first.score-runner.score>.035)&&
      !first.seq.some(m=>m.promo)&&deepEvidence.minGain>.015&&!deepEvidence.unexplained.length){
    track.stableSince=t;return {seq:first.seq};
  }
  return {candidates,evidence:deepEvidence};
}
async function scan(){
  if(running||!loaded||!baseline||!templates){status('Set the initial position before scanning.');return;}
  running=true;stopRequested=false;video.pause();pending=null;$('review').hidden=true;render();
  const track={prev:null,stableSince:cursor};
  try{
    frameTimes=await timingPromise;
    status(frameTimes?'Scanning MP4 frames.':'Scanning with 120 samples per second.');
    const end=Math.max(0,video.duration-.001);
    function* times(start){
      if(frameTimes){for(const t of frameTimes)if(t>start+.0001&&t<=end)yield t;}
      else {for(let t=start+1/120;t<end;t+=1/120)yield t;yield end;}
    }
    for(const t of times(cursor)){
      if(stopRequested)break;
      await seek(t);const frame=features();
      cursor=t;$('progress').value=t/video.duration;status('Scanning '+t.toFixed(2)+' / '+video.duration.toFixed(2)+' s');
      const decision=analyzeFrame(frame,t,track);
      if(decision?.seq)recordSequence(decision.seq,frame,t);
      else if(decision?.occluded)status('Scanning '+t.toFixed(2)+' s. Waiting for the board to clear.');
      else if(decision?.candidates){review(frame,t,'The position needs verification',decision.candidates);break;}
    }
    if(!pending){
      if(!stopRequested)cursor=end;
      status(stopRequested?'Scan stopped. Resume to continue.':track.occluded?
        'Scan ended with the board obscured. Check the final position before export.':
        'Scan finished. Review the move list before export.');
    }
  }catch(e){status(e.message+' Resume after checking the video.');}
  finally{running=false;render();}
}
$('scan').onclick=scan;$('stop').onclick=()=>{stopRequested=true;};
$('accept').onclick=()=>{
  if(!pending||running)return;
  const o=pending.options[Number($('choices').value)];if(!o)return;
  const {frame,t}=pending;
  recordSequence(o.seq,frame,t);
  status('Move sequence accepted. Resume scanning.');
};
$('skip').onclick=()=>{if(!pending||running)return;cursor=pending.t;pending=null;$('review').hidden=true;status('Frame skipped. Resume scanning.');render();};
$('add').onclick=()=>{if(running||!baseline||!$('manual').value)return;record(JSON.parse($('manual').value),null,0);status('Move added manually. Set a reference frame if the video has advanced.');};
$('sync').onclick=()=>{if(!loaded||!rect||!baseline||running)return;video.pause();baseline=features();baseTime=cursor=video.currentTime;pending=null;$('review').hidden=true;status('Reference frame updated to the current video position.');render();};
$('undo').onclick=async()=>{
  if(running||!history.length)return;
  if(history.at(-1)?.san.endsWith('#'))$('result').value='*';
  let h=history.pop();
  while(h.batch&&history.length&&history.at(-1).batch===h.batch)h=history.pop();
  state=h.state;baseline=h.baseline;baseTime=h.baseTime;cursor=h.cursor;pending=null;$('review').hidden=true;
  if(loaded)await seek(cursor).catch(()=>{});render();status('Move undone.');
};
$('result').onchange=render;
$('annotate').onchange=render;
$('download').onclick=()=>{const blob=new Blob([$('pgn').value],{type:'application/x-chess-pgn'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='duolingo-game.pgn';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('pgn').value);status('PGN copied.');}catch{$('pgn').select();status('PGN selected. Press Ctrl+C to copy.');}};
render();draw();
