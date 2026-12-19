import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  AccountFlowNode,
  SplitCashFlowData,
  SubgraphFlowData,
} from '../../domain/flowGraph';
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
  subtitle?: string;
  amountCents: number;
  percentage: number;
  isCreditCard?: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface AccountRectBox extends RectBox {
  accountId: string;
  institution: string;
  ownership: 'PJ' | 'PF';
  inflowCents: number;
  outflowCents: number;
}

interface RibbonPath {
  key: string;
  d: string;
  fill: string;
  hoverTitle: string;
  hoverSubtitle: string;
  amountCents: number;
}

const SVG_W = 1140;
const COL1_X = 26; // Income Sources
const COL1_W = 196;
const COL2_X = 316; // Explicit Bank Accounts (PJ / PF)
const COL2_W = 178;
const COL3_X = 592; // Isolated Modalities & Specific Credit Cards
const COL3_W = 204;
const COL4_X = 898; // Expenses
const COL4_W = 216;

const NODE_GAP = 10;
const MIN_NODE_H = 30;
const MIN_ACCOUNT_H = 46;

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
  nodes: {
    id: string;
    label: string;
    subtitle?: string;
    amountCents: number;
    percentage: number;
    isCreditCard?: boolean;
  }[],
  x: number,
  w: number,
  topY: number,
  availableH: number,
  minNodeH: number = MIN_NODE_H
): RectBox[] {
  if (nodes.length === 0) return [];
  const totalAmount = nodes.reduce((acc, n) => acc + Math.max(n.amountCents, 1), 0);
  const totalGaps = Math.max(0, nodes.length - 1) * NODE_GAP;
  const usableH = Math.max(nodes.length * minNodeH, availableH - totalGaps);

  const rawHeights = nodes.map((n) =>
    Math.max(minNodeH, (Math.max(n.amountCents, 1) / totalAmount) * usableH)
  );
  const sumRaw = rawHeights.reduce((a, b) => a + b, 0);
  const scale =
    sumRaw > availableH - totalGaps && availableH - totalGaps > nodes.length * minNodeH
      ? (availableH - totalGaps) / sumRaw
      : 1;

  const finalHeights = rawHeights.map((h) => Math.max(minNodeH, h * scale));
  const totalBlockH = finalHeights.reduce((a, b) => a + b, 0) + totalGaps;
  let cursorY = topY + Math.max(0, (availableH - totalBlockH) / 2);

  return nodes.map((node, i) => {
    const h = finalHeights[i];
    const box: RectBox = {
      id: node.id,
      label: node.label,
      subtitle: node.subtitle,
      amountCents: node.amountCents,
      percentage: node.percentage,
      isCreditCard: node.isCreditCard,
      x,
      y: cursorY,
      w,
      h,
    };
    cursorY += h + NODE_GAP;
    return box;
  });
}

function layoutAccountNodes(
  accounts: AccountFlowNode[],
  x: number,
  w: number,
  topY: number,
  availableH: number,
  maxGlobalVolume: number
): AccountRectBox[] {
  if (accounts.length === 0) return [];
  const totalGaps = Math.max(0, accounts.length - 1) * NODE_GAP;
  const maxUsableH = Math.max(accounts.length * MIN_ACCOUNT_H, availableH - totalGaps);

  // Size each account proportionally to its volume relative to the max across both swimlanes
  const rawHeights = accounts.map((acc) => {
    const ratio = maxGlobalVolume > 0 ? acc.volumeCents / maxGlobalVolume : 0.4;
    return Math.max(MIN_ACCOUNT_H, Math.min(112, Math.round(ratio * 106)));
  });

  const sumRaw = rawHeights.reduce((a, b) => a + b, 0);
  const scale = sumRaw > maxUsableH ? maxUsableH / sumRaw : 1;
  const finalHeights = rawHeights.map((h) => Math.max(46, Math.round(h * scale)));
  const totalBlockH = finalHeights.reduce((a, b) => a + b, 0) + totalGaps;

  let cursorY = topY + Math.max(0, (availableH - totalBlockH) / 2);

  return accounts.map((acc, idx) => {
    const h = finalHeights[idx];
    const box: AccountRectBox = {
      id: acc.id,
      accountId: acc.accountId,
      label: acc.label,
      subtitle: `${acc.institution} · ${acc.ownership}`,
      institution: acc.institution,
      ownership: acc.ownership,
      inflowCents: acc.inflowCents,
      outflowCents: acc.outflowCents,
      amountCents: acc.volumeCents,
      percentage: 100,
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
  maxGlobalAccountVolume: number
) {
  const incomeBoxes = layoutColumnNodes(sub.incomes, COL1_X, COL1_W, laneTopY, laneContentH);
  const accountBoxes = layoutAccountNodes(
    sub.accounts,
    COL2_X,
    COL2_W,
    laneTopY,
    laneContentH,
    maxGlobalAccountVolume
  );
  const modalityBoxes = layoutColumnNodes(sub.modalities, COL3_X, COL3_W, laneTopY, laneContentH);
  const expenseBoxes = layoutColumnNodes(sub.expenses, COL4_X, COL4_W, laneTopY, laneContentH);

  const ribbons: RibbonPath[] = [];

  const incBoxMap = new Map(incomeBoxes.map((b) => [b.id, b]));
  const accBoxMap = new Map(accountBoxes.map((b) => [b.id, b]));
  const modBoxMap = new Map(modalityBoxes.map((b) => [b.id, b]));
  const expBoxMap = new Map(expenseBoxes.map((b) => [b.id, b]));

  // 1. Income -> Specific Account ribbons
  const incCursorMap = new Map<string, number>();
  const accLeftCursorMap = new Map<string, number>();
  const accLeftTotalMap = new Map<string, number>();
  incomeBoxes.forEach((b) => incCursorMap.set(b.id, b.y + 3));
  accountBoxes.forEach((b) => accLeftCursorMap.set(b.id, b.y + 4));
  sub.incomeAccountLinks.forEach((l) => {
    accLeftTotalMap.set(
      l.accountNodeId,
      (accLeftTotalMap.get(l.accountNodeId) ?? 0) + l.amountCents
    );
  });

  const sortedIncAccLinks = [...sub.incomeAccountLinks].sort((a, b) => {
    const iA = incBoxMap.get(a.incomeId)?.y ?? 0;
    const iB = incBoxMap.get(b.incomeId)?.y ?? 0;
    if (iA !== iB) return iA - iB;
    return (accBoxMap.get(a.accountNodeId)?.y ?? 0) - (accBoxMap.get(b.accountNodeId)?.y ?? 0);
  });

  sortedIncAccLinks.forEach((link) => {
    const iBox = incBoxMap.get(link.incomeId);
    const aBox = accBoxMap.get(link.accountNodeId);
    if (!iBox || !aBox || link.amountCents <= 0) return;

    const iUsable = Math.max(6, iBox.h - 6);
    const aUsable = Math.max(8, aBox.h - 8);
    const aInTotal = Math.max(1, accLeftTotalMap.get(aBox.id) ?? link.amountCents);

    const iSlice = Math.max(3, (link.amountCents / Math.max(1, iBox.amountCents)) * iUsable);
    const aSlice = Math.max(3, (link.amountCents / aInTotal) * aUsable);

    const iTop = incCursorMap.get(iBox.id) ?? iBox.y + 3;
    const aTop = accLeftCursorMap.get(aBox.id) ?? aBox.y + 4;

    ribbons.push({
      key: `inc_${link.incomeId}_${link.accountNodeId}`,
      d: buildRibbon(
        iBox.x + iBox.w,
        iTop,
        Math.min(iBox.y + iBox.h - 2, iTop + iSlice),
        aBox.x,
        aTop,
        Math.min(aBox.y + aBox.h - 3, aTop + aSlice)
      ),
      fill: 'url(#sankey-green-flow)',
      hoverTitle: `${link.incomeLabel} → ${link.accountLabel}`,
      hoverSubtitle: `Entrada ${sub.ownership}`,
      amountCents: link.amountCents,
    });

    incCursorMap.set(iBox.id, iTop + iSlice);
    accLeftCursorMap.set(aBox.id, aTop + aSlice);
  });

  // 2. Specific Account -> Modality / Specific Credit Card ribbons
  const accRightCursorMap = new Map<string, number>();
  const accRightTotalMap = new Map<string, number>();
  const modLeftCursorMap = new Map<string, number>();
  accountBoxes.forEach((b) => accRightCursorMap.set(b.id, b.y + 4));
  modalityBoxes.forEach((b) => modLeftCursorMap.set(b.id, b.y + 3));
  sub.accountModalityLinks.forEach((l) => {
    accRightTotalMap.set(
      l.accountNodeId,
      (accRightTotalMap.get(l.accountNodeId) ?? 0) + l.amountCents
    );
  });

  const sortedAccModLinks = [...sub.accountModalityLinks].sort((a, b) => {
    const aA = accBoxMap.get(a.accountNodeId)?.y ?? 0;
    const aB = accBoxMap.get(b.accountNodeId)?.y ?? 0;
    if (aA !== aB) return aA - aB;
    return (modBoxMap.get(a.modalityId)?.y ?? 0) - (modBoxMap.get(b.modalityId)?.y ?? 0);
  });

  sortedAccModLinks.forEach((link) => {
    const aBox = accBoxMap.get(link.accountNodeId);
    const mBox = modBoxMap.get(link.modalityId);
    if (!aBox || !mBox || link.amountCents <= 0) return;

    const aUsable = Math.max(8, aBox.h - 8);
    const mUsable = Math.max(6, mBox.h - 6);
    const aOutTotal = Math.max(1, accRightTotalMap.get(aBox.id) ?? link.amountCents);

    const aSlice = Math.max(3, (link.amountCents / aOutTotal) * aUsable);
    const mSlice = Math.max(3, (link.amountCents / Math.max(1, mBox.amountCents)) * mUsable);

    const aTop = accRightCursorMap.get(aBox.id) ?? aBox.y + 4;
    const mTop = modLeftCursorMap.get(mBox.id) ?? mBox.y + 3;

    ribbons.push({
      key: `mod_${link.accountNodeId}_${link.modalityId}`,
      d: buildRibbon(
        aBox.x + aBox.w,
        aTop,
        Math.min(aBox.y + aBox.h - 3, aTop + aSlice),
        mBox.x,
        mTop,
        Math.min(mBox.y + mBox.h - 2, mTop + mSlice)
      ),
      fill: 'url(#sankey-neutral-flow)',
      hoverTitle: `${link.accountLabel} → ${link.modalityLabel}`,
      hoverSubtitle: `Meio de pagamento ${sub.ownership}`,
      amountCents: link.amountCents,
    });

    accRightCursorMap.set(aBox.id, aTop + aSlice);
    modLeftCursorMap.set(mBox.id, mTop + mSlice);
  });

  // 3. Modality / Specific Credit Card -> Expenses ribbons
  const modRightCursorMap = new Map<string, number>();
  const expLeftCursorMap = new Map<string, number>();
  modalityBoxes.forEach((b) => modRightCursorMap.set(b.id, b.y + 3));
  expenseBoxes.forEach((b) => expLeftCursorMap.set(b.id, b.y + 3));

  const sortedModExpLinks = [...sub.modalityExpenseLinks].sort((a, b) => {
    const mA = modBoxMap.get(a.modalityId)?.y ?? 0;
    const mB = modBoxMap.get(b.modalityId)?.y ?? 0;
    if (mA !== mB) return mA - mB;
    return (expBoxMap.get(a.expenseId)?.y ?? 0) - (expBoxMap.get(b.expenseId)?.y ?? 0);
  });

  sortedModExpLinks.forEach((link) => {
    const mBox = modBoxMap.get(link.modalityId);
    const eBox = expBoxMap.get(link.expenseId);
    if (!mBox || !eBox || link.amountCents <= 0) return;

    const mUsable = Math.max(6, mBox.h - 6);
    const eUsable = Math.max(6, eBox.h - 6);

    const mSlice = Math.max(2.5, (link.amountCents / Math.max(1, mBox.amountCents)) * mUsable);
    const eSlice = Math.max(2.5, (link.amountCents / Math.max(1, eBox.amountCents)) * eUsable);

    const mTop = modRightCursorMap.get(mBox.id) ?? mBox.y + 3;
    const eTop = expLeftCursorMap.get(eBox.id) ?? eBox.y + 3;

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

    modRightCursorMap.set(mBox.id, mTop + mSlice);
    expLeftCursorMap.set(eBox.id, eTop + eSlice);
  });

  return {
    incomeBoxes,
    accountBoxes,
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
      data.pj.accounts.length,
      data.pj.modalities.length,
      data.pj.expenses.length,
      2
    );
    const pfMaxRows = Math.max(
      data.pf.incomes.length,
      data.pf.accounts.length,
      data.pf.modalities.length,
      data.pf.expenses.length,
      2
    );

    const pjContentH = Math.max(176, pjMaxRows * 58);
    const pfContentH = Math.max(206, pfMaxRows * 58);

    const allAccountVolumes = [
      ...data.pj.accounts.map((a) => a.volumeCents),
      ...data.pf.accounts.map((a) => a.volumeCents),
    ];
    const maxGlobalAccountVolume = Math.max(...allAccountVolumes, 1);

    const headerOffset = 34;
    const pjLaneY = headerOffset;
    const pjBoxH = pjContentH + 44;

    const interLaneGap = 44;
    const pfLaneY = pjLaneY + pjBoxH + interLaneGap;
    const pfBoxH = pfContentH + 44;

    const pjLayout = computeSwimlaneLayout(
      data.pj,
      pjLaneY + 30,
      pjContentH,
      maxGlobalAccountVolume
    );
    const pfLayout = computeSwimlaneLayout(
      data.pf,
      pfLaneY + 30,
      pfContentH,
      maxGlobalAccountVolume
    );

    const accountBoxById = new Map<string, AccountRectBox>();
    pjLayout.accountBoxes.forEach((b) => accountBoxById.set(b.id, b));
    pfLayout.accountBoxes.forEach((b) => accountBoxById.set(b.id, b));

    // Anchor Investments vertically beneath the Itaú PF account (or bottom-most PF account) so arrows never cross other accounts
    const itauPfBox = pfLayout.accountBoxes.find((b) => /ita[uú]/i.test(b.label));
    const primaryPfBox =
      itauPfBox ||
      accountBoxById.get(data.investments.primaryPfAccountNodeId) ||
      pfLayout.accountBoxes[pfLayout.accountBoxes.length - 1];
    const bottomPfBox = pfLayout.accountBoxes[pfLayout.accountBoxes.length - 1];
    const col2CenterX = COL2_X + COL2_W / 2;
    const invAnchorX = primaryPfBox ? primaryPfBox.x + primaryPfBox.w / 2 : col2CenterX;
    // If another account sits below the primary PF box, start the vertical drop right below the PF lane to avoid crossing it
    const crossesAnotherAccount =
      primaryPfBox && bottomPfBox && primaryPfBox.id !== bottomPfBox.id && bottomPfBox.y > primaryPfBox.y;
    const invAnchorTopY = crossesAnotherAccount
      ? pfLaneY + pfBoxH - 4
      : primaryPfBox
      ? primaryPfBox.y + primaryPfBox.h
      : pfLaneY + pfBoxH - 20;

    const invW = 204;
    const invH = 52;
    const invX = invAnchorX - invW / 2;
    const invY = pfLaneY + pfBoxH + 52;

    const totalSvgH = invY + invH + 28;

    return {
      pjLaneY,
      pjBoxH,
      pfLaneY,
      pfBoxH,
      pjLayout,
      pfLayout,
      accountBoxById,
      invAnchorX,
      invAnchorTopY,
      invBox: { x: invX, y: invY, w: invW, h: invH },
      totalSvgH,
    };
  }, [data]);

  const isDimmed = (key: string) => hovered !== null && hovered.highlightKey !== key;

  const pjLastAccountBox =
    layout.pjLayout.accountBoxes[layout.pjLayout.accountBoxes.length - 1];
  const pfFirstAccountBox = layout.pfLayout.accountBoxes[0];

  const renderSwimlane = (
    sub: SubgraphFlowData,
    laneY: number,
    boxH: number,
    laneLayout: ReturnType<typeof computeSwimlaneLayout>,
    title: string
  ) => (
    <g>
      <rect
        x={12}
        y={laneY}
        width={SVG_W - 24}
        height={boxH}
        rx={10}
        fill="none"
        stroke="currentColor"
        className="text-[#D4D4CE] dark:text-[#2E2E33]"
        strokeWidth="1"
        strokeDasharray="5 5"
      />
      <text
        x={28}
        y={laneY + 20}
        fontSize="11"
        fontWeight="600"
        letterSpacing="0.04em"
        className="fill-[#6E6E73] dark:fill-[#8E8E93]"
      >
        {title}
      </text>

      {/* Ribbons */}
      {laneLayout.ribbons.map((r) => (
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

      {/* Column 1: Income Nodes (Green Gradient) */}
      {laneLayout.incomeBoxes.map((node) => (
        <g
          key={node.id}
          className="cursor-pointer"
          onMouseEnter={() =>
            setHovered({
              title: node.label,
              subtitle: `Renda ${sub.ownership} (${node.percentage}%)`,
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
            x={node.x + 11}
            y={node.y + node.h / 2 - 4}
            fill="#F5F5F5"
            fontSize="11.5"
            fontWeight="600"
          >
            {truncateText(node.label, 21)}
          </text>
          <text
            x={node.x + 11}
            y={node.y + node.h / 2 + 12}
            fill="#C8E6C9"
            fontSize="10.5"
            fontFamily="var(--font-mono)"
          >
            {formatCurrency(node.amountCents)}
          </text>
        </g>
      ))}

      {/* Column 2: Explicit Named Bank Accounts (Proportional Neutral Gray) */}
      {laneLayout.accountBoxes.map((acc) => {
        const showInstitutionLine = acc.h >= 52;
        return (
          <g
            key={acc.id}
            className="cursor-pointer"
            onMouseEnter={() =>
              setHovered({
                title: `${acc.label} (${acc.institution} · ${acc.ownership})`,
                subtitle: `Entradas ${formatCurrency(acc.inflowCents)} · Saídas ${formatCurrency(acc.outflowCents)}`,
                amountCents: acc.amountCents,
                highlightKey: acc.id,
              })
            }
            onMouseLeave={() => setHovered(null)}
          >
            <rect
              x={acc.x}
              y={acc.y}
              width={acc.w}
              height={acc.h}
              rx={8}
              className="fill-[#E4E4E7] dark:fill-[#212529] stroke-[#98989D] dark:stroke-[#6C757D]"
              strokeWidth="1.5"
            />
            {showInstitutionLine ? (
              <>
                <text
                  x={acc.x + acc.w / 2}
                  y={acc.y + acc.h / 2 - 11}
                  textAnchor="middle"
                  className="fill-[#111111] dark:fill-[#F5F5F5]"
                  fontSize="12"
                  fontWeight="700"
                >
                  {truncateText(acc.label, 20)}
                </text>
                <text
                  x={acc.x + acc.w / 2}
                  y={acc.y + acc.h / 2 + 3}
                  textAnchor="middle"
                  className="fill-[#6E6E73] dark:fill-[#8E8E93]"
                  fontSize="9.5"
                  fontWeight="500"
                >
                  {truncateText(`${acc.institution} · ${acc.ownership}`, 24)}
                </text>
                <text
                  x={acc.x + acc.w / 2}
                  y={acc.y + acc.h / 2 + 17}
                  textAnchor="middle"
                  className="fill-[#3F3F46] dark:fill-[#D4D4D8]"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                >
                  {formatCurrency(acc.amountCents)}
                </text>
              </>
            ) : (
              <>
                <text
                  x={acc.x + acc.w / 2}
                  y={acc.y + acc.h / 2 - 4}
                  textAnchor="middle"
                  className="fill-[#111111] dark:fill-[#F5F5F5]"
                  fontSize="11.5"
                  fontWeight="700"
                >
                  {truncateText(acc.label, 20)}
                </text>
                <text
                  x={acc.x + acc.w / 2}
                  y={acc.y + acc.h / 2 + 11}
                  textAnchor="middle"
                  className="fill-[#52525B] dark:fill-[#ADB5BD]"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {formatCurrency(acc.amountCents)}
                </text>
              </>
            )}
          </g>
        );
      })}

      {/* Column 3: Payment Modalities & Specific Credit Cards (Neutral Gray, Strictly Isolated) */}
      {laneLayout.modalityBoxes.map((node) => (
        <g
          key={node.id}
          className="cursor-pointer"
          onMouseEnter={() =>
            setHovered({
              title: node.label,
              subtitle: `${node.subtitle || `Modalidade ${sub.ownership}`} (${node.percentage}%)`,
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
            className={
              node.isCreditCard
                ? 'fill-[#EAEAE4] dark:fill-[#2B2F36] stroke-[#71717A] dark:stroke-[#6C757D]'
                : 'fill-[#F0F0EC] dark:fill-[#343A40] stroke-[#B8B8B2] dark:stroke-[#495057]'
            }
            strokeWidth={node.isCreditCard ? '1.3' : '1'}
          />
          {node.isCreditCard && (
            <rect
              x={node.x + 1}
              y={node.y + 4}
              width={3}
              height={Math.max(8, node.h - 8)}
              rx={1.5}
              className="fill-[#52525B] dark:fill-[#A1A1AA]"
            />
          )}
          <text
            x={node.x + (node.isCreditCard ? 12 : 11)}
            y={node.y + node.h / 2 - 3}
            className="fill-[#111111] dark:fill-[#E9ECEF]"
            fontSize="11"
            fontWeight="600"
          >
            {truncateText(node.label, 24)}
          </text>
          <text
            x={node.x + (node.isCreditCard ? 12 : 11)}
            y={node.y + node.h / 2 + 11}
            className="fill-[#6E6E73] dark:fill-[#ADB5BD]"
            fontSize="10"
            fontFamily="var(--font-mono)"
          >
            {formatCurrency(node.amountCents)}
            {node.isCreditCard ? ` · ${sub.ownership}` : ''}
          </text>
        </g>
      ))}

      {/* Column 4: Expense Nodes (Red Gradient) */}
      {laneLayout.expenseBoxes.map((node) => (
        <g
          key={node.id}
          className="cursor-pointer"
          onMouseEnter={() =>
            setHovered({
              title: node.label,
              subtitle: `Despesa ${sub.ownership} (${node.percentage}%)`,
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
            x={node.x + 11}
            y={node.y + node.h / 2 - 3}
            fill="#F5F5F5"
            fontSize="11.5"
            fontWeight="600"
          >
            {truncateText(node.label, 24)}
          </text>
          <text
            x={node.x + 11}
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
  );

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
            Fontes de Renda → Contas Bancárias → Meios & Cartões → Despesas
          </p>
        </div>

        {/* Live Inspector Readout */}
        <div className="min-h-[34px] flex items-center sm:justify-end">
          {hovered ? (
            <div className="flex flex-wrap items-center gap-2.5 text-xs bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2A2A2E] rounded-lg px-3 py-1.5">
              <span className="text-[#6E6E73] dark:text-[#8E8E93]">{hovered.subtitle}</span>
              <span className="font-medium text-[#111111] dark:text-[#F5F5F5]">
                {hovered.title}
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#111111] dark:text-white">
                {formatCurrency(hovered.amountCents)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-3 text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
              <span>Renda</span>
              <span aria-hidden="true">·</span>
              <span>Contas ({data.pj.accounts.length + data.pf.accounts.length})</span>
              <span aria-hidden="true">·</span>
              <span>Cartões & Meios</span>
              <span aria-hidden="true">·</span>
              <span>Despesas</span>
            </div>
          )}
        </div>
      </div>

      {/* Responsive Horizontal Scroll Wrapper */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[840px]">
          <svg
            viewBox={`0 0 ${SVG_W} ${layout.totalSvgH}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label="Diagrama de fluxo de caixa segregado entre contas PJ, contas PF, cartões específicos e Investimentos"
          >
            <defs>
              <linearGradient id="income-grad-dark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1B4332" />
                <stop offset="100%" stopColor="#2D6A4F" />
              </linearGradient>

              <linearGradient id="expense-grad-dark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4A1515" />
                <stop offset="100%" stopColor="#7A2020" />
              </linearGradient>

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

              <marker
                id="arrow-down-gray"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 2 1 L 8 5 L 2 9" fill="none" stroke="#8E8E93" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
              <marker
                id="arrow-up-gray"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 2 1 L 8 5 L 2 9" fill="none" stroke="#8E8E93" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
            </defs>

            {/* Column Hierarchy Labels (Top) */}
            <g className="fill-[#6E6E73] dark:fill-[#8E8E93]" fontSize="11" fontWeight="600">
              <text x={COL1_X} y={18}>FONTES DE RENDA</text>
              <text x={COL2_X} y={18}>CONTAS BANCÁRIAS</text>
              <text x={COL3_X} y={18}>MODALIDADES & CARTÕES</text>
              <text x={COL4_X} y={18}>GASTOS / DESPESAS</text>
            </g>

            {/* SUBGRAPH 1: PESSOA JURÍDICA (PJ) */}
            {renderSwimlane(
              data.pj,
              layout.pjLaneY,
              layout.pjBoxH,
              layout.pjLayout,
              'SUB-REDE: PESSOA JURÍDICA (PJ)'
            )}

            {/* DIRECT NEUTRAL GRAY LINKS BETWEEN SPECIFIC PJ & PF ACCOUNTS */}
            <g>
              {data.transfers.links.length > 0 ? (
                data.transfers.links.map((tLink, idx) => {
                  const fromBox = layout.accountBoxById.get(tLink.fromAccountNodeId);
                  const toBox = layout.accountBoxById.get(tLink.toAccountNodeId);
                  if (!fromBox || !toBox) return null;

                  const upperBox = tLink.direction === 'PJ_TO_PF' ? fromBox : toBox;
                  const lowerBox = tLink.direction === 'PJ_TO_PF' ? toBox : fromBox;
                  const isDirectAdjacent =
                    pjLastAccountBox?.id === upperBox.id && pfFirstAccountBox?.id === lowerBox.id;

                  const strokeW = Math.min(8, Math.max(2.5, tLink.amountCents / 120000));
                  const offset =
                    data.transfers.links.length > 1
                      ? (idx - (data.transfers.links.length - 1) / 2) * 14
                      : 0;

                  const hoverHandlers = {
                    onMouseEnter: () =>
                      setHovered({
                        title: `${tLink.fromAccountLabel} → ${tLink.toAccountLabel}`,
                        subtitle:
                          tLink.direction === 'PJ_TO_PF'
                            ? 'Transferência PJ → PF (Pró-labore / Lucros)'
                            : 'Transferência PF → PJ',
                        amountCents: tLink.amountCents,
                        highlightKey: `transfer_${idx}`,
                      }),
                    onMouseLeave: () => setHovered(null),
                  };

                  if (isDirectAdjacent) {
                    const xPos = COL2_X + COL2_W / 2 + offset;
                    return (
                      <line
                        key={`${tLink.direction}_${tLink.fromAccountNodeId}_${tLink.toAccountNodeId}`}
                        x1={xPos}
                        y1={upperBox.y + upperBox.h}
                        x2={xPos}
                        y2={lowerBox.y}
                        stroke="#71717A"
                        strokeWidth={strokeW}
                        className="cursor-pointer hover:stroke-[#111111] dark:hover:stroke-white transition-colors"
                        {...hoverHandlers}
                      />
                    );
                  }

                  // Smooth gutter route along the left shoulder of Column 2 so it never crosses other account boxes
                  const gutterX = COL2_X - 18 - idx * 8;
                  const startY = upperBox.y + upperBox.h / 2;
                  const endY = lowerBox.y + lowerBox.h / 2;
                  const pathD = `M ${COL2_X} ${startY} C ${gutterX} ${startY}, ${gutterX} ${endY}, ${COL2_X} ${endY}`;

                  return (
                    <path
                      key={`${tLink.direction}_${tLink.fromAccountNodeId}_${tLink.toAccountNodeId}`}
                      d={pathD}
                      fill="none"
                      stroke="#71717A"
                      strokeWidth={strokeW}
                      strokeLinecap="round"
                      className="cursor-pointer hover:stroke-[#111111] dark:hover:stroke-white transition-colors"
                      {...hoverHandlers}
                    />
                  );
                })
              ) : (
                pjLastAccountBox &&
                pfFirstAccountBox && (
                  <line
                    x1={COL2_X + COL2_W / 2}
                    y1={pjLastAccountBox.y + pjLastAccountBox.h}
                    x2={COL2_X + COL2_W / 2}
                    y2={pfFirstAccountBox.y}
                    stroke="#71717A"
                    strokeOpacity="0.35"
                    strokeWidth="2"
                  />
                )
              )}
            </g>

            {/* SUBGRAPH 2: PESSOA FÍSICA (PF) */}
            {renderSwimlane(
              data.pf,
              layout.pfLaneY,
              layout.pfBoxH,
              layout.pfLayout,
              'SUB-REDE: PESSOA FÍSICA (PF)'
            )}

            {/* VERTICAL NEUTRAL GRAY LINKS: CONTA PF <-> CONSTANT-SIZE INVESTMENTS MODULE */}
            <g>
              {/* Left Vertical Line: Aportes (Conta PF -> Investimentos) */}
              <line
                x1={layout.invAnchorX - 28}
                y1={layout.invAnchorTopY}
                x2={layout.invAnchorX - 28}
                y2={layout.invBox.y - 4}
                stroke="#8E8E93"
                strokeWidth={data.investments.contributionsCents > 0 ? 2.5 : 1.5}
                strokeDasharray="4 4"
                markerEnd="url(#arrow-down-gray)"
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    title: `Aportes (${data.investments.primaryPfAccountLabel} → Investimentos)`,
                    subtitle: 'Alocação Patrimonial',
                    amountCents: data.investments.contributionsCents,
                    highlightKey: 'inv_contrib',
                  })
                }
                onMouseLeave={() => setHovered(null)}
              />
              <text
                x={layout.invAnchorX - 40}
                y={layout.invBox.y - 18}
                textAnchor="end"
                fontSize="10.5"
                className="fill-[#6E6E73] dark:fill-[#8E8E93]"
              >
                Aportes · {formatCurrency(data.investments.contributionsCents)}
              </text>

              {/* Right Vertical Line: Dividendos / Rendimentos (Investimentos -> Conta PF) */}
              <line
                x1={layout.invAnchorX + 28}
                y1={layout.invBox.y}
                x2={layout.invAnchorX + 28}
                y2={layout.invAnchorTopY + 4}
                stroke="#8E8E93"
                strokeWidth={data.investments.dividendsAndWithdrawalsCents > 0 ? 2.5 : 1.5}
                strokeDasharray="4 4"
                markerEnd="url(#arrow-up-gray)"
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    title: `Dividendos & Rendimentos (Investimentos → ${data.investments.primaryPfAccountLabel})`,
                    subtitle: 'Retorno em Caixa',
                    amountCents: data.investments.dividendsAndWithdrawalsCents,
                    highlightKey: 'inv_div',
                  })
                }
                onMouseLeave={() => setHovered(null)}
              />
              <text
                x={layout.invAnchorX + 40}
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
          <span>Contas individuais e cartões específicos exibidos sem mistura PJ/PF</span>
          <span aria-hidden="true">·</span>
          <span>Dividendos conectados exclusivamente a Investimentos → PF</span>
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
