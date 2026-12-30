import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=process.argv[2];
const file=n=>fs.readFileSync(path.join(root,n),'utf8');
const html=file('index.html');
assert.match(html,/<title>Dhund Bhujia/);
assert.match(file('daily.js'),/appassets\.androidplatform\.net/);
assert.match(file('daily.js'),/https:\/\/occultkranti\.com\/dhundbhujia\//);
assert.equal(fs.readdirSync(path.join(root,'bowls')).length,24);
for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)){
 const src=m[1];
 if(/^(?:#|https?:|data:|mailto:)/.test(src))continue;
 assert.ok(fs.existsSync(path.join(root,src.split('?')[0])),src);
}
for(const f of fs.readdirSync(root).filter(x=>x.endsWith('.js'))){
 for(const m of file(f).matchAll(/(?:from\s*|import\()\s*['"](\.\/[^'"]+)['"]/g))
   assert.ok(fs.existsSync(path.join(root,m[1].split('?')[0])),m[1]);
}
for(const file of fs.readdirSync(root,{recursive:true})){
  assert.ok(!/\.(?:key|p12|jks|pem|apk|password|keystore)$/.test(file));
  assert.ok(!fs.lstatSync(path.join(root,file)).isSymbolicLink());
}
console.log('Dhund Bhujia assets and offline references checked.');

