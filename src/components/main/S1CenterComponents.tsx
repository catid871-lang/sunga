import React, { useEffect, useRef, useState } from 'react';
import { UserProfileState } from '../../data/sungaMockData';
import { getActiveSupabaseSession, getSupabaseUrl } from '../../services/supabaseClient';
import { X, ArrowLeft } from 'lucide-react';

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
        const res = await fetch('/assets/aistudio/sunga-one_9ddfe350.html');
        let text = await res.text();

        const supabaseUrl = getSupabaseUrl();
        const apiEndpoint = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/sunga-pay`;

        const injection = `
          <script>
            window.SUNGA_ONE = {
              api: '${apiEndpoint}',
              token: async () => {
                try {
                  return window.__SUNGA_GET_TOKEN ? await window.__SUNGA_GET_TOKEN() : '';
                } catch (e) {
                  return '';
                }
              }
            };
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
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#151515] sm:items-center sm:justify-center">
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#FFFFFF] text-[#151515] sm:max-h-[100dvh] sm:max-w-xl sm:border-0 sm:shadow-2xl">
        <div className="flex items-center justify-between bg-[#171514] px-4 py-3 text-white border-b border-[#2a2928]">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-xs font-bold text-[#ff8a1a] hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Retour à SUNGA</span>
          </button>
          <span className="text-xs font-extrabold tracking-widest uppercase text-neutral-400">SUNGA ONE</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-800 text-white hover:bg-neutral-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex flex-1 items-center justify-center bg-white text-neutral-600">
            Chargement de SUNGA ONE...
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            srcDoc={htmlContent}
            title="SUNGA ONE Fintech"
            className="flex-1 w-full border-0 bg-white"
            sandbox="allow-scripts allow-same-origin allow-forms"
          />
        )}
      </div>
    </div>
  );
};
