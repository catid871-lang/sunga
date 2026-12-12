import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  INITIAL_S1_SERVICES,
  INITIAL_S1_TRANSACTIONS,
  S1AutoReplyDetails,
  S1ServiceItem,
  S1TransactionItem,
  S1VerificationDetails,
} from '../../data/sungaOneData';
import { UserProfileState } from '../../data/sungaMockData';
import { S1Badge } from '../S1Badge';
import { S1Logo } from '../S1Logo';

interface S1CenterScreenProps {
  profile: UserProfileState;
  onClose: () => void;
  onUpdateProfile: (next: UserProfileState) => void;
}

export const WebS1CenterScreen: React.FC<S1CenterScreenProps> = ({
  profile,
  onClose,
  onUpdateProfile,
}) => {
  const [activeTab, setActiveTab] = useState<'services' | 'promos' | 'verification' | 'autoreply' | 'payments'>('services');
  const [services, setServices] = useState<readonly S1ServiceItem[]>(INITIAL_S1_SERVICES);
  const [transactions, setTransactions] = useState<readonly S1TransactionItem[]>(INITIAL_S1_TRANSACTIONS);
  const [verification, setVerification] = useState<S1VerificationDetails>({
    status: profile.providerDetails.isVerifiedDemo ? 'approved' : 'pending',
    submittedDate: '01 Déc 2026',
    documentLabel: 'Carte d’identité & Diplôme pro (démo)',
  });
  const [autoReply, setAutoReply] = useState<S1AutoReplyDetails>({
    enabled: true,
    message: 'Bonjour ! Je suis en intervention sur un chantier à Kinshasa. Je vous réponds dès que possible.',
    startTime: '18:00',
    endTime: '07:30',
  });
  const [notice, setNotice] = useState<string | null>(null);

  const handleTogglePromo = () => {
    const nextStatus = profile.providerDetails.promotionStatus === 'active' ? 'expired' : 'active';
    const nextProfile: UserProfileState = {
      ...profile,
      providerDetails: {
        ...profile.providerDetails,
        promotionStatus: nextStatus,
        promotionStartDate: nextStatus === 'active' ? '2026-12-01' : profile.providerDetails.promotionStartDate,
        promotionEndDate: nextStatus === 'active' ? '2026-12-31' : profile.providerDetails.promotionEndDate,
      },
    };
    onUpdateProfile(nextProfile);
    setNotice(
      nextStatus === 'active'
        ? 'Promotion À LA UNE activée avec succès ! (Démo locale)'
        : 'Promotion mise en pause / expirée.',
    );
  };

  const handleRequestVerification = () => {
    setVerification((prev) => ({
      ...prev,
      status: 'in_progress',
      submittedDate: 'Aujourd’hui',
    }));
    setNotice('Demande de vérification professionnelle transmise à l’administration (démo).');
  };

  const handleSaveAutoReply = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('Paramètres de réponse automatique enregistrés avec succès.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#000000]/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="s1-center-title"
        className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[24px] border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] text-[#000000] shadow-[0_20px_50px_rgba(0,0,0,0.3)] sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête du Centre S1 */}
        <div className="flex items-center justify-between border-b border-[#D9D9D9] bg-[#05091F] px-5 py-4 text-[#FFFFFF]">
          <div className="flex items-center gap-3">
            <S1Logo size="lg" variant="icon" />
            <div>
              <div className="flex items-center gap-2">
                <h2 id="s1-center-title" className="text-[1.25rem] font-black uppercase tracking-wider text-[#FFFFFF]">
                  SUNGA ONE
                </h2>
                <span className="rounded bg-[#FF7900] px-1.5 py-0.5 text-[0.6875rem] font-bold text-[#FFFFFF]">
                  S1 SYSTEM
                </span>
              </div>
              <p className="text-[0.8125rem] font-medium text-[#F2F2F2]/80">
                Centre officiel des avantages premium, promotions et paiements
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le centre S1"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#D9D9D9]/30 bg-[#FFFFFF]/10 text-[#FFFFFF] transition-colors hover:border-[#FF7900] hover:bg-[#FF7900]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Barre de navigation interne S1 */}
        <div className="flex overflow-x-auto border-b border-[#D9D9D9] bg-[#F2F2F2] px-4 py-2.5 gap-2 scrollbar-none">
          {[
            { id: 'services', label: 'Services & Avantages', icon: Sparkles },
            { id: 'promos', label: 'Mise en avant', icon: Sparkles },
            { id: 'verification', label: 'Vérification S1', icon: ShieldCheck },
            { id: 'autoreply', label: 'Réponse Auto', icon: MessageSquare },
            { id: 'payments', label: 'Mes paiements S1', icon: FileText },
          ].map((tab) => {
            const active = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-[0.875rem] font-bold transition-colors ${
                  active
                    ? 'bg-[#FF7900] text-[#FFFFFF] shadow-sm'
                    : 'bg-[#FFFFFF] text-[#000000] border border-[#D9D9D9] hover:border-[#FF7900]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Message de notification si présent */}
        {notice ? (
          <div
            role="status"
            className="mx-5 mt-4 flex items-center justify-between rounded-xl border-[1.5px] border-[#FF7900] bg-[#FFF4EA] px-4 py-3 text-[0.9375rem] font-medium text-[#000000]"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#FF7900]" aria-hidden="true" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[0.8125rem] font-bold text-[#737373] hover:text-[#000000]"
            >
              Fermer
            </button>
          </div>
        ) : null}

        {/* Contenu principal défilant */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {activeTab === 'services' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#FF7900]/40 bg-[#FFF4EA]/40 p-4">
                <h3 className="text-[1rem] font-bold text-[#000000]">
                  L&apos;écosystème commercial SUNGA ONE (S1)
                </h3>
                <p className="mt-1 text-[0.875rem] leading-5 text-[#4D4D4D]">
                  SUNGA ONE centralise tous les services professionnels payants de la plateforme. 
                  Chaque avantage dispose de ses propres conditions d&apos;activation et d&apos;un historique sécurisé.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {services.map((svc) => (
                  <div
                    key={svc.id}
                    className="flex flex-col justify-between rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-4 transition-colors hover:border-[#FF7900]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#000000]">{svc.name}</span>
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[0.75rem] font-bold ${
                            svc.isActive
                              ? 'bg-[#FF7900]/10 text-[#FF7900] border border-[#FF7900]/40'
                              : 'bg-[#F2F2F2] text-[#737373] border border-[#D9D9D9]'
                          }`}
                        >
                          {svc.isActive ? 'Actif' : 'Disponible'}
                        </span>
                      </div>
                      <p className="mt-2 text-[0.875rem] leading-relaxed text-[#4D4D4D]">
                        {svc.description}
                      </p>
                    </div>

                    <div className="mt-4 border-t border-[#D9D9D9] pt-3 flex items-center justify-between">
                      <span className="text-[0.875rem] font-bold text-[#FF7900]">
                        {svc.priceLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (svc.category === 'promotion') setActiveTab('promos');
                          else if (svc.category === 'verification') setActiveTab('verification');
                          else if (svc.category === 'autoreply') setActiveTab('autoreply');
                          else setNotice(`Activation de "${svc.name}" (service de démonstration).`);
                        }}
                        className="cursor-pointer rounded-xl bg-[#000000] px-3 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#FF7900] transition-colors"
                      >
                        Gérer / Activer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'promos' && (
            <div className="space-y-4">
              <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-[1.125rem] font-bold text-[#000000]">
                    Gestion de la Mise en Avant À LA UNE
                  </h3>
                  <S1Badge size="md" />
                </div>
                <p className="text-[0.875rem] leading-relaxed text-[#4D4D4D] mb-4">
                  La mise en avant payante place vos photos et vidéos dans la galerie TikTok-style de la page d&apos;accueil. 
                  Règle absolue : payer une mise en avant n&apos;attribue jamais automatiquement le badge de vérification professionnelle.
                </p>

                <div className="rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[0.9375rem] font-bold text-[#000000]">Statut de la promotion</span>
                    <span className="font-bold text-[#FF7900]">
                      {profile.providerDetails.promotionStatus === 'active' ? 'Active — Visible' : 'Inactive ou Expirée'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[0.875rem] text-[#737373]">
                    <span>Période : {profile.providerDetails.promotionStartDate || '—'} au {profile.providerDetails.promotionEndDate || '—'}</span>
                    <span>Tarif démo : 15 000 FC</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleTogglePromo}
                    className="w-full cursor-pointer rounded-xl bg-[#FF7900] py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E] transition-colors"
                  >
                    {profile.providerDetails.promotionStatus === 'active' ? 'Mettre en pause la promotion' : 'Activer la mise en avant À LA UNE (15 000 FC)'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'verification' && (
            <div className="space-y-4">
              <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-[1.125rem] font-bold text-[#000000]">
                    Vérification Professionnelle S1
                  </h3>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF7900]/10 px-2.5 py-1 text-[0.8125rem] font-bold text-[#FF7900] border border-[#FF7900]">
                    <ShieldCheck className="h-4 w-4" />
                    <span>{verification.status === 'approved' ? 'Vérifié' : 'En attente'}</span>
                  </span>
                </div>

                <p className="text-[0.875rem] leading-relaxed text-[#4D4D4D] mb-4">
                  Le badge vérifié garantit aux clients de Kinshasa que votre identité et vos compétences ont été rigoureusement contrôlées par l&apos;administration SUNGA.
                  Frais de traitement démo : 10 000 FC.
                </p>

                <div className="rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] p-4 space-y-3">
                  <div className="flex items-center justify-between text-[0.875rem]">
                    <span className="text-[#737373]">État actuel du dossier</span>
                    <span className="font-bold text-[#000000]">
                      {verification.status === 'approved' ? 'Approuvé par l’administration' : 'Dossier soumis pour examen'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[0.875rem]">
                    <span className="text-[#737373]">Justificatifs fournis</span>
                    <span className="font-medium text-[#000000]">{verification.documentLabel}</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleRequestVerification}
                    disabled={verification.status === 'in_progress'}
                    className="w-full cursor-pointer rounded-xl bg-[#000000] py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF7900] transition-colors disabled:opacity-50"
                  >
                    {verification.status === 'in_progress' ? 'Examen en cours...' : 'Soumettre / Mettre à jour les justificatifs (10 000 FC)'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'autoreply' && (
            <div className="space-y-4">
              <form onSubmit={handleSaveAutoReply} className="rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[1.125rem] font-bold text-[#000000]">
                    Réponse Automatique (Mode Absence)
                  </h3>
                  <label className="relative inline-flex cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={autoReply.enabled}
                      onChange={(e) => setAutoReply((p) => ({ ...p, enabled: e.target.checked }))}
                      className="peer sr-only"
                    />
                    <div className="peer h-6 w-11 rounded-full bg-[#D9D9D9] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-[#FFFFFF] after:transition-all after:content-[''] peer-checked:bg-[#FF7900] peer-checked:after:translate-x-full" />
                  </label>
                </div>

                <p className="text-[0.875rem] text-[#4D4D4D]">
                  Lorsqu&apos;un client vous écrit pendant vos heures de repos ou d&apos;intervention, SUNGA envoie automatiquement ce message en votre nom.
                </p>

                <div>
                  <label className="mb-1.5 block text-[0.875rem] font-bold text-[#000000]">
                    Message automatique personnalisé
                  </label>
                  <textarea
                    rows={3}
                    value={autoReply.message}
                    onChange={(e) => setAutoReply((p) => ({ ...p, message: e.target.value }))}
                    className="w-full rounded-xl border border-[#D9D9D9] bg-[#FFFFFF] p-3 text-[0.9375rem] text-[#000000] focus:border-[#FF7900] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[0.8125rem] font-bold text-[#737373]">Début d&apos;absence</label>
                    <input
                      type="text"
                      value={autoReply.startTime}
                      onChange={(e) => setAutoReply((p) => ({ ...p, startTime: e.target.value }))}
                      className="w-full rounded-xl border border-[#D9D9D9] p-2.5 text-[0.9375rem]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[0.8125rem] font-bold text-[#737373]">Fin d&apos;absence</label>
                    <input
                      type="text"
                      value={autoReply.endTime}
                      onChange={(e) => setAutoReply((p) => ({ ...p, endTime: e.target.value }))}
                      className="w-full rounded-xl border border-[#D9D9D9] p-2.5 text-[0.9375rem]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full cursor-pointer rounded-xl bg-[#FF7900] py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E]"
                >
                  Enregistrer les paramètres de réponse
                </button>
              </form>
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="space-y-4">
              <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-[1.125rem] font-bold text-[#000000]">
                      Mes paiements S1
                    </h3>
                    <p className="text-[0.8125rem] text-[#737373]">
                      Historique des transactions et services commerciaux de démonstration
                    </p>
                  </div>
                  <span className="rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] px-3 py-1.5 text-[0.8125rem] font-bold text-[#000000]">
                    {transactions.length} transactions
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[0.875rem]">
                    <thead>
                      <tr className="border-b border-[#D9D9D9] text-[#737373]">
                        <th className="pb-2.5 font-bold">Référence</th>
                        <th className="pb-2.5 font-bold">Service S1</th>
                        <th className="pb-2.5 font-bold">Montant</th>
                        <th className="pb-2.5 font-bold">Date</th>
                        <th className="pb-2.5 font-bold">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D9D9D9]">
                      {transactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-[#F2F2F2]/40">
                          <td className="py-3 font-mono text-[0.8125rem] font-bold text-[#000000]">{tx.reference}</td>
                          <td className="py-3 font-medium text-[#000000]">{tx.serviceName}</td>
                          <td className="py-3 font-bold text-[#FF7900]">{tx.amountFc.toLocaleString('fr-FR')} FC</td>
                          <td className="py-3 text-[#737373]">{tx.dateLabel}</td>
                          <td className="py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[0.75rem] font-bold ${
                                tx.status === 'successful'
                                  ? 'bg-[#10B981]/10 text-[#047857]'
                                  : 'bg-[#F59E0B]/10 text-[#B45309]'
                              }`}
                            >
                              {tx.statusLabel}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className="mt-4 text-[0.75rem] text-[#737373]">
                  Note : Aucun fonds réel n&apos;est conservé. Toutes les transactions affichées sont gérées en mémoire locale à des fins de démonstration.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Pied de page modal */}
        <div className="border-t border-[#D9D9D9] bg-[#F2F2F2] p-4 text-center">
          <p className="text-[0.8125rem] font-medium text-[#4D4D4D]">
            SUNGA ONE (S1) — L&apos;infrastructure commerciale unifiée de SUNGA Kinshasa
          </p>
        </div>
      </div>
    </div>
  );
};
