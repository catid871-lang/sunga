import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  Paperclip,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import {
  loadSavedProblemReports,
  ProblemCategory,
  ProblemReportItem,
  saveProblemReport,
} from '../../utils/settingsPreferences';

const PROBLEM_CATEGORIES: { id: ProblemCategory; label: string }[] = [
  { id: 'bug_technique', label: 'Bug technique ou affichage' },
  { id: 'probleme_connexion', label: 'Problème de connexion / compte' },
  { id: 'probleme_messagerie', label: 'Problème de messagerie / Chat' },
  { id: 'probleme_prestataire', label: 'Problème avec un prestataire' },
  { id: 'probleme_paiement', label: 'Problème de paiement ou facturation' },
  { id: 'probleme_securite', label: 'Problème de sécurité ou fraude' },
  { id: 'autre', label: 'Autre réclamation' },
];

export const ReportProblemSettings: React.FC = () => {
  const { t } = useSungaI18n();
  const [category, setCategory] = useState<ProblemCategory>('bug_technique');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [replyEmail, setReplyEmail] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [reportsHistory, setReportsHistory] = useState<readonly ProblemReportItem[]>([]);

  useEffect(() => {
    loadSavedProblemReports().then(setReportsHistory);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setErrorMsg('Veuillez renseigner un titre d’au moins 3 caractères.');
      return;
    }
    if (description.trim().length < 10) {
      setErrorMsg('Veuillez détailler le problème (au moins 10 caractères).');
      return;
    }

    setErrorMsg(null);

    const categoryObj = PROBLEM_CATEGORIES.find((c) => c.id === category);
    const newReport: ProblemReportItem = {
      id: `report-${Date.now()}`,
      category,
      categoryLabel: categoryObj?.label || 'Autre',
      title: title.trim(),
      description: description.trim(),
      attachmentName: attachmentName.trim() || undefined,
      replyEmail: replyEmail.trim() || undefined,
      createdAt: new Date().toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      status: 'local_recorded',
    };

    await saveProblemReport(newReport);
    setReportsHistory((prev) => [newReport, ...prev]);
    setTitle('');
    setDescription('');
    setAttachmentName('');
    setReplyEmail('');
    setShowPreview(false);
    setSuccessBanner(t.report.successNotice);
    setTimeout(() => setSuccessBanner(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Avertissement honnête de démonstration locale */}
      <div className="flex items-start gap-3 rounded-2xl border-[1.5px] border-[#FF7900] bg-[#FFF4EA] dark:bg-[#FF7900]/15 p-4 text-[#000000] dark:text-[#FFFFFF]">
        <ShieldAlert className="h-5 w-5 text-[#FF7900] shrink-0 mt-0.5" />
        <p className="text-[0.875rem] leading-relaxed">
          {t.report.localDisclaimer}
        </p>
      </div>

      {successBanner ? (
        <div className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-[#10B981] bg-[#10B981]/10 p-3.5 text-[0.9375rem] font-bold text-[#047857] dark:text-[#34D399]">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{successBanner}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#EF4444] bg-[#EF4444]/10 p-3 text-[0.875rem] font-bold text-[#B91C1C] dark:text-[#F87171]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {/* Formulaire de signalement */}
      <form onSubmit={handleSubmit} className="rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 shadow-sm space-y-4">
        <div>
          <label className="block text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF] mb-1.5">
            {t.report.typeLabel}
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ProblemCategory)}
            className="w-full rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] p-3 text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] focus:border-[#FF7900] focus:outline-none"
          >
            {PROBLEM_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF] mb-1.5">
            {t.report.titleInputLabel}
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex : Impossible d'envoyer un message au technicien"
            className="w-full rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] p-3 text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] focus:border-[#FF7900] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF] mb-1.5">
            {t.report.descInputLabel}
          </label>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Décrivez avec précision ce qui s'est produit, l'écran concerné, le nom du prestataire ou l'heure..."
            className="w-full rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] p-3 text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] focus:border-[#FF7900] focus:outline-none leading-relaxed"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[0.8125rem] font-medium text-[#737373] dark:text-[#94A3B8] mb-1">
              {t.report.attachmentLabel}
            </label>
            <div className="flex items-center rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] px-3 py-2.5">
              <Paperclip className="h-4 w-4 text-[#737373] mr-2 shrink-0" />
              <input
                type="text"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Ex : capture_erreur.jpg"
                className="w-full text-[0.875rem] text-[#000000] dark:text-[#FFFFFF] outline-none bg-transparent"
              />
            </div>
          </div>

          <div>
            <label className="block text-[0.8125rem] font-medium text-[#737373] dark:text-[#94A3B8] mb-1">
              {t.report.replyEmailLabel}
            </label>
            <input
              type="text"
              value={replyEmail}
              onChange={(e) => setReplyEmail(e.target.value)}
              placeholder="Ex : nom@exemple.cd ou +243..."
              className="w-full rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] px-3 py-2.5 text-[0.875rem] text-[#000000] dark:text-[#FFFFFF] outline-none focus:border-[#FF7900]"
            />
          </div>
        </div>

        {/* Aperçu avant soumission */}
        {showPreview ? (
          <div className="rounded-xl border border-[#FF7900]/40 bg-[#F2F2F2] dark:bg-[#1E293B] p-4 space-y-2">
            <p className="text-[0.75rem] font-bold uppercase tracking-wider text-[#FF7900]">
              {t.report.previewTitle}
            </p>
            <p className="font-bold text-[#000000] dark:text-[#FFFFFF]">
              [{PROBLEM_CATEGORIES.find((c) => c.id === category)?.label}] {title || '(Sans titre)'}
            </p>
            <p className="text-[0.875rem] text-[#4D4D4D] dark:text-[#CBD5E1] whitespace-pre-wrap">
              {description || '(Aucune description)'}
            </p>
            {attachmentName ? (
              <p className="text-[0.75rem] text-[#737373]">Pièce : {attachmentName}</p>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="flex-1 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] py-3 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900]"
          >
            <Eye className="h-4 w-4" />
            <span>{showPreview ? 'Masquer l’aperçu' : 'Prévisualiser le signalement'}</span>
          </button>

          <button
            type="submit"
            className="flex-1 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7900] py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E] transition-colors"
          >
            <Send className="h-4 w-4" />
            <span>{t.report.submitButton}</span>
          </button>
        </div>
      </form>

      {/* Historique local des signalements */}
      {reportsHistory.length > 0 ? (
        <section className="space-y-3">
          <h3 className="font-bold text-[1.0625rem] text-[#000000] dark:text-[#FFFFFF]">
            Vos signalements enregistrés localement ({reportsHistory.length})
          </h3>
          <div className="space-y-2.5">
            {reportsHistory.map((rep) => (
              <div
                key={rep.id}
                className="rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-[#FF7900]/10 text-[#FF7900] px-2 py-0.5 text-[0.75rem] font-bold">
                    {rep.categoryLabel}
                  </span>
                  <span className="text-[0.75rem] text-[#737373]">{rep.createdAt}</span>
                </div>
                <h4 className="font-bold text-[#000000] dark:text-[#FFFFFF] text-[0.9375rem]">
                  {rep.title}
                </h4>
                <p className="text-[0.875rem] text-[#4D4D4D] dark:text-[#CBD5E1] line-clamp-2">
                  {rep.description}
                </p>
                <p className="text-[0.6875rem] text-[#737373] italic">
                  Statut : Brouillon local non transmis (attente de déploiement serveur)
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
};
