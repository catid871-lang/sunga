import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FileText,
  Lock,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  formatS1DualPrice,
  S1_FIXED_USD_TO_FC_RATE,
  S1_ORDER_STATUS_LABELS,
  S1_PAYMENT_NOT_CONFIGURED_MESSAGE,
  S1_PAYMENT_PROVIDERS,
  S1CatalogOffer,
  S1EligibleContentItem,
  S1OrderRecord,
  S1OrderStatus,
} from '../../utils/sungaOneRules';
import { SungaSystemStateScreen } from '../../systemStates';

/**
 * Écran 4 — Création d'une commande
 * - Utilise exclusivement les montants officiels du catalogue
 * - Conversion fixe 1 USD = 3 000 FC (non modifiable)
 * - Confirmation explicite et protection anti-double-clic (idempotence)
 */
export const S1CreateOrderScreen: React.FC<{
  offer: S1CatalogOffer;
  eligibleContents: readonly S1EligibleContentItem[];
  isSubmitting: boolean;
  errorMessage: string | null;
  onBack: () => void;
  onConfirmCreateOrder: (payload: {
    offer: S1CatalogOffer;
    currency: 'USD' | 'FC';
    targetContent?: S1EligibleContentItem;
    idempotencyKey: string;
  }) => Promise<void>;
}> = ({
  offer,
  eligibleContents,
  isSubmitting,
  errorMessage,
  onBack,
  onConfirmCreateOrder,
}) => {
  const [currency, setCurrency] = useState<'USD' | 'FC'>('FC');
  const [selectedContentId, setSelectedContentId] = useState<string>(
    eligibleContents[0]?.id ?? '',
  );
  const [acceptedConditions, setAcceptedConditions] = useState(false);
  const [idempotencyKey] = useState<string>(
    () => `s1-${offer.code}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );

  const needsContentSelection = offer.code === 'one_product';
  const selectedContent = eligibleContents.find((c) => c.id === selectedContentId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !acceptedConditions) return;
    await onConfirmCreateOrder({
      offer,
      currency,
      targetContent: needsContentSelection ? selectedContent : undefined,
      idempotencyKey,
    });
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-4 py-2 text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Retour</span>
      </button>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 sm:p-6 space-y-5"
      >
        <div className="border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
          <p className="text-[0.75rem] font-bold uppercase tracking-wider text-[#FF7A00]">
            Création de commande sécurisée
          </p>
          <h2 className="mt-1 text-[1.375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Commander {offer.name}
          </h2>
        </div>

        {/* Récapitulatif tarifaire officiel (lecture seule) */}
        <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#F6F6F6] dark:bg-[#262626] p-4 space-y-2.5 text-[0.9375rem] tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[#6E6E6E] dark:text-[#94A3B8]">Offre officielle</span>
            <span className="font-bold text-[#151515] dark:text-[#FFFFFF]">{offer.name}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#6E6E6E] dark:text-[#94A3B8]">Montant officiel</span>
            <span className="font-bold text-[#FF7A00]">{formatS1DualPrice(offer)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#6E6E6E] dark:text-[#94A3B8]">Taux appliqué</span>
            <span className="font-medium text-[#151515] dark:text-[#FFFFFF]">
              1 USD = {S1_FIXED_USD_TO_FC_RATE.toLocaleString('fr-FR')} FC
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#6E6E6E] dark:text-[#94A3B8]">Durée de l&apos;avantage</span>
            <span className="font-bold text-[#151515] dark:text-[#FFFFFF]">
              {offer.durationLabel}
            </span>
          </div>
        </div>

        {/* Choix de la devise d'affichage / facturation */}
        <div>
          <p className="mb-2 text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Devise souhaitée pour la commande
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {(['FC', 'USD'] as const).map((curr) => {
              const active = currency === curr;
              return (
                <button
                  key={curr}
                  type="button"
                  onClick={() => setCurrency(curr)}
                  className={`min-h-[46px] cursor-pointer rounded-xl border-[1.5px] px-4 py-2 text-[0.9375rem] font-bold tabular-nums transition-colors ${
                    active
                      ? 'border-[#FF7A00] bg-[#FF7A00] text-[#FFFFFF]'
                      : 'border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626] text-[#151515] dark:text-[#FFFFFF]'
                  }`}
                >
                  {curr === 'FC'
                    ? `${offer.priceFc.toLocaleString('fr-FR')} FC`
                    : `${offer.priceUsd} USD`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sélection du contenu éligible pour ONE PRODUCT */}
        {needsContentSelection ? (
          <div>
            <label
              htmlFor="s1-eligible-content"
              className="mb-1.5 block text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
            >
              Contenu éligible à sponsoriser (profil / portfolio)
            </label>
            <select
              id="s1-eligible-content"
              value={selectedContentId}
              onChange={(e) => setSelectedContentId(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626] px-3.5 text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
            >
              {eligibleContents.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} ({item.mediaType === 'video' ? 'Vidéo' : 'Photo'})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {/* Conditions de l'offre */}
        <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] p-4 space-y-2">
          <p className="text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Conditions obligatoires avant création
          </p>
          <ul className="space-y-1 text-[0.8125rem] text-[#4A4A4A] dark:text-[#CBD5E1]">
            {offer.conditions.map((c) => (
              <li key={c}>• {c}</li>
            ))}
          </ul>

          <label className="mt-3 flex min-h-[44px] cursor-pointer items-start gap-2.5 pt-2">
            <input
              type="checkbox"
              checked={acceptedConditions}
              onChange={(e) => setAcceptedConditions(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#FF7A00]"
            />
            <span className="text-[0.875rem] font-medium text-[#151515] dark:text-[#FFFFFF]">
              Je confirme la création de cette commande aux conditions et au tarif officiel ci-dessus.
            </span>
          </label>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#EF4444] bg-[#EF4444]/10 p-3.5 text-[0.875rem] font-medium text-[#B91C1C] dark:text-[#FCA5A5]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={!acceptedConditions || isSubmitting}
          className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#FF7A00] px-5 py-3 text-[1rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting
            ? 'Création de la commande en cours...'
            : 'Confirmer et enregistrer la commande'}
        </button>
      </form>
    </div>
  );
};

/**
 * Écran 5 — Paiement
 * Prépare les moyens de paiement RDC (M-Pesa, Orange Money, Airtel Money, Afrimoney)
 * sans jamais simuler une transaction ou confirmer un paiement côté client.
 */
export const S1PaymentScreen: React.FC<{
  pendingOrder: S1OrderRecord | null;
  onRefreshStatus: () => void;
  onGoToOrders: () => void;
}> = ({ pendingOrder, onRefreshStatus, onGoToOrders }) => {
  const [selectedMethod, setSelectedMethod] = useState<string>('mpesa');

  if (pendingOrder?.status === 'failed') {
    return (
      <SungaSystemStateScreen
        variant="inline"
        stateId="payment_failed"
        payload={{
          paymentRef: pendingOrder.orderReference,
          onPrimary: onRefreshStatus,
          secondaryLabel: 'Voir mes commandes',
          onSecondary: onGoToOrders,
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      {pendingOrder ? (
        <div className="rounded-2xl border-[1.5px] border-[#FF7A00] bg-[#FFF4EB]/60 dark:bg-[#191A24] p-5 space-y-2 tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[0.75rem] font-bold uppercase tracking-wider text-[#FF7A00]">
              Commande enregistrée
            </span>
            <span className="font-mono text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              {pendingOrder.orderReference}
            </span>
          </div>
          <p className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            {pendingOrder.offerName} —{' '}
            {pendingOrder.currency === 'FC'
              ? `${pendingOrder.amountFc.toLocaleString('fr-FR')} FC`
              : `${pendingOrder.amountUsd} USD`}
          </p>
          <p className="text-[0.875rem] text-[#4A4A4A] dark:text-[#CBD5E1]">
            Statut serveur : <strong>{S1_ORDER_STATUS_LABELS[pendingOrder.status]}</strong>
          </p>
        </div>
      ) : null}

      <section className="rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#151515] text-[#FF7A00]">
            <CreditCard className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              Moyens de paiement Mobile Money
            </h2>
            <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
              Passerelles RDC préparées — confirmation exclusivement côté serveur
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {S1_PAYMENT_PROVIDERS.map((provider) => {
            const selected = selectedMethod === provider.id;
            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => setSelectedMethod(provider.id)}
                className={`flex min-h-[64px] cursor-pointer items-center justify-between rounded-xl border-[1.5px] p-3.5 text-left transition-colors ${
                  selected
                    ? 'border-[#FF7A00] bg-[#FFF4EB]/50 dark:bg-[#FF7A00]/10'
                    : 'border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626]'
                }`}
              >
                <div>
                  <p className="font-bold text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF]">
                    {provider.name}
                  </p>
                  <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
                    {provider.shortDesc}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[0.75rem] font-bold text-[#6E6E6E] dark:text-[#94A3B8]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>En attente</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Message officiel obligatoire lorsqu'aucun fournisseur n'est configuré */}
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border-[1.5px] border-[#FF7A00] bg-[#FFF4EB] dark:bg-[#FF7A00]/15 p-4 text-[0.9375rem] font-medium text-[#151515] dark:text-[#FFFFFF]"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#FF7A00]" aria-hidden="true" />
          <p>{S1_PAYMENT_NOT_CONFIGURED_MESSAGE}</p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onRefreshStatus}
            className="inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#262626] px-4 py-2.5 text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Actualiser le statut serveur</span>
          </button>

          <button
            type="button"
            onClick={onGoToOrders}
            className="inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#151515] dark:bg-[#FF7A00] px-4 py-2.5 text-[0.875rem] font-bold text-[#FFFFFF]"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>Voir l&apos;historique des commandes</span>
          </button>
        </div>
      </section>
    </div>
  );
};

/**
 * Écran 6 — Historique des commandes (`s1_orders`)
 */
export const S1OrdersHistoryScreen: React.FC<{
  orders: readonly S1OrderRecord[];
  onRefresh: () => void;
  onPayOrder: (order: S1OrderRecord) => void;
}> = ({ orders, onRefresh, onPayOrder }) => {
  const statusBadgeStyle = (status: S1OrderStatus): string => {
    switch (status) {
      case 'active':
      case 'payment_confirmed':
        return 'text-[#047857] dark:text-[#34D399]';
      case 'pending_payment':
      case 'activating':
        return 'text-[#B45309] dark:text-[#FBBF24]';
      case 'failed':
      case 'cancelled':
        return 'text-[#B91C1C] dark:text-[#F87171]';
      case 'expired':
      default:
        return 'text-[#6E6E6E] dark:text-[#94A3B8]';
    }
  };

  return (
    <div className="rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
        <div>
          <h2 className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Historique des commandes SUNGA ONE
          </h2>
          <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
            Données issues de la table serveur <span className="font-mono">s1_orders</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] px-3.5 py-2 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Actualiser</span>
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E5E5E5] dark:border-[#2E2E2E] p-6 text-center space-y-1">
          <p className="font-bold text-[#151515] dark:text-[#FFFFFF]">
            Aucune commande enregistrée
          </p>
          <p className="text-[0.875rem] text-[#6E6E6E] dark:text-[#94A3B8]">
            Vos commandes ONE PRODUCT, ONE VERIFIED et ONE ZRALALA apparaîtront ici avec leur statut serveur officiel.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[0.875rem] tabular-nums">
            <thead>
              <tr className="border-b border-[#E5E5E5] dark:border-[#2E2E2E] text-[#6E6E6E] dark:text-[#94A3B8]">
                <th className="pb-2.5 font-bold">Offre</th>
                <th className="pb-2.5 font-bold">Référence</th>
                <th className="pb-2.5 font-bold">Montant</th>
                <th className="pb-2.5 font-bold">Durée</th>
                <th className="pb-2.5 font-bold">Date / Expiration</th>
                <th className="pb-2.5 font-bold">Statut</th>
                <th className="pb-2.5 font-bold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#2E2E2E]">
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="py-3 font-bold text-[#151515] dark:text-[#FFFFFF]">
                    {order.offerName}
                  </td>
                  <td className="py-3 font-mono text-[0.8125rem] text-[#4A4A4A] dark:text-[#CBD5E1]">
                    {order.orderReference}
                  </td>
                  <td className="py-3 font-bold text-[#FF7A00]">
                    {order.currency === 'FC'
                      ? `${order.amountFc.toLocaleString('fr-FR')} FC`
                      : `${order.amountUsd} USD`}
                  </td>
                  <td className="py-3 text-[#4A4A4A] dark:text-[#CBD5E1]">
                    {order.durationLabel}
                  </td>
                  <td className="py-3 text-[0.8125rem] text-[#6E6E6E] dark:text-[#94A3B8]">
                    <div>Créée : {new Date(order.createdAt).toLocaleDateString('fr-FR')}</div>
                    {order.expiresAt ? (
                      <div>Expire : {new Date(order.expiresAt).toLocaleDateString('fr-FR')}</div>
                    ) : null}
                  </td>
                  <td className={`py-3 font-bold ${statusBadgeStyle(order.status)}`}>
                    {S1_ORDER_STATUS_LABELS[order.status]}
                  </td>
                  <td className="py-3">
                    {order.status === 'pending_payment' ? (
                      <button
                        type="button"
                        onClick={() => onPayOrder(order)}
                        className="min-h-[36px] cursor-pointer rounded-lg bg-[#FF7A00] px-3 py-1 text-[0.75rem] font-bold text-[#FFFFFF]"
                      >
                        Paiement
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[0.75rem] text-[#6E6E6E]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Suivi serveur</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
