import React, { useId } from 'react';
import { AlertCircle, Check, User, Wrench } from 'lucide-react';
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
      style={{ animationDelay: '0.2s' }}
      role="radiogroup"
      aria-labelledby={groupLabelId}
      aria-describedby={error ? errorId : undefined}
    >
      <p
        id={groupLabelId}
        className="mb-2.5 pl-0.5 text-[0.9375rem] font-medium tracking-[0.01em] text-[#000000]"
      >
        Quel type de compte souhaitez-vous créer ?
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {ROLE_OPTIONS.map((option) => {
          const isSelected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(option.id)}
              className={`group flex min-h-[120px] cursor-pointer flex-col items-start rounded-2xl border-[1.5px] p-4 text-left transition-all duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900] ${
                isSelected
                  ? 'border-[#FF7900] bg-[#FF7900]/[0.07]'
                  : 'border-[#D9D9D9] bg-[#F2F2F2] hover:border-[#FF7900]'
              }`}
              style={
                isSelected
                  ? {
                      boxShadow: '0 6px 18px rgba(255, 121, 0, 0.14)',
                    }
                  : undefined
              }
            >
              <div className="mb-3 flex w-full items-center justify-between gap-2">
                <span
                  aria-hidden="true"
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-200 ${
                    isSelected
                      ? 'bg-[#FF7900] text-[#FFFFFF]'
                      : 'border border-[#D9D9D9] bg-[#FFFFFF] text-[#000000]'
                  }`}
                >
                  {option.id === 'client' ? (
                    <User className="h-5 w-5" />
                  ) : (
                    <Wrench className="h-5 w-5" />
                  )}
                </span>

                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors duration-200 ${
                    isSelected
                      ? 'border-[#FF7900] bg-[#FF7900] text-[#FFFFFF]'
                      : 'border-[#737373] bg-[#FFFFFF]'
                  }`}
                >
                  {isSelected ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : null}
                </span>
              </div>

              <span className="text-[1.125rem] font-bold leading-6 text-[#000000]">
                {option.title}
              </span>
              {isSelected ? (
                <span className="mt-0.5 text-[0.8125rem] font-bold text-[#FF7900]">
                  Sélectionné
                </span>
              ) : null}
              <span className="mt-1 text-[0.9375rem] leading-[1.375rem] text-[#4D4D4D]">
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
          className="mt-2 flex items-center gap-1.5 pl-0.5 text-[0.875rem] font-medium leading-5 text-[#C62828]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
};
