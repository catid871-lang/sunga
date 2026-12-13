import React from 'react';

export const S1SkeletonLoader: React.FC<{ lines?: number }> = ({ lines = 3 }) => {
  return (
    <div
      aria-busy="true"
      aria-label="Chargement des données SUNGA ONE"
      className="space-y-3 rounded-2xl border border-[#D9D9D9] dark:border-[#2D3748] bg-[#FFFFFF] dark:bg-[#121829] p-5"
    >
      <div className="h-5 w-44 animate-pulse rounded-md bg-[#F2F2F2] dark:bg-[#1E293B]" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="h-12 w-full animate-pulse rounded-xl bg-[#F2F2F2] dark:bg-[#1E293B]"
        />
      ))}
    </div>
  );
};
