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
          className="w-full h-11 px-4 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-xl text-xs border border-slate-200 transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <Download className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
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

  return (
    <>
      {renderTrigger()}

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-slate-700" strokeWidth={1.75} />
                <h3 className="text-sm font-bold text-slate-900">Instalar App do Painel</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Fechar"
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                <p>Para instalar o painel no seu iPhone ou iPad através do Safari:</p>
                <ol className="space-y-2.5 list-decimal list-inside">
                  <li className="flex items-start gap-2">
                    <Share className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" strokeWidth={1.75} />
                    <span>
                      Toque no botão <strong>Partilhar</strong> na barra inferior do Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <PlusSquare className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" strokeWidth={1.75} />
                    <span>
                      Deslize para baixo e selecione <strong>Adicionar ao ecrã principal</strong>.
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                <p>Para instalar o painel diretamente no seu dispositivo:</p>
                <ul className="space-y-2 list-disc list-inside">
                  <li>
                    <strong>Android (Chrome):</strong> toque no menu (<strong>⋮</strong>) no canto superior direito e selecione <strong>Instalar aplicação</strong> ou <strong>Adicionar ao ecrã principal</strong>.
                  </li>
                  <li>
                    <strong>Computador (Chrome / Edge):</strong> clique no ícone de instalação na barra de endereço.
                  </li>
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition min-h-[42px] cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </>
  );
};
