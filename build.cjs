const fs=require('fs'),read=f=>fs.readFileSync(f,'utf8'),bin=f=>fs.readFileSync(f).toString('base64')
fs.mkdirSync('docs',{recursive:true})
fs.writeFileSync('docs/index.html',read('ui.html').replace('/*libs*/',()=>['papaparse.min.js','exceljs.min.js'].map(read).join('\n;\n').replace(/<\/script/gi,'<\\/script')).replace('/*app*/',()=>read('app.js').replace('LIB',()=>bin('lib.js')).replace('WORKER',()=>bin('duckdb-browser-mvp.worker.js')).replace('WASM',()=>require('node:zlib').gzipSync(fs.readFileSync('duckdb-mvp.wasm')).toString('base64'))))

