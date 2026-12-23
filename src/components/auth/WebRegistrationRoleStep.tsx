import React, { useState } from 'react';
import { Check, Search, Wrench } from 'lucide-react';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import { AccountType } from '../../utils/authValidation';
import { WebPrimaryButton } from '../WebPrimaryButton';

interface WebRegistrationRoleStepProps {
  selectedRole: AccountType | null;
  copy: RegisterFlowCopy;
  onSelectRole: (role: AccountType) => void;
  onContinue: () => void;
}

const CLIENT_ILLUSTRATION_PATH =
  '/src/assets/images/sunga_role_client_1797154166226.jpg';
const PROVIDER_ILLUSTRATION_PATH =
  '/src/assets/images/sunga_role_provider_1797154166609.jpg';

export const WebRegistrationRoleStep: React.FC<WebRegistrationRoleStepProps> = ({
  selectedRole,
  copy,
  onSelectRole,
  onContinue,
}) => {
  const [clientImgError, setClientImgError] = useState(false);
  const [providerImgError, setProviderImgError] = useState(false);

  const roles: readonly {
    id: AccountType;
    title: string;
    description: string;
    imagePath: string;
    imageAlt: string;
    hasError: boolean;
    onImageError: () => void;
  }[] = [
    {
      id: 'client',
      title: copy.clientCardTitle,
      description: copy.clientCardDesc,
      imagePath: CLIENT_ILLUSTRATION_PATH,
      imageAlt: 'Illustration d’une personne recherchant un prestataire sur SUNGA',
      hasError: clientImgError,
      onImageError: () => setClientImgError(true),
    },
    {
      id: 'provider',
      title: copy.providerCardTitle,
      description: copy.providerCardDesc,
      imagePath: PROVIDER_ILLUSTRATION_PATH,
      imageAlt: 'Illustration d’un professionnel proposant ses services sur SUNGA',
      hasError: providerImgError,
      onImageError: () => setProviderImgError(true),
    },
  ];

  return (
    <div className="flex flex-1 flex-col font-['Manrope',sans-serif]">
      <h2 className="text-[24px] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF]">
        {copy.accountTypeTitle}
      </h2>
      <p className="mt-1.5 text-[15px] leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
        {copy.accountTypeSubtitle}
      </p>

      <div
        role="radiogroup"
        aria-label={copy.accountTypeTitle}
        className="mt-6 flex flex-1 flex-col gap-3.5"
      >
        {roles.map((role) => {
          const isSelected = selectedRole === role.id;
          return (
            <button
              key={role.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectRole(role.id)}
              className={`flex cursor-pointer items-center gap-4 rounded-2xl p-3.5 text-start transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
                isSelected
                  ? 'border-2 border-[#FF7A00] bg-[#FFF8F2] dark:bg-[#241B14]'
                  : 'border border-[#ECECEC] dark:border-[#2E2E30] bg-[#FFFFFF] dark:bg-[#1C1C1E] hover:border-[#D4D4D8]'
              }`}
            >
              <div className="relative h-[88px] w-[88px] shrink-0 overflow-hidden rounded-xl bg-[#F5F5F7] dark:bg-[#262628]">
                {!role.hasError ? (
                  <img
                    src={role.imagePath}
                    alt={role.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={role.onImageError}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    {role.id === 'client' ? (
                      <Search className="h-8 w-8 text-[#FF7A00]" aria-hidden="true" />
                    ) : (
                      <Wrench className="h-8 w-8 text-[#FF7A00]" aria-hidden="true" />
                    )}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[17px] font-bold leading-snug text-[#151515] dark:text-[#FFFFFF]">
                    {role.title}
                  </h3>
                  {isSelected ? (
                    <span
                      aria-hidden="true"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FF7A00] text-[#FFFFFF]"
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[14px] leading-5 text-[#6E6E6E] dark:text-[#9CA3AF]">
                  {role.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-auto pt-8">
        <WebPrimaryButton
          type="button"
          label={copy.continueLabel}
          disabled={!selectedRole}
          onClick={onContinue}
        />
      </div>
    </div>
  );
};
