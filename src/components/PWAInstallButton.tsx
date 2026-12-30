import React, { useState } from 'react';
import { Download, Share, PlusSquare, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'hero' | 'subtle' | 'footer';
  appName?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'subtle',
  appName = 'Menuê',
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
      ? 'inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 min-h-[44px] border border-white/25 bg-black/35 text-white hover:bg-black/55 hover:border-white/45 transition-colors backdrop-blur-sm'
      : variant === 'footer'
      ? 'inline-flex items-center gap-2 text-xs text-[var(--brand-accent-light)] hover:text-[var(--brand-text)] transition-colors whitespace-nowrap shrink-0'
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
            className="animate-modal-in w-full max-w-md rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[var(--brand-text)] p-6 sm:p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <p className="text-xs text-[var(--brand-accent-light)] mb-1">Acesso rápido</p>
                <h3 className="font-display text-2xl sm:text-3xl font-medium">
                  Adicionar à tela inicial
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--brand-muted)] hover:text-[var(--brand-text)] hover:bg-white/5 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[var(--brand-muted)] leading-relaxed mb-6">
              Tenha o aplicativo <strong>{appName}</strong> com abertura instantânea em tela cheia, sem precisar da App Store ou da Play Store.
            </p>

            {isIOS ? (
              <div className="space-y-4 border-y border-[var(--brand-border)] py-5 mb-6 text-sm">
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full border border-[var(--brand-accent)]/40 text-[var(--brand-accent-light)] flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    1
                  </span>
                  <div className="pt-0.5">
                    No Safari, toque no botão{' '}
                    <span className="inline-flex items-center gap-1 text-[var(--brand-accent-light)] font-medium">
                      Compartilhar <Share className="w-3.5 h-3.5 inline" />
                    </span>{' '}
                    na barra inferior.
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full border border-[var(--brand-accent)]/40 text-[var(--brand-accent-light)] flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    2
                  </span>
                  <div className="pt-0.5">
                    Role as opções e toque em{' '}
                    <span className="inline-flex items-center gap-1 text-[var(--brand-accent-light)] font-medium">
                      Adicionar à Tela de Início <PlusSquare className="w-3.5 h-3.5 inline" />
                    </span>
                    .
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full border border-[var(--brand-accent)]/40 text-[var(--brand-accent-light)] flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    3
                  </span>
                  <div className="pt-0.5">
                    Confirme em <span className="text-[var(--brand-accent-light)] font-medium">Adicionar</span>. O ícone aparecerá junto aos seus apps.
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 border-y border-[var(--brand-border)] py-5 mb-6 text-sm">
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full border border-[var(--brand-accent)]/40 text-[var(--brand-accent-light)] flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    1
                  </span>
                  <div className="pt-0.5">
                    Toque no menu do navegador (<span className="text-[var(--brand-accent-light)] font-medium">três pontos</span> no Android ou ícone de instalar na barra de endereço no computador).
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full border border-[var(--brand-accent)]/40 text-[var(--brand-accent-light)] flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    2
                  </span>
                  <div className="pt-0.5">
                    Escolha{' '}
                    <span className="inline-flex items-center gap-1 text-[var(--brand-accent-light)] font-medium">
                      Instalar aplicativo <Smartphone className="w-3.5 h-3.5 inline" />
                    </span>{' '}
                    ou <span className="text-[var(--brand-accent-light)] font-medium">Adicionar à tela inicial</span>.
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
