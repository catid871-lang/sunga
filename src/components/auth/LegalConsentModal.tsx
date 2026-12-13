import React, { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface LegalConsentModalProps {
  docType: 'cgu' | 'privacy' | null;
  onClose: () => void;
}

export const LegalConsentModal: React.FC<LegalConsentModalProps> = ({
  docType,
  onClose,
}) => {
  useEffect(() => {
    if (!docType) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [docType, onClose]);

  if (!docType) return null;

  const isCgu = docType === 'cgu';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#000000]/65 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 text-[#000000] dark:text-[#FFFFFF] shadow-2xl sm:rounded-[24px] sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between border-b border-[#D9D9D9] dark:border-[#334155] pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#FF7900]" aria-hidden="true" />
            <h3 id="legal-modal-title" className="text-[1.125rem] font-bold">
              {isCgu
                ? "Conditions Générales d'Utilisation (SUNGA)"
                : 'Politique de Confidentialité (SUNGA)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#1E293B]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3 text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
          {isCgu ? (
            <>
              <p>
                SUNGA met en relation les habitants et entreprises de Kinshasa (RDC) avec des
                prestataires de services locaux.
              </p>
              <p>
                Les comptes créés par email doivent refléter une identité exacte. Les
                prestataires restent responsables de la qualité de leurs interventions et ne
                peuvent obtenir le badge vérifié qu&apos;après examen officiel SUNGA ONE.
              </p>
              <p>
                Toute tentative de fraude, d&apos;usurpation ou de contournement des règles de
                sécurité entraîne la suspension du compte.
              </p>
            </>
          ) : (
            <>
              <p>
                Votre adresse email est utilisée exclusivement pour l&apos;authentification
                sécurisée par code OTP à 6 chiffres et la gestion de votre session Supabase.
              </p>
              <p>
                Les informations saisies (nom, prénom, commune, quartier, photo de profil
                optionnelle et fiche professionnelle) sont enregistrées dans votre espace
                protégé par les règles d&apos;accès RLS.
              </p>
              <p>
                Les documents de vérification éventuels restent privés et ne sont jamais
                rendus publics.
              </p>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 min-h-[48px] w-full cursor-pointer rounded-xl bg-[#FF7900] px-4 font-bold text-[#FFFFFF] hover:bg-[#FF922E]"
        >
          J&apos;ai compris
        </button>
      </div>
    </div>
  );
};
