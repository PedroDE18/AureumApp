import React, { useMemo, useState } from 'react';
import { ArrowDownLeft } from 'lucide-react';
import { InvestmentsFlowData } from '../../domain/flowGraph';
import { formatCurrency } from '../../domain/financial';

interface InvestmentsFlowGraphProps {
  data: InvestmentsFlowData;
  onNavigateFluxo?: () => void;
  onSelectAssetId?: (assetId: string) => void;
}

interface HoveredItem {
  title: string;
  subtitle: string;
  amountCents: number;
  highlightKey: string;
}

const SVG_W = 1120;
const COL1_X = 24; // Origem: Capital Investido & Resultado
const COL1_W = 200;
const COL2_X = 324; // Custódia Total
const COL2_W = 176;
const COL3_X = 602; // Classes de Ativo
const COL3_W = 198;
const COL4_X = 892; // Ativos Individuais (Tickers)
const COL4_W = 204;

function buildRibbon(
  x1: number,
  y1Top: number,
  y1Bot: number,
  x2: number,
  y2Top: number,
  y2Bot: number
): string {
  const mx = (x1 + x2) / 2;
  return [
    `M ${x1} ${y1Top}`,
    `C ${mx} ${y1Top}, ${mx} ${y2Top}, ${x2} ${y2Top}`,
    `L ${x2} ${y2Bot}`,
    `C ${mx} ${y2Bot}, ${mx} ${y1Bot}, ${x1} ${y1Bot}`,
    'Z',
  ].join(' ');
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

export const InvestmentsFlowGraph: React.FC<InvestmentsFlowGraphProps> = ({
  data,
  onNavigateFluxo,
  onSelectAssetId,
}) => {
  const [hovered, setHovered] = useState<HoveredItem | null>(null);

  const layout = useMemo(() => {
    const assetGap = 10;
    const assetMinH = 38;
    const totalAssets = Math.max(data.assets.length, 1);
    const contentTop = 48;
    const targetH = Math.max(320, totalAssets * (assetMinH + assetGap) + 20);

    // Layout Column 4: Individual Assets (Tickers) proportionally
    const totalVal = Math.max(data.totalValueCents, 1);
    const assetGapsTotal = Math.max(0, data.assets.length - 1) * assetGap;
    const usableAssetH = Math.max(data.assets.length * assetMinH, targetH - assetGapsTotal);

    const rawAssetH = data.assets.map((a) =>
      Math.max(assetMinH, (a.valueCents / totalVal) * usableAssetH)
    );
    const totalAssetBlockH = rawAssetH.reduce((a, b) => a + b, 0) + assetGapsTotal;

    let assetCursorY = contentTop;
    const assetBoxes = data.assets.map((asset, i) => {
      const h = rawAssetH[i];
      const box = {
        ...asset,
        x: COL4_X,
        y: assetCursorY,
        w: COL4_W,
        h,
      };
      assetCursorY += h + assetGap;
      return box;
    });

    // Layout Column 3: Classes aligned vertically with the span of their constituent assets
    const classBoxes = data.classes.map((cls) => {
      const children = assetBoxes.filter((a) => a.assetClass === cls.assetClass);
      const minY = children.length > 0 ? children[0].y : contentTop;
      const maxY =
        children.length > 0
          ? children[children.length - 1].y + children[children.length - 1].h
          : contentTop + 50;
      const spanH = maxY - minY;
      const h = Math.max(44, Math.min(spanH, Math.max(44, (cls.valueCents / totalVal) * totalAssetBlockH)));
      const y = minY + (spanH - h) / 2;
      return {
        ...cls,
        x: COL3_X,
        y,
        w: COL3_W,
        h,
      };
    });

    // Prevent overlap between adjacent class boxes
    for (let i = 1; i < classBoxes.length; i++) {
      const prev = classBoxes[i - 1];
      if (classBoxes[i].y < prev.y + prev.h + 10) {
        classBoxes[i].y = prev.y + prev.h + 10;
      }
    }

    const finalContentBottom = Math.max(
      assetCursorY,
      classBoxes.length > 0
        ? classBoxes[classBoxes.length - 1].y + classBoxes[classBoxes.length - 1].h + 12
        : contentTop + 260
    );

    // Column 2: Central Custódia Total box
    const custodyH = Math.min(180, Math.max(110, totalAssetBlockH * 0.45));
    const custodyY = contentTop + (finalContentBottom - contentTop - custodyH) / 2;
    const custodyBox = {
      x: COL2_X,
      y: custodyY,
      w: COL2_W,
      h: custodyH,
    };

    // Column 1: Cost Basis + Unrealized Gain (or Loss) feeding into Custódia Total
    const costH = Math.max(54, Math.round((data.totalCostBasisCents / totalVal) * custodyH));
    const gainAbs = Math.abs(data.totalUnrealizedGainCents);
    const gainH = Math.max(40, Math.round((gainAbs / totalVal) * custodyH));
    const originGap = 14;
    const originStartY = custodyY + (custodyH - (costH + gainH + originGap)) / 2;

    const costBox = {
      x: COL1_X,
      y: Math.max(contentTop, originStartY),
      w: COL1_W,
      h: costH,
    };
    const gainBox = {
      x: COL1_X,
      y: costBox.y + costBox.h + originGap,
      w: COL1_W,
      h: gainH,
    };

    // Constant-size Conta PF link button positioned above Custódia (or top-left)
    const pfButton = {
      x: COL1_X,
      y: Math.max(contentTop, costBox.y - 68),
      w: COL1_W,
      h: 42,
    };

    // Build Ribbons
    const ribbons: {
      key: string;
      d: string;
      fill: string;
      hoverTitle: string;
      hoverSubtitle: string;
      amountCents: number;
    }[] = [];

    // 1. Cost Basis & Gain -> Custódia Total
    const custodyPad = 5;
    const custodyUsable = custodyBox.h - custodyPad * 2;
    const costSlice =
      data.totalUnrealizedGainCents >= 0
        ? Math.max(12, (data.totalCostBasisCents / totalVal) * custodyUsable)
        : custodyUsable;
    const gainSlice = Math.max(6, custodyUsable - costSlice);

    ribbons.push({
      key: 'origin_cost',
      d: buildRibbon(
        costBox.x + costBox.w,
        costBox.y + 4,
        costBox.y + costBox.h - 4,
        custodyBox.x,
        custodyBox.y + custodyPad,
        custodyBox.y + custodyPad + costSlice
      ),
      fill: 'url(#inv-neutral-flow)',
      hoverTitle: 'Custo de Aquisição → Custódia Total',
      hoverSubtitle: 'Capital Aportado',
      amountCents: data.totalCostBasisCents,
    });

    if (data.totalUnrealizedGainCents !== 0) {
      ribbons.push({
        key: 'origin_gain',
        d: buildRibbon(
          gainBox.x + gainBox.w,
          gainBox.y + 4,
          gainBox.y + gainBox.h - 4,
          custodyBox.x,
          custodyBox.y + custodyPad + costSlice,
          custodyBox.y + custodyBox.h - custodyPad
        ),
        fill:
          data.totalUnrealizedGainCents >= 0
            ? 'url(#inv-green-flow)'
            : 'url(#inv-red-flow)',
        hoverTitle:
          data.totalUnrealizedGainCents >= 0
            ? 'Valorização de Mercado → Custódia Total'
            : 'Desvalorização → Custódia Total',
        hoverSubtitle: `Retorno consolidado (${data.totalReturnPct >= 0 ? '+' : ''}${data.totalReturnPct}%)`,
        amountCents: data.totalUnrealizedGainCents,
      });
    }

    // 2. Custódia Total -> Classes
    let custodyRightCursor = custodyBox.y + custodyPad;
    classBoxes.forEach((cls) => {
      const slice = Math.max(4, (cls.valueCents / totalVal) * custodyUsable);
      const tgtPad = 4;
      ribbons.push({
        key: `cls_${cls.assetClass}`,
        d: buildRibbon(
          custodyBox.x + custodyBox.w,
          custodyRightCursor,
          Math.min(custodyBox.y + custodyBox.h - custodyPad, custodyRightCursor + slice),
          cls.x,
          cls.y + tgtPad,
          cls.y + cls.h - tgtPad
        ),
        fill: 'url(#inv-plum-flow)',
        hoverTitle: `Custódia Total → ${cls.label}`,
        hoverSubtitle: `${cls.percentage}% da carteira · ${cls.assetCount} ${cls.assetCount === 1 ? 'ativo' : 'ativos'}`,
        amountCents: cls.valueCents,
      });
      custodyRightCursor += slice;
    });

    // 3. Classes -> Individual Assets
    classBoxes.forEach((cls) => {
      const children = assetBoxes.filter((a) => a.assetClass === cls.assetClass);
      const clsPad = 4;
      const clsUsable = Math.max(6, cls.h - clsPad * 2);
      let clsCursor = cls.y + clsPad;

      children.forEach((asset) => {
        const slice = Math.max(3, (asset.valueCents / Math.max(1, cls.valueCents)) * clsUsable);
        const assetMid = asset.y + asset.h / 2;
        const assetSlice = Math.min(asset.h - 6, Math.max(5, slice));
        ribbons.push({
          key: `asset_${asset.id}`,
          d: buildRibbon(
            cls.x + cls.w,
            clsCursor,
            Math.min(cls.y + cls.h - clsPad, clsCursor + slice),
            asset.x,
            assetMid - assetSlice / 2,
            assetMid + assetSlice / 2
          ),
          fill: 'url(#inv-neutral-flow)',
          hoverTitle: `${cls.label} → ${asset.ticker}`,
          hoverSubtitle: `${asset.name} (${asset.percentage}% · ${asset.returnPct >= 0 ? '+' : ''}${asset.returnPct}%)`,
          amountCents: asset.valueCents,
        });
        clsCursor += slice;
      });
    });

    return {
      costBox,
      gainBox,
      pfButton,
      custodyBox,
      classBoxes,
      assetBoxes,
      ribbons,
      totalSvgH: finalContentBottom + 20,
    };
  }, [data]);

  const isDimmed = (key: string) => hovered !== null && hovered.highlightKey !== key;

  if (data.assets.length === 0) {
    return (
      <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-10 text-center">
        <p className="text-sm font-medium text-[#111111] dark:text-[#F5F5F5]">
          Nenhum ativo em custódia
        </p>
        <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-1">
          Adicione posições para visualizar a arquitetura de alocação e retorno da carteira.
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="investments-flow-graph"
      className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5 sm:p-6 transition-colors"
    >
      {/* Header & Live Inspector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
        <div>
          <h2 className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F5] tracking-tight">
            Arquitetura de Alocação & Custódia
          </h2>
          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
            Origem de Capital → Custódia Total → Classes de Ativos → Posições Individuais
          </p>
        </div>

        <div className="min-h-[34px] flex items-center sm:justify-end">
          {hovered ? (
            <div className="flex items-center gap-3 text-xs bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2A2A2E] rounded-lg px-3 py-1.5">
              <span className="text-[#6E6E73] dark:text-[#8E8E93]">{hovered.subtitle}</span>
              <span className="font-medium text-[#111111] dark:text-[#F5F5F5]">{hovered.title}</span>
              <span className="font-mono font-semibold tabular-nums text-[#111111] dark:text-white">
                {formatCurrency(hovered.amountCents)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#6E6E73] dark:text-[#8E8E93]">
              <span>Custo {formatCurrency(data.totalCostBasisCents)}</span>
              <span aria-hidden="true">·</span>
              <span className={data.totalUnrealizedGainCents >= 0 ? 'text-[#2D6A4F] dark:text-[#4ADE80]' : 'text-[#991B1B] dark:text-[#F87171]'}>
                {data.totalUnrealizedGainCents >= 0 ? '+' : ''}
                {formatCurrency(data.totalUnrealizedGainCents)} ({data.totalReturnPct >= 0 ? '+' : ''}{data.totalReturnPct}%)
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Responsive SVG Scroll Container */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[820px]">
          <svg
            viewBox={`0 0 ${SVG_W} ${layout.totalSvgH}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label="Fluxo de alocação de investimentos de capital e resultado até ativos individuais"
          >
            <defs>
              <linearGradient id="inv-green-node" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1B4332" />
                <stop offset="100%" stopColor="#2D6A4F" />
              </linearGradient>
              <linearGradient id="inv-red-node" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4A1515" />
                <stop offset="100%" stopColor="#7A2020" />
              </linearGradient>
              <linearGradient id="inv-green-flow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#2D6A4F" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#6C757D" stopOpacity="0.24" />
              </linearGradient>
              <linearGradient id="inv-red-flow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#991B1B" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#6C757D" stopOpacity="0.24" />
              </linearGradient>
              <linearGradient id="inv-neutral-flow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#6C757D" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#6C757D" stopOpacity="0.20" />
              </linearGradient>
              <linearGradient id="inv-plum-flow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#7E22CE" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#6C757D" stopOpacity="0.22" />
              </linearGradient>
            </defs>

            {/* Column Headers */}
            <g className="fill-[#6E6E73] dark:fill-[#8E8E93]" fontSize="11" fontWeight="600">
              <text x={COL1_X} y={24}>COMPOSIÇÃO</text>
              <text x={COL2_X} y={24}>CUSTÓDIA TOTAL</text>
              <text x={COL3_X} y={24}>CLASSES DE ATIVO</text>
              <text x={COL4_X} y={24}>ATIVOS (TICKERS)</text>
            </g>

            {/* Sankey Ribbons */}
            {layout.ribbons.map((r) => (
              <path
                key={r.key}
                d={r.d}
                fill={r.fill}
                opacity={isDimmed(r.key) ? 0.16 : 0.85}
                className="transition-opacity duration-150 cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    title: r.hoverTitle,
                    subtitle: r.hoverSubtitle,
                    amountCents: r.amountCents,
                    highlightKey: r.key,
                  })
                }
                onMouseLeave={() => setHovered(null)}
              />
            ))}

            {/* Col 1: Custo de Aquisição (Neutral Gray) */}
            <g
              className="cursor-pointer"
              onMouseEnter={() =>
                setHovered({
                  title: 'Capital Investido (Custo)',
                  subtitle: 'Base de aquisição dos ativos',
                  amountCents: data.totalCostBasisCents,
                  highlightKey: 'origin_cost',
                })
              }
              onMouseLeave={() => setHovered(null)}
            >
              <rect
                x={layout.costBox.x}
                y={layout.costBox.y}
                width={layout.costBox.w}
                height={layout.costBox.h}
                rx={6}
                className="fill-[#E4E4E7] dark:fill-[#212529] stroke-[#98989D] dark:stroke-[#6C757D]"
                strokeWidth="1.2"
              />
              <text
                x={layout.costBox.x + 12}
                y={layout.costBox.y + layout.costBox.h / 2 - 4}
                className="fill-[#111111] dark:fill-[#F5F5F5]"
                fontSize="12"
                fontWeight="600"
              >
                Capital Investido
              </text>
              <text
                x={layout.costBox.x + 12}
                y={layout.costBox.y + layout.costBox.h / 2 + 12}
                className="fill-[#52525B] dark:fill-[#ADB5BD]"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {formatCurrency(data.totalCostBasisCents)}
              </text>
            </g>

            {/* Col 1: Valorização / Resultado Não-Realizado (Green or Red Gradient) */}
            <g
              className="cursor-pointer"
              onMouseEnter={() =>
                setHovered({
                  title: 'Lucro Não-Realizado',
                  subtitle: `Retorno acumulado ${data.totalReturnPct >= 0 ? '+' : ''}${data.totalReturnPct}%`,
                  amountCents: data.totalUnrealizedGainCents,
                  highlightKey: 'origin_gain',
                })
              }
              onMouseLeave={() => setHovered(null)}
            >
              <rect
                x={layout.gainBox.x}
                y={layout.gainBox.y}
                width={layout.gainBox.w}
                height={layout.gainBox.h}
                rx={6}
                fill={
                  data.totalUnrealizedGainCents >= 0
                    ? 'url(#inv-green-node)'
                    : 'url(#inv-red-node)'
                }
                stroke={data.totalUnrealizedGainCents >= 0 ? '#3E8E5A' : '#B93838'}
                strokeWidth="1.2"
              />
              <text
                x={layout.gainBox.x + 12}
                y={layout.gainBox.y + layout.gainBox.h / 2 - 4}
                fill="#F5F5F5"
                fontSize="11.5"
                fontWeight="600"
              >
                {data.totalUnrealizedGainCents >= 0 ? 'Ganho de Mercado' : 'Desvalorização'}
              </text>
              <text
                x={layout.gainBox.x + 12}
                y={layout.gainBox.y + layout.gainBox.h / 2 + 11}
                fill={data.totalUnrealizedGainCents >= 0 ? '#C8E6C9' : '#FFCDD2'}
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {data.totalUnrealizedGainCents >= 0 ? '+' : ''}
                {formatCurrency(data.totalUnrealizedGainCents)}
              </text>
            </g>

            {/* Col 2: Central Custódia Total Node (Plum-accented neutral matching Fluxo's INVESTIMENTOS node) */}
            <g
              className="cursor-pointer"
              onMouseEnter={() =>
                setHovered({
                  title: 'Custódia Total Consolidada',
                  subtitle: `${data.classes.length} classes · ${data.assets.length} ativos`,
                  amountCents: data.totalValueCents,
                  highlightKey: 'custody_total',
                })
              }
              onMouseLeave={() => setHovered(null)}
            >
              <rect
                x={layout.custodyBox.x}
                y={layout.custodyBox.y}
                width={layout.custodyBox.w}
                height={layout.custodyBox.h}
                rx={8}
                className="fill-[#F3E8FF] dark:fill-[#2C104A] stroke-[#7E22CE] dark:stroke-[#9C27B0]"
                strokeWidth="1.6"
              />
              <text
                x={layout.custodyBox.x + layout.custodyBox.w / 2}
                y={layout.custodyBox.y + layout.custodyBox.h / 2 - 14}
                textAnchor="middle"
                className="fill-[#581C87] dark:fill-[#E9D5FF]"
                fontSize="10.5"
                fontWeight="700"
                letterSpacing="0.06em"
              >
                INVESTIMENTOS
              </text>
              <text
                x={layout.custodyBox.x + layout.custodyBox.w / 2}
                y={layout.custodyBox.y + layout.custodyBox.h / 2 + 6}
                textAnchor="middle"
                className="fill-[#111111] dark:fill-white"
                fontSize="14"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {formatCurrency(data.totalValueCents)}
              </text>
              <text
                x={layout.custodyBox.x + layout.custodyBox.w / 2}
                y={layout.custodyBox.y + layout.custodyBox.h / 2 + 23}
                textAnchor="middle"
                className="fill-[#166534] dark:fill-[#86EFAC]"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {data.totalReturnPct >= 0 ? '+' : ''}
                {data.totalReturnPct}% retorno
              </text>
            </g>

            {/* Col 3: Asset Classes (Neutral Gray with restrained semantic indicator) */}
            {layout.classBoxes.map((cls) => (
              <g
                key={cls.assetClass}
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    title: cls.label,
                    subtitle: `${cls.percentage}% da carteira · Retorno ${cls.returnPct >= 0 ? '+' : ''}${cls.returnPct}%`,
                    amountCents: cls.valueCents,
                    highlightKey: `cls_${cls.assetClass}`,
                  })
                }
                onMouseLeave={() => setHovered(null)}
              >
                <rect
                  x={cls.x}
                  y={cls.y}
                  width={cls.w}
                  height={cls.h}
                  rx={6}
                  className="fill-[#F0F0EC] dark:fill-[#212529] stroke-[#B8B8B2] dark:stroke-[#495057]"
                  strokeWidth="1.2"
                />
                <text
                  x={cls.x + 12}
                  y={cls.y + cls.h / 2 - 4}
                  className="fill-[#111111] dark:fill-[#F5F5F5]"
                  fontSize="12"
                  fontWeight="600"
                >
                  {truncateText(cls.label, 21)}
                </text>
                <text
                  x={cls.x + 12}
                  y={cls.y + cls.h / 2 + 12}
                  className="fill-[#6E6E73] dark:fill-[#ADB5BD]"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {formatCurrency(cls.valueCents)} · {cls.percentage}%
                </text>
              </g>
            ))}

            {/* Col 4: Individual Holdings (Tickers) */}
            {layout.assetBoxes.map((asset) => (
              <g
                key={asset.id}
                className="cursor-pointer"
                onClick={() => onSelectAssetId?.(asset.id)}
                onMouseEnter={() =>
                  setHovered({
                    title: `${asset.ticker} — ${asset.name}`,
                    subtitle: `Fonte: ${asset.provenanceSource} · ${asset.percentage}% da carteira`,
                    amountCents: asset.valueCents,
                    highlightKey: `asset_${asset.id}`,
                  })
                }
                onMouseLeave={() => setHovered(null)}
              >
                <rect
                  x={asset.x}
                  y={asset.y}
                  width={asset.w}
                  height={asset.h}
                  rx={6}
                  className="fill-[#F7F7F5] dark:fill-[#18181B] stroke-[#D4D4CE] dark:stroke-[#323236] hover:stroke-[#111111] dark:hover:stroke-[#A1A1AA] transition-colors"
                  strokeWidth="1"
                />
                <text
                  x={asset.x + 12}
                  y={asset.y + asset.h / 2 - 3}
                  className="fill-[#111111] dark:fill-[#F5F5F5]"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {truncateText(asset.ticker, 16)}
                </text>
                <text
                  x={asset.x + asset.w - 10}
                  y={asset.y + asset.h / 2 - 3}
                  textAnchor="end"
                  className={
                    asset.returnPct >= 0
                      ? 'fill-[#166534] dark:fill-[#4ADE80]'
                      : 'fill-[#991B1B] dark:fill-[#F87171]'
                  }
                  fontSize="10.5"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                >
                  {asset.returnPct >= 0 ? '+' : ''}
                  {asset.returnPct}%
                </text>
                <text
                  x={asset.x + 12}
                  y={asset.y + asset.h / 2 + 12}
                  className="fill-[#6E6E73] dark:fill-[#8E8E93]"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                >
                  {formatCurrency(asset.valueCents)}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>

      {/* Footer Link Back to Fluxo */}
      {onNavigateFluxo && (
        <div className="mt-3 pt-3 border-t border-[#E5E5E0] dark:border-[#222225] flex items-center justify-between text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
          <span>Clique em qualquer ativo no gráfico para ajustar cotação manualmente.</span>
          <button
            type="button"
            onClick={onNavigateFluxo}
            className="inline-flex items-center gap-1 font-medium text-[#111111] dark:text-[#F5F5F5] hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Voltar ao Fluxo de Caixa (Conta PF)</span>
          </button>
        </div>
      )}
    </div>
  );
};
