const assert=require('node:assert/strict');
global.Chess=require('./chess.js');
const A=require('./analysis-core.js');
assert.equal(A.whitePercent(null),50);
assert.equal(A.whitePercent({cp:0}),50);
assert.ok(A.whitePercent({cp:100})>50);
assert.ok(A.whitePercent({cp:-100})<50);
assert.equal(A.whitePercent({mate:3}),98);
assert.equal(A.whitePercent({mate:-2}),2);
const named=A.parse('[White "Alice"]\n[Black "Bob"]\n[WhiteElo "1800"]\n\n1. e4 d5 2. exd5 Qxd5');
assert.equal(named.headers.White,'Alice');
assert.equal(named.headers.Black,'Bob');
assert.equal(named.headers.WhiteElo,'1800');
assert.deepEqual(A.captured(named.positions,named.moves),{w:['p'],b:['p']});
assert.equal(A.material(named.positions[3],'w'),1);
assert.equal(A.material(named.positions[4],'w'),0);
const ep=A.parse('1. e4 a6 2. e5 d5 3. exd6');
assert.deepEqual(A.captured(ep.positions,ep.moves),{w:['p'],b:[]});
const game=A.parse('[Event "Test"]\n\n1. e4 {comment} e5 2. Nf3 (2. Bc4) Nc6 3. Bb5 a6 *');
assert.equal(game.moves.length,6);
assert.equal(game.moves[0].uci,'e2e4');
assert.equal(A.fen(game.positions[0]),'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
assert.equal(A.lineSan(game.positions[0],['e2e4','e7e5','g1f3']),'e4 e5 Nf3');
assert.throws(()=>A.parse('1. e5'),/Cannot read move/);
assert.throws(()=>A.parse('[FEN "x"]\n1. e4'),/standard starting/);
const one=A.parse('1. e4');
function classify(best,second,after,pv='e2e4'){
  return A.classify(one,0,[{lines:[{score:{cp:best},pv:[pv]},{score:{cp:second},pv:['d2d4']}]},
    {lines:[{score:{cp:after},pv:['e7e5']}]}]);
}
assert.equal(classify(30,0,30).label,'Best');
assert.equal(classify(100,0,100).label,'Great');
for(const [loss,label] of [[20,'Good'],[50,'Inaccuracy'],[100,'Mistake'],[200,'Blunder']])
  assert.equal(classify(loss,0,0,'d2d4').label,label);
const sac=A.parse('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7');
const i=10,analyses=[];
analyses[i]={lines:[{score:{cp:50},pv:[sac.moves[i].uci]},{score:{cp:0},pv:['alternative']}]};
analyses[i+1]={lines:[{score:{cp:45},pv:[sac.moves[i+1].uci]}]};
assert.equal(A.classify(sac,i,analyses).label,'Brilliant');
analyses[i].lines[1].score.cp=350;
assert.notEqual(A.classify(sac,i,analyses).label,'Brilliant');
assert.notEqual(classify(700,600,700).label,'Great');
const black=A.parse('1. e4 e5');
const blackAnalysis=[
  null,
  {lines:[{score:{cp:-100},pv:['e7e5']},{score:{cp:0},pv:['c7c5']}]},
  {lines:[{score:{cp:-90},pv:['g1f3']}]}
];
assert.equal(A.classify(black,1,blackAnalysis).label,'Great');
console.log('Analysis tests passed.');
