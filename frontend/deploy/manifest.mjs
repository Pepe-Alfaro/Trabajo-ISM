import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dist, configPath, publicUrl] = process.argv.slice(2);
const base = publicUrl.replace(/\/+$/, '');
const config = JSON.parse(readFileSync(configPath, 'utf8'));
const { fileMetadata } = JSON.parse(readFileSync(join(dist, 'metadata.json'), 'utf8'));

const CONTENT_TYPES = { ttf: 'font/ttf', otf: 'font/otf', png: 'image/png', jpg: 'image/jpeg' };

const digest = (path, algorithm, encoding) =>
  createHash(algorithm).update(readFileSync(join(dist, path))).digest(encoding);

function describe(path, contentType, extension) {
  return {
    hash: digest(path, 'sha256', 'base64url'),
    key: digest(path, 'md5', 'hex'),
    contentType,
    fileExtension: extension,
    url: `${base}/${path}`,
  };
}

for (const [platform, { bundle, assets }] of Object.entries(fileMetadata)) {
  const manifest = {
    createdAt: new Date().toISOString(),
    runtimeVersion: `exposdk:${config.sdkVersion}`,
    launchAsset: describe(bundle, 'application/javascript', '.bundle'),
    assets: assets.map(({ path, ext }) =>
      describe(path, CONTENT_TYPES[ext] ?? 'application/octet-stream', `.${ext}`),
    ),
    metadata: {},
    extra: { expoClient: config, scopeKey: `@anonymous/${config.slug}` },
  };
  const id = createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
  manifest.id = id.replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');
  writeFileSync(join(dist, `manifest-${platform}.json`), JSON.stringify(manifest));
}
