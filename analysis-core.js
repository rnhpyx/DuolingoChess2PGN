// PGN parsing, UCI conversion and transparent move classification.
const AnalysisCore=(()=>{
  const value={p:1,n:3,b:3,r:5,q:9,k:0};
  function fen(s){
    const rows=[];
    for(let r=0;r<8;r++){
      let row='',empty=0;
      for(const p of s.b.slice(r*8,r*8+8)){
        if(!p)empty++;
        else {if(empty)row+=empty;empty=0;row+=p;}
      }
      if(empty)row+=empty;rows.push(row);
    }
    return rows.join('/')+' '+s.turn+' '+(s.rights||'-')+' '+(s.ep<0?'-':Chess.square(s.ep))+' '+s.half+' '+s.full;
  }
  const uci=m=>Chess.square(m.from)+Chess.square(m.to)+(m.promo||'');
  function fromUci(s,text){
    return Chess.legal(s).find(m=>uci(m)===text);
  }
  function parse(text){
    if(/\[FEN\s+"/i.test(text))throw Error('Only games from the standard starting position are supported.');
    const headers={};
    for(const m of text.matchAll(/^\s*\[(\w+)\s+"((?:\\.|[^"\\])*)"\]\s*$/gm)){
      headers[m[1]]=m[2].replace(/\\(["\\])/g,'$1');
    }
    text=text.replace(/^\s*\[[^\n\r]*\]\s*$/gm,'').replace(/;[^\n\r]*/g,'');
    let clean='',braces=0,variation=0;
    for(const c of text){
      if(c==='{'&&!variation){braces++;continue;}
      if(braces){if(c==='}')braces--;continue;}
      if(c==='('){variation++;continue;}
      if(c===')'&&variation){variation--;continue;}
      if(!variation)clean+=c;
    }
    const tokens=clean.replace(/\d+\.(?:\.\.)?/g,' ').replace(/\$\d+/g,' ').trim().split(/\s+/)
      .filter(t=>t&&!['1-0','0-1','1/2-1/2','*','e.p.'].includes(t));
    if(!tokens.length)throw Error('Paste a PGN with at least one move.');
    const positions=[Chess.initial()],moves=[];
    const normalize=s=>s.replace(/0/g,'O').replace(/[+#?!]+$/g,'');
    for(const token of tokens){
      const s=positions.at(-1),all=Chess.legal(s);
      const m=all.find(m=>normalize(Chess.san(s,m,all))===normalize(token));
      if(!m)throw Error('Cannot read move '+(moves.length+1)+': '+token);
      moves.push({san:Chess.san(s,m,all),uci:uci(m),side:s.turn,m});
      positions.push(Chess.apply(s,m));
    }
    return {positions,moves,headers};
  }
  function lineSan(s,pv,max=8){
    const out=[];
    for(const u of (pv||[]).slice(0,max)){
      const m=fromUci(s,u);if(!m)break;
      out.push(Chess.san(s,m));s=Chess.apply(s,m);
    }
    return out.join(' ');
  }
  function material(s,side){
    return s.b.reduce((n,p)=>n+(p?(Chess.color(p)===side?1:-1)*value[p.toLowerCase()]:0),0);
  }
  function captured(positions,moves){
    const taken={w:[],b:[]};
    for(let i=0;i<moves.length;i++){
      const s=positions[i],m=moves[i].m;
      const victim=m.ep?(s.turn==='w'?'p':'P'):s.b[m.to];
      if(victim)taken[s.turn].push(victim.toLowerCase());
    }
    return taken;
  }
  function numeric(score){
    if(!score)return 0;
    if(score.mate!==undefined)return Math.sign(score.mate||-1)*(10000-Math.min(99,Math.abs(score.mate))*10);
    return score.cp||0;
  }
  function display(score){
    if(!score)return '—';
    if(score.mate!==undefined)return (score.mate<0?'−':'')+'M'+Math.abs(score.mate);
    const v=(score.cp||0)/100;return (v>0?'+':'')+v.toFixed(2);
  }
  function whitePercent(score){
    if(!score)return 50;
    if(score.mate!==undefined)return score.mate>0?98:2;
    return Math.max(2,Math.min(98,100/(1+Math.exp(-(score.cp||0)/120))));
  }
  function classify(game,i,analyses){
    const move=game.moves[i],before=analyses[i],after=analyses[i+1];
    if(!before?.lines?.length||!after?.lines?.length)return null;
    const sign=move.side==='w'?1:-1, best=before.lines[0], reply=after.lines[0];
    const b=numeric(best.score)*sign,a=numeric(reply.score)*sign;
    const isBest=best.pv[0]===move.uci,loss=isBest?0:Math.max(0,Math.min(1000,b-a));
    let afterReply=game.positions[i+1],replyMove=fromUci(afterReply,reply.pv[0]||'');
    const initial=material(game.positions[i],move.side);
    if(replyMove)afterReply=Chess.apply(afterReply,replyMove);
    const sacrifice=replyMove?initial-material(afterReply,move.side):0;
    const alternatives=before.lines.filter(l=>l.pv[0]!==move.uci);
    const alternative=alternatives.length?Math.max(...alternatives.map(l=>numeric(l.score)*sign)):null;
    const choices=Chess.legal(game.positions[i]).length;
    const movedPiece=game.positions[i].b[move.m.from]?.toLowerCase();
    const sound=replyMove&&replyMove.to===move.m.to&&['n','b','r','q'].includes(movedPiece)
      &&sacrifice>=2&&loss<=30&&a>=-100&&choices>1&&alternative!==null&&alternative<300;
    const gap=alternative===null?0:b-alternative;
    const critical=isBest&&choices>1&&alternative!==null&&(
      (gap>=80&&alternative<100)||
      (gap>=40&&((b>=50&&alternative<=10)||(b>=-10&&alternative<=-50)))
    );
    let label,reason;
    if(sound){label='Brilliant';reason='A sound piece sacrifice. The engine’s reply takes the offered piece, leaving a net material investment of '+sacrifice+' points.';}
    else if(critical){
      label='Great';reason=best.score.mate!==undefined||before.lines[1]?.score.mate!==undefined
        ?'A critical best move with a substantially better mating assessment than the next alternative.'
        :'A critical best move. The engine rates the next alternative '+(gap/100).toFixed(2)+' lower for the player.';
    }else if(isBest){label='Best';reason='The engine’s first choice at the selected analysis budget.';}
    else if(loss<=25){label='Good';reason='Keeps the evaluation close to the engine’s best choice.';}
    else if(loss<=70){label='Inaccuracy';reason='Gives up a small amount of the engine’s estimated advantage.';}
    else if(loss<=150){label='Mistake';reason='Gives up a significant part of the estimated advantage.';}
    else {label='Blunder';reason='The engine sees a large loss of advantage after this move.';}
    return {label,reason,loss,isBest,sacrifice,best:best.pv[0],before:best.score,after:reply.score};
  }
  return {fen,uci,fromUci,parse,lineSan,material,captured,numeric,display,whitePercent,classify};
})();
if(typeof module!=='undefined')module.exports=AnalysisCore;
