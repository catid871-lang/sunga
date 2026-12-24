import { isValidUuid } from '../chat/chatRules';
import { SupabaseChatClientLike } from '../chat/supabaseChatAdapter';
import { AccountType } from '../utils/authValidation';
import {
  buildPersonalQrFromUuid,
  parseSungaQrPayload,
  PersonalQrIdentityResult,
  SungaQrPayloadParseResult,
} from './qrIdentity';

export interface QrResolvedProfile {
  userId: string;
  qrCodeUuid: string;
  firstName: string;
  lastName: string;
  fullName: string;
  initials: string;
  accountType: AccountType;
  isBlocked: boolean;
  canMessage: boolean;
  blockReason?: string;
}

export type QrLookupStatus =
  | 'found'
  | 'invalid_qr'
  | 'self_scan'
  | 'blocked'
  | 'not_found'
  | 'unauthenticated'
  | 'not_configured'
  | 'error';

export interface QrLookupResult {
  status: QrLookupStatus;
  parsed?: SungaQrPayloadParseResult;
  profile?: QrResolvedProfile;
  error?: string;
}

interface ResolveUserQrCodeRow {
  user_id?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  account_type?: string | null;
  is_blocked?: boolean | null;
  can_message?: boolean | null;
  block_reason?: string | null;
}

function buildInitials(firstName: string, lastName: string): string {
  const f = firstName.trim().charAt(0);
  const l = lastName.trim().charAt(0);
  return `${f}${l}`.toUpperCase() || 'SG';
}

function isRpcMissingError(err: { message?: string; code?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = (err.code ?? '').toUpperCase();
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

function isAuthError(err: { message?: string; code?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = (err.code ?? '').toUpperCase();
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === 'PGRST301' ||
    code === 'PGRST303' ||
    code === '401' ||
    msg.includes('jwt') ||
    msg.includes('not authenticated') ||
    msg.includes('unauthenticated') ||
    msg.includes('token expired')
  );
}

function extractQrUuidFromRpcData(data: unknown): string | null {
  const raw = Array.isArray(data) ? data[0] : data;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return isValidUuid(trimmed) ? trimmed.toLowerCase() : null;
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const candidate =
      obj.get_my_qr_code ?? obj.qr_code ?? obj.qr_code_id ?? obj.code ?? obj.id;
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      return isValidUuid(trimmed) ? trimmed.toLowerCase() : null;
    }
  }
  return null;
}

/**
 * Récupère l'UUID QR code personnel via la RPC Supabase `get_my_qr_code()`
 * et génère l'identité QR prête au rendu. Ne fabrique jamais de QR code fictif.
 */
export async function fetchMyQrCodeWithClient(params: {
  client: SupabaseChatClientLike | null;
  currentUserId?: string | null;
  isVisitor?: boolean;
}): Promise<PersonalQrIdentityResult> {
  if (params.isVisitor) {
    return {
      ok: false,
      reason: 'visitor',
      error: 'Connectez-vous à un compte SUNGA pour obtenir votre QR code personnel.',
    };
  }

  const me = (params.currentUserId ?? '').trim();
  if (!me || !isValidUuid(me)) {
    return {
      ok: false,
      reason: 'unauthenticated',
      error: 'Connectez-vous avec votre compte SUNGA pour générer votre QR code personnel.',
    };
  }

  if (!params.client) {
    return {
      ok: false,
      reason: 'not_configured',
      error: 'Connexion Supabase non configurée. Impossible de générer votre QR code personnel.',
    };
  }

  try {
    const sessionRes = await params.client.auth.getSession();
    const sessionUid = sessionRes.data.session?.user?.id ?? '';
    if (sessionRes.error || !sessionUid) {
      return {
        ok: false,
        reason: 'unauthenticated',
        error: 'Session expirée. Reconnectez-vous pour afficher votre QR code SUNGA.',
      };
    }
    if (sessionUid.toLowerCase() !== me.toLowerCase()) {
      return {
        ok: false,
        reason: 'error',
        error: 'Session utilisateur incohérente avec le profil actif.',
      };
    }
  } catch {
    return {
      ok: false,
      reason: 'error',
      error: 'Impossible de vérifier votre session Supabase.',
    };
  }

  try {
    const rpcRes = await params.client.rpc('get_my_qr_code');
    if (rpcRes.error) {
      if (isRpcMissingError(rpcRes.error)) {
        return {
          ok: false,
          reason: 'rpc_unavailable',
          error: 'Service QR personnel indisponible sur le serveur Supabase (get_my_qr_code).',
        };
      }
      if (isAuthError(rpcRes.error)) {
        return {
          ok: false,
          reason: 'unauthenticated',
          error: 'Session expirée. Reconnectez-vous pour afficher votre QR code.',
        };
      }
      if (
        rpcRes.error.code === '42501' ||
        rpcRes.error.message.toLowerCase().includes('permission denied')
      ) {
        return {
          ok: false,
          reason: 'permission_denied',
          error: 'Accès refusé lors de la récupération de votre QR code personnel.',
        };
      }
      return {
        ok: false,
        reason: 'error',
        error: rpcRes.error.message || 'Impossible de récupérer votre QR code personnel.',
      };
    }

    const qrUuid = extractQrUuidFromRpcData(rpcRes.data);
    if (!qrUuid) {
      return {
        ok: false,
        reason: 'invalid_qr_uuid',
        error: 'Réponse invalide de get_my_qr_code : UUID QR manquant.',
      };
    }

    return buildPersonalQrFromUuid(qrUuid);
  } catch {
    return {
      ok: false,
      reason: 'error',
      error: 'Erreur réseau lors de la récupération de votre QR code personnel.',
    };
  }
}

/**
 * Extrait l'UUID du QR scanné puis appelle `supabase.rpc('resolve_user_qr_code', { p_qr_code })`.
 * Retourne uniquement les champs autorisés (user_id, first_name, last_name, account_type)
 * et bloque auto-scan, comptes bloqués et QR invalides.
 */
export async function resolveQrIdentityWithClient(params: {
  client: SupabaseChatClientLike | null;
  rawQrText: string;
  currentUserId?: string | null;
}): Promise<QrLookupResult> {
  const { client, rawQrText, currentUserId } = params;

  const parsed = parseSungaQrPayload(rawQrText);
  if (!parsed.valid || !parsed.qrCodeUuid) {
    return {
      status: 'invalid_qr',
      parsed,
      error: parsed.error || 'QR code invalide.',
    };
  }

  const me = (currentUserId ?? '').trim();
  if (!me || !isValidUuid(me)) {
    return {
      status: 'unauthenticated',
      parsed,
      error: 'Connectez-vous à votre compte SUNGA pour identifier ce profil et lui écrire.',
    };
  }

  if (!client) {
    return {
      status: 'not_configured',
      parsed,
      error: 'Connexion Supabase non configurée. Impossible de vérifier ce QR code.',
    };
  }

  let sessionUid = '';
  try {
    const sessionRes = await client.auth.getSession();
    sessionUid = sessionRes.data.session?.user?.id ?? '';
    if (sessionRes.error || !sessionUid) {
      return {
        status: 'unauthenticated',
        parsed,
        error: 'Session expirée. Reconnectez-vous pour scanner et contacter un membre SUNGA.',
      };
    }
    if (sessionUid.toLowerCase() !== me.toLowerCase()) {
      return {
        status: 'error',
        parsed,
        error: 'Session utilisateur incohérente avec le profil actif.',
      };
    }
  } catch {
    return {
      status: 'error',
      parsed,
      error: 'Impossible de vérifier votre session Supabase.',
    };
  }

  try {
    const rpcRes = await client.rpc('resolve_user_qr_code', {
      p_qr_code: parsed.qrCodeUuid,
    });

    if (rpcRes.error) {
      const lowerMsg = (rpcRes.error.message ?? '').toLowerCase();
      if (isAuthError(rpcRes.error)) {
        return {
          status: 'unauthenticated',
          parsed,
          error: 'Session expirée. Reconnectez-vous pour scanner un QR code.',
        };
      }
      if (
        lowerMsg.includes('soi-même') ||
        lowerMsg.includes('soi-meme') ||
        lowerMsg.includes('yourself') ||
        lowerMsg.includes('your own') ||
        lowerMsg.includes('own qr') ||
        lowerMsg.includes('self') ||
        lowerMsg.includes('propre qr')
      ) {
        return {
          status: 'self_scan',
          parsed,
          error:
            'C’est votre propre QR code SUNGA. Vous ne pouvez pas démarrer une conversation avec vous-même.',
        };
      }
      if (
        lowerMsg.includes('blocked') ||
        lowerMsg.includes('bloqué') ||
        lowerMsg.includes('bloque') ||
        lowerMsg.includes('interdit')
      ) {
        return {
          status: 'blocked',
          parsed,
          error: 'Les échanges avec ce compte sont restreints ou bloqués.',
        };
      }
      if (
        rpcRes.error.code === 'PGRST116' ||
        lowerMsg.includes('not found') ||
        lowerMsg.includes('introuvable') ||
        lowerMsg.includes('inactive') ||
        lowerMsg.includes('disabled')
      ) {
        return {
          status: 'not_found',
          parsed,
          error: 'Aucun compte SUNGA actif ne correspond à ce QR code.',
        };
      }
      if (
        rpcRes.error.code === '42501' ||
        lowerMsg.includes('permission denied') ||
        lowerMsg.includes('unauthorized')
      ) {
        return {
          status: 'blocked',
          parsed,
          error: 'Accès refusé à ce profil par les règles de sécurité SUNGA.',
        };
      }
      return {
        status: 'error',
        parsed,
        error: rpcRes.error.message || 'Erreur lors de la vérification du QR code.',
      };
    }

    const row = Array.isArray(rpcRes.data)
      ? (rpcRes.data[0] as ResolveUserQrCodeRow | undefined)
      : (rpcRes.data as ResolveUserQrCodeRow | null);

    if (!row || !row.user_id || !isValidUuid(row.user_id.trim())) {
      return {
        status: 'not_found',
        parsed,
        error: 'Aucun compte SUNGA actif ne correspond à ce QR code.',
      };
    }

    const resolvedUserId = row.user_id.trim();
    if (resolvedUserId.toLowerCase() === sessionUid.toLowerCase()) {
      return {
        status: 'self_scan',
        parsed,
        error:
          'C’est votre propre QR code SUNGA. Vous ne pouvez pas démarrer une conversation avec vous-même.',
      };
    }

    const firstName = (row.first_name ?? '').trim();
    const lastName = (row.last_name ?? '').trim();
    const fullName = [firstName, lastName].filter(Boolean).join(' ') || 'Utilisateur SUNGA';
    const accountType: AccountType = row.account_type === 'provider' ? 'provider' : 'client';
    const isBlocked = Boolean(row.is_blocked);
    const canMessage = !isBlocked && row.can_message !== false;
    const blockReason = row.block_reason?.trim() || undefined;

    const resolvedProfile: QrResolvedProfile = {
      userId: resolvedUserId,
      qrCodeUuid: parsed.qrCodeUuid,
      firstName,
      lastName,
      fullName,
      initials: buildInitials(firstName, lastName),
      accountType,
      isBlocked,
      canMessage,
      ...(blockReason ? { blockReason } : {}),
    };

    if (isBlocked || !canMessage) {
      return {
        status: 'blocked',
        parsed,
        profile: resolvedProfile,
        error:
          blockReason ||
          'Les échanges avec ce compte sont restreints par les contrôles de blocage.',
      };
    }

    return {
      status: 'found',
      parsed,
      profile: resolvedProfile,
    };
  } catch {
    return {
      status: 'error',
      parsed,
      error: 'Erreur réseau lors de la résolution du QR code SUNGA.',
    };
  }
}
