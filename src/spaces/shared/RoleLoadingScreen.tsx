import React from 'react';
import { useSungaI18n } from '../../i18n';
import { SungaLoader } from '../../components/SungaLoader';
import { getSpaceUiLabels } from './spaceI18n';

export const RoleLoadingScreen: React.FC = () => {
  const { language, isRTL } = useSungaI18n();
  const labels = getSpaceUiLabels(language);

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className="flex min-h-dvh w-full items-center justify-center bg-[#FFFFFF] dark:bg-[#151515]"
    >
      <SungaLoader variant="screen" fullHeight label={labels.roleLoadingTitle} />
    </div>
  );
};
