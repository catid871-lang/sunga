import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildSungaEmailBrandHeaderHtml,
  buildSungaNotificationOptions,
  SUNGA_ICON_1024,
  SUNGA_ICON_192,
  SUNGA_ICON_48,
  SUNGA_ICON_512,
} from './sungaBrandAssets';
import { SungaBrandMark } from '../components/SungaBrandMark';
import { WebBrandHeader } from '../components/WebBrandHeader';

test('Les 4 fichiers officiels du logo SUNGA existent aux résolutions exactes (48, 192, 512, 1024 px)', () => {
  const specs = [
    { rel: SUNGA_ICON_48, expected: 48 },
    { rel: SUNGA_ICON_192, expected: 192 },
    { rel: SUNGA_ICON_512, expected: 512 },
    { rel: SUNGA_ICON_1024, expected: 1024 },
  ];

  for (const spec of specs) {
    const filePath = path.resolve(process.cwd(), 'public', spec.rel.replace(/^\//, ''));
    assert.equal(fs.existsSync(filePath), true, `Fichier introuvable : ${filePath}`);
    const buf = fs.readFileSync(filePath);
    assert.equal(buf.readUInt32BE(16), spec.expected, `Largeur invalide pour ${spec.rel}`);
    assert.equal(buf.readUInt32BE(20), spec.expected, `Hauteur invalide pour ${spec.rel}`);
  }
});

test('index.html et manifest.webmanifest référencent les icônes officielles sans ancien logo transparent', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.match(html, new RegExp(SUNGA_ICON_48));
  assert.match(html, new RegExp(SUNGA_ICON_192));
  assert.match(html, new RegExp(SUNGA_ICON_512));
  assert.match(html, new RegExp(SUNGA_ICON_1024));
  assert.match(html, /og:image/);
  assert.match(html, /twitter:image/);
  assert.equal(html.includes('logo-sunga-transparent'), false);

  const manifestRaw = fs.readFileSync(
    path.resolve(process.cwd(), 'public/manifest.webmanifest'),
    'utf8',
  );
  const manifest = JSON.parse(manifestRaw) as {
    icons: Array<{ src: string; sizes: string; purpose: string }>;
  };
  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('48x48'));
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  assert.ok(sizes.includes('1024x1024'));
  assert.equal(manifestRaw.includes('logo-sunga-transparent'), false);
  assert.equal(manifest.icons.every((i) => i.purpose === 'any'), true);
});

test('SungaBrandMark, WebBrandHeader, notifications et e-mails utilisent le logo officiel sans déformation', () => {
  const markMicro = renderToStaticMarkup(React.createElement(SungaBrandMark, { sizePx: 14 }));
  assert.match(markMicro, new RegExp(SUNGA_ICON_48));

  const mark32 = renderToStaticMarkup(React.createElement(SungaBrandMark, { sizePx: 32 }));
  assert.match(mark32, new RegExp(SUNGA_ICON_192));
  assert.match(mark32, /rounded-lg/);
  assert.match(mark32, /object-cover/);

  const headerHtml = renderToStaticMarkup(React.createElement(WebBrandHeader));
  assert.match(headerHtml, new RegExp(SUNGA_ICON_192));
  assert.match(headerHtml, /SUNGA/);
  assert.equal(headerHtml.includes('<svg'), false);

  const notifOpts = buildSungaNotificationOptions({ body: 'Nouveau message' });
  assert.equal(notifOpts.icon, SUNGA_ICON_192);
  assert.equal(notifOpts.badge, SUNGA_ICON_48);

  const emailHeader = buildSungaEmailBrandHeaderHtml('https://sunga.app');
  assert.match(emailHeader, new RegExp(`https://sunga\\.app${SUNGA_ICON_192}`));
  assert.match(emailHeader, /SUNGA/);
});

test('Aucune référence restante à l ancien logo transparent (hors splash screen) ni à logoRing dans src/', () => {
  const collect = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...collect(full));
      } else if (
        (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
        !entry.name.endsWith('.test.ts')
      ) {
        out.push(full);
      }
    }
    return out;
  };

  for (const file of collect(path.resolve(process.cwd(), 'src'))) {
    const content = fs.readFileSync(file, 'utf8');
    const isSplash = file.endsWith(path.join('components', 'SungaSplashScreen.tsx'));
    if (!isSplash) {
      assert.equal(
        content.includes('logo-sunga-transparent'),
        false,
        `Ancien logo trouvé dans ${file}`,
      );
    }
    assert.equal(
      content.includes('logoRing'),
      false,
      `Ancien logoRing trouvé dans ${file}`,
    );
  }
});
