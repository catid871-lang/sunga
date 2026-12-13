import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, MapPin, Sparkles, X } from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { UserProfileState } from '../../data/sungaMockData';
import { formatPhoneDisplay, sanitizePhoneDigits } from '../../utils/authValidation';
import {
  maskPhoneNumber,
  ProfileEditValidationErrors,
  validateProfileEdit,
} from '../../utils/sungaLogic';
import { S1Badge } from '../S1Badge';
import { S1Logo } from '../S1Logo';
import { VerifiedBlueBadge } from '../VerifiedBlueBadge';
import { WebProviderImage } from '../media/WebProviderMedia';
import { WebProfileHeader } from './WebProfileHeader';
import { S1ScreenId, WebS1CenterScreen } from './S1CenterComponents';

interface WebProfileScreenProps {
  profile: UserProfileState;
  onUpdateProfile: (next: UserProfileState) => void;
  onSignOutToLogin: () => void;
}

export const WebProfileScreen: React.FC<WebProfileScreenProps> = ({
  profile,
  onUpdateProfile,
  onSignOutToLogin,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [showS1Center, setShowS1Center] = useState(false);
  const [s1InitialScreen, setS1InitialScreen] = useState<S1ScreenId>('discovery');
  const [draft, setDraft] = useState<UserProfileState>(profile);
  const [errors, setErrors] = useState<ProfileEditValidationErrors>({});
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const [isPublishingOpen, setIsPublishingOpen] = useState(false);
  const [pubTitle, setPubTitle] = useState('');
  const [pubCategory, setPubCategory] = useState(profile.providerDetails.mainProfession || 'Plomberie');
  const [pubDescription, setPubDescription] = useState('');
  const [pubPrice, setPubPrice] = useState('');
  const [pubCommune, setPubCommune] = useState(profile.commune || 'Gombe');
  const [pubError, setPubError] = useState<string | null>(null);

  const handlePublishService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubTitle.trim() || !pubDescription.trim() || !pubPrice.trim()) {
      setPubError('Veuillez renseigner le titre, la description et le tarif de la prestation.');
      return;
    }
    const newService = {
      id: `svc-${Date.now()}`,
      title: pubTitle.trim(),
      category: pubCategory.trim(),
      description: pubDescription.trim(),
      price: pubPrice.trim(),
      commune: pubCommune.trim(),
      date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
    const existingServices = profile.providerDetails.publishedServices ?? [];
    const nextServices = [newService, ...existingServices];
    const nextPortfolio = [newService.title, ...profile.providerDetails.portfolioLabels];

    const nextProfile: UserProfileState = {
      ...profile,
      providerDetails: {
        ...profile.providerDetails,
        publishedServices: nextServices,
        portfolioLabels: nextPortfolio,
      },
    };
    onUpdateProfile(nextProfile);
    setIsPublishingOpen(false);
    setPubTitle('');
    setPubDescription('');
    setPubPrice('');
    setSavedBanner(`Prestation « ${newService.title} » publiée avec succès sur SUNGA !`);
  };

  useEffect(() => {
    if (!isEditing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsEditing(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEditing]);

  const openEditor = () => {
    setDraft(profile);
    setErrors({});
    setIsEditing(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateProfileEdit(draft);
    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }
    onUpdateProfile(draft);
    setIsEditing(false);
    setSavedBanner('Profil mis à jour localement (démonstration en mémoire).');
  };

  const isProvider = profile.accountType === 'provider';

  return (
    <div className="space-y-4 pb-6">
      <WebProfileHeader profile={profile} />

      {savedBanner ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/[0.08] px-4 py-3.5 text-[0.9375rem] font-medium text-[#000000]"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[#FF7900]" aria-hidden="true" />
          <span>{savedBanner}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Informations personnelles */}
        <section className="rounded-[22px] border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5">
          <h2 className="mb-3 text-[1.125rem] font-bold text-[#000000]">
            Informations personnelles
          </h2>
          <dl className="divide-y divide-[#D9D9D9]">
            <InfoRow label="Nom" value={profile.lastName} />
            <InfoRow label="Postnom" value={profile.middleName || 'Non renseigné'} />
            <InfoRow label="Prénom" value={profile.firstName} />
            <InfoRow label="Email" value={profile.email || 'Non connecté'} />
            <InfoRow
              label="Langue préférée"
              value={(profile.preferredLanguage || 'fr').toUpperCase()}
            />
            <InfoRow
              label="Téléphone (optionnel)"
              value={maskPhoneNumber(profile.dialCode, profile.phoneDigits)}
            />
            <InfoRow label="Commune" value={profile.commune || 'Non renseignée'} />
            <InfoRow label="Quartier" value={profile.quartier || 'Non renseigné'} />
          </dl>
        </section>

        {/* Section dédiée uniquement aux comptes Prestataire */}
        {isProvider ? (
          <section className="rounded-[22px] border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[1.125rem] font-bold text-[#000000]">Profil Prestataire</h2>
              {profile.providerDetails.isVerifiedDemo &&
              profile.providerDetails.verificationBadgeStatus !== 'unverified' ? (
                <VerifiedBlueBadge size="sm" />
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9D9D9] bg-[#F2F2F2] px-2.5 py-1 text-[0.8125rem] font-medium text-[#737373]">
                  Non vérifié
                </span>
              )}
            </div>
            <dl className="divide-y divide-[#D9D9D9]">
              {profile.providerDetails.displayName ? (
                <InfoRow
                  label="Nom professionnel"
                  value={profile.providerDetails.displayName}
                />
              ) : null}
              <InfoRow
                label="Métier principal"
                value={profile.providerDetails.mainProfession}
              />
              {profile.providerDetails.accountStatus ? (
                <InfoRow
                  label="Statut du compte"
                  value={
                    profile.providerDetails.accountStatus === 'pending'
                      ? 'En attente de validation (visibilité masquée)'
                      : profile.providerDetails.accountStatus
                  }
                />
              ) : null}
              <InfoRow label="Compétences" value={profile.providerDetails.skills || 'À compléter'} />
              <InfoRow
                label="Expérience"
                value={profile.providerDetails.yearsExperience || 'Non renseignée'}
              />
              <InfoRow
                label="Description"
                value={profile.providerDetails.description || 'À compléter'}
              />
              <InfoRow
                label="Tarifs indicatifs"
                value={profile.providerDetails.indicativeRates || 'À définir (CDF)'}
              />
              <InfoRow
                label="Zone d'intervention"
                value={profile.providerDetails.interventionZone || 'À compléter'}
              />
              <InfoRow
                label="Disponibilité"
                value={profile.providerDetails.availability || 'À définir'}
              />
              <InfoRow
                label="Présentation vidéo"
                value={profile.providerDetails.videoDemoLabel}
              />
              <InfoRow
                label="Portfolio"
                value={
                  profile.providerDetails.portfolioLabels.length > 0
                    ? profile.providerDetails.portfolioLabels.join(' · ')
                    : 'À compléter ultérieurement'
                }
              />
            </dl>
          </section>
        ) : null}
      </div>

      {/* Section Prestataire : « Ma visibilité sur SUNGA » */}
      {isProvider ? (
        <section
          aria-labelledby="visibility-section-title"
          className="rounded-[22px] border-[1.5px] border-[#FF7900]/45 bg-[#FFF4EA]/50 p-5"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF7900] px-2.5 py-1 text-[0.75rem] font-bold uppercase tracking-wider text-[#FFFFFF]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Espace Prestataire
              </span>
              <h2
                id="visibility-section-title"
                className="mt-1.5 text-[1.25rem] font-bold text-[#000000]"
              >
                Ma visibilité sur SUNGA
              </h2>
            </div>
            <span className="rounded-xl border border-[#D9D9D9] bg-[#FFFFFF] px-3 py-1.5 text-[0.875rem] font-bold text-[#000000]">
              {profile.providerDetails.promotionStatus === 'active'
                ? 'Active (démo)'
                : profile.providerDetails.promotionStatus === 'expired'
                  ? 'Expirée'
                  : 'Inactive (Offre gratuite)'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Statut, dates & médias utilisés */}
            <div className="space-y-3 rounded-2xl border border-[#D9D9D9] bg-[#FFFFFF] p-4">
              <dl className="divide-y divide-[#D9D9D9]">
                <InfoRow
                  label="Statut actuel de mise en avant"
                  value={
                    profile.providerDetails.promotionStatus === 'active'
                      ? 'Active — visible dans À LA UNE'
                      : profile.providerDetails.promotionStatus === 'expired'
                        ? 'Expirée — retirée automatiquement de À LA UNE'
                        : 'Non activée (profil gratuit standard)'
                  }
                />
                <InfoRow
                  label="Date de début"
                  value={profile.providerDetails.promotionStartDate || '—'}
                />
                <InfoRow
                  label="Date d'expiration"
                  value={profile.providerDetails.promotionEndDate || '—'}
                />
                <InfoRow
                  label="Médias utilisés"
                  value={
                    profile.providerDetails.promotionMediaType === 'video'
                      ? `Vidéo · ${profile.providerDetails.videoDemoLabel}`
                      : 'Photo professionnelle et réalisations'
                  }
                />
              </dl>

              <button
                type="button"
                onClick={() => {
                  setS1InitialScreen('one_product');
                  setShowS1Center(true);
                }}
                className="mt-2 min-h-[50px] w-full cursor-pointer rounded-xl border border-[#FF7900] bg-[#FF7900] px-4 py-2.5 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:border-[#FF922E] hover:bg-[#FF922E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
              >
                Gérer ONE PRODUCT dans SUNGA ONE
              </button>
            </div>

            {/* Aperçu de la carte publicitaire */}
            <div className="rounded-2xl border border-[#D9D9D9] bg-[#FFFFFF] p-4">
              <p className="mb-2.5 text-[0.875rem] font-bold text-[#4D4D4D]">
                Aperçu de la carte publicitaire (À LA UNE)
              </p>
              <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-3 shadow-sm">
                <div className="relative">
                  <WebProviderImage
                    src={
                      profile.providerDetails.promotionMediaUrl ??
                      '/assets/sunga/prov-2-photo.svg'
                    }
                    alt={`Aperçu carte publicitaire de ${profile.firstName} ${profile.lastName}`}
                    fallbackInitials={`${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase()}
                    aspectClassName="aspect-[16/9]"
                  />
                  <div className="absolute left-2.5 top-2.5">
                    <S1Badge />
                  </div>
                </div>
                <p className="mt-2.5 text-[1rem] font-bold text-[#000000]">
                  {profile.firstName} {profile.lastName}
                </p>
                <p className="text-[0.875rem] font-bold text-[#FF7900]">
                  {profile.providerDetails.mainProfession}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-[0.8125rem] text-[#4D4D4D]">
                  <MapPin className="h-3.5 w-3.5 text-[#737373]" aria-hidden="true" />
                  <span>
                    {profile.commune} · {profile.quartier}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Section Prestataire : « Publication de prestations » (côté prestataire uniquement) */}
      {isProvider ? (
        <section
          aria-labelledby="published-services-title"
          className="rounded-[22px] border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF7900]/12 px-2.5 py-1 text-[0.75rem] font-bold uppercase tracking-wider text-[#FF7900]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Catalogue professionnel
              </span>
              <h2
                id="published-services-title"
                className="mt-1 text-[1.25rem] font-bold text-[#000000]"
              >
                Mes prestations publiées
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setPubError(null);
                setIsPublishingOpen(true);
              }}
              className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl bg-[#FF7900] px-4 py-2.5 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E]"
            >
              <span>+ Publier une prestation</span>
            </button>
          </div>

          {profile.providerDetails.publishedServices && profile.providerDetails.publishedServices.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {profile.providerDetails.publishedServices.map((svc) => (
                <div key={svc.id} className="rounded-2xl border border-[#D9D9D9] bg-[#F9FAFB] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-md bg-[#FF7900]/10 px-2 py-0.5 text-[0.75rem] font-bold text-[#FF7900]">
                      {svc.category}
                    </span>
                    <span className="text-[0.75rem] text-[#737373]">{svc.date}</span>
                  </div>
                  <h3 className="mt-2 text-[1rem] font-bold text-[#000000]">{svc.title}</h3>
                  <p className="mt-1 text-[0.875rem] text-[#4D4D4D] line-clamp-2">{svc.description}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-[#D9D9D9] pt-2.5">
                    <span className="text-[0.875rem] font-bold text-[#FF7900]">{svc.price}</span>
                    <span className="flex items-center gap-1 text-[0.8125rem] text-[#737373]">
                      <MapPin className="h-3 w-3" /> {svc.commune}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#D9D9D9] bg-[#F2F2F2]/60 p-6 text-center">
              <p className="text-[0.9375rem] font-medium text-[#737373]">
                Aucune prestation publiée pour le moment. Publiez vos offres de services pour attirer des clients à Kinshasa.
              </p>
              <button
                type="button"
                onClick={() => {
                  setPubError(null);
                  setIsPublishingOpen(true);
                }}
                className="mt-3 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-[#FF7900] bg-[#FFFFFF] px-4 py-2 font-bold text-[#FF7900] hover:bg-[#FF7900]/10"
              >
                Publier ma première prestation
              </button>
            </div>
          )}
        </section>
      ) : null}

      {/* Centre SUNGA ONE (S1) — Écosystème commercial et de paiement */}
      {isProvider ? (
        <section className="rounded-[22px] border-[1.5px] border-[#FF7900] bg-[#05091F] p-5 text-[#FFFFFF]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <S1Logo size="lg" variant="icon" />
              <div>
                <span className="rounded bg-[#FF7900] px-2 py-0.5 text-[0.6875rem] font-black tracking-wider uppercase text-[#FFFFFF]">
                  Centre S1 officiel
                </span>
                <h2 className="mt-1 text-[1.25rem] font-bold text-[#FFFFFF]">
                  SUNGA ONE (Écosystème & Paiements)
                </h2>
                <p className="text-[0.875rem] text-[#F2F2F2]/80">
                  Gérez vos promotions, vérifications professionnelles, réponse automatique et paiements.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setS1InitialScreen('discovery');
                setShowS1Center(true);
              }}
              className="cursor-pointer rounded-xl bg-[#FF7900] px-5 py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E] transition-colors shadow-md"
            >
              Ouvrir SUNGA ONE
            </button>
          </div>
        </section>
      ) : null}

      {/* Actions */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={openEditor}
          className="min-h-[54px] flex-1 cursor-pointer rounded-2xl border border-[#FF7900] bg-[#FF7900] px-5 py-3 text-[1rem] font-bold text-[#FFFFFF] transition-colors hover:border-[#FF922E] hover:bg-[#FF922E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
        >
          Modifier mon profil
        </button>

        <button
          type="button"
          onClick={onSignOutToLogin}
          className="min-h-[54px] cursor-pointer rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] px-5 py-3 text-[0.9375rem] font-bold text-[#000000] transition-colors hover:border-[#FF7900] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
        >
          Revenir à l&apos;écran de connexion
        </button>
      </div>

      {showS1Center ? (
        <WebS1CenterScreen
          profile={profile}
          initialScreen={s1InitialScreen}
          onClose={() => setShowS1Center(false)}
          onUpdateProfile={onUpdateProfile}
        />
      ) : null}

      {/* Modale locale de modification */}
      {isEditing ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#000000]/55 p-0 sm:items-center sm:p-4"
          onClick={() => setIsEditing(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-modal-title"
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5 text-[#000000] shadow-[0_16px_40px_rgba(0,0,0,0.2)] sm:rounded-[24px] sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#D9D9D9] pb-3">
              <h2 id="edit-profile-modal-title" className="text-[1.25rem] font-bold text-[#000000]">
                Modifier mon profil
              </h2>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                aria-label="Fermer l'édition du profil"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] text-[#000000] hover:border-[#FF7900]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              {/* Type de compte (aperçu local) */}
              <div>
                <p className="mb-2 text-[0.9375rem] font-medium text-[#000000]">
                  Type de compte (aperçu démonstration)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['client', 'provider'] as const).map((type) => {
                    const active = draft.accountType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDraft((p) => ({ ...p, accountType: type }))}
                        className={`inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[1.5px] px-3 text-[0.9375rem] transition-colors ${
                          active
                            ? 'border-[#FF7900] bg-[#FF7900] font-bold text-[#FFFFFF]'
                            : 'border-[#D9D9D9] bg-[#F2F2F2] font-medium text-[#000000] hover:border-[#FF7900]'
                        }`}
                      >
                        {active ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                        <span>{type === 'client' ? 'Client' : 'Prestataire'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Field
                id="edit-lastName"
                label="Nom"
                value={draft.lastName}
                onChange={(lastName) => setDraft((p) => ({ ...p, lastName }))}
                error={errors.lastName}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  id="edit-middleName"
                  label="Postnom"
                  value={draft.middleName}
                  onChange={(middleName) => setDraft((p) => ({ ...p, middleName }))}
                />
                <Field
                  id="edit-firstName"
                  label="Prénom"
                  value={draft.firstName}
                  onChange={(firstName) => setDraft((p) => ({ ...p, firstName }))}
                  error={errors.firstName}
                />
              </div>
              <Field
                id="edit-phone"
                label="Téléphone (optionnel)"
                value={formatPhoneDisplay(draft.phoneDigits, 9)}
                onChange={(val) =>
                  setDraft((p) => ({
                    ...p,
                    phoneDigits: sanitizePhoneDigits(val).slice(0, 9),
                  }))
                }
                error={errors.phoneDigits}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-commune"
                    className="mb-1.5 block text-[0.9375rem] font-medium text-[#000000]"
                  >
                    Commune
                  </label>
                  <select
                    id="edit-commune"
                    value={draft.commune}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, commune: e.target.value }))
                    }
                    className="min-h-[48px] w-full rounded-xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] px-3 text-[1rem] text-[#000000] focus:border-[#FF7900] focus:outline-none"
                  >
                    {KINSHASA_COMMUNES.map((c) => (
                      <option
                        key={c.id}
                        value={c.name}
                        className="bg-[#FFFFFF] text-[#000000]"
                      >
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {errors.commune ? (
                    <p className="mt-1 text-[0.875rem] font-medium text-[#C62828]">{errors.commune}</p>
                  ) : null}
                </div>

                <Field
                  id="edit-quartier"
                  label="Quartier"
                  value={draft.quartier}
                  onChange={(quartier) => setDraft((p) => ({ ...p, quartier }))}
                  error={errors.quartier}
                />
              </div>

              {draft.accountType === 'provider' ? (
                <div className="space-y-3 rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#F2F2F2] p-4">
                  <p className="text-[0.9375rem] font-bold text-[#FF7900]">
                    Informations Prestataire
                  </p>
                  <Field
                    id="edit-mainProfession"
                    label="Métier principal"
                    value={draft.providerDetails.mainProfession}
                    onChange={(mainProfession) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, mainProfession },
                      }))
                    }
                    error={errors.mainProfession}
                  />
                  <Field
                    id="edit-skills"
                    label="Compétences"
                    value={draft.providerDetails.skills}
                    onChange={(skills) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, skills },
                      }))
                    }
                  />
                  <Field
                    id="edit-rates"
                    label="Tarifs indicatifs"
                    value={draft.providerDetails.indicativeRates}
                    onChange={(indicativeRates) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, indicativeRates },
                      }))
                    }
                  />
                </div>
              ) : null}

              <button
                type="submit"
                className="mt-2 min-h-[54px] w-full cursor-pointer rounded-2xl border border-[#FF7900] bg-[#FF7900] px-4 py-3 text-[1rem] font-bold text-[#FFFFFF] hover:border-[#FF922E] hover:bg-[#FF922E]"
              >
                Enregistrer localement
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal de publication de prestation (Prestataire uniquement) */}
      {isPublishingOpen && isProvider ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-lg rounded-[24px] border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="publish-modal-title" className="text-[1.25rem] font-bold text-[#000000]">
                Publier une nouvelle prestation
              </h2>
              <button
                type="button"
                onClick={() => setIsPublishingOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2F2F2] text-[#000000] hover:bg-[#D9D9D9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePublishService} className="space-y-4">
              <div>
                <label className="mb-1 block text-[0.875rem] font-medium text-[#000000]">
                  Titre de la prestation
                </label>
                <input
                  type="text"
                  placeholder="Ex: Réparation complète de tableau électrique"
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border-[1.5px] border-[#D9D9D9] px-3.5 text-[0.9375rem] text-[#000000] focus:border-[#FF7900] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.875rem] font-medium text-[#000000]">
                  Catégorie
                </label>
                <input
                  type="text"
                  value={pubCategory}
                  onChange={(e) => setPubCategory(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border-[1.5px] border-[#D9D9D9] px-3.5 text-[0.9375rem] text-[#000000] focus:border-[#FF7900] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.875rem] font-medium text-[#000000]">
                  Description détaillée
                </label>
                <textarea
                  rows={3}
                  placeholder="Décrivez votre service, votre matériel, vos garanties..."
                  value={pubDescription}
                  onChange={(e) => setPubDescription(e.target.value)}
                  className="w-full rounded-xl border-[1.5px] border-[#D9D9D9] p-3 text-[0.9375rem] text-[#000000] focus:border-[#FF7900] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[0.875rem] font-medium text-[#000000]">
                    Tarif indicatif
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: 25 000 FC / intervention"
                    value={pubPrice}
                    onChange={(e) => setPubPrice(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border-[1.5px] border-[#D9D9D9] px-3.5 text-[0.9375rem] text-[#000000] focus:border-[#FF7900] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[0.875rem] font-medium text-[#000000]">
                    Commune d&apos;intervention
                  </label>
                  <input
                    type="text"
                    value={pubCommune}
                    onChange={(e) => setPubCommune(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border-[1.5px] border-[#D9D9D9] px-3.5 text-[0.9375rem] text-[#000000] focus:border-[#FF7900] focus:outline-none"
                  />
                </div>
              </div>

              {pubError ? (
                <p className="text-[0.875rem] font-medium text-[#C62828]">{pubError}</p>
              ) : null}

              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsPublishingOpen(false)}
                  className="min-h-[48px] flex-1 rounded-xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] px-4 font-bold text-[#000000] hover:bg-[#F2F2F2]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[48px] flex-1 rounded-xl bg-[#FF7900] px-4 font-bold text-[#FFFFFF] hover:bg-[#FF922E]"
                >
                  Publier la prestation
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};

const InfoRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="py-3">
    <dt className="text-[0.9375rem] font-medium text-[#737373] dark:text-[#8C9AA8]">{label}</dt>
    <dd className="mt-1 text-[1rem] font-medium text-[#000000] dark:text-[#FFFFFF]">{value}</dd>
  </div>
);

const Field: React.FC<{
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}> = ({ id, label, value, onChange, error }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-[0.9375rem] font-medium text-[#000000] dark:text-[#FFFFFF]">
      {label}
    </label>
    <input
      id={id}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-[48px] w-full rounded-xl border-[1.5px] border-[#D9D9D9] dark:border-[#2A374F] bg-[#FFFFFF] dark:bg-[#121A2C] px-3.5 text-[1rem] text-[#000000] dark:text-[#FFFFFF] focus:border-[#FF7900] focus:outline-none"
    />
    {error ? <p className="mt-1 text-[0.875rem] font-medium text-[#C62828]">{error}</p> : null}
  </div>
);
