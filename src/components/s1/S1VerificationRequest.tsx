import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, FileCheck, ShieldCheck, Upload } from 'lucide-react';
import { S1VerificationDetails } from '../../data/sungaOneData';

interface S1VerificationRequestProps {
  details: S1VerificationDetails;
  feeFc: number;
  onSubmitRequest: (docName: string) => void;
}

export const S1VerificationRequest: React.FC<S1VerificationRequestProps> = ({
  details,
  feeFc,
  onSubmitRequest,
}) => {
  const [selectedDoc, setSelectedDoc] = useState('Pièce d’identité + Attestation professionnelle');
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitRequest(selectedDoc);
    setSubmittedMessage('Votre dossier a été transmis à l’équipe de conformité SUNGA (simulation locale).');
  };

  const isApproved = details.status === 'approved';
  const isPending = details.status === 'pending' || details.status === 'in_progress';

  return (
    <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9D9D9] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#000000] text-[#FF7900]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-[1.125rem] font-bold text-[#000000]">
              Vérification Professionnelle S1
            </h3>
            <p className="text-[0.8125rem] text-[#737373]">
              Attribution du label de confiance officiel SUNGA
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[0.8125rem] font-bold ${
            isApproved
              ? 'bg-[#10B981]/10 text-[#047857] border border-[#10B981]/30'
              : isPending
                ? 'bg-[#F59E0B]/10 text-[#B45309] border border-[#F59E0B]/30'
                : 'bg-[#F2F2F2] text-[#737373] border border-[#D9D9D9]'
          }`}
        >
          {isApproved ? <CheckCircle2 className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
          <span>
            {isApproved ? 'Dossier approuvé' : isPending ? 'En cours d’examen' : 'Non vérifié'}
          </span>
        </span>
      </div>

      {submittedMessage ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#FF7900] bg-[#FFF4EA] p-3 text-[0.875rem] text-[#000000]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7900]" />
          <span>{submittedMessage}</span>
        </div>
      ) : null}

      <div className="rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] p-4 space-y-3">
        <div className="flex items-center justify-between text-[0.875rem]">
          <span className="text-[#737373]">Frais de traitement du dossier</span>
          <span className="font-bold text-[#FF7900]">{feeFc.toLocaleString('fr-FR')} FC (Unique)</span>
        </div>
        <div className="flex items-center justify-between text-[0.875rem]">
          <span className="text-[#737373]">Dernière soumission</span>
          <span className="font-medium text-[#000000]">{details.submittedDate || 'Aucune soumission'}</span>
        </div>
        <div className="flex items-center justify-between text-[0.875rem]">
          <span className="text-[#737373]">Documents fournis</span>
          <span className="font-medium text-[#000000]">{details.documentLabel || 'Non renseigné'}</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="mb-1.5 block text-[0.875rem] font-bold text-[#000000]">
            Justificatif à soumettre (démonstration)
          </label>
          <select
            value={selectedDoc}
            onChange={(e) => setSelectedDoc(e.target.value)}
            className="w-full rounded-xl border border-[#D9D9D9] bg-[#FFFFFF] p-2.5 text-[0.9375rem] text-[#000000] focus:border-[#FF7900] focus:outline-none"
          >
            <option value="Pièce d’identité + Attestation professionnelle">
              Pièce d’identité + Attestation professionnelle
            </option>
            <option value="Passeport / Permis de conduire + Diplôme technique">
              Passeport / Permis de conduire + Diplôme technique
            </option>
            <option value="Registre de commerce (RCCM / Id. Nat) + Certificat">
              Registre de commerce (RCCM / Id. Nat) + Certificat
            </option>
          </select>
        </div>

        <button
          type="submit"
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#000000] py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF7900] transition-colors"
        >
          <Upload className="h-4 w-4" />
          <span>Soumettre la demande de vérification</span>
        </button>
      </form>

      <div className="flex items-start gap-2 rounded-xl border border-[#D9D9D9] bg-[#FFF4EA]/50 p-3 text-[0.8125rem] text-[#000000]">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7900]" />
        <span>
          <strong>Rappel d&apos;intégrité :</strong> Le paiement des frais de dossier couvre les frais administratifs d&apos;enquête et d&apos;authentification. Payer ne garantit jamais l&apos;obtention automatique du badge vérifié sans conformité totale du dossier.
        </span>
      </div>
    </div>
  );
};
