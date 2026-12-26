import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  File,
  FileAudio,
  FileText,
  Film,
  Info,
  Paperclip,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  ALLOWED_CHAT_FILE_ACCEPT,
  formatFileSize,
  prepareLocalAttachment,
} from '../../chat/chatAttachmentUtils';
import { ChatAttachment, ChatReplyPreview } from '../../chat/chatTypes';
import {
  CHAT_DIRECT_UPLOAD_DISABLED_MESSAGE,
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
import { useSungaI18n } from '../../i18n';
import { MessageTranslationMap } from '../../chat/sungaLingua';
import { ChatMessage, DemoConversation, DemoProvider } from '../../data/sungaMockData';
import {
  canSendMessageDraft,
  computeComposerTextareaHeight,
  getMessageDateLabel,
  resolveConversationAvailability,
} from '../../utils/sungaLogic';
import { UserDisplayName } from '../UserDisplayName';
import { ChatCorrespondentPanel } from './ChatCorrespondentPanel';
import { WebMessageBubble } from './WebMessageBubble';
import { SungaLoader } from '../SungaLoader';
import { classifySystemError, useSystemState } from '../../systemStates';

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
  ) => Promise<SungaGuardSendOutcome | void> | SungaGuardSendOutcome | void;
  onMarkAsRead: (conversationId: string) => void;
  onToggleArchive: (conversationId: string, archived: boolean) => void;
  onToggleMute: (conversationId: string) => void;
  onOpenProviderProfile?: (provider: DemoProvider) => void;
  onOpenMissionDetail?: (missionId: string) => void;
  onRequestMissionQuote?: (provider: DemoProvider) => void;
  onRequestSignedUrl?: (attachment: ChatAttachment) => void;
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
}) => {
  const { language } = useSungaI18n();
  const guardCopy = getGuardCopy(language);
  const [draftMessage, setDraftMessage] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<readonly ChatAttachment[]>([]);
  const [replyTarget, setReplyTarget] = useState<ChatReplyPreview | null>(null);
  const [showInfoPanel, setShowInfoPanel] = useState(false);
  const [previewImage, setPreviewImage] = useState<ChatAttachment | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [guardWarning, setGuardWarning] = useState<SungaGuardBlockInfo | null>(null);
  const [technicalError, setTechnicalError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [mobileViewportBox, setMobileViewportBox] = useState<{
    height: number;
    top: number;
  } | null>(null);

  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isSendingRef = useRef(false);
  const pendingAttemptRef = useRef<{ signature: string; requestId: string } | null>(null);
  const expiryNotifiedForRef = useRef<string | null>(null);

  const messageCount = conversation.messages.length;

  const scrollMessagesToBottom = useCallback(() => {
    const el = messagesScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    setAvatarFailed(false);
  }, [conversation.id, conversation.avatarUrl]);

  useEffect(() => {
    setPendingAttachments([]);
    setReplyTarget(null);
    setGuardWarning(null);
    setTechnicalError(null);
    pendingAttemptRef.current = null;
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

  // Synchronise précisément la hauteur plein écran avec le clavier mobile (Android/iOS visualViewport)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) return;

    let prevHeight = vv.height;
    const syncViewport = () => {
      if (window.innerWidth >= 1024) {
        setMobileViewportBox(null);
        return;
      }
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
    el.style.height = '40px';
    const nextHeight = computeComposerTextareaHeight(el.scrollHeight, 40, 112);
    el.style.height = `${nextHeight}px`;
  }, [draftMessage]);

  const isRemote = conversation.dataSource === 'supabase_remote';
  const { showState, clearState } = useSystemState();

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
        secondaryLabel: 'Annuler',
        onSecondary: () => clearState(classified.stateId),
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    // Interdiction absolue d'upload direct vers `sunga-chat-files` en mode distant.
    if (isRemote) {
      setInlineNotice(CHAT_DIRECT_UPLOAD_DISABLED_MESSAGE);
      e.target.value = '';
      return;
    }

    const nextItems: ChatAttachment[] = [];
    for (const file of Array.from(fileList)) {
      const res = await prepareLocalAttachment(file);
      if (res.error) {
        setInlineNotice(res.error);
        reportFileValidationState(file.name, res.error);
      } else if (res.attachment) {
        nextItems.push(res.attachment);
      }
    }

    if (nextItems.length > 0) {
      setPendingAttachments((prev) => [...prev, ...nextItems]);
    }
    e.target.value = '';
  };

  const handleRemovePendingAttachment = (attId: string) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== attId));
  };

  const handleReplySelect = (msg: ChatMessage) => {
    const firstAtt = msg.attachments?.[0];
    setReplyTarget({
      id: msg.id,
      senderLabel: msg.sender === 'me' ? 'Vous' : conversation.participantName,
      text: msg.text.trim() || firstAtt?.name || 'Pièce jointe',
      attachmentKind: firstAtt?.kind,
    });
    textareaRef.current?.focus();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSendingRef.current || isSuspendedNow) return;

    const trimmed = draftMessage.trim();
    if (!trimmed && pendingAttachments.length === 0) return;

    // En mode distant, aucun envoi direct de fichiers tant que le pipeline OCR n'est pas actif.
    if (isRemote && pendingAttachments.length > 0) {
      setInlineNotice(CHAT_DIRECT_UPLOAD_DISABLED_MESSAGE);
      return;
    }

    // Identifiant UUID stable pour les nouvelles tentatives techniques du même envoi.
    const signature = `${conversation.id}::${replyTarget?.id ?? ''}::${trimmed}`;
    if (!pendingAttemptRef.current || pendingAttemptRef.current.signature !== signature) {
      pendingAttemptRef.current = {
        signature,
        requestId: createClientRequestId(),
      };
    }
    const clientRequestId = pendingAttemptRef.current.requestId;

    isSendingRef.current = true;
    setIsSending(true);
    setTechnicalError(null);

    try {
      const outcome = await onSendMessage(
        conversation.id,
        trimmed,
        isRemote ? undefined : pendingAttachments,
        replyTarget,
        undefined,
        clientRequestId,
      );

      // En mode local (sans retour structuré), conserver le comportement démo historique.
      if (!outcome) {
        if (!isRemote) {
          setDraftMessage('');
          setPendingAttachments([]);
          setReplyTarget(null);
          pendingAttemptRef.current = null;
          window.requestAnimationFrame(scrollMessagesToBottom);
        }
        return;
      }

      if (outcome.status === 'sent') {
        setDraftMessage('');
        setPendingAttachments([]);
        setReplyTarget(null);
        setGuardWarning(null);
        setTechnicalError(null);
        pendingAttemptRef.current = null;
        window.requestAnimationFrame(scrollMessagesToBottom);
        return;
      }

      if (outcome.status === 'blocked_by_guard') {
        // Ne JAMAIS effacer le texte saisi afin de permettre la correction.
        // Générer un nouvel identifiant pour la tentative modifiée suivante.
        pendingAttemptRef.current = null;
        setGuardWarning({
          status: 'blocked_by_guard',
          ruleCodes: outcome.ruleCodes,
          violations30d: outcome.violations30d,
          message: outcome.message,
        });
        setTechnicalError(null);
        return;
      }

      if (outcome.status === 'messaging_suspended') {
        pendingAttemptRef.current = null;
        setGuardWarning(null);
        setTechnicalError(null);
        return;
      }

      // Erreur technique / réseau : distincte d'une sanction de messagerie.
      // On conserve le texte ET `clientRequestId` pour une reprise idempotente.
      setTechnicalError(
        outcome.errorCode === 'NETWORK_ERROR'
          ? getGuardNetworkErrorMessage(language)
          : outcome.error,
      );
    } catch {
      setTechnicalError(getGuardNetworkErrorMessage(language));
    } finally {
      isSendingRef.current = false;
      setIsSending(false);
    }
  };

  const availabilityLabel = resolveConversationAvailability(conversation);
  const isAvailable = availabilityLabel === 'Disponible';
  const canSend =
    !isSuspendedNow &&
    !isSending &&
    canSendMessageDraft(draftMessage, isRemote ? 0 : pendingAttachments.length);
  const guardNoticeLines = guardWarning
    ? getGuardNoticeLines(language, guardWarning.violations30d)
    : null;
  const suspendedLines = isSuspendedNow && activeSuspension
    ? getGuardSuspendedLines(activeSuspension.suspendedUntil, language, nowMs)
    : null;

  return (
    <div
      role="region"
      aria-label={`Conversation avec ${conversation.participantName}`}
      style={
        mobileViewportBox
          ? {
              height: `${mobileViewportBox.height}px`,
              top: `${mobileViewportBox.top}px`,
              bottom: 'auto',
            }
          : undefined
      }
      className="fixed inset-x-0 top-0 bottom-0 z-40 flex flex-col overflow-hidden bg-[#FFFFFF] dark:bg-[#151515] text-[#151515] dark:text-[#FFFFFF] lg:static lg:mx-auto lg:h-[calc(100dvh-2rem)] lg:max-w-4xl lg:border-x lg:border-[#EFEFEF] dark:lg:border-[#2A2A2A]"
    >
      {/* En-tête épuré et compact */}
      <header className="flex min-h-[56px] shrink-0 items-center justify-between gap-2 border-b border-[#EFEFEF] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#151515] px-2 py-1.5 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour aux conversations"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#F4F4F5] dark:hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-[#FF7A00]"
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setShowInfoPanel(true)}
            className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl px-1 py-1 text-start transition-opacity hover:opacity-80"
          >
            <div className="relative flex h-[44px] w-[44px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#151515] dark:bg-[#2A2A2A] text-[0.875rem] font-bold text-[#FFFFFF]">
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
                  aria-label="Disponible"
                  className="absolute end-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[#FFFFFF] dark:border-[#151515] bg-[#FF7A00]"
                />
              ) : null}
            </div>

            <div className="min-w-0 flex-1">
              <UserDisplayName
                name={conversation.participantName}
                isVerified={conversation.isVerified === true}
                size="md"
                nameClassName="text-[0.9375rem] leading-tight font-bold text-[#151515] dark:text-[#FFFFFF]"
              />
              {availabilityLabel ? (
                <p
                  className={`mt-0.5 truncate text-[0.75rem] leading-tight font-medium ${
                    isAvailable
                      ? 'text-[#FF7A00]'
                      : 'text-[#6E6E6E] dark:text-[#A3A3A3]'
                  }`}
                >
                  {availabilityLabel}
                </p>
              ) : null}
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowInfoPanel(true)}
          aria-label="Informations du correspondant"
          aria-expanded={showInfoPanel}
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#F4F4F5] dark:hover:bg-[#242424] hover:text-[#FF7A00] focus-visible:outline-2 focus-visible:outline-[#FF7A00]"
        >
          <Info className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      {inlineNotice ? (
        <div
          role="status"
          className="shrink-0 border-b border-[#FF7A00]/30 bg-[#FFF4EB] dark:bg-[#241B14] px-4 py-1.5 text-center text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
        >
          {inlineNotice}
        </div>
      ) : null}

      {/* Zone de discussion fluide */}
      <div
        ref={messagesScrollRef}
        style={{
          backgroundImage: `url('/assets/aistudio/fond-okapi-sunga-clair.png')`,
          backgroundSize: 'cover',
          backgroundPosition: 'bottom right',
          backgroundRepeat: 'no-repeat',
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-5 dark:[background-image:url('/assets/aistudio/fond-okapi-sunga-sombre.png')]"
      >
        {hasMoreMessages && onLoadOlderMessages ? (
          <div className="mb-3 flex justify-center">
            <button
              type="button"
              disabled={isLoadingOlder}
              onClick={onLoadOlderMessages}
              className="inline-flex min-h-[32px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#F3F3F3] px-3.5 py-1 text-[0.75rem] font-semibold text-[#151515] hover:bg-[#E5E5E5] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#242424] dark:text-[#FFFFFF]"
            >
              {isLoadingOlder ? (
                <SungaLoader variant="inline" label="Chargement des messages précédents" />
              ) : (
                'Charger les messages précédents'
              )}
            </button>
          </div>
        ) : null}

        {conversation.messages.length === 0 ? (
          <div className="py-12 text-center text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Aucun message pour le moment.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {conversation.messages.map((msg, idx) => {
              const currentDateLabel = getMessageDateLabel(msg);
              const prevDateLabel =
                idx > 0 ? getMessageDateLabel(conversation.messages[idx - 1]) : null;
              const showDateSeparator = currentDateLabel !== prevDateLabel;

              return (
                <React.Fragment key={msg.id}>
                  {showDateSeparator ? (
                    <div className="my-1.5 flex items-center justify-center">
                      <span className="rounded-full bg-[#F3F3F3] dark:bg-[#242424] px-2.5 py-0.5 text-[0.6875rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                        {currentDateLabel}
                      </span>
                    </div>
                  ) : null}
                  <WebMessageBubble
                    message={msg}
                    translation={translationsByMessageId?.[msg.id] ?? null}
                    onPreviewImage={(att) => setPreviewImage(att)}
                    onReply={handleReplySelect}
                    onRequestSignedUrl={onRequestSignedUrl}
                  />
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      {/* Zone de rédaction compacte + états SUNGA GUARD */}
      <div className="shrink-0 border-t border-[#EFEFEF] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#151515] pb-[env(safe-area-inset-bottom)]">
        {suspendedLines ? (
          <div
            role="alert"
            className="mx-2.5 mt-2 mb-1 flex items-start gap-2.5 rounded-2xl border border-[#FF7A00]/30 bg-[#FFF8F2] px-3.5 py-2.5 text-[#151515] sm:mx-4 dark:border-[#FF7A00]/35 dark:bg-[#241B14] dark:text-[#FFFFFF]"
          >
            <Clock
              className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-0.5 text-[0.8125rem] leading-relaxed">
              <p className="font-medium text-[#151515] dark:text-[#FFFFFF]">
                {suspendedLines[0]}
              </p>
              <p className="text-[#525252] dark:text-[#D4D4D4]">
                {suspendedLines[1]}
              </p>
            </div>
          </div>
        ) : null}

        {!isSuspendedNow && guardNoticeLines ? (
          <div
            role="alert"
            className="mx-2.5 mt-2 mb-1 flex items-start justify-between gap-2.5 rounded-2xl border border-[#FF7A00]/30 bg-[#FFF8F2] px-3.5 py-2.5 text-[#151515] sm:mx-4 dark:border-[#FF7A00]/35 dark:bg-[#241B14] dark:text-[#FFFFFF]"
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]"
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-0.5 text-[0.8125rem] leading-relaxed">
                {guardNoticeLines.map((line, index) => (
                  <p
                    key={index}
                    className={
                      index === 0
                        ? 'font-medium text-[#151515] dark:text-[#FFFFFF]'
                        : 'text-[#525252] dark:text-[#D4D4D4]'
                    }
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
              className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] hover:bg-[#FF7A00]/15 hover:text-[#151515] dark:text-[#A3A3A3] dark:hover:text-[#FFFFFF]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {!isSuspendedNow && technicalError ? (
          <div
            role="alert"
            className="mx-2.5 mt-2 mb-1 flex items-start justify-between gap-2.5 rounded-2xl border border-[#E5E5E5] bg-[#F8F8F7] px-3.5 py-2.5 text-[#151515] sm:mx-4 dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3]"
                aria-hidden="true"
              />
              <p className="min-w-0 break-words text-[0.8125rem] leading-relaxed text-[#4A4A4A] dark:text-[#D4D4D4]">
                {technicalError}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTechnicalError(null)}
              aria-label={guardCopy.closeNoticeLabel}
              className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] hover:bg-[#E5E5E5] dark:text-[#A3A3A3] dark:hover:bg-[#333333]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {replyTarget ? (
          <div className="flex items-center justify-between gap-2 border-b border-[#EFEFEF] bg-[#FFF4EB]/60 px-3 py-1.5 sm:px-4 dark:border-[#2A2A2A] dark:bg-[#241B14]">
            <div className="min-w-0 flex-1 border-s-2 border-[#FF7A00] ps-2.5">
              <p className="truncate text-[0.75rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Réponse à {replyTarget.senderLabel}
              </p>
              <p className="truncate text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                {replyTarget.text}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              aria-label="Annuler la réponse"
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] hover:bg-[#E5E5E5] dark:text-[#FFFFFF] dark:hover:bg-[#333333]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {pendingAttachments.length > 0 ? (
          <div
            aria-label="Pièces jointes prêtes à l'envoi"
            className="flex gap-2 overflow-x-auto border-b border-[#EFEFEF] dark:border-[#2A2A2A] bg-[#F8F8F8] dark:bg-[#1B1B1B] px-3 py-2 sm:px-4"
          >
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="flex max-w-[220px] shrink-0 items-center gap-2 rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] p-1.5"
              >
                {att.kind === 'image' && att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="h-9 w-9 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FFF4EB] dark:bg-[#2B1D12] text-[#FF7A00]">
                    {att.kind === 'video' ? (
                      <Film className="h-4 w-4" aria-hidden="true" />
                    ) : att.kind === 'audio' ? (
                      <FileAudio className="h-4 w-4" aria-hidden="true" />
                    ) : att.kind === 'pdf' || att.kind === 'word' ? (
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <File className="h-4 w-4" aria-hidden="true" />
                    )}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.75rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                    {att.name}
                  </p>
                  <p className="text-[0.6875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                    {formatFileSize(att.size)}
                    {!att.persistedLocally ? ' · Session' : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleRemovePendingAttachment(att.id)}
                  aria-label={`Retirer ${att.name}`}
                  className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F4F4F5] dark:bg-[#333333] text-[#151515] dark:text-[#FFFFFF] hover:bg-[#151515] hover:text-[#FFFFFF]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <form
          onSubmit={(e) => void handleSend(e)}
          className="flex min-h-[56px] items-end gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-4"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ALLOWED_CHAT_FILE_ACCEPT}
            onChange={(e) => void handleFileChange(e)}
            disabled={isRemote || isSuspendedNow}
            className="hidden"
            aria-label="Sélectionner un fichier à joindre"
          />

          <button
            type="button"
            disabled={isSuspendedNow}
            onClick={() => {
              if (isRemote) {
                setInlineNotice(CHAT_DIRECT_UPLOAD_DISABLED_MESSAGE);
                return;
              }
              fileInputRef.current?.click();
            }}
            aria-label={
              isRemote
                ? 'Envoi de fichiers temporairement indisponible'
                : 'Joindre un fichier'
            }
            title={
              isRemote
                ? CHAT_DIRECT_UPLOAD_DISABLED_MESSAGE
                : 'Joindre un fichier'
            }
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[#FF7A00] ${
              isRemote || isSuspendedNow
                ? 'cursor-not-allowed text-[#9E9E9E] dark:text-[#666666]'
                : 'cursor-pointer text-[#151515] hover:bg-[#F4F4F5] hover:text-[#FF7A00] dark:text-[#FFFFFF] dark:hover:bg-[#242424]'
            }`}
          >
            <Paperclip className="h-5 w-5" aria-hidden="true" />
          </button>

          <textarea
            ref={textareaRef}
            value={draftMessage}
            disabled={isSuspendedNow || isSending}
            onChange={(e) => {
              setDraftMessage(e.target.value);
              if (guardWarning) setGuardWarning(null);
            }}
            onFocus={() => window.setTimeout(scrollMessagesToBottom, 120)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend(e);
              }
            }}
            placeholder={
              isSuspendedNow
                ? guardCopy.composerSuspendedPlaceholder
                : 'Écrire un message...'
            }
            aria-label="Écrire un message"
            rows={1}
            className="min-h-[40px] max-h-[112px] min-w-0 flex-1 resize-none rounded-[20px] bg-[#F4F4F5] dark:bg-[#242424] px-3.5 py-2 text-[0.9375rem] leading-[1.35] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#6E6E6E] dark:placeholder:text-[#A3A3A3] focus:bg-[#FFFFFF] dark:focus:bg-[#1E1E1E] focus:ring-1 focus:ring-[#FF7A00] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          />

          <button
            type="submit"
            disabled={!canSend}
            aria-label={isSending ? 'Envoi en cours' : 'Envoyer le message'}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[#FF7A00] ${
              canSend
                ? 'cursor-pointer bg-[#FF7A00] text-[#FFFFFF] hover:bg-[#E56D00]'
                : 'cursor-default bg-[#F4F4F5] dark:bg-[#242424] text-[#B8B8B8] dark:text-[#555555]'
            }`}
          >
            <Send className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        </form>
      </div>

      {/* Panneau d'informations du correspondant + missions associées */}
      <ChatCorrespondentPanel
        isOpen={showInfoPanel}
        conversation={conversation}
        onClose={() => setShowInfoPanel(false)}
        onOpenProviderProfile={onOpenProviderProfile}
        onOpenMissionDetail={onOpenMissionDetail}
        onRequestMissionQuote={onRequestMissionQuote}
        onToggleArchive={onToggleArchive}
        onToggleMute={onToggleMute}
        onMarkAsRead={onMarkAsRead}
      />

      {/* Aperçu photo agrandie */}
      {previewImage?.previewUrl ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Aperçu de ${previewImage.name}`}
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#151515]/85 p-4"
        >
          <div
            className="relative max-h-[85dvh] max-w-2xl overflow-hidden rounded-2xl border border-[#FFFFFF]/20 bg-[#151515]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              aria-label="Fermer l'aperçu"
              className="absolute top-3 end-3 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#151515]/80 text-[#FFFFFF] hover:bg-[#FF7A00]"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={previewImage.previewUrl}
              alt={previewImage.name}
              className="max-h-[76dvh] w-auto object-contain"
            />
            <div className="flex items-center justify-between gap-3 bg-[#151515] px-4 py-2.5 text-[0.8125rem] text-[#FFFFFF]">
              <span className="truncate font-semibold">{previewImage.name}</span>
              <span className="shrink-0 text-[#B5B5B5]">{formatFileSize(previewImage.size)}</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
