import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  HelpCircle,
  LifeBuoy,
  MessageCircle,
  Paperclip,
  Search,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import {
  loadSavedSupportTickets,
  saveSupportTicket,
  SupportTicketItem,
} from '../../utils/settingsPreferences';

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

const FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'Compte & Profil',
    question: 'Comment obtenir le badge de vérification professionnelle ?',
    answer: 'Dans votre Profil Prestataire, ouvrez le Centre SUNGA ONE (S1) puis l’onglet « Vérification ». Vous pourrez soumettre vos justificatifs (pièce d’identité, attestation de formation ou diplôme). L’administration examine ensuite votre dossier.',
  },
  {
    id: 'faq-2',
    category: 'Recherche & Prestataires',
    question: 'Comment fonctionne la mise en avant À LA UNE ?',
    answer: 'La mise en avant payante place vos photos et vidéos de réalisation dans la galerie d’accueil de style TikTok. Attention : la mise en avant n’influence jamais les avis ni les classements par note.',
  },
  {
    id: 'faq-3',
    category: 'Messagerie & Chat',
    question: 'Puis-je contacter un technicien directement par téléphone ?',
    answer: 'Pour votre sécurité et la protection de la vie privée, les numéros de téléphone sont partiellement masqués. Utilisez la messagerie instantanée plein écran pour échanger devis, horaires et précisions.',
  },
  {
    id: 'faq-4',
    category: 'Missions & Tarifs',
    question: 'Les prix affichés sont-ils fixes ou indicatifs ?',
    answer: 'Les tarifs sont annoncés à titre indicatif (« À partir de »). Le montant final de la prestation est confirmé avec le prestataire selon la complexité et le matériel requis sur le chantier.',
  },
  {
    id: 'faq-5',
    category: 'SUNGA ONE & Paiements',
    question: 'Quels sont les modes de paiement prévus pour SUNGA ONE ?',
    answer: 'SUNGA prépare l’intégration des paiements par Mobile Money congolais (M-Pesa, Orange Money, Airtel Money). En phase actuelle de démonstration, les transactions sont enregistrées localement sans prélèvement bancaire réel.',
  },
];

export const CustomerServiceSettings: React.FC = () => {
  const { t } = useSungaI18n();
  const [searchFaq, setSearchFaq] = useState('');
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(null);

  // Formulaire de contact
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [tickets, setTickets] = useState<readonly SupportTicketItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    loadSavedSupportTickets().then(setTickets);
  }, []);

  const filteredFaqs = FAQS.filter(
    (faq) =>
      faq.question.toLowerCase().includes(searchFaq.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchFaq.toLowerCase()) ||
      faq.category.toLowerCase().includes(searchFaq.toLowerCase()),
  );

  const handleSendTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setNotice('Veuillez renseigner un sujet et une description pour votre demande.');
      return;
    }

    const newTicket: SupportTicketItem = {
      id: `ticket-${Date.now()}`,
      subject: subject.trim(),
      description: description.trim(),
      category: 'Général',
      attachmentName: attachmentName.trim() || undefined,
      createdAt: new Date().toLocaleDateString('fr-FR', {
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
    setNotice('Votre demande d’assistance a été enregistrée localement.');
    setTimeout(() => setNotice(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* En-tête d'accueil */}
      <div className="rounded-2xl border-[1.5px] border-[#FF7900] bg-[#FFF4EA] dark:bg-[#121829] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#000000] text-[#FF7900]">
            <LifeBuoy className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-bold text-[1.125rem] text-[#000000] dark:text-[#FFFFFF]">
              {t.support.title}
            </h3>
            <p className="text-[0.875rem] text-[#4D4D4D] dark:text-[#CBD5E1]">
              {t.support.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Barre de recherche d'aide */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-[#737373]" />
        <input
          type="text"
          value={searchFaq}
          onChange={(e) => setSearchFaq(e.target.value)}
          placeholder={t.support.searchPlaceholder}
          className="w-full rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] py-3 pl-11 pr-4 text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] focus:border-[#FF7900] focus:outline-none"
        />
      </div>

      {/* Foire aux questions (FAQ) */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-[#FF7900]" />
          <h3 className="font-bold text-[1.0625rem] text-[#000000] dark:text-[#FFFFFF]">
            {t.support.faqTitle} ({filteredFaqs.length})
          </h3>
        </div>

        <div className="space-y-2.5">
          {filteredFaqs.map((faq) => {
            const isExpanded = expandedFaqId === faq.id;
            return (
              <div
                key={faq.id}
                className="rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedFaqId(isExpanded ? null : faq.id)}
                  className="w-full flex items-center justify-between p-4 text-left cursor-pointer hover:bg-[#F2F2F2]/50 dark:hover:bg-[#1E293B]"
                >
                  <div>
                    <span className="text-[0.75rem] font-bold uppercase text-[#FF7900]">
                      {faq.category}
                    </span>
                    <p className="font-bold text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] mt-0.5">
                      {faq.question}
                    </p>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 text-[#737373] shrink-0" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-[#737373] shrink-0" />
                  )}
                </button>

                {isExpanded ? (
                  <div className="px-4 pb-4 pt-1 text-[0.875rem] leading-relaxed text-[#4D4D4D] dark:text-[#CBD5E1] border-t border-[#D9D9D9]/50 dark:border-[#334155]">
                    {faq.answer}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Formulaire de contact */}
      <section className="rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-[#D9D9D9] dark:border-[#1E293B] pb-3">
          <MessageCircle className="h-5 w-5 text-[#FF7900]" />
          <h3 className="font-bold text-[1.0625rem] text-[#000000] dark:text-[#FFFFFF]">
            {t.support.contactTitle}
          </h3>
        </div>

        {notice ? (
          <div className="rounded-xl border border-[#FF7900] bg-[#FF7900]/10 p-3 text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
            {notice}
          </div>
        ) : null}

        <form onSubmit={handleSendTicket} className="space-y-3.5">
          <div>
            <label className="block text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF] mb-1">
              {t.support.subjectLabel}
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ex : Question sur l'activation de ma promotion"
              className="w-full rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] p-3 text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] focus:border-[#FF7900] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF] mb-1">
              {t.support.messageLabel}
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Expliquez votre situation..."
              className="w-full rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] p-3 text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] focus:border-[#FF7900] focus:outline-none leading-relaxed"
            />
          </div>

          <div>
            <label className="block text-[0.8125rem] font-medium text-[#737373] dark:text-[#94A3B8] mb-1">
              Pièce jointe facultative
            </label>
            <div className="flex items-center rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] px-3 py-2">
              <Paperclip className="h-4 w-4 text-[#737373] mr-2" />
              <input
                type="text"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Ex : facture_recu.pdf"
                className="w-full text-[0.875rem] text-[#000000] dark:text-[#FFFFFF] outline-none bg-transparent"
              />
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-[#F2F2F2] dark:bg-[#1E293B] p-3 text-[0.8125rem] text-[#737373] dark:text-[#CBD5E1]">
            <ShieldAlert className="h-4 w-4 text-[#FF7900] shrink-0 mt-0.5" />
            <span>{t.support.localNotice}</span>
          </div>

          <button
            type="submit"
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7900] py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E] transition-colors"
          >
            <Send className="h-4 w-4" />
            <span>{t.support.sendButton}</span>
          </button>
        </form>

        {tickets.length > 0 ? (
          <div className="pt-3 border-t border-[#D9D9D9] dark:border-[#1E293B] space-y-2">
            <h4 className="text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
              Demandes récentes enregistrées ({tickets.length})
            </h4>
            <div className="space-y-2">
              {tickets.map((tk) => (
                <div
                  key={tk.id}
                  className="rounded-lg border border-[#D9D9D9] dark:border-[#334155] p-3 text-[0.8125rem]"
                >
                  <div className="flex justify-between font-bold">
                    <span>{tk.subject}</span>
                    <span className="text-[#FF7900]">{tk.createdAt}</span>
                  </div>
                  <p className="text-[#737373] mt-1 line-clamp-1">{tk.description}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
};
