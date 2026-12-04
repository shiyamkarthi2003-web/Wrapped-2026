import {readFileSync,writeFileSync} from 'node:fs';
let text=readFileSync('src/main.js','utf8');
text=text.replace("if(['ArrowRight','ArrowLeft',' ','r','R','Escape'].includes(e.key))e.preventDefault();","if(['ArrowRight','ArrowLeft',' ','r','R','Escape'].includes(e.key)&&(e.key!==' '||e.target.tagName!=='BUTTON'))e.preventDefault();");
text=text.replace('<div class="genre-composition">','<div class="genre-composition" style="--genre-length:${Math.max(3,data.genre.length)}">');
text=text.replace("case'static':staticMode=!staticMode;", "case'static':staticMode=!staticMode;");
writeFileSync('src/main.js',text);
