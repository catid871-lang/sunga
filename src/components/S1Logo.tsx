import React from 'react';
import {
  SungaOneBrand,
  SungaOneBrandSize,
  SungaOneBrandSurface,
  SungaOneBrandVariant,
} from './SungaOneBrand';

interface S1LogoProps {
  size?: SungaOneBrandSize;
  variant?: SungaOneBrandVariant;
  surface?: SungaOneBrandSurface;
  className?: string;
}

export const S1Logo: React.FC<S1LogoProps> = ({
  size = 'md',
  variant = 'symbol',
  surface = 'auto',
  className = '',
}) => {
  return (
    <SungaOneBrand
      size={size}
      variant={variant}
      surface={surface}
      className={className}
    />
  );
};
