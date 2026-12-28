import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, ChevronDown, Search, X } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import {
  loadSavedSupportTickets,
  saveSupportTicket,
  SupportTicketItem,
} from '../../utils/settingsPreferences';
import { SupportHeadsetIcon } from '../icons/SupportHeadsetIcon';

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

const FAQS: readonly FaqItem[] = [
  {
    id: 'faq-1',
    category: 'Compte & Profil',
    question: 'Comment obtenir le badge de vérification professionnelle ?',
    answer:
      'Dans votre Profil Prestataire, ouvrez le Centre SUNGA ONE (S1) puis l’onglet « Vérification ». Vous pourrez soumettre vos justificatifs (pièce d’identité, attestation de formation ou diplôme). L’administration examine ensuite votre dossier.',
  },
  {
    id: 'faq-2',
    category: 'Recherche & Prestataires',
    question: 'Comment fonctionne la mise en avant À LA UNE ?',
    answer:
      'La mise en avant payante place vos photos et vidéos de réalisation dans la galerie d’accueil de style TikTok. Attention : la mise en avant n’influence jamais les avis ni les classements par note.',
  },
  {
    id: 'faq-3',
    category: 'Messagerie & Chat',
    question: 'Puis-je contacter un technicien directement par téléphone ?',
    answer:
      'Pour votre sécurité et la protection de la vie privée, les numéros de téléphone sont partiellement masqués. Utilisez la messagerie instantanée plein écran pour échanger devis, horaires et précisions.',
  },
  {
    id: 'faq-4',
    category: 'Missions & Tarifs',
    question: 'Les prix affichés sont-ils fixes ou indicatifs ?',
    answer:
      'Les tarifs sont annoncés à titre indicatif (« À partir de »). Le montant final de la prestation est confirmé avec le prestataire selon la complexité et le matériel requis sur le chantier.',
  },
  {
    id: 'faq-5',
    category: 'SUNGA ONE & Paiements',
    question: 'Quels sont les modes de paiement prévus pour SUNGA ONE ?',
    answer:
      'SUNGA prépare l’intégration des paiements par Mobile Money congolais (M-Pesa, Orange Money, Airtel Money). En phase actuelle de démonstration, les transactions sont enregistrées localement sans prélèvement bancaire réel.',
  },
];

interface CustomerServiceSettingsProps {
  onBack?: () => void;
}

export const CustomerServiceSettings: React.FC<CustomerServiceSettingsProps> = ({
  onBack,
}) => {
  const { t, formatDate } = useSungaI18n();
  const [searchFaq, setSearchFaq] = useState('');
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(null);
  const [showContactScreen, setShowContactScreen] = useState(false);

  // Formulaire de contact
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [showAttachmentField, setShowAttachmentField] = useState(false);
  const [tickets, setTickets] = useState<readonly SupportTicketItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    loadSavedSupportTickets().then(setTickets);
  }, []);

  const filteredFaqs = FAQS.filter((faq) => {
    const q = searchFaq.trim().toLowerCase();
    if (!q) return true;
    return (
      faq.question.toLowerCase().includes(q) ||
      faq.answer.toLowerCase().includes(q) ||
      faq.category.toLowerCase().includes(q)
    );
  });

  const handleSaveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setErrorMsg(t.ui.supportMissingError);
      return;
    }

    setErrorMsg(null);
    const newTicket: SupportTicketItem = {
      id: `ticket-${Date.now()}`,
      subject: subject.trim(),
      description: description.trim(),
      category: t.support.title,
      attachmentName: attachmentName.trim() || undefined,
      createdAt: formatDate(new Date(), {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      status: 'local_recorded',
    };

    await saveSupportTicket(newTicket);
    setTickets((prev) => [newTicket, ...prev]);
    setSubject('');
    setDescription('');
    setAttachmentName('');
    setShowAttachmentField(false);
    setSuccessMsg(t.ui.supportSavedNotice);
    window.setTimeout(() => setSuccessMsg(null), 3500);
  };

  // Écran dédié « Nous contacter »
  if (showContactScreen) {
    return (
      <div className="mx-auto max-w-4xl pb-24 font-['Manrope',sans-serif]">
        <header className="flex items-center gap-1.5 pb-5">
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setShowContactScreen(false);
            }}
            aria-label={t.common.back}
            className="-ms-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent text-[#151515] active:opacity-60 dark:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </button>
          <h1 className="text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF]">
            {t.ui.supportContactUs}
          </h1>
        </header>

        {successMsg ? (
          <div className="mb-5 flex items-center gap-2 text-[14px] font-semibold text-[#0E8A5C] dark:text-[#34D399]">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        ) : null}

        {errorMsg ? (
          <div
            role="alert"
            className="mb-5 flex items-center gap-2 text-[13px] font-semibold text-[#C62828] dark:text-[#FCA5A5]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <form onSubmit={handleSaveTicket} className="space-y-5">
          <div>
            <label
              htmlFor="support-subject-input"
              className="mb-2 block text-[14px] font-semibold text-[#151515] dark:text-[#FFFFFF]"
            >
              {t.support.subjectLabel}
            </label>
            <input
              id="support-subject-input"
              type="text"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={t.ui.supportSubjectPlaceholder}
              className="w-full rounded-2xl border-2 border-transparent bg-[#F5F5F7] px-4 py-3.5 text-[15px] text-[#151515] placeholder:text-[#8E8E93] transition-colors focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:bg-[#1E1E1F] dark:text-[#FFFFFF] dark:placeholder:text-[#71717A] dark:focus:bg-[#181819]"
            />
          </div>

          <div>
            <label
              htmlFor="support-message-input"
              className="mb-2 block text-[14px] font-semibold text-[#151515] dark:text-[#FFFFFF]"
            >
              {t.support.messageLabel}
            </label>
            <textarea
              id="support-message-input"
              rows={5}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={t.ui.supportMessagePlaceholder}
              className="w-full resize-none rounded-2xl border-2 border-transparent bg-[#F5F5F7] px-4 py-3.5 text-[15px] leading-relaxed text-[#151515] placeholder:text-[#8E8E93] transition-colors focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:bg-[#1E1E1F] dark:text-[#FFFFFF] dark:placeholder:text-[#71717A] dark:focus:bg-[#181819]"
            />
          </div>

          {showAttachmentField ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  htmlFor="support-attachment-input"
                  className="text-[13px] font-semibold text-[#4A4A4A] dark:text-[#B5B5B5]"
                >
                  {t.ui.supportAttachmentLabel}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setAttachmentName('');
                    setShowAttachmentField(false);
                  }}
                  className="cursor-pointer text-[12px] font-medium text-[#7A7A7A] hover:text-[#151515] dark:hover:text-[#FFFFFF]"
                >
                  {t.ui.remove}
                </button>
              </div>
              <input
                id="support-attachment-input"
                type="text"
                autoFocus
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="receipt.pdf"
                className="w-full rounded-2xl border-2 border-transparent bg-[#F5F5F7] px-4 py-3 text-[15px] text-[#151515] placeholder:text-[#8E8E93] transition-colors focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:bg-[#1E1E1F] dark:text-[#FFFFFF] dark:placeholder:text-[#71717A] dark:focus:bg-[#181819]"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAttachmentField(true)}
              className="block cursor-pointer text-[14px] font-medium text-[#6E6E6E] transition-colors hover:text-[#FF7A00] dark:text-[#A3A3A3] dark:hover:text-[#FF9E44]"
            >
              {t.ui.supportAddAttachment}
            </button>
          )}

          <div className="pt-2">
            <button
              type="submit"
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#FF7A00] px-4 text-[15px] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E56D00] active:bg-[#D96500] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
            >
              {t.common.save}
            </button>
            <p className="mt-2.5 text-center text-[12px] text-[#7A7A7A] dark:text-[#9A9A9A]">
              {t.ui.savedLocallyNotice}
            </p>
          </div>
        </form>

        {/* Demandes enregistrées (conservées à plat) */}
        {tickets.length > 0 ? (
          <section className="mt-10">
            <h2 className="mb-1 text-[13px] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
              {t.ui.supportSavedRequests}
            </h2>
            <div className="-mx-4">
              {tickets.map((tk, index) => (
                <div
                  key={tk.id}
                  className="relative flex items-start justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                      {tk.subject}
                    </p>
                    <p className="mt-0.5 text-[13px] text-[#6E6E6E] dark:text-[#A3A3A3]">
                      {tk.createdAt}
                    </p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap pt-0.5 text-[12px] font-medium text-[#7A7A7A] dark:text-[#A3A3A3]">
                    {t.ui.notSent}
                  </span>

                  {index < tickets.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-0 inset-x-4 h-px bg-[#ECECEC] dark:bg-[#2A2A2A]"
                    />
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    );
  }

  // Page principale Service client
  return (
    <div className="mx-auto max-w-4xl pb-28 font-['Manrope',sans-serif]">
      {/* En-tête : flèche retour seule + titre « Service client » */}
      <header className="flex items-center gap-1.5 pb-4">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={t.common.back}
            className="-ms-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent text-[#151515] active:opacity-60 dark:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </button>
        ) : null}
        <h1 className="text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF]">
          {t.support.title}
        </h1>
      </header>

      {/* Icône 72 px orange centrée */}
      <div className="flex flex-col items-center justify-center pt-3 pb-7 text-center">
        <SupportHeadsetIcon className="h-[72px] w-[72px] text-[#FF7A00]" />
        <h2 className="mt-3 text-[18px] font-bold text-[#151515] dark:text-[#FFFFFF]">
          {t.ui.supportHeroTitle}
        </h2>
      </div>

      {/* Recherche */}
      <div className="mb-7 flex h-11 items-center gap-2.5 rounded-2xl bg-[#F5F5F7] ps-3.5 pe-2 transition-colors focus-within:ring-1 focus-within:ring-[#FF7A00] dark:bg-[#1E1E1F]">
        <Search className="h-4 w-4 shrink-0 text-[#7A7A7A]" aria-hidden="true" />
        <input
          type="search"
          value={searchFaq}
          onChange={(e) => setSearchFaq(e.target.value)}
          placeholder={t.common.search}
          aria-label={t.common.search}
          className="min-w-0 flex-1 bg-transparent font-['Manrope',sans-serif] text-[15px] text-[#151515] placeholder:text-[#7A7A7A] focus:outline-none dark:text-[#FFFFFF] dark:placeholder:text-[#A3A3A3]"
        />
        {searchFaq ? (
          <button
            type="button"
            onClick={() => setSearchFaq('')}
            aria-label={t.ui.clear}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#7A7A7A] hover:bg-[#EAEAEA] dark:hover:bg-[#333333]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* FAQ */}
      <section>
        <h3 className="mb-1 text-[13px] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
          {t.support.faqTitle}
        </h3>

        {filteredFaqs.length === 0 ? (
          <p className="py-10 text-center text-[15px] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
            {t.ui.supportFaqEmpty}
          </p>
        ) : (
          <div className="-mx-4">
            {filteredFaqs.map((faq, index) => {
              const isExpanded = expandedFaqId === faq.id;
              return (
                <div key={faq.id} className="relative">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedFaqId(isExpanded ? null : faq.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 bg-transparent px-4 py-4 text-start transition-colors hover:bg-[#FAFAFA] active:bg-[#F0F0F0] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] dark:hover:bg-[#1C1C1C] dark:active:bg-[#242424]"
                  >
                    <span className="text-[15px] font-semibold leading-snug text-[#151515] dark:text-[#FFFFFF]">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#8E8E93] transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-[#FF7A00]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isExpanded ? (
                    <div className="px-4 pb-4 text-[14px] leading-relaxed text-[#555555] dark:text-[#B5B5B5]">
                      {faq.answer}
                    </div>
                  ) : null}

                  {index < filteredFaqs.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-0 inset-x-4 h-px bg-[#ECECEC] dark:bg-[#2A2A2A]"
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bouton orange fixe « Nous contacter » au-dessus de la navigation */}
      <div className="fixed inset-x-0 bottom-[calc(4.4rem+env(safe-area-inset-bottom))] z-30 bg-[#FFFFFF]/95 px-4 pt-2 pb-2.5 font-['Figtree',sans-serif] backdrop-blur-sm dark:bg-[#141110]/95">
        <div className="mx-auto max-w-[480px]">
          <button
            type="button"
            onClick={() => setShowContactScreen(true)}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#f5780a] px-4 text-[15px] font-extrabold text-[#171514] transition-opacity hover:opacity-95 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5780a]"
          >
            <SupportHeadsetIcon className="h-5 w-5 shrink-0 text-[#171514]" />
            <span>{t.ui.supportContactUs}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
