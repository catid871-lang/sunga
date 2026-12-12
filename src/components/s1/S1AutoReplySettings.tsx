import React, { useState } from 'react';
import { CheckCircle2, Clock, MessageSquare, Save } from 'lucide-react';
import { S1AutoReplyDetails } from '../../data/sungaOneData';

interface S1AutoReplySettingsProps {
  initialSettings: S1AutoReplyDetails;
  onSave: (settings: S1AutoReplyDetails) => void;
}

export const S1AutoReplySettings: React.FC<S1AutoReplySettingsProps> = ({
  initialSettings,
  onSave,
}) => {
  const [settings, setSettings] = useState<S1AutoReplyDetails>(initialSettings);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(settings);
    setSavedBanner('Réponse automatique enregistrée avec succès.');
    setTimeout(() => setSavedBanner(null), 3000);
  };

  return (
    <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9D9D9] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#000000] text-[#FF7900]">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-[1.125rem] font-bold text-[#000000]">
              Réponse Automatique (Absence)
            </h3>
            <p className="text-[0.8125rem] text-[#737373]">
              Messagerie intelligente pendant vos chantiers ou repos
            </p>
          </div>
        </div>

        <label className="relative inline-flex cursor-pointer items-center">
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => setSettings((p) => ({ ...p, enabled: e.target.checked }))}
            className="peer sr-only"
          />
          <div className="peer h-6 w-11 rounded-full bg-[#D9D9D9] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-[#FFFFFF] after:transition-all after:content-[''] peer-checked:bg-[#FF7900] peer-checked:after:translate-x-full" />
        </label>
      </div>

      {savedBanner ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#FF7900] bg-[#FFF4EA] p-3 text-[0.875rem] text-[#000000]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7900]" />
          <span>{savedBanner}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1.5 block text-[0.875rem] font-bold text-[#000000]">
            Message personnalisé envoyé aux clients
          </label>
          <textarea
            rows={3}
            value={settings.message}
            onChange={(e) => setSettings((p) => ({ ...p, message: e.target.value }))}
            className="w-full rounded-xl border border-[#D9D9D9] bg-[#FFFFFF] p-3 text-[0.9375rem] text-[#000000] focus:border-[#FF7900] focus:outline-none"
            placeholder="Ex: Bonjour ! Je suis actuellement en intervention sur un chantier..."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[0.8125rem] font-medium text-[#737373]">
              Heure de début d&apos;indisponibilité
            </label>
            <div className="flex items-center rounded-xl border border-[#D9D9D9] bg-[#FFFFFF] px-3 py-2">
              <Clock className="mr-2 h-4 w-4 text-[#737373]" />
              <input
                type="text"
                value={settings.startTime}
                onChange={(e) => setSettings((p) => ({ ...p, startTime: e.target.value }))}
                className="w-full text-[0.9375rem] text-[#000000] outline-none"
                placeholder="18:00"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[0.8125rem] font-medium text-[#737373]">
              Heure de fin d&apos;indisponibilité
            </label>
            <div className="flex items-center rounded-xl border border-[#D9D9D9] bg-[#FFFFFF] px-3 py-2">
              <Clock className="mr-2 h-4 w-4 text-[#737373]" />
              <input
                type="text"
                value={settings.endTime}
                onChange={(e) => setSettings((p) => ({ ...p, endTime: e.target.value }))}
                className="w-full text-[0.9375rem] text-[#000000] outline-none"
                placeholder="07:30"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7900] py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E] transition-colors"
        >
          <Save className="h-4 w-4" />
          <span>Enregistrer les paramètres S1</span>
        </button>
      </form>
    </div>
  );
};
