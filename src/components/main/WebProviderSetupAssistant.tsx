import React from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  Layers,
  MapPinned,
  ShieldAlert,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { UserProfileState } from '../../data/sungaMockData';

interface WebProviderSetupAssistantProps {
  profile: UserProfileState;
  warnings?: readonly string[];
  onGoToProfile: () => void;
  onGoToHome: () => void;
}

export const WebProviderSetupAssistant: React.FC<
  WebProviderSetupAssistantProps
> = ({ profile, warnings = [], onGoToProfile, onGoToHome }) => {
  const todoItems = [
    {
      icon: FolderKanban,
      title: 'Portfolio & réalisations',
      desc: 'Ajoutez des photos de vos travaux réalisés à Kinshasa.',
    },
    {
      icon: Video,
      title: 'Vidéo de présentation',
      desc: 'Présentez votre savoir-faire en quelques secondes.',
    },
    {
      icon: CalendarClock,
      title: 'Disponibilités',
      desc: 'Indiquez vos jours et horaires d’intervention.',
    },
    {
      icon: Layers,
      title: 'Services supplémentaires',
      desc: profile.providerDetails.deferredCategoryName
        ? `Complétez votre service « ${profile.providerDetails.deferredCategoryName} » et vos prestations.`
        : 'Détaillez vos prestations et tarifs indicatifs.',
    },
    {
      icon: MapPinned,
      title: "Zones d'intervention",
      desc: 'Ajustez les communes et quartiers que vous desservez.',
    },
    {
      icon: ShieldCheck,
      title: 'Documents de vérification (SUNGA ONE)',
      desc: 'Soumettez vos justificatifs pour demander le badge officiel.',
    },
  ];

  return (
    <section
      aria-labelledby="provider-setup-title"
      className="mx-auto w-full max-w-3xl space-y-4 pb-6"
    >
      <div className="rounded-[24px] border-[1.5px] border-[#FF7900] bg-[#FFFFFF] dark:bg-[#121829] p-5 shadow-[0_10px_28px_rgba(0,0,0,0.06)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF7900]/12 px-2.5 py-1 text-[0.75rem] font-bold uppercase tracking-wider text-[#FF7900]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Profil prestataire créé
            </span>
            <h1
              id="provider-setup-title"
              className="mt-2 text-[1.5rem] font-bold leading-tight text-[#000000] dark:text-[#FFFFFF]"
            >
              Bienvenue,{' '}
              {profile.providerDetails.displayName || profile.firstName}
            </h1>
            <p className="mt-1 text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
              Votre compte professionnel est enregistré. Complétez votre espace
              à votre rythme avant votre mise en ligne publique.
            </p>
          </div>
        </div>

        {/* Statuts réels retournés par le modèle sécurisé (jamais auto-validés) */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-2xl border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#1E293B] p-4 sm:grid-cols-3">
          <div>
            <p className="text-[0.75rem] font-medium text-[#737373] dark:text-[#94A3B8]">
              Statut du compte
            </p>
            <p className="mt-0.5 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
              En attente (pending)
            </p>
          </div>
          <div>
            <p className="text-[0.75rem] font-medium text-[#737373] dark:text-[#94A3B8]">
              Visibilité publique
            </p>
            <p className="mt-0.5 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
              Masquée jusqu&apos;à validation
            </p>
          </div>
          <div>
            <p className="text-[0.75rem] font-medium text-[#737373] dark:text-[#94A3B8]">
              Vérification professionnelle
            </p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-[0.9375rem] font-bold text-[#737373] dark:text-[#CBD5E1]">
              <ShieldAlert className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
              <span>Non vérifié</span>
            </p>
          </div>
        </div>

        {warnings.length > 0 ? (
          <div
            role="status"
            className="mt-4 space-y-1 rounded-xl border border-[#FF7900]/50 bg-[#FF7900]/[0.08] px-3.5 py-2.5 text-[0.875rem] text-[#000000] dark:text-[#FFFFFF]"
          >
            {warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </div>
        ) : null}

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {todoItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-2xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] p-3.5"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF7900]/12 text-[#FF7900]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[0.8125rem] leading-5 text-[#4D4D4D] dark:text-[#CBD5E1]">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={onGoToProfile}
            className="inline-flex min-h-[52px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FF7900] px-5 py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E]"
          >
            <span>Compléter mon profil professionnel</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onGoToHome}
            className="inline-flex min-h-[52px] cursor-pointer items-center justify-center rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] px-5 py-3 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900]"
          >
            Accéder à l&apos;accueil
          </button>
        </div>
      </div>
    </section>
  );
};
