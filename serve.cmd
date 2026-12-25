@echo off
REM Mở app qua localhost. Chỉ cần khi trình duyệt chặn file:// —
REM bình thường nhấp đúp index.html là chạy được.
cd /d "%~dp0"
echo Mo trinh duyet tai http://localhost:8731
start "" http://localhost:8731
node -e "const http=require('http'),fs=require('fs'),p=require('path');const m={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json'};http.createServer((q,s)=>{let f=decodeURIComponent(q.url.split('?')[0]);if(f==='/')f='/index.html';const fp=p.join(process.cwd(),f);fs.readFile(fp,(e,d)=>{if(e){s.writeHead(404);s.end('404');return}s.writeHead(200,{'Content-Type':(m[p.extname(fp)]||'text/plain')+'; charset=utf-8'});s.end(d)})}).listen(8731)"
