import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, X } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import {
  loadSavedProblemReports,
  ProblemCategory,
  ProblemReportItem,
  saveProblemReport,
} from '../../utils/settingsPreferences';

const PROBLEM_CATEGORIES: ReadonlyArray<{
  id: ProblemCategory;
  chipLabel: string;
  fullLabel: string;
}> = [
  { id: 'bug_technique', chipLabel: 'Bug', fullLabel: 'Bug technique ou affichage' },
  {
    id: 'probleme_connexion',
    chipLabel: 'Connexion',
    fullLabel: 'Problème de connexion / compte',
  },
  {
    id: 'probleme_messagerie',
    chipLabel: 'Messagerie',
    fullLabel: 'Problème de messagerie / Chat',
  },
  {
    id: 'probleme_prestataire',
    chipLabel: 'Prestataire',
    fullLabel: 'Problème avec un prestataire',
  },
  {
    id: 'probleme_paiement',
    chipLabel: 'Paiement',
    fullLabel: 'Problème de paiement ou facturation',
  },
  {
    id: 'probleme_securite',
    chipLabel: 'Sécurité',
    fullLabel: 'Problème de sécurité ou fraude',
  },
  { id: 'autre', chipLabel: 'Autre', fullLabel: 'Autre réclamation' },
];

interface ReportProblemSettingsProps {
  onBack?: () => void;
}

export const ReportProblemSettings: React.FC<ReportProblemSettingsProps> = ({ onBack }) => {
  const { t, formatDate } = useSungaI18n();
  const [category, setCategory] = useState<ProblemCategory>('bug_technique');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [replyEmail, setReplyEmail] = useState('');
  const [showAttachmentField, setShowAttachmentField] = useState(false);
  const [showContactField, setShowContactField] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedReport, setSelectedReport] = useState<ProblemReportItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reportsHistory, setReportsHistory] = useState<readonly ProblemReportItem[]>([]);

  const categories = useMemo(
    () => [
      { id: 'bug_technique' as ProblemCategory, chipLabel: t.ui.reportCatBug, fullLabel: t.ui.reportCatBug },
      { id: 'probleme_connexion' as ProblemCategory, chipLabel: t.ui.reportCatConnection, fullLabel: t.ui.reportCatConnection },
      { id: 'probleme_messagerie' as ProblemCategory, chipLabel: t.ui.reportCatChat, fullLabel: t.ui.reportCatChat },
      { id: 'probleme_prestataire' as ProblemCategory, chipLabel: t.ui.reportCatProvider, fullLabel: t.ui.reportCatProvider },
      { id: 'probleme_paiement' as ProblemCategory, chipLabel: t.ui.reportCatPayment, fullLabel: t.ui.reportCatPayment },
      { id: 'probleme_securite' as ProblemCategory, chipLabel: t.ui.reportCatSecurity, fullLabel: t.ui.reportCatSecurity },
      { id: 'autre' as ProblemCategory, chipLabel: t.ui.reportCatOther, fullLabel: t.ui.reportCatOther },
    ],
    [t],
  );

  useEffect(() => {
    loadSavedProblemReports().then(setReportsHistory);
  }, []);

  const selectedCategoryObj =
    categories.find((c) => c.id === category) ?? categories[0];

  const handleOpenPreview = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setErrorMsg(t.ui.reportTitleMinError);
      return;
    }
    if (description.trim().length < 10) {
      setErrorMsg(t.ui.reportDescMinError);
      return;
    }
    setErrorMsg(null);
    setShowPreview(true);
  };

  const handleConfirmSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const newReport: ProblemReportItem = {
        id: `report-${Date.now()}`,
        category,
        categoryLabel: selectedCategoryObj.fullLabel,
        title: title.trim(),
        description: description.trim(),
        attachmentName: attachmentName.trim() || undefined,
        replyEmail: replyEmail.trim() || undefined,
        createdAt: formatDate(new Date(), {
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
      setShowAttachmentField(false);
      setShowContactField(false);
      setShowPreview(false);
      setSuccessMsg(t.report.successNotice);
      window.setTimeout(() => setSuccessMsg(null), 3500);
    } finally {
      setIsSaving(false);
    }
  };

  // Page Historique dédiée
  if (showHistory) {
    return (
      <div className="mx-auto max-w-4xl pb-24 font-['Manrope',sans-serif]">
        <header className="flex items-center gap-1.5 pb-4">
          <button
            type="button"
            onClick={() => {
              setSelectedReport(null);
              setShowHistory(false);
            }}
            aria-label={t.common.back}
            className="-ms-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent text-[#151515] active:opacity-60 dark:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </button>
          <h1 className="text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF]">
            {t.ui.reportHistory}
          </h1>
        </header>

        {reportsHistory.length === 0 ? (
          <p className="py-16 text-center text-[15px] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
            {t.ui.reportEmptyHistory}
          </p>
        ) : (
          <div className="-mx-4">
            {reportsHistory.map((rep, index) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelectedReport(rep)}
                className="relative flex w-full cursor-pointer items-start justify-between gap-3 bg-transparent px-4 py-4 text-start transition-colors hover:bg-[#FAFAFA] active:bg-[#F0F0F0] dark:hover:bg-[#1C1C1C] dark:active:bg-[#242424]"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                    {rep.title}
                  </p>
                  <p className="mt-1 text-[13px] text-[#6E6E6E] dark:text-[#A3A3A3]">
                    {rep.createdAt}
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap pt-0.5 text-[12px] font-medium text-[#7A7A7A] dark:text-[#A3A3A3]">
                  {t.ui.notSent}
                </span>

                {index < reportsHistory.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 inset-x-4 h-px bg-[#ECECEC] dark:bg-[#2A2A2A]"
                  />
                ) : null}
              </button>
            ))}
          </div>
        )}

        {/* Détail d'un signalement enregistré */}
        {selectedReport ? (
          <div
            className="fixed inset-0 z-[55] flex items-end justify-center bg-[#151515]/50 p-0 sm:items-center sm:p-4"
            onClick={() => setSelectedReport(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={selectedReport.title}
              className="w-full max-w-md rounded-t-3xl bg-[#FFFFFF] p-5 font-['Manrope',sans-serif] text-[#151515] dark:bg-[#1C1C1C] dark:text-[#FFFFFF] sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-[#FF7A00]">
                    {selectedReport.categoryLabel}
                  </p>
                  <h2 className="mt-1 text-[17px] font-bold leading-snug text-[#151515] dark:text-[#FFFFFF]">
                    {selectedReport.title}
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#6E6E6E] dark:text-[#A3A3A3]">
                    {selectedReport.createdAt} · {t.ui.notSent}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedReport(null)}
                  aria-label={t.common.close}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F7] text-[#151515] dark:bg-[#2A2A2A] dark:text-[#FFFFFF]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-4 whitespace-pre-wrap text-[14px] leading-relaxed text-[#333333] dark:text-[#E5E5E5]">
                {selectedReport.description}
              </p>

              {selectedReport.attachmentName || selectedReport.replyEmail ? (
                <div className="mt-4 space-y-1.5 border-t border-[#ECECEC] pt-3 text-[13px] text-[#6E6E6E] dark:border-[#2A2A2A] dark:text-[#A3A3A3]">
                  {selectedReport.attachmentName ? (
                    <p>{t.ui.reportFileRefLabel}: {selectedReport.attachmentName}</p>
                  ) : null}
                  {selectedReport.replyEmail ? (
                    <p>{t.ui.reportContactLabel}: {selectedReport.replyEmail}</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // Page principale Signaler un problème
  return (
    <div className="mx-auto max-w-4xl pb-44 font-['Manrope',sans-serif]">
      {/* En-tête épuré : flèche retour seule, titre à gauche, lien Historique (N) à droite */}
      <header className="flex items-center justify-between gap-2 pb-5">
        <div className="flex min-w-0 items-center gap-1">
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
          <h1 className="truncate text-[17px] font-extrabold leading-tight tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.25rem]">
            {t.report.title}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowHistory(true)}
          className="shrink-0 cursor-pointer whitespace-nowrap bg-transparent py-2 text-[13px] font-semibold text-[#FF7A00] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
        >
          {t.ui.reportHistory} ({reportsHistory.length})
        </button>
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

      <form id="sunga-report-form" onSubmit={handleOpenPreview} className="space-y-5">
        {/* Type : puces à choisir */}
        <div>
          <span className="mb-2.5 block text-[14px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            {t.report.typeLabel}
          </span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t.report.typeLabel}>
            {categories.map((cat) => {
              const isSelected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setCategory(cat.id)}
                  className={`min-h-[38px] cursor-pointer rounded-full px-4 text-[13px] font-semibold transition-colors ${
                    isSelected
                      ? 'bg-[#FF7A00] text-[#FFFFFF]'
                      : 'bg-[#F5F5F7] text-[#333333] hover:bg-[#ECECEF] dark:bg-[#222224] dark:text-[#D4D4D8] dark:hover:bg-[#2C2C2E]'
                  }`}
                >
                  {cat.chipLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Titre */}
        <div>
          <label
            htmlFor="report-title-input"
            className="mb-2 block text-[14px] font-semibold text-[#151515] dark:text-[#FFFFFF]"
          >
            {t.report.titleInputLabel}
          </label>
          <input
            id="report-title-input"
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={t.ui.reportTitlePlaceholder}
            className="w-full rounded-2xl border-2 border-transparent bg-[#F5F5F7] px-4 py-3.5 text-[15px] text-[#151515] placeholder:text-[#8E8E93] transition-colors focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:bg-[#1E1E1F] dark:text-[#FFFFFF] dark:placeholder:text-[#71717A] dark:focus:bg-[#181819]"
          />
        </div>

        {/* Description */}
        <div>
          <label
            htmlFor="report-desc-input"
            className="mb-2 block text-[14px] font-semibold text-[#151515] dark:text-[#FFFFFF]"
          >
            {t.report.descInputLabel}
          </label>
          <textarea
            id="report-desc-input"
            rows={4}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={t.ui.reportDescPlaceholder}
            className="w-full resize-none rounded-2xl border-2 border-transparent bg-[#F5F5F7] px-4 py-3.5 text-[15px] leading-relaxed text-[#151515] placeholder:text-[#8E8E93] transition-colors focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:bg-[#1E1E1F] dark:text-[#FFFFFF] dark:placeholder:text-[#71717A] dark:focus:bg-[#181819]"
          />
        </div>

        {/* Champs facultatifs : liens discrets qui ouvrent le champ au toucher */}
        <div className="space-y-4 pt-1">
          {showAttachmentField ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  htmlFor="report-attachment-input"
                  className="text-[13px] font-semibold text-[#4A4A4A] dark:text-[#B5B5B5]"
                >
                  {t.ui.reportFileRefLabel}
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
                id="report-attachment-input"
                type="text"
                autoFocus
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="screenshot.jpg"
                className="w-full rounded-2xl border-2 border-transparent bg-[#F5F5F7] px-4 py-3 text-[15px] text-[#151515] placeholder:text-[#8E8E93] transition-colors focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:bg-[#1E1E1F] dark:text-[#FFFFFF] dark:placeholder:text-[#71717A] dark:focus:bg-[#181819]"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAttachmentField(true)}
              className="block cursor-pointer text-[14px] font-medium text-[#6E6E6E] transition-colors hover:text-[#FF7A00] dark:text-[#A3A3A3] dark:hover:text-[#FF9E44]"
            >
              {t.ui.reportAddFileRef}
            </button>
          )}

          {showContactField ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  htmlFor="report-contact-input"
                  className="text-[13px] font-semibold text-[#4A4A4A] dark:text-[#B5B5B5]"
                >
                  {t.ui.reportContactLabel}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setReplyEmail('');
                    setShowContactField(false);
                  }}
                  className="cursor-pointer text-[12px] font-medium text-[#7A7A7A] hover:text-[#151515] dark:hover:text-[#FFFFFF]"
                >
                  {t.ui.remove}
                </button>
              </div>
              <input
                id="report-contact-input"
                type="text"
                autoFocus
                value={replyEmail}
                onChange={(e) => setReplyEmail(e.target.value)}
                placeholder="name@example.cd / +243..."
                className="w-full rounded-2xl border-2 border-transparent bg-[#F5F5F7] px-4 py-3 text-[15px] text-[#151515] placeholder:text-[#8E8E93] transition-colors focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:bg-[#1E1E1F] dark:text-[#FFFFFF] dark:placeholder:text-[#71717A] dark:focus:bg-[#181819]"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowContactField(true)}
              className="block cursor-pointer text-[14px] font-medium text-[#6E6E6E] transition-colors hover:text-[#FF7A00] dark:text-[#A3A3A3] dark:hover:text-[#FF9E44]"
            >
              {t.ui.reportAddContact}
            </button>
          )}
        </div>
      </form>

      {/* Bouton principal unique fixé au-dessus de la navigation */}
      <div className="fixed inset-x-0 bottom-[calc(4.4rem+env(safe-area-inset-bottom))] z-30 bg-[#FFFFFF]/95 px-4 pt-2 pb-2.5 font-['Figtree',sans-serif] backdrop-blur-sm dark:bg-[#141110]/95">
        <div className="mx-auto max-w-[480px]">
          <p className="mb-2 text-center text-[12px] text-[#766c64] dark:text-[#a89e95]">
            {t.ui.savedLocallyNotice}
          </p>
          <button
            type="submit"
            form="sunga-report-form"
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#f5780a] px-4 text-[15px] font-extrabold text-[#171514] transition-opacity hover:opacity-95 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5780a]"
          >
            {t.common.save}
          </button>
        </div>
      </div>

      {/* Aperçu avant confirmation d'enregistrement */}
      {showPreview ? (
        <div
          className="fixed inset-0 z-[55] flex items-end justify-center bg-[#151515]/50 p-0 sm:items-center sm:p-4"
          onClick={() => setShowPreview(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.report.previewTitle}
            className="w-full max-w-md rounded-t-3xl bg-[#FFFFFF] p-5 font-['Manrope',sans-serif] text-[#151515] dark:bg-[#1C1C1C] dark:text-[#FFFFFF] sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold text-[#151515] dark:text-[#FFFFFF]">
                {t.ui.reportVerifyTitle}
              </h2>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                aria-label={t.common.close}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F7] text-[#151515] dark:bg-[#2A2A2A] dark:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-[14px]">
              <p className="font-semibold text-[#FF7A00]">{selectedCategoryObj.fullLabel}</p>
              <p className="text-[16px] font-bold leading-snug text-[#151515] dark:text-[#FFFFFF]">
                {title.trim()}
              </p>
              <p className="whitespace-pre-wrap leading-relaxed text-[#444444] dark:text-[#D4D4D8]">
                {description.trim()}
              </p>
              {attachmentName.trim() ? (
                <p className="pt-1 text-[13px] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {t.ui.reportFileRefLabel}: {attachmentName.trim()}
                </p>
              ) : null}
              {replyEmail.trim() ? (
                <p className="text-[13px] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {t.ui.reportContactLabel}: {replyEmail.trim()}
                </p>
              ) : null}
            </div>

            <p className="mt-4 text-[12px] text-[#7A7A7A] dark:text-[#9A9A9A]">
              {t.ui.savedLocallyNotice}
            </p>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="min-h-[46px] flex-1 cursor-pointer rounded-2xl bg-[#F5F5F7] px-4 text-[14px] font-semibold text-[#151515] transition-colors hover:bg-[#EAEAEF] dark:bg-[#2A2A2A] dark:text-[#FFFFFF]"
              >
                {t.common.edit}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleConfirmSave()}
                className="min-h-[46px] flex-1 cursor-pointer rounded-2xl bg-[#FF7A00] px-4 text-[14px] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E56D00] disabled:opacity-60"
              >
                {t.common.confirm}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
