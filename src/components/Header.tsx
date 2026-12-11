import React from 'react';
import {
  Plus,
  Sun,
  Moon,
  Lock,
  Cloud,
  CloudOff,
  RefreshCw,
  MessageSquarePlus,
} from 'lucide-react';
import { ThemeMode } from '../types';
import { TabType } from './Navigation';
import { AureumLogo } from './AureumLogo';

export type VaultSyncStatus = 'SYNCED' | 'SAVING' | 'ERROR';

interface HeaderProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenQuickAdd: () => void;
  onOpenQuickFeedback: () => void;
  onNavigateTab: (tab: TabType) => void;
  onLockVault: () => void;
  vaultSyncStatus: VaultSyncStatus;
  pendingCount: number;
  openFeedbackCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  theme,
  onToggleTheme,
  onOpenQuickAdd,
  onOpenQuickFeedback,
  onNavigateTab,
  onLockVault,
  vaultSyncStatus,
  pendingCount,
  openFeedbackCount,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#F7F7F5]/95 dark:bg-[#000000]/95 backdrop-blur-md border-b border-[#E5E5E0] dark:border-[#222225] px-4 md:px-8 h-14 flex items-center justify-between gap-4 transition-colors">
      {/* Brand Monogram + Wordmark — Pure Stoic Editorial Typography */}
      <button
        type="button"
        onClick={() => onNavigateTab('overview')}
        className="inline-flex items-center gap-2.5 font-editorial text-lg font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5] hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
      >
        <AureumLogo size="sm" />
        <span>Aureum</span>
      </button>

      {/* Right Action Zone */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {pendingCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigateTab('pendencias')}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#92400E] dark:text-[#FBBF24] hover:bg-[#EFEFE9] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {pendingCount} {pendingCount === 1 ? 'Pendência' : 'Pendências'}
          </button>
        )}

        {/* Quiet Cloud Vault Sync Button */}
        <button
          type="button"
          onClick={() => onNavigateTab('settings')}
          title="Status do cofre criptografado na nuvem"
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-mono text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#EBEBE6] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {vaultSyncStatus === 'SAVING' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Salvando...</span>
            </>
          ) : vaultSyncStatus === 'ERROR' ? (
            <>
              <CloudOff className="w-3.5 h-3.5 text-[#991B1B] dark:text-[#F87171]" />
              <span className="text-[#991B1B] dark:text-[#F87171]">Falha sync</span>
            </>
          ) : (
            <>
              <Cloud className="w-3.5 h-3.5 text-[#166534] dark:text-[#4ADE80]" />
              <span>Criptografado</span>
            </>
          )}
        </button>

        {/* Quick Friction / Improvement Capture */}
        <button
          type="button"
          onClick={onOpenQuickFeedback}
          aria-label="Registrar atrito ou melhoria"
          title="Registrar atrito ou sugestão de melhoria"
          className="relative inline-flex items-center gap-1 p-2 rounded-lg text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#EBEBE6] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4" />
          {openFeedbackCount > 0 && (
            <span className="text-[10px] font-mono font-semibold text-[#111111] dark:text-[#F5F5F5]">
              {openFeedbackCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Ativar Modo Claro' : 'Ativar Modo Escuro'}
          className="p-2 rounded-lg text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#EBEBE6] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onLockVault}
          aria-label="Bloquear cofre"
          title="Bloquear cofre e limpar chave da memória"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#EBEBE6] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Bloquear</span>
        </button>

        <button
          type="button"
          onClick={onOpenQuickAdd}
          aria-label="Novo Registro"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
          <span>Novo</span>
        </button>
      </div>
    </header>
  );
};
