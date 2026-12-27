// Read MP4 sample timing locally. Unsupported containers fall back to dense seeking.
const MP4Timing=(()=>{
  function boxes(v,start,end){
    const out=[];
    for(let p=start;p+8<=end;){
      let size=v.getUint32(p),header=8;
      const type=String.fromCharCode(...new Uint8Array(v.buffer,v.byteOffset+p+4,4));
      if(size===1){if(p+16>end)break;size=Number(v.getBigUint64(p+8));header=16;}
      if(size===0)size=end-p;
      if(!Number.isSafeInteger(size)||size<header||p+size>end)break;
      out.push({type,start:p+header,end:p+size});p+=size;
    }return out;
  }
  const child=(v,b,type)=>boxes(v,b.start,b.end).find(x=>x.type===type);
  function scale(v,b){return v.getUint32(b.start+(v.getUint8(b.start)===1?20:12));}
  function entries(v,b,signed=false){
    const n=v.getUint32(b.start+4), out=[];
    if(b.start+8+n*8>b.end)throw Error('Invalid timing table');
    for(let i=0;i<n;i++){
      const p=b.start+8+i*8;
      out.push([v.getUint32(p),signed?v.getInt32(p+4):v.getUint32(p+4)]);
    }return out;
  }
  async function read(file){
    try{
      let p=0,moov=null;
      while(p+8<=file.size){
        const head=new DataView(await file.slice(p,p+16).arrayBuffer());
        let size=head.getUint32(0),header=8;
        const type=String.fromCharCode(...new Uint8Array(head.buffer,4,4));
        if(size===1){if(head.byteLength<16)return null;size=Number(head.getBigUint64(8));header=16;}
        if(size===0)size=file.size-p;
        if(!Number.isSafeInteger(size)||size<header||p+size>file.size)return null;
        if(type==='moov'){
          if(size>128*1024*1024)return null;
          const buf=await file.slice(p+header,p+size).arrayBuffer();
          moov=new DataView(buf);break;
        }
        p+=size;
      }
      if(!moov)return null;
      const v=moov, root={start:0,end:v.byteLength}, mvhd=child(v,root,'mvhd');
      const movieScale=mvhd?scale(v,mvhd):0;
      for(const trak of boxes(v,0,v.byteLength).filter(b=>b.type==='trak')){
        const mdia=child(v,trak,'mdia');if(!mdia)continue;
        const hdlr=child(v,mdia,'hdlr'),mdhd=child(v,mdia,'mdhd');
        if(!hdlr||!mdhd||v.getUint32(hdlr.start+8)!==0x76696465)continue;
        const timescale=scale(v,mdhd), minf=child(v,mdia,'minf'), stbl=minf&&child(v,minf,'stbl');
        const stts=stbl&&child(v,stbl,'stts'),ctts=stbl&&child(v,stbl,'ctts');
        if(!timescale||!stts)return null;
        const durations=entries(v,stts), count=durations.reduce((n,[c])=>n+c,0);
        if(!count||count>5000000)return null;
        const offsets=new Array(count).fill(0);
        if(ctts){
          let i=0;
          for(const [n,off] of entries(v,ctts,v.getUint8(ctts.start)===1)){
            if(i+n>count)return null;
            offsets.fill(off,i,i+n);i+=n;
          }
          if(i!==count)return null;
        }
        let mediaStart=0,lead=0;
        const edts=child(v,trak,'edts'),elst=edts&&child(v,edts,'elst');
        if(elst){
          const version=v.getUint8(elst.start), n=v.getUint32(elst.start+4);
          let q=elst.start+8, edits=0;
          for(let i=0;i<n;i++){
            const wide=version===1, len=wide?20:12;if(q+len>elst.end)return null;
            const dur=wide?Number(v.getBigUint64(q)):v.getUint32(q);
            const mt=wide?Number(v.getBigInt64(q+8)):v.getInt32(q+4);
            if(mt===-1){if(!movieScale||edits)return null;lead+=dur/movieScale;}
            else {mediaStart=mt;edits++;}
            q+=len;
          }
          if(edits>1)return null;
        }
        const times=[];let dts=0,i=0;
        for(const [n,delta] of durations)for(let j=0;j<n;j++){
          const t=(dts+offsets[i++]-mediaStart+delta/2)/timescale+lead;
          if(t>=0&&delta>0)times.push(t);
          dts+=delta;
        }
        return times.sort((a,b)=>a-b);
      }
    }catch{}
    return null;
  }
  return {read};
})();
if(typeof module!=='undefined')module.exports=MP4Timing;
