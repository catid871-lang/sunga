import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DEFAULT_CONTENT_FADE_MS,
  DEFAULT_LOADER_DELAY_MS,
  resolveSungaLoaderSpec,
  SungaFadeIn,
  SungaLoadBoundary,
  SungaLoaderSvg,
} from '../components/SungaLoader';
import { WebPrimaryButton } from '../components/WebPrimaryButton';

test('SungaLoader respecte les variantes screen (28px), inline (18px) et button (18px blanc) ainsi que les délais 300ms / 150ms', () => {
  assert.equal(DEFAULT_LOADER_DELAY_MS, 300);
  assert.equal(DEFAULT_CONTENT_FADE_MS, 150);

  const screenSpec = resolveSungaLoaderSpec({ variant: 'screen' });
  assert.equal(screenSpec.size, 28);
  assert.equal(screenSpec.primaryStroke, '#F5780A');
  assert.equal(screenSpec.secondaryStroke, '#FFC98A');

  const inlineSpec = resolveSungaLoaderSpec({ variant: 'inline' });
  assert.equal(inlineSpec.size, 18);
  assert.equal(inlineSpec.primaryStroke, '#F5780A');
  assert.equal(inlineSpec.secondaryStroke, '#FFC98A');

  const buttonSpec = resolveSungaLoaderSpec({ variant: 'button' });
  assert.equal(buttonSpec.size, 18);
  assert.equal(buttonSpec.tone, 'white');
  assert.equal(buttonSpec.primaryStroke, '#FFFFFF');
});

test('SungaLoaderSvg génère le SVG exact avec arcs, rotation 0.8s et aria-label Chargement', () => {
  const html = renderToStaticMarkup(
    React.createElement(SungaLoaderSvg, {
      size: 28,
      primaryStroke: '#F5780A',
      secondaryStroke: '#FFC98A',
    }),
  );

  assert.match(html, /width="28"/);
  assert.match(html, /height="28"/);
  assert.match(html, /viewBox="0 0 28 28"/);
  assert.match(html, /stroke-width="3"/);
  assert.match(html, /stroke-linecap="round"/);
  assert.match(html, /aria-label="Chargement"/);
  assert.match(html, /M14 3a11 11 0 0 1 11 11/);
  assert.match(html, /M14 25A11 11 0 0 1 3 14/);
  assert.match(html, /#F5780A/);
  assert.match(html, /#FFC98A/);
  assert.match(html, /dur="0\.8s"/);
  assert.match(html, /repeatCount="indefinite"/);
});

test('SungaFadeIn et SungaLoadBoundary enveloppent le contenu dans le fondu de 150 ms après chargement', () => {
  const loadedHtml = renderToStaticMarkup(
    React.createElement(SungaLoadBoundary, {
      loading: false,
      mode: 'screen',
      children: React.createElement('p', null, 'Contenu prêt'),
    }),
  );
  assert.match(loadedHtml, /sunga-fade-in-150/);
  assert.match(loadedHtml, /Contenu prêt/);

  const fadeHtml = renderToStaticMarkup(
    React.createElement(SungaFadeIn, null, React.createElement('span', null, 'OK')),
  );
  assert.match(fadeHtml, /sunga-fade-in-150/);
});

test('WebPrimaryButton en chargement est immédiatement désactivé avant même l expiration du délai de 300 ms', () => {
  const btnHtml = renderToStaticMarkup(
    React.createElement(WebPrimaryButton, {
      label: 'Se connecter',
      loading: true,
      loadingLabel: 'Connexion...',
    }),
  );
  assert.match(btnHtml, /disabled=""/);
  assert.match(btnHtml, /aria-busy="true"/);
});

test('SungaSplashScreen reste intact et ne dépend pas de SungaLoader', () => {
  const splashPath = path.resolve(process.cwd(), 'src/components/SungaSplashScreen.tsx');
  const splashSource = fs.readFileSync(splashPath, 'utf-8');
  assert.equal(splashSource.includes('SungaLoader'), false);
});
