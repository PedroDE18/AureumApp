import { CreditCard, Transaction } from '../types';
import { getStatementMonthForDate } from '../domain/financial';

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseAmountToSignedCents(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, '').replace(/[R$]/g, '');
  if (!cleaned) return null;
  const isNeg = cleaned.startsWith('-');
  const unsigned = cleaned.replace(/^[-+]/, '');

  let normalized = unsigned;
  if (unsigned.includes(',') && unsigned.includes('.')) {
    // e.g. 2.380,68 -> 2380.68
    normalized = unsigned.replace(/\./g, '').replace(',', '.');
  } else if (unsigned.includes(',')) {
    // e.g. 68,70 -> 68.70
    normalized = unsigned.replace(',', '.');
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  const cents = Math.round(num * 100);
  return isNeg ? -cents : cents;
}

export interface ParsedStatementResult {
  transactions: Transaction[];
  skippedPayments: number;
  skippedInvalid: number;
}

/**
 * Parses pasted or uploaded Nubank (`date,title,amount`) and Itaú
 * (`,Data,Lançamento,Parcelamento,Valor,...`) CSV blocks into Transactions.
 * - All expenses are categorized as "Outros".
 * - Handles duplicate headers, quotes, PT-BR/US decimals, and refunds.
 */
export function parseStatementCsv(
  rawText: string,
  options: {
    nubankCard?: CreditCard;
    itauCard?: CreditCard;
    fallbackCard?: CreditCard;
    includePayments?: boolean;
  }
): ParsedStatementResult {
  const lines = rawText.split(/\r?\n/);
  const transactions: Transaction[] = [];
  const seenKeys = new Set<string>();
  let skippedPayments = 0;
  let skippedInvalid = 0;
  let currentFormat: 'NUBANK' | 'ITAU' | null = null;
  const tsBase = Date.now();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = splitCsvLine(line);

    // Detect format headers dynamically so mixed pasted blocks work seamlessly
    if (cols[0]?.toLowerCase() === 'date' && cols[1]?.toLowerCase() === 'title') {
      currentFormat = 'NUBANK';
      continue;
    }
    if (cols[1]?.toLowerCase() === 'data' && cols[2]?.toLowerCase().includes('lan')) {
      currentFormat = 'ITAU';
      continue;
    }

    const isIsoDate = (s: string | undefined) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

    let date = '';
    let description = '';
    let amountRaw = '';
    let installmentLabel = '';
    let targetCard: CreditCard | undefined;

    if (currentFormat === 'ITAU' || (!currentFormat && isIsoDate(cols[1]))) {
      if (!isIsoDate(cols[1])) {
        continue;
      }
      date = cols[1];
      description = (cols[2] || '').trim();
      installmentLabel = (cols[3] || '').trim();
      amountRaw = cols[4] || '';
      targetCard = options.itauCard || options.fallbackCard;
      if (installmentLabel) {
        description = `${description} (${installmentLabel})`;
      }
    } else if (currentFormat === 'NUBANK' || (!currentFormat && isIsoDate(cols[0]))) {
      if (!isIsoDate(cols[0])) {
        continue;
      }
      date = cols[0];
      description = (cols[1] || '').trim();
      amountRaw = cols[2] || '';
      targetCard = options.nubankCard || options.fallbackCard;
    } else {
      continue;
    }

    if (!targetCard || !description) {
      skippedInvalid += 1;
      continue;
    }

    const signedCents = parseAmountToSignedCents(amountRaw);
    if (signedCents === null || signedCents === 0) {
      skippedInvalid += 1;
      continue;
    }

    const lower = description.toLowerCase();
    const isPayment =
      lower.includes('pagamento recebido') ||
      lower.includes('pagamento debito automatico') ||
      lower.includes('pagamento débito automático');

    if (isPayment) {
      if (!options.includePayments) {
        skippedPayments += 1;
        continue;
      }
    }

    const isRefund = !isPayment && signedCents < 0;
    const absCents = Math.abs(signedCents);
    const dedupKey = `${date}|${description.toLowerCase()}|${absCents}|${targetCard.id}`;
    if (seenKeys.has(dedupKey)) {
      continue;
    }
    seenKeys.add(dedupKey);

    const billingMonth = getStatementMonthForDate(date, targetCard);

    transactions.push({
      id: `tx_imp_${tsBase}_${i}`,
      type: isPayment ? 'CARD_PAYMENT' : isRefund ? 'REFUND' : 'EXPENSE',
      amountCents: absCents,
      currency: targetCard.currency || 'BRL',
      date,
      billingMonth,
      description,
      category: isPayment ? 'Pagamento de Fatura' : 'Outros',
      accountId: targetCard.linkedAccountId,
      creditCardId: targetCard.id,
      paymentMethod: isPayment ? 'TRANSFER' : 'CREDIT_CARD',
      merchantOrSource: targetCard.institution,
      status: 'POSTED',
    });
  }

  return { transactions, skippedPayments, skippedInvalid };
}
