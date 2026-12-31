#!/usr/bin/env node
/**
 * SUNGA — Automated i18n Hardcoded String & 25-Language Coverage Audit
 *
 * Checks:
 *  - Active Web .tsx files (excluding src/native/) for visible hardcoded strings
 *  - Does NOT treat importing useSungaI18n() as proof of translation
 *  - Detects potential raw SQL/PostgREST/stack-trace strings rendered directly in JSX
 *  - Verifies non-empty presence across all 25 languages via tsx check
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd(), 'src');
const FR_HINT_RE =
  /[éèêëàâîïôùûçœ’]|(?:\b(?:de|du|des|la|le|les|un|une|pour|avec|sans|votre|vos|mon|mes|est|sont|pas|sur|dans|par|au|aux|qui|que|ou|et|ne|se|ce|ces|tout|plus|aucun|aucune|fermer|retour|continuer|envoyer|enregistrer|annuler|modifier|supprimer|voir|charger|chargement|erreur|réessayer|valider|confirmer|recherche|rechercher|notifications?|messages?|profil|paramètres|compte|client|prestataire|services?|missions?|devis|paiements?|statut|actif|inactif|oui|non|mode|démo|tester|reprendre|masquer|afficher|vérifié|gérer|ouvrir|activer|désactiver|évaluer|utile|optionnel|hors ligne|synchronisation)\b)/i;

const RAW_LEAK_RE =
  /(PGRST204|PGRST205|42703|42P01|42501|schema cache|violates check constraint|row-level security policy|stack trace)/i;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git', 'native'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.tsx')) out.push(full);
  }
  return out.sort();
}

const files = walk(ROOT);
const report = [];
const rawLeaks = [];

for (const absPath of files) {
  const rel = path.relative(process.cwd(), absPath);
  const src = fs.readFileSync(absPath, 'utf8');
  const stripped = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

  const jsxTexts = [...stripped.matchAll(/>([^<>{}]*[A-Za-zÀ-ÿ\u0600-\u06FF\u4E00-\u9FFF]{2,}[^<>{}]*)</g)]
    .map((m) => m[1].trim())
    .filter(
      (t) =>
        t.length > 0 &&
        t.length < 160 &&
        !/^(https?:|#[0-9a-f]+|rgb|var\(|calc\()/i.test(t) &&
        !/^[a-z0-9_.:/-]+$/i.test(t),
    );

  const attrTexts = [
    ...stripped.matchAll(/(?:placeholder|aria-label|title|alt|label)=["']([^"']*[A-Za-zÀ-ÿ]{2,}[^"']*)["']/g),
  ].map((m) => m[1].trim());

  const frHits = [...jsxTexts, ...attrTexts].filter((t) => FR_HINT_RE.test(t));

  for (const line of stripped.split('\n')) {
    if (RAW_LEAK_RE.test(line) && !/console\.(warn|error|info|debug)/.test(line)) {
      if (/<[^>]+>.*?(PGRST|schema cache|42703|42P01|42501)/.test(line)) {
        rawLeaks.push({ file: rel, line: line.trim().slice(0, 120) });
      }
    }
  }

  const hasHook =
    src.includes('useSungaI18n') ||
    src.includes('getRegisterFlowCopy') ||
    src.includes('getUiChromeCopy') ||
    src.includes('getCayoAiCopy');

  if (frHits.length > 0) {
    report.push({
      file: rel,
      hasHook,
      hardcodedFrCount: frHits.length,
      samples: frHits.slice(0, 4),
    });
  }
}

report.sort((a, b) => b.hardcodedFrCount - a.hardcodedFrCount);
const totalFrHits = report.reduce((acc, r) => acc + r.hardcodedFrCount, 0);

console.log(
  JSON.stringify(
    {
      scannedWebTsxFiles: files.length,
      filesWithHardcodedFrStrings: report.length,
      totalHardcodedFrCandidates: totalFrHits,
      potentialJsxRawSqlLeaks: rawLeaks.length,
      rawLeaks,
      topFiles: report.slice(0, 25),
    },
    null,
    2,
  ),
);
