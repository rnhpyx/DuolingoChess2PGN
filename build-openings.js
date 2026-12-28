// Rebuild the position index from the bundled CC0 Lichess TSV files.
const fs=require('node:fs'),path=require('node:path');
global.Chess=require('./chess.js');
const Opening=require('./opening.js'),entries=Object.create(null),failures=[];
function resolve(s,token){
  const san=token.replace(/[+#!?]+$/,'');
  const legal=Chess.legal(s);
  if(san==='O-O'||san==='O-O-O')return legal.find(m=>m.castle&&(san==='O-O'?m.to>m.from:m.to<m.from));
  const match=/^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=([QRBN]))?$/.exec(san);
  if(!match)return null;
  const [,piece,file,rank,dest,promo]=match;
  const target=(8-Number(dest[1]))*8+'abcdefgh'.indexOf(dest[0]);
  return legal.find(m=>m.to===target&&Chess.color(s.b[m.from])===s.turn
    &&s.b[m.from].toUpperCase()===(piece||'P')
    &&(!file||Chess.square(m.from)[0]===file)&&(!rank||Chess.square(m.from)[1]===rank)
    &&(m.promo||'')===(promo?.toLowerCase()||''));
}
let count=0;
for(const volume of 'abcde'){
  const rows=fs.readFileSync(path.join(__dirname,'openings',volume+'.tsv'),'utf8').trim().split(/\r?\n/).slice(1);
  for(const row of rows){
    const [eco,name,pgn]=row.split('\t');
    if(!eco||!name||!pgn){failures.push(row);continue;}
    const tokens=pgn.replace(/\d+\.(?:\.\.)?/g,' ').trim().split(/\s+/);
    let s=Chess.initial(),valid=true;
    for(const token of tokens){
      const m=resolve(s,token);
      if(!m){failures.push(name+' / '+token);valid=false;break;}
      s=Chess.apply(s,m);
    }
    if(!valid)continue;
    const k=Opening.key(s),old=entries[k];
    const specificity=n=>n.split(/[:,]/).length*100+n.length;
    if(!old||specificity(name)>specificity(old[1]))entries[k]=[eco,name];
    count++;
  }
}
if(failures.length){console.error(failures.length+' unrecognized lines:',failures.slice(0,20));process.exitCode=1;}
else{
  fs.writeFileSync(path.join(__dirname,'opening-data.js'),'// Generated from the CC0 Lichess chess-openings dataset.\nconst OpeningData='+JSON.stringify(entries)+';\n');
  console.log('Indexed '+count+' lines, '+Object.keys(entries).length+' positions.');
}
