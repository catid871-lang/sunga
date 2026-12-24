import React from 'react';
import { SungaLoader } from '../SungaLoader';

export const S1SkeletonLoader: React.FC<{ lines?: number }> = () => {
  return <SungaLoader variant="screen" label="Chargement SUNGA ONE" />;
};
