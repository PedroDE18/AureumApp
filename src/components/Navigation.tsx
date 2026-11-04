import React from 'react';
import {
  LayoutDashboard,
  Wallet,
  ArrowUpDown,
  ReceiptText,
  CalendarDays,
  PieChart,
  Target,
  Settings,
  AlertCircle,
  User,
  Plus,
  MoreHorizontal,
} from 'lucide-react';

export type TabType =
  | 'overview'
  | 'contas'
  | 'fluxo'
  | 'activity'
  | 'calendar'
  | 'investments'
  | 'planning'
  | 'pendencias'
  | 'settings'
  | 'perfil';

interface NavigationProps {
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
  onOpenQuickAdd: () => void;
  pendingCount?: number;
}

export const Navigation: React.FC<NavigationProps> = ({
  currentTab,
  onSelectTab,
  onOpenQuickAdd,
  pendingCount = 0,
}) => {
  const primaryNavItems = [
    { id: 'overview' as TabType, label: 'Visão Geral', icon: LayoutDashboard },
    { id: 'contas' as TabType, label: 'Dinheiro em Conta', icon: Wallet },
    { id: 'fluxo' as TabType, label: 'Análise de Fluxo', icon: ArrowUpDown },
    { id: 'investments' as TabType, label: 'Investimentos', icon: PieChart },
    { id: 'activity' as TabType, label: 'Extrato', icon: ReceiptText },
    { id: 'calendar' as TabType, label: 'Calendário', icon: CalendarDays },
    { id: 'planning' as TabType, label: 'Planejamento', icon: Target },
  ];

  const secondaryNavItems = [
    { id: 'pendencias' as TabType, label: 'Pendências', icon: AlertCircle, badge: pendingCount },
    { id: 'settings' as TabType, label: 'Integrações Google', icon: Settings },
    { id: 'perfil' as TabType, label: 'Perfil', icon: User },
  ];

  return (
    <>
      {/* Desktop Swiss Minimalist Left Sidebar */}
      <aside className="hidden md:flex flex-col w-60 bg-[#FAFAFA] dark:bg-[#08090C] border-r border-neutral-200 dark:border-[#1c1f24] shrink-0 h-[calc(100vh-57px)] sticky top-[57px] p-4 justify-between transition-colors">
        <div className="space-y-6">
          {/* Main Group */}
          <div className="space-y-1">
            <span className="px-3 text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
              Menu
            </span>
            {primaryNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all text-left cursor-pointer ${
                    isActive
                      ? 'bg-neutral-200/80 dark:bg-[#15181F] text-neutral-900 dark:text-white border border-neutral-300 dark:border-[#262B35] shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#0E1013]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-neutral-400 dark:text-neutral-500'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Secondary Group */}
          <div className="space-y-1 pt-2 border-t border-neutral-200 dark:border-[#181B20]">
            <span className="px-3 text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
              Sistema & Gestão
            </span>
            {secondaryNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all text-left cursor-pointer ${
                    isActive
                      ? 'bg-neutral-200/80 dark:bg-[#15181F] text-neutral-900 dark:text-white border border-neutral-300 dark:border-[#262B35]'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#0E1013]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon
                      className={`w-4 h-4 transition-colors ${
                        isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-neutral-400 dark:text-neutral-500'
                      }`}
                    />
                    <span>{item.label}</span>
                  </div>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Minimalist Bottom Brand */}
        <div className="pt-3 border-t border-neutral-200 dark:border-[#181B20] text-[11px] text-neutral-400 dark:text-neutral-500 flex items-center justify-between">
          <span className="font-mono">Aureum</span>
          <span className="font-mono">BRL • pt-BR</span>
        </div>
      </aside>

      {/* Mobile / iPhone Webapp Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FFFFFF]/95 dark:bg-[#050505]/95 backdrop-blur-xl border-t border-neutral-200 dark:border-[#1c1f24] px-3 pt-2 pb-5 safe-bottom flex items-center justify-around shadow-2xl transition-colors">
        {/* Visão Geral */}
        <button
          onClick={() => onSelectTab('overview')}
          className={`flex flex-col items-center gap-1 py-1 px-2 rounded-lg transition-colors cursor-pointer ${
            currentTab === 'overview'
              ? 'text-indigo-600 dark:text-indigo-400 font-bold'
              : 'text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px]">Início</span>
        </button>

        {/* Contas */}
        <button
          onClick={() => onSelectTab('contas')}
          className={`flex flex-col items-center gap-1 py-1 px-2 rounded-lg transition-colors cursor-pointer ${
            currentTab === 'contas'
              ? 'text-indigo-600 dark:text-indigo-400 font-bold'
              : 'text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
          }`}
        >
          <Wallet className="w-5 h-5" />
          <span className="text-[10px]">Contas</span>
        </button>

        {/* 1-Tap Quick Add FAB */}
        <div className="relative -top-3">
          <button
            onClick={onOpenQuickAdd}
            aria-label="Novo Registro"
            className="flex items-center justify-center w-12 h-12 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 active:scale-95 transition-transform cursor-pointer"
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>
        </div>

        {/* Investimentos */}
        <button
          onClick={() => onSelectTab('investments')}
          className={`flex flex-col items-center gap-1 py-1 px-2 rounded-lg transition-colors cursor-pointer ${
            currentTab === 'investments'
              ? 'text-indigo-600 dark:text-indigo-400 font-bold'
              : 'text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
          }`}
        >
          <PieChart className="w-5 h-5" />
          <span className="text-[10px]">Custódia</span>
        </button>

        {/* Fluxo / Mais */}
        <button
          onClick={() => onSelectTab('fluxo')}
          className={`flex flex-col items-center gap-1 py-1 px-2 rounded-lg transition-colors cursor-pointer ${
            currentTab === 'fluxo'
              ? 'text-indigo-600 dark:text-indigo-400 font-bold'
              : 'text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
          }`}
        >
          <ArrowUpDown className="w-5 h-5" />
          <span className="text-[10px]">Fluxo</span>
        </button>

        {/* Pendências / Menu */}
        <button
          onClick={() => onSelectTab(pendingCount > 0 ? 'pendencias' : 'perfil')}
          className={`relative flex flex-col items-center gap-1 py-1 px-2 rounded-lg transition-colors cursor-pointer ${
            currentTab === 'pendencias' || currentTab === 'perfil'
              ? 'text-indigo-600 dark:text-indigo-400 font-bold'
              : 'text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
          }`}
        >
          <User className="w-5 h-5" />
          <span className="text-[10px]">Mais</span>
          {pendingCount > 0 && (
            <span className="absolute top-0 right-1 w-2 h-2 rounded-full bg-amber-500" />
          )}
        </button>
      </nav>
    </>
  );
};
