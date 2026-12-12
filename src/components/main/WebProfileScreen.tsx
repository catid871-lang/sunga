import React, { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { UserProfileState } from '../../data/sungaMockData';
import { formatPhoneDisplay, sanitizePhoneDigits } from '../../utils/authValidation';
import {
  maskPhoneNumber,
  ProfileEditValidationErrors,
  validateProfileEdit,
} from '../../utils/sungaLogic';
import { WebProfileHeader } from './WebProfileHeader';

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
  const [draft, setDraft] = useState<UserProfileState>(profile);
  const [errors, setErrors] = useState<ProfileEditValidationErrors>({});
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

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
          className="flex items-center gap-2.5 rounded-2xl border border-[#087FF5]/40 bg-[#087FF5]/[0.12] px-4 py-3 text-[13px] text-[#F5F7FF]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#087FF5]" aria-hidden="true" />
          <span>{savedBanner}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Informations personnelles */}
        <section className="rounded-[22px] border border-[#343B5C]/90 bg-[#05091F]/80 p-5 backdrop-blur-xl">
          <h2 className="mb-3 text-[16px] font-bold text-[#F5F7FF]">
            Informations personnelles
          </h2>
          <dl className="divide-y divide-[#343B5C]/50">
            <InfoRow label="Nom" value={profile.lastName} />
            <InfoRow label="Postnom" value={profile.middleName || 'Non renseigné'} />
            <InfoRow label="Prénom" value={profile.firstName} />
            <InfoRow
              label="Téléphone"
              value={maskPhoneNumber(profile.dialCode, profile.phoneDigits)}
            />
            <InfoRow label="Commune" value={profile.commune} />
            <InfoRow label="Quartier" value={profile.quartier} />
          </dl>
        </section>

        {/* Section dédiée uniquement aux comptes Prestataire */}
        {isProvider ? (
          <section className="rounded-[22px] border border-[#343B5C]/90 bg-[#05091F]/80 p-5 backdrop-blur-xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-bold text-[#F5F7FF]">Profil Prestataire</h2>
              <span className="text-[12.5px] font-medium text-[#087FF5]">
                {profile.providerDetails.isVerifiedDemo
                  ? 'Vérifié (démo)'
                  : 'Standard (démo)'}
              </span>
            </div>
            <dl className="divide-y divide-[#343B5C]/50">
              <InfoRow
                label="Métier principal"
                value={profile.providerDetails.mainProfession}
              />
              <InfoRow label="Compétences" value={profile.providerDetails.skills} />
              <InfoRow
                label="Expérience"
                value={profile.providerDetails.yearsExperience}
              />
              <InfoRow label="Description" value={profile.providerDetails.description} />
              <InfoRow
                label="Tarifs indicatifs"
                value={profile.providerDetails.indicativeRates}
              />
              <InfoRow
                label="Zone d'intervention"
                value={profile.providerDetails.interventionZone}
              />
              <InfoRow label="Disponibilité" value={profile.providerDetails.availability} />
              <InfoRow
                label="Présentation vidéo"
                value={profile.providerDetails.videoDemoLabel}
              />
              <InfoRow
                label="Portfolio (démo)"
                value={profile.providerDetails.portfolioLabels.join(' · ')}
              />
            </dl>
          </section>
        ) : null}
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={openEditor}
          className="min-h-[50px] flex-1 cursor-pointer rounded-2xl bg-[#087FF5] px-5 py-3 text-[15px] font-bold text-[#F5F7FF] shadow-[0_8px_22px_rgba(8,127,245,0.34)] transition-all hover:bg-[#087FF5]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
        >
          Modifier mon profil
        </button>

        <button
          type="button"
          onClick={onSignOutToLogin}
          className="min-h-[50px] cursor-pointer rounded-2xl border border-[#343B5C] bg-[#05091F]/80 px-5 py-3 text-[14px] font-medium text-[#F5F7FF]/80 transition-colors hover:border-[#087FF5] hover:text-[#F5F7FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
        >
          Revenir à l&apos;écran de connexion
        </button>
      </div>

      {/* Modale locale de modification */}
      {isEditing ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setIsEditing(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-modal-title"
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border border-[#343B5C] bg-[#05091F] p-5 text-[#F5F7FF] shadow-[0_16px_48px_rgba(8,127,245,0.28)] sm:rounded-[24px] sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#343B5C]/70 pb-3">
              <h2 id="edit-profile-modal-title" className="text-[18px] font-bold">
                Modifier mon profil
              </h2>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                aria-label="Fermer l'édition du profil"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-[#F5F7FF]/80 hover:bg-[#343B5C]/45"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              {/* Type de compte (aperçu local) */}
              <div>
                <p className="mb-1.5 text-[12.5px] font-medium text-[#F5F7FF]/75">
                  Type de compte (aperçu démonstration)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['client', 'provider'] as const).map((type) => {
                    const active = draft.accountType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, accountType: type }))}
                        className={`min-h-[42px] cursor-pointer rounded-xl border text-[13.5px] font-medium transition-colors ${
                          active
                            ? 'border-[#087FF5] bg-[#087FF5] text-[#F5F7FF]'
                            : 'border-[#343B5C] bg-black/35 text-[#F5F7FF]/80 hover:border-[#087FF5]/60'
                        }`}
                      >
                        {type === 'client' ? 'Client' : 'Prestataire'}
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
                label="Téléphone"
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
                    className="mb-1.5 block text-[12.5px] font-medium text-[#F5F7FF]"
                  >
                    Commune
                  </label>
                  <select
                    id="edit-commune"
                    value={draft.commune}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, commune: e.target.value }))
                    }
                    className="min-h-[46px] w-full rounded-xl border border-[#343B5C] bg-black/45 px-3 text-[14px] text-[#F5F7FF] focus:border-[#087FF5] focus:outline-none"
                  >
                    {KINSHASA_COMMUNES.map((c) => (
                      <option
                        key={c.id}
                        value={c.name}
                        className="bg-[#05091F] text-[#F5F7FF]"
                      >
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {errors.commune ? (
                    <p className="mt-1 text-[12px] text-[#087FF5]">{errors.commune}</p>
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
                <div className="space-y-3 rounded-2xl border border-[#343B5C]/75 bg-black/30 p-3.5">
                  <p className="text-[12.5px] font-bold text-[#087FF5]">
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
                className="mt-2 min-h-[50px] w-full cursor-pointer rounded-2xl bg-[#087FF5] px-4 py-3 text-[15px] font-bold text-[#F5F7FF] shadow-[0_8px_22px_rgba(8,127,245,0.34)] hover:bg-[#087FF5]/90"
              >
                Enregistrer localement
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};

const InfoRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="py-2.5">
    <dt className="text-[12px] text-[#F5F7FF]/55">{label}</dt>
    <dd className="mt-0.5 text-[14.5px] font-medium text-[#F5F7FF]">{value}</dd>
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
    <label htmlFor={id} className="mb-1.5 block text-[12.5px] font-medium text-[#F5F7FF]">
      {label}
    </label>
    <input
      id={id}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-[46px] w-full rounded-xl border border-[#343B5C] bg-black/45 px-3 text-[14px] text-[#F5F7FF] focus:border-[#087FF5] focus:outline-none"
    />
    {error ? <p className="mt-1 text-[12px] text-[#087FF5]">{error}</p> : null}
  </div>
);
