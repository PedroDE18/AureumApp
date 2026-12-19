import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { FinancialAccount, FixedPortfolioTicker, InvestmentAsset } from '../../types';
import {
  FIXED_UNIVERSE,
  calcularProventoLiquido,
  formatPctBR,
} from '../../domain/investmentEngine';
import { formatCurrency, parseCurrencyToCents } from '../../domain/financial';

export type OperationModalTab = 'BUY' | 'SELL' | 'RF_CONTRIBUTION' | 'DIVIDEND';

export interface OperationSubmitPayload {
  kind: OperationModalTab;
  ticker: FixedPortfolioTicker;
  date: string; // YYYY-MM-DD
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  accountId?: string;
  directToFunnel?: boolean; // For SELL
  grossPerShareCents?: number; // For DIVIDEND
  notes?: string;
}

interface InvestmentOperationModalProps {
  isOpen: boolean;
  initialTab?: OperationModalTab;
  initialTicker?: FixedPortfolioTicker;
  investments: InvestmentAsset[];
  accounts?: FinancialAccount[];
  onClose: () => void;
  onSubmit: (payload: OperationSubmitPayload) => void;
}

const EXCHANGE_TICKERS: FixedPortfolioTicker[] = ['WRLD11', 'DIVD11', 'MXRF11', 'BTLG11', 'SNEL11'];
const DIVIDEND_TICKERS: FixedPortfolioTicker[] = ['DIVD11', 'MXRF11', 'BTLG11', 'SNEL11'];

export const InvestmentOperationModal: React.FC<InvestmentOperationModalProps> = ({
  isOpen,
  initialTab = 'BUY',
  initialTicker,
  investments,
  accounts = [],
  onClose,
  onSubmit,
}) => {
  const bankAccounts = accounts.filter((a) => a.type !== 'CREDIT_CARD');
  const preferredAccount =
    bankAccounts.find((a) => a.ownership === 'PF' && /ita[uú]/i.test(`${a.name} ${a.institution}`)) ||
    bankAccounts.find((a) => a.isDefault) ||
    bankAccounts.find((a) => a.ownership === 'PF') ||
    bankAccounts[0];
  const [selectedAccountId, setSelectedAccountId] = useState(preferredAccount?.id || '');
  const todayIso = new Date().toISOString().slice(0, 10);

  const [tab, setTab] = useState<OperationModalTab>(initialTab);
  const [ticker, setTicker] = useState<FixedPortfolioTicker>(initialTicker || 'WRLD11');
  const [date, setDate] = useState(todayIso);
  const [quantityInput, setQuantityInput] = useState('10');
  const [unitPriceInput, setUnitPriceInput] = useState('');
  const [rfAmountInput, setRfAmountInput] = useState('');
  const [directToFunnel, setDirectToFunnel] = useState(true); // Marcado por padrão!
  const [divInputMode, setDivInputMode] = useState<'PER_SHARE' | 'TOTAL'>('PER_SHARE');
  const [divPerShareInput, setDivPerShareInput] = useState('');
  const [divTotalInput, setDivTotalInput] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const getAsset = (t: FixedPortfolioTicker) => investments.find((a) => a.ticker === t);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setError(null);
    setDate(todayIso);
    setNotes('');
    setDirectToFunnel(true);

    const targetTicker: FixedPortfolioTicker =
      initialTab === 'RF_CONTRIBUTION'
        ? 'RF'
        : initialTab === 'DIVIDEND'
        ? initialTicker && DIVIDEND_TICKERS.includes(initialTicker)
          ? initialTicker
          : 'DIVD11'
        : initialTicker && EXCHANGE_TICKERS.includes(initialTicker)
        ? initialTicker
        : 'WRLD11';

    setTicker(targetTicker);
    const asset = getAsset(targetTicker);
    if (asset && targetTicker !== 'RF') {
      setUnitPriceInput((asset.currentPriceCents / 100).toFixed(2).replace('.', ','));
      setDivPerShareInput(
        asset.lastDividendPerShareCents
          ? (asset.lastDividendPerShareCents / 100).toFixed(2).replace('.', ',')
          : ''
      );
    }
    setQuantityInput('10');
    setRfAmountInput('');
    setDivTotalInput('');
  }, [isOpen, initialTab, initialTicker]);

  // Sync default price when ticker changes inside modal
  const handleSelectTicker = (next: FixedPortfolioTicker) => {
    setTicker(next);
    setError(null);
    const asset = getAsset(next);
    if (asset && next !== 'RF') {
      setUnitPriceInput((asset.currentPriceCents / 100).toFixed(2).replace('.', ','));
      setDivPerShareInput(
        asset.lastDividendPerShareCents
          ? (asset.lastDividendPerShareCents / 100).toFixed(2).replace('.', ',')
          : ''
      );
    }
  };

  if (!isOpen) return null;

  const currentAsset = getAsset(ticker);
  const currentShares = currentAsset?.quantity ?? 0;

  // Live previews
  const parsedQty = Math.max(0, Math.floor(Number(quantityInput.replace(',', '.')) || 0));
  const parsedPriceCents = parseCurrencyToCents(unitPriceInput);
  const orderTotalCents = parsedQty * parsedPriceCents;

  const parsedDivPerShareCents = parseCurrencyToCents(divPerShareInput);
  const parsedDivGrossCents =
    divInputMode === 'PER_SHARE'
      ? Math.round(parsedDivPerShareCents * currentShares)
      : parseCurrencyToCents(divTotalInput);
  const divPreview =
    tab === 'DIVIDEND' && DIVIDEND_TICKERS.includes(ticker)
      ? calcularProventoLiquido(ticker, parsedDivGrossCents)
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (tab === 'RF_CONTRIBUTION') {
      const amountCents = parseCurrencyToCents(rfAmountInput);
      if (amountCents <= 0) {
        setError('Informe um valor válido maior que zero para o aporte em Renda Fixa.');
        return;
      }
      onSubmit({
        kind: 'RF_CONTRIBUTION',
        ticker: 'RF',
        date,
        quantity: 1,
        unitPriceCents: amountCents,
        totalCents: amountCents,
        accountId: selectedAccountId || preferredAccount?.id,
        notes: notes.trim() || undefined,
      });
      onClose();
      return;
    }

    if (tab === 'DIVIDEND') {
      if (parsedDivGrossCents <= 0) {
        setError('Informe um valor de dividendo bruto maior que zero.');
        return;
      }
      const perShare =
        divInputMode === 'PER_SHARE'
          ? parsedDivPerShareCents
          : currentShares > 0
          ? Math.round(parsedDivGrossCents / currentShares)
          : 0;
      onSubmit({
        kind: 'DIVIDEND',
        ticker,
        date,
        quantity: currentShares,
        unitPriceCents: perShare,
        totalCents: parsedDivGrossCents,
        accountId: selectedAccountId || preferredAccount?.id,
        grossPerShareCents: perShare,
        notes: notes.trim() || undefined,
      });
      onClose();
      return;
    }

    // BUY or SELL
    if (parsedQty <= 0) {
      setError('Informe uma quantidade inteira de cotas maior que zero.');
      return;
    }
    if (parsedPriceCents <= 0) {
      setError('Informe um preço unitário válido.');
      return;
    }
    if (tab === 'SELL' && parsedQty > currentShares) {
      setError(`Quantidade superior às ${currentShares} cotas disponíveis em carteira.`);
      return;
    }

    onSubmit({
      kind: tab,
      ticker,
      date,
      quantity: parsedQty,
      unitPriceCents: parsedPriceCents,
      totalCents: orderTotalCents,
      accountId: selectedAccountId || preferredAccount?.id,
      directToFunnel: tab === 'SELL' ? directToFunnel : undefined,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="inv-op-modal-title"
        className="w-full max-w-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
          <h3
            id="inv-op-modal-title"
            className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]"
          >
            Registrar Operação na Carteira
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de operação"
            className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4-way Segmented Control */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-lg bg-[#EBEBE6] dark:bg-[#18181B]">
          {(
            [
              { id: 'BUY', label: 'Compra' },
              { id: 'SELL', label: 'Venda' },
              { id: 'RF_CONTRIBUTION', label: 'Aporte RF' },
              { id: 'DIVIDEND', label: 'Dividendo' },
            ] as { id: OperationModalTab; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError(null);
                if (item.id === 'RF_CONTRIBUTION') {
                  setTicker('RF');
                } else if (item.id === 'DIVIDEND' && !DIVIDEND_TICKERS.includes(ticker)) {
                  handleSelectTicker('DIVD11');
                } else if (
                  (item.id === 'BUY' || item.id === 'SELL') &&
                  !EXCHANGE_TICKERS.includes(ticker)
                ) {
                  handleSelectTicker('WRLD11');
                }
              }}
              className={`px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
                  : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* BUY / SELL */}
          {(tab === 'BUY' || tab === 'SELL') && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="op-ticker"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Ativo (Universo Fixo)
                  </label>
                  <select
                    id="op-ticker"
                    value={ticker}
                    onChange={(e) => handleSelectTicker(e.target.value as FixedPortfolioTicker)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono"
                  >
                    {EXCHANGE_TICKERS.map((t) => (
                      <option key={t} value={t}>
                        {t} — {FIXED_UNIVERSE[t].name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="op-date"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Data da Operação
                  </label>
                  <input
                    id="op-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="op-qty"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Cotas Inteiras {tab === 'SELL' && `(Disp.: ${currentShares})`}
                  </label>
                  <input
                    id="op-qty"
                    type="number"
                    min="1"
                    step="1"
                    value={quantityInput}
                    onChange={(e) => setQuantityInput(e.target.value)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="op-price"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Preço Unitário (R$)
                  </label>
                  <input
                    id="op-price"
                    type="text"
                    value={unitPriceInput}
                    onChange={(e) => setUnitPriceInput(e.target.value)}
                    placeholder="0,00"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums"
                  />
                </div>
              </div>

              {tab === 'SELL' && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F7F7F5] dark:bg-[#161618] border border-[#E5E5E0] dark:border-[#222225] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={directToFunnel}
                    onChange={(e) => setDirectToFunnel(e.target.checked)}
                    className="mt-0.5 rounded border-[#D4D4CE] dark:border-[#3F3F46] accent-[#111111] dark:accent-[#F5F5F5]"
                  />
                  <div>
                    <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5] block">
                      Direcionar 100% para o funil de aportes
                    </span>
                    <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] block mt-0.5">
                      Quando marcado, o valor total desta venda entra no cálculo de Caixa Disponível para Aporte do mês.
                    </span>
                  </div>
                </label>
              )}

              <div className="flex items-center justify-between py-2.5 px-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#161618] border border-[#E5E5E0] dark:border-[#222225]">
                <span className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">Total da Operação</span>
                <span className="text-sm font-semibold font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]">
                  {formatCurrency(orderTotalCents)}
                </span>
              </div>
            </>
          )}

          {/* RF CONTRIBUTION */}
          {tab === 'RF_CONTRIBUTION' && (
            <>
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                Registra novo aporte em Renda Fixa de longo prazo (Tesouro Direto / CDBs). A Reserva de Emergência e os Cofrinhos permanecem isolados.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="rf-amount"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Valor do Aporte (R$)
                  </label>
                  <input
                    id="rf-amount"
                    type="text"
                    value={rfAmountInput}
                    onChange={(e) => setRfAmountInput(e.target.value)}
                    placeholder="1.500,00"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rf-date"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Data do Aporte
                  </label>
                  <input
                    id="rf-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono"
                  />
                </div>
              </div>
            </>
          )}

          {/* DIVIDEND */}
          {tab === 'DIVIDEND' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="div-ticker"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Ativo Pagador
                  </label>
                  <select
                    id="div-ticker"
                    value={ticker}
                    onChange={(e) => handleSelectTicker(e.target.value as FixedPortfolioTicker)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono"
                  >
                    {DIVIDEND_TICKERS.map((t) => (
                      <option key={t} value={t}>
                        {t} ({t === 'DIVD11' ? 'Retenção 15% IR' : 'Isento IR PF'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="div-date"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Data-Com / Competência
                  </label>
                  <input
                    id="div-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setDivInputMode('PER_SHARE')}
                  className={`px-3 py-1.5 rounded-md border transition-colors cursor-pointer ${
                    divInputMode === 'PER_SHARE'
                      ? 'bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] border-transparent font-medium'
                      : 'border-[#E5E5E0] dark:border-[#2E2E33] text-[#6E6E73] dark:text-[#8E8E93]'
                  }`}
                >
                  Por cota ({currentShares} cotas)
                </button>
                <button
                  type="button"
                  onClick={() => setDivInputMode('TOTAL')}
                  className={`px-3 py-1.5 rounded-md border transition-colors cursor-pointer ${
                    divInputMode === 'TOTAL'
                      ? 'bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] border-transparent font-medium'
                      : 'border-[#E5E5E0] dark:border-[#2E2E33] text-[#6E6E73] dark:text-[#8E8E93]'
                  }`}
                >
                  Valor total bruto
                </button>
              </div>

              {divInputMode === 'PER_SHARE' ? (
                <div>
                  <label
                    htmlFor="div-per-share"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Provento Bruto por Cota (R$)
                  </label>
                  <input
                    id="div-per-share"
                    type="text"
                    value={divPerShareInput}
                    onChange={(e) => setDivPerShareInput(e.target.value)}
                    placeholder="0,84"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums"
                  />
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="div-total"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Valor Total Bruto Recebido (R$)
                  </label>
                  <input
                    id="div-total"
                    type="text"
                    value={divTotalInput}
                    onChange={(e) => setDivTotalInput(e.target.value)}
                    placeholder="250,00"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums"
                  />
                </div>
              )}

              {divPreview && (
                <div className="p-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#161618] border border-[#E5E5E0] dark:border-[#222225] space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#6E6E73] dark:text-[#8E8E93]">Bruto ({ticker})</span>
                    <span className="font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]">
                      {formatCurrency(divPreview.grossCents)}
                    </span>
                  </div>
                  {ticker === 'DIVD11' && (
                    <div className="flex justify-between text-[#B45309] dark:text-[#FBBF24]">
                      <span>IR Retido na Fonte ({formatPctBR(15, 0)})</span>
                      <span className="font-mono tabular-nums">
                        − {formatCurrency(divPreview.irWithheldCents)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-[#E5E5E0] dark:border-[#222225] font-semibold">
                    <span className="text-[#111111] dark:text-[#F5F5F5]">Provento Líquido</span>
                    <span className="font-mono tabular-nums text-[#166534] dark:text-[#4ADE80]">
                      {formatCurrency(divPreview.netCents)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                    <span>50% Funil de Aportes / 50% Renda Livre</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(Math.round(divPreview.netCents * 0.5))} /{' '}
                      {formatCurrency(divPreview.netCents - Math.round(divPreview.netCents * 0.5))}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Account selector (Origin for BUY/RF, Destination for SELL/DIVIDEND) */}
          {bankAccounts.length > 0 && (
            <div>
              <label
                htmlFor="op-account"
                className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
              >
                {tab === 'BUY' || tab === 'RF_CONTRIBUTION' ? 'Conta de Origem (débito)' : 'Conta de Destino (crédito)'}
              </label>
              <select
                id="op-account"
                value={selectedAccountId || preferredAccount?.id || ''}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] cursor-pointer"
              >
                {bankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.ownership})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Optional notes */}
          <div>
            <label
              htmlFor="op-notes"
              className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
            >
              Observação (opcional)
            </label>
            <input
              id="op-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Ordem executada na XP"
              className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
            />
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
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
            >
              Confirmar Registro
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
