import React, { useState } from 'react';
import {
  CheckCircle2,
  FileText,
  MessageSquare,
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
import {
  S1AutoReplySettings,
  S1Badge,
  S1Logo,
  S1PaymentHistory,
  S1PromotionManager,
  S1ServiceCard,
  S1VerificationRequest,
} from '../s1';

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
  const [services] = useState<readonly S1ServiceItem[]>(INITIAL_S1_SERVICES);
  const [transactions] = useState<readonly S1TransactionItem[]>(INITIAL_S1_TRANSACTIONS);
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

  const handleRequestVerification = (docName: string) => {
    setVerification((prev) => ({
      ...prev,
      status: 'in_progress',
      submittedDate: 'Aujourd’hui',
      documentLabel: docName,
    }));
    setNotice('Demande de vérification professionnelle transmise à l’administration (démo).');
  };

  const handleSaveAutoReply = (settings: S1AutoReplyDetails) => {
    setAutoReply(settings);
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
                  <S1ServiceCard
                    key={svc.id}
                    service={svc}
                    onSelect={(s) => {
                      if (s.category === 'promotion') setActiveTab('promos');
                      else if (s.category === 'verification') setActiveTab('verification');
                      else if (s.category === 'autoreply') setActiveTab('autoreply');
                      else setNotice(`Service "${s.name}" sélectionné.`);
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {activeTab === 'promos' && (
            <S1PromotionManager
              status={profile.providerDetails.promotionStatus || 'none'}
              startDate={profile.providerDetails.promotionStartDate}
              endDate={profile.providerDetails.promotionEndDate}
              priceFc={15000}
              onToggleStatus={handleTogglePromo}
            />
          )}

          {activeTab === 'verification' && (
            <S1VerificationRequest
              details={verification}
              feeFc={10000}
              onSubmitRequest={handleRequestVerification}
            />
          )}

          {activeTab === 'autoreply' && (
            <S1AutoReplySettings
              initialSettings={autoReply}
              onSave={handleSaveAutoReply}
            />
          )}

          {activeTab === 'payments' && (
            <S1PaymentHistory transactions={transactions} />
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
