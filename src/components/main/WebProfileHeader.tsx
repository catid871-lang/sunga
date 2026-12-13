import React, { useState } from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import { UserProfileState } from '../../data/sungaMockData';
import { getSungaAvatarPublicUrl } from '../../services/supabaseClient';
import { maskPhoneNumber } from '../../utils/sungaLogic';

interface WebProfileHeaderProps {
  profile: UserProfileState;
}

export const WebProfileHeader: React.FC<WebProfileHeaderProps> = ({ profile }) => {
  const [imgError, setImgError] = useState(false);

  const initials = `${profile.firstName.trim().slice(0, 1)}${profile.lastName
    .trim()
    .slice(0, 1)}`.toUpperCase();

  const fullName = [profile.firstName, profile.middleName, profile.lastName]
    .filter((p) => p.trim().length > 0)
    .join(' ');

  const accountLabel =
    profile.accountType === 'provider' ? 'Compte Prestataire' : 'Compte Client';

  const avatarSrc =
    profile.avatarPublicUrl || getSungaAvatarPublicUrl(profile.avatarPath);

  const locationLabel = [profile.commune, profile.quartier]
    .filter((s) => s && s.trim().length > 0)
    .join(', ');

  return (
    <section className="mb-4 rounded-[22px] border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.06)]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-[1.5px] border-[#FF7900] bg-[#000000] text-[1.375rem] font-bold text-[#FFFFFF]">
            {avatarSrc && !imgError ? (
              <img
                src={avatarSrc}
                alt={`Photo de profil de ${fullName || 'SUNGA'}`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{initials || 'SG'}</span>
            )}
          </div>
          <div>
            <p className="text-[0.9375rem] font-bold uppercase tracking-wider text-[#FF7900]">
              {accountLabel}
            </p>
            <h1 className="text-[1.5rem] font-bold leading-tight text-[#000000] dark:text-[#FFFFFF]">
              {fullName || 'Utilisateur SUNGA'}
            </h1>
            <p className="mt-1 text-[0.9375rem] text-[#737373] dark:text-[#94A3B8]">
              Membre : {profile.joinedDemoDate}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-[#D9D9D9] dark:border-[#334155] pt-4 text-[0.9375rem] text-[#4D4D4D] dark:text-[#CBD5E1]">
        {profile.email ? (
          <span className="inline-flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
            <span>{profile.email}</span>
          </span>
        ) : null}
        {profile.phoneDigits ? (
          <span className="inline-flex items-center gap-2">
            <Phone className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
            <span>{maskPhoneNumber(profile.dialCode, profile.phoneDigits)}</span>
          </span>
        ) : null}
        <span className="inline-flex items-center gap-2">
          <MapPin className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
          <span>
            {locationLabel ? `${locationLabel} (Kinshasa)` : 'Kinshasa'}
          </span>
        </span>
      </div>
    </section>
  );
};
