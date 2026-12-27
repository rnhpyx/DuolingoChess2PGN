// Square descriptors remove the local board color before comparing piece shapes.
const Vision = (() => {
  const N=20, W=N*8, CHANNELS=2;
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
  function describe(rgba,bottom) {
    const squares=[];
    for(let i=0;i<64;i++){
      const screen=bottom==='w'?i:63-i, ox=(screen%8)*N, oy=Math.floor(screen/8)*N;
      const border=[[],[],[]];
      for(let y=0;y<N;y++)for(let x=0;x<N;x++){
        if(x!==0&&y!==0&&x!==N-1&&y!==N-1)continue;
        const k=((oy+y)*W+ox+x)*4;
        for(let c=0;c<3;c++)border[c].push(rgba[k+c]);
      }
      const bg=border.map(median), a=new Float32Array(N*N*CHANNELS);
      for(let y=0;y<N;y++)for(let x=0;x<N;x++){
        const k=((oy+y)*W+ox+x)*4, j=(y*N+x)*CHANNELS;
        const dr=rgba[k]-bg[0],dg=rgba[k+1]-bg[1],db=rgba[k+2]-bg[2];
        a[j]=Math.min(1,Math.max(0,(Math.max(Math.abs(dr),Math.abs(dg),Math.abs(db))-10)/70));
        a[j+1]=Math.max(-1,Math.min(1,(.299*dr+.587*dg+.114*db)/75));
      }
      squares.push(a);
    }return squares;
  }
  function distance(a,b){
    let sum=0;for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);
    return sum/a.length;
  }
  function train(frame,board){
    const templates={};
    for(let i=0;i<64;i++){
      const p=board[i];if(!p)continue;
      (templates[p]??=[]).push(frame[i]);
    }
    templates['']=[new Float32Array(N*N*CHANNELS)];
    return templates;
  }
  // Cache costs for each square and piece so legal continuations can be scored cheaply.
  function scorer(frame,templates){
    const cache=Array.from({length:64},()=>new Map());
    return (i,p)=>{
      const c=cache[i];if(c.has(p))return c.get(p);
      const samples=templates[p]||templates[''];
      const d=Math.min(...samples.map(t=>distance(frame[i],t)));
      c.set(p,d);return d;
    };
  }
  return {N,W,describe,distance,train,scorer};
})();
if(typeof module!=='undefined')module.exports=Vision;
