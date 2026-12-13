import React, { useState } from 'react';
import { FileText, Info, Shield, Users, X } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import { S1Logo } from '../S1Logo';
import { WebBrandHeader } from '../WebBrandHeader';

export const AboutSettings: React.FC = () => {
  const { t } = useSungaI18n();
  const [modalType, setModalType] = useState<'cgu' | 'privacy' | null>(null);

  return (
    <div className="space-y-6">
      {/* Présentation principale & Logo */}
      <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-6 text-center space-y-3">
        <WebBrandHeader />

        <div className="flex items-center justify-center gap-2 pt-2">
          <span className="rounded-lg bg-[#000000] text-[#FF7900] px-2.5 py-1 text-[0.75rem] font-black tracking-wider uppercase">
            SUNGA MOBILE RDC
          </span>
          <span className="rounded-lg border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#1E293B] px-2.5 py-1 text-[0.75rem] font-bold text-[#000000] dark:text-[#CBD5E1]">
            v1.2.0 · Build 2026.12.01
          </span>
        </div>

        <p className="text-[0.9375rem] text-[#4D4D4D] dark:text-[#CBD5E1] max-w-lg mx-auto leading-relaxed pt-1">
          {t.about.missionContent}
        </p>
      </div>

      {/* Cartes d'informations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Mission */}
        <div className="rounded-2xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#FF7900]">
            <Info className="h-5 w-5" />
            <h3 className="font-bold text-[1rem] text-[#000000] dark:text-[#FFFFFF]">
              {t.about.missionTitle}
            </h3>
          </div>
          <p className="text-[0.875rem] text-[#4D4D4D] dark:text-[#CBD5E1] leading-relaxed">
            Démocratiser la mise en relation sécurisée entre les ménages kinois et les artisans qualifiés. Offrir des tarifs clairs, des avis transparents et une vérification rigoureuse des compétences.
          </p>
        </div>

        {/* Équipe & vision */}
        <div className="rounded-2xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#FF7900]">
            <Users className="h-5 w-5" />
            <h3 className="font-bold text-[1rem] text-[#000000] dark:text-[#FFFFFF]">
              {t.about.teamTitle}
            </h3>
          </div>
          <p className="text-[0.875rem] text-[#4D4D4D] dark:text-[#CBD5E1] leading-relaxed">
            Conçu par une équipe d’ingénieurs passionnés par le développement technologique en République démocratique du Congo, avec une interface haute lisibilité adaptée à toutes les conditions d’éclairage.
          </p>
        </div>
      </div>

      {/* Entité commerciale S1 */}
      <div className="rounded-2xl border border-[#FF7900]/40 bg-[#05091F] p-5 text-[#FFFFFF] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <S1Logo size="lg" variant="icon" />
          <div>
            <span className="rounded bg-[#FF7900] px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wider text-[#FFFFFF]">
              Écosystème S1
            </span>
            <h4 className="font-bold text-[1.125rem] text-[#FFFFFF] mt-1">SUNGA ONE</h4>
            <p className="text-[0.8125rem] text-[#CBD5E1]">
              L&apos;infrastructure de services payants, mise en avant publicitaire et labellisation officielle.
            </p>
          </div>
        </div>
      </div>

      {/* Boutons d'accès aux documents juridiques */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setModalType('cgu')}
          className="flex cursor-pointer items-center justify-between rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-4 font-bold text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 text-[#FF7900]" />
            <span>{t.about.cguButton}</span>
          </div>
          <span className="text-[0.8125rem] text-[#737373]">Consulter</span>
        </button>

        <button
          type="button"
          onClick={() => setModalType('privacy')}
          className="flex cursor-pointer items-center justify-between rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-4 font-bold text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-[#FF7900]" />
            <span>{t.about.privacyButton}</span>
          </div>
          <span className="text-[0.8125rem] text-[#737373]">Consulter</span>
        </button>
      </div>

      {/* Copyright */}
      <div className="text-center pt-2">
        <p className="text-[0.8125rem] text-[#737373] dark:text-[#94A3B8]">
          {t.about.copyrightNotice}
        </p>
      </div>

      {/* Modale CGU / Confidentialité */}
      {modalType ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/60 p-4"
          onClick={() => setModalType(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg max-h-[80vh] overflow-y-auto rounded-2xl border border-[#D9D9D9] bg-[#FFFFFF] dark:bg-[#121829] p-6 text-[#000000] dark:text-[#FFFFFF] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#D9D9D9] dark:border-[#334155] pb-3 mb-4">
              <h3 className="font-bold text-[1.125rem]">
                {modalType === 'cgu'
                  ? 'Conditions Générales d’Utilisation (CGU)'
                  : 'Politique de Confidentialité'}
              </h3>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="rounded-lg p-1 text-[#737373] hover:text-[#000000]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalType === 'cgu' ? (
              <div className="space-y-3 text-[0.875rem] leading-relaxed text-[#4D4D4D] dark:text-[#CBD5E1]">
                <p>
                  <strong>1. Objet :</strong> L’application SUNGA propose une plateforme de mise en relation entre prestataires indépendants et clients à Kinshasa.
                </p>
                <p>
                  <strong>2. Responsabilité :</strong> Les prestataires agissent sous leur responsabilité professionnelle propre. SUNGA valide les pièces justificatives d’identité pour les profils vérifiés.
                </p>
                <p>
                  <strong>3. Paiements :</strong> Tout paiement de mise en avant ou de services SUNGA ONE est soumis aux règles de facturation en Francs Congolais ou devises applicables.
                </p>
                <p>
                  <strong>4. Intégrité :</strong> Les notes et avis ne peuvent être modifiés contre rémunération.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-[0.875rem] leading-relaxed text-[#4D4D4D] dark:text-[#CBD5E1]">
                <p>
                  <strong>1. Données collectées :</strong> Numéro de téléphone, nom, prénom, commune et quartier de résidence.
                </p>
                <p>
                  <strong>2. Confidentialité des numéros :</strong> Les numéros de téléphone ne sont jamais exposés publiquement sur la vitrine et font l’objet d’un masquage partiel.
                </p>
                <p>
                  <strong>3. Stockage local :</strong> Les préférences de notification, thèmes et langues sont conservées localement dans votre appareil (AsyncStorage).
                </p>
                <p>
                  <strong>4. Vos droits :</strong> Vous pouvez à tout moment modifier vos informations dans la rubrique Profil.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};
