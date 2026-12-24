import React from 'react';
import { getSungaBrandIconPath, SungaBrandIconSize } from '../utils/sungaBrandAssets';

interface SungaBrandMarkProps {
  sizePx?: number;
  roundedClass?: string;
  alt?: string;
  className?: string;
}

function selectOptimalAssetSize(sizePx: number): SungaBrandIconSize {
  if (sizePx <= 16) return 48;
  if (sizePx <= 192) return 192;
  if (sizePx <= 512) return 512;
  return 1024;
}

/**
 * Logo officiel SUNGA (fond orange) affiché dans un carré aux coins arrondis,
 * sans déformation, sans recadrage ni recoloration.
 */
export const SungaBrandMark: React.FC<SungaBrandMarkProps> = ({
  sizePx = 32,
  roundedClass = 'rounded-lg',
  alt = '',
  className = '',
}) => {
  const src = getSungaBrandIconPath(selectOptimalAssetSize(sizePx));

  return (
    <img
      src={src}
      alt={alt}
      width={sizePx}
      height={sizePx}
      draggable={false}
      aria-hidden={alt === '' ? true : undefined}
      className={`shrink-0 object-cover select-none ${roundedClass} ${className}`}
      style={{ width: sizePx, height: sizePx }}
    />
  );
};
