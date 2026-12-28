// Optional offline diagnostic. Requires Node.js and Python with OpenCV.
// Usage: node test-recording.cjs video.mp4 x y width height w|b [output.pgn]
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{spawn}=require('node:child_process');
const [video,x,y,w,h,side,output]=process.argv.slice(2);
if(!video||![x,y,w,h].every(v=>v!==undefined&&Number.isFinite(Number(v)))||!['w','b'].includes(side)){
  console.error('Usage: node test-recording.cjs video.mp4 x y width height w|b [output.pgn]');process.exit(2);
}
class Element{
  constructor(){this.children=[];this.value='';this.width=800;this.height=450;}
  replaceChildren(...c){this.children=c;} append(...c){this.children.push(...c);}
  add(c){this.children.push(c);if(this.children.length===1)this.value=c.value;}
  getContext(){return {fillRect(){},drawImage(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}};}
}
const els={},document={getElementById:id=>els[id]??=new Element(),createElement:()=>new Element(),createTextNode:s=>s};
const ctx=vm.createContext({document,requestAnimationFrame(){},Option:function(t,v){this.text=t;this.value=v;},console});
vm.runInContext(['chess.js','vision.js','mp4.js','app.js'].map(f=>fs.readFileSync(path.join(__dirname,f),'utf8')).join('\n'),ctx);
ctx.side=side;
const step=vm.runInContext(`(raw,t)=>{
 const frame=Vision.describe(raw,side);
 if(!baseline){baseline=frame;templates=Vision.train(frame,state.b);return {};}
 if(!globalThis.tracker)globalThis.tracker={prev:null,stableSince:0};
 const d=analyzeFrame(frame,t,globalThis.tracker);
 if(d?.seq){
   const names=[];let s=state;
   for(const m of d.seq){names.push(Chess.san(s,m));s=Chess.apply(s,m);}
   recordSequence(d.seq,frame,t);return {moves:names};
 }
 if(d?.candidates)return {review:d.candidates.slice(0,3).map(x=>[x.san,x.score])};
 return {};
}`,ctx);
const py=`import cv2,sys,struct
c=cv2.VideoCapture(sys.argv[1]);fps=c.get(cv2.CAP_PROP_FPS)
x,y,w,h=map(float,sys.argv[2:6]);i=0
import numpy as np
xx,yy=np.meshgrid(x+(np.arange(160,dtype=np.float32)+.5)*w/160-.5,y+(np.arange(160,dtype=np.float32)+.5)*h/160-.5)
while True:
 ok,im=c.read()
 if not ok:break
 # remap permits fractional board boundaries
 a=cv2.remap(im,xx,yy,cv2.INTER_LINEAR)
 a=cv2.cvtColor(a,cv2.COLOR_BGR2RGBA)
 sys.stdout.buffer.write(struct.pack('<d',i/fps)+a.tobytes());i+=1
`;
const child=spawn('python',['-u','-c',py,video,x,y,w,h],{stdio:['ignore','pipe','inherit']});
(async()=>{
 let buf=Buffer.alloc(0),count=0,failed=false;const size=8+160*160*4;
 for await(const chunk of child.stdout){
  buf=Buffer.concat([buf,chunk]);
  while(buf.length>=size){
   const t=buf.readDoubleLE(0),r=step(buf.subarray(8,size),t);count++;buf=buf.subarray(size);
   if(r.moves)console.log(t.toFixed(2),r.moves.join(' '));
   if(r.review){console.error('Review at',t.toFixed(2),r.review);failed=true;child.kill();break;}
  }
  if(failed)break;
 }
 console.log('Frames',count,'plies',vm.runInContext('history.length',ctx));
 if(failed||!count){process.exitCode=1;return;}
 vm.runInContext('render()',ctx);
 if(output)fs.writeFileSync(output,els.pgn.value,'utf8');
})().catch(e=>{console.error(e);process.exitCode=1;});
