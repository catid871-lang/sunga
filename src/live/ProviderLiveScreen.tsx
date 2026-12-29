import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Info,
  Loader2,
  Lock,
  Radio,
  Trash2,
  Users,
  VideoOff,
} from 'lucide-react';
import {
  createProviderLiveSession,
  deleteProviderLiveSession,
  fetchProviderOwnLiveSessions,
  fetchPublicLiveSessions,
  isExternalStreamingConfigured,
  MAX_LIVE_DESCRIPTION_LENGTH,
  MAX_LIVE_TITLE_LENGTH,
  updateProviderLiveSession,
} from './liveService';
import {
  LiveSessionStatus,
  LiveVisibility,
  ProviderLiveSession,
} from './liveTypes';

export interface ProviderLiveScreenProps {
  currentUserId?: string | null;
  accountType: 'provider' | 'client' | 'visitor';
  providerName?: string;
  initialTab?: 'public' | 'mine' | 'prepare';
  onBack: () => void;
}

const STATUS_LABELS: Record<LiveSessionStatus, { label: string; className: string }> = {
  draft: {
    label: 'Brouillon',
    className: 'bg-[#F0F0F0] text-[#4A4A4A] dark:bg-[#262626] dark:text-[#D4D4D4]',
  },
  scheduled: {
    label: 'Programmé',
    className: 'bg-[#FFF4EB] text-[#C75A00] dark:bg-[#2B1F14] dark:text-[#FFB36B]',
  },
  waiting: {
    label: 'Salle d’attente',
    className: 'bg-[#EEF4FF] text-[#1D4ED8] dark:bg-[#192338] dark:text-[#93C5FD]',
  },
  live: {
    label: 'En direct',
    className: 'bg-[#FF7A00] text-[#FFFFFF]',
  },
  ended: {
    label: 'Terminé',
    className: 'bg-[#F0F0F0] text-[#555555] dark:bg-[#262626] dark:text-[#A3A3A3]',
  },
  cancelled: {
    label: 'Annulé',
    className: 'bg-[#FCEBEC] text-[#842029] dark:bg-[#2D1A1C] dark:text-[#FCA5A5]',
  },
};

const VISIBILITY_OPTIONS: ReadonlyArray<{
  value: LiveVisibility;
  label: string;
  description: string;
  Icon: typeof Globe;
}> = [
  {
    value: 'public',
    label: 'Public',
    description: 'Visible dans la liste des lives SUNGA.',
    Icon: Globe,
  },
  {
    value: 'followers',
    label: 'Abonnés',
    description: 'Réservé aux clients qui suivent votre profil.',
    Icon: Users,
  },
  {
    value: 'private',
    label: 'Privé',
    description: 'Visible uniquement par vous en préparation.',
    Icon: Lock,
  },
];

type LiveTab = 'public' | 'mine' | 'prepare';

export const ProviderLiveScreen: React.FC<ProviderLiveScreenProps> = ({
  currentUserId,
  accountType,
  providerName,
  initialTab,
  onBack,
}) => {
  const canCreate = accountType === 'provider' && Boolean(currentUserId);
  const streamingConfigured = isExternalStreamingConfigured();

  const [activeTab, setActiveTab] = useState<LiveTab>(
    canCreate ? (initialTab ?? 'mine') : 'public',
  );
  const [publicSessions, setPublicSessions] = useState<ProviderLiveSession[]>([]);
  const [ownSessions, setOwnSessions] = useState<ProviderLiveSession[]>([]);
  const [activeSession, setActiveSession] = useState<ProviderLiveSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Formulaire de préparation
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<LiveVisibility>('public');
  const [initialStatus, setInitialStatus] = useState<'draft' | 'scheduled'>('draft');
  const [scheduledFor, setScheduledFor] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const pubRes = await fetchPublicLiveSessions();
    if (pubRes.tableMissing) {
      setTableMissing(true);
      setPublicSessions([]);
    } else if (!pubRes.success) {
      setError(pubRes.error || 'Impossible de charger les lives publics.');
      setPublicSessions([]);
    } else {
      setTableMissing(false);
      setPublicSessions(pubRes.data ?? []);
    }

    if (canCreate && currentUserId) {
      const ownRes = await fetchProviderOwnLiveSessions(currentUserId);
      if (ownRes.tableMissing) {
        setTableMissing(true);
        setOwnSessions([]);
      } else if (ownRes.success) {
        setOwnSessions(ownRes.data ?? []);
      }
    }
    setIsLoading(false);
  }, [canCreate, currentUserId]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate || isSubmitting) return;
    setFormError(null);
    setIsSubmitting(true);

    const res = await createProviderLiveSession({
      accountType,
      input: {
        title,
        description,
        visibility,
        status: initialStatus,
        scheduledFor:
          initialStatus === 'scheduled' && scheduledFor
            ? new Date(scheduledFor).toISOString()
            : null,
      },
    });
    setIsSubmitting(false);

    if (!res.success || !res.data) {
      setFormError(res.error || 'Impossible d’enregistrer cette session Live.');
      if (res.tableMissing) setTableMissing(true);
      return;
    }

    setOwnSessions((prev) => [res.data!, ...prev]);
    if (res.data.visibility === 'public' && res.data.status !== 'draft') {
      setPublicSessions((prev) => [res.data!, ...prev]);
    }
    setTitle('');
    setDescription('');
    setScheduledFor('');
    setActiveSession(res.data);
    setActiveTab('mine');
    setToast('Session Live enregistrée.');
  };

  const handleTransitionStatus = async (
    session: ProviderLiveSession,
    nextStatus: LiveSessionStatus,
  ) => {
    setError(null);
    const res = await updateProviderLiveSession({
      sessionId: session.id,
      currentSession: session,
      patch: { status: nextStatus },
    });
    if (!res.success || !res.data) {
      setError(res.error || 'Impossible de mettre à jour le statut du Live.');
      return;
    }
    const updated = res.data;
    setOwnSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setPublicSessions((prev) => {
      const filtered = prev.filter((s) => s.id !== updated.id);
      if (
        updated.visibility === 'public' &&
        (updated.status === 'live' || updated.status === 'waiting' || updated.status === 'scheduled')
      ) {
        return [updated, ...filtered];
      }
      return filtered;
    });
    setActiveSession(updated);
    setToast(`Statut mis à jour : ${STATUS_LABELS[updated.status].label}.`);
  };

  const handleDelete = async (session: ProviderLiveSession) => {
    setError(null);
    const res = await deleteProviderLiveSession({
      sessionId: session.id,
      ownerProviderId: session.providerId,
    });
    if (!res.success) {
      setError(res.error || 'Impossible de supprimer cette session.');
      return;
    }
    setOwnSessions((prev) => prev.filter((s) => s.id !== session.id));
    setPublicSessions((prev) => prev.filter((s) => s.id !== session.id));
    if (activeSession?.id === session.id) setActiveSession(null);
    setToast('Session supprimée.');
  };

  // Vue détaillée : salle d'attente / état en direct / fin de live
  if (activeSession) {
    const isOwner = Boolean(currentUserId && activeSession.providerId === currentUserId);
    const badge = STATUS_LABELS[activeSession.status];
    return (
      <div className="fixed inset-0 z-[95] flex flex-col bg-[#151515] font-['Manrope',sans-serif] text-[#FFFFFF]">
        <header className="flex items-center justify-between border-b border-[#FFFFFF]/10 px-4 py-3 pt-[max(12px,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={() => setActiveSession(null)}
            aria-label="Retour aux lives"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#FFFFFF]/10 text-[#FFFFFF] hover:bg-[#FFFFFF]/20"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.75rem] font-extrabold ${badge.className}`}
          >
            {activeSession.status === 'live' ? (
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            ) : null}
            <span>{badge.label}</span>
          </span>
          <div className="w-10" aria-hidden="true" />
        </header>

        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[#FFFFFF]/8 text-[#FF7A00]">
            {activeSession.status === 'ended' ? (
              <CheckCircle2 className="h-10 w-10" aria-hidden="true" />
            ) : (
              <VideoOff className="h-10 w-10" aria-hidden="true" />
            )}
          </div>

          <div className="space-y-2">
            <h1 className="text-[1.25rem] font-extrabold leading-tight text-[#FFFFFF]">
              {activeSession.title}
            </h1>
            {activeSession.description ? (
              <p className="text-[0.875rem] leading-relaxed text-[#D4D4D4]">
                {activeSession.description}
              </p>
            ) : null}
            {activeSession.scheduledFor ? (
              <p className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-[#FFB36B]">
                <Calendar className="h-4 w-4" aria-hidden="true" />
                <span>
                  {new Date(activeSession.scheduledFor).toLocaleString('fr-FR', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              </p>
            ) : null}
          </div>

          <div className="w-full rounded-2xl border border-[#FFFFFF]/12 bg-[#1F1F1F] p-4 text-left text-[0.8125rem] leading-relaxed text-[#E5E5E5]">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
              <p>
                {activeSession.status === 'ended'
                  ? 'Cette session Live est terminée. Aucune rediffusion vidéo n’est générée tant que le fournisseur de streaming externe n’est pas connecté.'
                  : streamingConfigured
                    ? 'Le fournisseur vidéo est connecté. Utilisez vos commandes ci-dessous pour gérer la diffusion.'
                    : 'Diffusion vidéo en attente d’un fournisseur de streaming externe (LiveKit, Mux, Agora ou Cloudflare Stream). Aucun flux vidéo ni jeton simulé n’est affiché.'}
              </p>
            </div>
          </div>

          {error ? (
            <p role="alert" className="text-[0.8125rem] font-semibold text-[#FFB36B]">
              {error}
            </p>
          ) : null}

          {isOwner ? (
            <div className="flex w-full flex-col gap-2.5">
              {(activeSession.status === 'draft' || activeSession.status === 'scheduled') ? (
                <button
                  type="button"
                  onClick={() => void handleTransitionStatus(activeSession, 'waiting')}
                  className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#FF7A00] px-4 text-[0.9375rem] font-extrabold text-[#FFFFFF]"
                >
                  Ouvrir la salle d’attente
                </button>
              ) : null}
              {activeSession.status === 'waiting' ? (
                <button
                  type="button"
                  onClick={() => void handleTransitionStatus(activeSession, 'live')}
                  className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#FF7A00] px-4 text-[0.9375rem] font-extrabold text-[#FFFFFF]"
                >
                  Passer en direct
                </button>
              ) : null}
              {(activeSession.status === 'waiting' || activeSession.status === 'live') ? (
                <button
                  type="button"
                  onClick={() => void handleTransitionStatus(activeSession, 'ended')}
                  className="min-h-[48px] w-full cursor-pointer rounded-xl border border-[#FFFFFF]/25 bg-transparent px-4 text-[0.875rem] font-bold text-[#FFFFFF]"
                >
                  Terminer le Live
                </button>
              ) : null}
            </div>
          ) : null}
        </main>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[95] flex flex-col bg-[#FFFFFF] font-['Manrope',sans-serif] text-[#151515] dark:bg-[#151515] dark:text-[#FFFFFF]">
      {/* En-tête */}
      <header className="flex items-center justify-between gap-3 border-b border-[#EAEAEA] px-4 py-3 pt-[max(12px,env(safe-area-inset-top))] dark:border-[#262626]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#F4F4F4] text-[#151515] dark:bg-[#242424] dark:text-[#FFFFFF]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div>
            <h1 className="flex items-center gap-1.5 text-[1.0625rem] font-extrabold leading-tight">
              <Radio className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
              <span>SUNGA Live</span>
            </h1>
            <p className="text-[0.75rem] text-[#666666] dark:text-[#A3A3A3]">
              {canCreate
                ? providerName || 'Préparation et gestion de vos directs'
                : 'Sessions en direct des prestataires SUNGA'}
            </p>
          </div>
        </div>
      </header>

      {/* Onglets */}
      <div className="flex gap-2 overflow-x-auto border-b border-[#EAEAEA] px-4 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-[#262626]">
        {canCreate ? (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('mine')}
              className={`min-h-[38px] shrink-0 whitespace-nowrap cursor-pointer rounded-full px-3.5 text-[0.8125rem] font-bold transition-colors ${
                activeTab === 'mine'
                  ? 'bg-[#151515] text-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#151515]'
                  : 'bg-[#F3F3F3] text-[#4A4A4A] dark:bg-[#242424] dark:text-[#D4D4D4]'
              }`}
            >
              Mes lives
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('prepare')}
              className={`min-h-[38px] shrink-0 whitespace-nowrap cursor-pointer rounded-full px-3.5 text-[0.8125rem] font-bold transition-colors ${
                activeTab === 'prepare'
                  ? 'bg-[#FF7A00] text-[#FFFFFF]'
                  : 'bg-[#FFF4EB] text-[#C75A00] dark:bg-[#2B1F14] dark:text-[#FFB36B]'
              }`}
            >
              Préparer un Live
            </button>
          </>
        ) : null}
        <button
          type="button"
          onClick={() => setActiveTab('public')}
          className={`min-h-[38px] shrink-0 whitespace-nowrap cursor-pointer rounded-full px-3.5 text-[0.8125rem] font-bold transition-colors ${
            activeTab === 'public'
              ? 'bg-[#151515] text-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#151515]'
              : 'bg-[#F3F3F3] text-[#4A4A4A] dark:bg-[#242424] dark:text-[#D4D4D4]'
          }`}
        >
          Lives publics
        </button>
      </div>

      {/* Contenu */}
      <main className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 py-5 pb-10">
        {!streamingConfigured ? (
          <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[#F2D5B8] bg-[#FFF8F1] px-4 py-3 text-[0.8125rem] text-[#5C3A1B] dark:border-[#4A3320] dark:bg-[#241B14] dark:text-[#F3D2B3]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <p>
              Mode préparation : l’interface et les sessions sont prêtes, mais la diffusion vidéo
              en direct nécessite l’intégration d’un fournisseur de streaming externe (LiveKit, Mux,
              Agora…). Aucun flux simulé n’est affiché.
            </p>
          </div>
        ) : null}

        {tableMissing ? (
          <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[#E5E5E5] bg-[#F8F8F8] px-4 py-3 text-[0.8125rem] text-[#4A4A4A] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#D4D4D4]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <p>
              La table <strong>provider_live_sessions</strong> n’est pas encore active sur le
              projet Supabase distant. Les actions seront automatiquement opérationnelles dès son
              déploiement.
            </p>
          </div>
        ) : null}

        {toast ? (
          <div
            role="status"
            className="mb-4 flex items-center justify-between rounded-xl bg-[#151515] px-4 py-2.5 text-[0.8125rem] font-semibold text-[#FFFFFF] dark:bg-[#2A2A2A]"
          >
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="cursor-pointer font-bold text-[#FF7A00]"
            >
              OK
            </button>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-[#F1B8BE] bg-[#FCEBEC] px-4 py-3 text-[0.8125rem] font-medium text-[#842029]"
          >
            {error}
          </div>
        ) : null}

        {activeTab === 'prepare' && canCreate ? (
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="live-title"
                className="block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
              >
                Titre du Live
              </label>
              <input
                id="live-title"
                type="text"
                required
                maxLength={MAX_LIVE_TITLE_LENGTH}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. Installation tableau électrique à Gombe"
                className="min-h-[46px] w-full rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3.5 text-[0.9375rem] text-[#151515] focus:border-[#FF7A00] focus:outline-none dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="live-description"
                className="block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
              >
                Description
              </label>
              <textarea
                id="live-description"
                rows={3}
                maxLength={MAX_LIVE_DESCRIPTION_LENGTH}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Présentez ce que vous allez montrer ou expliquer en direct…"
                className="w-full resize-none rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] p-3.5 text-[0.9375rem] text-[#151515] focus:border-[#FF7A00] focus:outline-none dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Visibilité
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {VISIBILITY_OPTIONS.map(({ value, label, description: desc, Icon }) => {
                  const selected = visibility === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setVisibility(value)}
                      className={`flex cursor-pointer flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                        selected
                          ? 'border-[#FF7A00] bg-[#FFF4EB] dark:bg-[#2B1F14]'
                          : 'border-[#E5E5E5] bg-[#FFFFFF] dark:border-[#2E2E2E] dark:bg-[#1E1E1E]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-extrabold">
                        <Icon
                          className={`h-4 w-4 ${selected ? 'text-[#FF7A00]' : 'text-[#666666]'}`}
                          aria-hidden="true"
                        />
                        {label}
                      </span>
                      <span className="text-[0.75rem] text-[#666666] dark:text-[#A3A3A3]">
                        {desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setInitialStatus('draft')}
                className={`min-h-[44px] cursor-pointer rounded-xl border text-[0.8125rem] font-bold ${
                  initialStatus === 'draft'
                    ? 'border-[#151515] bg-[#151515] text-[#FFFFFF] dark:border-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#151515]'
                    : 'border-[#E5E5E5] text-[#4A4A4A] dark:border-[#333333] dark:text-[#D4D4D4]'
                }`}
              >
                Brouillon
              </button>
              <button
                type="button"
                onClick={() => setInitialStatus('scheduled')}
                className={`min-h-[44px] cursor-pointer rounded-xl border text-[0.8125rem] font-bold ${
                  initialStatus === 'scheduled'
                    ? 'border-[#151515] bg-[#151515] text-[#FFFFFF] dark:border-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#151515]'
                    : 'border-[#E5E5E5] text-[#4A4A4A] dark:border-[#333333] dark:text-[#D4D4D4]'
                }`}
              >
                Programmer
              </button>
            </div>

            {initialStatus === 'scheduled' ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="live-schedule"
                  className="block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
                >
                  Date et heure prévues
                </label>
                <input
                  id="live-schedule"
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3.5 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:outline-none dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
                />
              </div>
            ) : null}

            {formError ? (
              <p role="alert" className="text-[0.8125rem] font-semibold text-[#C75A00]">
                {formError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7A00] px-5 text-[0.9375rem] font-extrabold text-[#FFFFFF] disabled:opacity-60"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>
                {initialStatus === 'scheduled' ? 'Enregistrer la programmation' : 'Enregistrer le brouillon'}
              </span>
            </button>
          </form>
        ) : isLoading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-[#666666]">
            <Loader2 className="h-7 w-7 animate-spin text-[#FF7A00]" aria-hidden="true" />
            <p className="text-[0.875rem]">Chargement des sessions…</p>
          </div>
        ) : (
          <div className="space-y-3">
            {(activeTab === 'mine' ? ownSessions : publicSessions).length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] px-6 py-12 text-center dark:border-[#2A2A2A] dark:bg-[#1C1C1C]">
                <Radio className="h-9 w-9 text-[#FF7A00]" aria-hidden="true" />
                <p className="text-[0.9375rem] font-bold">
                  {activeTab === 'mine'
                    ? 'Aucune session Live préparée'
                    : 'Aucun Live public en cours ou programmé'}
                </p>
                <p className="max-w-xs text-[0.8125rem] text-[#666666] dark:text-[#A3A3A3]">
                  {activeTab === 'mine'
                    ? 'Préparez un brouillon ou programmez votre prochain direct avec vos clients.'
                    : 'Revenez plus tard pour découvrir les directs des prestataires SUNGA.'}
                </p>
              </div>
            ) : (
              (activeTab === 'mine' ? ownSessions : publicSessions).map((session) => {
                const badge = STATUS_LABELS[session.status];
                const isOwner = Boolean(currentUserId && session.providerId === currentUserId);
                return (
                  <article
                    key={session.id}
                    className="flex flex-col gap-2.5 rounded-2xl border border-[#EAEAEA] bg-[#FFFFFF] p-4 dark:border-[#2A2A2A] dark:bg-[#1B1B1B]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[0.6875rem] font-extrabold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-[0.6875rem] font-semibold uppercase tracking-wide text-[#767676]">
                            {session.visibility === 'public'
                              ? 'Public'
                              : session.visibility === 'followers'
                                ? 'Abonnés'
                                : 'Privé'}
                          </span>
                        </div>
                        <h2 className="mt-1.5 text-[0.9375rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                          {session.title}
                        </h2>
                      </div>
                      {isOwner ? (
                        <button
                          type="button"
                          onClick={() => void handleDelete(session)}
                          aria-label={`Supprimer ${session.title}`}
                          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#888888] hover:bg-[#FCEBEC] hover:text-[#B42318]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>

                    {session.description ? (
                      <p className="line-clamp-2 text-[0.8125rem] text-[#555555] dark:text-[#B5B5B5]">
                        {session.description}
                      </p>
                    ) : null}

                    {session.scheduledFor ? (
                      <p className="inline-flex items-center gap-1.5 text-[0.75rem] font-semibold text-[#C75A00] dark:text-[#FFB36B]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {new Date(session.scheduledFor).toLocaleString('fr-FR', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                      </p>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => setActiveSession(session)}
                      className="mt-1 inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center rounded-xl bg-[#F4F4F4] text-[0.8125rem] font-bold text-[#151515] hover:bg-[#FF7A00] hover:text-[#FFFFFF] dark:bg-[#262626] dark:text-[#FFFFFF] dark:hover:bg-[#FF7A00]"
                    >
                      {isOwner ? 'Gérer la session' : 'Ouvrir la salle d’attente'}
                    </button>
                  </article>
                );
              })
            )}
          </div>
        )}
      </main>
    </div>
  );
};
