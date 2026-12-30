import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { CrownLogo } from './CrownLogo';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Erro capturado pela interface:', error, info);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen brand-bg flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[var(--brand-border)] bg-[var(--brand-surface)] p-8 rounded-2xl text-center">
            <p className="inline-flex items-center justify-center gap-2 text-xs tracking-[0.22em] text-[var(--brand-accent-light)] mb-3">
              <CrownLogo className="w-4 h-3.5 shrink-0" />
              <span>Atenção</span>
            </p>
            <h1 className="font-display text-3xl font-medium mb-3">
              Algo interrompeu a experiência
            </h1>
            <p className="text-sm text-[var(--brand-muted)] leading-relaxed mb-6">
              Não foi possível concluir esta ação agora. Recarregue a página para retomar o aplicativo.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="btn-champagne inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold w-full"
            >
              <RefreshCw className="w-4 h-4" />
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
