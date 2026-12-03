import React from 'react';
import { Plus, Sun, Moon } from 'lucide-react';
import { AppState } from '../services/storage';
import { ThemeMode } from '../types';
import { TabType } from './Navigation';

interface HeaderProps {
  state: AppState;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenQuickAdd: () => void;
  onNavigateTab: (tab: TabType) => void;
  pendingCount: number;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const Header: React.FC<HeaderProps> = ({
  state,
  theme,
  onToggleTheme,
  onOpenQuickAdd,
  onNavigateTab,
  pendingCount,
}) => {
  const fullName = state.userProfile?.name || 'Usuário';
  const firstName = fullName.trim().split(/\s+/)[0] || 'Perfil';
  const initials = getInitials(fullName);

  return (
    <header className="sticky top-0 z-30 bg-[#F7F7F5]/95 dark:bg-[#000000]/95 backdrop-blur-md border-b border-[#E5E5E0] dark:border-[#222225] px-4 md:px-8 h-14 flex items-center justify-between gap-4 transition-colors">
      {/* Brand Wordmark — Pure Stoic Editorial Typography */}
      <button
        type="button"
        onClick={() => onNavigateTab('overview')}
        className="font-editorial text-lg font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5] hover:opacity-75 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
      >
        Aureum
      </button>

      {/* Right Action Zone */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {pendingCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigateTab('pendencias')}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#92400E] dark:text-[#FBBF24] hover:bg-[#EFEFE9] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {pendingCount} {pendingCount === 1 ? 'Pendência' : 'Pendências'}
          </button>
        )}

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
          onClick={() => onNavigateTab('perfil')}
          aria-label={`Abrir perfil de ${fullName}`}
          className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#EBEBE6] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="w-6 h-6 rounded-full bg-[#111111] dark:bg-[#27272A] text-white dark:text-[#F5F5F5] flex items-center justify-center font-mono text-[10px] font-semibold">
            {initials}
          </span>
          <span className="hidden sm:inline">{firstName}</span>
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
