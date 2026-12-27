// Build a portable HTML file that works directly from disk.
const fs=require('node:fs'), path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
let html=read('index.html');
html=html.replace('<link rel="stylesheet" href="style.css">',()=>'<style>\n'+read('style.css')+'\n</style>');
for(const name of ['chess.js','vision.js','mp4.js','app.js']){
  html=html.replace('<script src="'+name+'"></script>',()=>'<script>\n'+read(name).replace(/<\/script/gi,'<\\/script')+'\n</script>');
}
fs.writeFileSync(path.join(__dirname,'standalone.html'),html,'utf8');
console.log('Created standalone.html');
