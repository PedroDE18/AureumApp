import React from 'react';
import {
  User,
  ShieldCheck,
  Download,
  Upload,
  Moon,
  Sun,
  Globe,
  Clock,
  Sparkles,
  KeyRound,
  FileCheck,
  Building,
} from 'lucide-react';
import { AppState, StorageService } from '../../services/storage';
import { ThemeMode } from '../../types';

interface PerfilViewProps {
  state: AppState;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onResetData: () => void;
  onClearData: () => void;
  showNotification: (msg: string) => void;
}

export const PerfilView: React.FC<PerfilViewProps> = ({
  state,
  theme,
  onToggleTheme,
  onResetData,
  onClearData,
  showNotification,
}) => {
  const profile = state.userProfile || {
    name: 'Pedro Henrique Reis',
    email: 'pedroh.reis@icloud.com',
    occupation: 'Médico Residente / Prestador PJ',
    documentOrCRM: 'CRM-SP 214.890',
    theme: theme,
    locale: 'pt-BR',
    timezone: 'America/Sao_Paulo',
    currency: 'BRL',
  };

  const handleExportBackup = () => {
    const jsonStr = StorageService.exportJSON();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aureum_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotification('Backup criptografado exportado com sucesso.');
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
          Perfil & Sessão
        </h1>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
          Identidade profissional e preparação da infraestrutura de autenticação e persistência.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* User Card */}
        <div className="p-6 rounded-3xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-violet-600 text-white flex items-center justify-center font-bold text-xl shadow-md">
              PR
            </div>
            <div>
              <h2 className="text-base font-bold text-neutral-900 dark:text-white">
                {profile.name}
              </h2>
              <p className="text-xs text-neutral-500 font-mono">
                {profile.email}
              </p>
              <div className="mt-1 flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  {profile.documentOrCRM}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-neutral-100 dark:border-[#1E222A] space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Atividade</span>
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                {profile.occupation}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Região Tributária</span>
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                São Paulo (SP) · Brasil
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Segregação Contábil</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                PF / PJ Ativa
              </span>
            </div>
          </div>
        </div>

        {/* Security & Cloud Auth Readiness Card */}
        <div className="p-6 rounded-3xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-900 dark:text-white">
                Estado da Sessão
              </h3>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              Pronto para Auth
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#14171E] border border-neutral-200/80 dark:border-[#202530] space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              <KeyRound className="w-4 h-4 text-amber-500" />
              <span>Sessão Local Criptografada</span>
            </div>
            <p className="text-[11px] text-neutral-500 leading-relaxed">
              Os dados financeiros residem exclusivamente no seu dispositivo sob controle local. O modelo de dados já está normalizado para aceitar sincronização em nuvem e login Google Workspace sem migração forçada.
            </p>
          </div>

          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-500">ID de Instância</span>
              <span className="font-mono text-neutral-400 text-[10px]">
                aur_sec_9942a_sp
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-500">Contrato de Privacidade</span>
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                AGENTS.md V2
              </span>
            </div>
          </div>
        </div>

        {/* Regional & System Preferences */}
        <div className="p-6 rounded-3xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs space-y-6">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-900 dark:text-white">
              Preferências
            </h3>
          </div>

          <div className="space-y-4">
            {/* Theme Toggle Button */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-[#14171E] border border-neutral-200/80 dark:border-[#202530]">
              <div className="flex items-center gap-2 text-xs">
                {theme === 'dark' ? (
                  <Moon className="w-4 h-4 text-indigo-400" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500" />
                )}
                <span className="font-medium text-neutral-800 dark:text-neutral-200">
                  Tema da Interface
                </span>
              </div>
              <button
                onClick={onToggleTheme}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#202530] border border-neutral-200 dark:border-[#2A313E] text-xs font-semibold text-neutral-900 dark:text-white shadow-xs cursor-pointer hover:opacity-90"
              >
                {theme === 'dark' ? 'Modo Escuro' : 'Modo Claro'}
              </button>
            </div>

            {/* Locale Info */}
            <div className="flex items-center justify-between text-xs px-2">
              <span className="text-neutral-500">Moeda Principal</span>
              <span className="font-mono font-bold text-neutral-900 dark:text-white">
                BRL (R$)
              </span>
            </div>
            <div className="flex items-center justify-between text-xs px-2">
              <span className="text-neutral-500">Fuso Horário</span>
              <span className="font-mono text-neutral-700 dark:text-neutral-300">
                America/Sao_Paulo (UTC-3)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Data Management & Backup Controls */}
      <div className="p-6 rounded-3xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-900 dark:text-white">
          Soberania de Dados & Backup
        </h3>
        <p className="text-xs text-neutral-500">
          Você detém a propriedade irrestrita sobre seus dados. Exporte ou restaure suas informações a qualquer momento em formato JSON estruturado.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            onClick={handleExportBackup}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-semibold shadow-xs hover:opacity-90 transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar Backup Completo</span>
          </button>

          <button
            onClick={onResetData}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-100 dark:bg-[#14171E] border border-neutral-200 dark:border-[#202530] text-neutral-700 dark:text-neutral-300 text-xs font-semibold hover:text-neutral-900 dark:hover:text-white transition-all cursor-pointer"
          >
            <span>Restaurar Demonstração Padrão</span>
          </button>
        </div>
      </div>
    </div>
  );
};
