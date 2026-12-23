import React from 'react';

export const S1SkeletonLoader: React.FC<{ lines?: number }> = ({ lines = 3 }) => {
  return (
    <div
      aria-busy="true"
      aria-label="Chargement des données SUNGA ONE"
      className="space-y-3 rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5"
    >
      <div className="h-5 w-44 animate-pulse rounded-md bg-[#F6F6F6] dark:bg-[#262626]" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="h-12 w-full animate-pulse rounded-xl bg-[#F6F6F6] dark:bg-[#262626]"
        />
      ))}
    </div>
  );
};
