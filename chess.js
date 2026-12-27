// Standard chess move generation and SAN.
const Chess = (() => {
  const file = i => i % 8, rank = i => Math.floor(i / 8);
  const square = i => 'abcdefgh'[file(i)] + (8-rank(i));
  const color = p => !p ? null : p === p.toUpperCase() ? 'w' : 'b';
  const other = c => c === 'w' ? 'b' : 'w';
  function initial() { return { b: [...'rnbqkbnrpppppppp', ...Array(32).fill(''), ...'PPPPPPPPRNBQKBNR'], turn:'w', rights:'KQkq', ep:-1, half:0, full:1 }; }
  function attacks(b, i, by) {
    const r=rank(i), f=file(i);
    for (const [dr,df] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
      let y=r+dr,x=f+df,d=1;
      while(y>=0&&y<8&&x>=0&&x<8) {
        const p=b[y*8+x];
        if(p) { if(color(p)===by && ('bq'.includes(p.toLowerCase()) || (d===1 && (p.toLowerCase()==='k' || (p.toLowerCase()==='p' && dr===(by==='w'?1:-1)))))) return true; break; }
        y+=dr;x+=df;d++;
      }
    }
    for(const [dr,df] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      let y=r+dr,x=f+df,d=1;
      while(y>=0&&y<8&&x>=0&&x<8) {
        const p=b[y*8+x];
        if(p) {if(color(p)===by && ('rq'.includes(p.toLowerCase()) || (d===1&&p.toLowerCase()==='k'))) return true; break;}
        y+=dr;x+=df;d++;
      }
    }
    for(const [dr,df] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
      let y=r+dr,x=f+df;
      if(y>=0&&y<8&&x>=0&&x<8&&b[y*8+x]===(by==='w'?'N':'n')) return true;
    }
    return false;
  }
  function apply(s,m) {
    const b=s.b.slice(), p=b[m.from], captured=b[m.to];
    b[m.from]=''; b[m.to]=m.promo ? (s.turn==='w'?m.promo.toUpperCase():m.promo.toLowerCase()) : p;
    if(m.ep) b[m.to+(s.turn==='w'?8:-8)]='';
    if(m.castle) { const rook=m.to>m.from?m.from+3:m.from-4; const dest=m.to>m.from?m.from+1:m.from-1; b[dest]=b[rook];b[rook]=''; }
    let rights=s.rights;
    for(const [i,c] of [[0,'q'],[7,'k'],[56,'Q'],[63,'K']]) if(m.from===i||m.to===i) rights=rights.replace(c,'');
    if(p==='K') rights=rights.replace(/[KQ]/g,'');
    if(p==='k') rights=rights.replace(/[kq]/g,'');
    return {b,turn:other(s.turn),rights,ep:p.toLowerCase()==='p'&&Math.abs(m.to-m.from)===16?(m.to+m.from)/2:-1,half:p.toLowerCase()==='p'||captured?0:s.half+1,full:s.full+(s.turn==='b'?1:0)};
  }
  function legal(s) {
    const moves=[], b=s.b, side=s.turn;
    const add=(from,to,extra={})=>{ if(b[to]&&color(b[to])===side) return; if(b[to]&&b[to].toLowerCase()==='k') return;
      if(b[from].toLowerCase()==='p'&&(rank(to)===0||rank(to)===7)) for(const promo of ['q','r','b','n']) moves.push({from,to,...extra,promo});
      else moves.push({from,to,...extra});
    };
    for(let i=0;i<64;i++) if(color(b[i])===side) {
      const p=b[i].toLowerCase(),r=rank(i),f=file(i);
      if(p==='p') {
        const d=side==='w'?-1:1, y=r+d;
        if(y>=0&&y<8) {
          if(!b[y*8+f]) {add(i,y*8+f); if(r===(side==='w'?6:1)&&!b[(r+2*d)*8+f]) add(i,(r+2*d)*8+f);}
          for(const x of [f-1,f+1]) if(x>=0&&x<8) {const t=y*8+x; if(b[t]&&color(b[t])!==side) add(i,t); else if(t===s.ep) add(i,t,{ep:true});}
        }
      } else if(p==='n') {
        for(const [dy,dx] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {const y=r+dy,x=f+dx;if(y>=0&&y<8&&x>=0&&x<8) add(i,y*8+x);}
      } else {
        const dirs=[];
        if('bqk'.includes(p)) dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
        if('rqk'.includes(p)) dirs.push([-1,0],[1,0],[0,-1],[0,1]);
        for(const [dy,dx] of dirs) {let y=r+dy,x=f+dx;while(y>=0&&y<8&&x>=0&&x<8) {const t=y*8+x;add(i,t);if(b[t]||p==='k') break;y+=dy;x+=dx;}}
        if(p==='k'&&i===(side==='w'?60:4)&&!attacks(b,i,other(side))) {
          const opts=side==='w'?[[ 'K',3,2,[1,2] ],['Q',-4,-2,[-1,-2,-3]]]:[['k',3,2,[1,2]],['q',-4,-2,[-1,-2,-3]]];
          for(const [right,rd,kd,empty] of opts) if(s.rights.includes(right)&&b[i+rd]===(side==='w'?'R':'r')&&empty.every(d=>!b[i+d])&&[Math.sign(kd),kd].every(d=>!attacks(b,i+d,other(side)))) add(i,i+kd,{castle:true});
        }
      }
    }
    return moves.filter(m=>{const n=apply(s,m), k=n.b.indexOf(side==='w'?'K':'k');return k>=0&&!attacks(n.b,k,other(side));});
  }
  function san(s,m,all=legal(s)) {
    const p=s.b[m.from].toUpperCase(), capture=!!s.b[m.to]||m.ep;
    let out='';
    if(m.castle) out=m.to>m.from?'O-O':'O-O-O';
    else {
      if(p!=='P') {
        out=p;
        const rivals=all.filter(a=>a.to===m.to&&a.from!==m.from&&s.b[a.from].toUpperCase()===p);
        if(rivals.length) out+=rivals.every(a=>file(a.from)!==file(m.from))?'abcdefgh'[file(m.from)]:rivals.every(a=>rank(a.from)!==rank(m.from))?String(8-rank(m.from)):square(m.from);
      } else if(capture) out='abcdefgh'[file(m.from)];
      out+=(capture?'x':'')+square(m.to)+(m.promo?'='+m.promo.toUpperCase():'');
    }
    const n=apply(s,m), k=n.b.indexOf(n.turn==='w'?'K':'k');
    if(attacks(n.b,k,other(n.turn))) out+=legal(n).length?'+':'#';
    return out;
  }
  return {initial,legal,apply,san,square,color,attacks};
})();
if(typeof module!=='undefined') module.exports=Chess;
