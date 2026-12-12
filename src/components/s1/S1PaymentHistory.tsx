import React from 'react';
import { FileText, ShieldAlert } from 'lucide-react';
import { S1TransactionItem } from '../../data/sungaOneData';

interface S1PaymentHistoryProps {
  transactions: readonly S1TransactionItem[];
}

export const S1PaymentHistory: React.FC<S1PaymentHistoryProps> = ({ transactions }) => {
  return (
    <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#D9D9D9] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#000000] text-[#FF7900]">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-[1.125rem] font-bold text-[#000000]">Mes paiements S1</h3>
            <p className="text-[0.8125rem] text-[#737373]">
              Historique des transactions et règlements de démonstration
            </p>
          </div>
        </div>
        <span className="rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] px-3 py-1.5 text-[0.8125rem] font-bold text-[#000000]">
          {transactions.length} opération{transactions.length > 1 ? 's' : ''}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[500px] text-left text-[0.875rem]">
          <thead>
            <tr className="border-b border-[#D9D9D9] text-[#737373]">
              <th className="pb-2.5 font-bold">Référence</th>
              <th className="pb-2.5 font-bold">Service concerné</th>
              <th className="pb-2.5 font-bold">Montant</th>
              <th className="pb-2.5 font-bold">Date</th>
              <th className="pb-2.5 font-bold">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D9D9D9]">
            {transactions.map((tx) => (
              <tr key={tx.id} className="transition-colors hover:bg-[#F2F2F2]/50">
                <td className="py-3 font-mono text-[0.8125rem] font-bold text-[#000000]">
                  {tx.reference}
                </td>
                <td className="py-3 font-medium text-[#000000]">{tx.serviceName}</td>
                <td className="py-3 font-bold text-[#FF7900]">
                  {tx.amountFc.toLocaleString('fr-FR')} FC
                </td>
                <td className="py-3 text-[#737373]">{tx.dateLabel}</td>
                <td className="py-3">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[0.75rem] font-bold ${
                      tx.status === 'successful'
                        ? 'bg-[#10B981]/10 text-[#047857]'
                        : tx.status === 'pending'
                          ? 'bg-[#F59E0B]/10 text-[#B45309]'
                          : 'bg-[#EF4444]/10 text-[#B91C1C]'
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

      <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#F2F2F2] p-3 text-[0.75rem] text-[#737373]">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[#FF7900]" />
        <span>
          Avertissement : SUNGA ne conserve aucun fonds financier. Toutes les opérations sont des références de simulation locale en attendant l&apos;intégration des passerelles bancaires et Mobile Money partenaires.
        </span>
      </div>
    </div>
  );
};
