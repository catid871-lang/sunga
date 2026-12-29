import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  deleteProviderVideo,
  fetchProviderOwnMedia,
  getSignedProviderVideoUrl,
  PROVIDER_VIDEO_USER_MESSAGES,
  publishMultipleProviderPhotos,
  publishProviderPortfolioMedia,
  updateProviderVideoCaption,
} from './videoMediaService';
import { subscribeToEngagementStats, subscribeToProviderMediaModeration } from './videoRealtime';
import { VideoCommentsSheet } from './VideoCommentsSheet';
import { HashtagChips, HashtagInput } from '../components/media/HashtagInput';
import { fetchPopularHashtags } from './hashtagService';
import {
  MediaModerationStatus,
  PendingVideoUploadIntent,
  ProviderMediaRecord,
} from './videoTypes';
import {
  ALLOWED_PROVIDER_PORTFOLIO_ACCEPT,
  formatCompactCount,
  getModerationStatusMeta,
  MAX_VIDEO_CAPTION_LENGTH,
  PROVIDER_MEDIA_BUCKET,
  validateProviderPortfolioFile,
  validateProviderPortfolioFileDeep,
} from './videoValidation';

export interface SungaRealListItem {
  id: string;
  url: string;
  mediaType: 'photo' | 'video' | 'document';
  caption: string;
  status: string;
  moderationStatus: MediaModerationStatus;
  mediaPath: string;
  createdAt: string;
  record: ProviderMediaRecord;
}

export interface SungaRealApi {
  list: () => Promise<SungaRealListItem[]>;
  upload: (
    file: File,
    caption: string,
    onProgress?: (ratio: number) => void,
  ) => Promise<ProviderMediaRecord>;
  uploadMany?: (
    files: File[],
    caption: string,
    onProgress?: (ratio: number) => void,
  ) => Promise<ProviderMediaRecord[]>;
}

declare global {
  interface Window {
    SUNGA_REAL?: SungaRealApi;
  }
}

export interface ProviderRealisationsScreenProps {
  providerId: string | null;
  providerRole: 'client' | 'provider' | 'visitor';
  providerName: string;
  providerAvatarUrl?: string | null;
  availableServices?: readonly { id: string; title: string }[];
  initialAction?: 'list' | 'publish';
  onBack?: () => void;
  onRequireLogin?: () => void;
}

type Stage = 'home' | 'edit' | 'sending' | 'done';

const RING_CIRCUMFERENCE = 427.3;

function isSafeVideoUrl(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.includes(`/storage/v1/object/public/${PROVIDER_MEDIA_BUCKET}/`)) {
    return '';
  }
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return '';
}

function getStatusColorClass(status: MediaModerationStatus): string {
  switch (status) {
    case 'approved':
      return 'text-[#0f6b3d]';
    case 'rejected':
      return 'text-[#a3231c]';
    case 'hidden':
      return 'text-[#6f6860]';
    case 'pending':
    default:
      return 'text-[#d96500]';
  }
}

const SilkPattern: React.FC = () => {
  const ellipses = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => (
        <ellipse
          key={i}
          cx="100"
          cy="100"
          rx="90"
          ry="38"
          transform={`rotate(${i * 7.5} 100 100)`}
          opacity="0.5"
        />
      )),
    [],
  );

  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      stroke="#f5780a"
      strokeWidth="0.7"
      aria-hidden="true"
      className="sunga-real-silk pointer-events-none absolute -top-5 -right-[60px] w-[260px]"
    >
      {ellipses}
    </svg>
  );
};

const FilmReelSvg: React.FC = () => (
  <svg
    viewBox="0 0 160 160"
    fill="none"
    stroke="#f5780a"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="w-[170px]"
  >
    <g className="sunga-real-reel-spin">
      <circle cx="80" cy="80" r="66" />
      <circle cx="80" cy="45" r="17" />
      <circle cx="113" cy="69" r="17" />
      <circle cx="101" cy="108" r="17" />
      <circle cx="59" cy="108" r="17" />
      <circle cx="47" cy="69" r="17" />
    </g>
    <path d="M72 68l20 12-20 12z" fill="#f5780a" />
  </svg>
);

interface SelectedPortfolioItem {
  id: string;
  file: File;
  mediaType: 'photo' | 'video';
  previewUrl: string;
  previewFailed: boolean;
}

export const ProviderRealisationsScreen: React.FC<
  ProviderRealisationsScreenProps
> = ({
  providerId,
  providerRole,
  providerName,
  providerAvatarUrl,
  initialAction = 'list',
  onBack,
  onRequireLogin,
}) => {
  const canPublish = providerRole === 'provider' && Boolean(providerId);
  const startInPublishMode = initialAction === 'publish' && canPublish;
  const [stage, setStage] = useState<Stage>(startInPublishMode ? 'edit' : 'home');
  const [videos, setVideos] = useState<ProviderMediaRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [selectedItems, setSelectedItems] = useState<SelectedPortfolioItem[]>([]);
  const [lastPublishedSummary, setLastPublishedSummary] = useState<{
    count: number;
    mediaType: 'photo' | 'video';
  }>({ count: 1, mediaType: 'video' });
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [popularSuggestions, setPopularSuggestions] = useState<string[]>([]);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [editorNeedsLogin, setEditorNeedsLogin] = useState(false);
  const [editorBlocked, setEditorBlocked] = useState(startInPublishMode);
  const [progressRatio, setProgressRatio] = useState(0);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCaption, setEditingCaption] = useState('');
  const [editingHashtags, setEditingHashtags] = useState<string[]>([]);
  const [savingEditId, setSavingEditId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [commentsTarget, setCommentsTarget] = useState<ProviderMediaRecord | null>(null);
  const [refreshingUrlIds, setRefreshingUrlIds] = useState<Record<string, boolean>>({});
  const [failedPreviewIds, setFailedPreviewIds] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewContainerRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const selectedItemsRef = useRef<SelectedPortfolioItem[]>([]);
  const isPublishingRef = useRef(false);
  const pendingIntentRef = useRef<PendingVideoUploadIntent | null>(null);
  const autoRetriedIdsRef = useRef<Set<string>>(new Set());

  const revokePreviews = useCallback((items: readonly SelectedPortfolioItem[]) => {
    if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
    for (const item of items) {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
    }
  }, []);

  useEffect(() => {
    selectedItemsRef.current = selectedItems;
  }, [selectedItems]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      revokePreviews(selectedItemsRef.current);
    };
  }, [revokePreviews]);

  useEffect(() => {
    if (!startInPublishMode) return;
    const timer = window.setTimeout(() => {
      fileInputRef.current?.click();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [startInPublishMode]);

  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchPopularHashtags(8).then((res) => {
      if (active && res.success && res.data.length > 0) {
        setPopularSuggestions(res.data.map((h) => h.tag));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const scrollTop = useCallback(() => {
    if (viewContainerRef.current) {
      viewContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const listVideosViaStorage = useCallback(async (): Promise<SungaRealListItem[]> => {
    if (!providerId || providerRole !== 'provider') {
      return [];
    }
    const res = await fetchProviderOwnMedia(providerId);
    if (!res.success || !res.data) {
      const err = new Error(res.error || 'Impossible de charger vos réalisations.');
      if (res.isSessionError) {
        onRequireLogin?.();
      }
      throw err;
    }
    return res.data.map((record) => ({
      id: record.id,
      url: isSafeVideoUrl(record.signedUrl),
      mediaType: record.mediaType,
      caption: record.caption || record.title || '',
      status: getModerationStatusMeta(record.moderationStatus).label,
      moderationStatus: record.moderationStatus,
      mediaPath: record.mediaPath,
      createdAt: record.createdAt,
      record,
    }));
  }, [providerId, providerRole, onRequireLogin]);

  const uploadVideoViaStorage = useCallback(
    async (
      file: File,
      rawCaption: string,
      onProgress?: (ratio: number) => void,
    ): Promise<ProviderMediaRecord> => {
      if (!providerId || providerRole !== 'provider') {
        const authErr = new Error(PROVIDER_VIDEO_USER_MESSAGES.UNAUTHENTICATED) as Error & {
          isSessionError?: boolean;
        };
        authErr.isSessionError = true;
        throw authErr;
      }

      const check = await validateProviderPortfolioFileDeep(file);
      if (!check.valid) {
        throw new Error(
          check.error || PROVIDER_VIDEO_USER_MESSAGES.FORMAT_PORTFOLIO,
        );
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await publishProviderPortfolioMedia({
          providerId,
          file,
          caption: rawCaption.trim(),
          hashtags,
          intent: pendingIntentRef.current,
          onIntentChange: (next) => {
            pendingIntentRef.current = next;
          },
          signal: controller.signal,
          onProgress: (info) => {
            const ratio = Math.max(0, Math.min(1, info.percent / 100));
            onProgress?.(ratio);
          },
        });

        if (!res.success || !res.data) {
          const uploadErr = new Error(
            res.error || PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
          ) as Error & { isSessionError?: boolean };
          uploadErr.isSessionError = Boolean(res.isSessionError);
          throw uploadErr;
        }

        return res.data;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [hashtags, providerId, providerRole],
  );

  const uploadManyPhotosViaStorage = useCallback(
    async (
      files: File[],
      rawCaption: string,
      onProgress?: (ratio: number) => void,
    ): Promise<ProviderMediaRecord[]> => {
      if (!providerId || providerRole !== 'provider') {
        const authErr = new Error(PROVIDER_VIDEO_USER_MESSAGES.UNAUTHENTICATED) as Error & {
          isSessionError?: boolean;
        };
        authErr.isSessionError = true;
        throw authErr;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await publishMultipleProviderPhotos({
          providerId,
          files,
          caption: rawCaption.trim(),
          hashtags,
          baseSortOrder: videos.length,
          signal: controller.signal,
          onProgress: (info) => {
            const ratio = Math.max(0, Math.min(1, info.percent / 100));
            onProgress?.(ratio);
          },
        });

        if (res.data?.published?.length) {
          setVideos((prev) => {
            const existingIds = new Set(prev.map((item) => item.id));
            const newOnes = res.data!.published.filter((p) => !existingIds.has(p.id));
            return [...newOnes.reverse(), ...prev];
          });
        }

        if (!res.success || !res.data) {
          const err = new Error(
            res.error || PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
          ) as Error & {
            isSessionError?: boolean;
            publishedRecords?: ProviderMediaRecord[];
          };
          err.isSessionError = Boolean(res.isSessionError);
          err.publishedRecords = res.data?.published ?? [];
          throw err;
        }

        return res.data.published;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [providerId, providerRole, videos.length],
  );

  // Branchement explicite de window.SUNGA_REAL.{list, upload, uploadMany} sur le stockage réel SUNGA
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const api: SungaRealApi = {
      list: listVideosViaStorage,
      upload: uploadVideoViaStorage,
      uploadMany: uploadManyPhotosViaStorage,
    };
    window.SUNGA_REAL = api;
    return () => {
      if (window.SUNGA_REAL === api) {
        delete window.SUNGA_REAL;
      }
    };
  }, [listVideosViaStorage, uploadVideoViaStorage, uploadManyPhotosViaStorage]);

  const loadHome = useCallback(async () => {
    if (!providerId || providerRole !== 'provider') {
      setVideos([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    setFailedPreviewIds({});
    try {
      const api = typeof window !== 'undefined' ? window.SUNGA_REAL : undefined;
      const items = api?.list
        ? await api.list()
        : await listVideosViaStorage();
      setVideos(items.map((item) => item.record));
    } catch (err) {
      setVideos([]);
      setLoadError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Impossible de charger vos vidéos.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [providerId, providerRole, listVideosViaStorage]);

  useEffect(() => {
    void loadHome();
  }, [loadHome]);

  // Synchronisation temps réel des statuts de modération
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

  // Synchronisation temps réel des compteurs backend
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

  const handleClose = useCallback(() => {
    abortControllerRef.current?.abort();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('realisations:close'));
    }
    onBack?.();
  }, [onBack]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !commentsTarget) {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose, commentsTarget]);

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const checked = files.map((file) => ({
      file,
      check: validateProviderPortfolioFile(file),
    }));

    const invalidItem = checked.find((item) => !item.check.valid || !item.check.mediaType);
    if (invalidItem) {
      pendingIntentRef.current = null;
      revokePreviews(selectedItemsRef.current);
      setSelectedItems([]);
      setEditorError(
        invalidItem.check.error || PROVIDER_VIDEO_USER_MESSAGES.FORMAT_PORTFOLIO,
      );
      setEditorBlocked(true);
      setStage('edit');
      scrollTop();
      return;
    }

    const hasVideo = checked.some((item) => item.check.mediaType === 'video');
    if (hasVideo && checked.length > 1) {
      pendingIntentRef.current = null;
      revokePreviews(selectedItemsRef.current);
      setSelectedItems([]);
      setEditorError(
        'Choisis soit une vidéo (MP4/WebM), soit une ou plusieurs photos (JPEG/PNG/WebP).',
      );
      setEditorBlocked(true);
      setStage('edit');
      scrollTop();
      return;
    }

    pendingIntentRef.current = null;
    revokePreviews(selectedItemsRef.current);

    const nextItems: SelectedPortfolioItem[] = checked.map(({ file, check }, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      file,
      mediaType: check.mediaType!,
      previewUrl:
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : '',
      previewFailed: false,
    }));

    setSelectedItems(nextItems);
    setEditorError(null);
    setEditorNeedsLogin(false);
    setEditorBlocked(false);
    setStage('edit');
    scrollTop();

    void Promise.all(
      nextItems.map(async (item) => ({
        id: item.id,
        deepCheck: await validateProviderPortfolioFileDeep(item.file),
      })),
    ).then((results) => {
      const firstFail = results.find((r) => !r.deepCheck.valid);
      if (firstFail) {
        pendingIntentRef.current = null;
        revokePreviews(selectedItemsRef.current);
        setSelectedItems([]);
        setEditorError(
          firstFail.deepCheck.error || PROVIDER_VIDEO_USER_MESSAGES.FORMAT_PORTFOLIO,
        );
        setEditorBlocked(true);
      }
    });
  };

  const handleRemoveSelectedItem = (itemId: string) => {
    setSelectedItems((prev) => {
      const removed = prev.find((item) => item.id === itemId);
      if (removed) {
        revokePreviews([removed]);
      }
      const next = prev.filter((item) => item.id !== itemId);
      if (next.length === 0) {
        setEditorBlocked(true);
        setEditorError('Choisis au moins une photo ou une vidéo avant de publier.');
      }
      return next;
    });
  };

  const handleCancelEdit = () => {
    abortControllerRef.current?.abort();
    pendingIntentRef.current = null;
    isPublishingRef.current = false;
    setIsSubmitting(false);
    revokePreviews(selectedItemsRef.current);
    setSelectedItems([]);
    setCaption('');
    setEditorError(null);
    setEditorNeedsLogin(false);
    setEditorBlocked(false);
    setProgressRatio(0);
    setStage('home');
    scrollTop();
  };

  const handleSend = async () => {
    if (isPublishingRef.current) {
      return;
    }

    if (selectedItems.length === 0) {
      setEditorError(
        'Choisis une ou plusieurs photos (JPEG, PNG, WebP) ou une vidéo (MP4, WebM) avant de publier.',
      );
      setEditorBlocked(true);
      return;
    }

    const api = typeof window !== 'undefined' ? window.SUNGA_REAL : undefined;
    if (!api?.upload) {
      setEditorError(PROVIDER_VIDEO_USER_MESSAGES.GENERIC);
      setEditorBlocked(false);
      return;
    }

    isPublishingRef.current = true;
    setIsSubmitting(true);
    setEditorError(null);
    setEditorNeedsLogin(false);
    setEditorBlocked(false);
    setProgressRatio(0);
    setStage('sending');
    scrollTop();

    try {
      if (selectedItems.length === 1) {
        const single = selectedItems[0];
        const created = await api.upload(single.file, caption, (ratio) => {
          const clamped = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
          setProgressRatio(clamped);
        });
        pendingIntentRef.current = null;
        setVideos((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
        setLastPublishedSummary({
          count: 1,
          mediaType: created.mediaType === 'photo' ? 'photo' : 'video',
        });
      } else {
        const filesToUpload = selectedItems.map((it) => it.file);
        const createdList = api.uploadMany
          ? await api.uploadMany(filesToUpload, caption, (ratio) => {
              const clamped = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
              setProgressRatio(clamped);
            })
          : await (async () => {
              const results: ProviderMediaRecord[] = [];
              for (let idx = 0; idx < filesToUpload.length; idx += 1) {
                const created = await api.upload(filesToUpload[idx], caption, (ratio) => {
                  const totalRatio = (idx + ratio) / filesToUpload.length;
                  setProgressRatio(Math.max(0, Math.min(1, totalRatio)));
                });
                results.push(created);
                setVideos((prev) => [
                  created,
                  ...prev.filter((item) => item.id !== created.id),
                ]);
              }
              return results;
            })();
        pendingIntentRef.current = null;
        setLastPublishedSummary({
          count: createdList.length,
          mediaType: 'photo',
        });
      }

      revokePreviews(selectedItemsRef.current);
      setSelectedItems([]);
      setCaption('');
      setHashtags([]);
      setProgressRatio(1);
      setStage('done');
      scrollTop();
    } catch (err) {
      const errObj = err as Error & {
        isSessionError?: boolean;
        publishedRecords?: ProviderMediaRecord[];
      };
      if (errObj?.publishedRecords && errObj.publishedRecords.length > 0) {
        const publishedNames = new Set(
          errObj.publishedRecords.map((r) => r.mediaPath.split('/').pop() ?? ''),
        );
        const publishedCount = errObj.publishedRecords.length;
        setSelectedItems((prev) => prev.slice(publishedCount));
        void publishedNames;
      }
      const detail =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : PROVIDER_VIDEO_USER_MESSAGES.GENERIC;
      setEditorError(detail);
      setEditorNeedsLogin(Boolean(errObj?.isSessionError));
      setEditorBlocked(false);
      setStage('edit');
      scrollTop();
    } finally {
      isPublishingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleRefreshVideoUrl = async (video: ProviderMediaRecord) => {
    if (refreshingUrlIds[video.id]) return;
    setRefreshingUrlIds((prev) => ({ ...prev, [video.id]: true }));
    try {
      const signed = await getSignedProviderVideoUrl(video.mediaPath, {
        forceRefresh: true,
      });
      if (signed.signedUrl) {
        setFailedPreviewIds((prev) => ({ ...prev, [video.id]: false }));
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
      } else {
        setFailedPreviewIds((prev) => ({ ...prev, [video.id]: true }));
      }
    } finally {
      setRefreshingUrlIds((prev) => ({ ...prev, [video.id]: false }));
    }
  };

  const handleSaveCaption = async (mediaId: string) => {
    if (!providerId) return;
    setSavingEditId(mediaId);
    setActionError(null);
    const res = await updateProviderVideoCaption({
      mediaId,
      providerId,
      caption: editingCaption,
      hashtags: editingHashtags,
    });
    setSavingEditId(null);
    if (!res.success || !res.data) {
      setActionError(res.error || 'Impossible de modifier la légende.');
      return;
    }
    setVideos((prev) =>
      prev.map((v) =>
        v.id === mediaId
          ? {
              ...v,
              caption: res.data!.caption,
              hashtags: res.data!.hashtags ?? v.hashtags,
              updatedAt: res.data!.updatedAt,
            }
          : v,
      ),
    );
    setEditingId(null);
    setEditingCaption('');
    setEditingHashtags([]);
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

  if (providerRole !== 'provider' || !providerId) {
    const guestNode = (
      <div
        ref={viewContainerRef}
        className="sunga-real-font fixed inset-0 z-50 h-dvh w-full overflow-y-auto bg-[#171514] text-[#161616]"
      >
        <div className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col bg-white md:max-w-[760px] md:shadow-[0_0_60px_rgba(0,0,0,0.35)]">
          <header className="relative overflow-hidden bg-[#171514] px-[22px] pt-[calc(16px+env(safe-area-inset-top))] pb-[58px] text-white">
            <SilkPattern />
            <button
              type="button"
              onClick={handleClose}
              className="relative flex min-h-[40px] cursor-pointer items-center p-0 font-extrabold text-[#ff8a1a] transition-transform active:scale-95"
            >
              ← Retour
            </button>
            <h1 className="relative mt-[10px] mb-[6px] text-[32px] leading-[1.1] font-extrabold">
              Mes
              <br />
              <em className="not-italic text-[#ff8a1a]">réalisations</em>
            </h1>
            <p className="relative m-0 text-[#c9c0b8]">Votre savoir-faire en images.</p>
          </header>
          <div className="sunga-real-stagger relative -mt-[28px] flex-1 rounded-t-[28px] bg-white px-[22px] pt-[28px] pb-[40px]">
            <div className="grid place-items-center py-6 text-center">
              <FilmReelSvg />
              <h2 className="mt-4 mb-1 text-[21px] font-extrabold">
                Espace réservé aux prestataires
              </h2>
              <small className="text-[#77706a]">
                Connectez-vous avec un compte prestataire SUNGA pour publier vos réalisations vidéo.
              </small>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="sunga-real-go block w-full cursor-pointer rounded-full py-[17px] text-center font-extrabold text-[#161616] transition-transform active:scale-95"
            >
              Retour
            </button>
          </div>
        </div>
      </div>
    );
    return typeof document !== 'undefined' && document.body
      ? createPortal(guestNode, document.body)
      : guestNode;
  }

  const percentDisplay = Math.round(progressRatio * 100);
  const ringDashOffset = RING_CIRCUMFERENCE * (1 - progressRatio);

  const screenNode = (
    <div
      ref={viewContainerRef}
      className="sunga-real-font fixed inset-0 z-50 h-dvh w-full overflow-y-auto bg-[#171514] text-[#161616]"
    >
      <div className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col bg-white md:max-w-[760px] md:shadow-[0_0_60px_rgba(0,0,0,0.35)]">
        <header className="relative overflow-hidden bg-[#171514] px-[22px] pt-[calc(16px+env(safe-area-inset-top))] pb-[58px] text-white">
          <SilkPattern />
          <button
            type="button"
            onClick={handleClose}
            className="relative cursor-pointer p-0 font-extrabold text-[#ff8a1a] transition-transform active:scale-95 min-h-[40px] flex items-center"
          >
            ← Retour
          </button>
          <h1 className="relative mt-[10px] mb-[6px] text-[32px] leading-[1.1] font-extrabold">
            Mes
            <br />
            <em className="not-italic text-[#ff8a1a]">réalisations</em>
          </h1>
          <p className="relative m-0 text-[#c9c0b8]">Votre savoir-faire en images.</p>
        </header>

        <div
          id="view"
          className="sunga-real-stagger relative -mt-[28px] flex-1 rounded-t-[28px] bg-white px-[22px] pt-[28px] pb-[40px]"
        >
          {stage === 'home' ? (
            <>
              {actionError ? (
                <div
                  role="alert"
                  className="mb-3 rounded-[14px] bg-[#fdeeec] p-3 text-[14px] text-[#a3231c]"
                >
                  {actionError}
                </div>
              ) : null}

              {isLoading ? (
                <div className="grid place-items-center py-8 text-center">
                  <FilmReelSvg />
                  <p className="mt-3 text-[15px] font-extrabold text-[#161616]">
                    Chargement de vos réalisations…
                  </p>
                </div>
              ) : loadError ? (
                <>
                  <div
                    role="alert"
                    className="mb-3 rounded-[14px] bg-[#fdeeec] p-3 text-[14px] text-[#a3231c]"
                  >
                    {loadError}
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadHome()}
                    className="sunga-real-go block w-full cursor-pointer rounded-full py-[17px] font-extrabold text-[#161616] transition-transform active:scale-95"
                  >
                    Réessayer
                  </button>
                </>
              ) : (
                <>
                  {videos.length > 0 ? (
                    <div className="mb-5 space-y-[22px] md:grid md:grid-cols-2 md:gap-5 md:space-y-0">
                      {videos.map((video) => {
                        const meta = getModerationStatusMeta(video.moderationStatus);
                        const safeUrl = isSafeVideoUrl(video.signedUrl);
                        const showFallback = !safeUrl || failedPreviewIds[video.id];
                        const isEditing = editingId === video.id;
                        const isPhoto = video.mediaType === 'photo';

                        return (
                          <article key={video.id} className="mb-[22px] md:mb-0">
                            {showFallback ? (
                              <div className="flex h-[220px] w-full flex-col items-center justify-center gap-3 rounded-[22px] bg-[#171514] px-4 text-center text-white">
                                <span className="text-[14px] text-[#c9c0b8]">
                                  {isPhoto
                                    ? 'Aperçu photo indisponible.'
                                    : 'Aperçu vidéo indisponible.'}
                                </span>
                                <button
                                  type="button"
                                  disabled={refreshingUrlIds[video.id]}
                                  onClick={() => void handleRefreshVideoUrl(video)}
                                  className="cursor-pointer rounded-full border border-white/25 px-4 py-2 text-[13px] font-extrabold text-[#ff8a1a] transition-transform active:scale-95"
                                >
                                  {refreshingUrlIds[video.id]
                                    ? 'Actualisation…'
                                    : 'Actualiser le lien'}
                                </button>
                              </div>
                            ) : isPhoto ? (
                              <img
                                src={safeUrl}
                                alt={video.caption || video.title || 'Réalisation photo'}
                                onError={() => {
                                  if (
                                    !autoRetriedIdsRef.current.has(video.id) &&
                                    !refreshingUrlIds[video.id]
                                  ) {
                                    autoRetriedIdsRef.current.add(video.id);
                                    void handleRefreshVideoUrl(video);
                                  } else {
                                    setFailedPreviewIds((prev) => ({ ...prev, [video.id]: true }));
                                  }
                                }}
                                className="block max-h-[52vh] w-full rounded-[22px] bg-[#171514] object-cover"
                              />
                            ) : (
                              <video
                                controls
                                playsInline
                                preload="metadata"
                                src={safeUrl}
                                onError={() => {
                                  if (
                                    !autoRetriedIdsRef.current.has(video.id) &&
                                    !refreshingUrlIds[video.id]
                                  ) {
                                    autoRetriedIdsRef.current.add(video.id);
                                    void handleRefreshVideoUrl(video);
                                  } else {
                                    setFailedPreviewIds((prev) => ({ ...prev, [video.id]: true }));
                                  }
                                }}
                                className="block max-h-[52vh] w-full rounded-[22px] bg-[#171514] object-contain"
                              />
                            )}

                            {isEditing ? (
                              <div className="mt-2 space-y-2.5">
                                <textarea
                                  value={editingCaption}
                                  onChange={(e) => setEditingCaption(e.target.value)}
                                  maxLength={MAX_VIDEO_CAPTION_LENGTH}
                                  placeholder="Racontez cette réalisation…"
                                  className="h-[96px] w-full resize-none rounded-[18px] border-2 border-[#eee] p-[15px] text-[15px] outline-[#f5780a]"
                                />
                                <HashtagInput
                                  value={editingHashtags}
                                  onChange={setEditingHashtags}
                                  suggestions={popularSuggestions}
                                  disabled={savingEditId === video.id}
                                />
                                <div className="flex items-center justify-between gap-3">
                                  <small className="text-[#77706a] tabular-nums">
                                    {editingCaption.length}/{MAX_VIDEO_CAPTION_LENGTH}
                                  </small>
                                  <div className="flex items-center gap-3">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingId(null);
                                        setEditingCaption('');
                                        setEditingHashtags([]);
                                      }}
                                      className="cursor-pointer px-2 py-1 text-[13px] font-extrabold text-[#6f6860]"
                                    >
                                      Annuler
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingEditId === video.id}
                                      onClick={() => void handleSaveCaption(video.id)}
                                      className="sunga-real-go cursor-pointer rounded-full px-4 py-2 text-[13px] font-extrabold text-[#161616]"
                                    >
                                      {savingEditId === video.id ? 'Enregistrement…' : 'Enregistrer'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="mx-[2px] my-[8px] space-y-1.5">
                                <p className="text-[15px] leading-[1.5]">
                                  {video.caption || video.title || 'Réalisation vidéo'}
                                  <br />
                                  <span
                                    className={`text-[12px] font-extrabold ${getStatusColorClass(
                                      video.moderationStatus,
                                    )}`}
                                  >
                                    ● {meta.label}
                                  </span>
                                  {video.createdAt ? (
                                    <span className="ml-2 text-[12px] text-[#77706a]">
                                      · {new Date(video.createdAt).toLocaleDateString('fr-FR')}
                                    </span>
                                  ) : null}
                                </p>
                                {video.hashtags && video.hashtags.length > 0 ? (
                                  <HashtagChips hashtags={video.hashtags} tone="light" />
                                ) : null}
                              </div>
                            )}

                            {!isEditing ? (
                              <div className="mx-[2px] flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#77706a] tabular-nums">
                                <span>{formatCompactCount(video.stats.viewsCount)} vues</span>
                                <span>{formatCompactCount(video.stats.likesCount)} j’aime</span>
                                <button
                                  type="button"
                                  onClick={() => setCommentsTarget(video)}
                                  className="cursor-pointer p-0 font-extrabold text-[#6f6860] hover:text-[#161616]"
                                >
                                  {formatCompactCount(video.stats.commentsCount)} commentaires
                                </button>
                                <span className="ml-auto flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingId(video.id);
                                      setEditingCaption(video.caption || '');
                                      setEditingHashtags(video.hashtags ?? []);
                                    }}
                                    className="cursor-pointer p-0 font-extrabold text-[#6f6860] hover:text-[#161616]"
                                  >
                                    Modifier
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(video.id)}
                                    className="cursor-pointer p-0 font-extrabold text-[#a3231c]"
                                  >
                                    Supprimer
                                  </button>
                                </span>
                              </div>
                            ) : null}

                            {confirmDeleteId === video.id ? (
                              <div className="mt-2 flex items-center justify-between gap-2 rounded-[14px] bg-[#fdeeec] px-3 py-2 text-[13px] text-[#a3231c]">
                                <span className="font-extrabold">Supprimer définitivement ?</span>
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="cursor-pointer font-extrabold text-[#6f6860]"
                                  >
                                    Non
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingId === video.id}
                                    onClick={() => void handleDeleteVideo(video)}
                                    className="cursor-pointer font-extrabold text-[#a3231c]"
                                  >
                                    {deletingId === video.id ? '…' : 'Oui, supprimer'}
                                  </button>
                                </div>
                              </div>
                            ) : null}
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid place-items-center pt-[14px] pb-[26px] text-center">
                      <FilmReelSvg />
                      <h2 className="mt-[14px] mb-[4px] text-[21px] font-extrabold">
                        Votre première scène
                      </h2>
                      <small className="text-[#77706a]">
                        Montrez un chantier en photos ou en vidéo et inspirez confiance.
                      </small>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={openFilePicker}
                    className="sunga-real-go block w-full cursor-pointer rounded-full py-[17px] text-center font-extrabold text-[#161616] transition-transform active:scale-95"
                  >
                    ＋ Publier une réalisation
                  </button>
                  <small className="mt-[12px] block text-center text-[#77706a]">
                    Photos (JPEG, PNG, WebP) ou vidéo (MP4, WebM) · 100 Mo max
                  </small>
                </>
              )}
            </>
          ) : null}

          {stage === 'edit' ? (
            <>
              {editorError ? (
                <div
                  role="alert"
                  className="mb-3 rounded-[14px] bg-[#fdeeec] p-3 text-[14px] text-[#a3231c]"
                >
                  <p className="m-0">{editorError}</p>
                  {editorNeedsLogin && onRequireLogin ? (
                    <button
                      type="button"
                      onClick={() => onRequireLogin()}
                      className="mt-2 cursor-pointer rounded-full bg-[#a3231c] px-4 py-1.5 text-[13px] font-extrabold text-white transition-transform active:scale-95"
                    >
                      Se reconnecter
                    </button>
                  ) : null}
                </div>
              ) : null}

              {editorBlocked ? (
                <button
                  type="button"
                  onClick={openFilePicker}
                  className="sunga-real-go block w-full cursor-pointer rounded-full py-[17px] font-extrabold text-[#161616] transition-transform active:scale-95"
                >
                  Choisir une photo ou vidéo
                </button>
              ) : (
                <>
                  {selectedItems.length === 1 && selectedItems[0].mediaType === 'video' ? (
                    <>
                      {selectedItems[0].previewUrl ? (
                        <video
                          controls
                          playsInline
                          preload="metadata"
                          src={selectedItems[0].previewUrl}
                          onError={() =>
                            setSelectedItems((prev) =>
                              prev.map((it, i) => (i === 0 ? { ...it, previewFailed: true } : it)),
                            )
                          }
                          className="block max-h-[52vh] w-full rounded-[22px] bg-[#171514] object-contain"
                        />
                      ) : null}
                      <small className="mt-2 block text-[#77706a] tabular-nums">
                        {selectedItems[0].file.name} ·{' '}
                        {(selectedItems[0].file.size / (1024 * 1024)).toFixed(1)} Mo
                      </small>
                    </>
                  ) : selectedItems.length === 1 ? (
                    <>
                      {selectedItems[0].previewUrl ? (
                        <img
                          src={selectedItems[0].previewUrl}
                          alt={selectedItems[0].file.name}
                          onError={() =>
                            setSelectedItems((prev) =>
                              prev.map((it, i) => (i === 0 ? { ...it, previewFailed: true } : it)),
                            )
                          }
                          className="block max-h-[52vh] w-full rounded-[22px] bg-[#171514] object-contain"
                        />
                      ) : null}
                      <small className="mt-2 block text-[#77706a] tabular-nums">
                        {selectedItems[0].file.name} ·{' '}
                        {(selectedItems[0].file.size / (1024 * 1024)).toFixed(1)} Mo
                      </small>
                    </>
                  ) : selectedItems.length > 1 ? (
                    <>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {selectedItems.map((item) => (
                          <div
                            key={item.id}
                            className="relative overflow-hidden rounded-[16px] bg-[#171514]"
                          >
                            <img
                              src={item.previewUrl}
                              alt={item.file.name}
                              className="h-[140px] w-full object-cover"
                            />
                            <button
                              type="button"
                              aria-label={`Retirer ${item.file.name}`}
                              onClick={() => handleRemoveSelectedItem(item.id)}
                              className="absolute top-2 right-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/70 text-[14px] font-extrabold text-white"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                      <small className="mt-2 block text-[#77706a] tabular-nums">
                        {selectedItems.length} photos sélectionnées
                      </small>
                    </>
                  ) : null}
                  <div>
                    <textarea
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      maxLength={MAX_VIDEO_CAPTION_LENGTH}
                      placeholder="Racontez cette réalisation…"
                      className="mt-[14px] mb-[2px] h-[96px] w-full resize-none rounded-[18px] border-2 border-[#eee] p-[15px] text-[15px] text-[#161616] outline-[#f5780a]"
                    />
                    <small className="text-[#77706a] tabular-nums">
                      <span>{caption.length}</span>/{MAX_VIDEO_CAPTION_LENGTH} · Vérifiée avant diffusion
                    </small>
                    <div className="mt-3">
                      <HashtagInput
                        value={hashtags}
                        onChange={setHashtags}
                        suggestions={popularSuggestions}
                        disabled={isSubmitting}
                      />
                    </div>
                    {selectedItems.some((item) => item.previewFailed) ? (
                      <div
                        role="alert"
                        className="mt-3 rounded-[14px] bg-[#fdeeec] p-3 text-[14px] text-[#a3231c]"
                      >
                        Aperçu impossible : essayez un autre format (JPEG, PNG, WebP, MP4 H.264 ou WebM).
                      </div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleSend()}
                    className="sunga-real-go mt-4 block w-full cursor-pointer rounded-full py-[17px] font-extrabold text-[#161616] transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSubmitting
                      ? 'Envoi en cours…'
                      : selectedItems.length > 1
                        ? `Publier (${selectedItems.length} photos)`
                        : 'Publier'}
                  </button>
                  <button
                    type="button"
                    onClick={openFilePicker}
                    className="block w-full cursor-pointer py-[10px] text-[14px] font-extrabold text-[#d96500] transition-transform active:scale-95"
                  >
                    Changer de sélection
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleCancelEdit}
                className="block w-full cursor-pointer py-[14px] font-extrabold text-[#6f6860] transition-transform active:scale-95"
              >
                Annuler
              </button>
            </>
          ) : null}

          {stage === 'sending' ? (
            <div className="grid place-items-center pt-[14px] pb-[26px] text-center">
              <svg
                viewBox="0 0 160 160"
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                aria-hidden="true"
                className="w-[170px] -rotate-90"
              >
                <circle cx="80" cy="80" r="68" stroke="#ffe7cc" />
                <circle
                  cx="80"
                  cy="80"
                  r="68"
                  stroke="#f5780a"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringDashOffset}
                  className="transition-[stroke-dashoffset] duration-300"
                />
              </svg>
              <div className="-mt-[116px] flex h-[116px] items-center justify-center text-[34px] font-extrabold tabular-nums">
                {percentDisplay} %
              </div>
              <h2 className="mt-[14px] mb-[4px] text-[21px] font-extrabold">
                Envoi en cours
              </h2>
              <small className="text-[#77706a]">Gardez cette page ouverte.</small>
              <button
                type="button"
                onClick={() => abortControllerRef.current?.abort()}
                className="mt-5 cursor-pointer px-4 py-2 font-extrabold text-[#6f6860] transition-transform active:scale-95"
              >
                Annuler l’envoi
              </button>
            </div>
          ) : null}

          {stage === 'done' ? (
            <>
              <div className="grid place-items-center pt-[14px] pb-[26px] text-center">
                <svg
                  viewBox="0 0 160 160"
                  fill="none"
                  stroke="#f5780a"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="sunga-real-done-icon w-[170px]"
                >
                  <circle cx="80" cy="80" r="66" />
                  <path d="M50 82l21 21 41-44" strokeWidth="8" />
                </svg>
                <h2 className="mt-[14px] mb-[4px] text-[21px] font-extrabold">
                  C’est envoyé
                </h2>
                <small className="text-[#77706a]">
                  {lastPublishedSummary.count > 1
                    ? `Vos ${lastPublishedSummary.count} photos sont publiées sur votre profil.`
                    : lastPublishedSummary.mediaType === 'photo'
                      ? 'Votre photo est publiée sur votre profil.'
                      : 'Votre vidéo est publiée sur votre profil.'}
                </small>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStage('home');
                  scrollTop();
                }}
                className="sunga-real-go block w-full cursor-pointer rounded-full py-[17px] font-extrabold text-[#161616] transition-transform active:scale-95"
              >
                Voir mes réalisations
              </button>
            </>
          ) : null}

          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_PROVIDER_PORTFOLIO_ACCEPT}
            multiple
            onChange={handleFileChange}
            className="hidden"
            aria-label="Choisir une ou plusieurs photos (JPEG, PNG, WebP) ou une vidéo (MP4, WebM)"
          />
        </div>
      </div>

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

  return typeof document !== 'undefined' && document.body
    ? createPortal(screenNode, document.body)
    : screenNode;
};
