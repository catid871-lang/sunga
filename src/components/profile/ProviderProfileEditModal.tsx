import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import {
  ProviderProfileViewData,
  updateOwnProviderProfile,
} from '../../services/providerProfileService';

interface ProviderProfileEditModalProps {
  isOpen: boolean;
  data: ProviderProfileViewData;
  onClose: () => void;
  onSaved: () => void;
}

export const ProviderProfileEditModal: React.FC<
  ProviderProfileEditModalProps
> = ({ isOpen, data, onClose, onSaved }) => {
  const [displayName, setDisplayName] = useState(data.displayName);
  const [bio, setBio] = useState(data.bio ?? '');
  const [yearsText, setYearsText] = useState(
    data.yearsExperience !== null ? String(data.yearsExperience) : '',
  );
  const [commune, setCommune] = useState(data.commune || 'Gombe');
  const [neighborhood, setNeighborhood] = useState(data.neighborhood ?? '');
  const [minPriceText, setMinPriceText] = useState(
    data.minPrice !== null ? String(data.minPrice) : '',
  );
  const [maxPriceText, setMaxPriceText] = useState(
    data.maxPrice !== null ? String(data.maxPrice) : '',
  );
  const [currency, setCurrency] = useState<'CDF' | 'USD'>(data.currency);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDisplayName(data.displayName);
    setBio(data.bio ?? '');
    setYearsText(
      data.yearsExperience !== null ? String(data.yearsExperience) : '',
    );
    setCommune(data.commune || 'Gombe');
    setNeighborhood(data.neighborhood ?? '');
    setMinPriceText(data.minPrice !== null ? String(data.minPrice) : '');
    setMaxPriceText(data.maxPrice !== null ? String(data.maxPrice) : '');
    setCurrency(data.currency);
    setErrorMsg(null);
  }, [isOpen, data]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanYears = yearsText.trim();
    let parsedYears: number | null = null;
    if (cleanYears) {
      if (!/^\d+$/.test(cleanYears)) {
        setErrorMsg('Les années d’expérience doivent être un nombre entier.');
        return;
      }
      const n = Number.parseInt(cleanYears, 10);
      if (n < 0 || n > 80) {
        setErrorMsg('Les années d’expérience doivent être entre 0 et 80.');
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
      setErrorMsg('Veuillez saisir des montants valides.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    const res = await updateOwnProviderProfile({
      providerId: data.providerId,
      displayName,
      bio,
      yearsExperience: parsedYears,
      commune,
      neighborhood,
      minPrice,
      maxPrice,
      currency,
    });
    setIsSaving(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Impossible d’enregistrer vos modifications.');
      return;
    }

    onSaved();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#151515]/65 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-profile-edit-title"
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#EAEAE8] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#1C1C1B] p-5 text-[#151515] dark:text-[#FFFFFF] shadow-2xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-[#EAEAE8] dark:border-[#2E2E2B] pb-3">
          <h2 id="provider-profile-edit-title" className="text-[1.125rem] font-bold">
            Modifier le profil professionnel
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F4] dark:bg-[#2A2A28]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="pro-edit-display-name"
              className="mb-1 block text-[0.8125rem] font-bold"
            >
              Nom professionnel
            </label>
            <input
              id="pro-edit-display-name"
              type="text"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem] focus:border-[#FF7A00] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="pro-edit-bio"
              className="mb-1 block text-[0.8125rem] font-bold"
            >
              Présentation
            </label>
            <textarea
              id="pro-edit-bio"
              rows={3}
              maxLength={600}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Décrivez votre savoir-faire et votre expérience..."
              className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#151515] p-3 text-[0.9375rem] focus:border-[#FF7A00] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="pro-edit-commune"
                className="mb-1 block text-[0.8125rem] font-bold"
              >
                Commune
              </label>
              <select
                id="pro-edit-commune"
                value={commune}
                onChange={(e) => setCommune(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem] focus:border-[#FF7A00] focus:outline-none"
              >
                {KINSHASA_COMMUNES.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="pro-edit-neighborhood"
                className="mb-1 block text-[0.8125rem] font-bold"
              >
                Quartier
              </label>
              <input
                id="pro-edit-neighborhood"
                type="text"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="Ex : Socimat"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem] focus:border-[#FF7A00] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="pro-edit-years"
                className="mb-1 block text-[0.8125rem] font-bold"
              >
                Années d’exp.
              </label>
              <input
                id="pro-edit-years"
                type="number"
                min={0}
                max={80}
                value={yearsText}
                onChange={(e) => setYearsText(e.target.value)}
                placeholder="Ex : 4"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem] focus:border-[#FF7A00] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="pro-edit-min-price"
                className="mb-1 block text-[0.8125rem] font-bold"
              >
                Tarif min
              </label>
              <input
                id="pro-edit-min-price"
                type="number"
                min={0}
                value={minPriceText}
                onChange={(e) => setMinPriceText(e.target.value)}
                placeholder="Optionnel"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem] focus:border-[#FF7A00] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="pro-edit-max-price"
                className="mb-1 block text-[0.8125rem] font-bold"
              >
                Tarif max ({currency})
              </label>
              <div className="flex gap-1.5">
                <input
                  id="pro-edit-max-price"
                  type="number"
                  min={0}
                  value={maxPriceText}
                  onChange={(e) => setMaxPriceText(e.target.value)}
                  placeholder="Optionnel"
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem] focus:border-[#FF7A00] focus:outline-none"
                />
                <select
                  aria-label="Devise"
                  value={currency}
                  onChange={(e) =>
                    setCurrency(e.target.value === 'USD' ? 'USD' : 'CDF')
                  }
                  className="min-h-[44px] rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#151515] px-2 text-[0.8125rem] font-bold focus:border-[#FF7A00] focus:outline-none"
                >
                  <option value="CDF">CDF</option>
                  <option value="USD">USD</option>
                </select>
              </div>
            </div>
          </div>

          {errorMsg ? (
            <p role="alert" className="text-[0.8125rem] font-medium text-[#C62828] dark:text-[#FCA5A5]">
              {errorMsg}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] cursor-pointer rounded-full border border-[#E5E5E5] dark:border-[#2E2E2B] px-4 text-[0.875rem] font-semibold"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00] disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>Enregistrer</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
