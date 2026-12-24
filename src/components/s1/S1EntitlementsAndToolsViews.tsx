import React, { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  Save,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SungaBrandMark } from '../SungaBrandMark';
import { AccountType } from '../../utils/authValidation';
import {
  canConfigureAbsenceMessage,
  canCreatePromotionCampaign,
  canSubmitVerificationRequest,
  getZralalaSummary,
  isDateStillValid,
  S1_ORDER_STATUS_LABELS,
  S1_VERIFICATION_STATUS_LABELS,
  S1AbsenceSettingsRecord,
  S1CatalogOffer,
  S1EligibleContentItem,
  S1EntitlementRecord,
  S1NotificationItem,
  S1OrderRecord,
  S1VerificationRequestRecord,
  shouldShowBlueVerifiedBadge,
  shouldShowS1Badge,
} from '../../utils/sungaOneRules';
import { S1Badge } from '../S1Badge';
import { VerifiedBlueBadge } from '../VerifiedBlueBadge';

/**
 * Écran 7 — Mes avantages SUNGA ONE (`my_s1_entitlements`)
 */
export const S1MyEntitlementsScreen: React.FC<{
  entitlements: readonly S1EntitlementRecord[];
  orders: readonly S1OrderRecord[];
  verificationRequest: S1VerificationRequestRecord;
  onGoToCatalog: () => void;
}> = ({ entitlements, orders, verificationRequest, onGoToCatalog }) => {
  const now = new Date();
  const activeEntitlements = entitlements.filter(
    (e) => e.status === 'active' && isDateStillValid(e.expiresAt, now),
  );
  const expiredEntitlements = entitlements.filter(
    (e) => e.status === 'expired' || !isDateStillValid(e.expiresAt, now),
  );
  const pendingOrders = orders.filter(
    (o) =>
      o.status === 'pending_payment' ||
      o.status === 'payment_confirmed' ||
      o.status === 'activating',
  );
  const showS1 = shouldShowS1Badge(entitlements, now);
  const showVerified = shouldShowBlueVerifiedBadge(
    verificationRequest.status,
    entitlements,
    now,
  );

  return (
    <div className="space-y-5">
      {/* Synthèse rapide */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-4">
          <p className="text-[0.75rem] font-bold uppercase tracking-wider text-[#6E6E6E]">
            Avantages actifs
          </p>
          <p className="mt-1 text-[1.5rem] font-bold text-[#151515] dark:text-[#FFFFFF] tabular-nums">
            {activeEntitlements.length}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {showS1 ? <S1Badge size="sm" /> : null}
            {showVerified ? <VerifiedBlueBadge size="sm" /> : null}
            {!showS1 && !showVerified ? (
              <span className="text-[0.8125rem] text-[#6E6E6E]">Aucun badge actif</span>
            ) : null}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-4">
          <p className="text-[0.75rem] font-bold uppercase tracking-wider text-[#6E6E6E]">
            Statut de vérification
          </p>
          <p className="mt-1 text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            {S1_VERIFICATION_STATUS_LABELS[verificationRequest.status]}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-4">
          <p className="text-[0.75rem] font-bold uppercase tracking-wider text-[#6E6E6E]">
            Demandes en attente
          </p>
          <p className="mt-1 text-[1.5rem] font-bold text-[#FF7A00] tabular-nums">
            {pendingOrders.length}
          </p>
        </div>
      </div>

      {/* Liste des avantages actifs */}
      <section className="rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 space-y-3">
        <h3 className="text-[1.0625rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
          Avantages actifs ({activeEntitlements.length})
        </h3>
        {activeEntitlements.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E5E5] dark:border-[#2E2E2E] p-5 text-center space-y-3">
            <p className="text-[0.9375rem] text-[#6E6E6E] dark:text-[#94A3B8]">
              Vous n&apos;avez aucun avantage SUNGA ONE actif pour le moment.
            </p>
            <button
              type="button"
              onClick={onGoToCatalog}
              className="min-h-[44px] cursor-pointer rounded-xl bg-[#FF7A00] px-4 py-2 text-[0.875rem] font-bold text-[#FFFFFF]"
            >
              Découvrir les offres
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeEntitlements.map((ent) => (
              <div
                key={ent.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FF7A00]/50 bg-[#FFF4EB]/40 dark:bg-[#262626] p-4"
              >
                <div>
                  <p className="font-bold text-[#151515] dark:text-[#FFFFFF]">
                    {ent.offerName}
                  </p>
                  <p className="text-[0.8125rem] text-[#4A4A4A] dark:text-[#CBD5E1]">
                    Activé le : {ent.startsAt ? new Date(ent.startsAt).toLocaleString('fr-FR') : '—'}
                    {' · '}
                    Expire le : {ent.expiresAt ? new Date(ent.expiresAt).toLocaleString('fr-FR') : '—'}
                  </p>
                </div>
                <span className="text-[0.8125rem] font-bold text-[#047857] dark:text-[#34D399]">
                  Actif
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Commandes en attente */}
      {pendingOrders.length > 0 ? (
        <section className="rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 space-y-2.5">
          <h3 className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Commandes en attente ({pendingOrders.length})
          </h3>
          {pendingOrders.map((ord) => (
            <div
              key={ord.id}
              className="flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-3 text-[0.875rem]"
            >
              <span>
                <strong>{ord.offerName}</strong> ({ord.orderReference})
              </span>
              <span className="font-bold text-[#B45309] dark:text-[#FBBF24]">
                {S1_ORDER_STATUS_LABELS[ord.status]}
              </span>
            </div>
          ))}
        </section>
      ) : null}

      {/* Avantages expirés */}
      {expiredEntitlements.length > 0 ? (
        <section className="rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#F6F6F6] dark:bg-[#1E1E1E] p-5 space-y-2.5">
          <h3 className="text-[1rem] font-bold text-[#6E6E6E] dark:text-[#94A3B8]">
            Historique expiré ({expiredEntitlements.length})
          </h3>
          {expiredEntitlements.map((ent) => (
            <div
              key={ent.id}
              className="flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626] p-3 text-[0.875rem]"
            >
              <span className="font-medium text-[#151515] dark:text-[#FFFFFF]">
                {ent.offerName}
              </span>
              <span className="text-[#6E6E6E] dark:text-[#94A3B8]">
                Expiré le {ent.expiresAt ? new Date(ent.expiresAt).toLocaleDateString('fr-FR') : '—'}
              </span>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
};

/**
 * Écran 8 — Gestion de ONE PRODUCT (campagne sponsorisée 24h)
 */
export const S1OneProductScreen: React.FC<{
  accountType: AccountType;
  offer: S1CatalogOffer;
  eligibleContents: readonly S1EligibleContentItem[];
  entitlements: readonly S1EntitlementRecord[];
  orders: readonly S1OrderRecord[];
  onStartOrderForContent: (offer: S1CatalogOffer) => void;
}> = ({
  accountType,
  offer,
  eligibleContents,
  entitlements,
  orders,
  onStartOrderForContent,
}) => {
  const [selectedId, setSelectedId] = useState(eligibleContents[0]?.id ?? '');
  const now = new Date();
  const guard = canCreatePromotionCampaign(accountType, entitlements, orders, now);
  const activePromo = entitlements.find(
    (e) =>
      e.entitlementType === 'promotion' &&
      e.status === 'active' &&
      isDateStillValid(e.expiresAt, now),
  );
  const previewItem =
    eligibleContents.find((c) => c.id === selectedId) ?? eligibleContents[0];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
          <div>
            <h2 className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              Gestion de ONE PRODUCT
            </h2>
            <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
              Campagne sponsorisée « À la une » · {offer.priceUsd} USD ({offer.priceFc.toLocaleString('fr-FR')} FC) · {offer.durationLabel}
            </p>
          </div>
          {shouldShowS1Badge(entitlements, now) ? <S1Badge size="md" /> : null}
        </div>

        {/* Statut de la campagne active */}
        {activePromo ? (
          <div className="rounded-xl border border-[#FF7A00] bg-[#FFF4EB] dark:bg-[#FF7A00]/15 p-4 space-y-1.5">
            <p className="font-bold text-[#151515] dark:text-[#FFFFFF]">
              Campagne active dans « À la une »
            </p>
            <p className="text-[0.875rem] text-[#4A4A4A] dark:text-[#CBD5E1]">
              Contenu : {activePromo.targetContentTitle || 'Profil prestataire'}
            </p>
            <p className="text-[0.8125rem] font-bold text-[#FF7A00]">
              Expire le :{' '}
              {activePromo.expiresAt
                ? new Date(activePromo.expiresAt).toLocaleString('fr-FR')
                : '—'}
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-[#F6F6F6] dark:bg-[#262626] p-4 text-[0.875rem] text-[#4A4A4A] dark:text-[#CBD5E1]">
            Aucune campagne active actuellement. Le badge S1 n&apos;est pas affiché sur votre profil public tant qu&apos;une promotion n&apos;est pas confirmée par le backend.
          </div>
        )}

        {/* Sélection & aperçu d'un contenu éligible */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <label
              htmlFor="promo-content-pick"
              className="block text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
            >
              1. Choisir un contenu éligible
            </label>
            <select
              id="promo-content-pick"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626] px-3 text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF]"
            >
              {eligibleContents.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-3 text-[0.875rem] tabular-nums">
              <p className="text-[#6E6E6E] dark:text-[#94A3B8]">Tarif officiel</p>
              <p className="font-bold text-[#151515] dark:text-[#FFFFFF]">
                {offer.priceUsd} USD · {offer.priceFc.toLocaleString('fr-FR')} FC / 24 heures
              </p>
            </div>
          </div>

          {previewItem ? (
            <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-3 space-y-2">
              <p className="text-[0.75rem] font-bold uppercase text-[#6E6E6E]">
                Aperçu de la promotion
              </p>
              <p className="font-bold text-[#151515] dark:text-[#FFFFFF]">
                {previewItem.title}
              </p>
              <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
                {previewItem.subtitle}
              </p>
            </div>
          ) : null}
        </div>

        {!guard.allowed ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[#FF7A00] bg-[#FFF4EB] dark:bg-[#FF7A00]/15 p-3.5 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF]"
          >
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <span>{guard.reason}</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onStartOrderForContent(offer)}
            className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7A00] px-4 py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Créer une commande ONE PRODUCT ({offer.priceUsd} USD / {offer.priceFc.toLocaleString('fr-FR')} FC)</span>
          </button>
        )}
      </section>
    </div>
  );
};

/**
 * Écran 9 — Gestion de ONE VERIFIED (demande de vérification professionnelle)
 */
export const S1OneVerifiedScreen: React.FC<{
  accountType: AccountType;
  offer: S1CatalogOffer;
  entitlements: readonly S1EntitlementRecord[];
  verificationRequest: S1VerificationRequestRecord;
  isSubmitting: boolean;
  onOrderVerified: (offer: S1CatalogOffer) => void;
  onSubmitDossier: (input: {
    professionalName: string;
    mainActivity: string;
    description: string;
    identityFile: File | null;
    tradeProofFile: File | null;
    additionalInfo: string;
  }) => Promise<void>;
}> = ({
  accountType,
  offer,
  entitlements,
  verificationRequest,
  isSubmitting,
  onOrderVerified,
  onSubmitDossier,
}) => {
  const [professionalName, setProfessionalName] = useState(
    verificationRequest.professionalName,
  );
  const [mainActivity, setMainActivity] = useState(verificationRequest.mainActivity);
  const [description, setDescription] = useState(verificationRequest.description);
  const [additionalInfo, setAdditionalInfo] = useState(
    verificationRequest.additionalInfo ?? '',
  );
  const [identityFile, setIdentityFile] = useState<File | null>(null);
  const [tradeProofFile, setTradeProofFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const now = new Date();
  const access = canSubmitVerificationRequest(accountType, entitlements, now);
  const showVerified = shouldShowBlueVerifiedBadge(
    verificationRequest.status,
    entitlements,
    now,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!access.allowed) {
      setFormError(access.reason ?? 'Droit ONE VERIFIED requis.');
      return;
    }
    if (professionalName.trim().length < 2 || mainActivity.trim().length < 2) {
      setFormError('Veuillez renseigner votre nom professionnel et votre activité principale.');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Veuillez décrire votre activité (au moins 10 caractères).');
      return;
    }
    setFormError(null);
    await onSubmitDossier({
      professionalName,
      mainActivity,
      description,
      identityFile,
      tradeProofFile,
      additionalInfo,
    });
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
          <div>
            <h2 className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              Vérification professionnelle ONE VERIFIED
            </h2>
            <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
              {offer.priceUsd} USD ({offer.priceFc.toLocaleString('fr-FR')} FC) · {offer.durationLabel}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {showVerified ? <VerifiedBlueBadge size="md" /> : null}
            <span className="text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              {S1_VERIFICATION_STATUS_LABELS[verificationRequest.status]}
            </span>
          </div>
        </div>

        {/* Rappel strict : payer 5 USD ne vérifie pas automatiquement */}
        <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#F6F6F6] dark:bg-[#262626] p-4 text-[0.875rem] text-[#151515] dark:text-[#E2E8F0]">
          <strong>Règle de confiance SUNGA :</strong> Le paiement de 5 USD (15 000 FC) ouvre votre droit à l&apos;examen du dossier, mais n&apos;attribue jamais automatiquement le badge bleu VERIFIED. Seule une approbation administrative après vérification des justificatifs active le badge.
        </div>

        {!access.allowed ? (
          <div className="rounded-xl border border-[#FF7A00] bg-[#FFF4EB] dark:bg-[#FF7A00]/15 p-4 space-y-3">
            <p className="text-[0.875rem] font-medium text-[#151515] dark:text-[#FFFFFF]">
              {access.reason}
            </p>
            <button
              type="button"
              onClick={() => onOrderVerified(offer)}
              className="min-h-[44px] cursor-pointer rounded-xl bg-[#FF7A00] px-4 py-2 text-[0.875rem] font-bold text-[#FFFFFF]"
            >
              Souscrire à ONE VERIFIED ({offer.priceUsd} USD / {offer.priceFc.toLocaleString('fr-FR')} FC)
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  Nom professionnel
                </label>
                <input
                  type="text"
                  value={professionalName}
                  onChange={(e) => setProfessionalName(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626] px-3 text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF]"
                  placeholder="Ex : Atelier Élec Kinshasa"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  Activité principale
                </label>
                <input
                  type="text"
                  value={mainActivity}
                  onChange={(e) => setMainActivity(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626] px-3 text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF]"
                  placeholder="Ex : Électricien bâtiment"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Description professionnelle
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626] p-3 text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF]"
                placeholder="Décrivez votre expérience, vos zones d'intervention et vos qualifications..."
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  Pièce d&apos;identité / photo (stockage privé)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setIdentityFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-2 text-[0.8125rem] text-[#151515] dark:text-[#FFFFFF]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  Justificatif de métier (stockage privé)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setTradeProofFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-2 text-[0.8125rem] text-[#151515] dark:text-[#FFFFFF]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[0.8125rem] font-bold text-[#6E6E6E] dark:text-[#94A3B8]">
                Informations complémentaires (facultatif)
              </label>
              <input
                type="text"
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626] px-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF]"
                placeholder="Références, numéro RCCM ou atelier..."
              />
            </div>

            {formError ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#EF4444] bg-[#EF4444]/10 p-3 text-[0.875rem] font-bold text-[#B91C1C]">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#151515] dark:bg-[#FF7A00] px-4 py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF7A00] disabled:opacity-50"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>
                {isSubmitting
                  ? 'Envoi sécurisé en cours...'
                  : 'Soumettre mon dossier de vérification'}
              </span>
            </button>
          </form>
        )}
      </section>
    </div>
  );
};

/**
 * Écran 10 — Gestion de ONE ZRALALA
 */
export const S1OneZralalaScreen: React.FC<{
  accountType: AccountType;
  zralalaOffer: S1CatalogOffer;
  productOffer: S1CatalogOffer;
  entitlements: readonly S1EntitlementRecord[];
  orders: readonly S1OrderRecord[];
  onOrderZralala: (offer: S1CatalogOffer) => void;
  onCreatePromoCampaign: (offer: S1CatalogOffer) => void;
  onGoToVerified: () => void;
  onGoToAbsence: () => void;
}> = ({
  accountType,
  zralalaOffer,
  productOffer,
  entitlements,
  orders,
  onOrderZralala,
  onCreatePromoCampaign,
  onGoToVerified,
  onGoToAbsence,
}) => {
  const now = new Date();
  const summary = getZralalaSummary(entitlements, now);
  const promoGuard = canCreatePromotionCampaign(accountType, entitlements, orders, now);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border-[1.5px] border-[#FF7A00] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
          <div>
            <h2 className="text-[1.25rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              ONE ZRALALA — Formule professionnelle complète
            </h2>
            <p className="text-[0.875rem] text-[#6E6E6E] dark:text-[#94A3B8]">
              {zralalaOffer.priceUsd} USD ({zralalaOffer.priceFc.toLocaleString('fr-FR')} FC) · 30 jours sans renouvellement automatique
            </p>
          </div>
          <span
            className={`text-[0.875rem] font-bold ${
              summary.isActive
                ? 'text-[#047857] dark:text-[#34D399]'
                : summary.isExpired
                  ? 'text-[#B91C1C]'
                  : 'text-[#6E6E6E]'
            }`}
          >
            {summary.isActive
              ? 'Abonnement actif'
              : summary.isExpired
                ? 'Abonnement expiré'
                : 'Non souscrit'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-[0.875rem] rounded-xl bg-[#F6F6F6] dark:bg-[#262626] p-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
            <span>
              Début :{' '}
              <strong>
                {summary.startsAt ? new Date(summary.startsAt).toLocaleDateString('fr-FR') : '—'}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
            <span>
              Expiration :{' '}
              <strong>
                {summary.expiresAt ? new Date(summary.expiresAt).toLocaleDateString('fr-FR') : '—'}
              </strong>
            </span>
          </div>
        </div>

        {!summary.isActive ? (
          <button
            type="button"
            onClick={() => onOrderZralala(zralalaOffer)}
            className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#FF7A00] px-5 py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
          >
            {summary.isExpired
              ? `Renouveler manuellement ONE ZRALALA (${zralalaOffer.priceUsd} USD / ${zralalaOffer.priceFc.toLocaleString('fr-FR')} FC)`
              : `Souscrire à ONE ZRALALA (${zralalaOffer.priceUsd} USD / ${zralalaOffer.priceFc.toLocaleString('fr-FR')} FC)`}
          </button>
        ) : null}

        {/* 3 modules inclus dans ZRALALA */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 pt-2">
          <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-4 space-y-2.5 flex flex-col justify-between">
            <div>
              <h3 className="font-bold text-[#151515] dark:text-[#FFFFFF]">
                1. Campagnes 24h (ONE PRODUCT)
              </h3>
              <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
                Lancez une campagne de 24h après expiration de la précédente (1 seule à la fois).
              </p>
            </div>
            <button
              type="button"
              disabled={!promoGuard.allowed}
              onClick={() => onCreatePromoCampaign(productOffer)}
              className="min-h-[44px] w-full cursor-pointer rounded-xl bg-[#FF7A00] px-3 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {promoGuard.allowed ? 'Lancer une campagne' : 'Campagne en cours / attente'}
            </button>
          </div>

          <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-4 space-y-2.5 flex flex-col justify-between">
            <div>
              <h3 className="font-bold text-[#151515] dark:text-[#FFFFFF]">
                2. Vérification ONE VERIFIED
              </h3>
              <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
                Déposez votre dossier professionnel pour examen par l&apos;équipe SUNGA.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToVerified}
              className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] px-3 py-2 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
            >
              Accéder à la vérification
            </button>
          </div>

          <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-4 space-y-2.5 flex flex-col justify-between">
            <div>
              <h3 className="font-bold text-[#151515] dark:text-[#FFFFFF]">
                3. Message d&apos;absence
              </h3>
              <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
                Configurez librement votre message lorsque vous êtes indisponible.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToAbsence}
              className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] px-3 py-2 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
            >
              Configurer le message
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

/**
 * Écran 11 — Configuration du message d'absence (`s1_absence_settings`)
 */
export const S1AbsenceMessageScreen: React.FC<{
  accountType: AccountType;
  entitlements: readonly S1EntitlementRecord[];
  initialSettings: S1AbsenceSettingsRecord;
  isSaving: boolean;
  errorMessage: string | null;
  successMessage: string | null;
  onSaveSettings: (settings: S1AbsenceSettingsRecord) => Promise<void>;
  onGoToZralala: () => void;
}> = ({
  accountType,
  entitlements,
  initialSettings,
  isSaving,
  errorMessage,
  successMessage,
  onSaveSettings,
  onGoToZralala,
}) => {
  const [enabled, setEnabled] = useState(initialSettings.enabled);
  const [message, setMessage] = useState(initialSettings.message);
  const [availableFrom, setAvailableFrom] = useState(
    initialSettings.scheduleStart ?? initialSettings.availableFrom ?? '',
  );
  const [availableUntil, setAvailableUntil] = useState(
    initialSettings.scheduleEnd ?? initialSettings.availableUntil ?? '',
  );

  React.useEffect(() => {
    setEnabled(initialSettings.enabled);
    setMessage(initialSettings.message);
    setAvailableFrom(initialSettings.scheduleStart ?? initialSettings.availableFrom ?? '');
    setAvailableUntil(initialSettings.scheduleEnd ?? initialSettings.availableUntil ?? '');
  }, [
    initialSettings.enabled,
    initialSettings.message,
    initialSettings.scheduleStart,
    initialSettings.scheduleEnd,
    initialSettings.availableFrom,
    initialSettings.availableUntil,
  ]);

  const access = canConfigureAbsenceMessage(accountType, entitlements, new Date());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!access.allowed || isSaving) return;
    const cleanStart = availableFrom.trim() || null;
    const cleanEnd = availableUntil.trim() || null;
    await onSaveSettings({
      enabled,
      message,
      scheduleStart: cleanStart,
      scheduleEnd: cleanEnd,
      availableFrom: cleanStart,
      availableUntil: cleanEnd,
    });
  };

  return (
    <section className="rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#151515] text-[#FF7A00]">
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              Configuration du message d&apos;absence
            </h2>
            <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
              Table <span className="font-mono">s1_absence_settings</span> · Droit ONE ZRALALA requis
            </p>
          </div>
        </div>
      </div>

      {!access.allowed ? (
        <div className="rounded-xl border border-[#FF7A00] bg-[#FFF4EB] dark:bg-[#FF7A00]/15 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <p className="text-[0.9375rem] font-medium text-[#151515] dark:text-[#FFFFFF]">
              {access.reason}
            </p>
          </div>
          {accountType === 'provider' ? (
            <button
              type="button"
              onClick={onGoToZralala}
              className="min-h-[44px] cursor-pointer rounded-xl bg-[#FF7A00] px-4 py-2 text-[0.875rem] font-bold text-[#FFFFFF]"
            >
              Découvrir ONE ZRALALA
            </button>
          ) : null}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-4">
            <div>
              <p className="font-bold text-[#151515] dark:text-[#FFFFFF]">
                Activer le message d&apos;absence
              </p>
              <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
                Désactivé par défaut tant que vous ne l&apos;activez pas manuellement.
              </p>
            </div>
            <label className="relative inline-flex cursor-pointer items-center">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="peer sr-only"
              />
              <div className="peer h-6 w-11 rounded-full bg-[#E5E5E5] dark:bg-[#2E2E2E] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-[#FFFFFF] after:transition-all after:content-[''] peer-checked:bg-[#FF7A00] peer-checked:after:translate-x-full" />
            </label>
          </div>

          <div>
            <label className="mb-1.5 block text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              Message personnalisé
            </label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ex : Je suis actuellement sur un chantier jusqu'à 17h00. Je vous répondrai dès mon retour."
              className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626] p-3 text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[0.8125rem] font-medium text-[#6E6E6E] dark:text-[#94A3B8]">
                Disponible à partir de (facultatif)
              </label>
              <div className="flex items-center rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] px-3 py-2">
                <Clock className="mr-2 h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                <input
                  type="text"
                  value={availableFrom}
                  onChange={(e) => setAvailableFrom(e.target.value)}
                  placeholder="Ex : 18:00 ou Lundi 08h"
                  className="w-full bg-transparent text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[0.8125rem] font-medium text-[#6E6E6E] dark:text-[#94A3B8]">
                Jusqu&apos;à (facultatif)
              </label>
              <div className="flex items-center rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] px-3 py-2">
                <Clock className="mr-2 h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                <input
                  type="text"
                  value={availableUntil}
                  onChange={(e) => setAvailableUntil(e.target.value)}
                  placeholder="Ex : 08:00"
                  className="w-full bg-transparent text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] outline-none"
                />
              </div>
            </div>
          </div>

          {/* Aperçu du message */}
          <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#F6F6F6] dark:bg-[#262626] p-4 space-y-1">
            <p className="text-[0.75rem] font-bold uppercase tracking-wider text-[#FF7A00]">
              Aperçu côté client
            </p>
            <p className="text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF]">
              {message.trim() || 'Aucun message saisi pour le moment.'}
            </p>
            {availableFrom ? (
              <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
                Disponibilité annoncée : {availableFrom}
                {availableUntil ? ` — ${availableUntil}` : ''}
              </p>
            ) : null}
          </div>

          {errorMessage ? (
            <div className="rounded-xl border border-[#EF4444] bg-[#EF4444]/10 p-3 text-[0.875rem] font-bold text-[#B91C1C]">
              {errorMessage}
            </div>
          ) : null}
          {successMessage ? (
            <div className="flex items-center gap-2 rounded-xl border border-[#10B981] bg-[#10B981]/10 p-3 text-[0.875rem] font-bold text-[#047857]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7A00] px-5 py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00] disabled:opacity-50"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{isSaving ? 'Enregistrement...' : 'Enregistrer'}</span>
          </button>
        </form>
      )}
    </section>
  );
};

/**
 * Écran 12 — Notifications SUNGA ONE (`s1_payment_events`)
 */
export const S1NotificationsScreen: React.FC<{
  notifications: readonly S1NotificationItem[];
}> = ({ notifications }) => {
  return (
    <section className="rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 space-y-4">
      <div className="flex items-center gap-2.5 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
        <SungaBrandMark sizePx={40} roundedClass="rounded-xl" />
        <div>
          <h2 className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Notifications SUNGA ONE
          </h2>
          <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
            Déclenchées exclusivement par les événements réels du backend (<span className="font-mono">s1_payment_events</span>)
          </p>
        </div>
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E5E5E5] dark:border-[#2E2E2E] p-6 text-center space-y-1">
          <p className="font-bold text-[#151515] dark:text-[#FFFFFF]">
            Aucune notification SUNGA ONE reçue
          </p>
          <p className="text-[0.875rem] text-[#6E6E6E] dark:text-[#94A3B8]">
            Les événements de commande, confirmation de paiement, promotion, vérification et message d&apos;absence apparaîtront ici dès confirmation serveur.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E5E5E5] dark:divide-[#2E2E2E]">
          {notifications.map((n) => (
            <div key={n.id} className="py-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF]">
                  {n.title}
                </p>
                <span className="text-[0.75rem] text-[#6E6E6E] dark:text-[#94A3B8]">
                  {new Date(n.createdAt).toLocaleString('fr-FR')}
                </span>
              </div>
              <p className="text-[0.875rem] text-[#4A4A4A] dark:text-[#CBD5E1]">
                {n.body}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
