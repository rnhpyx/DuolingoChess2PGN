// Build a portable HTML file that works directly from disk.
const fs=require('node:fs'), path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
let html=read('index.html');
html=html.replace('id="engine-license" href="engine/Copying.txt"','id="engine-license" download="Stockfish-GPLv3.txt" href="data:text/plain;base64,'+Buffer.from(read('engine/Copying.txt')).toString('base64')+'"');
html=html.replace('<link rel="stylesheet" href="style.css">',()=>'<style>\n'+read('style.css')+'\n</style>');
const stem='stockfish-19-lite-single';
const assets={js:read('engine/'+stem+'.js'),fullJs:read('engine/stockfish-19-single.js'),
  wasm:fs.readFileSync(path.join(__dirname,'engine',stem+'.wasm')).toString('base64')};
const json=JSON.stringify(assets).replace(/</g,'\\u003c');
html=html.replace('<script src="engine-loader.js"></script>',()=>'<script>const StockfishAssets='+json+';</script>\n<script src="engine-loader.js"></script>');
for(const name of ['chess.js','pieces.js','vision.js','mp4.js','app.js','analysis-core.js','opening-data.js','opening.js','engine-loader.js','analysis-ui.js']){
  html=html.replace('<script src="'+name+'"></script>',()=>'<script>\n'+read(name).replace(/<\/script/gi,'<\\/script')+'\n</script>');
}
fs.writeFileSync(path.join(__dirname,'standalone.html'),html,'utf8');
console.log('Created standalone.html');
