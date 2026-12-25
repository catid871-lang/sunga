import React, { useEffect, useState } from 'react';
import { ArrowRight, Play, X } from 'lucide-react';
import { EditorialItem, fetchEditorialFeed } from '../../services/editorialService';

interface EditorialHomeZoneProps {
  audience: 'client' | 'provider';
}

export const EditorialHomeZone: React.FC<EditorialHomeZoneProps> = ({ audience }) => {
  const [banner, setBanner] = useState<EditorialItem | null>(null);
  const [circles, setCircles] = useState<EditorialItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<EditorialItem | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setIsLoading(true);
      try {
        const res = await fetchEditorialFeed(audience);
        if (!active) return;
        setBanner(res.banner);
        setCircles(res.circles);
      } catch {
        if (!active) return;
        setBanner(null);
        setCircles([]);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [audience]);

  // Si aucun contenu actif n'existe ou en cours de chargement sans contenu, masquer proprement
  if (isLoading) {
    return null;
  }

  if (!banner && circles.length === 0) {
    return null;
  }

  const handleItemClick = (item: EditorialItem) => {
    if (item.ctaUrl) {
      if (item.ctaUrl.startsWith('http://') || item.ctaUrl.startsWith('https://')) {
        window.open(item.ctaUrl, '_blank');
        return;
      }
    }
    setSelectedItem(item);
  };

  return (
    <div className="w-full bg-[#FFFFFF] text-[#151515] pb-4">
      {/* A. Grande bannière éditoriale */}
      {banner && (
        <div className="relative w-full overflow-hidden bg-[#151515] sm:rounded-2xl shadow-sm mb-4 group">
          <div className="relative h-56 sm:h-72 w-full">
            {banner.mediaType === 'video' ? (
              <video
                src={banner.mediaPath}
                className="h-full w-full object-cover opacity-90"
                muted
                playsInline
                loop
                autoPlay
              />
            ) : (
              <img
                src={banner.mediaPath}
                alt={banner.title}
                className="h-full w-full object-cover opacity-90"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#151515]/90 via-[#151515]/30 to-transparent" />
          </div>

          <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-6 text-[#FFFFFF]">
            <div className="inline-block bg-[#FF7A00] text-[#FFFFFF] text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full mb-2">
              SUNGA Actu
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-1 text-[#FFFFFF]">
              {banner.title}
            </h2>
            {banner.description && (
              <p className="text-sm sm:text-base text-gray-200 line-clamp-2 mb-3 max-w-2xl font-normal">
                {banner.description}
              </p>
            )}
            {banner.ctaLabel && (
              <button
                onClick={() => handleItemClick(banner)}
                className="inline-flex items-center gap-2 bg-[#FF7A00] hover:bg-[#E56D00] text-[#FFFFFF] font-semibold text-sm px-4 py-2.5 rounded-xl transition-all shadow-md active:scale-95"
              >
                <span>{banner.ctaLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* B. Rangée horizontale de cercles (Annonces et publicités) */}
      {circles.length > 0 && (
        <div className="w-full">
          <div className="flex items-center justify-between px-1 mb-2.5">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#151515]">
              Annonces &amp; Publicités
            </h3>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-none px-1">
            {circles.map((item) => (
              <button
                key={item.id}
                onClick={() => handleItemClick(item)}
                className="flex flex-col items-center flex-shrink-0 group focus:outline-none"
                style={{ width: '76px' }}
              >
                <div className="relative h-[72px] w-[72px] rounded-full p-[2px] bg-gradient-to-tr from-[#FF7A00] to-[#E56D00] shadow-sm transition-transform group-hover:scale-105 active:scale-95">
                  <div className="h-full w-full rounded-full overflow-hidden bg-[#FFFFFF] border-2 border-[#FFFFFF]">
                    {item.mediaType === 'video' ? (
                      <div className="relative h-full w-full bg-[#151515] flex items-center justify-center">
                        <video
                          src={item.mediaPath}
                          className="h-full w-full object-cover opacity-80"
                          muted
                          playsInline
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                          <Play className="h-5 w-5 text-white fill-white" />
                        </div>
                      </div>
                    ) : (
                      <img
                        src={item.mediaPath}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                </div>
                <span className="mt-1.5 text-xs font-medium text-[#151515] text-center line-clamp-1 w-full">
                  {item.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Modale de détail au toucher d'une annonce / pub */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-[#FFFFFF] rounded-2xl shadow-2xl overflow-hidden border border-gray-100">
            <div className="relative h-56 w-full bg-[#151515]">
              {selectedItem.mediaType === 'video' ? (
                <video
                  src={selectedItem.mediaPath}
                  className="h-full w-full object-cover"
                  controls
                  playsInline
                  autoPlay
                />
              ) : (
                <img
                  src={selectedItem.mediaPath}
                  alt={selectedItem.title}
                  className="h-full w-full object-cover"
                />
              )}
              <button
                onClick={() => setSelectedItem(null)}
                className="absolute top-3 right-3 h-9 w-9 rounded-full bg-[#151515]/70 hover:bg-[#151515] text-[#FFFFFF] flex items-center justify-center transition-colors"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              <span className="inline-block bg-[#FF7A00]/10 text-[#FF7A00] text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full mb-2">
                Annonce SUNGA
              </span>
              <h3 className="text-xl font-bold text-[#151515] mb-2">
                {selectedItem.title}
              </h3>
              {selectedItem.description && (
                <p className="text-sm text-gray-600 mb-6 leading-relaxed">
                  {selectedItem.description}
                </p>
              )}

              <div className="flex gap-3">
                {selectedItem.ctaUrl && (
                  <button
                    onClick={() => {
                      if (selectedItem.ctaUrl) {
                        window.open(selectedItem.ctaUrl, '_blank');
                      }
                    }}
                    className="flex-1 bg-[#FF7A00] hover:bg-[#E56D00] text-[#FFFFFF] font-semibold py-3 px-4 rounded-xl text-center shadow-md transition-colors"
                  >
                    {selectedItem.ctaLabel || 'En savoir plus'}
                  </button>
                )}
                <button
                  onClick={() => setSelectedItem(null)}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 text-[#151515] font-semibold py-3 px-4 rounded-xl text-center transition-colors"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
