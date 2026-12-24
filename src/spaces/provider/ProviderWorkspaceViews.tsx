import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { UserProfileState } from '../../data/sungaMockData';
import { SupabaseCategoryOption } from '../../services/registrationService';
import { S1AbsenceSettingsRecord } from '../../utils/sungaOneRules';
import { AuthoritativeSpaceRole } from '../shared/roleAccess';
import { ProviderWorkspaceTab } from './ProviderRoutes';
import { SungaLoadBoundary, SungaLoader } from '../../components/SungaLoader';
import {
  addProviderServiceArea,
  createProviderServiceItem,
  deleteProviderServiceItem,
  ProviderAreaItem,
  ProviderEarningsSummary,
  ProviderServiceItem,
  removeProviderServiceArea,
  saveProviderAvailabilitySettings,
  toggleProviderServiceActive,
  updateProviderPricingAndDetails,
  updateProviderServiceItem,
} from './ProviderServices';

interface ProviderWorkspaceViewsProps {
  role: AuthoritativeSpaceRole;
  profile: UserProfileState;
  activeTab: ProviderWorkspaceTab;
  onChangeTab: (tab: ProviderWorkspaceTab) => void;
  services: ProviderServiceItem[];
  onChangeServices: (next: ProviderServiceItem[]) => void;
  areas: ProviderAreaItem[];
  onChangeAreas: (next: ProviderAreaItem[]) => void;
  categories: readonly SupabaseCategoryOption[];
  absenceSettings: S1AbsenceSettingsRecord;
  onChangeAbsenceSettings: (next: S1AbsenceSettingsRecord) => void;
  earnings: ProviderEarningsSummary;
  onUpdateProfile: (next: UserProfileState) => void;
  onOpenMissionDetail: (missionId: string) => void;
  isLoadingData?: boolean;
  warnings?: readonly string[];
}

const WORKSPACE_TABS: ReadonlyArray<{
  id: ProviderWorkspaceTab;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}> = [
  { id: 'services', label: 'Services', Icon: Layers },
  { id: 'pricing', label: 'Tarifs', Icon: Tag },
  { id: 'areas', label: 'Zones', Icon: MapPin },
  { id: 'availability', label: 'Disponibilité', Icon: CalendarClock },
  { id: 'earnings', label: 'Revenus', Icon: Banknote },
];

export const ProviderWorkspaceViews: React.FC<ProviderWorkspaceViewsProps> = ({
  role,
  profile,
  activeTab,
  onChangeTab,
  services,
  onChangeServices,
  areas,
  onChangeAreas,
  categories,
  absenceSettings,
  onChangeAbsenceSettings,
  earnings,
  onUpdateProfile,
  onOpenMissionDetail,
  isLoadingData = false,
  warnings = [],
}) => {
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Services form
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [editingService, setEditingService] = useState<ProviderServiceItem | null>(null);
  const [svcCategoryId, setSvcCategoryId] = useState(categories[0]?.id ?? '');
  const [svcTitle, setSvcTitle] = useState('');
  const [svcDescription, setSvcDescription] = useState('');
  const [svcPriceFrom, setSvcPriceFrom] = useState('');
  const [svcPriceTo, setSvcPriceTo] = useState('');
  const [svcCurrency, setSvcCurrency] = useState<'CDF' | 'USD'>('CDF');
  const [svcIsActive, setSvcIsActive] = useState(true);
  const [isSavingService, setIsSavingService] = useState(false);
  const [togglingServiceId, setTogglingServiceId] = useState<string | null>(null);

  // Pricing form
  const [displayName, setDisplayName] = useState(
    profile.providerDetails.displayName || `${profile.firstName} ${profile.lastName}`.trim(),
  );
  const [bio, setBio] = useState(profile.providerDetails.description || '');
  const [yearsExp, setYearsExp] = useState(
    profile.providerDetails.yearsExperience.replace(/[^0-9]/g, ''),
  );
  const [minPrice, setMinPrice] = useState(
    profile.providerDetails.minPrice !== null && profile.providerDetails.minPrice !== undefined
      ? String(profile.providerDetails.minPrice)
      : '',
  );
  const [maxPrice, setMaxPrice] = useState(
    profile.providerDetails.maxPrice !== null && profile.providerDetails.maxPrice !== undefined
      ? String(profile.providerDetails.maxPrice)
      : '',
  );
  const [currency, setCurrency] = useState<'CDF' | 'USD'>(
    profile.providerDetails.currency === 'USD' ? 'USD' : 'CDF',
  );
  const [isSavingPricing, setIsSavingPricing] = useState(false);

  // Areas form
  const [selectedCommune, setSelectedCommune] = useState(
    KINSHASA_COMMUNES[0]?.name ?? 'Gombe',
  );
  const [isSavingArea, setIsSavingArea] = useState(false);

  // Availability / absence form
  const [absenceEnabled, setAbsenceEnabled] = useState(absenceSettings.enabled);
  const [absenceMessage, setAbsenceMessage] = useState(absenceSettings.message);
  const [absenceScheduleStart, setAbsenceScheduleStart] = useState(
    absenceSettings.scheduleStart ?? absenceSettings.availableFrom ?? '',
  );
  const [absenceScheduleEnd, setAbsenceScheduleEnd] = useState(
    absenceSettings.scheduleEnd ?? absenceSettings.availableUntil ?? '',
  );
  const [scheduleNote, setScheduleNote] = useState(profile.providerDetails.availability);
  const [isSavingAvail, setIsSavingAvail] = useState(false);

  useEffect(() => {
    setAbsenceEnabled(absenceSettings.enabled);
    setAbsenceMessage(absenceSettings.message);
    setAbsenceScheduleStart(
      absenceSettings.scheduleStart ?? absenceSettings.availableFrom ?? '',
    );
    setAbsenceScheduleEnd(
      absenceSettings.scheduleEnd ?? absenceSettings.availableUntil ?? '',
    );
  }, [
    absenceSettings.enabled,
    absenceSettings.message,
    absenceSettings.scheduleStart,
    absenceSettings.scheduleEnd,
    absenceSettings.availableFrom,
    absenceSettings.availableUntil,
  ]);

  useEffect(() => {
    if (!svcCategoryId && categories.length > 0) {
      setSvcCategoryId(categories[0].id);
    }
  }, [categories, svcCategoryId]);

  const openNewServiceModal = () => {
    setEditingService(null);
    setSvcCategoryId(categories[0]?.id ?? '');
    setSvcTitle('');
    setSvcDescription('');
    setSvcPriceFrom('');
    setSvcPriceTo('');
    setSvcCurrency('CDF');
    setSvcIsActive(true);
    setShowServiceModal(true);
  };

  const openEditServiceModal = (svc: ProviderServiceItem) => {
    setEditingService(svc);
    setSvcCategoryId(svc.categoryId || categories[0]?.id || '');
    setSvcTitle(svc.title);
    setSvcDescription(svc.description);
    setSvcPriceFrom(svc.priceFrom !== null ? String(svc.priceFrom) : '');
    setSvcPriceTo(svc.priceTo !== null ? String(svc.priceTo) : '');
    setSvcCurrency(svc.currency);
    setSvcIsActive(svc.isActive);
    setShowServiceModal(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsedFrom = svcPriceFrom.trim() ? Number(svcPriceFrom.trim()) : null;
    const parsedTo = svcPriceTo.trim() ? Number(svcPriceTo.trim()) : null;
    if (parsedFrom !== null && (!Number.isFinite(parsedFrom) || parsedFrom < 0)) {
      setFeedback({ type: 'err', text: 'Tarif minimum invalide.' });
      return;
    }
    if (parsedTo !== null && (!Number.isFinite(parsedTo) || parsedTo < 0)) {
      setFeedback({ type: 'err', text: 'Tarif maximum invalide.' });
      return;
    }

    setIsSavingService(true);
    try {
      const cat = categories.find((c) => c.id === svcCategoryId);
      const categoryName = cat?.name ?? editingService?.categoryName ?? 'Prestation';
      if (editingService) {
        const res = await updateProviderServiceItem({
          role,
          providerId: profile.authUserId ?? '',
          serviceId: editingService.id,
          categoryId: svcCategoryId,
          categoryName,
          title: svcTitle,
          description: svcDescription,
          priceFrom: parsedFrom,
          priceTo: parsedTo,
          currency: svcCurrency,
          isActive: svcIsActive,
        });
        if (!res.success || !res.service) {
          setFeedback({ type: 'err', text: res.error ?? 'Échec de mise à jour.' });
          return;
        }
        onChangeServices(
          services.map((s) => (s.id === editingService.id ? res.service! : s)),
        );
        setShowServiceModal(false);
        setFeedback({ type: 'ok', text: 'Prestation mise à jour.' });
      } else {
        const res = await createProviderServiceItem({
          role,
          providerId: profile.authUserId ?? '',
          categoryId: svcCategoryId,
          categoryName,
          title: svcTitle,
          description: svcDescription,
          priceFrom: parsedFrom,
          priceTo: parsedTo,
          currency: svcCurrency,
          isActive: svcIsActive,
        });
        if (!res.success || !res.service) {
          setFeedback({ type: 'err', text: res.error ?? 'Échec de création.' });
          return;
        }
        onChangeServices([res.service, ...services]);
        setShowServiceModal(false);
        setFeedback({ type: 'ok', text: 'Prestation ajoutée.' });
      }
    } finally {
      setIsSavingService(false);
    }
  };

  const handleToggleServiceActive = async (svc: ProviderServiceItem) => {
    setFeedback(null);
    setTogglingServiceId(svc.id);
    try {
      const nextIsActive = !svc.isActive;
      const res = await toggleProviderServiceActive({
        role,
        providerId: profile.authUserId ?? '',
        service: svc,
        nextIsActive,
      });
      if (!res.success || !res.service) {
        setFeedback({ type: 'err', text: res.error ?? 'Mise à jour impossible.' });
        return;
      }
      onChangeServices(services.map((s) => (s.id === svc.id ? res.service! : s)));
      setFeedback({
        type: 'ok',
        text: nextIsActive
          ? `Prestation « ${svc.title} » activée dans votre catalogue.`
          : `Prestation « ${svc.title} » désactivée de votre catalogue.`,
      });
    } finally {
      setTogglingServiceId(null);
    }
  };

  const handleDeleteService = async (svc: ProviderServiceItem) => {
    setFeedback(null);
    const res = await deleteProviderServiceItem({
      role,
      providerId: profile.authUserId ?? '',
      serviceId: svc.id,
    });
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error ?? 'Suppression impossible.' });
      return;
    }
    onChangeServices(services.filter((s) => s.id !== svc.id));
    setFeedback({ type: 'ok', text: `Prestation « ${svc.title} » supprimée.` });
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSavingPricing(true);
    try {
      const parsedMin = minPrice.trim() ? Number(minPrice.trim()) : null;
      const parsedMax = maxPrice.trim() ? Number(maxPrice.trim()) : null;
      const parsedYears = yearsExp.trim() ? Number(yearsExp.trim()) : null;

      if (parsedMin !== null && Number.isNaN(parsedMin)) {
        setFeedback({ type: 'err', text: 'Tarif minimum invalide.' });
        return;
      }
      if (parsedMax !== null && Number.isNaN(parsedMax)) {
        setFeedback({ type: 'err', text: 'Tarif maximum invalide.' });
        return;
      }

      const res = await updateProviderPricingAndDetails({
        role,
        providerId: profile.authUserId ?? '',
        displayName,
        bio,
        yearsExperience: parsedYears,
        minPrice: parsedMin,
        maxPrice: parsedMax,
        currency,
      });

      if (!res.success) {
        setFeedback({ type: 'err', text: res.error ?? 'Enregistrement refusé.' });
        return;
      }

      const rateLabel =
        parsedMin !== null || parsedMax !== null
          ? `${parsedMin ?? 0} – ${parsedMax ?? parsedMin ?? 0} ${currency}`
          : 'À définir';

      onUpdateProfile({
        ...profile,
        providerDetails: {
          ...profile.providerDetails,
          displayName: displayName.trim(),
          description: bio.trim(),
          yearsExperience:
            parsedYears !== null ? `${parsedYears} ans` : profile.providerDetails.yearsExperience,
          minPrice: parsedMin,
          maxPrice: parsedMax,
          currency,
          indicativeRates: rateLabel,
        },
      });
      setFeedback({ type: 'ok', text: 'Tarifs et présentation enregistrés.' });
    } finally {
      setIsSavingPricing(false);
    }
  };

  const handleAddArea = async () => {
    setFeedback(null);
    if (areas.some((a) => a.commune.toLowerCase() === selectedCommune.toLowerCase())) {
      setFeedback({ type: 'err', text: `${selectedCommune} figure déjà dans vos zones.` });
      return;
    }
    setIsSavingArea(true);
    try {
      const res = await addProviderServiceArea({
        role,
        providerId: profile.authUserId ?? '',
        commune: selectedCommune,
      });
      if (!res.success || !res.area) {
        setFeedback({ type: 'err', text: res.error ?? "Impossible d'ajouter cette commune." });
        return;
      }
      const nextAreas = [...areas, res.area];
      onChangeAreas(nextAreas);
      onUpdateProfile({
        ...profile,
        providerDetails: {
          ...profile.providerDetails,
          interventionZone: nextAreas.map((a) => a.commune).join(', '),
        },
      });
      setFeedback({ type: 'ok', text: `Zone ${res.area.commune} ajoutée.` });
    } finally {
      setIsSavingArea(false);
    }
  };

  const handleRemoveArea = async (area: ProviderAreaItem) => {
    setFeedback(null);
    const res = await removeProviderServiceArea({
      role,
      providerId: profile.authUserId ?? '',
      areaId: area.id,
    });
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error ?? 'Suppression refusée.' });
      return;
    }
    const nextAreas = areas.filter((a) => a.id !== area.id);
    onChangeAreas(nextAreas);
    onUpdateProfile({
      ...profile,
      providerDetails: {
        ...profile.providerDetails,
        interventionZone: nextAreas.map((a) => a.commune).join(', '),
      },
    });
  };

  const handleSaveAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSavingAvail(true);
    try {
      const cleanStart = absenceScheduleStart.trim() || null;
      const cleanEnd = absenceScheduleEnd.trim() || null;
      const res = await saveProviderAvailabilitySettings({
        role,
        settings: {
          enabled: absenceEnabled,
          message: absenceMessage,
          scheduleStart: cleanStart,
          scheduleEnd: cleanEnd,
          availableFrom: cleanStart,
          availableUntil: cleanEnd,
          updatedAt: new Date().toISOString(),
        },
      });
      if (!res.success || !res.settings) {
        setFeedback({ type: 'err', text: res.error ?? 'Enregistrement impossible.' });
        return;
      }
      onChangeAbsenceSettings(res.settings);
      onUpdateProfile({
        ...profile,
        providerDetails: {
          ...profile.providerDetails,
          availability: scheduleNote.trim() || profile.providerDetails.availability,
        },
      });
      setFeedback({ type: 'ok', text: 'Disponibilités enregistrées.' });
    } finally {
      setIsSavingAvail(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 pb-10">
      <header className="space-y-3 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
        <div>
          <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-[#FF7A00]">
            SUNGA Prestataire
          </p>
          <h1 className="text-[1.25rem] font-extrabold text-[#151515] dark:text-[#FFFFFF] sm:text-[1.375rem]">
            Services & activité professionnelle
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Sections de gestion">
          {WORKSPACE_TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFeedback(null);
                  onChangeTab(id);
                }}
                className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[0.8125rem] font-semibold transition-colors ${
                  active
                    ? 'bg-[#FF7A00] text-[#FFFFFF]'
                    : 'bg-[#F5F5F5] dark:bg-[#1E1E1E] text-[#151515] dark:text-[#FFFFFF] hover:bg-[#EBEBEB] dark:hover:bg-[#2A2A2A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {warnings.length > 0 ? (
        <div
          role="status"
          className="rounded-xl border border-[#FF7A00]/40 bg-[#FFF8F2] dark:bg-[#241B14] px-3.5 py-2.5 text-[0.8125rem] text-[#151515] dark:text-[#FFFFFF]"
        >
          {warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </div>
      ) : null}

      {feedback ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-[0.8125rem] font-medium ${
            feedback.type === 'ok'
              ? 'border-[#FF7A00]/50 bg-[#FFF4EB] dark:bg-[#241B14] text-[#151515] dark:text-[#FFFFFF]'
              : 'border-[#C62828]/40 bg-[#FEF2F2] dark:bg-[#311717] text-[#C62828] dark:text-[#FCA5A5]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fermer"
            className="cursor-pointer p-1"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <SungaLoadBoundary loading={isLoadingData} mode="screen">
      {/* ONGLET 1 : MES SERVICES */}
      {activeTab === 'services' ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Catalogue de prestations
              </h2>
              <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                Définissez clairement les interventions que vous proposez aux clients.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewServiceModal}
              className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Ajouter</span>
            </button>
          </div>

          {services.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8D8D8] dark:border-[#333333] p-8 text-center">
              <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Aucune prestation enregistrée
              </p>
              <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                Ajoutez votre premier service pour apparaître dans les recherches par métier.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E] rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] px-4">
              {services.map((svc) => (
                <div key={svc.id} className="flex items-start justify-between gap-3 py-3.5">
                  <div className={`min-w-0 flex-1 ${svc.isActive ? '' : 'opacity-65'}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[0.75rem] font-semibold text-[#FF7A00]">
                        {svc.categoryName}
                      </p>
                      <button
                        type="button"
                        disabled={togglingServiceId === svc.id}
                        onClick={() => void handleToggleServiceActive(svc)}
                        aria-label={
                          svc.isActive
                            ? `Désactiver ${svc.title} dans le catalogue`
                            : `Activer ${svc.title} dans le catalogue`
                        }
                        className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[0.6875rem] font-bold transition-colors disabled:opacity-50 ${
                          svc.isActive
                            ? 'bg-[#FFF4EB] text-[#E86E00] dark:bg-[#2A1D12] dark:text-[#FFA24C]'
                            : 'bg-[#F0F0F0] text-[#6E6E6E] dark:bg-[#2A2A2A] dark:text-[#A3A3A3]'
                        }`}
                      >
                        {svc.isActive ? 'Actif' : 'Inactif'}
                      </button>
                    </div>
                    <p className="mt-0.5 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                      {svc.title}
                    </p>
                    {svc.description ? (
                      <p className="mt-0.5 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                        {svc.description}
                      </p>
                    ) : null}
                    <p className="mt-1 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                      {svc.priceLabel}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditServiceModal(svc)}
                      aria-label={`Modifier ${svc.title}`}
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] hover:bg-[#F5F5F5] hover:text-[#151515] dark:text-[#A3A3A3] dark:hover:bg-[#2A2A2A]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteService(svc)}
                      aria-label={`Supprimer ${svc.title}`}
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] hover:bg-[#FEF2F2] hover:text-[#C62828] dark:text-[#A3A3A3] dark:hover:bg-[#311717]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* ONGLET 2 : TARIFS & PRÉSENTATION */}
      {activeTab === 'pricing' ? (
        <form
          onSubmit={handleSavePricing}
          className="space-y-4 rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-4 sm:p-5"
        >
          <h2 className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Tarifs indicatifs & présentation publique
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pro-display-name" className="mb-1 block text-[0.8125rem] font-bold">
                Nom commercial / affiché
              </label>
              <input
                id="pro-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem]"
              />
            </div>

            <div>
              <label htmlFor="pro-years-exp" className="mb-1 block text-[0.8125rem] font-bold">
                Années d’expérience
              </label>
              <input
                id="pro-years-exp"
                type="number"
                min={0}
                max={70}
                value={yearsExp}
                onChange={(e) => setYearsExp(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="pro-min-price" className="mb-1 block text-[0.8125rem] font-bold">
                Tarif minimum
              </label>
              <input
                id="pro-min-price"
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="Ex: 25000"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem]"
              />
            </div>

            <div>
              <label htmlFor="pro-max-price" className="mb-1 block text-[0.8125rem] font-bold">
                Tarif maximum
              </label>
              <input
                id="pro-max-price"
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Ex: 80000"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem]"
              />
            </div>

            <div>
              <label htmlFor="pro-currency" className="mb-1 block text-[0.8125rem] font-bold">
                Devise
              </label>
              <select
                id="pro-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value === 'USD' ? 'USD' : 'CDF')}
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem]"
              >
                <option value="CDF">CDF (Francs congolais)</option>
                <option value="USD">USD (Dollars américains)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="pro-bio" className="mb-1 block text-[0.8125rem] font-bold">
              Présentation professionnelle
            </label>
            <textarea
              id="pro-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Décrivez votre savoir-faire, vos garanties et votre matériel..."
              className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] p-3 text-[0.9375rem]"
            />
          </div>

          <button
            type="submit"
            disabled={isSavingPricing}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-6 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSavingPricing ? <SungaLoader variant="button" /> : null}
            <span>{isSavingPricing ? 'Enregistrement...' : 'Enregistrer les tarifs'}</span>
          </button>
        </form>
      ) : null}

      {/* ONGLET 3 : ZONES D'INTERVENTION */}
      {activeTab === 'areas' ? (
        <section className="space-y-4 rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-4 sm:p-5">
          <div>
            <h2 className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              Communes couvertes à Kinshasa
            </h2>
            <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              Les clients vous trouveront lorsqu’ils filtrent par ces communes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Choisir une commune"
              value={selectedCommune}
              onChange={(e) => setSelectedCommune(e.target.value)}
              className="min-h-[44px] flex-1 rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem]"
            >
              {KINSHASA_COMMUNES.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isSavingArea}
              onClick={() => void handleAddArea()}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Ajouter</span>
            </button>
          </div>

          {areas.length === 0 ? (
            <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              Aucune zone supplémentaire enregistrée (votre commune principale reste active).
            </p>
          ) : (
            <ul className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
              {areas.map((area) => (
                <li key={area.id} className="flex items-center justify-between py-2.5">
                  <span className="inline-flex items-center gap-2 text-[0.9375rem] font-medium">
                    <MapPin className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                    <span>{area.commune}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveArea(area)}
                    aria-label={`Retirer ${area.commune}`}
                    className="cursor-pointer rounded-full px-3 py-1 text-[0.75rem] font-semibold text-[#6E6E6E] hover:bg-[#FEF2F2] hover:text-[#C62828] dark:text-[#A3A3A3]"
                  >
                    Retirer
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* ONGLET 4 : DISPONIBILITÉS */}
      {activeTab === 'availability' ? (
        <form
          onSubmit={handleSaveAvailability}
          className="space-y-4 rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-4 sm:p-5"
        >
          <h2 className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Disponibilités & message d’absence
          </h2>

          <div>
            <label htmlFor="pro-schedule-note" className="mb-1 block text-[0.8125rem] font-bold">
              Horaires habituels d’intervention
            </label>
            <input
              id="pro-schedule-note"
              type="text"
              value={scheduleNote}
              onChange={(e) => setScheduleNote(e.target.value)}
              placeholder="Ex: Lun – Sam · 08h00 – 18h00"
              className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem]"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-3.5">
            <input
              type="checkbox"
              checked={absenceEnabled}
              onChange={(e) => setAbsenceEnabled(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#FF7A00]"
            />
            <div>
              <p className="text-[0.9375rem] font-semibold">
                Activer le message d’absence (indisponible temporairement)
              </p>
              <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                Enregistre votre état d’absence dans `s1_absence_settings` pour informer vos clients.
              </p>
            </div>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pro-absence-start" className="mb-1 block text-[0.8125rem] font-bold">
                Début d’absence (facultatif)
              </label>
              <input
                id="pro-absence-start"
                type="text"
                value={absenceScheduleStart}
                onChange={(e) => setAbsenceScheduleStart(e.target.value)}
                placeholder="Ex: 2026-12-25 08:00"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem]"
              />
            </div>
            <div>
              <label htmlFor="pro-absence-end" className="mb-1 block text-[0.8125rem] font-bold">
                Fin d’absence (facultatif)
              </label>
              <input
                id="pro-absence-end"
                type="text"
                value={absenceScheduleEnd}
                onChange={(e) => setAbsenceScheduleEnd(e.target.value)}
                placeholder="Ex: 2026-12-30 18:00"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.9375rem]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pro-absence-msg" className="mb-1 block text-[0.8125rem] font-bold">
              Message affiché en cas d’absence
            </label>
            <textarea
              id="pro-absence-msg"
              rows={2}
              value={absenceMessage}
              onChange={(e) => setAbsenceMessage(e.target.value)}
              placeholder="Ex: En déplacement jusqu’à lundi, je réponds à votre message dès mon retour."
              className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] p-3 text-[0.9375rem]"
            />
          </div>

          <button
            type="submit"
            disabled={isSavingAvail}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-6 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSavingAvail ? <SungaLoader variant="button" /> : null}
            <span>{isSavingAvail ? 'Enregistrement...' : 'Enregistrer les disponibilités'}</span>
          </button>
        </form>
      ) : null}

      {/* ONGLET 5 : REVENUS & HISTORIQUE */}
      {activeTab === 'earnings' ? (
        <section className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-4">
              <p className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                Missions clôturées
              </p>
              <p className="mt-1 text-[1.5rem] font-extrabold tabular-nums">
                {earnings.completedCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-4">
              <p className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                Total validé (FC)
              </p>
              <p className="mt-1 text-[1.5rem] font-extrabold tabular-nums text-[#FF7A00]">
                {earnings.totalCompletedFc.toLocaleString('fr-FR')} FC
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-4">
              <p className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                Total validé (USD)
              </p>
              <p className="mt-1 text-[1.5rem] font-extrabold tabular-nums">
                {earnings.totalCompletedUsd.toLocaleString('fr-FR')} USD
              </p>
            </div>
          </div>

          {earnings.completedMissions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8D8D8] dark:border-[#333333] p-8 text-center">
              <p className="text-[0.9375rem] font-semibold">
                Aucune mission clôturée enregistrée
              </p>
              <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                Vos revenus validés apparaîtront ici dès la confirmation de fin de mission.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E] rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] px-4">
              {earnings.completedMissions.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenMissionDetail(m.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left hover:opacity-80"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[0.9375rem] font-semibold">
                      {m.title}
                    </p>
                    <p className="truncate text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                      {m.client.fullName || 'Client SUNGA'} · {m.reference}
                    </p>
                  </div>
                  <span className="shrink-0 text-[0.875rem] font-bold text-[#FF7A00]">
                    {m.agreedAmount ? `${m.agreedAmount.toLocaleString('fr-FR')} ${m.agreedCurrency ?? 'FC'}` : 'À définir'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      ) : null}
      </SungaLoadBoundary>

      {/* Modale création / édition service */}
      {showServiceModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="provider-service-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151515]/60 p-4"
          onClick={() => setShowServiceModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2
                id="provider-service-modal-title"
                className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
              >
                {editingService ? 'Modifier la prestation' : 'Nouvelle prestation'}
              </h2>
              <button
                type="button"
                onClick={() => setShowServiceModal(false)}
                aria-label="Fermer"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] dark:bg-[#2A2A2A]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-3">
              {categories.length > 0 ? (
                <div>
                  <label htmlFor="svc-cat" className="mb-1 block text-[0.8125rem] font-bold">
                    Catégorie métier
                  </label>
                  <select
                    id="svc-cat"
                    value={svcCategoryId}
                    onChange={(e) => setSvcCategoryId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.875rem]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div>
                <label htmlFor="svc-title" className="mb-1 block text-[0.8125rem] font-bold">
                  Titre de la prestation
                </label>
                <input
                  id="svc-title"
                  type="text"
                  value={svcTitle}
                  onChange={(e) => setSvcTitle(e.target.value)}
                  placeholder="Ex: Dépannage tableau électrique"
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.875rem]"
                />
              </div>

              <div>
                <label htmlFor="svc-desc" className="mb-1 block text-[0.8125rem] font-bold">
                  Description
                </label>
                <textarea
                  id="svc-desc"
                  rows={3}
                  value={svcDescription}
                  onChange={(e) => setSvcDescription(e.target.value)}
                  placeholder="Précisez ce qui est inclus dans l’intervention..."
                  className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] p-3 text-[0.875rem]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="svc-price-from" className="mb-1 block text-[0.8125rem] font-bold">
                    Tarif min (optionnel)
                  </label>
                  <input
                    id="svc-price-from"
                    type="number"
                    min={0}
                    step="any"
                    value={svcPriceFrom}
                    onChange={(e) => setSvcPriceFrom(e.target.value)}
                    placeholder="Ex: 30000"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.875rem]"
                  />
                </div>

                <div>
                  <label htmlFor="svc-price-to" className="mb-1 block text-[0.8125rem] font-bold">
                    Tarif max (optionnel)
                  </label>
                  <input
                    id="svc-price-to"
                    type="number"
                    min={0}
                    step="any"
                    value={svcPriceTo}
                    onChange={(e) => setSvcPriceTo(e.target.value)}
                    placeholder="Ex: 50000"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.875rem]"
                  />
                </div>

                <div>
                  <label htmlFor="svc-currency" className="mb-1 block text-[0.8125rem] font-bold">
                    Devise
                  </label>
                  <select
                    id="svc-currency"
                    value={svcCurrency}
                    onChange={(e) => setSvcCurrency(e.target.value === 'USD' ? 'USD' : 'CDF')}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] px-3 text-[0.875rem]"
                  >
                    <option value="CDF">CDF</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>
              <p className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                Laissez min et max identiques pour un prix fixe, différents pour une fourchette, ou vides si le prix est sur devis.
              </p>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-3">
                <input
                  type="checkbox"
                  checked={svcIsActive}
                  onChange={(e) => setSvcIsActive(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#FF7A00]"
                />
                <div>
                  <p className="text-[0.8125rem] font-bold">
                    Prestation active dans mon catalogue
                  </p>
                  <p className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                    Indépendant de votre disponibilité générale et du mode absence.
                  </p>
                </div>
              </label>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowServiceModal(false)}
                  className="min-h-[42px] flex-1 cursor-pointer rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] font-bold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSavingService}
                  className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FF7A00] font-bold text-[#FFFFFF] hover:bg-[#E86E00] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSavingService ? <SungaLoader variant="button" /> : null}
                  <span>{isSavingService ? 'Enregistrement...' : 'Enregistrer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};
