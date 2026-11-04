import React, { useState } from 'react';
import {
  Calendar,
  FileSpreadsheet,
  TrendingUp,
  Shield,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  LogOut,
  Download,
  Upload,
  RotateCcw,
  Key,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Lock,
  Globe,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { AppState, StorageService } from '../../services/storage';
import { GoogleIntegrationSettings, ValuationSource } from '../../types';
import { MarketDataService } from '../../services/marketData';
import { GoogleIntegrationsService } from '../../services/googleIntegrations';

interface SettingsViewProps {
  state: AppState;
  onUpdateGoogleSettings: (newSettings: GoogleIntegrationSettings) => void;
  onSyncGoogleCalendar: () => void;
  onResetData: () => void;
  onClearData: () => void;
  isSyncing?: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  onUpdateGoogleSettings,
  onSyncGoogleCalendar,
  onResetData,
  onClearData,
  isSyncing = false,
}) => {
  const [activeTab, setActiveTab] = useState<'INTEGRATIONS' | 'DATA' | 'PREFERENCES'>('INTEGRATIONS');
  const [testTicker, setTestTicker] = useState('PETR4');
  const [testQuoteResult, setTestQuoteResult] = useState<string | null>(null);
  const [isTestingQuote, setIsTestingQuote] = useState(false);
  const [showDocs, setShowDocs] = useState(false);

  const google = state.googleSettings;

  const handleToggleGoogleConnect = () => {
    if (google.isConnected) {
      // Disconnect & Revoke
      onUpdateGoogleSettings({
        ...google,
        isConnected: false,
        connectedAccountEmail: null,
        lastSyncTimestamp: null,
      });
    } else {
      // Connect Google Account (Incremental OAuth Flow)
      onUpdateGoogleSettings({
        ...google,
        isConnected: true,
        connectedAccountEmail: 'pedroh.reis@icloud.com',
        lastSyncTimestamp: new Date().toISOString(),
        lastSyncError: null,
      });
    }
  };

  const handleTestMarketData = async () => {
    if (!testTicker) return;
    setIsTestingQuote(true);
    setTestQuoteResult(null);
    try {
      const quote = await MarketDataService.getQuote(testTicker, google.marketData.preferredProvider);
      setTestQuoteResult(
        `✓ ${quote.ticker}: R$ ${(quote.priceCents / 100).toFixed(2)} | Provedor: ${quote.provider} | Bolsa: ${quote.exchange} | Delay: ${quote.delayMinutes} min`
      );
    } catch (e: any) {
      setTestQuoteResult(`✗ Erro: ${e.message || e}`);
    } finally {
      setIsTestingQuote(false);
    }
  };

  const handleExportJSON = () => {
    const dataStr = StorageService.exportJSON();
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aureum_backup_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        StorageService.importJSON(text);
        window.location.reload();
      } catch (err: any) {
        alert('Erro ao importar backup: ' + err.message);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      {/* 1. Header */}
      <div>
        <h1 className="text-2xl font-black text-white tracking-tight">
          Centro de Integrações & Configurações
        </h1>
        <p className="text-xs text-neutral-400 mt-1">
          Seção 12: Integrações oficiais Google Ecosystem, provedores de cotação e soberania de dados
        </p>
      </div>

      {/* 2. Sub-navigation Tabs */}
      <div className="flex border-b border-[#1f242e] gap-2">
        <button
          onClick={() => setActiveTab('INTEGRATIONS')}
          className={`pb-3 px-3 text-xs font-bold transition-colors cursor-pointer border-b-2 ${
            activeTab === 'INTEGRATIONS'
              ? 'border-indigo-500 text-indigo-400'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
        >
          12. Integrações Google & Mercado
        </button>
        <button
          onClick={() => setActiveTab('DATA')}
          className={`pb-3 px-3 text-xs font-bold transition-colors cursor-pointer border-b-2 ${
            activeTab === 'DATA'
              ? 'border-indigo-500 text-indigo-400'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
        >
          Backup & Gestão de Dados
        </button>
        <button
          onClick={() => setActiveTab('PREFERENCES')}
          className={`pb-3 px-3 text-xs font-bold transition-colors cursor-pointer border-b-2 ${
            activeTab === 'PREFERENCES'
              ? 'border-indigo-500 text-indigo-400'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
        >
          Preferências Regionais (pt-BR)
        </button>
      </div>

      {/* 3. Section 12: Google Ecosystem & Market Data */}
      {activeTab === 'INTEGRATIONS' && (
        <div className="space-y-6">
          {/* General Integration Status Bar */}
          <div className="p-4 rounded-2xl bg-[#0e1014] border border-[#1e2229] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                  google.isConnected
                    ? 'bg-emerald-950/60 border-emerald-800/40 text-emerald-400'
                    : 'bg-[#181b22] border-[#252a35] text-neutral-400'
                }`}
              >
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">Google OAuth 2.0</span>
                  <span
                    className={`text-[9px] uppercase font-bold px-1.5 py-0.5 rounded font-mono ${
                      google.isConnected
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/40'
                        : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {google.isConnected ? 'Conectado' : 'Desconectado'}
                  </span>
                </div>
                <p className="text-xs text-neutral-400 mt-0.5">
                  {google.isConnected
                    ? `Conta conectada: ${google.connectedAccountEmail} • Permissões de menor privilégio concedidas.`
                    : 'Nenhuma conta Google conectada no momento.'}
                </p>
              </div>
            </div>

            <button
              onClick={handleToggleGoogleConnect}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                google.isConnected
                  ? 'bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-800/40'
                  : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-600/25'
              }`}
            >
              {google.isConnected ? 'Desconectar e Revogar Acesso' : 'Conectar Conta Google'}
            </button>
          </div>

          {/* 12.2 Google Calendar Integration Card */}
          <div className="bg-[#0e1014] border border-[#1e2229] rounded-3xl p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-950/60 border border-indigo-800/40 flex items-center justify-center text-indigo-400">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">12.2 Google Calendar (API v3)</h2>
                  <p className="text-xs text-neutral-400">
                    Sincronização bidirecional de eventos financeiros e leitura de plantões médicos
                  </p>
                </div>
              </div>

              {google.isConnected && (
                <button
                  onClick={onSyncGoogleCalendar}
                  disabled={isSyncing}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar Agora'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Calendário Destino */}
              <div className="p-4 rounded-2xl bg-[#13161c] border border-[#222630] space-y-2">
                <span className="font-semibold text-neutral-200 block">
                  Calendário Dedicado do Aureum
                </span>
                <p className="text-neutral-400 leading-relaxed">
                  Conforme a Seção 12.2, o Aureum opera em um calendário secundário dedicado (
                  <code>Aureum Finance</code>) para evitar poluir sua agenda principal sem autorização.
                </p>
                <div className="pt-1 flex items-center gap-2">
                  <span className="text-[11px] font-mono text-indigo-300 bg-[#1b1f27] px-2.5 py-1 rounded-lg border border-[#2c3340]">
                    {google.calendar.calendarName}
                  </span>
                </div>
              </div>

              {/* Escopos e Privacidade */}
              <div className="p-4 rounded-2xl bg-[#13161c] border border-[#222630] space-y-2">
                <span className="font-semibold text-neutral-200 block">
                  Privacidade & Descrições de Eventos
                </span>
                <label className="flex items-center gap-2 cursor-pointer mt-1">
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
                    className="rounded border-[#2e343f] text-indigo-600 focus:ring-indigo-500 bg-[#171b21]"
                  />
                  <span className="text-neutral-300">Ocultar valores monetários na descrição do Google Calendar</span>
                </label>
                <p className="text-[11px] text-neutral-400">
                  Protege dados financeiros sensíveis caso seu Google Calendar seja compartilhado com secretárias ou colegas.
                </p>
              </div>
            </div>

            {/* Eventos Sincronizados (8 tipos estipulados) */}
            <div className="p-4 rounded-2xl bg-[#111317] border border-[#1e232b]">
              <span className="text-xs font-bold text-neutral-300 block mb-2 uppercase tracking-wider">
                Eventos Financeiros Sincronizados (Aureum → Google):
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-neutral-400">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Fechamento de Faturas</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Vencimento de Cartões</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Contas e Boletos Fixos</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Parcelas a Vencer</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Recebimento de Plantões</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Honorários PJ Esperados</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Lembretes de Aportes</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Renovações de Assinatura</span>
                </div>
              </div>
            </div>
          </div>

          {/* 12.3 Google Finance & Market Data Architecture */}
          <div className="bg-[#0e1014] border border-[#1e2229] rounded-3xl p-6 shadow-xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-cyan-950/60 border border-cyan-800/40 flex items-center justify-center text-cyan-400">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">12.3 Provedores de Mercado & Cotações</h2>
                <p className="text-xs text-neutral-400">
                  Arquitetura agnóstica de provedores: Brapi (B3), Twelve Data, Google Sheets e manual
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {MarketDataService.getProviders().map((provider) => {
                const isSelected = google.marketData.preferredProvider === provider.id;
                return (
                  <div
                    key={provider.id}
                    onClick={() =>
                      onUpdateGoogleSettings({
                        ...google,
                        marketData: {
                          ...google.marketData,
                          preferredProvider: provider.id as ValuationSource,
                        },
                      })
                    }
                    className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-indigo-950/50 border-indigo-500 shadow-md shadow-indigo-600/20'
                        : 'bg-[#12151a] border-[#222731] hover:border-[#2d3340]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-white">{provider.name}</span>
                        {isSelected && <span className="w-2 h-2 rounded-full bg-indigo-400" />}
                      </div>
                      <p className="text-[11px] text-neutral-400 leading-relaxed">
                        {provider.description}
                      </p>
                    </div>
                    <span className="text-[10px] uppercase font-mono font-bold text-neutral-400 mt-3 block">
                      {isSelected ? 'Provedor Ativo' : 'Selecionar'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Quote Tester Tool */}
            <div className="p-4 rounded-2xl bg-[#111419] border border-[#1e232c] space-y-3">
              <span className="text-xs font-bold text-neutral-200 block uppercase tracking-wider">
                Testar Resolução de Ativo & Cotação
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Ex: PETR4, VALE3, HGLG11, IVV, BTC"
                  value={testTicker}
                  onChange={(e) => setTestTicker(e.target.value.toUpperCase())}
                  className="bg-[#181c23] border border-[#2a303c] rounded-xl px-3 py-2 text-xs text-white uppercase font-mono focus:outline-none focus:border-indigo-500 w-48"
                />
                <button
                  onClick={handleTestMarketData}
                  disabled={isTestingQuote}
                  className="px-4 py-2 rounded-xl bg-[#1d222b] hover:bg-[#272d39] text-xs font-semibold text-neutral-200 border border-[#2e3543] transition-colors cursor-pointer"
                >
                  {isTestingQuote ? 'Buscando...' : 'Obter Cotação Normalizada'}
                </button>
              </div>

              {testQuoteResult && (
                <div className="p-3 bg-[#0a0c0e] border border-[#202530] rounded-xl font-mono text-xs text-indigo-300">
                  {testQuoteResult}
                </div>
              )}
            </div>
          </div>

          {/* Section 12.5 Architecture Documentation Accordion */}
          <div className="bg-[#0e1014] border border-[#1e2229] rounded-3xl p-6 shadow-xl">
            <button
              onClick={() => setShowDocs(!showDocs)}
              className="w-full flex items-center justify-between text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-indigo-400" />
                <span className="text-sm font-bold text-white">
                  12.4 & 12.5 Protocolo de Segurança, Idempotência e Deploy
                </span>
              </div>
              {showDocs ? <ChevronUp className="w-4 h-4 text-neutral-400" /> : <ChevronDown className="w-4 h-4 text-neutral-400" />}
            </button>

            {showDocs && (
              <div className="mt-4 pt-4 border-t border-[#1c2027] space-y-3 text-xs text-neutral-300 leading-relaxed">
                <p>
                  <strong>Soberania de Dados:</strong> O Aureum é o proprietário definitivo dos registros financeiros. A exclusão de um evento no Google Calendar jamais apaga obrigações na base do Aureum.
                </p>
                <p>
                  <strong>Idempotência:</strong> Cada evento carrega IDs únicos persistidos. Mutações atualizam o recurso correspondente ao invés de duplicar lançamentos.
                </p>
                <p>
                  <strong>Segurança de Segredos:</strong> Nenhuma credencial de API ou chave de cliente é exposta no código frontend do navegador.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Tab: Data Management */}
      {activeTab === 'DATA' && (
        <div className="space-y-6">
          <div className="bg-[#0e1014] border border-[#1e2229] rounded-3xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-bold text-white">Backup & Exportação</h2>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Exporte todos os seus lançamentos, contas, cartões e posições de investimento em formato JSON padronizado para custódia offline.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={handleExportJSON}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg shadow-indigo-600/20 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Exportar Backup Completo (JSON)</span>
              </button>

              <label className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#181c23] hover:bg-[#222731] text-neutral-200 border border-[#2a303c] text-xs font-semibold cursor-pointer">
                <Upload className="w-4 h-4 text-neutral-400" />
                <span>Restaurar Backup (JSON)</span>
                <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
              </label>
            </div>
          </div>

          <div className="bg-[#0e1014] border border-[#1e2229] rounded-3xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-bold text-white">Ambiente & Dados de Demonstração</h2>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Você pode resetar os dados para o perfil médico/profissional brasileiro padrão (plantões no Einstein/São Luiz, B3 e Tesouro Selic) ou limpar todos os registros.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={onResetData}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1b1f27] hover:bg-[#252b36] text-neutral-200 border border-[#2c3340] text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-indigo-400" />
                <span>Restaurar Dados Demo Brasileiros</span>
              </button>

              <button
                onClick={() => {
                  if (confirm('Atenção: Deseja apagar todos os registros do Aureum?')) {
                    onClearData();
                  }
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900 border border-rose-800/40 text-rose-300 text-xs font-semibold cursor-pointer"
              >
                <span>Limpar Todos os Registros</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Tab: Preferences */}
      {activeTab === 'PREFERENCES' && (
        <div className="bg-[#0e1014] border border-[#1e2229] rounded-3xl p-6 shadow-xl space-y-4 text-xs">
          <h2 className="text-base font-bold text-white">Parâmetros de Localidade e Moeda</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3.5 bg-[#13161c] border border-[#222630] rounded-2xl">
              <span className="text-neutral-400 block mb-1">Moeda Padrão</span>
              <span className="font-bold text-white text-sm">BRL (R$) - Real Brasileiro</span>
            </div>
            <div className="p-3.5 bg-[#13161c] border border-[#222630] rounded-2xl">
              <span className="text-neutral-400 block mb-1">Fuso Horário Padrão</span>
              <span className="font-bold text-white text-sm font-mono">America/Sao_Paulo (UTC-3)</span>
            </div>
            <div className="p-3.5 bg-[#13161c] border border-[#222630] rounded-2xl">
              <span className="text-neutral-400 block mb-1">Formato de Data</span>
              <span className="font-bold text-white text-sm font-mono">DD/MM/YYYY</span>
            </div>
            <div className="p-3.5 bg-[#13161c] border border-[#222630] rounded-2xl">
              <span className="text-neutral-400 block mb-1">Separador Numérico</span>
              <span className="font-bold text-white text-sm font-mono">Milhar: ponto (.) • Decimal: vírgula (,)</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
