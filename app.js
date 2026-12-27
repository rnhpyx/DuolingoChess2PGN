const $ = id => document.getElementById(id);
const video=$('video'), canvas=$('view'), ctx=canvas.getContext('2d',{willReadFrequently:true});
const sample=document.createElement('canvas'); sample.width=96; sample.height=96;
const sc=sample.getContext('2d',{willReadFrequently:true});
let rect=null, drag=null, state=Chess.initial(), history=[], baseline=null, baseTime=0, cursor=0;
let running=false, stopRequested=false, pending=null, loaded=false, url=null, bottom='w';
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
// Store a small RGB image of each square in board coordinates.
function features(){
  if(!rect)throw Error('Select the board first.');
  sc.drawImage(video,rect.x,rect.y,rect.w,rect.h,0,0,96,96);
  const data=sc.getImageData(0,0,96,96).data, out=[];
  for(let i=0;i<64;i++){
    const screen=bottom==='w'?i:63-i, x=(screen%8)*12,y=Math.floor(screen/8)*12;
    const a=[];
    for(let dy=1;dy<11;dy++)for(let dx=1;dx<11;dx++){
      const k=((y+dy)*96+x+dx)*4;a.push(data[k],data[k+1],data[k+2]);
    }out.push(a);
  }return out;
}
function distances(a,b){return a.map((v,i)=>{let sum=0;for(let j=0;j<v.length;j++)sum+=Math.abs(v[j]-b[i][j]);return sum/v.length;});}
function changed(m){
  const a=[m.from,m.to];
  if(m.ep)a.push(m.to+(state.turn==='w'?8:-8));
  if(m.castle)a.push(m.to>m.from?m.from+3:m.from-4,m.to>m.from?m.from+1:m.from-1);
  return a;
}
function ranked(d){
  const legal=Chess.legal(state);
  return legal.map(m=>{
    const squares=changed(m), vals=squares.map(i=>d[i]);
    return {m,score:vals.reduce((a,b)=>a+b,0),weak:Math.min(...vals),san:Chess.san(state,m,legal)};
  }).sort((a,b)=>b.score-a.score);
}
function record(m,frame,t){
  const legal=Chess.legal(state), san=Chess.san(state,m,legal);
  history.push({state,baseline,baseTime,cursor:frame?baseTime:cursor,san,m});
  state=Chess.apply(state,m);
  if(frame){baseline=frame;baseTime=t;cursor=t;}
  pending=null;$('review').hidden=true;render();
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
  history.forEach((h,i)=>{if(i%2===0)tokens.push((Math.floor(i/2)+1)+'.');tokens.push(h.san);});
  const list=$('moves');list.replaceChildren();
  if(!history.length)list.textContent='No moves yet.';
  history.forEach((h,i)=>{
    if(i%2===0)list.append(document.createTextNode((Math.floor(i/2)+1)+'. '));
    const button=document.createElement('button');button.className='move';button.textContent=h.san;
    button.title='Seek to reference before this move';
    button.disabled=running||!loaded;
    button.onclick=async()=>{if(running)return;video.pause();await seek(h.baseTime).catch(()=>{});};
    list.append(button,document.createTextNode(' '));
  });
  const result=$('result').value;
  $('pgn').value='[Event "Duolingo Chess"]\n[Site "Duolingo"]\n[Date "????.??.??"]\n[Round "?"]\n[White "?"]\n[Black "?"]\n[Result "'+result+'"]\n\n'+(tokens.length?tokens.join(' ')+' ':'')+result+'\n';
  $('progress').value=loaded&&video.duration?Math.min(1,cursor/video.duration):0;
  $('undo').disabled=!history.length||running;
  $('add').disabled=!legal.length||running;
  for(const id of ['file','start','orientation','interval','scan','sync','seek','play'])$(id).disabled=running;
  $('stop').disabled=!running;
}
$('start').onclick=()=>{
  if(!loaded||!rect||running){status('Load a video and select the board first.');return;}
  video.pause();bottom=$('orientation').value;state=Chess.initial();history=[];pending=null;
  baseline=features();baseTime=cursor=video.currentTime;
  $('review').hidden=true;$('calibration').textContent='Initial position set at '+cursor.toFixed(2)+' s.';
  status('Ready to scan. Confirm the displayed starting position matches the video.');render();
};
function review(d,frame,t,why){
  const options=ranked(d);pending={frame,t,options};
  $('choices').replaceChildren();
  options.forEach((o,i)=>$('choices').add(new Option(o.san+' ('+Chess.square(o.m.from)+'–'+Chess.square(o.m.to)+')',String(i))));
  $('reason').textContent=why+' at '+t.toFixed(2)+' s. Suggested moves are ordered by visual match.';
  $('review').hidden=false;status('Scan paused for review.');
}
async function scan(){
  if(running||!loaded||!baseline){status('Set the initial position before scanning.');return;}
  running=true;stopRequested=false;video.pause();pending=null;$('review').hidden=true;render();
  const step=Number($('interval').value);let prev=null, t=cursor+step;
  try{
    const end=Math.max(0,video.duration-.001);
    for(;cursor<end&&!stopRequested;t+=step){
      t=Math.min(t,end);
      await seek(t);const frame=features();
      const stable=prev&&Math.max(...distances(prev,frame))<5;
      const d=distances(baseline,frame), sorted=d.slice().sort((a,b)=>b-a);
      cursor=t;$('progress').value=t/video.duration;status('Scanning '+t.toFixed(2)+' / '+video.duration.toFixed(2)+' s');
      if(stable&&sorted[0]>12&&sorted[1]>6){
        const opts=ranked(d), best=opts[0], second=opts[1];
        // Promotion choices have identical visual footprints and require review.
        if(best&&best.weak>8&&(!second||best.score-second.score>5)&&!best.m.promo){
          record(best.m,frame,t);prev=frame;
        }else {review(d,frame,t,'The change is ambiguous');break;}
      }else prev=frame;
    }
    if(!pending)status(stopRequested?'Scan stopped. Resume to continue.':cursor>=end?'Scan finished. Review the move list before export.':'Scan paused.');
  }catch(e){status(e.message+' Resume after checking the video.');}
  finally{running=false;render();}
}
$('scan').onclick=scan;$('stop').onclick=()=>{stopRequested=true;};
$('accept').onclick=()=>{if(!pending||running)return;const o=pending.options[Number($('choices').value)];if(!o)return;record(o.m,pending.frame,pending.t);status('Move accepted. Resume scanning.');};
$('skip').onclick=()=>{if(!pending||running)return;cursor=pending.t;pending=null;$('review').hidden=true;status('Frame skipped. Resume scanning.');render();};
$('add').onclick=()=>{if(running||!baseline||!$('manual').value)return;record(JSON.parse($('manual').value),null,0);status('Move added manually. Set a reference frame if the video has advanced.');};
$('sync').onclick=()=>{if(!loaded||!rect||!baseline||running)return;video.pause();baseline=features();baseTime=cursor=video.currentTime;pending=null;$('review').hidden=true;status('Reference frame updated to the current video position.');render();};
$('undo').onclick=async()=>{
  if(running||!history.length)return;
  const h=history.pop();state=h.state;baseline=h.baseline;baseTime=h.baseTime;cursor=h.cursor;pending=null;$('review').hidden=true;
  if(loaded)await seek(cursor).catch(()=>{});render();status('Move undone.');
};
$('result').onchange=render;
$('download').onclick=()=>{const blob=new Blob([$('pgn').value],{type:'application/x-chess-pgn'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='duolingo-game.pgn';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('pgn').value);status('PGN copied.');}catch{$('pgn').select();status('PGN selected. Press Ctrl+C to copy.');}};
render();draw();
