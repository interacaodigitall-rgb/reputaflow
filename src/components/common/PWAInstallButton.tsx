import React, { useState, useEffect } from 'react';
import { Download, Smartphone, Share, PlusSquare, X, CheckCircle2 } from 'lucide-react';
import { isPublicReviewContext } from '../../lib/urlHelper';
import {
  BeforeInstallPromptEvent,
  getDeferredInstallPrompt,
  clearDeferredInstallPrompt,
  isRunningAsStandalonePWA
} from '../../lib/pwaManager';

interface PWAInstallButtonProps {
  variant?: 'login' | 'menu' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'menu' }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    getDeferredInstallPrompt()
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isRunningAsStandalonePWA());
  const [isIOS, setIsIOS] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Regra estrita: nunca exibir em rotas públicas (?b=slug, /r/slug, /qr/code) nem em domínios personalizados
  const isPublic = isPublicReviewContext();

  useEffect(() => {
    if (isPublic) return;

    setIsInstalled(isRunningAsStandalonePWA());
    setDeferredPrompt(getDeferredInstallPrompt());

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handlePromptUpdate = () => {
      setDeferredPrompt(getDeferredInstallPrompt());
      setIsInstalled(isRunningAsStandalonePWA());
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('pwa_install_prompt_changed', handlePromptUpdate);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('pwa_install_prompt_changed', handlePromptUpdate);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [isPublic]);

  if (isPublic) {
    return null;
  }

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={1.75} />
          <span>Aplicação do Painel já instalada neste dispositivo.</span>
        </div>
      );
    }
    return null;
  }

  const handleInstallClick = async () => {
    const promptEvent = deferredPrompt || getDeferredInstallPrompt();
    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        if (outcome === 'accepted') {
          setIsInstalled(true);
          clearDeferredInstallPrompt();
          setDeferredPrompt(null);
        }
      } catch {
        setShowGuideModal(true);
      }
      return;
    }

    setShowGuideModal(true);
  };

  const renderTrigger = () => {
    if (variant === 'login') {
      return (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full h-11 px-4 bg-white/[0.04] hover:bg-white/[0.08] active:bg-white/[0.1] text-slate-300 hover:text-white font-medium rounded-xl text-xs border border-white/10 transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer backdrop-blur-md"
        >
          <Download className="w-4 h-4 text-amber-400/90 shrink-0" strokeWidth={1.75} />
          <span className="whitespace-nowrap">Instalar App do Painel</span>
        </button>
      );
    }

    if (variant === 'settings') {
      return (
        <button
          type="button"
          onClick={handleInstallClick}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs transition min-h-[42px] cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>Instalar App do Painel</span>
        </button>
      );
    }

    // variant === 'menu'
    return (
      <button
        type="button"
        onClick={handleInstallClick}
        className="w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl transition min-h-[42px] cursor-pointer"
      >
        <Smartphone className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
        <span className="whitespace-nowrap">Instalar App do Painel</span>
      </button>
    );
  };

  const isDarkModal = variant === 'login';

  return (
    <>
      {renderTrigger()}

      {showGuideModal && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
            isDarkModal ? 'bg-black/75 backdrop-blur-md' : 'bg-slate-900/60 backdrop-blur-xs'
          }`}
        >
          <div
            className={`w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl p-6 shadow-2xl space-y-4 ${
              isDarkModal
                ? 'bg-[#11151E] border border-white/10 text-slate-200'
                : 'bg-white border border-slate-200 text-slate-900'
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3 border-b ${
                isDarkModal ? 'border-white/10' : 'border-slate-100'
              }`}
            >
              <div className="flex items-center gap-2">
                <Smartphone
                  className={`w-4 h-4 ${isDarkModal ? 'text-amber-400' : 'text-slate-700'}`}
                  strokeWidth={1.75}
                />
                <h3
                  className={`text-sm font-bold ${isDarkModal ? 'text-white' : 'text-slate-900'}`}
                >
                  Instalar App do Painel
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Fechar"
                className={`p-2 rounded-lg transition cursor-pointer ${
                  isDarkModal
                    ? 'text-slate-400 hover:text-white hover:bg-white/10'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                }`}
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {isIOS ? (
              <div
                className={`space-y-3 text-xs leading-relaxed ${
                  isDarkModal ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                <p>Para instalar o painel no seu iPhone ou iPad através do Safari:</p>
                <ol className="space-y-2.5 list-decimal list-inside">
                  <li className="flex items-start gap-2">
                    <Share
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        isDarkModal ? 'text-amber-400' : 'text-slate-700'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span>
                      Toque no botão <strong className={isDarkModal ? 'text-white' : ''}>Partilhar</strong> na barra inferior do Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <PlusSquare
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        isDarkModal ? 'text-amber-400' : 'text-slate-700'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span>
                      Deslize para baixo e selecione <strong className={isDarkModal ? 'text-white' : ''}>Adicionar ao ecrã principal</strong>.
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div
                className={`space-y-3 text-xs leading-relaxed ${
                  isDarkModal ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                <p>Para instalar o painel diretamente no seu dispositivo:</p>
                <ul className="space-y-2 list-disc list-inside">
                  <li>
                    <strong className={isDarkModal ? 'text-white' : ''}>Android (Chrome):</strong> toque no menu (<strong className={isDarkModal ? 'text-white' : ''}>⋮</strong>) no canto superior direito e selecione <strong className={isDarkModal ? 'text-white' : ''}>Instalar aplicação</strong> ou <strong className={isDarkModal ? 'text-white' : ''}>Adicionar ao ecrã principal</strong>.
                  </li>
                  <li>
                    <strong className={isDarkModal ? 'text-white' : ''}>Computador (Chrome / Edge):</strong> clique no ícone de instalação na barra de endereço.
                  </li>
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className={`w-full py-2.5 text-xs font-semibold rounded-xl transition min-h-[42px] cursor-pointer ${
                isDarkModal
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </>
  );
};
