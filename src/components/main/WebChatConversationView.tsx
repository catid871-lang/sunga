import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronLeft,
  Clock,
  File,
  FileArchive,
  FileAudio,
  FileCode,
  FileText,
  Film,
  MoreHorizontal,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  ALLOWED_CHAT_FILE_ACCEPT,
  formatFileSize,
  isSafePreviewableImageAttachment,
  prepareLocalAttachment,
  validateRemoteChatFile,
} from '../../chat/chatAttachmentUtils';
import { formatParticipantRoleLabel } from '../../chat/chatRules';
import {
  SungaPulseActivity,
  SungaPulseController,
  SungaPulsePeerState,
  createSungaPulseController,
} from '../../chat/sungaPulse';
import {
  SungaPulseActivityZone,
  SungaPulseHeaderStatus,
} from '../chat/SungaPulseIndicator';
import { getSupabaseClient, isSupabaseConfigured } from '../../services/supabaseClient';
import {
  ChatAttachment,
  ChatAttachmentUploadProgress,
  ChatReplyPreview,
  ChatStagedUploadResumeEntry,
  SendMessageInput,
} from '../../chat/chatTypes';
import {
  createClientRequestId,
  getSuspensionRemainingMs,
  SungaGuardBlockInfo,
  SungaGuardSendOutcome,
  SungaGuardSuspensionInfo,
} from '../../chat/sungaGuard';
import {
  getGuardCopy,
  getGuardNetworkErrorMessage,
  getGuardNoticeLines,
  getGuardSuspendedLines,
} from '../../chat/sungaGuardCopy';
import {
  getChatScreenExtraCopy,
  getUiChromeCopy,
  useSungaI18n,
} from '../../i18n';
import { MessageTranslationMap } from '../../chat/sungaLingua';
import {
  ChatMessage,
  DemoConversation,
  DemoProvider,
} from '../../data/sungaMockData';
import {
  canSendMessageDraft,
  computeComposerTextareaHeight,
  getMessageDateLabel,
  resolveConversationAvailability,
} from '../../utils/sungaLogic';
import { UserDisplayName } from '../UserDisplayName';
import { ChatClientProfileModal } from './ChatClientProfileModal';
import { ChatCorrespondentPanel } from './ChatCorrespondentPanel';
import { WebMessageBubble } from './WebMessageBubble';
import { SungaLoader } from '../SungaLoader';
import { classifySystemError, useSystemState } from '../../systemStates';
import {
  CayoAiChatBar,
  CayoAiChatIntegration,
  CayoAiFeedbackRating,
  CayoAiFeedbackSheet,
} from '../../cayoAi';

interface LocalOutboundMessage {
  id: string;
  clientRequestId: string;
  text: string;
  attachments: readonly ChatAttachment[];
  rawFiles: readonly File[];
  replyTo: ChatReplyPreview | null;
  createdAt: string;
  timestamp: string;
  deliveryStatus: 'sending' | 'failed';
  errorMessage?: string;
  resumeUploads?: Record<number, ChatStagedUploadResumeEntry>;
}

interface WebChatConversationViewProps {
  conversation: DemoConversation;
  hasMoreMessages?: boolean;
  isLoadingOlder?: boolean;
  externalNotice?: string | null;
  translationsByMessageId?: MessageTranslationMap;
  activeSuspension?: SungaGuardSuspensionInfo | null;
  onSuspensionExpired?: () => void;
  onLoadOlderMessages?: () => void;
  onBack: () => void;
  onSendMessage: (
    conversationId: string,
    text: string,
    attachments?: readonly ChatAttachment[],
    replyTo?: ChatReplyPreview | null,
    rawFiles?: readonly File[],
    clientRequestId?: string,
    sendOptions?: Pick<
      SendMessageInput,
      'signal' | 'onUploadProgress' | 'resumeUploads' | 'onUploadCheckpoint'
    >,
  ) => Promise<SungaGuardSendOutcome | void> | SungaGuardSendOutcome | void;
  onMarkAsRead: (conversationId: string) => void;
  onToggleArchive: (conversationId: string, archived: boolean) => void;
  onToggleMute: (conversationId: string) => void;
  onOpenProviderProfile?: (provider: DemoProvider) => void;
  onOpenMissionDetail?: (missionId: string) => void;
  onRequestMissionQuote?: (provider: DemoProvider) => void;
  onRequestSignedUrl?: (attachment: ChatAttachment) => void;
  cayoAi?: CayoAiChatIntegration;
  currentUserId?: string | null;
  isPeerTyping?: boolean;
  peerPulseActivity?: SungaPulseActivity;
  onPeerPulseChange?: (conversationId: string, state: SungaPulsePeerState | null) => void;
}

function revokeAttachmentBlobUrl(url?: string): void {
  if (
    url &&
    url.startsWith('blob:') &&
    typeof URL !== 'undefined' &&
    typeof URL.revokeObjectURL === 'function'
  ) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore cleanup failures
    }
  }
}

function buildCorrespondentProviderPayload(conversation: DemoConversation): DemoProvider {

  return {
    id: conversation.participantUserId || conversation.providerId || conversation.id,
    fullName: conversation.participantName,
    initials: conversation.initials,
    accentShade: '#151515',
    profession: conversation.participantRole || 'Prestataire SUNGA',
    categoryId: 'autres',
    commune: conversation.locationLabel?.split(',')[0]?.trim() || 'Kinshasa',
    quartier: conversation.locationLabel?.split(',')[1]?.trim() || '',
    rating: 0,
    reviewCount: 0,
    basePriceFc: 0,
    priceLabel: 'Sur devis',
    isVerified: conversation.isVerified === true,
    isAvailableNow: Boolean(conversation.isOnline),
    isRecommended: false,
    yearsExperience: 0,
    skills: [],
    bio: '',
    shortDescription: conversation.participantRole,
    portfolioPlaceholders: [],
    videoDemoTitle: '',
    avatarMediaUrl: conversation.avatarUrl || '',
    realisationGallery: [],
    interventionZone: conversation.locationLabel || 'Kinshasa',
    availabilitySchedule: '',
    demoReviews: [],
    isDemo: false,
    hasRating: false,
    hasBasePrice: false,
    availabilityKnown: Boolean(conversation.availabilityKnown),
    yearsExperienceKnown: false,
    categoryKnown: false,
  };
}

export const WebChatConversationView: React.FC<WebChatConversationViewProps> = ({
  conversation,
  hasMoreMessages = false,
  isLoadingOlder = false,
  externalNotice = null,
  translationsByMessageId,
  activeSuspension = null,
  onSuspensionExpired,
  onLoadOlderMessages,
  onBack,
  onSendMessage,
  onMarkAsRead,
  onToggleArchive,
  onToggleMute,
  onOpenProviderProfile,
  onOpenMissionDetail,
  onRequestMissionQuote,
  onRequestSignedUrl,
  cayoAi,
  currentUserId = null,
  isPeerTyping = false,
  peerPulseActivity,
  onPeerPulseChange,
}) => {
  const { language } = useSungaI18n();
  const guardCopy = getGuardCopy(language);
  const chatCopy = getChatScreenExtraCopy(language);
  const chromeCopy = getUiChromeCopy(language);
  const [draftMessage, setDraftMessage] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<readonly ChatAttachment[]>([]);
  const [replyTarget, setReplyTarget] = useState<ChatReplyPreview | null>(null);
  const [showInfoPanel, setShowInfoPanel] = useState(false);
  const [showClientProfileModal, setShowClientProfileModal] = useState(false);
  const [previewImage, setPreviewImage] = useState<ChatAttachment | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [guardWarning, setGuardWarning] = useState<SungaGuardBlockInfo | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<{
    message: ChatMessage;
    rating: CayoAiFeedbackRating;
  } | null>(null);
  const [localOutbound, setLocalOutbound] = useState<readonly LocalOutboundMessage[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [resolvedAuthUserId, setResolvedAuthUserId] = useState<string | null>(currentUserId);
  const [remotePeerPulse, setRemotePeerPulse] = useState<SungaPulsePeerState | null>(null);
  const [newlyArrivedIds, setNewlyArrivedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [mobileViewportBox, setMobileViewportBox] = useState<{
    height: number;
    top: number;
  } | null>(null);

  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingRawFilesRef = useRef<Map<string, File>>(new Map());
  const inFlightIdsRef = useRef<Set<string>>(new Set());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const expiryNotifiedForRef = useRef<string | null>(null);
  const pulseControllerRef = useRef<SungaPulseController | null>(null);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const seenForConversationRef = useRef<string | null>(null);
  const onPeerPulseChangeRef = useRef(onPeerPulseChange);
  onPeerPulseChangeRef.current = onPeerPulseChange;
  const draftMessageRef = useRef(draftMessage);
  draftMessageRef.current = draftMessage;

  const combinedMessages = useMemo<readonly ChatMessage[]>(() => {
    if (localOutbound.length === 0) return conversation.messages;
    const optimisticAsChat: ChatMessage[] = localOutbound.map((item) => ({
      id: item.id,
      sender: 'me',
      text: item.text,
      timestamp: item.timestamp,
      createdAt: item.createdAt,
      deliveryStatus: item.deliveryStatus,
      attachments: item.attachments.length > 0 ? item.attachments : undefined,
      replyPreview: item.replyTo ?? undefined,
    }));
    return [...conversation.messages, ...optimisticAsChat];
  }, [conversation.messages, localOutbound]);

  const messageCount = combinedMessages.length;

  const scrollMessagesToBottom = useCallback(() => {
    const el = messagesScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    setAvatarFailed(false);
  }, [conversation.id, conversation.avatarUrl]);

  useEffect(() => {
    // Annuler tout envoi en cours de la conversation précédente et libérer les URLs blob
    abortControllersRef.current.forEach((ctrl) => ctrl.abort());
    abortControllersRef.current.clear();
    setPendingAttachments((prev) => {
      prev.forEach((att) => revokeAttachmentBlobUrl(att.previewUrl));
      return [];
    });
    pendingRawFilesRef.current.clear();
    setReplyTarget(null);
    setGuardWarning(null);
    setShowInfoPanel(false);
    setShowClientProfileModal(false);
    setFeedbackTarget(null);
    setLocalOutbound((prev) => {
      prev.forEach((item) =>
        item.attachments.forEach((att) => revokeAttachmentBlobUrl(att.previewUrl)),
      );
      return [];
    });
    inFlightIdsRef.current.clear();
  }, [conversation.id]);

  // Décompte fiable basé sur `suspended_until` renvoyé par le backend SUNGA GUARD.
  const suspensionRemainingMs = getSuspensionRemainingMs(
    activeSuspension?.suspendedUntil,
    nowMs,
  );
  const isSuspendedNow = Boolean(activeSuspension) && suspensionRemainingMs > 0;

  useEffect(() => {
    if (!activeSuspension?.suspendedUntil) {
      expiryNotifiedForRef.current = null;
      return;
    }
    const targetUntil = activeSuspension.suspendedUntil;
    const tick = () => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      if (getSuspensionRemainingMs(targetUntil, currentNow) <= 0) {
        if (expiryNotifiedForRef.current !== targetUntil) {
          expiryNotifiedForRef.current = targetUntil;
          onSuspensionExpired?.();
        }
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [activeSuspension?.suspendedUntil, onSuspensionExpired]);

  useEffect(() => {
    scrollMessagesToBottom();
  }, [conversation.id, messageCount, scrollMessagesToBottom]);

  useEffect(() => {
    if (externalNotice) {
      setInlineNotice(externalNotice);
    }
  }, [externalNotice]);

  useEffect(() => {
    if (!inlineNotice) return;
    const timer = window.setTimeout(() => setInlineNotice(null), 5500);
    return () => window.clearTimeout(timer);
  }, [inlineNotice]);

  // Synchronise la hauteur plein écran avec le clavier mobile (Android/iOS visualViewport)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) return;

    let prevHeight = vv.height;
    const syncViewport = () => {
      const nextHeight = Math.round(vv.height);
      const nextTop = Math.round(vv.offsetTop);
      setMobileViewportBox({ height: nextHeight, top: nextTop });
      if (nextHeight < prevHeight) {
        window.requestAnimationFrame(scrollMessagesToBottom);
      }
      prevHeight = nextHeight;
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);

    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, [scrollMessagesToBottom]);

  // Ajuste la hauteur du champ de rédaction multi-ligne sans saut visuel
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '44px';
    const maxHeight = 160;
    const nextHeight = computeComposerTextareaHeight(el.scrollHeight, 44, maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [draftMessage]);

  const isRemote = conversation.dataSource === 'supabase_remote';
  const { showState, clearState } = useSystemState();

  useEffect(() => {
    if (!isRemote || !isSupabaseConfigured()) {
      setResolvedAuthUserId(null);
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setResolvedAuthUserId(null);
      return;
    }
    let active = true;
    const applySessionUser = (
      session: {
        access_token?: string | null;
        expires_at?: number | null;
        user?: { id?: string | null; is_anonymous?: boolean | null } | null;
      } | null,
    ) => {
      if (!active) return;
      const isExpired =
        typeof session?.expires_at === 'number' && session.expires_at * 1000 <= Date.now();
      const userId =
        session &&
        typeof session.access_token === 'string' &&
        session.access_token.trim().length > 0 &&
        !isExpired &&
        session.user?.is_anonymous !== true &&
        typeof session.user?.id === 'string'
          ? session.user.id
          : null;
      setResolvedAuthUserId(userId);
    };

    void client.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) {
          applySessionUser(null);
          return;
        }
        applySessionUser(data.session ?? null);
      })
      .catch(() => {
        applySessionUser(null);
      });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        applySessionUser(null);
        return;
      }
      applySessionUser(session);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [currentUserId, isRemote]);

  useEffect(() => {
    setRemotePeerPulse(null);
    // Liste explicite des participants autorisés : échoue fermé ([]) si l'UUID du pair est absent.
    const allowedParticipantIds = conversation.participantUserId
      ? [conversation.participantUserId]
      : [];
    const controller = createSungaPulseController({
      conversationId: conversation.id,
      localUserId: resolvedAuthUserId,
      allowedParticipantIds,
      isRemote,
      onPeerStateChange: (peerState) => {
        setRemotePeerPulse(peerState);
        onPeerPulseChangeRef.current?.(conversation.id, peerState);
      },
    });
    pulseControllerRef.current = controller;
    if (draftMessageRef.current.trim().length > 0 && !activeSuspension) {
      controller.notifyTyping(true);
    }
    return () => {
      controller.dispose();
      onPeerPulseChangeRef.current?.(conversation.id, null);
      if (pulseControllerRef.current === controller) {
        pulseControllerRef.current = null;
      }
    };
  }, [conversation.id, conversation.participantUserId, isRemote, resolvedAuthUserId, activeSuspension]);

  // Signalement distinct « prépare une réponse… » fondé uniquement sur des actions réelles
  // (sélection d'un message en réponse, pièces jointes en attente ou upload actif).
  const isUploadingOutbound = useMemo(
    () =>
      localOutbound.some(
        (item) => item.deliveryStatus === 'sending' && item.attachments.length > 0,
      ),
    [localOutbound],
  );

  useEffect(() => {
    const controller = pulseControllerRef.current;
    if (!controller) return;
    if (isSuspendedNow) {
      controller.notifyPreparing(false);
      return;
    }
    if (isUploadingOutbound) {
      controller.notifyPreparing(true, 'upload');
    } else if (pendingAttachments.length > 0) {
      controller.notifyPreparing(true, 'attachment');
    } else if (replyTarget !== null) {
      controller.notifyPreparing(true, 'reply');
    } else {
      controller.notifyPreparing(false);
    }
  }, [
    conversation.id,
    conversation.participantUserId,
    resolvedAuthUserId,
    isSuspendedNow,
    isUploadingOutbound,
    pendingAttachments.length,
    replyTarget,
  ]);

  // Détection des messages entrants nouvellement arrivés pour Pulse Arrival
  // (les anciens messages d'historique ne sont pas ré-animés au montage).
  useEffect(() => {
    if (seenForConversationRef.current !== conversation.id) {
      seenForConversationRef.current = conversation.id;
      seenMessageIdsRef.current = new Set(conversation.messages.map((m) => m.id));
      setNewlyArrivedIds(new Set());
      return;
    }

    const freshIncoming: string[] = [];
    for (const msg of conversation.messages) {
      if (!seenMessageIdsRef.current.has(msg.id)) {
        seenMessageIdsRef.current.add(msg.id);
        if (msg.sender === 'them') {
          freshIncoming.push(msg.id);
        }
      }
    }

    if (freshIncoming.length > 0) {
      pulseControllerRef.current?.clearPeerActivity();
      setRemotePeerPulse(null);
      setNewlyArrivedIds((prev) => {
        const next = new Set(prev);
        for (const id of freshIncoming) next.add(id);
        return next;
      });
    }
  }, [conversation.id, conversation.messages]);

  const effectivePeerPulse: SungaPulseActivity =
    remotePeerPulse && remotePeerPulse.activity !== 'idle'
      ? remotePeerPulse.activity
      : peerPulseActivity && peerPulseActivity !== 'idle'
        ? peerPulseActivity
        : isPeerTyping
          ? 'typing'
          : 'idle';

  useEffect(() => {
    if (effectivePeerPulse !== 'idle') {
      window.requestAnimationFrame(scrollMessagesToBottom);
    }
  }, [effectivePeerPulse, scrollMessagesToBottom]);

  const reportFileValidationState = (fileName: string, errMessage: string) => {
    const classified = classifySystemError(errMessage, { scope: 'upload' });
    if (
      classified.kind === 'system_state' &&
      (classified.stateId === 'file_too_large' ||
        classified.stateId === 'unsupported_format')
    ) {
      showState(classified.stateId, {
        fileName,
        onPrimary: () => {
          clearState(classified.stateId);
          fileInputRef.current?.click();
        },
        secondaryLabel: chromeCopy.cancelLabel,
        onSecondary: () => clearState(classified.stateId),
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const nextItems: ChatAttachment[] = [];
    for (const file of Array.from(fileList)) {
      if (isRemote) {
        const remoteCheck = validateRemoteChatFile(file);
        if (!remoteCheck.valid) {
          const msg = remoteCheck.error || `Fichier non valide : ${file.name}`;
          setInlineNotice(msg);
          reportFileValidationState(file.name, msg);
          continue;
        }
      }

      const res = await prepareLocalAttachment(file);
      if (res.error) {
        setInlineNotice(res.error);
        reportFileValidationState(file.name, res.error);
      } else if (res.attachment) {
        const normalizedAttachment: ChatAttachment = isRemote
          ? { ...res.attachment, uploadStatus: 'pending_upload', uploadProgress: 0 }
          : res.attachment;
        pendingRawFilesRef.current.set(normalizedAttachment.id, file);
        nextItems.push(normalizedAttachment);
      }
    }

    if (nextItems.length > 0) {
      let exceededLimit = false;
      setPendingAttachments((prev) => {
        const seenKeys = new Set(prev.map((a) => `${a.name}:${a.size}:${a.mimeType}`));
        const unique = nextItems.filter((a) => !seenKeys.has(`${a.name}:${a.size}:${a.mimeType}`));
        const combined = [...prev, ...unique];
        if (combined.length > 10) {
          exceededLimit = true;
        }
        return combined.slice(0, 10);
      });
      if (exceededLimit) {
        setInlineNotice('Maximum 10 fichiers par message. Les fichiers supplémentaires n’ont pas été ajoutés.');
      }
    }
    e.target.value = '';
  };

  const handleRemovePendingAttachment = (attId: string) => {
    pendingRawFilesRef.current.delete(attId);
    setPendingAttachments((prev) => {
      const removed = prev.find((item) => item.id === attId);
      if (removed) {
        revokeAttachmentBlobUrl(removed.previewUrl);
      }
      return prev.filter((item) => item.id !== attId);
    });
  };

  const handleReplySelect = (msg: ChatMessage) => {
    const firstAtt = msg.attachments?.[0];
    setReplyTarget({
      id: msg.id,
      senderLabel: msg.sender === 'me' ? chatCopy.youLabel : conversation.participantName,
      text: msg.text.trim() || firstAtt?.name || chatCopy.attachmentLabel,
      attachmentKind: firstAtt?.kind,
    });
    textareaRef.current?.focus();
  };

  const executeOutboundSend = useCallback(
    async (outbound: LocalOutboundMessage, isRetry: boolean) => {
      if (inFlightIdsRef.current.has(outbound.id) || isSuspendedNow) return;
      inFlightIdsRef.current.add(outbound.id);

      const controller = new AbortController();
      abortControllersRef.current.set(outbound.id, controller);

      setLocalOutbound((prev) =>
        isRetry
          ? prev.map((item) =>
              item.id === outbound.id
                ? {
                    ...item,
                    deliveryStatus: 'sending',
                    errorMessage: undefined,
                    attachments: item.attachments.map((att) => ({
                      ...att,
                      uploadStatus:
                        att.uploadStatus === 'failed' || att.uploadStatus === 'cancelled'
                          ? 'pending_upload'
                          : att.uploadStatus,
                    })),
                  }
                : item,
            )
          : [...prev, outbound],
      );
      window.requestAnimationFrame(scrollMessagesToBottom);

      const handleProgress = (progress: ChatAttachmentUploadProgress) => {
        setLocalOutbound((prev) =>
          prev.map((item) => {
            if (item.id !== outbound.id) return item;
            const nextAtts = item.attachments.map((att, idx) =>
              idx === progress.fileIndex
                ? {
                    ...att,
                    uploadStatus: progress.status,
                    uploadProgress: progress.percent,
                    uploadedBytes: progress.loadedBytes,
                    errorMessage: progress.errorMessage,
                    tusUploadUrl: progress.tusUploadUrl ?? att.tusUploadUrl,
                    objectPath: progress.objectPath ?? att.objectPath,
                  }
                : att,
            );
            return { ...item, attachments: nextAtts };
          }),
        );
      };

      const handleCheckpoint = (fileIndex: number, entry: ChatStagedUploadResumeEntry) => {
        setLocalOutbound((prev) =>
          prev.map((item) => {
            if (item.id !== outbound.id) return item;
            return {
              ...item,
              resumeUploads: {
                ...(item.resumeUploads ?? {}),
                [fileIndex]: entry,
              },
            };
          }),
        );
      };

      try {
        const outcome = await onSendMessage(
          conversation.id,
          outbound.text,
          isRemote ? undefined : outbound.attachments,
          outbound.replyTo,
          isRemote && outbound.rawFiles.length > 0 ? outbound.rawFiles : undefined,
          outbound.clientRequestId,
          {
            signal: controller.signal,
            resumeUploads: outbound.resumeUploads,
            onUploadProgress: handleProgress,
            onUploadCheckpoint: handleCheckpoint,
          },
        );

        // En mode local (sans retour structuré), retirer le message optimiste.
        if (!outcome) {
          setLocalOutbound((prev) => {
            const doneItem = prev.find((item) => item.id === outbound.id);
            doneItem?.attachments.forEach((att) => revokeAttachmentBlobUrl(att.previewUrl));
            return prev.filter((item) => item.id !== outbound.id);
          });
          window.requestAnimationFrame(scrollMessagesToBottom);
          return;
        }

        if (outcome.status === 'sent') {
          setLocalOutbound((prev) => {
            const doneItem = prev.find((item) => item.id === outbound.id);
            doneItem?.attachments.forEach((att) => revokeAttachmentBlobUrl(att.previewUrl));
            return prev.filter((item) => item.id !== outbound.id);
          });
          setGuardWarning(null);
          window.requestAnimationFrame(scrollMessagesToBottom);
          return;
        }

        if (outcome.status === 'blocked_by_guard') {
          setLocalOutbound((prev) => {
            const doneItem = prev.find((item) => item.id === outbound.id);
            doneItem?.attachments.forEach((att) => revokeAttachmentBlobUrl(att.previewUrl));
            return prev.filter((item) => item.id !== outbound.id);
          });
          setDraftMessage(outbound.text);
          setReplyTarget(outbound.replyTo);
          setGuardWarning({
            status: 'blocked_by_guard',
            ruleCodes: outcome.ruleCodes,
            violations30d: outcome.violations30d,
            message: outcome.message,
          });
          return;
        }

        if (outcome.status === 'messaging_suspended') {
          setLocalOutbound((prev) => {
            const doneItem = prev.find((item) => item.id === outbound.id);
            doneItem?.attachments.forEach((att) => revokeAttachmentBlobUrl(att.previewUrl));
            return prev.filter((item) => item.id !== outbound.id);
          });
          setDraftMessage(outbound.text);
          setReplyTarget(outbound.replyTo);
          setGuardWarning(null);
          return;
        }

        if (outcome.errorCode === 'CANCELLED' || controller.signal.aborted) {
          setLocalOutbound((prev) => {
            const cancelledItem = prev.find((item) => item.id === outbound.id);
            cancelledItem?.attachments.forEach((att) => revokeAttachmentBlobUrl(att.previewUrl));
            return prev.filter((item) => item.id !== outbound.id);
          });
          return;
        }

        // Échec technique / réseau : la bulle reste dans la discussion avec « Échec · Réessayer »
        // et conserve le même `clientRequestId` + fichiers + session TUS pour reprise résumable.
        const errMsg =
          outcome.errorCode === 'NETWORK_ERROR'
            ? getGuardNetworkErrorMessage(language)
            : outcome.error;
        setLocalOutbound((prev) =>
          prev.map((item) =>
            item.id === outbound.id
              ? { ...item, deliveryStatus: 'failed', errorMessage: errMsg }
              : item,
          ),
        );
      } catch {
        if (controller.signal.aborted) {
          setLocalOutbound((prev) => {
            const cancelledItem = prev.find((item) => item.id === outbound.id);
            cancelledItem?.attachments.forEach((att) => revokeAttachmentBlobUrl(att.previewUrl));
            return prev.filter((item) => item.id !== outbound.id);
          });
          return;
        }
        setLocalOutbound((prev) =>
          prev.map((item) =>
            item.id === outbound.id
              ? {
                  ...item,
                  deliveryStatus: 'failed',
                  errorMessage: getGuardNetworkErrorMessage(language),
                }
              : item,
          ),
        );
      } finally {
        abortControllersRef.current.delete(outbound.id);
        inFlightIdsRef.current.delete(outbound.id);
      }
    },
    [conversation.id, isRemote, isSuspendedNow, language, onSendMessage, scrollMessagesToBottom],
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspendedNow) return;

    const trimmed = draftMessage.trim();
    if (!trimmed && pendingAttachments.length === 0) return;

    const attachmentsToSend = [...pendingAttachments];
    const rawFilesToSend: File[] = attachmentsToSend
      .map((att) => pendingRawFilesRef.current.get(att.id))
      .filter((file): file is File => Boolean(file));
    const replyToSend = replyTarget;

    const now = new Date();
    const clientRequestId = createClientRequestId();
    const outbound: LocalOutboundMessage = {
      id: `local-${clientRequestId}`,
      clientRequestId,
      text: trimmed,
      attachments: attachmentsToSend,
      rawFiles: rawFilesToSend,
      replyTo: replyToSend,
      createdAt: now.toISOString(),
      timestamp: now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      deliveryStatus: 'sending',
    };

    // Le compositeur est libéré immédiatement : envoyer des textes reste instantané pendant un upload.
    setDraftMessage('');
    pulseControllerRef.current?.notifyMessageSent();
    setPendingAttachments([]);
    pendingRawFilesRef.current.clear();
    setReplyTarget(null);
    setGuardWarning(null);

    void executeOutboundSend(outbound, false);
  };

  const handleRetryMessage = useCallback(
    (msg: ChatMessage) => {
      const target = localOutbound.find((item) => item.id === msg.id && item.deliveryStatus === 'failed');
      if (!target) return;
      void executeOutboundSend(target, true);
    },
    [executeOutboundSend, localOutbound],
  );

  const handleCancelUpload = useCallback((msg: ChatMessage) => {
    const controller = abortControllersRef.current.get(msg.id);
    if (controller) {
      controller.abort();
    } else {
      setLocalOutbound((prev) => {
        const cancelledItem = prev.find((item) => item.id === msg.id);
        cancelledItem?.attachments.forEach((att) => revokeAttachmentBlobUrl(att.previewUrl));
        return prev.filter((item) => item.id !== msg.id);
      });
    }
  }, []);

  const availabilityLabel = resolveConversationAvailability(conversation);
  const isAvailable = availabilityLabel === 'Disponible';
  const roleLabel = formatParticipantRoleLabel(conversation.participantRole);
  const accountTypeTag =
    conversation.participantAccountType === 'provider'
      ? chatCopy.providerRole
      : conversation.participantAccountType === 'client'
        ? chatCopy.clientRole
        : '';
  const baseSubtitle = roleLabel || accountTypeTag;
  const localizedAvailability = isAvailable ? chatCopy.availableLabel : availabilityLabel ?? '';
  const subtitleLabel = baseSubtitle
    ? isAvailable
      ? `${baseSubtitle} · ${chatCopy.availableLabel}`
      : baseSubtitle
    : localizedAvailability;

  const isClientCorrespondent =
    conversation.participantAccountType === 'client' ||
    (!conversation.participantAccountType && roleLabel.toLowerCase() === 'client');

  const handleOpenCorrespondentPublicProfile = useCallback(() => {
    if (!isClientCorrespondent && onOpenProviderProfile) {
      onOpenProviderProfile(buildCorrespondentProviderPayload(conversation));
      return;
    }
    setShowClientProfileModal(true);
  }, [conversation, isClientCorrespondent, onOpenProviderProfile]);

  const canSend =
    !isSuspendedNow && canSendMessageDraft(draftMessage, pendingAttachments.length);
  const guardNoticeLines = guardWarning
    ? getGuardNoticeLines(language, guardWarning.violations30d)
    : null;
  const suspendedLines =
    isSuspendedNow && activeSuspension
      ? getGuardSuspendedLines(activeSuspension.suspendedUntil, language, nowMs)
      : null;

  return (
    <div
      role="region"
      aria-label={chatCopy.conversationWithTpl.replace('{name}', conversation.participantName)}
      style={
        mobileViewportBox
          ? {
              height: `${mobileViewportBox.height}px`,
              top: `${mobileViewportBox.top}px`,
              bottom: 'auto',
            }
          : undefined
      }
      className="sunga-discussion-shell fixed inset-0 z-40 flex h-[100dvh] flex-col overflow-hidden text-[16px] leading-[1.4] text-[#151210] dark:text-[#FFFFFF]"
    >
      {/* En-tête pilule flottant : l'en-tête complet ouvre directement le profil public */}
      <div className="mx-auto w-full max-w-[760px] shrink-0">
        <header className="mx-[10px] mt-[max(10px,env(safe-area-inset-top))] flex items-center gap-[10px] rounded-full bg-[#fffffff2] px-[10px] py-[9px] shadow-[0_4px_18px_#5a2d0a1f] dark:bg-[#151515f2] dark:shadow-[0_4px_18px_rgba(0,0,0,0.45)]">
          <button
            type="button"
            onClick={onBack}
            aria-label={chatCopy.backBtn}
            className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151210] transition-transform hover:bg-[#5a2d0a0f] active:scale-90 focus-visible:outline-[3px] focus-visible:outline-[#b85c17] motion-reduce:transition-none dark:text-[#FFFFFF] dark:hover:bg-[#FFFFFF]/10"
          >
            <ChevronLeft className="h-[23px] w-[23px] rtl:rotate-180" strokeWidth={1.8} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleOpenCorrespondentPublicProfile}
            aria-label={chatCopy.viewPublicProfileTpl.replace('{name}', conversation.participantName)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-[10px] rounded-full py-0.5 text-start transition-colors hover:bg-[#5a2d0a08] focus-visible:outline-[3px] focus-visible:outline-[#b85c17] dark:hover:bg-[#FFFFFF]/5"
          >
            <div className="relative flex h-[46px] w-[46px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#171514] text-[16px] font-bold text-[#FFFFFF] dark:bg-[#2A2623]">
              {conversation.avatarUrl && !avatarFailed ? (
                <img
                  src={conversation.avatarUrl}
                  alt={conversation.participantName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{conversation.initials}</span>
              )}
              {isAvailable ? (
                <span
                  aria-label={chatCopy.availableLabel}
                  className="absolute end-0.5 bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#FFFFFF] bg-[#f5780a] dark:border-[#151515]"
                />
              ) : null}
            </div>

            <div className="min-w-0 flex-1">
              <UserDisplayName
                name={conversation.participantName}
                isVerified={conversation.isVerified === true}
                size="md"
                nameClassName="block truncate text-[19px] font-bold leading-[1.2] text-[#151210] dark:text-[#FFFFFF]"
              />
              {effectivePeerPulse !== 'idle' ? (
                <SungaPulseHeaderStatus activity={effectivePeerPulse} />
              ) : subtitleLabel ? (
                <small className="block truncate text-[14px] leading-[1.25] text-[#5f554d] dark:text-[#BDB5AE]">
                  {subtitleLabel}
                </small>
              ) : null}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowInfoPanel(true)}
            aria-label={chatCopy.optionsBtn}
            aria-expanded={showInfoPanel}
            className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151210] transition-transform hover:bg-[#5a2d0a0f] active:scale-90 focus-visible:outline-[3px] focus-visible:outline-[#b85c17] motion-reduce:transition-none dark:text-[#FFFFFF] dark:hover:bg-[#FFFFFF]/10"
          >
            <MoreHorizontal className="h-[23px] w-[23px]" strokeWidth={2.6} aria-hidden="true" />
          </button>
        </header>
      </div>

      {cayoAi ? (
        <CayoAiChatBar conversationId={conversation.id} integration={cayoAi} />
      ) : null}

      {inlineNotice ? (
        <div
          role="status"
          className="mx-auto mt-2 w-full max-w-[740px] shrink-0 px-[10px]"
        >
          <div className="rounded-full bg-[#fffaf5]/95 px-4 py-1.5 text-center text-[13px] font-semibold text-[#151210] shadow-[0_2px_10px_#5a2d0a1a] dark:bg-[#241B14]/95 dark:text-[#FFFFFF]">
            {inlineNotice}
          </div>
        </div>
      ) : null}

      {/* Flux des messages sur le fond Okapi voilé */}
      <main
        ref={messagesScrollRef}
        className="mx-auto flex w-full max-w-[760px] flex-1 flex-col gap-[4px] overflow-y-auto overscroll-contain px-[12px] py-[14px]"
      >
        {hasMoreMessages && onLoadOlderMessages ? (
          <div className="mb-2 flex justify-center">
            <button
              type="button"
              disabled={isLoadingOlder}
              onClick={onLoadOlderMessages}
              className="inline-flex min-h-[32px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#fffd] px-3.5 py-1 text-[13px] font-medium text-[#4a413a] shadow-[0_1px_4px_#5a2d0a1a] hover:bg-[#FFFFFF] focus-visible:outline-[3px] focus-visible:outline-[#b85c17] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#242424dd] dark:text-[#E5E0DA]"
            >
              {isLoadingOlder ? (
                <SungaLoader variant="inline" label={chatCopy.loadingOlder} />
              ) : (
                chatCopy.loadOlder
              )}
            </button>
          </div>
        ) : null}

        {combinedMessages.length === 0 && effectivePeerPulse === 'idle' ? (
          <div className="my-auto flex justify-center py-12">
            <span className="rounded-full bg-[#fffd] px-4 py-2 text-[14px] font-medium text-[#4a413a] shadow-[0_1px_4px_#5a2d0a1a] dark:bg-[#242424dd] dark:text-[#E5E0DA]">
              {chatCopy.noMessagesYet}
            </span>
          </div>
        ) : (
          combinedMessages.map((msg, idx) => {
            const prevMsg = idx > 0 ? combinedMessages[idx - 1] : null;
            const currentDateLabel = getMessageDateLabel(msg);
            const prevDateLabel = prevMsg ? getMessageDateLabel(prevMsg) : null;
            const showDateSeparator = currentDateLabel !== prevDateLabel;
            const isSenderSwitch = Boolean(prevMsg && !showDateSeparator && prevMsg.sender !== msg.sender);

            return (
              <React.Fragment key={msg.id}>
                {showDateSeparator ? (
                  <div className="my-[10px] self-center rounded-full bg-[#fffd] px-[12px] py-[4px] text-[13px] font-medium text-[#4a413a] shadow-[0_1px_2px_#5a2d0a14] dark:bg-[#242424dd] dark:text-[#E5E0DA]">
                    {currentDateLabel}
                  </div>
                ) : null}
                <WebMessageBubble
                  message={msg}
                  translation={translationsByMessageId?.[msg.id] ?? null}
                  isSenderSwitch={isSenderSwitch}
                  isNewlyArrived={newlyArrivedIds.has(msg.id)}
                  isCayoAiMessage={Boolean(
                    cayoAi &&
                      msg.sender === 'me' &&
                      (cayoAi.runsByMessageId[msg.id] || msg.messageType === 'cayo_ai'),
                  )}
                  cayoAiFeedbackRating={cayoAi?.feedbackByMessageId[msg.id]?.rating ?? null}
                  onEvaluateCayoAi={
                    cayoAi
                      ? (targetMsg, rating) =>
                          setFeedbackTarget({ message: targetMsg, rating })
                      : undefined
                  }
                  onPreviewImage={(att) => {
                    if (isSafePreviewableImageAttachment(att) && (att.signedUrl ?? att.previewUrl)) {
                      setPreviewImage(att);
                    }
                  }}
                  onReply={handleReplySelect}
                  onRequestSignedUrl={onRequestSignedUrl}
                  onRetryMessage={handleRetryMessage}
                  onCancelUpload={handleCancelUpload}
                />
              </React.Fragment>
            );
          })
        )}

        <SungaPulseActivityZone
          activity={effectivePeerPulse}
          participantName={conversation.participantName}
        />
      </main>

      {/* Compositeur pilule flottant transparent + états SUNGA GUARD */}
      <div className="mx-auto w-full max-w-[760px] shrink-0">
        {suspendedLines ? (
          <div
            role="alert"
            className="mx-[10px] mb-1.5 flex items-start gap-2.5 rounded-2xl border border-[#f5780a]/30 bg-[#fffaf5]/95 px-3.5 py-2.5 text-[#151210] shadow-[0_2px_12px_#5a2d0a1f] dark:border-[#f5780a]/35 dark:bg-[#241B14]/95 dark:text-[#FFFFFF]"
          >
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#f5780a]" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-0.5 text-[13px] leading-relaxed">
              <p className="font-semibold">{suspendedLines[0]}</p>
              <p className="text-[#5f554d] dark:text-[#D4D4D4]">{suspendedLines[1]}</p>
            </div>
          </div>
        ) : null}

        {!isSuspendedNow && guardNoticeLines ? (
          <div
            role="alert"
            className="mx-[10px] mb-1.5 flex items-start justify-between gap-2.5 rounded-2xl border border-[#f5780a]/30 bg-[#fffaf5]/95 px-3.5 py-2.5 text-[#151210] shadow-[0_2px_12px_#5a2d0a1f] dark:border-[#f5780a]/35 dark:bg-[#241B14]/95 dark:text-[#FFFFFF]"
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#f5780a]" aria-hidden="true" />
              <div className="min-w-0 space-y-0.5 text-[13px] leading-relaxed">
                {guardNoticeLines.map((line, index) => (
                  <p
                    key={index}
                    className={index === 0 ? 'font-semibold' : 'text-[#5f554d] dark:text-[#D4D4D4]'}
                  >
                    {line}
                  </p>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGuardWarning(null)}
              aria-label={guardCopy.closeNoticeLabel}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#5f554d] hover:bg-[#f5780a]/15 focus-visible:outline-[3px] focus-visible:outline-[#b85c17] dark:text-[#BDB5AE]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {replyTarget ? (
          <div className="mx-[10px] mb-1 flex items-center justify-between gap-2 rounded-2xl bg-[#fffffff2] px-3.5 py-2 shadow-[0_2px_10px_#5a2d0a1a] dark:bg-[#1E1E1Ef2]">
            <div className="min-w-0 flex-1 border-s-2 border-[#f5780a] ps-2.5">
              <p className="truncate text-[13px] font-bold text-[#151210] dark:text-[#FFFFFF]">
                {chatCopy.replyToTpl.replace('{name}', replyTarget.senderLabel)}
              </p>
              <p className="truncate text-[13px] text-[#5f554d] dark:text-[#BDB5AE]">
                {replyTarget.text}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              aria-label={chatCopy.cancelReply}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151210] hover:bg-[#5a2d0a12] focus-visible:outline-[3px] focus-visible:outline-[#b85c17] dark:text-[#FFFFFF]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {pendingAttachments.length > 0 ? (
          <div
            aria-label={chatCopy.pendingAttachmentsAria}
            className="mx-[10px] mb-1 flex gap-2 overflow-x-auto rounded-2xl bg-[#fffffff2] p-2 shadow-[0_2px_10px_#5a2d0a1a] dark:bg-[#1E1E1Ef2]"
          >
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="flex max-w-[230px] shrink-0 items-center gap-2 rounded-xl border border-[#ecd9c6] bg-[#fffaf5] p-1.5 dark:border-[#333333] dark:bg-[#242424]"
              >
                {isSafePreviewableImageAttachment(att) && att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="h-9 w-9 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FFF4EB] text-[#f5780a] dark:bg-[#2B1D12]">
                    {att.kind === 'video' ? (
                      <Film className="h-4 w-4" aria-hidden="true" />
                    ) : att.kind === 'audio' ? (
                      <FileAudio className="h-4 w-4" aria-hidden="true" />
                    ) : att.kind === 'pdf' || att.kind === 'word' ? (
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    ) : att.kind === 'archive' ? (
                      <FileArchive className="h-4 w-4" aria-hidden="true" />
                    ) : att.kind === 'code' ? (
                      <FileCode className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <File className="h-4 w-4" aria-hidden="true" />
                    )}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-semibold text-[#151210] dark:text-[#FFFFFF]">
                    {att.name}
                  </p>
                  <p className="text-[11px] text-[#6f655d] dark:text-[#A3A3A3]">
                    {formatFileSize(att.size)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleRemovePendingAttachment(att.id)}
                  aria-label={`${chatCopy.deleteBtn}: ${att.name}`}
                  className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#ecd9c6]/60 text-[#151210] hover:bg-[#171514] hover:text-[#FFFFFF] focus-visible:outline-[3px] focus-visible:outline-[#b85c17] dark:bg-[#333333] dark:text-[#FFFFFF]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <form
          onSubmit={handleSend}
          className="flex items-end gap-[8px] px-[10px] pt-[8px] pb-[calc(10px+env(safe-area-inset-bottom))]"
        >
          <div className="flex min-w-0 flex-1 items-end rounded-[26px] bg-[#FFFFFF] px-[6px] py-[4px] shadow-[0_4px_18px_#5a2d0a1f] dark:bg-[#1E1E1E] dark:shadow-[0_4px_18px_rgba(0,0,0,0.45)]">
            <label
              aria-label={chatCopy.attachmentLabel}
              title={chatCopy.attachmentLabel}
              className={`grid shrink-0 place-items-center rounded-full p-[8px] focus-within:outline-[3px] focus-within:outline-[#b85c17] ${
                isSuspendedNow
                  ? 'cursor-not-allowed text-[#9E9E9E]'
                  : 'cursor-pointer text-[#151210] hover:bg-[#5a2d0a0f] dark:text-[#FFFFFF] dark:hover:bg-[#FFFFFF]/10'
              }`}
            >
              <Plus className="h-[23px] w-[23px]" strokeWidth={1.8} aria-hidden="true" />
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ALLOWED_CHAT_FILE_ACCEPT}
                className="sr-only"
                onChange={(e) => void handleFileChange(e)}
                disabled={isSuspendedNow}
                aria-label={chatCopy.attachmentLabel}
              />
            </label>

            <textarea
              ref={textareaRef}
              value={draftMessage}
              disabled={isSuspendedNow}
              onChange={(e) => {
                const nextValue = e.target.value;
                setDraftMessage(nextValue);
                pulseControllerRef.current?.notifyTyping(nextValue.trim().length > 0);
                if (guardWarning) setGuardWarning(null);
              }}
              onFocus={() => window.setTimeout(scrollMessagesToBottom, 120)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend(e);
                }
              }}
              placeholder={
                isSuspendedNow ? guardCopy.composerSuspendedPlaceholder : chatCopy.writeBtn
              }
              aria-label={chatCopy.writeBtn}
              rows={1}
              autoComplete="off"
              className="min-h-[44px] max-h-[160px] min-w-0 flex-1 resize-none border-0 bg-transparent px-[8px] py-[10px] text-[17px] leading-[1.4] text-[#151210] placeholder:text-[#6f655d] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:text-[#FFFFFF] dark:placeholder:text-[#A3A3A3]"
            />
          </div>

          <button
            type="submit"
            disabled={!canSend}
            aria-label={chatCopy.writeBtn}
            className={`grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-[#f5780a] text-[#FFFFFF] shadow-[0_4px_18px_#5a2d0a1f] transition-transform active:scale-90 focus-visible:outline-[3px] focus-visible:outline-[#b85c17] motion-reduce:transition-none ${
              canSend
                ? 'cursor-pointer hover:bg-[#e56d00]'
                : 'cursor-default opacity-90'
            }`}
          >
            <ArrowUp className="h-[23px] w-[23px]" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </form>
      </div>

      {/* Panneau d'options & missions associées */}
      <ChatCorrespondentPanel
        isOpen={showInfoPanel}
        conversation={conversation}
        onClose={() => setShowInfoPanel(false)}
        onOpenProviderProfile={onOpenProviderProfile}
        onOpenClientProfile={() => setShowClientProfileModal(true)}
        onOpenMissionDetail={onOpenMissionDetail}
        onRequestMissionQuote={onRequestMissionQuote}
        onToggleArchive={onToggleArchive}
        onToggleMute={onToggleMute}
        onMarkAsRead={onMarkAsRead}
      />

      {/* Profil public d'un correspondant client (ou fallback public sans email ni téléphone) */}
      <ChatClientProfileModal
        isOpen={showClientProfileModal}
        conversation={conversation}
        onClose={() => setShowClientProfileModal(false)}
        onToggleMute={onToggleMute}
        onMarkAsRead={onMarkAsRead}
      />

      {cayoAi && feedbackTarget ? (
        <CayoAiFeedbackSheet
          isOpen
          originalResponse={feedbackTarget.message.text}
          conversationId={conversation.id}
          messageId={feedbackTarget.message.id}
          runId={cayoAi.runsByMessageId[feedbackTarget.message.id]?.id ?? null}
          initialRating={feedbackTarget.rating}
          onClose={() => setFeedbackTarget(null)}
          onSubmit={cayoAi.onSubmitFeedback}
        />
      ) : null}

      {/* Aperçu photo raster sûre agrandie */}
      {previewImage && isSafePreviewableImageAttachment(previewImage) && previewImage.previewUrl ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewImage.name}
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#171514]/88 p-4"
        >
          <div
            className="relative max-h-[85dvh] max-w-2xl overflow-hidden rounded-2xl border border-[#FFFFFF]/20 bg-[#171514]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              aria-label={chromeCopy.closeLabel}
              className="absolute top-3 end-3 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#171514]/80 text-[#FFFFFF] hover:bg-[#f5780a] focus-visible:outline-[3px] focus-visible:outline-[#b85c17]"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={previewImage.previewUrl}
              alt={previewImage.name}
              className="max-h-[76dvh] w-auto object-contain"
            />
            <div className="flex items-center justify-between gap-3 bg-[#171514] px-4 py-2.5 text-[13px] text-[#FFFFFF]">
              <span className="truncate font-semibold">{previewImage.name}</span>
              <span className="shrink-0 text-[#d9cfc7]">{formatFileSize(previewImage.size)}</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
