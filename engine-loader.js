// Stockfish runs in a separate worker so the interface stays responsive.
const LocalEngine=(()=>{
  const stem='stockfish-17.1-lite-single-03e3232';
  async function worker(){
    let js,base64;
    if(typeof StockfishAssets!=='undefined'){
      js=StockfishAssets.js;base64=StockfishAssets.wasm;
    }else{
      if(location.protocol==='file:')throw Error('Open standalone.html for offline analysis, or serve this directory over HTTP.');
      const [j,w]=await Promise.all([fetch('engine/'+stem+'.js'),fetch('engine/'+stem+'.wasm')]);
      if(!j.ok||!w.ok)throw Error('Stockfish files could not be loaded.');
      js=await j.text();
      const bytes=new Uint8Array(await w.arrayBuffer());
      let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
      base64=btoa(binary);
    }
    // Supply the bundled WASM directly. This also works from a file:// page.
    const patched=js.replaceAll('r={locateFile:','r={wasmBinary:self.__sfWasm,locateFile:');
    const prefix='self.__sfWasm=Uint8Array.from(atob("'+base64+'"),c=>c.charCodeAt(0));\n';
    const url=URL.createObjectURL(new Blob([prefix,patched],{type:'text/javascript'}));
    try{return {worker:new Worker(url),url};}
    catch(e){URL.revokeObjectURL(url);throw e;}
  }
  class Engine{
    constructor(w,url){
      this.w=w;this.url=url;this.waiter=null;
      w.onmessage=e=>{
        for(const line of String(e.data).split(/\r?\n/))if(line&&this.waiter)this.waiter.line(line);
      };
      w.onerror=e=>{this.fail(Error(e.message||'Stockfish worker failed to start.'));};
    }
    fail(error){
      if(!this.waiter)return;
      const q=this.waiter;this.waiter=null;clearTimeout(q.timer);q.reject(error);
    }
    wait(command,handle,timeout=60000){
      if(this.waiter)return Promise.reject(Error('Engine is busy.'));
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>this.fail(Error('Stockfish timed out.')),timeout);
        this.waiter={timer,reject,line:line=>{
          let result;
          try{result=handle(line);}catch(e){this.fail(e);return;}
          if(result!==undefined){clearTimeout(timer);this.waiter=null;resolve(result);}
        }};
        this.w.postMessage(command);
      });
    }
    async init(){
      await this.wait('uci',l=>l==='uciok'?true:undefined);
      this.w.postMessage('setoption name Hash value 32');
      this.w.postMessage('setoption name MultiPV value 3');
      await this.wait('isready',l=>l==='readyok'?true:undefined);
    }
    analyze(s,ms){
      const lines=new Map(),sign=s.turn==='w'?1:-1;
      this.w.postMessage('position fen '+AnalysisCore.fen(s));
      return this.wait('go movetime '+ms,l=>{
        if(l.startsWith('info ')&&l.includes(' pv ')&&!/\b(lowerbound|upperbound)\b/.test(l)){
          const score=l.match(/\bscore (cp|mate) (-?\d+)/),depth=l.match(/\bdepth (\d+)/),multi=l.match(/\bmultipv (\d+)/);
          const pv=l.match(/\bpv (.+)$/);
          if(score&&depth&&pv){
            const n=Number(multi?.[1]||1),v=Number(score[2]),d=Number(depth[1]);
            if(!lines.has(n)||lines.get(n).depth<=d){
              const val=score[1]==='mate'?{mate:v===0?-sign:v*sign}:{cp:v*sign};
              lines.set(n,{score:val,depth:d,pv:pv[1].trim().split(/\s+/)});
            }
          }
        }
        if(l.startsWith('bestmove '))return {lines:[...lines.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1])};
      },Math.max(60000,ms*10));
    }
    close(){
      this.fail(Error('Analysis stopped.'));this.w.terminate();URL.revokeObjectURL(this.url);
    }
  }
  async function create(){
    const {worker:w,url}=await worker(),e=new Engine(w,url);
    try{await e.init();return e;}catch(err){e.close();throw err;}
  }
  return {create};
})();
