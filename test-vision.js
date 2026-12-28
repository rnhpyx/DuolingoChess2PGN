const assert=require('node:assert/strict');
const V=require('./vision.js'), C=require('./chess.js');
// Synthetic square images exercise orientation, background removal and template matching.
function image(board,bottom='w',highlight=false){
  const data=new Uint8ClampedArray(V.W*V.W*4);
  const pieces='KQRBNPkqrbnp';
  for(let i=0;i<64;i++){
    const screen=bottom==='w'?i:63-i, ox=screen%8*V.N, oy=Math.floor(screen/8)*V.N;
    const bg=highlight?140:((Math.floor(i/8)+i%8)%2?120:165);
    const p=board[i]?pieces.indexOf(board[i]):-1;
    for(let y=0;y<V.N;y++)for(let x=0;x<V.N;x++){
      const k=((oy+y)*V.W+ox+x)*4;
      const shape=p>=0&&x>=3&&x<17&&y>=3&&y<17&&((x*3+y*5+p*7)%(p+3)<2);
      const v=shape?bg+(p<6?65:-65):bg;
      data[k]=data[k+1]=data[k+2]=v;data[k+3]=255;
    }
  }return V.describe(data,bottom);
}
const start=C.initial(), frame=image(start.b), rotated=image(start.b,'b');
assert.equal(V.distance(frame[0],rotated[0]),0);
const templates=V.train(frame,start.b);
const e4=C.legal(start).find(m=>C.san(start,m)==='e4');
const next=C.apply(start,e4), after=image(next.b);
const cost=V.scorer(after,templates);
assert.ok(cost(e4.from,'')<cost(e4.from,'P'));
assert.ok(cost(e4.to,'P')<cost(e4.to,''));
const bright=image(next.b,'w',true), brightCost=V.scorer(bright,templates);
assert.ok(brightCost(e4.to,'P')<brightCost(e4.to,''));
// Exercise the actual legal-continuation ranker on a position two plies ahead.
const fs=require('node:fs'),vm=require('node:vm');
class Element{
  constructor(){this.children=[];this.value='';this.width=800;this.height=450;}
    setAttribute(){}
  replaceChildren(...c){this.children=c;}
  append(...c){this.children.push(...c);}
  add(c){this.children.push(c);if(this.children.length===1)this.value=c.value;}
  getContext(){return {fillRect(){},drawImage(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}};}
}
const elements={},document={getElementById:id=>elements[id]??=new Element(),
    createElement:()=>new Element(),createElementNS:()=>new Element(),createTextNode:s=>s};
const sandbox=vm.createContext({document,requestAnimationFrame(){},Option:function(t,v){this.text=t;this.value=v;},
  initialFrame:frame,finalFrame:null,console});
  const source=['chess.js','pieces.js','vision.js','mp4.js','app.js'].map(p=>fs.readFileSync(require('node:path').join(__dirname,p),'utf8')).join('\n');
vm.runInContext(source,sandbox);
const reply=C.legal(next).find(m=>C.san(next,m)==='e5');
sandbox.finalFrame=image(C.apply(next,reply).b);
const best=vm.runInContext("templates=Vision.train(initialFrame,state.b); ranked(finalFrame,true)[0].san",sandbox);
assert.equal(best,'e4 e5');
// Background-only changes must not force review when the piece placement agrees.
const assessment=vm.runInContext("assess(ranked(finalFrame,true)[0],Array(64).fill(1),finalFrame)",sandbox);
assert.ok(assessment.minGain>.015);
assert.equal(assessment.unexplained.length,0);
// Moving annotations elsewhere on the board must not reset move confirmation.
const noisyA=after.map(a=>Float32Array.from(a)),noisyB=after.map(a=>Float32Array.from(a));
noisyB[27]=Float32Array.from(noisyB[27],v=>v+.08);
sandbox.noisyA=noisyA;sandbox.noisyB=noisyB;
const detected=vm.runInContext(`
  baseline=initialFrame;
  const tracker={prev:null,stableSince:0};
  let found=null;
  for(let i=1;i<=8;i++){
    const r=analyzeFrame(i%2?noisyA:noisyB,i*.02,tracker);
    if(r?.seq){found=Chess.san(state,r.seq[0]);break;}
  }
  found
`,sandbox);
assert.equal(detected,'e4');
// A feedback card covering a rank must not become a move or a review prompt.
const covered=frame.slice();
for(let i=56;i<64;i++)covered[i]=new Float32Array(800);
sandbox.covered=covered;
assert.equal(vm.runInContext("analyzeFrame(covered,2,{prev:null,stableSince:0})?.occluded",sandbox),true);
console.log('Vision tests passed.');
