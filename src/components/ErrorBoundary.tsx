import React from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'Erro inesperado na aplicação.';
    let friendly = raw;
    let isQuotaError = false;

    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          isQuotaError = true;
          friendly =
            'Limite diário gratuito do Firestore atingido. A cota é renovada diariamente à meia-noite (horário do Pacífico).';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          friendly =
            'Acesso bloqueado pelas regras de segurança do Firestore. Verifique se você está conectado com a conta autorizada.';
        } else {
          friendly = parsed.error;
        }
      }
    } catch {
      if (raw.toLowerCase().includes('quota exceeded')) {
        isQuotaError = true;
        friendly =
          'Limite diário gratuito do Firestore atingido. A cota é renovada diariamente à meia-noite (horário do Pacífico).';
      }
    }

    return {
      hasError: true,
      message: friendly,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error) {
    console.error('Aureum ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#050505] text-[#111111] dark:text-[#F5F5F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#991B1B] dark:text-[#F87171] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h1 className="font-editorial text-lg font-semibold">
                  {this.state.isQuotaError ? 'Cota do Firestore Atingida' : 'Proteção de Sessão Ativada'}
                </h1>
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                  {this.state.message}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Recarregar Aureum</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
