import React from 'react';
import { MapPin, Phone } from 'lucide-react';
import { UserProfileState } from '../../data/sungaMockData';
import { maskPhoneNumber } from '../../utils/sungaLogic';

interface WebProfileHeaderProps {
  profile: UserProfileState;
}

export const WebProfileHeader: React.FC<WebProfileHeaderProps> = ({ profile }) => {
  const initials = `${profile.firstName.trim().slice(0, 1)}${profile.lastName
    .trim()
    .slice(0, 1)}`.toUpperCase();

  const fullName = [profile.firstName, profile.middleName, profile.lastName]
    .filter((p) => p.trim().length > 0)
    .join(' ');

  const accountLabel =
    profile.accountType === 'provider' ? 'Compte Prestataire' : 'Compte Client';

  return (
    <section className="mb-4 rounded-[22px] border border-[#343B5C] bg-[#05091F]/85 p-5 backdrop-blur-xl shadow-[0_10px_28px_rgba(8,127,245,0.16)]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#087FF5]/60 bg-[#1426A8] text-[22px] font-bold text-[#F5F7FF] shadow-[0_0_20px_rgba(8,127,245,0.3)]">
            {initials || 'SG'}
          </div>
          <div>
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#087FF5]">
              {accountLabel}
            </p>
            <h1 className="text-[22px] font-bold leading-tight text-[#F5F7FF]">
              {fullName || 'Utilisateur SUNGA'}
            </h1>
            <p className="mt-0.5 text-[12.5px] text-[#F5F7FF]/60">
              Membre : {profile.joinedDemoDate}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#343B5C]/65 pt-3.5 text-[13px] text-[#F5F7FF]/80">
        <span className="inline-flex items-center gap-1.5">
          <Phone className="h-4 w-4 text-[#087FF5]" aria-hidden="true" />
          {maskPhoneNumber(profile.dialCode, profile.phoneDigits)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-4 w-4 text-[#087FF5]" aria-hidden="true" />
          {profile.commune}, {profile.quartier} (Kinshasa)
        </span>
      </div>
    </section>
  );
};
