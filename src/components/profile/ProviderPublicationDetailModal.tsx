import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eye,
  Heart,
  Loader2,
  MessageSquare,
  Pencil,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ProviderPublicationItem } from '../../services/providerProfileService';
import {
  deleteProviderVideo,
  recordUniqueMediaView,
  toggleMediaLike,
  updateProviderVideoCaption,
} from '../../video/videoMediaService';
import {
  formatCompactCount,
  getModerationStatusMeta,
} from '../../video/videoValidation';

interface ProviderPublicationDetailModalProps {
  publication: ProviderPublicationItem | null;
  providerName: string;
  isOwner: boolean;
  viewerUserId: string | null;
  onClose: () => void;
  onPublicationUpdated?: (next: ProviderPublicationItem) => void;
  onPublicationDeleted?: (mediaId: string) => void;
  onRequireLogin?: () => void;
}

export const ProviderPublicationDetailModal: React.FC<
  ProviderPublicationDetailModalProps
> = ({
  publication,
  providerName,
  isOwner,
  viewerUserId,
  onClose,
  onPublicationUpdated,
  onPublicationDeleted,
  onRequireLogin,
}) => {
  const [isMuted, setIsMuted] = useState(false);
  const [isEditingCaption, setIsEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState('');
  const [isSavingCaption, setIsSavingCaption] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isTogglingLike, setIsTogglingLike] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const viewRecordedForIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!publication) return;
    setCaptionDraft(publication.caption);
    setIsEditingCaption(false);
    setActionError(null);
  }, [publication?.id]);

  useEffect(() => {
    if (!publication) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [publication, onClose]);

  useEffect(() => {
    if (
      !publication ||
      !viewerUserId ||
      viewRecordedForIdRef.current === publication.id ||
      publication.moderationStatus !== 'approved'
    ) {
      return;
    }
    viewRecordedForIdRef.current = publication.id;
    void recordUniqueMediaView({
      mediaId: publication.id,
      userId: viewerUserId,
    }).then((res) => {
      if (res.success && typeof res.data?.viewsCount === 'number') {
        onPublicationUpdated?.({
          ...publication,
          viewsCount: res.data.viewsCount,
        });
      }
    });
  }, [publication?.id, viewerUserId]);

  if (!publication) return null;

  const modMeta = getModerationStatusMeta(publication.moderationStatus);

  const handleToggleLike = async () => {
    if (!viewerUserId) {
      if (onRequireLogin) {
        onRequireLogin();
      } else {
        setActionError('Connectez-vous à votre compte SUNGA pour aimer cette publication.');
      }
      return;
    }
    if (isTogglingLike) return;
    setIsTogglingLike(true);
    setActionError(null);

    const prevLiked = publication.likedByViewer;
    const prevCount = publication.likesCount;
    const optimisticCount = prevLiked
      ? Math.max(0, prevCount - 1)
      : prevCount + 1;

    onPublicationUpdated?.({
      ...publication,
      likedByViewer: !prevLiked,
      likesCount: optimisticCount,
    });

    try {
      const res = await toggleMediaLike({
        mediaId: publication.id,
        userId: viewerUserId,
        currentlyLiked: prevLiked,
      });
      if (!res.success || !res.data) {
        onPublicationUpdated?.({
          ...publication,
          likedByViewer: prevLiked,
          likesCount: prevCount,
        });
        setActionError(res.error || 'Impossible de mettre à jour votre mention J’aime.');
        return;
      }
      onPublicationUpdated?.({
        ...publication,
        likedByViewer: res.data.liked,
        likesCount: res.data.stats?.likesCount ?? optimisticCount,
      });
    } catch {
      onPublicationUpdated?.({
        ...publication,
        likedByViewer: prevLiked,
        likesCount: prevCount,
      });
      setActionError('Connexion interrompue. Impossible d’enregistrer votre J’aime.');
    } finally {
      setIsTogglingLike(false);
    }
  };

  const handleSaveCaption = async () => {
    if (!isOwner || isSavingCaption) return;
    setIsSavingCaption(true);
    setActionError(null);
    const res = await updateProviderVideoCaption({
      mediaId: publication.id,
      providerId: publication.providerId,
      caption: captionDraft,
    });
    setIsSavingCaption(false);
    if (!res.success || !res.data) {
      setActionError(res.error || 'Impossible de modifier la légende.');
      return;
    }
    onPublicationUpdated?.({
      ...publication,
      caption: res.data.caption,
    });
    setIsEditingCaption(false);
  };

  const handleDelete = async () => {
    if (!isOwner || isDeleting) return;
    setIsDeleting(true);
    setActionError(null);
    const res = await deleteProviderVideo({
      mediaId: publication.id,
      providerId: publication.providerId,
      mediaPath: publication.objectPath,
    });
    setIsDeleting(false);
    if (!res.success) {
      setActionError(res.error || 'Impossible de supprimer cette publication.');
      return;
    }
    onPublicationDeleted?.(publication.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#151515]/85 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Publication de ${providerName}`}
        className="flex max-h-[95dvh] w-full max-w-xl flex-col overflow-hidden bg-[#FFFFFF] dark:bg-[#1C1C1B] text-[#151515] dark:text-[#FFFFFF] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#EAEAE8] dark:border-[#2A2A28] px-4 py-3">
          <div className="min-w-0 flex items-center gap-2">
            <span className="truncate text-[0.9375rem] font-bold">{providerName}</span>
            {isOwner && publication.moderationStatus !== 'approved' ? (
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[0.6875rem] font-bold ${
                  publication.moderationStatus === 'rejected'
                    ? 'bg-[#FCEBEC] text-[#B42318] dark:bg-[#3B1818] dark:text-[#FCA5A5]'
                    : 'bg-[#FFF4EB] text-[#C85A00] dark:bg-[#2B1F14] dark:text-[#FFB169]'
                }`}
              >
                {modMeta.label}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la publication"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F4] dark:bg-[#2A2A28] text-[#151515] dark:text-[#FFFFFF] hover:bg-[#EAEAE8] dark:hover:bg-[#353532]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#151515]">
          {publication.isUnavailable || !publication.signedUrl ? (
            <div className="px-6 py-16 text-center text-[#E5E5E5]">
              <p className="text-[0.9375rem] font-semibold">
                Média momentanément indisponible
              </p>
              <p className="mt-1 text-[0.8125rem] text-[#A3A3A3]">
                L’URL sécurisée n’a pas pu être signée.
              </p>
            </div>
          ) : publication.mediaType === 'video' ? (
            <div className="relative flex max-h-[58dvh] w-full items-center justify-center">
              <video
                src={publication.signedUrl}
                controls
                autoPlay
                playsInline
                muted={isMuted}
                className="max-h-[58dvh] w-full object-contain"
              />
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
                className="absolute top-3 right-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#151515]/70 text-[#FFFFFF]"
              >
                {isMuted ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          ) : (
            <img
              src={publication.signedUrl}
              alt={publication.caption || `Réalisation de ${providerName}`}
              className="max-h-[58dvh] w-full object-contain"
            />
          )}
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-4 text-[0.8125rem] font-semibold text-[#525252] dark:text-[#B3B3B3] tabular-nums">
              <button
                type="button"
                onClick={() => void handleToggleLike()}
                disabled={isTogglingLike}
                aria-pressed={publication.likedByViewer}
                className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 transition-colors ${
                  publication.likedByViewer
                    ? 'bg-[#FFF4EB] text-[#FF7A00] dark:bg-[#2B1F14]'
                    : 'bg-[#F5F5F4] text-[#151515] hover:bg-[#EAEAE8] dark:bg-[#2A2A28] dark:text-[#FFFFFF]'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${
                    publication.likedByViewer ? 'fill-[#FF7A00] text-[#FF7A00]' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>{formatCompactCount(publication.likesCount)}</span>
              </button>

              <span className="inline-flex items-center gap-1.5">
                <Eye className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>{formatCompactCount(publication.viewsCount)} vues</span>
              </span>

              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                <span>{formatCompactCount(publication.commentsCount)}</span>
              </span>
            </div>

            {isOwner ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsEditingCaption((v) => !v)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2B] px-3 text-[0.75rem] font-semibold hover:border-[#FF7A00]"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Légende</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={isDeleting}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-[#F1B8BE] bg-[#FCEBEC] px-3 text-[0.75rem] font-semibold text-[#B42318] hover:bg-[#FAD6DA] disabled:opacity-50 dark:border-[#5D2424] dark:bg-[#3B1818] dark:text-[#FCA5A5]"
                >
                  {isDeleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Supprimer</span>
                </button>
              </div>
            ) : null}
          </div>

          {isEditingCaption && isOwner ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={captionDraft}
                maxLength={500}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Décrivez votre réalisation..."
                className="min-h-[40px] flex-1 rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none"
              />
              <button
                type="button"
                disabled={isSavingCaption}
                onClick={() => void handleSaveCaption()}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-xl bg-[#FF7A00] px-3.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00] disabled:opacity-60"
              >
                {isSavingCaption ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-4 w-4" aria-hidden="true" />
                )}
                <span>OK</span>
              </button>
            </div>
          ) : publication.caption ? (
            <p className="text-[0.875rem] leading-relaxed text-[#151515] dark:text-[#E5E5E5]">
              {publication.caption}
            </p>
          ) : null}

          {actionError ? (
            <p role="alert" className="text-[0.8125rem] font-medium text-[#C62828] dark:text-[#FCA5A5]">
              {actionError}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
};
