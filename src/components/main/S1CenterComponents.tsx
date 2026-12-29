import React, { useEffect, useRef, useState } from 'react';
import { UserProfileState } from '../../data/sungaMockData';
import { getActiveSupabaseSession, getSupabaseUrl } from '../../services/supabaseClient';
import { X } from 'lucide-react';
import { SUNGA_ONE_ICON_SRC, SungaOneBrand } from '../SungaOneBrand';

export type S1FintechSpaceId = 'apercu' | 'paiements' | 'commandes' | 'services' | 'plus';
export type S1FintechSubView =
  | 'apercu_home'
  | 'payments_hub'
  | 'orders_list'
  | 'services_list'
  | 'offer_detail'
  | 'create_order'
  | 'payment_pay'
  | 'plus_menu'
  | 'one_product_mgr'
  | 'one_verified_mgr'
  | 'one_zralala_mgr'
  | 'absence_mgr';

export type S1ScreenId = S1FintechSubView;

interface S1CenterScreenProps {
  profile: UserProfileState;
  onClose: () => void;
  onUpdateProfile?: (next: UserProfileState) => void;
  initialScreen?: S1FintechSubView;
}

export const WebS1CenterScreen: React.FC<S1CenterScreenProps> = ({
  onClose,
}) => {
  const [htmlContent, setHtmlContent] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    async function loadHtml() {
      try {
        const res = await fetch('/assets/aistudio/sunga-one_latest.html');
        let text = await res.text();

        const officialIconUrl = `${window.location.origin}${SUNGA_ONE_ICON_SRC}`;
        text = text.replace(
          /<img alt="" width="40" src="[^"]+">/,
          `<span style="display:inline-flex;width:44px;height:44px;border-radius:22%;overflow:hidden;background:#000;box-shadow:0 0 0 1px rgba(255,255,255,0.28);flex-shrink:0"><img alt="SUNGA ONE" src="${officialIconUrl}" style="width:100%;height:100%;object-fit:cover;transform:scale(1.06);display:block"></span>`,
        );

        const supabaseUrl = getSupabaseUrl();
        const apiEndpoint = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/sunga-pay`;

        const injection = `
          <script>
            window.SUNGA_ONE = {
              api: '${apiEndpoint}',
              token: async () => {
                try {
                  if (window.parent && typeof window.parent.__SUNGA_GET_TOKEN === 'function') {
                    return await window.parent.__SUNGA_GET_TOKEN();
                  }
                  if (typeof window.__SUNGA_GET_TOKEN === 'function') {
                    return await window.__SUNGA_GET_TOKEN();
                  }
                  return '';
                } catch (e) {
                  return '';
                }
              }
            };
            window.addEventListener('sungaone:close', () => {
              try {
                window.parent.postMessage('close-sunga-one', '*');
              } catch (e) {}
            });
            window.addEventListener('keydown', (e) => {
              if (e.key === 'Escape') {
                try {
                  window.parent.postMessage('close-sunga-one', '*');
                } catch (e) {}
              }
            });
          </script>
        `;

        text = text.replace('</head>', `${injection}</head>`);
        setHtmlContent(text);
      } catch (err) {
        console.error('Failed to load SUNGA ONE template:', err);
      } finally {
        setLoading(false);
      }
    }
    void loadHtml();
  }, []);

  useEffect(() => {
    (window as unknown as { __SUNGA_GET_TOKEN?: () => Promise<string> }).__SUNGA_GET_TOKEN = async () => {
      try {
        const session = await getActiveSupabaseSession();
        return session?.access_token || '';
      } catch {
        return '';
      }
    };
    return () => {
      delete (window as unknown as { __SUNGA_GET_TOKEN?: () => Promise<string> }).__SUNGA_GET_TOKEN;
    };
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data === 'close-sunga-one') {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('message', handleMessage);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex h-full w-full flex-col bg-[#171514] overflow-hidden">
      {/* Discreet close button for desktop or fallback */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer SUNGA ONE"
        className="absolute top-3 right-3 z-50 flex h-8 w-8 items-center justify-center rounded-full bg-neutral-900/80 text-white/70 hover:bg-neutral-800 hover:text-white transition-all cursor-pointer shadow-md backdrop-blur-sm border border-white/10"
      >
        <X className="h-4 w-4" />
      </button>

      {loading ? (
        <div className="flex flex-1 items-center justify-center bg-[#171514] text-neutral-400">
          <div className="flex flex-col items-center gap-3">
            <SungaOneBrand size="lg" variant="symbol" surface="dark" className="!gap-0" />
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#ff8a1a] border-t-transparent" />
            <span className="text-xs font-semibold tracking-wider uppercase text-neutral-300">Chargement de SUNGA ONE...</span>
          </div>
        </div>
      ) : (
        <iframe
          ref={iframeRef}
          srcDoc={htmlContent}
          title="SUNGA ONE Fintech"
          className="h-full w-full border-0 bg-[#171514]"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        />
      )}
    </div>
  );
};
