const assert=require('node:assert/strict');
const C=require('./chess.js');
function perft(s,d){return d===0?1:C.legal(s).reduce((n,m)=>n+perft(C.apply(s,m),d-1),0);}
for(const [d,n] of [[1,20],[2,400],[3,8902],[4,197281]]) assert.equal(perft(C.initial(),d),n);
function play(names){
  let s=C.initial();
  for(const name of names.split(' ')){
    const all=C.legal(s),m=all.find(m=>C.san(s,m,all)===name);
    assert.ok(m,'Missing legal SAN '+name);s=C.apply(s,m);
  }return s;
}
play('f3 e5 g4 Qh4#');
const castle=play('e4 e5 Nf3 Nc6 Bc4 Nf6 O-O');
assert.equal(castle.b[62],'K');assert.equal(castle.b[61],'R');
const ep=play('e4 a6 e5 d5 exd6');
assert.equal(ep.b[19],'P');assert.equal(ep.b[27],'');
const s={b:Array(64).fill(''),turn:'w',rights:'',ep:-1,half:0,full:1};
s.b[60]='K';s.b[4]='k';s.b[8]='P';
const promotions=C.legal(s).filter(m=>m.from===8);
assert.equal(promotions.length,4);
assert.ok(promotions.some(m=>C.san(s,m).startsWith('a8=Q')));
console.log('Chess tests passed.');
