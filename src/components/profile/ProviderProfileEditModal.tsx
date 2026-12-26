import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, ImagePlus, Loader2 } from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { UserProfileState } from '../../data/sungaMockData';
import {
  ProviderProfileViewData,
  updateOwnProviderProfile,
  uploadProviderAvatar,
  uploadProviderCover,
} from '../../services/providerProfileService';
import { formatPhoneDisplay, sanitizePhoneDigits } from '../../utils/authValidation';

interface ProviderProfileEditModalProps {
  isOpen: boolean;
  data: ProviderProfileViewData;
  userProfile?: UserProfileState;
  onClose: () => void;
  onSaved: (warning?: string) => void;
  onUpdateLocalProfile?: (next: UserProfileState) => void;
}

const INPUT_CLASS =
  'min-h-[46px] w-full rounded-xl border border-[#E5E5E3] dark:border-[#2C2C2A] bg-[#FFFFFF] dark:bg-[#1B1B1A] px-3.5 text-[0.9375rem] font-medium text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E8C] focus:border-[#FF7A00] focus:outline-none transition-colors';

const LABEL_CLASS =
  'mb-1.5 block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]';

export const ProviderProfileEditModal: React.FC<
  ProviderProfileEditModalProps
> = ({ isOpen, data, userProfile, onClose, onSaved, onUpdateLocalProfile }) => {
  const [displayName, setDisplayName] = useState(data.displayName);
  const [mainProfession, setMainProfession] = useState(
    userProfile?.providerDetails.mainProfession || data.specialty || '',
  );
  const [bio, setBio] = useState(data.bio ?? '');
  const [yearsText, setYearsText] = useState(
    data.yearsExperience !== null ? String(data.yearsExperience) : '',
  );
  const [commune, setCommune] = useState(
    data.commune || userProfile?.commune || 'Gombe',
  );
  const [neighborhood, setNeighborhood] = useState(
    data.neighborhood ?? userProfile?.quartier ?? '',
  );
  const [selectedAreas, setSelectedAreas] = useState<string[]>(() =>
    data.serviceAreas.length > 0
      ? data.serviceAreas
      : data.commune
        ? [data.commune]
        : [],
  );
  const [minPriceText, setMinPriceText] = useState(
    data.minPrice !== null ? String(data.minPrice) : '',
  );
  const [maxPriceText, setMaxPriceText] = useState(
    data.maxPrice !== null ? String(data.maxPrice) : '',
  );
  const [currency, setCurrency] = useState<'CDF' | 'USD'>(data.currency);

  // Autres informations modifiables existantes
  const [firstName, setFirstName] = useState(userProfile?.firstName ?? '');
  const [middleName, setMiddleName] = useState(userProfile?.middleName ?? '');
  const [lastName, setLastName] = useState(userProfile?.lastName ?? '');
  const [phoneDigits, setPhoneDigits] = useState(userProfile?.phoneDigits ?? '');
  const [skills, setSkills] = useState(
    userProfile?.providerDetails.skills ?? '',
  );
  const [indicativeRates, setIndicativeRates] = useState(
    userProfile?.providerDetails.indicativeRates ?? '',
  );
  const [availability, setAvailability] = useState(
    userProfile?.providerDetails.availability ?? '',
  );

  // Fichiers médias sélectionnés localement (envoyés uniquement au clic sur « Enregistrer »)
  const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(
    data.cover.signedUrl,
  );
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(
    data.avatarUrl,
  );

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverObjectUrlRef = useRef<string | null>(null);
  const avatarObjectUrlRef = useRef<string | null>(null);

  const revokePreviewUrl = (ref: React.MutableRefObject<string | null>) => {
    if (ref.current) {
      URL.revokeObjectURL(ref.current);
      ref.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setDisplayName(data.displayName);
    setMainProfession(
      userProfile?.providerDetails.mainProfession || data.specialty || '',
    );
    setBio(data.bio ?? '');
    setYearsText(
      data.yearsExperience !== null ? String(data.yearsExperience) : '',
    );
    setCommune(data.commune || userProfile?.commune || 'Gombe');
    setNeighborhood(data.neighborhood ?? userProfile?.quartier ?? '');
    setSelectedAreas(
      data.serviceAreas.length > 0
        ? data.serviceAreas
        : data.commune
          ? [data.commune]
          : [],
    );
    setMinPriceText(data.minPrice !== null ? String(data.minPrice) : '');
    setMaxPriceText(data.maxPrice !== null ? String(data.maxPrice) : '');
    setCurrency(data.currency);
    setFirstName(userProfile?.firstName ?? '');
    setMiddleName(userProfile?.middleName ?? '');
    setLastName(userProfile?.lastName ?? '');
    setPhoneDigits(userProfile?.phoneDigits ?? '');
    setSkills(userProfile?.providerDetails.skills ?? '');
    setIndicativeRates(userProfile?.providerDetails.indicativeRates ?? '');
    setAvailability(userProfile?.providerDetails.availability ?? '');
    revokePreviewUrl(coverObjectUrlRef);
    revokePreviewUrl(avatarObjectUrlRef);
    setPendingCoverFile(null);
    setCoverPreviewUrl(data.cover.signedUrl);
    setPendingAvatarFile(null);
    setAvatarPreviewUrl(data.avatarUrl);
    setErrorMsg(null);
  }, [isOpen, data, userProfile]);

  useEffect(() => {
    return () => {
      revokePreviewUrl(coverObjectUrlRef);
      revokePreviewUrl(avatarObjectUrlRef);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const handleCoverPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    revokePreviewUrl(coverObjectUrlRef);
    const url = URL.createObjectURL(file);
    coverObjectUrlRef.current = url;
    setPendingCoverFile(file);
    setCoverPreviewUrl(url);
  };

  const handleAvatarPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    revokePreviewUrl(avatarObjectUrlRef);
    const url = URL.createObjectURL(file);
    avatarObjectUrlRef.current = url;
    setPendingAvatarFile(file);
    setAvatarPreviewUrl(url);
  };

  const toggleServiceArea = (areaName: string) => {
    setSelectedAreas((prev) =>
      prev.includes(areaName)
        ? prev.filter((item) => item !== areaName)
        : [...prev, areaName],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanName = displayName.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Le nom professionnel doit contenir au moins 2 caractères.');
      return;
    }

    const cleanYears = yearsText.trim();
    let parsedYears: number | null = null;
    if (cleanYears) {
      if (!/^\d+$/.test(cleanYears)) {
        setErrorMsg('Les années d’expérience doivent être un nombre entier.');
        return;
      }
      const n = Number.parseInt(cleanYears, 10);
      if (n < 0 || n > 80) {
        setErrorMsg('Les années d’expérience doivent être comprises entre 0 et 80.');
        return;
      }
      parsedYears = n;
    }

    const parseOptionalNum = (raw: string): number | null => {
      const clean = raw.trim();
      if (!clean) return null;
      const num = Number(clean);
      return Number.isFinite(num) && num >= 0 ? Math.round(num) : NaN;
    };

    const minPrice = parseOptionalNum(minPriceText);
    const maxPrice = parseOptionalNum(maxPriceText);
    if (Number.isNaN(minPrice) || Number.isNaN(maxPrice)) {
      setErrorMsg('Veuillez saisir des prix valides.');
      return;
    }
    if (minPrice !== null && maxPrice !== null && maxPrice < minPrice) {
      setErrorMsg('Le prix maximum doit être supérieur ou égal au prix minimum.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    const warnings: string[] = [];
    let nextAvatarPath = data.avatarPath;
    let nextAvatarUrl = data.avatarUrl;

    if (pendingCoverFile) {
      const coverRes = await uploadProviderCover(pendingCoverFile, {
        previousCoverPath: data.cover.objectPath,
      });
      if (!coverRes.success) {
        setIsSaving(false);
        setErrorMsg(coverRes.error || 'Impossible de mettre à jour la photo de couverture.');
        return;
      }
      if (coverRes.isUnavailable) {
        warnings.push('Couverture enregistrée ; aperçu en cours de synchronisation.');
      }
    }

    if (pendingAvatarFile) {
      const avatarRes = await uploadProviderAvatar(pendingAvatarFile);
      if (!avatarRes.success) {
        setIsSaving(false);
        setErrorMsg(avatarRes.error || 'Impossible de mettre à jour la photo de profil.');
        return;
      }
      nextAvatarPath = avatarRes.avatarPath ?? nextAvatarPath;
      nextAvatarUrl = avatarRes.avatarUrl ?? nextAvatarUrl;
    }

    const cleanPhone = sanitizePhoneDigits(phoneDigits).slice(0, 9);
    const dialCode = userProfile?.dialCode || '+243';
    const phoneE164 =
      userProfile !== undefined
        ? cleanPhone.length > 0
          ? `${dialCode}${cleanPhone}`
          : null
        : undefined;

    const res = await updateOwnProviderProfile({
      providerId: data.providerId,
      displayName: cleanName,
      bio,
      yearsExperience: parsedYears,
      commune,
      neighborhood,
      minPrice,
      maxPrice,
      currency,
      serviceAreas: selectedAreas,
      firstName: userProfile !== undefined ? firstName : undefined,
      lastName: userProfile !== undefined ? lastName : undefined,
      phoneE164,
    });

    setIsSaving(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Impossible d’enregistrer vos modifications.');
      return;
    }

    if (res.warning) {
      warnings.push(res.warning);
    }

    if (userProfile && onUpdateLocalProfile) {
      onUpdateLocalProfile({
        ...userProfile,
        firstName: firstName.trim() || userProfile.firstName,
        middleName: middleName.trim(),
        lastName: lastName.trim() || userProfile.lastName,
        phoneDigits: cleanPhone,
        commune,
        quartier: neighborhood.trim(),
        avatarPath: nextAvatarPath ?? userProfile.avatarPath,
        avatarPublicUrl: nextAvatarUrl ?? userProfile.avatarPublicUrl,
        providerDetails: {
          ...userProfile.providerDetails,
          displayName: cleanName,
          mainProfession: mainProfession.trim(),
          description: bio.trim(),
          yearsExperience: parsedYears !== null ? String(parsedYears) : '',
          skills: skills.trim(),
          indicativeRates: indicativeRates.trim(),
          interventionZone: selectedAreas.join(', '),
          availability: availability.trim(),
          minPrice,
          maxPrice,
          currency,
        },
      });
    }

    onSaved(warnings.length > 0 ? warnings.join(' ') : undefined);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="provider-profile-edit-title"
      className="fixed inset-0 z-[80] flex flex-col bg-[#FFFFFF] dark:bg-[#151515] font-['Manrope',sans-serif] text-[#151515] dark:text-[#FFFFFF]"
    >
      {/* En-tête minimaliste fixe */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-[#EFEFED] dark:border-[#242422] bg-[#FFFFFF] dark:bg-[#151515] px-2 sm:px-5">
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          aria-label="Fermer"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#F5F5F4] dark:hover:bg-[#242422] disabled:opacity-50"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <h2
          id="provider-profile-edit-title"
          className="truncate text-[1.0625rem] font-extrabold tracking-[-0.015em]"
        >
          Modifier le profil
        </h2>
      </header>

      {/* Formulaire scrollable plein écran */}
      <form
        id="provider-profile-edit-form"
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="min-h-0 flex-1 overflow-y-auto pb-8">
          {/* Couverture + Photo de profil de bord à bord */}
          <div className="relative h-40 w-full bg-[#151515] sm:h-48">
            {coverPreviewUrl ? (
              <img
                src={coverPreviewUrl}
                alt="Aperçu de la couverture"
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="h-full w-full bg-gradient-to-br from-[#151515] via-[#261E17] to-[#3B210B]"
              />
            )}
            <div className="absolute inset-0 bg-[#151515]/25" aria-hidden="true" />

            <input
              ref={coverInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleCoverPick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              className="absolute top-3 right-3 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FFFFFF]/92 dark:bg-[#151515]/88 px-3.5 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF] shadow-sm backdrop-blur-sm transition-colors hover:bg-[#FF7A00] hover:text-[#FFFFFF]"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              <span>Couverture</span>
            </button>
          </div>

          <div className="relative z-10 -mt-12 flex flex-col items-center px-4">
            <div className="relative">
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-[#FFFFFF] dark:border-[#151515] bg-[#151515] text-[1.5rem] font-extrabold text-[#FFFFFF] ring-2 ring-[#FF7A00]">
                {avatarPreviewUrl ? (
                  <img
                    src={avatarPreviewUrl}
                    alt="Aperçu de la photo de profil"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{data.initials}</span>
                )}
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarPick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                aria-label="Changer la photo de profil"
                className="absolute right-0 bottom-0 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-[#FFFFFF] dark:border-[#151515] bg-[#FF7A00] text-[#FFFFFF] transition-colors hover:bg-[#E86E00]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className="mt-2 cursor-pointer text-[0.8125rem] font-bold text-[#FF7A00] hover:underline"
            >
              Changer la photo
            </button>
          </div>

          {/* Champs centrés lisibles */}
          <div className="mx-auto mt-6 w-full max-w-2xl space-y-6 px-4 sm:px-6">
            {/* Identité professionnelle */}
            <div className="space-y-4">
              <div>
                <label htmlFor="pro-edit-display-name" className={LABEL_CLASS}>
                  Nom professionnel
                </label>
                <input
                  id="pro-edit-display-name"
                  type="text"
                  required
                  minLength={2}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pro-edit-profession" className={LABEL_CLASS}>
                    Métier principal
                  </label>
                  <input
                    id="pro-edit-profession"
                    type="text"
                    value={mainProfession}
                    onChange={(e) => setMainProfession(e.target.value)}
                    placeholder="Ex : Plombier, Électricien"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="pro-edit-years" className={LABEL_CLASS}>
                    Années d’expérience
                  </label>
                  <input
                    id="pro-edit-years"
                    type="number"
                    min={0}
                    max={80}
                    value={yearsText}
                    onChange={(e) => setYearsText(e.target.value)}
                    placeholder="Ex : 4"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="pro-edit-bio" className={LABEL_CLASS}>
                  Description
                </label>
                <textarea
                  id="pro-edit-bio"
                  rows={4}
                  maxLength={600}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Présentez votre savoir-faire, votre expérience et vos garanties..."
                  className="w-full rounded-xl border border-[#E5E5E3] dark:border-[#2C2C2A] bg-[#FFFFFF] dark:bg-[#1B1B1A] p-3.5 text-[0.9375rem] font-medium leading-relaxed text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E8C] focus:border-[#FF7A00] focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Localisation & Zones d'intervention */}
            <div className="space-y-4 border-t border-[#EFEFED] dark:border-[#242422] pt-6">
              <h3 className="text-[0.9375rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                Lieu et zones d’intervention
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pro-edit-commune" className={LABEL_CLASS}>
                    Commune
                  </label>
                  <select
                    id="pro-edit-commune"
                    value={commune}
                    onChange={(e) => setCommune(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {KINSHASA_COMMUNES.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="pro-edit-neighborhood" className={LABEL_CLASS}>
                    Quartier
                  </label>
                  <input
                    id="pro-edit-neighborhood"
                    type="text"
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    placeholder="Ex : Socimat"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <p className={LABEL_CLASS}>
                  Zones d’intervention ({selectedAreas.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {KINSHASA_COMMUNES.map((c) => {
                    const active = selectedAreas.includes(c.name);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleServiceArea(c.name)}
                        className={`min-h-[38px] cursor-pointer rounded-full px-3.5 text-[0.8125rem] font-semibold transition-colors ${
                          active
                            ? 'bg-[#FF7A00] text-[#FFFFFF]'
                            : 'bg-[#F5F5F4] dark:bg-[#222220] text-[#151515] dark:text-[#E5E5E3] hover:bg-[#EBEBE8] dark:hover:bg-[#2C2C2A]'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Tarifs / Prix */}
            <div className="space-y-4 border-t border-[#EFEFED] dark:border-[#242422] pt-6">
              <h3 className="text-[0.9375rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                Prix et tarifs indicatifs
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="pro-edit-min-price" className={LABEL_CLASS}>
                    Prix minimum
                  </label>
                  <input
                    id="pro-edit-min-price"
                    type="number"
                    min={0}
                    value={minPriceText}
                    onChange={(e) => setMinPriceText(e.target.value)}
                    placeholder="Optionnel"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="pro-edit-max-price" className={LABEL_CLASS}>
                    Prix maximum
                  </label>
                  <input
                    id="pro-edit-max-price"
                    type="number"
                    min={0}
                    value={maxPriceText}
                    onChange={(e) => setMaxPriceText(e.target.value)}
                    placeholder="Optionnel"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="pro-edit-currency" className={LABEL_CLASS}>
                    Devise
                  </label>
                  <select
                    id="pro-edit-currency"
                    aria-label="Devise"
                    value={currency}
                    onChange={(e) =>
                      setCurrency(e.target.value === 'USD' ? 'USD' : 'CDF')
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="CDF">CDF (FC)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="pro-edit-rates-label" className={LABEL_CLASS}>
                  Précision tarifaire
                </label>
                <input
                  id="pro-edit-rates-label"
                  type="text"
                  value={indicativeRates}
                  onChange={(e) => setIndicativeRates(e.target.value)}
                  placeholder="Ex : Déplacement inclus à Gombe"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* Autres informations modifiables existantes */}
            <div className="space-y-4 border-t border-[#EFEFED] dark:border-[#242422] pt-6">
              <h3 className="text-[0.9375rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                Informations complémentaires
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pro-edit-skills" className={LABEL_CLASS}>
                    Compétences
                  </label>
                  <input
                    id="pro-edit-skills"
                    type="text"
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="Ex : Dépannage, installation PPR"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="pro-edit-availability" className={LABEL_CLASS}>
                    Disponibilité
                  </label>
                  <input
                    id="pro-edit-availability"
                    type="text"
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    placeholder="Ex : Lun – Sam, 8h – 18h"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {userProfile ? (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label htmlFor="pro-edit-last-name" className={LABEL_CLASS}>
                        Nom
                      </label>
                      <input
                        id="pro-edit-last-name"
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="pro-edit-middle-name" className={LABEL_CLASS}>
                        Postnom
                      </label>
                      <input
                        id="pro-edit-middle-name"
                        type="text"
                        value={middleName}
                        onChange={(e) => setMiddleName(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="pro-edit-first-name" className={LABEL_CLASS}>
                        Prénom
                      </label>
                      <input
                        id="pro-edit-first-name"
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="pro-edit-phone" className={LABEL_CLASS}>
                      Téléphone
                    </label>
                    <input
                      id="pro-edit-phone"
                      type="tel"
                      value={formatPhoneDisplay(phoneDigits, 9)}
                      onChange={(e) =>
                        setPhoneDigits(sanitizePhoneDigits(e.target.value).slice(0, 9))
                      }
                      placeholder="Ex : 81 234 5678"
                      className={INPUT_CLASS}
                    />
                  </div>
                </>
              ) : null}
            </div>

            {errorMsg ? (
              <p
                role="alert"
                className="text-[0.875rem] font-semibold text-[#C62828] dark:text-[#FCA5A5]"
              >
                {errorMsg}
              </p>
            ) : null}
          </div>
        </div>

        {/* Un seul bouton « Enregistrer » */}
        <footer className="shrink-0 border-t border-[#EFEFED] dark:border-[#242422] bg-[#FFFFFF]/95 dark:bg-[#151515]/95 px-4 py-3.5 backdrop-blur-sm sm:px-6">
          <div className="mx-auto w-full max-w-2xl">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-6 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>Enregistrer</span>
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
};
