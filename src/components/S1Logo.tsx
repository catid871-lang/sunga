import React from 'react';
import { SungaOneBrand, SungaOneBrandSize, SungaOneBrandVariant } from './SungaOneBrand';

interface S1LogoProps {
  size?: SungaOneBrandSize;
  variant?: SungaOneBrandVariant;
  className?: string;
}

export const S1Logo: React.FC<S1LogoProps> = ({
  size = 'md',
  variant = 'symbol',
  className = '',
}) => {
  return <SungaOneBrand size={size} variant={variant} className={className} />;
};
