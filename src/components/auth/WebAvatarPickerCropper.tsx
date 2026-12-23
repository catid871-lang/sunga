import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  RotateCcw,
  Trash2,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  AVATAR_ALLOWED_MIME_TYPES,
  AVATAR_MAX_BYTES,
  isAllowedAvatarMimeType,
} from '../../utils/authValidation';
import { AvatarUploadInput } from '../../services/registrationService';
import {
  CameraDuotoneIcon,
  GalleryDuotoneIcon,
} from '../icons/AuthDuotoneIcons';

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
  recommended: _recommended = false,
  error,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const previewImgRef = useRef<HTMLImageElement | null>(null);

  const [isSheetOpen, setIsSheetOpen] = useState(false);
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
    setIsSheetOpen(false);
    if (!file) return;

    const mime = file.type.trim().toLowerCase();
    if (!isAllowedAvatarMimeType(mime)) {
      setLocalError(
        'Format de photo non accepté. Utilisez uniquement JPEG, PNG ou WEBP.',
      );
      return;
    }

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
    setIsSheetOpen(false);
    onChange(null);
  };

  const activeError = localError || error;

  return (
    <div className="mb-6 flex flex-col items-center font-['Manrope',sans-serif]">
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
        onClick={() => setIsSheetOpen(true)}
        aria-label={value ? 'Modifier la photo de profil' : 'Ajouter une photo de profil'}
        className="group relative flex h-24 w-24 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F7] dark:bg-[#1E1E20] transition-colors hover:bg-[#ECECEF] dark:hover:bg-[#2A2A2D] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF7A00]"
      >
        <div className="h-full w-full overflow-hidden rounded-full border border-[#E5E5E5] dark:border-[#2E2E30] flex items-center justify-center">
          {value?.previewUrl ? (
            <img
              src={value.previewUrl}
              alt="Aperçu de la photo de profil"
              className="h-full w-full object-cover"
            />
          ) : (
            <User className="h-10 w-10 text-[#8E8E93] dark:text-[#737378]" aria-hidden="true" />
          )}
        </div>

        <span
          aria-hidden="true"
          className="absolute bottom-0 end-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#FFFFFF] dark:border-[#151515] bg-[#FFF4EB] dark:bg-[#2E231B]"
        >
          <CameraDuotoneIcon className="h-[18px] w-[18px]" />
        </span>
      </button>

      <button
        type="button"
        onClick={() => setIsSheetOpen(true)}
        className="mt-2.5 cursor-pointer text-[14px] font-medium text-[#151515] dark:text-[#E5E5E5]"
      >
        {value ? 'Changer la photo' : 'Photo de profil'}{' '}
        <span className="text-[13px] font-normal text-[#8E8E93] dark:text-[#9CA3AF]">
          facultatif
        </span>
      </button>

      {activeError ? (
        <p
          role="alert"
          className="mt-2 flex items-center gap-1.5 text-center text-[13px] font-medium text-[#C62828] dark:text-[#FCA5A5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{activeError}</span>
        </p>
      ) : null}

      {/* Menu d'action : Galerie / Appareil photo / Supprimer */}
      {isSheetOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choisir une photo de profil"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#151515]/50 sm:items-center sm:p-4"
          onClick={() => setIsSheetOpen(false)}
        >
          <div
            className="w-full max-w-[420px] rounded-t-[24px] bg-[#FFFFFF] dark:bg-[#1E1E20] px-4 pb-6 pt-3 text-[#151515] dark:text-[#FFFFFF] sm:rounded-[24px] sm:pb-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E5E5E5] dark:bg-[#3A3A3D] sm:hidden" />

            <div className="mb-1 flex items-center justify-between px-1">
              <h3 className="text-[17px] font-bold">Photo de profil</h3>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setIsSheetOpen(false)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] hover:bg-[#F5F5F7] dark:hover:bg-[#2A2A2D]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="divide-y divide-[#ECECEC] dark:divide-[#2E2E30]">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="flex min-h-[56px] w-full cursor-pointer items-center gap-3.5 px-1 text-start text-[16px] font-medium text-[#151515] dark:text-[#FFFFFF] active:bg-[#F5F5F7] dark:active:bg-[#2A2A2D]"
              >
                <GalleryDuotoneIcon className="h-[24px] w-[24px]" />
                <span>Galerie</span>
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex min-h-[56px] w-full cursor-pointer items-center gap-3.5 px-1 text-start text-[16px] font-medium text-[#151515] dark:text-[#FFFFFF] active:bg-[#F5F5F7] dark:active:bg-[#2A2A2D]"
              >
                <CameraDuotoneIcon className="h-[24px] w-[24px]" />
                <span>Appareil photo</span>
              </button>

              {value ? (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="flex min-h-[56px] w-full cursor-pointer items-center gap-3.5 px-1 text-start text-[16px] font-medium text-[#C62828] dark:text-[#FCA5A5] active:bg-[#FEF2F2] dark:active:bg-[#450A0A]/30"
                >
                  <Trash2 className="h-[22px] w-[22px] shrink-0" aria-hidden="true" />
                  <span>Supprimer</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Outil de recadrage interactif avant validation */}
      {cropSource ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recadrer votre photo de profil"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151515]/75 p-4"
        >
          <div className="w-full max-w-md rounded-[24px] border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 text-[#151515] dark:text-[#FFFFFF] shadow-2xl">
            <h3 className="text-[1.125rem] font-bold">Recadrer votre photo</h3>
            <p className="mt-1 text-[0.875rem] text-[#4A4A4A] dark:text-[#CBD5E1]">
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
              className="relative mx-auto mt-4 h-64 w-64 cursor-grab touch-none overflow-hidden rounded-full border-4 border-[#FF7A00] bg-[#151515] active:cursor-grabbing"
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
              <ZoomIn className="h-5 w-5 shrink-0 text-[#FF7A00]" aria-hidden="true" />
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
                className="h-2 flex-1 cursor-pointer accent-[#FF7A00]"
              />
              <button
                type="button"
                onClick={() => {
                  setZoom(1.1);
                  setOffsetX(0);
                  setOffsetY(0);
                }}
                aria-label="Réinitialiser le recadrage"
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#151515] dark:text-[#FFFFFF]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCropSource(null)}
                className="min-h-[48px] flex-1 cursor-pointer rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#F6F6F6] dark:bg-[#262626] px-4 font-bold text-[#151515] dark:text-[#FFFFFF]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void handleApplyCrop()}
                className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7A00] px-4 font-bold text-[#FFFFFF] hover:bg-[#E86E00] disabled:opacity-60"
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
