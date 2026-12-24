import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Eye,
  Film,
  Heart,
  MessageCircle,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  createProviderVideoRecord,
  deleteProviderVideo,
  fetchProviderOwnVideos,
  getSignedProviderVideoUrl,
  updateProviderVideoCaption,
  uploadProviderVideoWithProgress,
} from './videoMediaService';
import { subscribeToEngagementStats, subscribeToProviderMediaModeration } from './videoRealtime';
import { VideoCommentsSheet } from './VideoCommentsSheet';
import { ProviderMediaRecord, UploadProgressInfo } from './videoTypes';
import {
  formatCompactCount,
  getModerationStatusMeta,
  MAX_VIDEO_CAPTION_LENGTH,
  validateProviderVideoFile,
} from './videoValidation';
import { SungaLoader } from '../components/SungaLoader';
import { useSystemState } from '../systemStates';

export interface ProviderRealisationsScreenProps {
  providerId: string | null;
  providerRole: 'client' | 'provider' | 'visitor';
  providerName: string;
  providerAvatarUrl?: string | null;
  /** Prestations existantes du prestataire (option facultative d'association éditoriale dans la légende). */
  availableServices?: readonly { id: string; title: string }[];
  onBack?: () => void;
  onRequireLogin?: () => void;
}

type PublishStep = 'closed' | 'select' | 'details' | 'publishing' | 'done';

export const ProviderRealisationsScreen: React.FC<
  ProviderRealisationsScreenProps
> = ({
  providerId,
  providerRole,
  providerName,
  providerAvatarUrl,
  availableServices = [],
  onBack,
  onRequireLogin,
}) => {
  const { showState, clearState } = useSystemState();
  const [videos, setVideos] = useState<ProviderMediaRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Parcours de publication en 3 étapes
  const [step, setStep] = useState<PublishStep>('closed');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [selectedServiceTitle, setSelectedServiceTitle] = useState('');
  const [uploadProgress, setUploadProgress] = useState<UploadProgressInfo>({
    loadedBytes: 0,
    totalBytes: 0,
    percent: 0,
  });
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishedRecord, setPublishedRecord] = useState<ProviderMediaRecord | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Édition / suppression / commentaires
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCaption, setEditingCaption] = useState('');
  const [savingEditId, setSavingEditId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [commentsTarget, setCommentsTarget] = useState<ProviderMediaRecord | null>(null);

  const cleanupPreviewUrl = useCallback((url: string | null) => {
    if (url && typeof URL !== 'undefined') {
      URL.revokeObjectURL(url);
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupPreviewUrl(previewUrl);
      abortControllerRef.current?.abort();
    };
  }, [cleanupPreviewUrl, previewUrl]);

  const loadVideos = useCallback(async () => {
    if (!providerId || providerRole !== 'provider') {
      setVideos([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    const res = await fetchProviderOwnVideos(providerId);
    if (!res.success || !res.data) {
      setLoadError(res.error || 'Impossible de charger vos réalisations.');
      setVideos([]);
    } else {
      setVideos(res.data);
    }
    setIsLoading(false);
  }, [providerId, providerRole]);

  useEffect(() => {
    void loadVideos();
  }, [loadVideos]);

  // Synchronisation Realtime des statuts de modération
  useEffect(() => {
    if (!providerId || providerRole !== 'provider') return;
    return subscribeToProviderMediaModeration({
      providerId,
      onUpdate: (mediaId, isApproved, moderationStatus) => {
        setVideos((prev) =>
          prev.map((v) =>
            v.id === mediaId ? { ...v, isApproved, moderationStatus } : v,
          ),
        );
      },
    });
  }, [providerId, providerRole]);

  // Synchronisation Realtime des compteurs backend
  const mediaIdsKey = videos.map((v) => v.id).join(',');
  useEffect(() => {
    if (!mediaIdsKey) return;
    return subscribeToEngagementStats({
      mediaIds: mediaIdsKey.split(',').filter(Boolean),
      onStatsUpdate: (stats) => {
        setVideos((prev) =>
          prev.map((v) => (v.id === stats.mediaId ? { ...v, stats } : v)),
        );
      },
    });
  }, [mediaIdsKey]);

  const resetPublishFlow = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    cleanupPreviewUrl(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    setCaption('');
    setSelectedServiceTitle('');
    setPublishError(null);
    setPublishedRecord(null);
    setUploadProgress({ loadedBytes: 0, totalBytes: 0, percent: 0 });
    setStep('closed');
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const check = validateProviderVideoFile(file);
    if (!check.valid) {
      if (check.errorKind === 'file_too_large') {
        showState('file_too_large', {
          fileName: file.name,
          detail: 'Limite maximale : 100 Mo.',
          onPrimary: () => {
            clearState('file_too_large');
            fileInputRef.current?.click();
          },
          secondaryLabel: 'Fermer',
          onSecondary: () => clearState('file_too_large'),
        });
      } else if (check.errorKind === 'unsupported_format') {
        showState('unsupported_format', {
          fileName: file.name,
          detail: 'Formats acceptés : MP4 ou WebM.',
          onPrimary: () => {
            clearState('unsupported_format');
            fileInputRef.current?.click();
          },
          secondaryLabel: 'Fermer',
          onSecondary: () => clearState('unsupported_format'),
        });
      }
      setPublishError(check.error || 'Fichier vidéo invalide.');
      return;
    }

    cleanupPreviewUrl(previewUrl);
    setPublishError(null);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setStep('select');
  };

  const handlePublish = async () => {
    if (!providerId || providerRole !== 'provider') {
      setPublishError('Connectez-vous avec un compte prestataire pour publier.');
      onRequireLogin?.();
      return;
    }
    if (!selectedFile) {
      setPublishError('Sélectionnez une vidéo avant de publier.');
      return;
    }

    setStep('publishing');
    setPublishError(null);
    setUploadProgress({ loadedBytes: 0, totalBytes: selectedFile.size, percent: 0 });

    const controller = new AbortController();
    abortControllerRef.current = controller;

    // 1. Envoi réel dans le bucket privé `sunga-provider-media`
    const uploadRes = await uploadProviderVideoWithProgress({
      providerId,
      file: selectedFile,
      signal: controller.signal,
      onProgress: (info) => setUploadProgress(info),
    });

    abortControllerRef.current = null;

    if (!uploadRes.success || !uploadRes.data) {
      setStep('details');
      const errMsg = uploadRes.error || 'Envoi vidéo interrompu.';
      setPublishError(errMsg);
      if (uploadRes.isSessionError) {
        showState('session_expired', {
          onPrimary: () => {
            clearState('session_expired');
            onRequireLogin?.();
          },
        });
      } else if (uploadRes.isPermissionError) {
        showState('access_denied', {
          onPrimary: () => clearState('access_denied'),
        });
      } else if (uploadRes.errorCode === 'network_error') {
        showState('upload_interrupted', {
          fileName: selectedFile.name,
          onPrimary: () => {
            clearState('upload_interrupted');
            void handlePublish();
          },
          secondaryLabel: 'Annuler',
          onSecondary: () => clearState('upload_interrupted'),
        });
      }
      return;
    }

    // 2. Insertion métadonnées dans `public.provider_media` (statut forcé côté backend)
    const composedCaption = selectedServiceTitle
      ? `${caption.trim()}${caption.trim() ? '\n' : ''}Prestation : ${selectedServiceTitle}`
      : caption.trim();

    const recordRes = await createProviderVideoRecord({
      providerId,
      storagePath: uploadRes.data.storagePath,
      caption: composedCaption,
      title: selectedServiceTitle || composedCaption.slice(0, 80) || selectedFile.name,
    });

    if (!recordRes.success || !recordRes.data) {
      setStep('details');
      setPublishError(
        recordRes.error ||
          "La vidéo a été envoyée, mais l'enregistrement des informations a échoué.",
      );
      return;
    }

    setPublishedRecord(recordRes.data);
    setVideos((prev) => [recordRes.data!, ...prev]);
    setStep('done');
  };

  const handleSaveCaption = async (mediaId: string) => {
    if (!providerId) return;
    setSavingEditId(mediaId);
    setActionError(null);
    const res = await updateProviderVideoCaption({
      mediaId,
      providerId,
      caption: editingCaption,
    });
    setSavingEditId(null);
    if (!res.success || !res.data) {
      setActionError(res.error || 'Impossible de modifier la légende.');
      return;
    }
    setVideos((prev) =>
      prev.map((v) =>
        v.id === mediaId
          ? { ...v, caption: res.data!.caption, updatedAt: res.data!.updatedAt }
          : v,
      ),
    );
    setEditingId(null);
    setEditingCaption('');
  };

  const handleDeleteVideo = async (video: ProviderMediaRecord) => {
    if (!providerId) return;
    setDeletingId(video.id);
    setActionError(null);
    const res = await deleteProviderVideo({
      mediaId: video.id,
      providerId,
      mediaPath: video.mediaPath,
    });
    setDeletingId(null);
    setConfirmDeleteId(null);
    if (!res.success) {
      setActionError(res.error || 'Impossible de supprimer cette réalisation.');
      return;
    }
    setVideos((prev) => prev.filter((v) => v.id !== video.id));
  };

  const handleRefreshVideoUrl = async (video: ProviderMediaRecord) => {
    const signed = await getSignedProviderVideoUrl(video.mediaPath, {
      forceRefresh: true,
    });
    if (signed.signedUrl) {
      setVideos((prev) =>
        prev.map((v) =>
          v.id === video.id
            ? {
                ...v,
                signedUrl: signed.signedUrl,
                signedUrlExpiresAt: signed.expiresAt,
              }
            : v,
        ),
      );
    }
  };

  if (providerRole !== 'provider' || !providerId) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <Film className="mx-auto h-10 w-10 text-[#FF7A00]" aria-hidden="true" />
        <h1 className="mt-4 text-[1.25rem] font-bold">
          Espace réservé aux prestataires
        </h1>
        <p className="mt-2 text-[0.875rem] text-[#666664] dark:text-[#A3A3A0]">
          Connectez-vous avec un compte prestataire SUNGA pour publier vos réalisations vidéo.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* En-tête éditorial */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEAE8] dark:border-[#282826] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Retour au profil"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#EAEAE8] dark:border-[#282826] hover:border-[#FF7A00]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          <div className="min-w-0">
            <h1 className="text-[1.25rem] font-extrabold tracking-[-0.02em] text-[#151515] dark:text-[#FFFFFF]">
              MES RÉALISATIONS
            </h1>
            <p className="text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
              Partagez vos chantiers et interventions en vidéo (MP4, WebM · 100 Mo max).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setPublishError(null);
            setStep('select');
          }}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#151515] transition-colors hover:bg-[#E86E00] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Publier une réalisation</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm"
          onChange={handleFilePicked}
          className="hidden"
          aria-label="Choisir une vidéo depuis la galerie"
        />
      </header>

      {/* Tunnel de publication en 3 étapes */}
      {step !== 'closed' ? (
        <section
          aria-label="Publier une réalisation vidéo"
          className="rounded-3xl border border-[#EAEAE8] dark:border-[#282826] bg-[#FFFFFF] dark:bg-[#1C1C1A] p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#EAEAE8] dark:border-[#282826]">
            <div>
              <p className="text-[0.75rem] font-semibold text-[#FF7A00]">
                {step === 'select'
                  ? 'Étape 1 sur 3 · Sélection'
                  : step === 'details'
                    ? 'Étape 2 sur 3 · Informations'
                    : step === 'publishing'
                      ? 'Étape 3 sur 3 · Envoi sécurisé'
                      : 'Publication envoyée'}
              </p>
              <h2 className="mt-0.5 text-[1.05rem] font-bold">
                {step === 'done'
                  ? 'Votre réalisation est en attente de validation'
                  : 'Nouvelle réalisation vidéo'}
              </h2>
            </div>
            <button
              type="button"
              onClick={resetPublishFlow}
              aria-label="Fermer la publication"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#F5F5F3] dark:hover:bg-[#282826]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {publishError ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-[#F1B8BE] bg-[#FCEBEC] px-3.5 py-2.5 text-[0.8125rem] text-[#842029]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{publishError}</span>
            </div>
          ) : null}

          {step === 'select' ? (
            <div className="mt-5 space-y-4">
              {previewUrl && selectedFile ? (
                <>
                  <div className="overflow-hidden rounded-2xl bg-[#151515]">
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="max-h-[360px] w-full object-contain"
                    />
                  </div>
                  <p className="text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0] tabular-nums">
                    {selectedFile.name} · {(selectedFile.size / (1024 * 1024)).toFixed(1)} Mo
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStep('details')}
                      className="min-h-[46px] flex-1 cursor-pointer rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#151515]"
                    >
                      Continuer
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[46px] cursor-pointer rounded-full border border-[#EAEAE8] dark:border-[#2E2E2B] px-4 text-[0.875rem] font-semibold hover:border-[#FF7A00]"
                    >
                      Remplacer
                    </button>
                    <button
                      type="button"
                      onClick={resetPublishFlow}
                      className="min-h-[46px] cursor-pointer rounded-full px-4 text-[0.875rem] font-medium text-[#666664]"
                    >
                      Annuler
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[200px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#DADAD6] dark:border-[#343430] bg-[#FAF9F7] dark:bg-[#151515] px-6 text-center transition-colors hover:border-[#FF7A00]"
                >
                  <Upload className="h-8 w-8 text-[#FF7A00]" aria-hidden="true" />
                  <p className="mt-3 text-[0.95rem] font-bold">
                    Choisir une vidéo depuis votre galerie
                  </p>
                  <p className="mt-1 text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
                    MP4 ou WebM · Taille maximale 100 Mo
                  </p>
                </button>
              )}
            </div>
          ) : null}

          {step === 'details' && selectedFile ? (
            <div className="mt-5 space-y-4">
              {previewUrl ? (
                <div className="overflow-hidden rounded-2xl bg-[#151515]">
                  <video
                    src={previewUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="max-h-[240px] w-full object-contain"
                  />
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="sunga-video-caption"
                  className="mb-1.5 block text-[0.8125rem] font-semibold"
                >
                  Légende de la réalisation
                </label>
                <textarea
                  id="sunga-video-caption"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={MAX_VIDEO_CAPTION_LENGTH}
                  rows={3}
                  placeholder="Décrivez brièvement le travail réalisé, les matériaux ou le résultat obtenu…"
                  className="w-full rounded-2xl border border-[#EAEAE8] dark:border-[#2E2E2B] bg-[#F8F8F7] dark:bg-[#151515] px-3.5 py-2.5 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none"
                />
                <p className="mt-1 text-right text-[0.72rem] text-[#666664] tabular-nums">
                  {caption.length}/{MAX_VIDEO_CAPTION_LENGTH}
                </p>
              </div>

              {availableServices.length > 0 ? (
                <div>
                  <label
                    htmlFor="sunga-video-service"
                    className="mb-1.5 block text-[0.8125rem] font-semibold"
                  >
                    Prestation associée (facultatif)
                  </label>
                  <select
                    id="sunga-video-service"
                    value={selectedServiceTitle}
                    onChange={(e) => setSelectedServiceTitle(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[#EAEAE8] dark:border-[#2E2E2B] bg-[#F8F8F7] dark:bg-[#151515] px-3.5 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none"
                  >
                    <option value="">Aucune prestation sélectionnée</option>
                    {availableServices.map((svc) => (
                      <option key={svc.id} value={svc.title}>
                        {svc.title}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <p className="text-[0.75rem] text-[#666664] dark:text-[#A3A3A0]">
                Par sécurité, chaque vidéo est enregistrée avec le statut « En attente » avant d’être diffusée publiquement.
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handlePublish()}
                  className="min-h-[48px] flex-1 cursor-pointer rounded-full bg-[#FF7A00] px-5 text-[0.9rem] font-bold text-[#151515]"
                >
                  Publier la réalisation
                </button>
                <button
                  type="button"
                  onClick={() => setStep('select')}
                  className="min-h-[48px] cursor-pointer rounded-full border border-[#EAEAE8] dark:border-[#2E2E2B] px-4 text-[0.875rem] font-semibold"
                >
                  Retour
                </button>
              </div>
            </div>
          ) : null}

          {step === 'publishing' ? (
            <div className="mt-6 space-y-4 py-4">
              <div className="flex items-center justify-between text-[0.875rem] font-semibold tabular-nums">
                <span>Envoi de la vidéo vers SUNGA…</span>
                <span className="text-[#FF7A00]">{uploadProgress.percent}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFEFED] dark:bg-[#2A2A28]">
                <div
                  className="h-full rounded-full bg-[#FF7A00] transition-all duration-200"
                  style={{ width: `${uploadProgress.percent}%` }}
                />
              </div>
              <p className="text-[0.78rem] text-[#666664] dark:text-[#A3A3A0]">
                Vous pouvez continuer à consulter la page pendant le transfert sécurisé.
              </p>
              <button
                type="button"
                onClick={() => abortControllerRef.current?.abort()}
                className="min-h-[42px] cursor-pointer rounded-full border border-[#EAEAE8] dark:border-[#2E2E2B] px-4 text-[0.8125rem] font-semibold"
              >
                Annuler l&apos;envoi
              </button>
            </div>
          ) : null}

          {step === 'done' && publishedRecord ? (
            <div className="mt-5 space-y-4 py-2 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#FF7A00]" aria-hidden="true" />
              <p className="text-[0.9rem] text-[#4A4A46] dark:text-[#D4D4CE]">
                Votre vidéo a bien été enregistrée dans le stockage privé et soumise à modération (« {getModerationStatusMeta(publishedRecord.moderationStatus).label} »).
              </p>
              <button
                type="button"
                onClick={resetPublishFlow}
                className="min-h-[46px] w-full cursor-pointer rounded-full bg-[#151515] dark:bg-[#FFFFFF] px-5 text-[0.875rem] font-bold text-[#FFFFFF] dark:text-[#151515]"
              >
                Voir mes réalisations
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F1B8BE] bg-[#FCEBEC] px-3.5 py-2.5 text-[0.8125rem] text-[#842029]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{actionError}</span>
        </div>
      ) : null}

      {/* Liste des réalisations */}
      {isLoading ? (
        <div className="py-16">
          <SungaLoader variant="screen" />
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-[#EAEAE8] dark:border-[#282826] p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-[#FF7A00]" aria-hidden="true" />
          <p className="mt-3 text-[0.9375rem] font-bold">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadVideos()}
            className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#151515]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#DADAD6] dark:border-[#2E2E2B] px-6 py-14 text-center">
          <Film className="mx-auto h-9 w-9 text-[#FF7A00]" aria-hidden="true" />
          <h2 className="mt-3 text-[1.05rem] font-bold">
            Aucune réalisation publiée
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-[0.875rem] text-[#666664] dark:text-[#A3A3A0]">
            Montrez votre savoir-faire en vidéo pour inspirer confiance aux clients de votre commune.
          </p>
          <button
            type="button"
            onClick={() => setStep('select')}
            className="mt-5 inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#151515]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Publier ma première vidéo</span>
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {videos.map((video) => {
            const statusMeta = getModerationStatusMeta(video.moderationStatus);
            const isEditing = editingId === video.id;
            return (
              <li
                key={video.id}
                className="overflow-hidden rounded-2xl border border-[#EAEAE8] dark:border-[#282826] bg-[#FFFFFF] dark:bg-[#1C1C1A]"
              >
                <div className="relative aspect-[4/3] w-full bg-[#151515]">
                  {video.signedUrl ? (
                    <video
                      src={video.signedUrl}
                      controls
                      playsInline
                      preload="metadata"
                      onError={() => void handleRefreshVideoUrl(video)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-[#FFFFFF]/80">
                      <Film className="h-7 w-7 text-[#FF7A00]" aria-hidden="true" />
                      <p className="text-[0.8125rem]">Aperçu vidéo indisponible</p>
                      <button
                        type="button"
                        onClick={() => void handleRefreshVideoUrl(video)}
                        className="cursor-pointer rounded-full border border-[#FFFFFF]/30 px-3 py-1 text-[0.75rem] font-semibold text-[#FFFFFF]"
                      >
                        Actualiser le lien
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[0.72rem] font-bold ${statusMeta.toneClass}`}
                    >
                      {statusMeta.label}
                    </span>
                    <span className="text-[0.72rem] text-[#666664] dark:text-[#A3A3A0]">
                      {video.createdAt
                        ? new Date(video.createdAt).toLocaleDateString('fr-FR')
                        : ''}
                    </span>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        value={editingCaption}
                        onChange={(e) => setEditingCaption(e.target.value)}
                        maxLength={MAX_VIDEO_CAPTION_LENGTH}
                        rows={2}
                        className="w-full rounded-xl border border-[#DADAD6] dark:border-[#343430] bg-[#F8F8F7] dark:bg-[#151515] px-3 py-2 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[36px] cursor-pointer px-3 text-[0.8125rem] font-semibold text-[#666664]"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          disabled={savingEditId === video.id}
                          onClick={() => void handleSaveCaption(video.id)}
                          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 text-[0.8125rem] font-bold text-[#151515]"
                        >
                          {savingEditId === video.id ? (
                            <SungaLoader variant="button" />
                          ) : null}
                          <span>Enregistrer</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="line-clamp-2 text-[0.875rem] leading-snug text-[#2A2A28] dark:text-[#E5E5E1]">
                      {video.caption || video.title || 'Sans légende'}
                    </p>
                  )}

                  {/* Statistiques autoritaires backend */}
                  <div className="flex items-center gap-4 border-t border-[#EFEFED] dark:border-[#282826] pt-3 text-[0.8rem] text-[#666664] dark:text-[#A3A3A0] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCompactCount(video.stats.viewsCount)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCompactCount(video.stats.likesCount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCommentsTarget(video)}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-[#FF7A00]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCompactCount(video.stats.commentsCount)}
                    </button>

                    <div className="ml-auto flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(video.id);
                          setEditingCaption(video.caption || '');
                        }}
                        aria-label="Modifier la légende"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#F5F5F3] dark:hover:bg-[#282826]"
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === video.id}
                        onClick={() => setConfirmDeleteId(video.id)}
                        aria-label="Supprimer la réalisation"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#FCEBEC] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {confirmDeleteId === video.id ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FCEBEC] dark:bg-[#2B1416] px-3 py-2 text-[0.78rem]">
                      <span className="font-semibold text-[#842029] dark:text-[#F5A3AC]">
                        Supprimer définitivement ?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="cursor-pointer rounded-full px-2.5 py-1 font-semibold text-[#4A4A46] dark:text-[#E5E5E1]"
                        >
                          Non
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === video.id}
                          onClick={() => void handleDeleteVideo(video)}
                          className="cursor-pointer rounded-full bg-[#B91C1C] px-3 py-1 font-bold text-[#FFFFFF]"
                        >
                          {deletingId === video.id ? '…' : 'Supprimer'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <VideoCommentsSheet
        mediaId={commentsTarget?.id ?? null}
        mediaTitle={commentsTarget?.caption || commentsTarget?.title}
        currentUserId={providerId}
        currentUserName={providerName}
        currentUserAvatarUrl={providerAvatarUrl}
        onClose={() => setCommentsTarget(null)}
      />
    </div>
  );
};
