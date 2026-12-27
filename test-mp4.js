const assert=require('node:assert/strict'), T=require('./mp4.js');
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b;};
const box=(type,...parts)=>{const body=Buffer.concat(parts);return Buffer.concat([u32(body.length+8),Buffer.from(type),body]);};
const full=(...parts)=>Buffer.concat([u32(0),...parts]);
const timing=(type,rows)=>box(type,full(u32(rows.length),...rows.flatMap(([n,v])=>[u32(n),u32(v)])));
const header=box('mdhd',full(u32(0),u32(0),u32(1000),u32(100)));
const handler=box('hdlr',full(u32(0),Buffer.from('vide')));
const stbl=box('stbl',timing('stts',[[3,40]]),timing('ctts',[[1,40],[1,0],[1,0]]));
const moov=box('moov',box('trak',box('mdia',header,handler,box('minf',stbl))));
(async()=>{
  const times=await T.read(new Blob([moov]));
  assert.deepEqual(times,[.06,.06,.10]);
  assert.equal(await T.read(new Blob(['not an mp4'])),null);
  console.log('MP4 timing tests passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
