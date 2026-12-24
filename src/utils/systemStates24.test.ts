import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  classifySystemError,
  getAllSystemStateDefinitions,
  getSystemStateDefinition,
  isAccountStatusSuspended,
  isVersionOlderThan,
  SungaSystemStateScreen,
  SYSTEM_STATE_CATALOG,
  SYSTEM_STATE_IDS,
  SystemStateIcon,
  SystemStateId,
} from '../systemStates';

const EXPECTED_24_SPECS: ReadonlyArray<{
  id: SystemStateId;
  number: string;
  title: string;
  message: string;
  primaryLabel: string;
}> = [
  {
    id: 'offline',
    number: '01',
    title: 'Vous êtes hors ligne',
    message: 'Vérifiez votre connexion, puis réessayez.',
    primaryLabel: 'Réessayer',
  },
  {
    id: 'not_found',
    number: '02',
    title: 'Page introuvable',
    message: 'Ce chemin ne mène nulle part.',
    primaryLabel: "Retour à l'accueil",
  },
  {
    id: 'server_error',
    number: '03',
    title: 'Un souci de notre côté',
    message: 'Nos serveurs ont trébuché. Réessayez dans un instant.',
    primaryLabel: 'Réessayer',
  },
  {
    id: 'timeout',
    number: '04',
    title: "C'est trop long",
    message: 'La réponse tarde à arriver.',
    primaryLabel: 'Réessayer',
  },
  {
    id: 'maintenance',
    number: '05',
    title: 'Petite maintenance',
    message: 'Nous améliorons SUNGA. Revenez bientôt.',
    primaryLabel: 'Actualiser',
  },
  {
    id: 'session_expired',
    number: '06',
    title: 'Session expirée',
    message: 'Reconnectez-vous pour continuer.',
    primaryLabel: 'Se connecter',
  },
  {
    id: 'access_denied',
    number: '07',
    title: 'Accès refusé',
    message: 'Ce compte ne peut pas ouvrir cette page.',
    primaryLabel: 'Retour',
  },
  {
    id: 'payment_failed',
    number: '08',
    title: 'Paiement non abouti',
    message: "Vérifiez l'état du paiement avant de réessayer.",
    primaryLabel: 'Voir le paiement',
  },
  {
    id: 'upload_interrupted',
    number: '09',
    title: 'Envoi interrompu',
    message: "Votre fichier n'est pas parti.",
    primaryLabel: 'Renvoyer',
  },
  {
    id: 'permission_required',
    number: '10',
    title: 'Autorisation requise',
    message: "Autorisez l'accès dans les réglages de votre appareil.",
    primaryLabel: "J'ai compris",
  },
  {
    id: 'update_required',
    number: '11',
    title: 'Mise à jour nécessaire',
    message: 'Installez la nouvelle version pour continuer.',
    primaryLabel: 'Mettre à jour',
  },
  {
    id: 'rate_limited',
    number: '12',
    title: 'Doucement',
    message: 'Trop d’essais. Patientez avant de recommencer.',
    primaryLabel: 'Compris',
  },
  {
    id: 'storage_full',
    number: '13',
    title: 'Mémoire pleine',
    message: "Libérez de l'espace sur votre appareil.",
    primaryLabel: 'Réessayer',
  },
  {
    id: 'unexpected_error',
    number: '14',
    title: 'Oups, un imprévu',
    message: "Quelque chose s'est mal passé.",
    primaryLabel: 'Recharger',
  },
  {
    id: 'location_unavailable',
    number: '15',
    title: 'Position introuvable',
    message: 'Activez la localisation, puis réessayez.',
    primaryLabel: 'Réessayer',
  },
  {
    id: 'camera_unavailable',
    number: '16',
    title: 'Caméra indisponible',
    message: 'Autorisez la caméra dans les réglages.',
    primaryLabel: "J'ai compris",
  },
  {
    id: 'mic_unavailable',
    number: '17',
    title: 'Micro indisponible',
    message: 'Autorisez le micro dans les réglages.',
    primaryLabel: "J'ai compris",
  },
  {
    id: 'file_too_large',
    number: '18',
    title: 'Fichier trop lourd',
    message: 'Choisissez un fichier plus petit.',
    primaryLabel: 'Choisir un autre',
  },
  {
    id: 'unsupported_format',
    number: '19',
    title: 'Format non pris en charge',
    message: 'Essayez une image JPG, PNG ou WEBP.',
    primaryLabel: 'Choisir un autre',
  },
  {
    id: 'invalid_credentials',
    number: '20',
    title: 'Identifiants incorrects',
    message: 'Vérifiez votre e-mail et votre mot de passe.',
    primaryLabel: 'Réessayer',
  },
  {
    id: 'email_unverified',
    number: '21',
    title: 'E-mail non vérifié',
    message: 'Ouvrez le lien reçu dans votre boîte.',
    primaryLabel: 'Renvoyer le lien',
  },
  {
    id: 'code_expired',
    number: '22',
    title: 'Code expiré',
    message: 'Demandez un nouveau code.',
    primaryLabel: 'Nouveau code',
  },
  {
    id: 'account_suspended',
    number: '23',
    title: 'Compte suspendu',
    message: 'Contactez le service client pour en savoir plus.',
    primaryLabel: 'Nous contacter',
  },
  {
    id: 'content_unavailable',
    number: '24',
    title: 'Contenu indisponible',
    message: "Il a été retiré ou n'existe plus.",
    primaryLabel: 'Retour',
  },
];

test('catalogue contains exactly 24 unique SUNGA system state screens', () => {
  assert.equal(SYSTEM_STATE_IDS.length, 24);
  assert.equal(new Set(SYSTEM_STATE_IDS).size, 24);
  assert.equal(getAllSystemStateDefinitions().length, 24);
  assert.equal(Object.keys(SYSTEM_STATE_CATALOG).length, 24);
});

for (const spec of EXPECTED_24_SPECS) {
  test(`state ${spec.number} (${spec.id}) matches exact copy, renders SVG icon and CTA button`, () => {
    const def = getSystemStateDefinition(spec.id);
    assert.equal(def.number, spec.number);
    assert.equal(def.title, spec.title);
    assert.equal(def.message, spec.message);
    assert.equal(def.primaryLabel, spec.primaryLabel);

    const iconHtml = renderToStaticMarkup(
      React.createElement(SystemStateIcon, { id: spec.id }),
    );
    assert.match(iconHtml, /<svg/);
    assert.match(iconHtml, /#E86A00/);

    const screenHtml = renderToStaticMarkup(
      React.createElement(SungaSystemStateScreen, {
        stateId: spec.id,
        variant: 'inline',
      }),
    );
    assert.match(screenHtml, new RegExp(`data-system-state-id="${spec.id}"`));
    assert.match(screenHtml, new RegExp(`data-system-state-number="${spec.number}"`));
    assert.ok(screenHtml.includes(spec.title.replace(/'/g, '&#x27;')));
    assert.ok(screenHtml.includes(spec.primaryLabel.replace(/'/g, '&#x27;')));
    // Fidélité vidéo : texte du bouton en noir #151515 sur dégradé orange chaud
    assert.match(screenHtml, /text-\[#151515\]/);
    assert.match(screenHtml, /linear-gradient\(90deg, #FFB547/);
  });
}

test('payment_failed strictly forbids auto-retry', () => {
  const def = getSystemStateDefinition('payment_failed');
  assert.equal(def.allowAutoRetry, false);
  assert.equal(def.recoveryStrategy, 'view_payment_status');
  const html = renderToStaticMarkup(
    React.createElement(SungaSystemStateScreen, {
      stateId: 'payment_failed',
      payload: { paymentRef: 'S1-2026-0042' },
    }),
  );
  assert.match(html, /S1-2026-0042/);
  assert.match(html, /Voir le paiement/);
});

test('rate_limited displays server cooldown without allowing bypass text', () => {
  const html = renderToStaticMarkup(
    React.createElement(SungaSystemStateScreen, {
      stateId: 'rate_limited',
      payload: { retryAfterSeconds: 45 },
    }),
  );
  assert.match(html, /Patientez \(45 s\)/);
  assert.match(html, /Nouvel essai possible dans 45 s/);
});

test('classifySystemError NEVER disguises Supabase schema errors (42703 / PGRST204) as network or server errors', () => {
  const colMissing = classifySystemError({
    code: '42703',
    message: 'column profiles.email does not exist',
  });
  assert.equal(colMissing.kind, 'schema_error_passthrough');

  const pgrst204 = classifySystemError({
    code: 'PGRST204',
    message: "Could not find the 'price_label' column in the schema cache",
  });
  assert.equal(pgrst204.kind, 'schema_error_passthrough');

  const relationMissing = classifySystemError({
    code: '42P01',
    message: 'relation "public.missing_table" does not exist',
  });
  assert.equal(relationMissing.kind, 'schema_error_passthrough');
});

test('classifySystemError maps all real runtime/auth/RLS/media/file/storage errors accurately', () => {
  assert.deepEqual(classifySystemError(new Error('boom'), { isOnline: false }), {
    kind: 'system_state',
    stateId: 'offline',
  });
  assert.equal(
    (classifySystemError({ status: 503, message: 'Service Unavailable' }) as { stateId: string }).stateId,
    'server_error',
  );
  assert.equal(
    (classifySystemError({ name: 'AbortError', message: 'The operation timed out' }) as { stateId: string }).stateId,
    'timeout',
  );
  assert.equal(
    (classifySystemError({ status: 401, message: 'JWT expired' }) as { stateId: string }).stateId,
    'session_expired',
  );
  assert.equal(
    (classifySystemError({ code: '42501', message: 'new row violates row-level security' }) as { stateId: string }).stateId,
    'access_denied',
  );
  assert.equal(
    (classifySystemError({ status: 429, message: 'For security purposes, you can only request this after 42 seconds.' }) as { stateId: string; retryAfterSeconds?: number }).stateId,
    'rate_limited',
  );
  assert.equal(
    (classifySystemError({ status: 429, message: 'For security purposes, you can only request this after 42 seconds.' }) as { retryAfterSeconds?: number }).retryAfterSeconds,
    42,
  );
  assert.equal(
    (classifySystemError({ name: 'QuotaExceededError', message: 'Quota exceeded' }) as { stateId: string }).stateId,
    'storage_full',
  );
  assert.equal(
    (classifySystemError({ message: 'Invalid login credentials' }, { scope: 'auth' }) as { stateId: string }).stateId,
    'invalid_credentials',
  );
  assert.equal(
    (classifySystemError({ message: 'Email not confirmed' }, { scope: 'auth' }) as { stateId: string }).stateId,
    'email_unverified',
  );
  assert.equal(
    (classifySystemError({ code: 'otp_expired', message: 'Email link is invalid or has expired' }, { scope: 'auth' }) as { stateId: string }).stateId,
    'code_expired',
  );
  assert.equal(
    (classifySystemError('Le fichier « video.mp4 » dépasse la limite de 50 Mo.', { scope: 'upload' }) as { stateId: string }).stateId,
    'file_too_large',
  );
  assert.equal(
    (classifySystemError('Type MIME non autorisé (image/svg+xml) pour « icon.svg ».', { scope: 'upload' }) as { stateId: string }).stateId,
    'unsupported_format',
  );
  assert.equal(
    (classifySystemError('Failed to fetch', { scope: 'upload' }) as { stateId: string }).stateId,
    'upload_interrupted',
  );
  assert.equal(
    (classifySystemError({ name: 'NotAllowedError', message: 'Permission denied' }, { scope: 'camera' }) as { stateId: string }).stateId,
    'camera_unavailable',
  );
  assert.equal(
    (classifySystemError({ name: 'NotAllowedError', message: 'Permission denied' }, { scope: 'mic' }) as { stateId: string }).stateId,
    'mic_unavailable',
  );
  assert.equal(
    (classifySystemError({ code: '1', message: 'Geolocation permission denied' }, { scope: 'location' }) as { stateId: string }).stateId,
    'location_unavailable',
  );
  assert.equal(
    (classifySystemError({ name: 'NotAllowedError', message: 'Permission denied' }, { scope: 'general' }) as { stateId: string }).stateId,
    'permission_required',
  );
  assert.equal(
    (classifySystemError('payment_failed', { scope: 'payment' }) as { stateId: string }).stateId,
    'payment_failed',
  );
  assert.equal(
    (classifySystemError({ code: 'PGRST116', message: 'no rows returned' }) as { stateId: string }).stateId,
    'content_unavailable',
  );
  assert.equal(
    (classifySystemError('account_suspended') as { stateId: string }).stateId,
    'account_suspended',
  );
  assert.equal(
    (classifySystemError(new Error('Something completely unknown')) as { stateId: string }).stateId,
    'unexpected_error',
  );
});

test('isAccountStatusSuspended and isVersionOlderThan helpers work accurately', () => {
  assert.equal(isAccountStatusSuspended('suspended'), true);
  assert.equal(isAccountStatusSuspended('disabled'), true);
  assert.equal(isAccountStatusSuspended('active'), false);
  assert.equal(isAccountStatusSuspended('pending'), false);

  assert.equal(isVersionOlderThan('1.0.0', '1.2.0'), true);
  assert.equal(isVersionOlderThan('1.2.0', '1.2.0'), false);
  assert.equal(isVersionOlderThan('2.0.0', '1.9.9'), false);
});
