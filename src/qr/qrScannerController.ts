import { BrowserCodeReader, BrowserQRCodeReader, IScannerControls } from '@zxing/browser';

export type QrCameraFacingMode = 'environment' | 'user';

export type QrCameraErrorKind =
  | 'permission_denied'
  | 'camera_unavailable'
  | 'camera_busy'
  | 'unsupported'
  | 'unknown';

export interface QrCameraDeviceInfo {
  deviceId: string;
  label: string;
  facingGuess: QrCameraFacingMode | 'unknown';
}

export interface QrCameraErrorInfo {
  kind: QrCameraErrorKind;
  message: string;
  hint: string;
}

export interface MediaDevicesLike {
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  enumerateDevices?: () => Promise<MediaDeviceInfo[]>;
}

export interface QrStreamReaderLike {
  decodeFromStream: (
    stream: MediaStream,
    preview: HTMLVideoElement | undefined,
    callbackFn: (result: { getText: () => string } | undefined, error: unknown) => void,
  ) => Promise<IScannerControls>;
}

export interface QrCameraSessionStartOptions {
  videoElement: HTMLVideoElement;
  facingMode?: QrCameraFacingMode;
  deviceId?: string;
  onDecoded: (rawText: string) => void;
  onError?: (err: QrCameraErrorInfo) => void;
  onDevicesDetected?: (devices: QrCameraDeviceInfo[]) => void;
  mediaDevices?: MediaDevicesLike | null;
  readerFactory?: () => QrStreamReaderLike;
  releaseAllStreams?: () => void;
}

export interface QrCameraSessionHandle {
  stop: () => void;
  isActive: () => boolean;
}

export function classifyCameraAccessError(err: unknown): QrCameraErrorInfo {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name ?? '')
      : '';
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message ?? '')
      : String(err ?? '');
  const combined = `${name} ${msg}`.toLowerCase();

  if (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError' ||
    combined.includes('permission denied') ||
    combined.includes('not allowed') ||
    combined.includes('denied by system')
  ) {
    return {
      kind: 'permission_denied',
      message: 'Accès à la caméra refusé.',
      hint: 'Autorisez l’accès caméra dans les paramètres de votre navigateur ou de l’application Android SUNGA, puis réessayez.',
    };
  }

  if (
    name === 'NotFoundError' ||
    name === 'DevicesNotFoundError' ||
    combined.includes('requested device not found') ||
    combined.includes('no camera') ||
    combined.includes('not found')
  ) {
    return {
      kind: 'camera_unavailable',
      message: 'Aucune caméra disponible sur cet appareil.',
      hint: 'Vérifiez qu’une caméra est active et accessible sur votre téléphone ou ordinateur.',
    };
  }

  if (
    name === 'NotReadableError' ||
    name === 'TrackStartError' ||
    name === 'AbortError' ||
    combined.includes('could not start video source') ||
    combined.includes('in use')
  ) {
    return {
      kind: 'camera_busy',
      message: 'Caméra temporairement indisponible.',
      hint: 'Fermez les autres applications utilisant la caméra et réessayez.',
    };
  }

  if (combined.includes('mediadevices') || combined.includes('https') || combined.includes('getusermedia')) {
    return {
      kind: 'unsupported',
      message: 'Accès vidéo non supporté dans ce contexte.',
      hint: 'Ouvrez SUNGA via HTTPS, PWA installée ou l’application Android SUNGA.',
    };
  }

  return {
    kind: 'unknown',
    message: 'Impossible de démarrer la caméra.',
    hint: 'Vérifiez les permissions caméra et réessayez.',
  };
}

function guessFacingFromLabel(label: string): QrCameraFacingMode | 'unknown' {
  const lower = label.toLowerCase();
  if (/(back|rear|environment|arrière|arriere|world|main)/i.test(lower)) {
    return 'environment';
  }
  if (/(front|user|selfie|face|avant|facetime)/i.test(lower)) {
    return 'user';
  }
  return 'unknown';
}

export function normalizeVideoInputDevices(
  devices: readonly Pick<MediaDeviceInfo, 'deviceId' | 'kind' | 'label'>[],
): QrCameraDeviceInfo[] {
  return devices
    .filter((d) => d.kind === 'videoinput' && Boolean(d.deviceId))
    .map((d, index) => ({
      deviceId: d.deviceId,
      label: d.label?.trim() || `Caméra ${index + 1}`,
      facingGuess: guessFacingFromLabel(d.label || ''),
    }));
}

export function stopMediaStreamTracks(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  try {
    const tracks = stream.getTracks();
    for (const track of tracks) {
      try {
        track.stop();
      } catch {
        // Ignorer une piste déjà fermée
      }
    }
  } catch {
    // Ignorer si stream déjà libéré
  }
}

function isNotFoundDecodeNoise(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = 'name' in error ? String((error as { name?: unknown }).name ?? '') : '';
  return (
    name === 'NotFoundException' ||
    name === 'NotFoundException2' ||
    name === 'ChecksumException' ||
    name === 'FormatException'
  );
}

/**
 * Démarre une session réelle de lecture QR depuis le flux vidéo de la caméra
 * via `getUserMedia` + `@zxing/browser` et garantit la libération matérielle complète.
 */
export function startQrCameraScannerSession(
  options: QrCameraSessionStartOptions,
): QrCameraSessionHandle {
  let disposed = false;
  let active = true;
  let stream: MediaStream | null = null;
  let controls: IScannerControls | null = null;
  let detectedOnce = false;

  const releaseAll = options.releaseAllStreams ?? (() => BrowserCodeReader.releaseAllStreams());

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    active = false;

    try {
      controls?.stop();
    } catch {
      // Ignorer
    }
    controls = null;

    stopMediaStreamTracks(stream);
    stream = null;

    try {
      if (options.videoElement) {
        const currentSrc = options.videoElement.srcObject as MediaStream | null;
        if (currentSrc) {
          stopMediaStreamTracks(currentSrc);
        }
        options.videoElement.srcObject = null;
      }
    } catch {
      // Ignorer si DOM démonté
    }

    try {
      releaseAll();
    } catch {
      // Ignorer
    }
  };

  const mediaDevices: MediaDevicesLike | null =
    options.mediaDevices !== undefined
      ? options.mediaDevices
      : typeof navigator !== 'undefined' && navigator.mediaDevices
        ? navigator.mediaDevices
        : null;

  if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
    active = false;
    options.onError?.({
      kind: 'unsupported',
      message: 'La caméra n’est pas accessible depuis cet environnement.',
      hint: 'Utilisez un navigateur compatible HTTPS, la PWA installée ou l’application Android SUNGA.',
    });
    return {
      stop: cleanup,
      isActive: () => false,
    };
  }

  const acquireStream = async (): Promise<MediaStream> => {
    const facingMode = options.facingMode ?? 'environment';
    const primaryConstraints: MediaStreamConstraints = {
      audio: false,
      video: options.deviceId
        ? {
            deviceId: { exact: options.deviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
    };

    try {
      return await mediaDevices.getUserMedia(primaryConstraints);
    } catch (err) {
      const name =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: unknown }).name ?? '')
          : '';
      if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
        return mediaDevices.getUserMedia({ audio: false, video: true });
      }
      throw err;
    }
  };

  void (async () => {
    try {
      const acquired = await acquireStream();
      if (disposed) {
        // L'utilisateur a fermé le scanner pendant la boîte de permission : libération immédiate
        stopMediaStreamTracks(acquired);
        return;
      }

      stream = acquired;

      if (typeof mediaDevices.enumerateDevices === 'function') {
        try {
          const allDevices = await mediaDevices.enumerateDevices();
          if (!disposed) {
            options.onDevicesDetected?.(normalizeVideoInputDevices(allDevices));
          }
        } catch {
          // Non bloquant
        }
      }

      const reader: QrStreamReaderLike = options.readerFactory
        ? options.readerFactory()
        : new BrowserQRCodeReader();

      const startedControls = await reader.decodeFromStream(
        acquired,
        options.videoElement,
        (result, err) => {
          if (disposed || detectedOnce) return;
          if (result) {
            const text = result.getText().trim();
            if (text) {
              detectedOnce = true;
              options.onDecoded(text);
            }
            return;
          }
          if (err && !isNotFoundDecodeNoise(err)) {
            // Erreur mineure de frame ignorée pendant le scan continu
          }
        },
      );

      if (disposed) {
        startedControls.stop();
        stopMediaStreamTracks(acquired);
        return;
      }

      controls = startedControls;
    } catch (err) {
      if (disposed) return;
      active = false;
      options.onError?.(classifyCameraAccessError(err));
    }
  })();

  return {
    stop: cleanup,
    isActive: () => active && !disposed,
  };
}
