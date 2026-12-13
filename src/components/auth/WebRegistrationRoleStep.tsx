import React, { useState } from 'react';
import { Check, Search, Wrench } from 'lucide-react';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import { AccountType } from '../../utils/authValidation';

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
    benefits: readonly string[];
    imagePath: string;
    imageAlt: string;
    hasError: boolean;
    onImageError: () => void;
  }[] = [
    {
      id: 'client',
      title: copy.clientCardTitle,
      description: copy.clientCardDesc,
      benefits: copy.clientBenefits,
      imagePath: CLIENT_ILLUSTRATION_PATH,
      imageAlt: 'Illustration d’une personne recherchant un prestataire sur SUNGA',
      hasError: clientImgError,
      onImageError: () => setClientImgError(true),
    },
    {
      id: 'provider',
      title: copy.providerCardTitle,
      description: copy.providerCardDesc,
      benefits: copy.providerBenefits,
      imagePath: PROVIDER_ILLUSTRATION_PATH,
      imageAlt: 'Illustration d’un professionnel proposant ses services sur SUNGA',
      hasError: providerImgError,
      onImageError: () => setProviderImgError(true),
    },
  ];

  return (
    <div>
      <div className="mb-6 text-center">
        <h2 className="text-[1.625rem] font-bold leading-tight text-[#000000] dark:text-[#FFFFFF] [text-wrap:balance]">
          {copy.accountTypeTitle}
        </h2>
        <p className="mx-auto mt-2 max-w-[440px] text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
          {copy.accountTypeSubtitle}
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label={copy.accountTypeTitle}
        className="grid grid-cols-1 gap-4 md:grid-cols-2"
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
              className={`flex h-full cursor-pointer flex-col items-stretch rounded-2xl border-[1.5px] p-4 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900] ${
                isSelected
                  ? 'border-[#FF7900] bg-[#FF7900]/[0.06] shadow-[0_8px_24px_rgba(255,121,0,0.16)]'
                  : 'border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] hover:border-[#FF7900]'
              }`}
            >
              <div className="relative mb-3.5 aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#D9D9D9]/70 dark:border-[#334155] bg-[#FFFFFF]">
                {!role.hasError ? (
                  <img
                    src={role.imagePath}
                    alt={role.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={role.onImageError}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#F2F2F2] text-[#000000]">
                    {role.id === 'client' ? (
                      <Search className="h-10 w-10 text-[#FF7900]" aria-hidden="true" />
                    ) : (
                      <Wrench className="h-10 w-10 text-[#FF7900]" aria-hidden="true" />
                    )}
                    <span className="text-[0.875rem] font-bold">{role.title}</span>
                  </div>
                )}

                <span
                  aria-hidden="true"
                  className={`absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors ${
                    isSelected
                      ? 'border-[#FF7900] bg-[#FF7900] text-[#FFFFFF]'
                      : 'border-[#737373] bg-[#FFFFFF]/95'
                  }`}
                >
                  {isSelected ? <Check className="h-4 w-4 stroke-[3]" /> : null}
                </span>
              </div>

              <h3 className="text-[1.125rem] font-bold leading-snug text-[#000000] dark:text-[#FFFFFF]">
                {role.title}
              </h3>

              <p className="mt-1.5 text-[0.875rem] leading-5 text-[#4D4D4D] dark:text-[#CBD5E1]">
                {role.description}
              </p>

              <ul className="mt-3 space-y-1.5 border-t border-[#D9D9D9]/80 dark:border-[#334155] pt-3 text-[0.8125rem] leading-5 text-[#000000] dark:text-[#E2E8F0]">
                {role.benefits.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7900]"
                      aria-hidden="true"
                    />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={!selectedRole}
        onClick={onContinue}
        className={`mt-6 flex min-h-[54px] w-full items-center justify-center rounded-2xl border-[1.5px] px-5 py-3.5 text-[1rem] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000] ${
          selectedRole
            ? 'cursor-pointer border-[#FF7900] bg-[#FF7900] text-[#FFFFFF] shadow-[0_8px_20px_rgba(255,121,0,0.25)] hover:bg-[#FF922E]'
            : 'cursor-not-allowed border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#1E293B] text-[#737373] dark:text-[#94A3B8]'
        }`}
      >
        {copy.continueLabel}
      </button>
    </div>
  );
};
