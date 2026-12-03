import React, { useState, useMemo } from 'react';
import {
  RefreshCw,
  FileSpreadsheet,
  Edit3,
  X,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import { InvestmentAsset, ValuationSource } from '../../types';
import {
  formatCurrency,
  ASSET_CLASS_META,
} from '../../domain/financial';
import { buildInvestmentsFlowGraph } from '../../domain/flowGraph';
import { MarketDataService } from '../../services/marketData';
import { InvestmentsFlowGraph } from './InvestmentsFlowGraph';
import { TabType } from '../Navigation';

interface InvestmentsViewProps {
  state: AppState;
  onUpdateAssetValuation: (assetId: string, newPriceCents: number, provenanceSource: ValuationSource) => void;
  onRefreshAllQuotes: () => void;
  onNavigateTab?: (tab: TabType) => void;
  isRefreshing?: boolean;
}

export const InvestmentsView: React.FC<InvestmentsViewProps> = ({
  state,
  onUpdateAssetValuation,
  onRefreshAllQuotes,
  onNavigateTab,
  isRefreshing = false,
}) => {
  const flowData = useMemo(
    () => buildInvestmentsFlowGraph(state.investments),
    [state.investments]
  );

  const [selectedAsset, setSelectedAsset] = useState<InvestmentAsset | null>(null);
  const [showSheetsTemplate, setShowSheetsTemplate] = useState(false);
  const [manualPriceInput, setManualPriceInput] = useState('');

  const sheetsTemplate = MarketDataService.getGoogleSheetsTemplate();

  const openManualPriceEditor = (asset: InvestmentAsset) => {
    setSelectedAsset(asset);
    setManualPriceInput((asset.currentPriceCents / 100).toFixed(2));
  };

  const handleSaveManualPrice = (asset: InvestmentAsset) => {
    const parsed = parseFloat(manualPriceInput.replace(/\./g, '').replace(',', '.'));
    if (isNaN(parsed) || parsed <= 0) return;
    const cents = Math.round(parsed * 100);
    onUpdateAssetValuation(asset.id, cents, 'MANUAL');
    setSelectedAsset(null);
    setManualPriceInput('');
  };

  return (
    <div className="space-y-8 pb-24 md:pb-8 animate-swiss">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
            Investimentos & Custódia
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowSheetsTemplate(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
            <span>Modelo Sheets</span>
          </button>

          <button
            type="button"
            onClick={onRefreshAllQuotes}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Atualizando...' : 'Atualizar Cotações'}</span>
          </button>
        </div>
      </div>

      {/* Summary Quantitative Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Valor de Mercado
          </span>
          <div className="text-2xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
            {formatCurrency(flowData.totalValueCents)}
          </div>
          <span className="text-xs text-[#98989D] dark:text-[#636366] mt-1 block">
            {flowData.assets.length} posições em {flowData.classes.length} classes
          </span>
        </div>

        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Custo de Aquisição
          </span>
          <div className="text-2xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
            {formatCurrency(flowData.totalCostBasisCents)}
          </div>
          <span className="text-xs text-[#98989D] dark:text-[#636366] mt-1 block">
            Capital alocado líquido
          </span>
        </div>

        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Resultado Não-Realizado
          </span>
          <div
            className={`text-2xl font-semibold font-mono tabular-nums mt-2 ${
              flowData.totalUnrealizedGainCents >= 0
                ? 'text-[#166534] dark:text-[#4ADE80]'
                : 'text-[#991B1B] dark:text-[#F87171]'
            }`}
          >
            {flowData.totalUnrealizedGainCents >= 0 ? '+' : ''}
            {formatCurrency(flowData.totalUnrealizedGainCents)}
          </div>
          <span className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-1 block font-mono tabular-nums">
            Retorno: {flowData.totalReturnPct >= 0 ? '+' : ''}
            {flowData.totalReturnPct}%
          </span>
        </div>
      </div>

      {/* Sober Swiss Investments Flow Graph (Replaces Sci-Fi Orb) */}
      <InvestmentsFlowGraph
        data={flowData}
        onNavigateFluxo={onNavigateTab ? () => onNavigateTab('fluxo') : undefined}
        onSelectAssetId={(id) => {
          const found = state.investments.find((a) => a.id === id);
          if (found) openManualPriceEditor(found);
        }}
      />

      {/* High-Density Swiss Holdings Table */}
      <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-4">
        <div className="pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
          <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
            Posição Individual & Proveniência
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E5E0] dark:border-[#222225] text-[#6E6E73] dark:text-[#8E8E93] font-medium">
                <th className="py-2.5 pr-3">Ativo</th>
                <th className="py-2.5 px-3">Classe</th>
                <th className="py-2.5 px-3 text-right">Qtd</th>
                <th className="py-2.5 px-3 text-right">Preço Unit.</th>
                <th className="py-2.5 px-3 text-right">Total Atual</th>
                <th className="py-2.5 px-3 text-right">Retorno</th>
                <th className="py-2.5 px-3">Fonte</th>
                <th className="py-2.5 pl-3 text-right">Ajustar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E0] dark:divide-[#222225]">
              {state.investments.map((asset) => {
                const totalValue = Math.round(asset.quantity * asset.currentPriceCents);
                const gain = totalValue - asset.costBasisCents;
                const gainPct =
                  asset.costBasisCents > 0
                    ? Number(((gain / asset.costBasisCents) * 100).toFixed(2))
                    : 0;

                return (
                  <tr
                    key={asset.id}
                    className="hover:bg-[#F7F7F5] dark:hover:bg-[#161618] transition-colors"
                  >
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono">
                        {asset.ticker}
                      </div>
                      <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate max-w-[180px]">
                        {asset.name}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[#6E6E73] dark:text-[#8E8E93] whitespace-nowrap">
                      {ASSET_CLASS_META[asset.assetClass]?.label || asset.assetClass}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]">
                      {asset.quantity}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]">
                      {formatCurrency(asset.currentPriceCents)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]">
                      {formatCurrency(totalValue)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <span
                        className={
                          gain >= 0
                            ? 'text-[#166534] dark:text-[#4ADE80] font-medium'
                            : 'text-[#991B1B] dark:text-[#F87171] font-medium'
                        }
                      >
                        {gain >= 0 ? '+' : ''}
                        {gainPct}%
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-[#6E6E73] dark:text-[#8E8E93] whitespace-nowrap">
                      {asset.provenance.source} ·{' '}
                      {new Date(asset.provenance.valuationTimestamp).toLocaleDateString('pt-BR')}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => openManualPriceEditor(asset)}
                        aria-label={`Ajustar cotação de ${asset.ticker}`}
                        className="p-1.5 rounded-lg text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white hover:bg-[#EBEBE6] dark:hover:bg-[#222225] transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Price Modal */}
      {selectedAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                Cotação de {selectedAsset.ticker}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedAsset(null)}
                aria-label="Fechar modal"
                className="p-1 text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
              Insira o preço unitário atualizado. O registro será marcado com proveniência MANUAL e data atual.
            </p>
            <div>
              <label htmlFor="manual-price" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                Preço Unitário (R$)
              </label>
              <input
                id="manual-price"
                type="text"
                value={manualPriceInput}
                onChange={(e) => setManualPriceInput(e.target.value)}
                className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5] font-mono tabular-nums"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedAsset(null)}
                className="flex-1 py-2 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleSaveManualPrice(selectedAsset)}
                className="flex-1 py-2 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
              >
                Salvar Cotação
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google Sheets Template Modal */}
      {showSheetsTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
              <h3 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                Modelo Google Sheets (GOOGLEFINANCE)
              </h3>
              <button
                type="button"
                onClick={() => setShowSheetsTemplate(false)}
                className="text-[#6E6E73] hover:text-[#111111] dark:hover:text-white text-xs cursor-pointer"
              >
                Fechar
              </button>
            </div>

            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
              Conecte uma planilha do Google contendo suas cotações calculadas via fórmulas <code className="font-mono">GOOGLEFINANCE()</code>.
            </p>

            <div className="overflow-x-auto border border-[#E5E5E0] dark:border-[#222225] rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F7F5] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93] font-medium">
                  <tr>
                    {sheetsTemplate.headers.map((h) => (
                      <th key={h} className="p-2.5 border-b border-[#E5E5E0] dark:border-[#222225]">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E0] dark:divide-[#222225] font-mono text-[11px]">
                  {sheetsTemplate.sampleRows.map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="p-2.5 text-[#111111] dark:text-[#F5F5F5]">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowSheetsTemplate(false)}
                className="w-full py-2.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] font-semibold text-xs cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
