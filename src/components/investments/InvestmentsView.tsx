import React, { useState } from 'react';
import {
  TrendingUp,
  RefreshCw,
  FileSpreadsheet,
  Edit3,
  Sparkles,
  Layers,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import { InvestmentAsset, AssetClass, ValuationSource } from '../../types';
import {
  formatCurrency,
  calculatePortfolioAllocation,
  ASSET_CLASS_META,
} from '../../domain/financial';
import { MarketDataService } from '../../services/marketData';

interface InvestmentsViewProps {
  state: AppState;
  onUpdateAssetValuation: (assetId: string, newPriceCents: number, provenanceSource: ValuationSource) => void;
  onRefreshAllQuotes: () => void;
  isRefreshing?: boolean;
}

export const InvestmentsView: React.FC<InvestmentsViewProps> = ({
  state,
  onUpdateAssetValuation,
  onRefreshAllQuotes,
  isRefreshing = false,
}) => {
  const allocation = calculatePortfolioAllocation(state.investments);
  const [selectedAsset, setSelectedAsset] = useState<InvestmentAsset | null>(null);
  const [showSheetsTemplate, setShowSheetsTemplate] = useState(false);
  const [manualPriceInput, setManualPriceInput] = useState('');

  // Antigravity Spherical Pie Visualization Calculations
  // Total circumference for outer orbital ring
  const orbitalRadius = 105;
  const orbitalCircumference = 2 * Math.PI * orbitalRadius;

  let cumulativeOffset = 0;
  const svgSegments = allocation.segments
    .filter((s) => s.percentage > 0)
    .map((seg) => {
      const strokeLength = (seg.percentage / 100) * orbitalCircumference;
      const strokeDasharray = `${strokeLength} ${orbitalCircumference}`;
      const strokeDashoffset = -cumulativeOffset;
      cumulativeOffset += strokeLength;

      return {
        ...seg,
        strokeDasharray,
        strokeDashoffset,
      };
    });

  const sheetsTemplate = MarketDataService.getGoogleSheetsTemplate();

  const handleSaveManualPrice = (asset: InvestmentAsset) => {
    const parsed = parseFloat(manualPriceInput.replace(/\./g, '').replace(',', '.'));
    if (isNaN(parsed) || parsed <= 0) return;
    const cents = Math.round(parsed * 100);
    onUpdateAssetValuation(asset.id, cents, 'MANUAL');
    setSelectedAsset(null);
    setManualPriceInput('');
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
            Investimentos & Custódia
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Alocação patrimonial, custódia e proveniência auditável de cotações.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowSheetsTemplate(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-100 dark:bg-[#14171d] border border-neutral-200 dark:border-[#252a34] text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Modelo Google Sheets</span>
          </button>

          <button
            onClick={onRefreshAllQuotes}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow-sm transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Atualizando...' : 'Atualizar Cotações'}</span>
          </button>
        </div>
      </div>

      {/* Signature Antigravity Spherical Visualization & Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Full Illuminated Antigravity Sphere / Globe */}
        <div className="lg:col-span-5 bg-white dark:bg-[#08090C] border border-neutral-200 dark:border-[#1E222A] rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center relative overflow-hidden shadow-xs">
          {/* Antigravity Ethereal Radial Atmosphere Glow */}
          <div className="absolute w-72 h-72 rounded-full bg-gradient-to-tr from-indigo-500/15 via-violet-500/10 to-cyan-500/10 blur-3xl pointer-events-none" />

          {/* Glowing Planetary Body */}
          <div className="relative w-72 h-72 flex items-center justify-center animate-in zoom-in-95 duration-700">
            {/* SVG Complete Sphere with Layered Depth & Segment Bands */}
            <svg className="w-full h-full -rotate-90 transform drop-shadow-md" viewBox="0 0 260 260">
              <defs>
                {/* Radial Gradient for Complete Sphere Body */}
                <radialGradient id="antigravityCore" cx="45%" cy="45%" r="65%">
                  <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.85" />
                  <stop offset="40%" stopColor="#312E81" stopOpacity="0.95" />
                  <stop offset="85%" stopColor="#0F172A" stopOpacity="1" />
                  <stop offset="100%" stopColor="#020617" stopOpacity="1" />
                </radialGradient>

                {/* Light Mode Radial Core */}
                <radialGradient id="antigravityCoreLight" cx="45%" cy="45%" r="65%">
                  <stop offset="0%" stopColor="#818CF8" stopOpacity="0.25" />
                  <stop offset="50%" stopColor="#C7D2FE" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#EEF2FF" stopOpacity="0.8" />
                </radialGradient>

                {/* Subtle Inner Glow */}
                <filter id="sphereGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              {/* Complete Sphere Solid Body (The full illuminated sphere, not just empty donut) */}
              <circle
                cx="130"
                cy="130"
                r="95"
                className="fill-[url(#antigravityCoreLight)] dark:fill-[url(#antigravityCore)]"
                filter="url(#sphereGlow)"
              />

              {/* Internal Concentric Gravitational Rings */}
              <circle
                cx="130"
                cy="130"
                r="65"
                className="stroke-neutral-300/40 dark:stroke-indigo-400/20"
                strokeWidth="1"
                strokeDasharray="4 6"
                fill="none"
              />
              <circle
                cx="130"
                cy="130"
                r="40"
                className="stroke-neutral-300/30 dark:stroke-cyan-400/20"
                strokeWidth="1"
                fill="none"
              />

              {/* Outer Background Orbital Track */}
              <circle
                cx="130"
                cy="130"
                r={orbitalRadius}
                className="stroke-neutral-200 dark:stroke-[#181C24]"
                strokeWidth="16"
                fill="none"
              />

              {/* Data-driven Asset Class Orbital Arcs */}
              {svgSegments.map((seg) => (
                <circle
                  key={seg.assetClass}
                  cx="130"
                  cy="130"
                  r={orbitalRadius}
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={seg.strokeDasharray}
                  strokeDashoffset={seg.strokeDashoffset}
                  strokeLinecap="round"
                  fill="none"
                  className="transition-all duration-1000 hover:opacity-90 cursor-pointer"
                />
              ))}
            </svg>

            {/* Central KPI Gravitational Core */}
            <div className="absolute flex flex-col items-center justify-center text-center p-4 z-10 pointer-events-none">
              <span className="text-[10px] uppercase font-bold tracking-widest text-neutral-500 dark:text-neutral-400">
                Custódia Total
              </span>
              <span className="text-2xl sm:text-3xl font-extrabold text-neutral-900 dark:text-white font-mono tracking-tight mt-0.5">
                {formatCurrency(allocation.totalPortfolioValueCents)}
              </span>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1 font-mono">
                <TrendingUp className="w-3.5 h-3.5" />
                +{allocation.totalReturnPct}% retorno
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 mt-4 text-[11px] text-neutral-500 dark:text-neutral-400">
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            <span>Esfera Antigravity de Alocação de Ativos</span>
          </div>
        </div>

        {/* Right: Allocation Classes Breakdown */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] rounded-3xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-neutral-100 dark:border-[#1E222A] pb-3 mb-4">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
                Distribuição por Classe de Ativo
              </h2>
              <span className="text-xs font-mono text-neutral-500">
                {allocation.segments.length} classes
              </span>
            </div>

            <div className="space-y-3">
              {allocation.segments.map((seg) => (
                <div
                  key={seg.assetClass}
                  className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-[#14171E] border border-neutral-200/80 dark:border-[#202530] flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
                      style={{ backgroundColor: seg.color }}
                    />
                    <div>
                      <div className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                        {seg.label}
                      </div>
                      <div className="text-[11px] text-neutral-400">
                        {seg.assetCount} {seg.assetCount === 1 ? 'ativo' : 'ativos'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-bold text-neutral-900 dark:text-white font-mono block">
                      {formatCurrency(seg.totalValueCents)}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-neutral-500 dark:text-neutral-400">
                      {seg.percentage}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Portfolio Totals Footer */}
          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-neutral-100 dark:border-[#1E222A] mt-4">
            <div className="bg-neutral-50 dark:bg-[#14171E] p-3.5 rounded-xl border border-neutral-200/80 dark:border-[#202530]">
              <span className="text-[10px] text-neutral-400 block font-medium">Custo de Aquisição</span>
              <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 font-mono">
                {formatCurrency(allocation.totalCostBasisCents)}
              </span>
            </div>
            <div className="bg-neutral-50 dark:bg-[#14171E] p-3.5 rounded-xl border border-neutral-200/80 dark:border-[#202530]">
              <span className="text-[10px] text-neutral-400 block font-medium">Lucro Não-Realizado</span>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                +{formatCurrency(allocation.totalUnrealizedGainCents)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Holdings Table & Valuation Provenance */}
      <div className="bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] rounded-3xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-neutral-100 dark:border-[#1E222A] pb-3">
          <div>
            <h2 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
              Posição Individual & Proveniência de Cotações
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Cotações com carimbo de data/hora, fonte auditável e distinção de estimativas.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-100 dark:border-[#1E222A] text-neutral-400 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-3">Ativo / Ticker</th>
                <th className="py-2.5 px-3">Classe</th>
                <th className="py-2.5 px-3 text-right">Qtd</th>
                <th className="py-2.5 px-3 text-right">Preço Unit.</th>
                <th className="py-2.5 px-3 text-right">Total Atual</th>
                <th className="py-2.5 px-3 text-right">Ganho/Perda</th>
                <th className="py-2.5 px-3">Fonte</th>
                <th className="py-2.5 px-3 text-right">Ajustar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-[#171a21]">
              {state.investments.map((asset) => {
                const totalValue = Math.round(asset.quantity * asset.currentPriceCents);
                const gain = totalValue - asset.costBasisCents;
                const gainPct =
                  asset.costBasisCents > 0
                    ? Number(((gain / asset.costBasisCents) * 100).toFixed(2))
                    : 0;

                return (
                  <tr key={asset.id} className="hover:bg-neutral-50 dark:hover:bg-[#12151b] transition-colors">
                    <td className="py-3 px-3">
                      <div className="font-bold text-neutral-900 dark:text-white font-mono">{asset.ticker}</div>
                      <div className="text-[11px] text-neutral-400 truncate max-w-[150px]">
                        {asset.name}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-neutral-100 dark:bg-[#161a22] text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-[#262c37]">
                        {ASSET_CLASS_META[asset.assetClass]?.label || asset.assetClass}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-neutral-700 dark:text-neutral-300">
                      {asset.quantity}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-neutral-700 dark:text-neutral-200">
                      {formatCurrency(asset.currentPriceCents)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold font-mono text-neutral-900 dark:text-white">
                      {formatCurrency(totalValue)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      <span className={gain >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-rose-600 dark:text-rose-400 font-semibold'}>
                        {gain >= 0 ? '+' : ''}
                        {gainPct}%
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded font-mono bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700">
                        {asset.provenance.source}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => {
                          setSelectedAsset(asset);
                          setManualPriceInput((asset.currentPriceCents / 100).toFixed(2));
                        }}
                        className="p-1 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1a1e27] transition-colors cursor-pointer"
                        title="Ajustar Cotação Manualmente"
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
          <div className="w-full max-w-sm bg-white dark:bg-[#0e1115] border border-neutral-200 dark:border-[#252a34] rounded-2xl p-5 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
              Ajustar Cotação de {selectedAsset.ticker}
            </h3>
            <p className="text-xs text-neutral-500">
              Insira o preço unitário atualizado. O Aureum registrará proveniência "MANUAL" com o carimbo de data e hora atual.
            </p>
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">Preço Unitário (R$)</label>
              <input
                type="text"
                value={manualPriceInput}
                onChange={(e) => setManualPriceInput(e.target.value)}
                className="w-full bg-neutral-50 dark:bg-[#181c22] border border-neutral-200 dark:border-[#292f3a] rounded-xl px-3 py-2 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setSelectedAsset(null)}
                className="flex-1 py-2 rounded-xl bg-neutral-100 dark:bg-[#161a22] text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={() => handleSaveManualPrice(selectedAsset)}
                className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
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
          <div className="w-full max-w-2xl bg-white dark:bg-[#0c0e12] border border-neutral-200 dark:border-[#252a35] rounded-3xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-[#1c2027]">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-base font-bold text-neutral-900 dark:text-white">
                  Modelo Oficial Google Sheets (GOOGLEFINANCE)
                </h3>
              </div>
              <button
                onClick={() => setShowSheetsTemplate(false)}
                className="text-neutral-400 hover:text-neutral-900 dark:hover:text-white text-xs cursor-pointer"
              >
                Fechar
              </button>
            </div>

            <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              Você pode conectar uma planilha do Google contendo suas cotações calculadas via fórmulas <code>GOOGLEFINANCE()</code>.
            </p>

            <div className="overflow-x-auto border border-neutral-200 dark:border-[#222731] rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 dark:bg-[#14171d] text-neutral-500 text-[10px] uppercase font-bold">
                  <tr>
                    {sheetsTemplate.headers.map((h) => (
                      <th key={h} className="p-2 border-b border-neutral-200 dark:border-[#222731]">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-[#181c23] font-mono text-[11px]">
                  {sheetsTemplate.sampleRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-neutral-50 dark:hover:bg-[#12151b]">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="p-2 text-neutral-800 dark:text-neutral-200">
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
                onClick={() => setShowSheetsTemplate(false)}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs cursor-pointer"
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
