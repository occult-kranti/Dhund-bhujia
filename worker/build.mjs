// Standalone equivalent of the path mounted on the Occult Kranti site.
// Usage from the repository root: node worker/build.mjs
import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs'
import {extname,relative,join} from 'node:path'
const files={}, types={'.css':'text/css','.js':'text/javascript','.html':'text/html','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.txt':'text/plain','.woff2':'font/woff2'}
for(const row of readdirSync('dist',{recursive:true,withFileTypes:true})){
 if(!row.isFile())continue
 const file=join(row.parentPath,row.name)
 const url='/dhundbhujia/'+relative('dist',file).replaceAll('\\','/')
 files[url]=[types[extname(file)]||'application/octet-stream',readFileSync(file).toString('base64')]
}
mkdirSync('build',{recursive:true})
const source=['bhujia.js','bhujia-route.js','standalone.js'].map(name=>readFileSync('worker/'+name,'utf8')).join('\n')
writeFileSync('build/index.js',source+'\nconst assets='+JSON.stringify(files)+';\n')
console.log('Game packaged with',Object.keys(files).length,'assets.')

