import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CameraOff,
  Check,
  Copy,
  Download,
  Maximize2,
  MessageCircle,
  QrCode,
  RefreshCw,
  ScanLine,
  Share2,
  ShieldAlert,
  SwitchCamera,
  X,
} from 'lucide-react';
import { SungaBrandMark } from '../SungaBrandMark';
import { SungaFadeIn, SungaLoader } from '../SungaLoader';
import { UserProfileState } from '../../data/sungaMockData';
import {
  buildQrMatrixRenderData,
  fetchMyQrCodeWithClient,
  generateQrPngDataUrl,
  PersonalQrIdentityResult,
  QrCameraDeviceInfo,
  QrCameraErrorInfo,
  QrCameraFacingMode,
  QrLookupResult,
  QrResolvedProfile,
  resolveQrIdentityWithClient,
  startQrCameraScannerSession,
} from '../../qr';
import {
  getSupabaseClient,
  isSupabaseConfigured,
} from '../../services/supabaseClient';
import { SupabaseChatClientLike } from '../../chat';
import { SungaSystemStateScreen } from '../../systemStates';

interface ProfileQrCodeSubPageProps {
  profile: UserProfileState;
  onBack: () => void;
  onOpenScanner: () => void;
  onNavigateToLogin?: () => void;
}

export const ProfileQrCodeSubPage: React.FC<ProfileQrCodeSubPageProps> = ({
  profile,
  onBack,
  onOpenScanner,
  onNavigateToLogin,
}) => {
  const [identity, setIdentity] = useState<PersonalQrIdentityResult | null>(null);
  const [isLoadingQr, setIsLoadingQr] = useState(true);
  const [reloadSeq, setReloadSeq] = useState(0);
  const [isEnlarged, setIsEnlarged] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoadingQr(true);
    setActionError(null);

    const client = isSupabaseConfigured()
      ? (getSupabaseClient() as unknown as SupabaseChatClientLike | null)
      : null;

    void fetchMyQrCodeWithClient({
      client,
      currentUserId: profile.authUserId ?? null,
      isVisitor: profile.isVisitor,
    }).then((result) => {
      if (!active) return;
      setIdentity(result);
      setIsLoadingQr(false);
    });

    return () => {
      active = false;
    };
  }, [profile.authUserId, profile.isVisitor, reloadSeq]);

  const qrMatrix = useMemo(() => {
    if (!identity?.ok || !identity.payloadUrl) return null;
    return buildQrMatrixRenderData(identity.payloadUrl, 2);
  }, [identity]);

  const fullName =
    [profile.firstName, profile.middleName, profile.lastName]
      .filter((p) => p.trim().length > 0)
      .join(' ') || 'Utilisateur SUNGA';

  const roleLabel =
    profile.accountType === 'provider'
      ? profile.providerDetails.mainProfession?.trim() || 'Prestataire SUNGA'
      : 'Client SUNGA';

  useEffect(() => {
    if (!isEnlarged) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsEnlarged(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEnlarged]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 3000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const handleDownload = async () => {
    if (!identity?.ok || !identity.payloadUrl || isWorking) return;
    setActionError(null);
    setIsWorking(true);
    try {
      const dataUrl = await generateQrPngDataUrl(identity.payloadUrl, 800);
      const safeName =
        fullName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'membre';
      const anchor = document.createElement('a');
      anchor.href = dataUrl;
      anchor.download = `sunga-qr-${safeName}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setFeedback('QR code téléchargé.');
    } catch {
      setActionError('Impossible de télécharger le QR code pour le moment.');
    } finally {
      setIsWorking(false);
    }
  };

  const handleShare = async () => {
    if (!identity?.ok || !identity.payloadUrl || isWorking) return;
    setActionError(null);
    setIsWorking(true);
    try {
      const shareText = `Contactez ${fullName} sur SUNGA via ce QR code.`;
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          const dataUrl = await generateQrPngDataUrl(identity.payloadUrl, 800);
          const blob = await fetch(dataUrl).then((r) => r.blob());
          const file = new File([blob], 'sunga-qr.png', { type: 'image/png' });
          if (
            typeof navigator.canShare === 'function' &&
            navigator.canShare({ files: [file] })
          ) {
            await navigator.share({
              title: `QR code SUNGA — ${fullName}`,
              text: shareText,
              files: [file],
            });
            setFeedback('QR code partagé.');
            return;
          }
        } catch (err) {
          if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
            return;
          }
        }

        try {
          await navigator.share({
            title: `QR code SUNGA — ${fullName}`,
            text: shareText,
            url: identity.payloadUrl,
          });
          setFeedback('Lien QR partagé.');
          return;
        } catch (err) {
          if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
            return;
          }
        }
      }

      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(identity.payloadUrl);
        setFeedback('Référence QR copiée dans le presse-papiers.');
      } else {
        setActionError('Partage non disponible sur cet appareil.');
      }
    } catch {
      setActionError('Impossible de partager le QR code.');
    } finally {
      setIsWorking(false);
    }
  };

  const isAuthMissing =
    identity?.reason === 'visitor' || identity?.reason === 'unauthenticated';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour au profil"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] dark:bg-[#242424] text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#EBEBEB] dark:hover:bg-[#2E2E2E]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <h1 className="truncate text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Mon QR code SUNGA
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenScanner}
          className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FF7A00] px-3.5 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00]"
        >
          <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Scanner</span>
        </button>
      </div>

      {isLoadingQr ? (
        <SungaLoader variant="screen" label="Génération de votre QR code SUNGA..." />
      ) : !identity?.ok || !qrMatrix ? (
        <SungaFadeIn className="flex flex-col items-start space-y-4 py-4">
          <div className="flex items-center gap-2.5 text-[#151515] dark:text-[#FFFFFF]">
            <QrCode className="h-5 w-5 text-[#FF7A00]" aria-hidden="true" />
            <p className="text-[0.9375rem] font-semibold">
              {isAuthMissing ? 'Compte connecté requis' : 'QR code indisponible'}
            </p>
          </div>
          <p className="max-w-md text-[0.875rem] leading-relaxed text-[#6E6E6E] dark:text-[#A3A3A3]">
            {identity?.error || 'Impossible de récupérer votre QR code personnel SUNGA.'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {isAuthMissing && onNavigateToLogin ? (
              <button
                type="button"
                onClick={onNavigateToLogin}
                className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                Se connecter
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setReloadSeq((n) => n + 1)}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Réessayer</span>
              </button>
            )}
          </div>
        </SungaFadeIn>
      ) : (
        <SungaFadeIn className="flex flex-col items-center space-y-5 pt-2 text-center">
          <div className="space-y-0.5">
            <p className="text-[1.0625rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              {fullName}
            </p>
            <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              {roleLabel}
              {identity.maskedTokenPreview ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono text-[0.75rem]">{identity.maskedTokenPreview}</span>
                </>
              ) : null}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsEnlarged(true)}
            aria-label="Afficher le QR code en grand format"
            className="group cursor-pointer rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] p-5 transition-colors hover:border-[#FF7A00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <svg
              role="img"
              aria-label={`QR code SUNGA personnel de ${fullName}`}
              viewBox={`0 0 ${qrMatrix.totalModules} ${qrMatrix.totalModules}`}
              className="h-52 w-52 sm:h-56 sm:w-56"
              shapeRendering="crispEdges"
            >
              <rect
                x={0}
                y={0}
                width={qrMatrix.totalModules}
                height={qrMatrix.totalModules}
                fill="#FFFFFF"
              />
              <path d={qrMatrix.pathData} fill="#151515" />
            </svg>
          </button>

          <p className="max-w-sm text-[0.8125rem] leading-relaxed text-[#6E6E6E] dark:text-[#A3A3A3]">
            Ce QR code ouvre exactement votre lien public SUNGA. Toute personne peut le scanner ou ouvrir ce lien.
          </p>

          {identity.payloadUrl ? (
            <div className="flex w-full max-w-sm items-center gap-2 rounded-xl border border-[#ECECE9] bg-[#FAFAFA] px-3 py-2 text-left dark:border-[#2C2C2A] dark:bg-[#1E1E1D]">
              <span className="min-w-0 flex-1 truncate font-mono text-[0.75rem] text-[#151515] dark:text-[#E5E5E5]">
                {identity.payloadUrl}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                    void navigator.clipboard
                      .writeText(identity.payloadUrl!)
                      .then(() => setFeedback('Lien copié.'))
                      .catch(() => setActionError('Copie indisponible sur cet appareil.'));
                  } else {
                    setActionError('Copie indisponible sur cet appareil.');
                  }
                }}
                className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#DCDCD8] bg-[#FFFFFF] px-3 py-1 text-[0.75rem] font-bold text-[#151515] hover:border-[#FF7A00] dark:border-[#3A3A36] dark:bg-[#151515] dark:text-[#FFFFFF]"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copier</span>
              </button>
            </div>
          ) : null}

          <div className="flex w-full max-w-sm flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsEnlarged(true)}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-4 py-2 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00]"
            >
              <Maximize2 className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
              <span>Agrandir</span>
            </button>

            <button
              type="button"
              disabled={isWorking}
              onClick={() => void handleDownload()}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-4 py-2 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00] disabled:opacity-60"
            >
              <Download className="h-4 w-4 text-[#151515] dark:text-[#FFFFFF]" aria-hidden="true" />
              <span>Télécharger</span>
            </button>

            <button
              type="button"
              disabled={isWorking}
              onClick={() => void handleShare()}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] disabled:opacity-60"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>Partager</span>
            </button>
          </div>

          {feedback ? (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-[#151515] dark:text-[#FFFFFF]"
            >
              <Check className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
              <span>{feedback}</span>
            </p>
          ) : null}

          {actionError ? (
            <p role="alert" className="text-[0.8125rem] font-medium text-[#C62828]">
              {actionError}
            </p>
          ) : null}
        </SungaFadeIn>
      )}

      {isEnlarged && identity?.ok && qrMatrix ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="QR code SUNGA agrandi"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#FFFFFF] p-6 text-[#151515]"
          onClick={() => setIsEnlarged(false)}
        >
          <div className="flex w-full max-w-md items-center justify-between">
            <div className="flex items-center gap-2">
              <SungaBrandMark sizePx={28} roundedClass="rounded-lg" />
              <span className="text-[0.9375rem] font-bold tracking-[0.12em] text-[#151515]">
                SUNGA
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsEnlarged(false)}
              aria-label="Fermer l’affichage agrandi"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] text-[#151515] hover:bg-[#EBEBEB]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div
            className="flex flex-col items-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rounded-3xl border border-[#E5E5E5] bg-[#FFFFFF] p-6">
              <svg
                role="img"
                aria-label={`QR code agrandi de ${fullName}`}
                viewBox={`0 0 ${qrMatrix.totalModules} ${qrMatrix.totalModules}`}
                className="h-72 w-72 max-w-[78vw] max-h-[78vw]"
                shapeRendering="crispEdges"
              >
                <rect
                  x={0}
                  y={0}
                  width={qrMatrix.totalModules}
                  height={qrMatrix.totalModules}
                  fill="#FFFFFF"
                />
                <path d={qrMatrix.pathData} fill="#151515" />
              </svg>
            </div>
            <div className="text-center">
              <p className="text-[1.125rem] font-bold text-[#151515]">{fullName}</p>
              <p className="text-[0.875rem] text-[#6E6E6E]">{roleLabel}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsEnlarged(false)}
            className="min-h-[44px] w-full max-w-xs cursor-pointer rounded-full bg-[#151515] px-6 py-2.5 text-[0.875rem] font-bold text-[#FFFFFF]"
          >
            Fermer
          </button>
        </div>
      ) : null}
    </div>
  );
};

interface ProfileQrScannerSubPageProps {
  profile: UserProfileState;
  onBack: () => void;
  onOpenMyQr: () => void;
  onStartDirectChat: (resolved: QrResolvedProfile) => Promise<{
    success: boolean;
    error?: string;
  }>;
}

type ScannerPhase = 'scanning' | 'camera_error' | 'resolving' | 'result';

export const ProfileQrScannerSubPage: React.FC<ProfileQrScannerSubPageProps> = ({
  profile,
  onBack,
  onOpenMyQr,
  onStartDirectChat,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<ReturnType<typeof startQrCameraScannerSession> | null>(null);

  const [phase, setPhase] = useState<ScannerPhase>('scanning');
  const [facingMode, setFacingMode] = useState<QrCameraFacingMode>('environment');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>(undefined);
  const [devices, setDevices] = useState<QrCameraDeviceInfo[]>([]);
  const [cameraError, setCameraError] = useState<QrCameraErrorInfo | null>(null);
  const [lookupResult, setLookupResult] = useState<QrLookupResult | null>(null);
  const [isOpeningChat, setIsOpeningChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [scanAttempt, setScanAttempt] = useState(0);

  const stopActiveScanner = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.stop();
      sessionRef.current = null;
    }
  }, []);

  const handleDecodedQrText = useCallback(
    async (rawText: string) => {
      stopActiveScanner();
      setPhase('resolving');
      setLookupResult(null);
      setChatError(null);

      const client = isSupabaseConfigured()
        ? (getSupabaseClient() as unknown as SupabaseChatClientLike | null)
        : null;

      const resolved = await resolveQrIdentityWithClient({
        client,
        rawQrText: rawText,
        currentUserId: profile.authUserId ?? null,
      });

      setLookupResult(resolved);
      setPhase('result');
    },
    [profile.authUserId, stopActiveScanner],
  );

  useEffect(() => {
    if (phase !== 'scanning') {
      stopActiveScanner();
      return;
    }
    const videoEl = videoRef.current;
    if (!videoEl) return;

    setCameraError(null);
    const session = startQrCameraScannerSession({
      videoElement: videoEl,
      facingMode,
      deviceId: selectedDeviceId,
      onDevicesDetected: (list) => setDevices(list),
      onDecoded: (rawText) => {
        void handleDecodedQrText(rawText);
      },
      onError: (errInfo) => {
        setCameraError(errInfo);
        setPhase('camera_error');
      },
    });
    sessionRef.current = session;

    return () => {
      session.stop();
      if (sessionRef.current === session) {
        sessionRef.current = null;
      }
    };
  }, [phase, facingMode, selectedDeviceId, scanAttempt, handleDecodedQrText, stopActiveScanner]);

  // Arrêt matériel garanti lors de la fermeture ou de la sortie de l'écran Profil
  useEffect(() => {
    return () => {
      stopActiveScanner();
    };
  }, [stopActiveScanner]);

  const handleToggleCamera = () => {
    const nextFacing: QrCameraFacingMode =
      facingMode === 'environment' ? 'user' : 'environment';
    if (devices.length > 1) {
      const currentIdx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
      const matchingFacing = devices.find((d) => d.facingGuess === nextFacing);
      if (matchingFacing) {
        setSelectedDeviceId(matchingFacing.deviceId);
      } else {
        const nextDevice = devices[(currentIdx + 1) % devices.length];
        setSelectedDeviceId(nextDevice?.deviceId);
      }
    } else {
      setSelectedDeviceId(undefined);
    }
    setFacingMode(nextFacing);
    setPhase('scanning');
  };

  const handleRestartScan = () => {
    setLookupResult(null);
    setChatError(null);
    setCameraError(null);
    setScanAttempt((n) => n + 1);
    setPhase('scanning');
  };

  const handleBack = () => {
    stopActiveScanner();
    onBack();
  };

  const handleSendMessage = async () => {
    if (!lookupResult || lookupResult.status !== 'found' || !lookupResult.profile || isOpeningChat) {
      return;
    }
    setChatError(null);
    setIsOpeningChat(true);
    try {
      const outcome = await onStartDirectChat(lookupResult.profile);
      if (!outcome.success) {
        setChatError(outcome.error || 'Impossible d’ouvrir la conversation.');
      } else {
        stopActiveScanner();
      }
    } finally {
      setIsOpeningChat(false);
    }
  };

  const canSwitchCamera = devices.length > 1 || phase === 'scanning';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Fermer le scanner et revenir au profil"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] dark:bg-[#242424] text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#EBEBEB] dark:hover:bg-[#2E2E2E]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <h1 className="truncate text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Scanner un QR code
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            stopActiveScanner();
            onOpenMyQr();
          }}
          className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00]"
        >
          <QrCode className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
          <span>Mon QR</span>
        </button>
      </div>

      {phase === 'scanning' ? (
        <div className="flex flex-col items-center space-y-4">
          <div className="relative aspect-square w-full max-w-[360px] overflow-hidden rounded-2xl bg-[#151515]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />

            {/* Repères visuels statiques (aucune fausse animation caméra) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-10"
            >
              <span className="absolute top-0 left-0 h-7 w-7 rounded-tl-xl border-t-3 border-l-3 border-[#FF7A00]" />
              <span className="absolute top-0 right-0 h-7 w-7 rounded-tr-xl border-t-3 border-r-3 border-[#FF7A00]" />
              <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-3 border-l-3 border-[#FF7A00]" />
              <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-xl border-b-3 border-r-3 border-[#FF7A00]" />
            </div>
          </div>

          <div className="flex w-full max-w-[360px] items-center justify-between gap-3">
            <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              Placez le QR code SUNGA dans le cadre ({facingMode === 'environment' ? 'caméra arrière' : 'caméra avant'}).
            </p>

            {canSwitchCamera ? (
              <button
                type="button"
                onClick={handleToggleCamera}
                aria-label="Changer de caméra avant ou arrière"
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3.5 py-2 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
              >
                <SwitchCamera className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Inverser</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {phase === 'camera_error' && cameraError ? (
        <SungaSystemStateScreen
          variant="inline"
          stateId="camera_unavailable"
          payload={{
            detail: cameraError.message,
            onPrimary: handleBack,
            secondaryLabel: 'Réessayer',
            onSecondary: handleRestartScan,
          }}
        />
      ) : null}

      {phase === 'resolving' ? (
        <SungaLoader variant="screen" label="Vérification du profil SUNGA..." />
      ) : null}

      {phase === 'result' && lookupResult ? (
        (lookupResult.status === 'found' || lookupResult.status === 'blocked') &&
        lookupResult.profile ? (
          <SungaFadeIn className="mx-auto max-w-md space-y-5 py-2">
            <div className="flex items-center gap-3.5 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#151515] dark:bg-[#2A2A2A] text-[1rem] font-bold text-[#FFFFFF]">
                <span>{lookupResult.profile.initials}</span>
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[1.0625rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  {lookupResult.profile.fullName}
                </h2>
                <p className="mt-0.5 truncate text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {lookupResult.profile.accountType === 'provider'
                    ? 'Prestataire SUNGA'
                    : 'Client SUNGA'}
                </p>
              </div>
            </div>

            {lookupResult.status === 'blocked' ||
            lookupResult.profile.isBlocked ||
            !lookupResult.profile.canMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl bg-[#FEF2F2] dark:bg-[#450A0A]/40 p-3.5 text-[0.8125rem] text-[#C62828] dark:text-[#FCA5A5]"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {lookupResult.error ||
                    'Vous ne pouvez pas envoyer de message à ce compte (blocage actif).'}
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={isOpeningChat}
                  onClick={() => void handleSendMessage()}
                  className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-5 py-2.5 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isOpeningChat ? (
                    <SungaLoader variant="button" />
                  ) : (
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isOpeningChat ? 'Ouverture...' : 'Envoyer un message'}</span>
                </button>

                {chatError ? (
                  <p
                    role="alert"
                    className="text-center text-[0.8125rem] font-medium text-[#C62828] dark:text-[#FCA5A5]"
                  >
                    {chatError}
                  </p>
                ) : null}
              </div>
            )}

            <button
              type="button"
              onClick={handleRestartScan}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] px-5 py-2 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
            >
              Scanner un autre QR code
            </button>
          </SungaFadeIn>
        ) : (
          <div
            role="alert"
            className="mx-auto flex max-w-md flex-col items-center space-y-3 py-8 text-center"
          >
            <AlertCircle className="h-7 w-7 text-[#FF7A00]" aria-hidden="true" />
            <p className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              {lookupResult.status === 'self_scan'
                ? 'Votre propre QR code'
                : lookupResult.status === 'invalid_qr'
                  ? 'QR code invalide'
                  : lookupResult.status === 'blocked'
                    ? 'Compte bloqué'
                    : lookupResult.status === 'not_found'
                      ? 'Profil introuvable'
                      : 'Identification impossible'}
            </p>
            <p className="text-[0.8125rem] leading-relaxed text-[#6E6E6E] dark:text-[#A3A3A3]">
              {lookupResult.error}
            </p>
            <button
              type="button"
              onClick={handleRestartScan}
              className="mt-2 inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Scanner à nouveau</span>
            </button>
          </div>
        )
      ) : null}
    </div>
  );
};
