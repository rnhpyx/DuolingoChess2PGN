// Stockfish runs in a separate worker so the interface stays responsive.
const LocalEngine=(()=>{
  async function worker(mode,file){
    const stem=mode==='full'?'stockfish-19-single':'stockfish-19-lite-single';
    let js,wasm;
    if(typeof StockfishAssets!=='undefined'){
      js=mode==='full'?StockfishAssets.fullJs:StockfishAssets.js;
      if(mode!=='full'){
        wasm=Uint8Array.from(atob(StockfishAssets.wasm),c=>c.charCodeAt(0)).buffer;
      }
    }else{
      if(location.protocol==='file:')throw Error('Open standalone.html for offline analysis, or serve this directory over HTTP.');
      const j=await fetch('engine/'+stem+'.js');
      if(!j.ok)throw Error('Stockfish files could not be loaded.');
      js=await j.text();
    }
    if(!wasm){
      if(location.protocol==='file:'){
        if(!file||file.size!==99169054)throw Error('Select the Stockfish 19 full WASM file, or choose Lite.');
        wasm=await file.arrayBuffer();
      }else{
        const response=await fetch('engine/'+stem+'.wasm');
        if(!response.ok)throw Error('Stockfish WASM could not be loaded.');
        wasm=await response.arrayBuffer();
      }
    }
    // Transfer the local WASM to the worker, including on file:// pages.
    const needle='return fetch(e).then(function(e){var r=Date.now();';
    if(!js.includes(needle))throw Error('Unsupported Stockfish loader.');
    const patched=js.replace(needle,'return Promise.resolve(new Response(self.__sfWasm,{headers:{"Content-Type":"application/wasm"}})).then(function(e){var r=Date.now();');
    const url=URL.createObjectURL(new Blob(['self.onmessage=function(event){self.__sfWasm=event.data;self.onmessage=null;\n',patched,'\n};'],{type:'text/javascript'}));
    const release=()=>URL.revokeObjectURL(url);
    try{
      const worker=new Worker(url);worker.postMessage(wasm,[wasm]);return {worker,release};
    }
    catch(e){release();throw e;}
  }
  class Engine{
    constructor(w,release){
      this.w=w;this.release=release;this.waiter=null;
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
      this.fail(Error('Analysis stopped.'));this.w.terminate();this.release();
    }
  }
  async function create(mode,file){
    const {worker:w,release}=await worker(mode,file),e=new Engine(w,release);
    try{await e.init();return e;}catch(err){e.close();throw err;}
  }
  return {create};
})();
