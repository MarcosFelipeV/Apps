import React, { useState } from 'react';
import { Download, Share, PlusSquare, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'hero' | 'subtle' | 'footer';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'subtle',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'hero'
      ? 'btn-obsidian inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 min-h-[44px]'
      : variant === 'footer'
      ? 'inline-flex items-center gap-2 text-xs text-[#C9A96E] hover:text-[#DFC28D] transition-colors whitespace-nowrap shrink-0'
      : 'btn-obsidian inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 min-h-[40px]';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <Download className="w-3.5 h-3.5" />
        <span>Salvar no celular</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="animate-modal-in w-full max-w-md rounded-2xl bg-[#131316] border border-white/10 p-6 sm:p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <p className="text-xs text-[#C9A96E] mb-1">Acesso rápido</p>
                <h3 className="font-display text-2xl sm:text-3xl font-medium text-[#F5F3EF]">
                  Adicionar à tela inicial
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#A8A39A] hover:text-[#F5F3EF] hover:bg-white/5 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#A8A39A] leading-relaxed mb-6">
              Tenha o cardápio do Menuê com abertura instantânea em tela cheia, sem precisar da App Store ou da Play Store.
            </p>

            {isIOS ? (
              <div className="space-y-4 border-y border-white/10 py-5 mb-6 text-sm text-[#F5F3EF]">
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full border border-[#C9A96E]/40 text-[#C9A96E] flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    1
                  </span>
                  <div className="pt-0.5">
                    No Safari, toque no botão{' '}
                    <span className="inline-flex items-center gap-1 text-[#DFC28D] font-medium">
                      Compartilhar <Share className="w-3.5 h-3.5 inline" />
                    </span>{' '}
                    na barra inferior.
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full border border-[#C9A96E]/40 text-[#C9A96E] flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    2
                  </span>
                  <div className="pt-0.5">
                    Role as opções e toque em{' '}
                    <span className="inline-flex items-center gap-1 text-[#DFC28D] font-medium">
                      Adicionar à Tela de Início <PlusSquare className="w-3.5 h-3.5 inline" />
                    </span>
                    .
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full border border-[#C9A96E]/40 text-[#C9A96E] flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    3
                  </span>
                  <div className="pt-0.5">
                    Confirme em <span className="text-[#DFC28D] font-medium">Adicionar</span>. O ícone aparecerá junto aos seus apps.
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 border-y border-white/10 py-5 mb-6 text-sm text-[#F5F3EF]">
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full border border-[#C9A96E]/40 text-[#C9A96E] flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    1
                  </span>
                  <div className="pt-0.5">
                    Toque no menu do navegador (<span className="text-[#DFC28D] font-medium">três pontos</span> no Android ou ícone de instalar na barra de endereço no computador).
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full border border-[#C9A96E]/40 text-[#C9A96E] flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    2
                  </span>
                  <div className="pt-0.5">
                    Escolha{' '}
                    <span className="inline-flex items-center gap-1 text-[#DFC28D] font-medium">
                      Instalar aplicativo <Smartphone className="w-3.5 h-3.5 inline" />
                    </span>{' '}
                    ou <span className="text-[#DFC28D] font-medium">Adicionar à tela inicial</span>.
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="btn-champagne w-full py-3 rounded-lg text-sm font-semibold min-h-[44px]"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};
