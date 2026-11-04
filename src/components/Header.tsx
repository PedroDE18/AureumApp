import React from 'react';
import { Plus, Sun, Moon, AlertCircle, User, ShieldCheck } from 'lucide-react';
import { AppState } from '../services/storage';
import { formatCurrency } from '../domain/financial';
import { ThemeMode } from '../types';

interface HeaderProps {
  state: AppState;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenQuickAdd: () => void;
  onNavigateTab: (tab: any) => void;
  pendingCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  state,
  theme,
  onToggleTheme,
  onOpenQuickAdd,
  onNavigateTab,
  pendingCount,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#FAFAFA]/90 dark:bg-[#050505]/90 backdrop-blur-md border-b border-neutral-200 dark:border-[#1c1f24] px-4 md:px-8 py-3 flex items-center justify-between transition-colors">
      {/* Brand: Clean Minimalist Aureum */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => onNavigateTab('overview')}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
        >
          <div className="relative flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-600 dark:bg-indigo-600 text-white shadow-sm font-serif font-black text-sm">
            A
          </div>
          <span className="text-base font-bold tracking-tight text-neutral-900 dark:text-white font-sans group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
            Aureum
          </span>
        </button>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {/* Pendências Alert Pill (If any incomplete data exists) */}
        {pendingCount > 0 && (
          <button
            onClick={() => onNavigateTab('pendencias')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-semibold hover:bg-amber-500/20 transition-all cursor-pointer"
          >
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{pendingCount} {pendingCount === 1 ? 'Pendência' : 'Pendências'}</span>
          </button>
        )}

        {/* Light / Dark Mode Switcher */}
        <button
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Ativar Modo Claro' : 'Ativar Modo Escuro'}
          className="p-2 rounded-lg bg-neutral-100 dark:bg-[#121417] border border-neutral-200 dark:border-[#22262e] text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
        </button>

        {/* Profile Button */}
        <button
          onClick={() => onNavigateTab('perfil')}
          className="flex items-center gap-2 p-1 sm:px-2.5 sm:py-1.5 rounded-lg bg-neutral-100 dark:bg-[#121417] border border-neutral-200 dark:border-[#22262e] text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-indigo-500 to-violet-600 text-white flex items-center justify-center font-bold text-[10px]">
            PR
          </div>
          <span className="hidden sm:inline font-medium">Pedro</span>
        </button>

        {/* Quick Add Button */}
        <button
          onClick={onOpenQuickAdd}
          aria-label="Novo Registro"
          className="flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all active:scale-95 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
          <span>Novo</span>
        </button>
      </div>
    </header>
  );
};
