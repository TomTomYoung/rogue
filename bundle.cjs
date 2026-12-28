'use strict';
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const html=read('index.html')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>\n'+read('style.css')+'</style>')
  .replace(/<script src="(src\/[^"]+)"><\/script>/g,(_,file)=>'<script>\n'+read(file)+'</script>');
fs.writeFileSync(process.argv[2]||'Tomoshibi.html',html);
