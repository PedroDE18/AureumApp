import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SplitCashFlowData, SubgraphFlowData } from '../../domain/flowGraph';
import { formatCurrency } from '../../domain/financial';

interface SplitCashFlowGraphProps {
  data: SplitCashFlowData;
  onNavigateInvestments: () => void;
}

interface HoveredInfo {
  title: string;
  subtitle: string;
  amountCents: number;
  highlightKey: string;
}

interface RectBox {
  id: string;
  label: string;
  amountCents: number;
  percentage: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RibbonPath {
  key: string;
  d: string;
  fill: string;
  hoverTitle: string;
  hoverSubtitle: string;
  amountCents: number;
}

const SVG_W = 1120;
const COL1_X = 28; // Income Sources
const COL1_W = 204;
const COL2_X = 336; // Conta PJ / Conta PF
const COL2_W = 156;
const COL3_X = 594; // Modalidades (strictly isolated)
const COL3_W = 180;
const COL4_X = 876; // Expenses
const COL4_W = 216;

const NODE_GAP = 12;
const MIN_NODE_H = 34;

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

function layoutColumnNodes(
  nodes: { id: string; label: string; amountCents: number; percentage: number }[],
  x: number,
  w: number,
  topY: number,
  availableH: number
): RectBox[] {
  if (nodes.length === 0) return [];
  const totalAmount = nodes.reduce((acc, n) => acc + Math.max(n.amountCents, 1), 0);
  const totalGaps = Math.max(0, nodes.length - 1) * NODE_GAP;
  const usableH = Math.max(nodes.length * MIN_NODE_H, availableH - totalGaps);

  // Proportional heights with minimum floor
  const rawHeights = nodes.map((n) =>
    Math.max(MIN_NODE_H, (Math.max(n.amountCents, 1) / totalAmount) * usableH)
  );
  const sumRaw = rawHeights.reduce((a, b) => a + b, 0);
  const scale = sumRaw > availableH - totalGaps && availableH - totalGaps > nodes.length * 26
    ? (availableH - totalGaps) / sumRaw
    : 1;

  const finalHeights = rawHeights.map((h) => Math.max(28, h * scale));
  const totalBlockH = finalHeights.reduce((a, b) => a + b, 0) + totalGaps;
  let cursorY = topY + Math.max(0, (availableH - totalBlockH) / 2);

  return nodes.map((node, i) => {
    const h = finalHeights[i];
    const box: RectBox = {
      id: node.id,
      label: node.label,
      amountCents: node.amountCents,
      percentage: node.percentage,
      x,
      y: cursorY,
      w,
      h,
    };
    cursorY += h + NODE_GAP;
    return box;
  });
}

function computeSwimlaneLayout(
  sub: SubgraphFlowData,
  laneTopY: number,
  laneContentH: number,
  accountHeight: number
) {
  const incomeBoxes = layoutColumnNodes(sub.incomes, COL1_X, COL1_W, laneTopY, laneContentH);
  const modalityBoxes = layoutColumnNodes(sub.modalities, COL3_X, COL3_W, laneTopY, laneContentH);
  const expenseBoxes = layoutColumnNodes(sub.expenses, COL4_X, COL4_W, laneTopY, laneContentH);

  const accountBox: RectBox = {
    id: `${sub.ownership.toLowerCase()}_account`,
    label: sub.accountLabel,
    amountCents: sub.accountVolumeCents,
    percentage: 100,
    x: COL2_X,
    y: laneTopY + (laneContentH - accountHeight) / 2,
    w: COL2_W,
    h: accountHeight,
  };

  const ribbons: RibbonPath[] = [];

  // 1. Income -> Account ribbons (stacked cleanly along left side of Account box)
  const totalInc = sub.incomes.reduce((acc, n) => acc + n.amountCents, 0);
  if (totalInc > 0 && incomeBoxes.length > 0) {
    const portPad = 4;
    const usablePortH = Math.max(12, accountBox.h - portPad * 2);
    let accLeftCursor = accountBox.y + portPad;

    incomeBoxes.forEach((inc) => {
      const targetSlice = Math.max(3, (inc.amountCents / totalInc) * usablePortH);
      const srcSlice = Math.min(inc.h - 4, Math.max(4, targetSlice));
      const srcMid = inc.y + inc.h / 2;

      ribbons.push({
        key: `inc_${inc.id}`,
        d: buildRibbon(
          inc.x + inc.w,
          srcMid - srcSlice / 2,
          srcMid + srcSlice / 2,
          accountBox.x,
          accLeftCursor,
          accLeftCursor + targetSlice
        ),
        fill: 'url(#sankey-green-flow)',
        hoverTitle: `${inc.label} → ${sub.accountLabel}`,
        hoverSubtitle: `Entrada ${sub.ownership}`,
        amountCents: inc.amountCents,
      });

      accLeftCursor += targetSlice;
    });
  }

  // 2. Account -> Modalities ribbons (stacked along right side of Account box)
  const totalMod = sub.modalities.reduce((acc, n) => acc + n.amountCents, 0);
  if (totalMod > 0 && modalityBoxes.length > 0) {
    const portPad = 4;
    const usablePortH = Math.max(12, accountBox.h - portPad * 2);
    let accRightCursor = accountBox.y + portPad;

    modalityBoxes.forEach((mod) => {
      const srcSlice = Math.max(3, (mod.amountCents / totalMod) * usablePortH);
      const tgtSlice = Math.min(mod.h - 4, Math.max(4, srcSlice));
      const tgtMid = mod.y + mod.h / 2;

      ribbons.push({
        key: `mod_${mod.id}`,
        d: buildRibbon(
          accountBox.x + accountBox.w,
          accRightCursor,
          accRightCursor + srcSlice,
          mod.x,
          tgtMid - tgtSlice / 2,
          tgtMid + tgtSlice / 2
        ),
        fill: 'url(#sankey-neutral-flow)',
        hoverTitle: `${sub.accountLabel} → ${mod.label}`,
        hoverSubtitle: `Modalidade isolada ${sub.ownership}`,
        amountCents: mod.amountCents,
      });

      accRightCursor += srcSlice;
    });
  }

  // 3. Modalities -> Expenses ribbons (stacked cleanly on both modality right & expense left)
  const modCursorMap = new Map<string, number>();
  const expCursorMap = new Map<string, number>();
  const modBoxMap = new Map<string, RectBox>();
  const expBoxMap = new Map<string, RectBox>();

  modalityBoxes.forEach((b) => {
    modBoxMap.set(b.id, b);
    modCursorMap.set(b.id, b.y + 3);
  });
  expenseBoxes.forEach((b) => {
    expBoxMap.set(b.id, b);
    expCursorMap.set(b.id, b.y + 3);
  });

  // Sort links by modality y, then expense y to minimize crossings
  const sortedLinks = [...sub.modalityExpenseLinks].sort((a, b) => {
    const mA = modBoxMap.get(a.modalityId)?.y ?? 0;
    const mB = modBoxMap.get(b.modalityId)?.y ?? 0;
    if (mA !== mB) return mA - mB;
    const eA = expBoxMap.get(a.expenseId)?.y ?? 0;
    const eB = expBoxMap.get(b.expenseId)?.y ?? 0;
    return eA - eB;
  });

  sortedLinks.forEach((link) => {
    const mBox = modBoxMap.get(link.modalityId);
    const eBox = expBoxMap.get(link.expenseId);
    if (!mBox || !eBox || link.amountCents <= 0) return;

    const mUsable = Math.max(6, mBox.h - 6);
    const eUsable = Math.max(6, eBox.h - 6);

    const mSlice = Math.max(2.5, (link.amountCents / Math.max(1, mBox.amountCents)) * mUsable);
    const eSlice = Math.max(2.5, (link.amountCents / Math.max(1, eBox.amountCents)) * eUsable);

    const mTop = modCursorMap.get(mBox.id) ?? mBox.y;
    const eTop = expCursorMap.get(eBox.id) ?? eBox.y;

    ribbons.push({
      key: `exp_${link.modalityId}_${link.expenseId}`,
      d: buildRibbon(
        mBox.x + mBox.w,
        mTop,
        Math.min(mBox.y + mBox.h - 2, mTop + mSlice),
        eBox.x,
        eTop,
        Math.min(eBox.y + eBox.h - 2, eTop + eSlice)
      ),
      fill: 'url(#sankey-red-flow)',
      hoverTitle: `${link.modalityLabel} → ${link.expenseLabel}`,
      hoverSubtitle: `Despesa ${sub.ownership}`,
      amountCents: link.amountCents,
    });

    modCursorMap.set(mBox.id, mTop + mSlice);
    expCursorMap.set(eBox.id, eTop + eSlice);
  });

  return {
    incomeBoxes,
    accountBox,
    modalityBoxes,
    expenseBoxes,
    ribbons,
  };
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

export const SplitCashFlowGraph: React.FC<SplitCashFlowGraphProps> = ({
  data,
  onNavigateInvestments,
}) => {
  const [hovered, setHovered] = useState<HoveredInfo | null>(null);

  const layout = useMemo(() => {
    const pjMaxRows = Math.max(
      data.pj.incomes.length,
      data.pj.modalities.length,
      data.pj.expenses.length,
      2
    );
    const pfMaxRows = Math.max(
      data.pf.incomes.length,
      data.pf.modalities.length,
      data.pf.expenses.length,
      2
    );

    const pjContentH = Math.max(168, pjMaxRows * 50);
    const pfContentH = Math.max(198, pfMaxRows * 50);

    // Proportional sizing of Conta PJ vs Conta PF based strictly on cash volume
    const maxAccVol = Math.max(data.pj.accountVolumeCents, data.pf.accountVolumeCents, 1);
    const pjAccountH = Math.max(
      56,
      Math.min(pjContentH - 16, Math.round((data.pj.accountVolumeCents / maxAccVol) * 116))
    );
    const pfAccountH = Math.max(
      56,
      Math.min(pfContentH - 16, Math.round((data.pf.accountVolumeCents / maxAccVol) * 116))
    );

    const headerOffset = 34;
    const pjLaneY = headerOffset;
    const pjBoxH = pjContentH + 44;

    const interLaneGap = 44;
    const pfLaneY = pjLaneY + pjBoxH + interLaneGap;
    const pfBoxH = pfContentH + 44;

    const pjLayout = computeSwimlaneLayout(data.pj, pjLaneY + 30, pjContentH, pjAccountH);
    const pfLayout = computeSwimlaneLayout(data.pf, pfLaneY + 30, pfContentH, pfAccountH);

    // Constant-size Investments button strictly below Conta PF
    const invW = 196;
    const invH = 52;
    const invX = pfLayout.accountBox.x + pfLayout.accountBox.w / 2 - invW / 2;
    const invY = pfLaneY + pfBoxH + 52;

    const totalSvgH = invY + invH + 28;

    return {
      pjLaneY,
      pjBoxH,
      pfLaneY,
      pfBoxH,
      pjLayout,
      pfLayout,
      invBox: { x: invX, y: invY, w: invW, h: invH },
      totalSvgH,
    };
  }, [data]);

  const hasPjToPf = data.transfers.pjToPfCents > 0;
  const hasPfToPj = data.transfers.pfToPjCents > 0;
  const hasAnyTransfer = hasPjToPf || hasPfToPj;

  const pjCenterX = layout.pjLayout.accountBox.x + layout.pjLayout.accountBox.w / 2;
  const pjBottomY = layout.pjLayout.accountBox.y + layout.pjLayout.accountBox.h;
  const pfTopY = layout.pfLayout.accountBox.y;
  const pfBottomY = layout.pfLayout.accountBox.y + layout.pfLayout.accountBox.h;

  const isDimmed = (key: string) => hovered !== null && hovered.highlightKey !== key;

  return (
    <div
      data-testid="split-cashflow-graph"
      className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5 sm:p-6 transition-colors"
    >
      {/* Top Swiss Header & Quiet Inspector Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
        <div>
          <h2 className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F5] tracking-tight">
            Mapa de Fluxo Segregado (PJ & PF)
          </h2>
          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
            Fontes de Renda → Contas → Modalidades Isoladas → Despesas
          </p>
        </div>

        {/* Live Inspector Readout (replaces noisy floating popups) */}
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
            <div className="flex items-center gap-4 text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
              <span>Renda</span>
              <span aria-hidden="true">·</span>
              <span>Contas</span>
              <span aria-hidden="true">·</span>
              <span>Modalidades</span>
              <span aria-hidden="true">·</span>
              <span>Despesas</span>
            </div>
          )}
        </div>
      </div>

      {/* Responsive Horizontal Scroll Wrapper for Mobile / Narrow Viewports */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[820px]">
          <svg
            viewBox={`0 0 ${SVG_W} ${layout.totalSvgH}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label="Diagrama de fluxo de caixa segregado entre Pessoa Jurídica, Pessoa Física e Investimentos"
          >
            <defs>
              {/* Green Vertical Gradient for Income Sources (Top to Bottom) */}
              <linearGradient id="income-grad-dark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1B4332" />
                <stop offset="100%" stopColor="#2D6A4F" />
              </linearGradient>

              {/* Red Vertical Gradient for Expense Destinations (Top to Bottom) */}
              <linearGradient id="expense-grad-dark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4A1515" />
                <stop offset="100%" stopColor="#7A2020" />
              </linearGradient>

              {/* Proportional Sankey Flow Gradients */}
              <linearGradient id="sankey-green-flow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#2D6A4F" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#6C757D" stopOpacity="0.22" />
              </linearGradient>

              <linearGradient id="sankey-neutral-flow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#6C757D" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#6C757D" stopOpacity="0.24" />
              </linearGradient>

              <linearGradient id="sankey-red-flow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#6C757D" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#991B1B" stopOpacity="0.48" />
              </linearGradient>

              {/* Arrowhead markers for vertical Investments links */}
              <marker
                id="arrow-down-gray"
                viewBox="0 0 10 10"
                refX="5"
                refY="6"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 1 2 L 5 8 L 9 2" fill="none" stroke="#8E8E93" strokeWidth="1.8" />
              </marker>
              <marker
                id="arrow-up-gray"
                viewBox="0 0 10 10"
                refX="5"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 1 8 L 5 2 L 9 8" fill="none" stroke="#8E8E93" strokeWidth="1.8" />
              </marker>
            </defs>

            {/* Column Hierarchy Labels (Top) */}
            <g className="fill-[#6E6E73] dark:fill-[#8E8E93]" fontSize="11" fontWeight="600">
              <text x={COL1_X} y={18}>FONTES DE RENDA</text>
              <text x={COL2_X} y={18}>CONTAS</text>
              <text x={COL3_X} y={18}>MODALIDADES</text>
              <text x={COL4_X} y={18}>GASTOS / DESPESAS</text>
            </g>

            {/* SUBGRAPH 1: PESSOA JURÍDICA (PJ) */}
            <g>
              <rect
                x={12}
                y={layout.pjLaneY}
                width={SVG_W - 24}
                height={layout.pjBoxH}
                rx={10}
                fill="none"
                stroke="currentColor"
                className="text-[#D4D4CE] dark:text-[#2E2E33]"
                strokeWidth="1"
                strokeDasharray="5 5"
              />
              <text
                x={28}
                y={layout.pjLaneY + 20}
                fontSize="11"
                fontWeight="600"
                letterSpacing="0.04em"
                className="fill-[#6E6E73] dark:fill-[#8E8E93]"
              >
                SUB-REDE: PESSOA JURÍDICA (PJ)
              </text>

              {/* PJ Sankey Ribbons */}
              {layout.pjLayout.ribbons.map((r) => (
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

              {/* PJ Income Nodes (Green Gradient) */}
              {layout.pjLayout.incomeBoxes.map((node) => (
                <g
                  key={node.id}
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setHovered({
                      title: node.label,
                      subtitle: `Renda PJ (${node.percentage}%)`,
                      amountCents: node.amountCents,
                      highlightKey: `inc_${node.id}`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={6}
                    fill="url(#income-grad-dark)"
                    stroke="#3E8E5A"
                    strokeWidth="1.2"
                  />
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 - 4}
                    fill="#F5F5F5"
                    fontSize="12"
                    fontWeight="600"
                  >
                    {truncateText(node.label, 22)}
                  </text>
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 + 12}
                    fill="#C8E6C9"
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                  >
                    {formatCurrency(node.amountCents)}
                  </text>
                </g>
              ))}

              {/* Conta PJ Node (Proportional Neutral Gray) */}
              <g
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    title: 'Conta PJ (Volume Consolidado)',
                    subtitle: `Entradas ${formatCurrency(data.pj.totalIncomeCents)} · Saídas ${formatCurrency(data.pj.totalExpenseCents)}`,
                    amountCents: data.pj.accountVolumeCents,
                    highlightKey: 'pj_account',
                  })
                }
                onMouseLeave={() => setHovered(null)}
              >
                <rect
                  x={layout.pjLayout.accountBox.x}
                  y={layout.pjLayout.accountBox.y}
                  width={layout.pjLayout.accountBox.w}
                  height={layout.pjLayout.accountBox.h}
                  rx={8}
                  className="fill-[#E4E4E7] dark:fill-[#212529] stroke-[#98989D] dark:stroke-[#6C757D]"
                  strokeWidth="1.5"
                />
                <text
                  x={layout.pjLayout.accountBox.x + layout.pjLayout.accountBox.w / 2}
                  y={layout.pjLayout.accountBox.y + layout.pjLayout.accountBox.h / 2 - 5}
                  textAnchor="middle"
                  className="fill-[#111111] dark:fill-[#F5F5F5]"
                  fontSize="13"
                  fontWeight="700"
                >
                  Conta PJ
                </text>
                <text
                  x={layout.pjLayout.accountBox.x + layout.pjLayout.accountBox.w / 2}
                  y={layout.pjLayout.accountBox.y + layout.pjLayout.accountBox.h / 2 + 12}
                  textAnchor="middle"
                  className="fill-[#52525B] dark:fill-[#ADB5BD]"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {formatCurrency(data.pj.accountVolumeCents)}
                </text>
              </g>

              {/* PJ Payment Modality Nodes (Neutral Gray, Strictly Isolated) */}
              {layout.pjLayout.modalityBoxes.map((node) => (
                <g
                  key={node.id}
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setHovered({
                      title: node.label,
                      subtitle: `Modalidade PJ (${node.percentage}%)`,
                      amountCents: node.amountCents,
                      highlightKey: `mod_${node.id}`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={6}
                    className="fill-[#F0F0EC] dark:fill-[#343A40] stroke-[#B8B8B2] dark:stroke-[#495057]"
                    strokeWidth="1"
                  />
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 - 3}
                    className="fill-[#111111] dark:fill-[#E9ECEF]"
                    fontSize="11.5"
                    fontWeight="600"
                  >
                    {truncateText(node.label, 20)}
                  </text>
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 + 11}
                    className="fill-[#6E6E73] dark:fill-[#ADB5BD]"
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                  >
                    {formatCurrency(node.amountCents)}
                  </text>
                </g>
              ))}

              {/* PJ Expense Nodes (Red Gradient) */}
              {layout.pjLayout.expenseBoxes.map((node) => (
                <g
                  key={node.id}
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setHovered({
                      title: node.label,
                      subtitle: `Despesa PJ (${node.percentage}%)`,
                      amountCents: node.amountCents,
                      highlightKey: `exp_${node.id}`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={6}
                    fill="url(#expense-grad-dark)"
                    stroke="#B93838"
                    strokeWidth="1.2"
                  />
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 - 3}
                    fill="#F5F5F5"
                    fontSize="11.5"
                    fontWeight="600"
                  >
                    {truncateText(node.label, 24)}
                  </text>
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 + 11}
                    fill="#FFCDD2"
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                  >
                    {formatCurrency(node.amountCents)}
                  </text>
                </g>
              ))}
            </g>

            {/* DIRECT STRAIGHT NEUTRAL GRAY LINKS BETWEEN CONTA PJ & CONTA PF (NO TEXT ON LINE) */}
            <g>
              {hasAnyTransfer ? (
                <>
                  {hasPjToPf && (
                    <line
                      x1={hasPfToPj ? pjCenterX - 10 : pjCenterX}
                      y1={pjBottomY}
                      x2={hasPfToPj ? pjCenterX - 10 : pjCenterX}
                      y2={pfTopY}
                      stroke="#71717A"
                      strokeWidth={Math.min(10, Math.max(3, data.transfers.pjToPfCents / 120000))}
                      className="cursor-pointer hover:stroke-[#111111] dark:hover:stroke-white transition-colors"
                      onMouseEnter={() =>
                        setHovered({
                          title: 'Conta PJ → Conta PF',
                          subtitle: 'Transferência Direta (Pró-labore / Lucros)',
                          amountCents: data.transfers.pjToPfCents,
                          highlightKey: 'transfer_pj_pf',
                        })
                      }
                      onMouseLeave={() => setHovered(null)}
                    />
                  )}
                  {hasPfToPj && (
                    <line
                      x1={hasPjToPf ? pjCenterX + 10 : pjCenterX}
                      y1={pfTopY}
                      x2={hasPjToPf ? pjCenterX + 10 : pjCenterX}
                      y2={pjBottomY}
                      stroke="#71717A"
                      strokeWidth={Math.min(10, Math.max(3, data.transfers.pfToPjCents / 120000))}
                      className="cursor-pointer hover:stroke-[#111111] dark:hover:stroke-white transition-colors"
                      onMouseEnter={() =>
                        setHovered({
                          title: 'Conta PF → Conta PJ',
                          subtitle: 'Aporte / Transferência Direta',
                          amountCents: data.transfers.pfToPjCents,
                          highlightKey: 'transfer_pf_pj',
                        })
                      }
                      onMouseLeave={() => setHovered(null)}
                    />
                  )}
                </>
              ) : (
                /* Quiet straight structural neutral connector when zero transfers in range */
                <line
                  x1={pjCenterX}
                  y1={pjBottomY}
                  x2={pjCenterX}
                  y2={pfTopY}
                  stroke="#71717A"
                  strokeOpacity="0.35"
                  strokeWidth="2"
                />
              )}
            </g>

            {/* SUBGRAPH 2: PESSOA FÍSICA (PF) */}
            <g>
              <rect
                x={12}
                y={layout.pfLaneY}
                width={SVG_W - 24}
                height={layout.pfBoxH}
                rx={10}
                fill="none"
                stroke="currentColor"
                className="text-[#D4D4CE] dark:text-[#2E2E33]"
                strokeWidth="1"
                strokeDasharray="5 5"
              />
              <text
                x={28}
                y={layout.pfLaneY + 20}
                fontSize="11"
                fontWeight="600"
                letterSpacing="0.04em"
                className="fill-[#6E6E73] dark:fill-[#8E8E93]"
              >
                SUB-REDE: PESSOA FÍSICA (PF)
              </text>

              {/* PF Sankey Ribbons */}
              {layout.pfLayout.ribbons.map((r) => (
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

              {/* PF Income Nodes (Green Gradient - Strictly Excludes Dividends!) */}
              {layout.pfLayout.incomeBoxes.map((node) => (
                <g
                  key={node.id}
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setHovered({
                      title: node.label,
                      subtitle: `Renda PF (${node.percentage}%)`,
                      amountCents: node.amountCents,
                      highlightKey: `inc_${node.id}`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={6}
                    fill="url(#income-grad-dark)"
                    stroke="#3E8E5A"
                    strokeWidth="1.2"
                  />
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 - 4}
                    fill="#F5F5F5"
                    fontSize="12"
                    fontWeight="600"
                  >
                    {truncateText(node.label, 22)}
                  </text>
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 + 12}
                    fill="#C8E6C9"
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                  >
                    {formatCurrency(node.amountCents)}
                  </text>
                </g>
              ))}

              {/* Conta PF Node (Proportional Neutral Gray) */}
              <g
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    title: 'Conta PF (Volume Consolidado)',
                    subtitle: `Entradas ${formatCurrency(data.pf.totalIncomeCents)} · Saídas ${formatCurrency(data.pf.totalExpenseCents)}`,
                    amountCents: data.pf.accountVolumeCents,
                    highlightKey: 'pf_account',
                  })
                }
                onMouseLeave={() => setHovered(null)}
              >
                <rect
                  x={layout.pfLayout.accountBox.x}
                  y={layout.pfLayout.accountBox.y}
                  width={layout.pfLayout.accountBox.w}
                  height={layout.pfLayout.accountBox.h}
                  rx={8}
                  className="fill-[#E4E4E7] dark:fill-[#212529] stroke-[#98989D] dark:stroke-[#6C757D]"
                  strokeWidth="1.5"
                />
                <text
                  x={layout.pfLayout.accountBox.x + layout.pfLayout.accountBox.w / 2}
                  y={layout.pfLayout.accountBox.y + layout.pfLayout.accountBox.h / 2 - 5}
                  textAnchor="middle"
                  className="fill-[#111111] dark:fill-[#F5F5F5]"
                  fontSize="13"
                  fontWeight="700"
                >
                  Conta PF
                </text>
                <text
                  x={layout.pfLayout.accountBox.x + layout.pfLayout.accountBox.w / 2}
                  y={layout.pfLayout.accountBox.y + layout.pfLayout.accountBox.h / 2 + 12}
                  textAnchor="middle"
                  className="fill-[#52525B] dark:fill-[#ADB5BD]"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {formatCurrency(data.pf.accountVolumeCents)}
                </text>
              </g>

              {/* PF Payment Modality Nodes (Neutral Gray, Strictly Isolated) */}
              {layout.pfLayout.modalityBoxes.map((node) => (
                <g
                  key={node.id}
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setHovered({
                      title: node.label,
                      subtitle: `Modalidade PF (${node.percentage}%)`,
                      amountCents: node.amountCents,
                      highlightKey: `mod_${node.id}`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={6}
                    className="fill-[#F0F0EC] dark:fill-[#343A40] stroke-[#B8B8B2] dark:stroke-[#495057]"
                    strokeWidth="1"
                  />
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 - 3}
                    className="fill-[#111111] dark:fill-[#E9ECEF]"
                    fontSize="11.5"
                    fontWeight="600"
                  >
                    {truncateText(node.label, 20)}
                  </text>
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 + 11}
                    className="fill-[#6E6E73] dark:fill-[#ADB5BD]"
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                  >
                    {formatCurrency(node.amountCents)}
                  </text>
                </g>
              ))}

              {/* PF Expense Nodes (Red Gradient) */}
              {layout.pfLayout.expenseBoxes.map((node) => (
                <g
                  key={node.id}
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setHovered({
                      title: node.label,
                      subtitle: `Despesa PF (${node.percentage}%)`,
                      amountCents: node.amountCents,
                      highlightKey: `exp_${node.id}`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={6}
                    fill="url(#expense-grad-dark)"
                    stroke="#B93838"
                    strokeWidth="1.2"
                  />
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 - 3}
                    fill="#F5F5F5"
                    fontSize="11.5"
                    fontWeight="600"
                  >
                    {truncateText(node.label, 24)}
                  </text>
                  <text
                    x={node.x + 12}
                    y={node.y + node.h / 2 + 11}
                    fill="#FFCDD2"
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                  >
                    {formatCurrency(node.amountCents)}
                  </text>
                </g>
              ))}
            </g>

            {/* VERTICAL NEUTRAL GRAY LINKS: CONTA PF <-> CONSTANT-SIZE INVESTMENTS MODULE */}
            <g>
              {/* Left Vertical Line: Aportes (Conta PF -> Investimentos) */}
              <line
                x1={pjCenterX - 28}
                y1={pfBottomY}
                x2={pjCenterX - 28}
                y2={layout.invBox.y - 4}
                stroke="#8E8E93"
                strokeWidth={data.investments.contributionsCents > 0 ? 2.5 : 1.5}
                strokeDasharray="4 4"
                markerEnd="url(#arrow-down-gray)"
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    title: 'Aportes (Conta PF → Investimentos)',
                    subtitle: 'Alocação Patrimonial',
                    amountCents: data.investments.contributionsCents,
                    highlightKey: 'inv_contrib',
                  })
                }
                onMouseLeave={() => setHovered(null)}
              />
              <text
                x={pjCenterX - 40}
                y={layout.invBox.y - 18}
                textAnchor="end"
                fontSize="10.5"
                className="fill-[#6E6E73] dark:fill-[#8E8E93]"
              >
                Aportes · {formatCurrency(data.investments.contributionsCents)}
              </text>

              {/* Right Vertical Line: Dividendos / Rendimentos (Investimentos -> Conta PF) */}
              <line
                x1={pjCenterX + 28}
                y1={layout.invBox.y}
                x2={pjCenterX + 28}
                y2={pfBottomY + 4}
                stroke="#8E8E93"
                strokeWidth={data.investments.dividendsAndWithdrawalsCents > 0 ? 2.5 : 1.5}
                strokeDasharray="4 4"
                markerEnd="url(#arrow-up-gray)"
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    title: 'Dividendos & Rendimentos (Investimentos → Conta PF)',
                    subtitle: 'Retorno em Caixa',
                    amountCents: data.investments.dividendsAndWithdrawalsCents,
                    highlightKey: 'inv_div',
                  })
                }
                onMouseLeave={() => setHovered(null)}
              />
              <text
                x={pjCenterX + 40}
                y={layout.invBox.y - 18}
                textAnchor="start"
                fontSize="10.5"
                className="fill-[#6E6E73] dark:fill-[#8E8E93]"
              >
                Dividendos · {formatCurrency(data.investments.dividendsAndWithdrawalsCents)}
              </text>

              {/* CONSTANT-SIZE INTERACTIVE INVESTMENTS MODULE BUTTON */}
              <g
                role="button"
                tabIndex={0}
                aria-label="Abrir módulo de Investimentos"
                onClick={onNavigateInvestments}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onNavigateInvestments();
                  }
                }}
                onMouseEnter={() =>
                  setHovered({
                    title: 'Módulo de Investimentos (Tamanho Constante)',
                    subtitle: 'Clique para abrir Custódia & Alocação',
                    amountCents: data.investments.contributionsCents,
                    highlightKey: 'inv_module',
                  })
                }
                onMouseLeave={() => setHovered(null)}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x={layout.invBox.x}
                  y={layout.invBox.y}
                  width={layout.invBox.w}
                  height={layout.invBox.h}
                  rx={8}
                  className="fill-[#F3E8FF] dark:fill-[#2C104A] stroke-[#7E22CE] dark:stroke-[#9C27B0] hover:opacity-90 transition-opacity"
                  strokeWidth="1.6"
                />
                {/* Inner double-frame vertical accent bars reminiscent of Mermaid subroutine [[ INVESTIMENTOS ]] */}
                <line
                  x1={layout.invBox.x + 9}
                  y1={layout.invBox.y + 1}
                  x2={layout.invBox.x + 9}
                  y2={layout.invBox.y + layout.invBox.h - 1}
                  className="stroke-[#7E22CE]/40 dark:stroke-[#9C27B0]/50"
                  strokeWidth="1"
                />
                <line
                  x1={layout.invBox.x + layout.invBox.w - 9}
                  y1={layout.invBox.y + 1}
                  x2={layout.invBox.x + layout.invBox.w - 9}
                  y2={layout.invBox.y + layout.invBox.h - 1}
                  className="stroke-[#7E22CE]/40 dark:stroke-[#9C27B0]/50"
                  strokeWidth="1"
                />
                <text
                  x={layout.invBox.x + layout.invBox.w / 2}
                  y={layout.invBox.y + layout.invBox.h / 2 + 4}
                  textAnchor="middle"
                  className="fill-[#4C1D95] dark:fill-white"
                  fontSize="12.5"
                  fontWeight="700"
                  letterSpacing="0.06em"
                >
                  INVESTIMENTOS ↗
                </text>
              </g>
            </g>
          </svg>
        </div>
      </div>

      {/* Quiet Legend Footer */}
      <div className="mt-3 pt-3 border-t border-[#E5E5E0] dark:border-[#222225] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
        <div className="flex flex-wrap items-center gap-4">
          <span>Transferências PJ ⇄ PF exibidas como linhas retas neutras (sem dupla contagem)</span>
          <span aria-hidden="true">·</span>
          <span>Dividendos conectados exclusivamente a Investimentos → Conta PF</span>
        </div>
        <button
          type="button"
          onClick={onNavigateInvestments}
          className="inline-flex items-center gap-1 font-medium text-[#111111] dark:text-[#F5F5F5] hover:underline cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Explorar Investimentos</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
