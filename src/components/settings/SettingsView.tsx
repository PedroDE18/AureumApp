import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  LogOut,
  KeyRound,
  Download,
  Upload,
  RotateCcw,
  RefreshCw,
  Calendar,
  TrendingUp,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';
import { AppState, StorageService } from '../../services/storage';
import {
  FrictionFeedbackItem,
  GoogleIntegrationSettings,
  InvestmentEngineSettings,
  ValuationSource,
} from '../../types';
import { MarketDataService } from '../../services/marketData';
import {
  EncryptedVaultDocument,
  VAULT_MIN_PASSPHRASE_LENGTH,
} from '../../domain/vaultCrypto';
import { formatVaultTimestamp } from '../../services/vaultService';
import { VaultSyncStatus } from '../Header';
import { FeedbackBacklogView } from '../feedback/FeedbackBacklogView';

export type SettingsSubTab = 'VAULT' | 'INTEGRATIONS' | 'FEEDBACK' | 'PREFERENCES';

interface SettingsViewProps {
  state: AppState;
  ownerEmail: string;
  vaultMeta: EncryptedVaultDocument | null;
  vaultSyncStatus: VaultSyncStatus;
  vaultSyncError: string | null;
  onSaveVaultNow: () => Promise<void>;
  onLockVault: () => void;
  onSignOut: () => Promise<void>;
  onRotateVaultPassphrase: (newPassphrase: string) => Promise<void>;
  onImportState: (imported: AppState) => void;
  onUpdateGoogleSettings: (newSettings: GoogleIntegrationSettings) => void;
  onSyncGoogleCalendar: () => void;
  onUpdateEngineSettings: (updates: Partial<InvestmentEngineSettings>) => void;
  onSyncMarketData: (overrideCsvUrl?: string) => Promise<void>;
  onImportMarketCsvText: (csvText: string) => { ok: boolean; message: string };
  onResetData: () => void;
  onClearData: () => void;
  onAddFeedbackItem: (item: FrictionFeedbackItem) => void;
  onUpdateFeedbackItem: (item: FrictionFeedbackItem) => void;
  onDeleteFeedbackItem: (itemId: string) => void;
  initialSubTab?: SettingsSubTab;
  showNotification: (msg: string) => void;
  isSyncing?: boolean;
  isSyncingMarket?: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  ownerEmail,
  vaultMeta,
  vaultSyncStatus,
  vaultSyncError,
  onSaveVaultNow,
  onLockVault,
  onSignOut,
  onRotateVaultPassphrase,
  onImportState,
  onUpdateGoogleSettings,
  onSyncGoogleCalendar,
  onUpdateEngineSettings,
  onSyncMarketData,
  onImportMarketCsvText,
  onResetData,
  onClearData,
  onAddFeedbackItem,
  onUpdateFeedbackItem,
  onDeleteFeedbackItem,
  initialSubTab = 'VAULT',
  showNotification,
  isSyncing = false,
  isSyncingMarket = false,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsSubTab>(initialSubTab);

  useEffect(() => {
    setActiveTab(initialSubTab);
  }, [initialSubTab]);

  const openFeedbackCount = (state.feedbackItems || []).filter(
    (item) => item.status !== 'RESOLVIDO'
  ).length;

  // Key rotation form state
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);

  // Two-step inline clear confirmation (no window.confirm)
  const [confirmClearArmed, setConfirmClearArmed] = useState(false);

  // Market data quote tester & Google Sheets CSV bridge
  const [testTicker, setTestTicker] = useState('WRLD11');
  const [testQuoteResult, setTestQuoteResult] = useState<string | null>(null);
  const [isTestingQuote, setIsTestingQuote] = useState(false);
  const [sheetsUrlDraft, setSheetsUrlDraft] = useState(state.investmentEngine.sheetsCsvUrl || '');
  const [sheetsImportFeedback, setSheetsImportFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const google = state.googleSettings;

  const handleRotateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRotateError(null);
    if (newPass.length < VAULT_MIN_PASSPHRASE_LENGTH) {
      setRotateError(`A nova chave deve ter no mínimo ${VAULT_MIN_PASSPHRASE_LENGTH} caracteres.`);
      return;
    }
    if (newPass !== confirmPass) {
      setRotateError('As chaves digitadas não conferem.');
      return;
    }

    setIsRotating(true);
    try {
      await onRotateVaultPassphrase(newPass);
      setNewPass('');
      setConfirmPass('');
    } catch (err: unknown) {
      setRotateError(err instanceof Error ? err.message : 'Erro ao rotacionar chave do cofre.');
    } finally {
      setIsRotating(false);
    }
  };

  const handleExportJSON = () => {
    const dataStr = StorageService.exportJSON(state);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aureum_backup_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showNotification('Backup JSON exportado localmente.');
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const imported = StorageService.parseImportedJSON(text);
        onImportState(imported);
      } catch (err: unknown) {
        showNotification(
          `Erro ao importar backup: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleTestMarketData = async () => {
    if (!testTicker) return;
    setIsTestingQuote(true);
    setTestQuoteResult(null);
    try {
      const quote = await MarketDataService.getQuote(testTicker, google.marketData.preferredProvider);
      setTestQuoteResult(
        `✓ ${quote.ticker}: R$ ${(quote.priceCents / 100).toFixed(2).replace('.', ',')} · Provedor: ${quote.provider} · Bolsa: ${quote.exchange}`
      );
    } catch (e: unknown) {
      setTestQuoteResult(`✗ Erro: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setIsTestingQuote(false);
    }
  };

  return (
    <div className="space-y-8 pb-24 md:pb-8 animate-swiss">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
            Cofre & Ajustes
          </h1>
          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-1">
            Segurança criptográfica ponta a ponta, acesso exclusivo e backups
          </p>
        </div>

        {/* Sub-tabs */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EBEBE6] dark:bg-[#18181B] w-fit">
          {(
            [
              { id: 'VAULT', label: 'Cofre & Nuvem' },
              { id: 'INTEGRATIONS', label: 'Integrações' },
              {
                id: 'FEEDBACK',
                label:
                  openFeedbackCount > 0
                    ? `Atritos (${openFeedbackCount})`
                    : 'Atritos & Melhorias',
              },
              { id: 'PREFERENCES', label: 'Localidade' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
                  : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: COFRE CRIPTOGRAFADO, ACESSO ÚNICO & BACKUP                  */}
      {/* ================================================================= */}
      {activeTab === 'VAULT' && (
        <div className="space-y-6">
          {/* Vault Status Card */}
          <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#166534] dark:text-[#4ADE80] shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                    Cofre Firebase Criptografado (Uso Único)
                  </h2>
                  <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
                    Proprietário verificado:{' '}
                    <span className="font-mono text-[#111111] dark:text-[#F5F5F5]">
                      {ownerEmail}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onSaveVaultNow}
                  disabled={vaultSyncStatus === 'SAVING'}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${vaultSyncStatus === 'SAVING' ? 'animate-spin' : ''}`}
                  />
                  <span>{vaultSyncStatus === 'SAVING' ? 'Salvando...' : 'Salvar Agora'}</span>
                </button>

                <button
                  type="button"
                  onClick={onLockVault}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Bloquear Cofre</span>
                </button>

                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DC2626]/35 text-xs font-medium text-[#991B1B] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sair</span>
                </button>
              </div>
            </div>

            {vaultSyncError && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#DC2626]/30 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{vaultSyncError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="p-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225]">
                <span className="text-[#6E6E73] dark:text-[#8E8E93] block">Criptografia</span>
                <span className="font-mono font-semibold text-[#111111] dark:text-[#F5F5F5] mt-1 block">
                  {vaultMeta?.cipherAlgorithm || 'AES-256-GCM'}
                </span>
              </div>
              <div className="p-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225]">
                <span className="text-[#6E6E73] dark:text-[#8E8E93] block">Derivação de Chave</span>
                <span className="font-mono font-semibold text-[#111111] dark:text-[#F5F5F5] mt-1 block">
                  PBKDF2 · {(vaultMeta?.kdfIterations ?? 310000).toLocaleString('pt-BR')}×
                </span>
              </div>
              <div className="p-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225]">
                <span className="text-[#6E6E73] dark:text-[#8E8E93] block">Revisão na Nuvem</span>
                <span className="font-mono font-semibold text-[#111111] dark:text-[#F5F5F5] mt-1 block">
                  #{vaultMeta?.revision ?? 1}
                </span>
              </div>
              <div className="p-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225]">
                <span className="text-[#6E6E73] dark:text-[#8E8E93] block">Última Gravação</span>
                <span className="font-mono font-semibold text-[#111111] dark:text-[#F5F5F5] mt-1 block">
                  {formatVaultTimestamp(vaultMeta?.updatedAt)}
                </span>
              </div>
            </div>

            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
              Todos os registros financeiros são criptografados localmente com vetor de inicialização
              aleatório (IV) a cada salvamento antes de sair do navegador. A chave derivada permanece
              apenas em memória RAM e o acesso ao banco de dados é bloqueado no servidor para
              qualquer conta diferente de <span className="font-mono">{ownerEmail}</span>.
            </p>
          </section>

          {/* Key Rotation & Backup Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Passphrase Rotation */}
            <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
                <KeyRound className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93]" />
                <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                  Alterar Chave do Cofre
                </h2>
              </div>

              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                Gera um novo salt criptográfico e recriptografa imediatamente todos os dados no
                Firestore com a nova chave.
              </p>

              <form onSubmit={handleRotateSubmit} className="space-y-3">
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder={`Nova chave (mín. ${VAULT_MIN_PASSPHRASE_LENGTH} caracteres)`}
                    className="w-full px-3 py-2 pr-10 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Ocultar chave' : 'Mostrar chave'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6E6E73] cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <input
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  placeholder="Confirmar nova chave"
                  className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
                />

                {rotateError && (
                  <p className="text-xs text-[#991B1B] dark:text-[#FCA5A5]">{rotateError}</p>
                )}

                <button
                  type="submit"
                  disabled={isRotating || !newPass}
                  className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
                >
                  {isRotating ? 'Recriptografando...' : 'Atualizar Chave na Nuvem'}
                </button>
              </form>
            </section>

            {/* Backup & Data Reset */}
            <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
              <div className="pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
                <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                  Backup Offline & Reinicialização
                </h2>
              </div>

              <div className="space-y-3">
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                  Exporte uma cópia JSON para guarda offline ou importe um backup anterior (será
                  criptografado automaticamente na nuvem).
                </p>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportJSON}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exportar JSON</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Importar JSON</span>
                    <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E5E5E0] dark:border-[#222225] space-y-2.5">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
                  Reinicializar Base do Cofre
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onResetData}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Carregar Dados Demo</span>
                  </button>

                  {!confirmClearArmed ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClearArmed(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DC2626]/35 text-xs font-medium text-[#991B1B] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Zerar Registros</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClearData();
                          setConfirmClearArmed(false);
                        }}
                        className="px-3 py-2 rounded-lg bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirmar limpeza total
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearArmed(false)}
                        className="px-2.5 py-2 text-xs text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: INTEGRAÇÕES GOOGLE & MERCADO                                */}
      {/* ================================================================= */}
      {activeTab === 'INTEGRATIONS' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
              <div className="flex items-center gap-3">
                <Calendar className="w-5 h-5 text-[#6E6E73] dark:text-[#8E8E93]" />
                <div>
                  <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                    Google Calendar (Calendário Financeiro)
                  </h2>
                  <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                    Calendário secundário dedicado ({google.calendar.calendarName})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onSyncGoogleCalendar}
                disabled={isSyncing || !google.isConnected}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar Eventos'}</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#111111] dark:text-[#F5F5F5]">
                <input
                  type="checkbox"
                  checked={google.calendar.privacyPreservingDescriptions}
                  onChange={(e) =>
                    onUpdateGoogleSettings({
                      ...google,
                      calendar: {
                        ...google.calendar,
                        privacyPreservingDescriptions: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-[#D4D4CE] dark:border-[#3F3F46] accent-[#111111] dark:accent-[#F5F5F5]"
                />
                <span>Ocultar valores monetários na descrição do Google Calendar</span>
              </label>

              <button
                type="button"
                onClick={() =>
                  onUpdateGoogleSettings({
                    ...google,
                    isConnected: !google.isConnected,
                    connectedAccountEmail: !google.isConnected ? ownerEmail : null,
                    lastSyncTimestamp: !google.isConnected ? new Date().toISOString() : null,
                  })
                }
                className="px-3 py-1.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] cursor-pointer"
              >
                {google.isConnected ? 'Desconectar Calendário' : 'Ativar Sincronização'}
              </button>
            </div>
          </section>

          {/* Google Sheets CSV Bridge (Motor de Aportes) */}
          <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="w-5 h-5 text-[#6E6E73] dark:text-[#8E8E93]" />
                <div>
                  <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                    Google Sheets (Motor de Aportes CSV)
                  </h2>
                  <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                    Sincronize cotações, P/VP e proventos via link do Google Sheets ou importando o arquivo .csv
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>Importar .csv</span>
                <input
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                      const res = onImportMarketCsvText(String(ev.target?.result || ''));
                      setSheetsImportFeedback({ ok: res.ok, text: res.message });
                    };
                    reader.readAsText(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-2.5">
              <label
                htmlFor="settings-integrations-sheets-url"
                className="block text-xs font-medium text-[#111111] dark:text-[#F5F5F5]"
              >
                URL da Planilha (Publicar na Web CSV ou link compartilhado)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="settings-integrations-sheets-url"
                  type="url"
                  value={sheetsUrlDraft}
                  onChange={(e) => setSheetsUrlDraft(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/.../edit ou .../pub?output=csv"
                  className="flex-1 px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs font-mono text-[#111111] dark:text-[#F5F5F5]"
                />
                <button
                  type="button"
                  disabled={isSyncingMarket}
                  onClick={() => {
                    const trimmed = sheetsUrlDraft.trim();
                    onUpdateEngineSettings({ sheetsCsvUrl: trimmed });
                    void onSyncMarketData(trimmed);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingMarket ? 'animate-spin' : ''}`} />
                  <span>{isSyncingMarket ? 'Sincronizando...' : 'Salvar & Sincronizar'}</span>
                </button>
              </div>
              <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                Aceita links <span className="font-mono">/edit</span>, <span className="font-mono">/pubhtml</span> ou <span className="font-mono">/pub?output=csv</span>. Colunas esperadas: <span className="font-mono">ticker, preco, pvp, ultimo_dividendo_cota, data_com</span>.
              </p>

              {sheetsImportFeedback && (
                <p
                  className={`text-xs font-medium ${
                    sheetsImportFeedback.ok
                      ? 'text-[#166534] dark:text-[#4ADE80]'
                      : 'text-[#991B1B] dark:text-[#F87171]'
                  }`}
                >
                  {sheetsImportFeedback.text}
                </p>
              )}

              {state.investmentEngine.lastMarketSyncError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-[#FEF3C7]/40 dark:bg-[#291E08]/50 border border-[#F59E0B]/30 text-xs text-[#92400E] dark:text-[#FCD34D]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{state.investmentEngine.lastMarketSyncError}</span>
                </div>
              )}
            </div>
          </section>

          <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
              <TrendingUp className="w-5 h-5 text-[#6E6E73] dark:text-[#8E8E93]" />
              <div>
                <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                  Provedores de Mercado & Cotações
                </h2>
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                  Selic oficial via API BCB (SGS 432) e cotações via CSV publicado do Google Sheets
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {MarketDataService.getProviders().map((provider) => {
                const isSelected = google.marketData.preferredProvider === provider.id;
                return (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() =>
                      onUpdateGoogleSettings({
                        ...google,
                        marketData: {
                          ...google.marketData,
                          preferredProvider: provider.id as ValuationSource,
                        },
                      })
                    }
                    className={`p-4 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-[#F7F7F5] dark:bg-[#18181B] border-[#111111] dark:border-[#F5F5F5]'
                        : 'bg-white dark:bg-[#0F0F10] border-[#E5E5E0] dark:border-[#222225] hover:bg-[#F7F7F5] dark:hover:bg-[#141416]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5]">
                          {provider.name}
                        </span>
                        {isSelected && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] dark:text-[#4ADE80]" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                        {provider.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <input
                type="text"
                value={testTicker}
                onChange={(e) => setTestTicker(e.target.value.toUpperCase())}
                placeholder="Ex: WRLD11, DIVD11"
                className="px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs font-mono uppercase text-[#111111] dark:text-[#F5F5F5] w-40"
              />
              <button
                type="button"
                onClick={handleTestMarketData}
                disabled={isTestingQuote}
                className="px-3.5 py-2 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] cursor-pointer"
              >
                {isTestingQuote ? 'Consultando...' : 'Testar Provedor'}
              </button>
              {testQuoteResult && (
                <span className="text-xs font-mono text-[#6E6E73] dark:text-[#8E8E93]">
                  {testQuoteResult}
                </span>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: ATRITOS & MELHORIAS (BACKLOG IN-APP P/ AGY / IA)           */}
      {/* ================================================================= */}
      {activeTab === 'FEEDBACK' && (
        <FeedbackBacklogView
          items={state.feedbackItems || []}
          onAddItem={onAddFeedbackItem}
          onUpdateItem={onUpdateFeedbackItem}
          onDeleteItem={onDeleteFeedbackItem}
          showNotification={showNotification}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 4: LOCALIDADE                                                  */}
      {/* ================================================================= */}
      {activeTab === 'PREFERENCES' && (
        <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-4 text-xs">
          <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
            Parâmetros Regionais (Brasil)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225]">
              <span className="text-[#6E6E73] dark:text-[#8E8E93] block mb-1">Moeda Padrão</span>
              <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                BRL (R$) — Real Brasileiro
              </span>
            </div>
            <div className="p-4 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225]">
              <span className="text-[#6E6E73] dark:text-[#8E8E93] block mb-1">Fuso Horário</span>
              <span className="font-semibold font-mono text-[#111111] dark:text-[#F5F5F5]">
                America/Sao_Paulo (UTC-3)
              </span>
            </div>
            <div className="p-4 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225]">
              <span className="text-[#6E6E73] dark:text-[#8E8E93] block mb-1">Formato de Data</span>
              <span className="font-semibold font-mono text-[#111111] dark:text-[#F5F5F5]">
                dd/MM/yyyy
              </span>
            </div>
            <div className="p-4 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225]">
              <span className="text-[#6E6E73] dark:text-[#8E8E93] block mb-1">Precisão Financeira</span>
              <span className="font-semibold font-mono text-[#111111] dark:text-[#F5F5F5]">
                Inteiros em centavos (zero float)
              </span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
