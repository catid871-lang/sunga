import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  RotateCcw,
  Trash2,
  User,
  ZoomIn,
} from 'lucide-react';
import {
  AVATAR_ALLOWED_MIME_TYPES,
  AVATAR_MAX_BYTES,
  isAllowedAvatarMimeType,
} from '../../utils/authValidation';
import { AvatarUploadInput } from '../../services/registrationService';

export interface SelectedAvatarAsset {
  previewUrl: string;
  upload: AvatarUploadInput;
  fileName: string;
}

interface WebAvatarPickerCropperProps {
  value: SelectedAvatarAsset | null;
  onChange: (next: SelectedAvatarAsset | null) => void;
  recommended?: boolean;
  error?: string;
}

interface PendingCropSource {
  objectUrl: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  naturalWidth: number;
  naturalHeight: number;
}

const CROP_OUTPUT_SIZE = 640;

export const WebAvatarPickerCropper: React.FC<WebAvatarPickerCropperProps> = ({
  value,
  onChange,
  recommended = false,
  error,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const previewImgRef = useRef<HTMLImageElement | null>(null);

  const [localError, setLocalError] = useState<string | null>(null);
  const [cropSource, setCropSource] = useState<PendingCropSource | null>(null);
  const [zoom, setZoom] = useState<number>(1.1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(
    null,
  );

  useEffect(() => {
    return () => {
      if (cropSource?.objectUrl) {
        URL.revokeObjectURL(cropSource.objectUrl);
      }
    };
  }, [cropSource]);

  const handleFileSelected = (file: File | undefined | null) => {
    setLocalError(null);
    if (!file) return;

    const mime = file.type.trim().toLowerCase();
    if (!isAllowedAvatarMimeType(mime)) {
      setLocalError(
        'Format de photo non accepté. Utilisez uniquement JPEG, PNG ou WEBP.',
      );
      return;
    }

    // Tolérer une photo brute légèrement plus grande si le recadrage/compression la réduit <= 5 Mo,
    // mais rejeter immédiatement les fichiers démesurés (> 20 Mo) ou invalides.
    if (file.size <= 0) {
      setLocalError('Le fichier sélectionné est vide.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setLocalError(
        'Photo trop volumineuse (maximum 5 Mo après recadrage). Choisissez une image plus légère.',
      );
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setZoom(1.1);
      setOffsetX(0);
      setOffsetY(0);
      setCropSource({
        objectUrl,
        fileName: file.name || 'avatar.jpg',
        mimeType: mime as 'image/jpeg' | 'image/png' | 'image/webp',
        naturalWidth: img.naturalWidth || 640,
        naturalHeight: img.naturalHeight || 640,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setLocalError("Impossible de lire cette image. Choisissez un autre fichier.");
    };
    img.src = objectUrl;
  };

  const handleApplyCrop = async () => {
    if (!cropSource || !previewImgRef.current) return;
    setIsProcessing(true);
    setLocalError(null);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = CROP_OUTPUT_SIZE;
      canvas.height = CROP_OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setLocalError("Le recadrage d'image n'est pas supporté sur ce navigateur.");
        return;
      }

      const img = previewImgRef.current;
      const iw = cropSource.naturalWidth;
      const ih = cropSource.naturalHeight;
      const minSide = Math.min(iw, ih);
      const cropSize = minSide / zoom;

      const maxShiftX = Math.max(0, (iw - cropSize) / 2);
      const maxShiftY = Math.max(0, (ih - cropSize) / 2);

      const centerX = iw / 2 - (offsetX / 100) * maxShiftX;
      const centerY = ih / 2 - (offsetY / 100) * maxShiftY;

      const sx = Math.max(0, Math.min(iw - cropSize, centerX - cropSize / 2));
      const sy = Math.max(0, Math.min(ih - cropSize, centerY - cropSize / 2));

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, CROP_OUTPUT_SIZE, CROP_OUTPUT_SIZE);
      ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, CROP_OUTPUT_SIZE, CROP_OUTPUT_SIZE);

      // Exporter vers WEBP ou JPEG pour garantir compression et <= 5 Mo
      const targetMime: 'image/webp' | 'image/jpeg' | 'image/png' =
        cropSource.mimeType === 'image/png' ? 'image/jpeg' : cropSource.mimeType;

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), targetMime, 0.86),
      );

      if (!blob) {
        setLocalError("Impossible de finaliser le recadrage de la photo.");
        return;
      }

      if (blob.size > AVATAR_MAX_BYTES) {
        setLocalError('Photo trop volumineuse (maximum 5 Mo). Zoomez davantage ou choisissez une autre image.');
        return;
      }

      const previewUrl = URL.createObjectURL(blob);
      if (value?.previewUrl) {
        URL.revokeObjectURL(value.previewUrl);
      }

      onChange({
        previewUrl,
        fileName: cropSource.fileName,
        upload: {
          blob,
          mimeType: blob.type || targetMime,
          sizeBytes: blob.size,
        },
      });

      setCropSource(null);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRemovePhoto = () => {
    if (value?.previewUrl) {
      URL.revokeObjectURL(value.previewUrl);
    }
    setLocalError(null);
    onChange(null);
  };

  const activeError = localError || error;

  return (
    <div className="mb-5 rounded-2xl border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2]/70 dark:bg-[#1E293B]/60 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#FF7900] bg-[#FFFFFF] dark:bg-[#0F172A] shadow-sm">
            {value?.previewUrl ? (
              <img
                src={value.previewUrl}
                alt="Aperçu de la photo de profil"
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-9 w-9 text-[#737373] dark:text-[#94A3B8]" aria-hidden="true" />
            )}
          </div>

          <div>
            <p className="text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
              Photo de profil{' '}
              <span className="font-normal text-[#737373] dark:text-[#CBD5E1]">
                {recommended ? '(facultative, fortement recommandée)' : '(facultative)'}
              </span>
            </p>
            <p className="mt-0.5 text-[0.8125rem] leading-5 text-[#4D4D4D] dark:text-[#CBD5E1]">
              JPEG, PNG ou WEBP · max 5 Mo · recadrage inclus.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={galleryInputRef}
            type="file"
            accept={AVATAR_ALLOWED_MIME_TYPES.join(',')}
            className="hidden"
            onChange={(e) => {
              handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="user"
            className="hidden"
            onChange={(e) => {
              handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] px-3.5 py-2 text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7900]"
          >
            <ImagePlus className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
            <span>{value ? 'Remplacer' : 'Galerie'}</span>
          </button>

          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] px-3.5 py-2 text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7900]"
          >
            <Camera className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
            <span>Appareil photo</span>
          </button>

          {value ? (
            <button
              type="button"
              onClick={handleRemovePhoto}
              aria-label="Supprimer la photo de profil"
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#C62828]/40 bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-3 py-2 text-[0.875rem] font-bold text-[#C62828] dark:text-[#FCA5A5] transition-colors hover:bg-[#FEE2E2]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Supprimer</span>
            </button>
          ) : null}
        </div>
      </div>

      {activeError ? (
        <p
          role="alert"
          className="mt-2.5 flex items-center gap-1.5 text-[0.875rem] font-medium text-[#C62828] dark:text-[#FCA5A5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{activeError}</span>
        </p>
      ) : null}

      {/* Outil de recadrage interactif avant validation */}
      {cropSource ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recadrer votre photo de profil"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/75 p-4"
        >
          <div className="w-full max-w-md rounded-[24px] border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 text-[#000000] dark:text-[#FFFFFF] shadow-2xl">
            <h3 className="text-[1.125rem] font-bold">Recadrer votre photo</h3>
            <p className="mt-1 text-[0.875rem] text-[#4D4D4D] dark:text-[#CBD5E1]">
              Glissez l’image et ajustez le zoom pour centrer votre visage.
            </p>

            <div
              onPointerDown={(e) => {
                setIsDragging(true);
                dragStartRef.current = {
                  x: e.clientX,
                  y: e.clientY,
                  origX: offsetX,
                  origY: offsetY,
                };
              }}
              onPointerMove={(e) => {
                if (!isDragging || !dragStartRef.current) return;
                const dx = e.clientX - dragStartRef.current.x;
                const dy = e.clientY - dragStartRef.current.y;
                setOffsetX(Math.max(-100, Math.min(100, dragStartRef.current.origX + dx * 0.7)));
                setOffsetY(Math.max(-100, Math.min(100, dragStartRef.current.origY + dy * 0.7)));
              }}
              onPointerUp={() => {
                setIsDragging(false);
                dragStartRef.current = null;
              }}
              onPointerLeave={() => {
                setIsDragging(false);
                dragStartRef.current = null;
              }}
              className="relative mx-auto mt-4 h-64 w-64 cursor-grab touch-none overflow-hidden rounded-full border-4 border-[#FF7900] bg-[#000000] active:cursor-grabbing"
            >
              <img
                ref={previewImgRef}
                src={cropSource.objectUrl}
                alt="Image à recadrer"
                draggable={false}
                className="h-full w-full select-none object-cover transition-transform duration-75"
                style={{
                  transform: `scale(${zoom}) translate(${offsetX * 0.25}%, ${offsetY * 0.25}%)`,
                }}
              />
            </div>

            <div className="mt-4 flex items-center gap-3">
              <ZoomIn className="h-5 w-5 shrink-0 text-[#FF7900]" aria-hidden="true" />
              <label htmlFor="avatar-zoom-slider" className="sr-only">
                Niveau de zoom
              </label>
              <input
                id="avatar-zoom-slider"
                type="range"
                min="1"
                max="2.5"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="h-2 flex-1 cursor-pointer accent-[#FF7900]"
              />
              <button
                type="button"
                onClick={() => {
                  setZoom(1.1);
                  setOffsetX(0);
                  setOffsetY(0);
                }}
                aria-label="Réinitialiser le recadrage"
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg border border-[#D9D9D9] dark:border-[#334155] text-[#000000] dark:text-[#FFFFFF]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCropSource(null)}
                className="min-h-[48px] flex-1 cursor-pointer rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#1E293B] px-4 font-bold text-[#000000] dark:text-[#FFFFFF]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void handleApplyCrop()}
                className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7900] px-4 font-bold text-[#FFFFFF] hover:bg-[#FF922E] disabled:opacity-60"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{isProcessing ? 'Traitement...' : 'Valider la photo'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
