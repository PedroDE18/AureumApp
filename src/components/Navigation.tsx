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
    { id: 'planning' as TabType, label: 'Metas & Orçamento', icon: Target },
  ];

  const secondaryNavItems = [
    { id: 'pendencias' as TabType, label: 'Pendências', icon: AlertCircle, badge: pendingCount },
    { id: 'settings' as TabType, label: 'Integrações', icon: Settings },
    { id: 'perfil' as TabType, label: 'Perfil', icon: User },
  ];

  return (
    <>
      {/* Desktop Sober Swiss Left Sidebar */}
      <aside className="hidden md:flex flex-col w-56 bg-[#F7F7F5] dark:bg-[#000000] border-r border-[#E5E5E0] dark:border-[#222225] shrink-0 h-[calc(100vh-56px)] sticky top-14 px-3 py-5 justify-between transition-colors">
        <div className="space-y-6">
          <nav aria-label="Navegação principal" className="space-y-0.5">
            {primaryNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors text-left whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[#EBEBE6] dark:bg-[#18181B] text-[#111111] dark:text-[#F5F5F5] font-semibold'
                      : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#121214] font-medium'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#111111] dark:text-[#F5F5F5]' : 'text-[#8E8E93] dark:text-[#636366]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <nav aria-label="Sistema e perfil" className="space-y-0.5 pt-4 border-t border-[#E5E5E0] dark:border-[#222225]">
            {secondaryNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] transition-colors text-left whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[#EBEBE6] dark:bg-[#18181B] text-[#111111] dark:text-[#F5F5F5] font-semibold'
                      : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#121214] font-medium'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#111111] dark:text-[#F5F5F5]' : 'text-[#8E8E93] dark:text-[#636366]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="text-[11px] font-mono font-semibold text-[#92400E] dark:text-[#FBBF24]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-[#E5E5E0] dark:border-[#222225] px-3 text-[11px] text-[#98989D] dark:text-[#5A5A5E] flex items-center justify-between font-mono">
          <span>BRL</span>
          <span>pt-BR</span>
        </div>
      </aside>

      {/* Mobile Native Stoic Bottom Tab Bar */}
      <nav
        aria-label="Navegação mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0A0A0B]/95 backdrop-blur-xl border-t border-[#E5E5E0] dark:border-[#222225] px-2 pt-2 pb-4 safe-bottom flex items-center justify-around transition-colors"
      >
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          className={`flex flex-col items-center gap-0.5 py-1 px-2 text-[10px] cursor-pointer ${
            currentTab === 'overview'
              ? 'text-[#111111] dark:text-white font-semibold'
              : 'text-[#8E8E93] dark:text-[#636366]'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span>Início</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('contas')}
          className={`flex flex-col items-center gap-0.5 py-1 px-2 text-[10px] cursor-pointer ${
            currentTab === 'contas'
              ? 'text-[#111111] dark:text-white font-semibold'
              : 'text-[#8E8E93] dark:text-[#636366]'
          }`}
        >
          <Wallet className="w-5 h-5" />
          <span>Contas</span>
        </button>

        <button
          type="button"
          onClick={onOpenQuickAdd}
          aria-label="Novo Registro"
          className="flex items-center justify-center w-10 h-10 rounded-full bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] active:scale-95 transition-transform cursor-pointer"
        >
          <Plus className="w-5 h-5 stroke-[2.2]" />
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('fluxo')}
          className={`flex flex-col items-center gap-0.5 py-1 px-2 text-[10px] cursor-pointer ${
            currentTab === 'fluxo'
              ? 'text-[#111111] dark:text-white font-semibold'
              : 'text-[#8E8E93] dark:text-[#636366]'
          }`}
        >
          <ArrowUpDown className="w-5 h-5" />
          <span>Fluxo</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('investments')}
          className={`flex flex-col items-center gap-0.5 py-1 px-2 text-[10px] cursor-pointer ${
            currentTab === 'investments'
              ? 'text-[#111111] dark:text-white font-semibold'
              : 'text-[#8E8E93] dark:text-[#636366]'
          }`}
        >
          <PieChart className="w-5 h-5" />
          <span>Custódia</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab(pendingCount > 0 ? 'pendencias' : 'perfil')}
          className={`flex flex-col items-center gap-0.5 py-1 px-2 text-[10px] cursor-pointer ${
            currentTab === 'pendencias' || currentTab === 'perfil' || currentTab === 'planning'
              ? 'text-[#111111] dark:text-white font-semibold'
              : 'text-[#8E8E93] dark:text-[#636366]'
          }`}
        >
          <User className="w-5 h-5" />
          <span>Mais</span>
        </button>
      </nav>
    </>
  );
};
