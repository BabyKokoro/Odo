import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';

async function filesUnder(dir, prefix = '') {
  const nested = await Promise.all((await readdir(dir, { withFileTypes: true })).map(entry => {
    const name = prefix + entry.name;
    return entry.isDirectory() ? filesUnder(dir + '/' + entry.name, name + '/') : [name];
  }));
  return nested.flat();
}

const files = (await filesUnder('dist')).filter(name => name !== 'sw.js').sort();
const hash = createHash('sha256');
for (const name of files) {
  hash.update(name);
  hash.update(await readFile('dist/' + name));
}
// Cloudflare redirects /index.html to the canonical app URL.
const assets = ['/', ...files.filter(name => name !== 'index.html').map(name => '/' + name)];
const source = await readFile('scripts/service-worker.js', 'utf8');
hash.update(source);
await writeFile('dist/sw.js', source
  .replace('__ODO_CACHE_NAME__', JSON.stringify('odo-' + hash.digest('hex').slice(0, 16)))
  .replace('__ODO_ASSETS__', JSON.stringify(assets)));
