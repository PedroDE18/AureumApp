import React, { useState, useEffect } from 'react';
import {
  Download,
  Moon,
  Sun,
  Check,
  Edit3,
  X,
} from 'lucide-react';
import { AppState, StorageService } from '../../services/storage';
import { ThemeMode, UserProfile, Currency } from '../../types';

interface PerfilViewProps {
  state: AppState;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onResetData: () => void;
  onClearData: () => void;
  showNotification: (msg: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const PerfilView: React.FC<PerfilViewProps> = ({
  state,
  theme,
  onToggleTheme,
  onUpdateProfile,
  onResetData,
  showNotification,
}) => {
  const profile = state.userProfile;

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [occupation, setOccupation] = useState(profile.occupation);
  const [documentOrCRM, setDocumentOrCRM] = useState(profile.documentOrCRM);
  const [currency, setCurrency] = useState<Currency>(profile.currency);
  const [timezone, setTimezone] = useState(profile.timezone);
  const [locale, setLocale] = useState(profile.locale);

  useEffect(() => {
    setName(profile.name);
    setEmail(profile.email);
    setOccupation(profile.occupation);
    setDocumentOrCRM(profile.documentOrCRM);
    setCurrency(profile.currency);
    setTimezone(profile.timezone);
    setLocale(profile.locale);
  }, [profile]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onUpdateProfile({
      ...profile,
      name: name.trim(),
      email: email.trim(),
      occupation: occupation.trim(),
      documentOrCRM: documentOrCRM.trim(),
      currency,
      timezone,
      locale,
      theme,
    });
    setIsEditing(false);
  };

  const handleCancelEdit = () => {
    setName(profile.name);
    setEmail(profile.email);
    setOccupation(profile.occupation);
    setDocumentOrCRM(profile.documentOrCRM);
    setCurrency(profile.currency);
    setTimezone(profile.timezone);
    setLocale(profile.locale);
    setIsEditing(false);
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
    showNotification('Backup exportado em JSON.');
  };

  return (
    <div className="space-y-8 pb-24 md:pb-8 animate-swiss">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
            Perfil & Sessão
          </h1>
        </div>

        {!isEditing && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors w-fit cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Editar Perfil</span>
          </button>
        )}
      </div>

      {/* Main Profile Editor / Identity Card */}
      <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-6">
        <div className="flex items-center gap-4 pb-5 border-b border-[#E5E5E0] dark:border-[#222225]">
          <div className="w-14 h-14 rounded-full bg-[#111111] dark:bg-[#27272A] text-white dark:text-[#F5F5F5] flex items-center justify-center font-mono font-semibold text-lg shrink-0">
            {getInitials(isEditing ? name : profile.name)}
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[#111111] dark:text-[#F5F5F5] truncate">
              {profile.name}
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] font-mono truncate">
              {profile.email} · {profile.documentOrCRM || 'Sem registro'}
            </p>
          </div>
        </div>

        {isEditing ? (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                  Nome Completo
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                />
              </div>

              <div>
                <label htmlFor="prof-email" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                  E-mail
                </label>
                <input
                  id="prof-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                />
              </div>

              <div>
                <label htmlFor="prof-occ" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                  Ocupação / Atividade
                </label>
                <input
                  id="prof-occ"
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                />
              </div>

              <div>
                <label htmlFor="prof-doc" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                  Registro Profissional (CRM / CNPJ / CPF)
                </label>
                <input
                  id="prof-doc"
                  type="text"
                  value={documentOrCRM}
                  onChange={(e) => setDocumentOrCRM(e.target.value)}
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono text-[#111111] dark:text-[#F5F5F5]"
                />
              </div>

              <div>
                <label htmlFor="prof-currency" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                  Moeda Principal
                </label>
                <select
                  id="prof-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono text-[#111111] dark:text-[#F5F5F5]"
                >
                  <option value="BRL">BRL (R$)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>

              <div>
                <label htmlFor="prof-tz" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                  Fuso Horário
                </label>
                <select
                  id="prof-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono text-[#111111] dark:text-[#F5F5F5]"
                >
                  <option value="America/Sao_Paulo">America/Sao_Paulo (UTC-3)</option>
                  <option value="America/Manaus">America/Manaus (UTC-4)</option>
                  <option value="America/Fortaleza">America/Fortaleza (UTC-3)</option>
                  <option value="Europe/Lisbon">Europe/Lisbon (UTC+0)</option>
                  <option value="America/New_York">America/New_York (UTC-5)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E5E0] dark:border-[#222225]">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93] text-xs font-medium cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar</span>
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Salvar Alterações</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
            <div>
              <span className="text-[#6E6E73] dark:text-[#8E8E93] block">Ocupação</span>
              <span className="font-medium text-[#111111] dark:text-[#F5F5F5] mt-1 block">
                {profile.occupation}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-[#8E8E93] block">Registro</span>
              <span className="font-mono font-medium text-[#111111] dark:text-[#F5F5F5] mt-1 block">
                {profile.documentOrCRM}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-[#8E8E93] block">Moeda & Locale</span>
              <span className="font-mono font-medium text-[#111111] dark:text-[#F5F5F5] mt-1 block">
                {profile.currency} · {profile.locale}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-[#8E8E93] block">Fuso Horário</span>
              <span className="font-mono font-medium text-[#111111] dark:text-[#F5F5F5] mt-1 block">
                {profile.timezone}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Two-Column: Aparência & Sessão / Soberania */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
          <h3 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
            Aparência & Sessão
          </h3>

          <div className="flex items-center justify-between py-3 border-t border-b border-[#E5E5E0] dark:border-[#222225]">
            <div className="flex items-center gap-2 text-xs text-[#111111] dark:text-[#F5F5F5] font-medium">
              {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              <span>Tema da Interface</span>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="px-3 py-1.5 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] cursor-pointer"
            >
              {theme === 'dark' ? 'Modo Escuro' : 'Modo Claro'}
            </button>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="font-medium text-[#111111] dark:text-[#F5F5F5]">
              Persistência Local (Pronto para Autenticação)
            </div>
            <p className="text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
              Seus registros permanecem sob controle local no navegador, com modelo normalizado pronto para futura sincronização em nuvem e autenticação.
            </p>
          </div>
        </section>

        <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
          <h3 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
            Soberania de Dados & Backup
          </h3>

          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
            Exporte todos os seus lançamentos, contas, metas e custódia em formato JSON aberto a qualquer momento.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleExportBackup}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar JSON</span>
            </button>

            <button
              type="button"
              onClick={onResetData}
              className="px-4 py-2 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] cursor-pointer"
            >
              Restaurar Dados Padrão
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
