import React, { useId } from 'react';
import { AlertCircle, User, Wrench } from 'lucide-react';
import { AccountType } from '../utils/authValidation';

interface WebAccountTypeSelectorProps {
  value: AccountType | null;
  onChange: (next: AccountType) => void;
  error?: string;
}

const ROLE_OPTIONS: readonly {
  id: AccountType;
  title: string;
  description: string;
}[] = [
  {
    id: 'client',
    title: 'Client',
    description:
      'Je recherche des professionnels pour réaliser mes travaux et mes services.',
  },
  {
    id: 'provider',
    title: 'Prestataire',
    description:
      'Je propose mes compétences et je souhaite trouver de nouveaux clients.',
  },
] as const;

export const WebAccountTypeSelector: React.FC<WebAccountTypeSelectorProps> = ({
  value,
  onChange,
  error,
}) => {
  const groupLabelId = useId();
  const errorId = useId();

  return (
    <div
      className="sunga-fade-up mb-5"
      style={{ animationDelay: '0.31s' }}
      role="radiogroup"
      aria-labelledby={groupLabelId}
      aria-describedby={error ? errorId : undefined}
    >
      <p
        id={groupLabelId}
        className="mb-2.5 pl-0.5 text-[13px] font-medium tracking-[0.015em] text-[#F5F7FF]"
      >
        Quel type de compte souhaitez-vous créer ?
      </p>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {ROLE_OPTIONS.map((option) => {
          const isSelected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(option.id)}
              className={`group flex min-h-[108px] cursor-pointer flex-col items-start rounded-2xl border p-3.5 text-left transition-all duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5] ${
                isSelected
                  ? 'border-[#087FF5] bg-[#087FF5]/[0.14]'
                  : 'border-[#343B5C] bg-[#05091F]/70 hover:border-[#087FF5]/55'
              }`}
              style={
                isSelected
                  ? {
                      boxShadow:
                        '0 8px 22px rgba(8, 127, 245, 0.24), inset 0 0 0 1px rgba(8, 127, 245, 0.35)',
                    }
                  : undefined
              }
            >
              <div className="mb-2.5 flex w-full items-center justify-between">
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-200 ${
                    isSelected
                      ? 'bg-[#087FF5]/20 text-[#087FF5]'
                      : 'bg-[#343B5C]/45 text-[#F5F7FF]/75'
                  }`}
                >
                  {option.id === 'client' ? (
                    <User className="h-[18px] w-[18px]" />
                  ) : (
                    <Wrench className="h-[18px] w-[18px]" />
                  )}
                </span>

                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 items-center justify-center rounded-full border-[1.5px] transition-colors duration-200 ${
                    isSelected ? 'border-[#087FF5]' : 'border-[#343B5C]'
                  }`}
                >
                  {isSelected ? (
                    <span className="h-2.5 w-2.5 rounded-full bg-[#087FF5]" />
                  ) : null}
                </span>
              </div>

              <span className="text-[15.5px] font-bold leading-5 text-[#F5F7FF]">
                {option.title}
              </span>
              <span className="mt-1 text-[12.5px] leading-[17px] text-[#F5F7FF]/72">
                {option.description}
              </span>
            </button>
          );
        })}
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-2 flex items-center gap-1.5 pl-0.5 text-[12.5px] leading-[17px] text-[#FF7A85]"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
};
