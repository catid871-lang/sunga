import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';
import { sanitizePhoneDigits } from './authValidation';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface PersonalInfoSaveInput {
  userId?: string | null;
  isVisitor?: boolean;
  firstName: string;
  middleName?: string;
  lastName: string;
  dialCode: string;
  phoneDigits: string;
  commune: string;
  quartier: string;
  preferredLanguage?: string;
}

export interface ServerSyncOutcome {
  savedLocally: boolean;
  syncedToServer: boolean;
  reason:
    | 'confirmed'
    | 'unauthenticated'
    | 'supabase_unconfigured'
    | 'validation_error'
    | 'server_error';
  feedbackMessage: string;
  error?: string;
}

export interface SupabaseProfileUpdateClient {
  from: (table: string) => {
    update: (values: Record<string, unknown>) => {
      eq: (col: string, val: string) => {
        select: (cols: string) => {
          maybeSingle: () => Promise<{
            data: { id?: string } | null;
            error: { message: string } | null;
          }>;
        };
      };
    };
  };
  auth?: {
    updateUser?: (attrs: {
      data: Record<string, unknown>;
    }) => Promise<{ error: { message: string } | null }>;
  };
}

export function buildPhoneE164(dialCode: string, phoneDigits: string): string | null {
  const digits = sanitizePhoneDigits(phoneDigits);
  if (!digits) return null;
  const cleanDial = dialCode.trim().startsWith('+')
    ? `+${sanitizePhoneDigits(dialCode)}`
    : `+${sanitizePhoneDigits(dialCode || '243')}`;
  return `${cleanDial}${digits}`;
}

export function validatePersonalInfoInput(input: {
  firstName: string;
  lastName: string;
  commune: string;
}): string | null {
  if (input.firstName.trim().length < 2) {
    return 'Saisissez votre prénom (au moins 2 caractères).';
  }
  if (input.lastName.trim().length < 2) {
    return 'Saisissez votre nom de famille (au moins 2 caractères).';
  }
  if (!input.commune.trim()) {
    return 'Sélectionnez votre commune.';
  }
  return null;
}

/**
 * Enregistre les informations personnelles du compte dans `public.profiles`
 * et ne renvoie « Enregistré » que lorsque Supabase confirme la mise à jour de la ligne.
 */
export async function saveAccountPersonalInfoToSupabase(
  input: PersonalInfoSaveInput,
  deps?: {
    isConfigured?: boolean;
    client?: SupabaseProfileUpdateClient | null;
  },
): Promise<ServerSyncOutcome> {
  const validationError = validatePersonalInfoInput(input);
  if (validationError) {
    return {
      savedLocally: false,
      syncedToServer: false,
      reason: 'validation_error',
      feedbackMessage: validationError,
      error: validationError,
    };
  }

  const trimmedFirst = input.firstName.trim();
  const trimmedMiddle = (input.middleName ?? '').trim();
  const trimmedLast = input.lastName.trim();
  const trimmedCommune = input.commune.trim();
  const trimmedQuartier = input.quartier.trim();
  const cleanDigits = sanitizePhoneDigits(input.phoneDigits);
  const phoneE164 = buildPhoneE164(input.dialCode, cleanDigits);

  const isAuthUuid = Boolean(
    !input.isVisitor && input.userId && UUID_RE.test(input.userId),
  );
  if (!isAuthUuid) {
    return {
      savedLocally: true,
      syncedToServer: false,
      reason: 'unauthenticated',
      feedbackMessage:
        'Modifié uniquement sur cet appareil (connectez-vous avec un compte SUNGA pour enregistrer sur le serveur).',
    };
  }

  const configured = deps?.isConfigured ?? isSupabaseConfigured();
  const client =
    deps?.client !== undefined
      ? deps.client
      : (getSupabaseClient() as unknown as SupabaseProfileUpdateClient | null);

  if (!configured || !client) {
    return {
      savedLocally: true,
      syncedToServer: false,
      reason: 'supabase_unconfigured',
      feedbackMessage:
        'Modifié localement uniquement (serveur Supabase indisponible).',
    };
  }

  try {
    const updatePayload: Record<string, unknown> = {
      first_name: trimmedFirst,
      last_name: trimmedLast,
      phone_e164: phoneE164,
      commune: trimmedCommune,
      neighborhood: trimmedQuartier || null,
      updated_at: new Date().toISOString(),
    };
    if (input.preferredLanguage) {
      updatePayload.preferred_language = input.preferredLanguage;
    }

    const { data, error } = await client
      .from('profiles')
      .update(updatePayload)
      .eq('id', input.userId!)
      .select('id')
      .maybeSingle();

    if (error || !data?.id) {
      const msg =
        error?.message || 'Confirmation du serveur introuvable (ligne non mise à jour).';
      return {
        savedLocally: true,
        syncedToServer: false,
        reason: 'server_error',
        feedbackMessage: `Échec de l’enregistrement serveur : ${msg}`,
        error: msg,
      };
    }

    // Best-effort metadata sync for middle_name & phone_digits on auth.users
    if (client.auth?.updateUser) {
      try {
        await client.auth.updateUser({
          data: {
            first_name: trimmedFirst,
            middle_name: trimmedMiddle || undefined,
            last_name: trimmedLast,
            commune: trimmedCommune,
            quartier: trimmedQuartier || undefined,
            phone_digits: cleanDigits || undefined,
          },
        });
      } catch {
        // Non-blocking: public.profiles was already confirmed saved on server.
      }
    }

    return {
      savedLocally: true,
      syncedToServer: true,
      reason: 'confirmed',
      feedbackMessage: 'Enregistré',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      savedLocally: true,
      syncedToServer: false,
      reason: 'server_error',
      feedbackMessage: `Échec de l’enregistrement serveur : ${msg}`,
      error: msg,
    };
  }
}

export function formatLanguageSyncFeedback(result: {
  savedLocally: boolean;
  syncedToServer: boolean;
  error?: string;
}): string {
  if (result.syncedToServer) {
    return 'Enregistré';
  }
  if (result.error && result.error !== 'non_authenticated') {
    return 'Appliqué sur cet appareil · échec de synchro serveur';
  }
  return 'Appliqué localement sur cet appareil (aucun compte serveur connecté)';
}

export const SETTINGS_BACKEND_LIMITATIONS = {
  themeServerSync: false,
  notificationsServerSync: false,
  supportTicketServerSync: false,
  problemReportServerSync: false,
} as const;
