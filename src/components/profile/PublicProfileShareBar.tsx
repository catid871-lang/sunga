import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, QrCode, Share2 } from 'lucide-react';
import { SupabaseChatClientLike } from '../../chat/supabaseChatAdapter';
import {
  fetchMyPublicShareLinkWithClient,
  shareOrCopyProfileLink,
} from '../../services/publicProfileShareService';
import { getSupabaseClient, isSupabaseConfigured } from '../../services/supabaseClient';

interface PublicProfileShareBarProps {
  currentUserId?: string | null;
  isVisitor?: boolean;
  displayName: string;
  onOpenMyQr?: () => void;
  compact?: boolean;
}

export const PublicProfileShareBar: React.FC<PublicProfileShareBarProps> = ({
  currentUserId,
  isVisitor = false,
  displayName,
  onOpenMyQr,
  compact = false,
}) => {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [profilePath, setProfilePath] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const client = isSupabaseConfigured()
      ? (getSupabaseClient() as unknown as SupabaseChatClientLike | null)
      : null;

    void fetchMyPublicShareLinkWithClient({
      client,
      currentUserId,
      isVisitor,
    }).then((res) => {
      if (!active) return;
      if (res.ok && res.url) {
        setShareUrl(res.url);
        setProfilePath(res.profilePath ?? null);
        setLoadError(null);
      } else {
        setShareUrl(null);
        setProfilePath(null);
        setLoadError(res.error || null);
      }
    });

    return () => {
      active = false;
    };
  }, [currentUserId, isVisitor]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      setFeedback(null);
      setCopied(false);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  if (!shareUrl && !onOpenMyQr) {
    return loadError ? (
      <p className="text-center text-[0.75rem] text-[#6E6E6E]">{loadError}</p>
    ) : null;
  }

  const handleCopy = async () => {
    if (!shareUrl) return;
    const res = await shareOrCopyProfileLink({
      url: shareUrl,
      displayName,
      preferCopyOnly: true,
    });
    if (res.ok) {
      setCopied(true);
      setFeedback(res.message);
    } else if (res.message) {
      setFeedback(res.message);
    }
  };

  const handleShare = async () => {
    if (!shareUrl) return;
    const res = await shareOrCopyProfileLink({
      url: shareUrl,
      displayName,
    });
    if (res.ok) {
      if (res.method === 'clipboard') setCopied(true);
      setFeedback(res.message);
    } else if (res.message) {
      setFeedback(res.message);
    }
  };

  const handleOpenPublicProfile = () => {
    if (!profilePath || typeof window === 'undefined') return;
    window.history.pushState({}, '', profilePath);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div
      className={`w-full font-['Manrope',sans-serif] ${
        compact ? 'mt-4 max-w-md' : 'mt-2'
      }`}
    >
      {shareUrl ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 rounded-xl border border-[#ECECE9] bg-[#FAFAFA] px-3 py-2 text-left dark:border-[#2C2C2A] dark:bg-[#1E1E1D]">
            <span className="min-w-0 flex-1 truncate font-mono text-[0.75rem] text-[#151515] dark:text-[#E5E5E5]">
              {shareUrl}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#DCDCD8] bg-[#FFFFFF] px-3 py-1 text-[0.75rem] font-bold text-[#151515] transition-colors hover:border-[#FF7A00] dark:border-[#3A3A36] dark:bg-[#151515] dark:text-[#FFFFFF]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Copié' : 'Copier le lien'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00]"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>Partager mon profil</span>
            </button>

            {profilePath ? (
              <button
                type="button"
                onClick={handleOpenPublicProfile}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#E5E5E5] bg-[#FFFFFF] px-4 py-2 text-[0.8125rem] font-semibold text-[#151515] transition-colors hover:border-[#FF7A00] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
              >
                <ExternalLink className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Ouvrir</span>
              </button>
            ) : null}

            {onOpenMyQr ? (
              <button
                type="button"
                onClick={onOpenMyQr}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#E5E5E5] bg-[#FFFFFF] px-4 py-2 text-[0.8125rem] font-semibold text-[#151515] transition-colors hover:border-[#FF7A00] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
              >
                <QrCode className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Mon QR code</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className="mt-2 text-center text-[0.75rem] font-semibold text-[#FF7A00]"
        >
          {feedback}
        </p>
      ) : null}
    </div>
  );
};
