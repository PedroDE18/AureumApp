import React, { useState, useEffect } from 'react';
import { X, RefreshCw, Upload, FileSpreadsheet, ClipboardPaste } from 'lucide-react';
import { InvestmentEngineSettings } from '../../types';
import {
  GOOGLE_SHEETS_CSV_TEMPLATE,
  parseFlexibleDecimal,
} from '../../services/marketDataService';
import { formatDateBR, formatNumberBR } from '../../domain/investmentEngine';

interface MarketSettingsModalProps {
  isOpen: boolean;
  settings: InvestmentEngineSettings;
  isSyncing: boolean;
  onClose: () => void;
  onSaveSettings: (updates: Partial<InvestmentEngineSettings>) => void;
  onSyncNow: (overrideCsvUrl?: string) => Promise<void> | void;
  onImportCsvText: (csvText: string) => { ok: boolean; message: string };
}

export const MarketSettingsModal: React.FC<MarketSettingsModalProps> = ({
  isOpen,
  settings,
  isSyncing,
  onClose,
  onSaveSettings,
  onSyncNow,
  onImportCsvText,
}) => {
  const [selicInput, setSelicInput] = useState('');
  const [csvUrlInput, setCsvUrlInput] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedCsv, setPastedCsv] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelicInput(formatNumberBR(settings.selicAnnualPct, 2));
    setCsvUrlInput(settings.sheetsCsvUrl || '');
    setError(null);
    setImportFeedback(null);
    setPastedCsv('');
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedSelic = parseFlexibleDecimal(selicInput);
    if (parsedSelic === null || parsedSelic <= 0 || parsedSelic > 50) {
      setError('Informe uma Taxa Selic anual válida (ex.: 14,25).');
      return;
    }

    const trimmedUrl = csvUrlInput.trim();
    if (trimmedUrl) {
      try {
        const u = new URL(trimmedUrl);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') {
          throw new Error('invalid');
        }
      } catch {
        setError('A URL do Google Sheets deve começar com https:// ou http://.');
        return;
      }
    }

    const selicChanged = Math.abs(parsedSelic - settings.selicAnnualPct) > 0.0001;
    const urlChanged = trimmedUrl !== (settings.sheetsCsvUrl || '').trim();
    onSaveSettings({
      selicAnnualPct: parsedSelic,
      selicSource: selicChanged ? 'MANUAL' : settings.selicSource,
      selicUpdatedAt: selicChanged ? new Date().toISOString() : settings.selicUpdatedAt,
      sheetsCsvUrl: trimmedUrl,
    });
    if (trimmedUrl && urlChanged) {
      void onSyncNow(trimmedUrl);
    }
    onClose();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      const result = onImportCsvText(text);
      setImportFeedback({ ok: result.ok, text: result.message });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyPastedCsv = () => {
    if (!pastedCsv.trim()) {
      setImportFeedback({ ok: false, text: 'Cole o conteúdo CSV antes de importar.' });
      return;
    }
    const result = onImportCsvText(pastedCsv);
    setImportFeedback({ ok: result.ok, text: result.message });
    if (result.ok) {
      setPastedCsv('');
      setShowPasteBox(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="market-settings-title"
        className="w-full max-w-2xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
          <div>
            <h3
              id="market-settings-title"
              className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]"
            >
              Fontes de Mercado (BCB Selic & Google Sheets CSV)
            </h3>
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
              Sem dados fictícios silenciosos: em caso de falha de rede, os últimos valores salvos são preservados.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações de mercado"
            className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-5">
          {/* Selic Section */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="settings-selic"
                className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5]"
              >
                Taxa Selic Meta Anual (% a.a.) — Gatilho &gt; 12,00%
              </label>
              <span className="text-[11px] font-mono text-[#6E6E73] dark:text-[#8E8E93]">
                Fonte: {settings.selicSource} · Atualizado em {formatDateBR(settings.selicUpdatedAt, true)}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                id="settings-selic"
                type="text"
                value={selicInput}
                onChange={(e) => setSelicInput(e.target.value)}
                placeholder="14,25"
                className="w-36 bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums"
              />
              <button
                type="button"
                onClick={() => onSyncNow(csvUrlInput.trim())}
                disabled={isSyncing}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar BCB + Sheets Agora'}</span>
              </button>
            </div>
          </div>

          {/* Google Sheets URL */}
          <div className="space-y-2">
            <label
              htmlFor="settings-sheets-url"
              className="block text-xs font-semibold text-[#111111] dark:text-[#F5F5F5]"
            >
              Link da Planilha Google Sheets (Publicar na Web CSV ou link da planilha compartilhada)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="settings-sheets-url"
                type="url"
                value={csvUrlInput}
                onChange={(e) => setCsvUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/.../edit ou .../pub?output=csv"
                className="flex-1 bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-xs text-[#111111] dark:text-[#F5F5F5] font-mono"
              />
              <button
                type="button"
                disabled={isSyncing || !csvUrlInput.trim()}
                onClick={() => {
                  onSaveSettings({ sheetsCsvUrl: csvUrlInput.trim() });
                  void onSyncNow(csvUrlInput.trim());
                }}
                className="px-3 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40"
              >
                Testar & Sincronizar
              </button>
            </div>
            <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
              Links <span className="font-mono">/edit</span> e <span className="font-mono">/pubhtml</span> são convertidos automaticamente para CSV (endpoint compatível com CORS).
            </p>
          </div>

          {/* Direct CSV Import / Paste (Guaranteed Fallback — Works Offline & With Private Sheets) */}
          <div className="p-4 rounded-xl bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93]" />
                <div>
                  <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5] block">
                    Importação Direta de CSV (Planilha Privada / Arquivo .csv)
                  </span>
                  <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                    Carregue o arquivo baixado do Google Sheets ou cole o texto CSV diretamente.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#222225] transition-colors cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importar .csv</span>
                  <input
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setShowPasteBox((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-white dark:hover:bg-[#18181B] transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Colar CSV</span>
                </button>
              </div>
            </div>

            {showPasteBox && (
              <div className="space-y-2 pt-1">
                <textarea
                  rows={5}
                  value={pastedCsv}
                  onChange={(e) => setPastedCsv(e.target.value)}
                  placeholder={'ticker,preco,pvp,ultimo_dividendo_cota,data_com\nDIVD11,R$ 56.72,NaN,0.00,28/12/2026\nMXRF11,R$ 8.50,0.95,0.00,30/12/2026'}
                  className="w-full bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg p-2.5 text-xs font-mono text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleApplyPastedCsv}
                    className="px-3.5 py-1.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                  >
                    Aplicar CSV Colado
                  </button>
                </div>
              </div>
            )}

            {importFeedback && (
              <p
                className={`text-xs font-medium ${
                  importFeedback.ok
                    ? 'text-[#166534] dark:text-[#4ADE80]'
                    : 'text-[#991B1B] dark:text-[#F87171]'
                }`}
              >
                {importFeedback.text}
              </p>
            )}
          </div>

          {/* Exact CSV Template Table */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5] block">
              Estrutura esperada da planilha CSV
            </span>
            <div className="overflow-x-auto border border-[#E5E5E0] dark:border-[#222225] rounded-lg">
              <table className="w-full text-left text-[11px] font-mono">
                <thead className="bg-[#F7F7F5] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93]">
                  <tr>
                    {GOOGLE_SHEETS_CSV_TEMPLATE.headers.map((h) => (
                      <th key={h} className="px-2.5 py-2 border-b border-[#E5E5E0] dark:border-[#222225]">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E0] dark:divide-[#222225]">
                  {GOOGLE_SHEETS_CSV_TEMPLATE.sampleRows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-2.5 py-1.5 text-[#111111] dark:text-[#F5F5F5] whitespace-nowrap">
                          {cell || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[11px] text-[#6E6E73] dark:text-[#8E8E93] pt-1">
              {GOOGLE_SHEETS_CSV_TEMPLATE.instructions.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>

          {error && (
            <p className="text-xs text-[#991B1B] dark:text-[#F87171] font-medium">{error}</p>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white text-xs font-medium cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
            >
              Salvar Configurações
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
