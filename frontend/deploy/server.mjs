import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, normalize } from 'node:path';

const dist = process.argv[2];
const manifests = Object.fromEntries(
  ['ios', 'android'].map((p) => [p, readFileSync(join(dist, `manifest-${p}.json`))]),
);
const types = new Map(
  Object.values(manifests).flatMap((raw) => {
    const { launchAsset, assets } = JSON.parse(raw);
    return [launchAsset, ...assets].map((a) => [new URL(a.url).pathname, a.contentType]);
  }),
);

createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/') {
    const manifest = manifests[req.headers['expo-platform']];
    if (!manifest) {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Abre esta dirección desde Expo Go.\n');
      return;
    }
    res.writeHead(200, {
      'content-type': 'application/expo+json',
      'expo-protocol-version': '1',
      'expo-sfv-version': '0',
      'cache-control': 'private, max-age=0',
    });
    res.end(manifest);
    return;
  }
  const type = types.get(pathname);
  if (!type) {
    res.writeHead(404).end();
    return;
  }
  const file = join(dist, normalize(pathname));
  res.writeHead(200, {
    'content-type': type,
    'content-length': statSync(file).size,
    'cache-control': 'public, max-age=31536000, immutable',
  });
  createReadStream(file).pipe(res);
}).listen(8081, '0.0.0.0', () => console.log('Serving on 8081'));

process.on('SIGTERM', () => process.exit(0));
