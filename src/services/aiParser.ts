/**
 * Aureum — Natural Language AI Quick Entry Parser
 * Implements Skill 6 and Section 6.3:
 * Parses informal Brazilian financial entries into structured suggestions.
 * Always produces a suggestion for user confirmation before writing to ledger.
 */

import { TransactionType, PaymentMethod } from '../types';
import { parseCurrencyToCents } from '../domain/financial';

export interface ParsedEntrySuggestion {
  rawText: string;
  type: TransactionType;
  amountCents: number;
  description: string;
  category: string;
  paymentMethod: PaymentMethod;
  accountSuggestionId?: string;
  date: string; // YYYY-MM-DD
  installments?: number;
  isProfessionalShift?: boolean;
  hospitalOrSource?: string;
  confidenceScore: number; // 0 to 1
  reasoning: string;
}

export class AIQuickParserService {
  /**
   * Deterministic Natural Language Parser for Brazilian financial inputs
   */
  static parse(text: string, todayIso: string = new Date().toISOString().split('T')[0]): ParsedEntrySuggestion {
    const raw = text.trim();
    const lower = raw.toLowerCase();

    // 1. Amount Extraction
    // Matches patterns like "85 reais", "R$ 85,00", "85,50", "1500", "2.400 reais"
    let amountCents = 0;
    const amountMatch = lower.match(/(?:r\$\s*|rs\s*)?(\d+(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(?:reais|real)?/i);

    if (amountMatch) {
      amountCents = parseCurrencyToCents(amountMatch[1]);
    }

    // 2. Transaction Type detection
    let type: TransactionType = 'EXPENSE';
    let isProfessionalShift = false;
    let hospitalOrSource = '';

    if (
      lower.includes('plantão') ||
      lower.includes('honorário') ||
      lower.includes('consulta') ||
      lower.includes('salário') ||
      lower.includes('recebi') ||
      lower.includes('recebimento')
    ) {
      type = 'INCOME';
      if (lower.includes('plantão') || lower.includes('hospital') || lower.includes('clínica') || lower.includes('unimed')) {
        isProfessionalShift = true;
      }
    } else if (lower.includes('transferi') || lower.includes('transferência') || lower.includes('ted para')) {
      type = 'TRANSFER';
    } else if (lower.includes('cartão') || lower.includes('crédito') || lower.includes('fatura') || lower.includes('parcela') || lower.includes('x ')) {
      type = 'CARD_PURCHASE';
    }

    // 3. Payment Method detection
    let paymentMethod: PaymentMethod = 'PIX';
    if (lower.includes('débito') || lower.includes('debito')) {
      paymentMethod = 'DEBIT_CARD';
    } else if (lower.includes('crédito') || lower.includes('credito') || lower.includes('cartão') || lower.includes('x ')) {
      paymentMethod = 'CREDIT_CARD';
    } else if (lower.includes('boleto')) {
      paymentMethod = 'BOLETO';
    } else if (lower.includes('dinheiro') || lower.includes('espécie')) {
      paymentMethod = 'CASH';
    } else if (lower.includes('transferência') || lower.includes('ted') || lower.includes('doc')) {
      paymentMethod = 'TRANSFER';
    }

    // 4. Category suggestion
    let category = 'Outros';
    if (lower.includes('almoço') || lower.includes('jantar') || lower.includes('comida') || lower.includes('restaurante') || lower.includes('mercado') || lower.includes('lanche') || lower.includes('café') || lower.includes('supermercado')) {
      category = 'Alimentação';
    } else if (lower.includes('uber') || lower.includes('táxi') || lower.includes('posto') || lower.includes('gasolina') || lower.includes('combustível') || lower.includes('estacionamento') || lower.includes('pedágio')) {
      category = 'Transporte';
    } else if (lower.includes('farmácia') || lower.includes('drogaria') || lower.includes('remédio') || lower.includes('médico') || lower.includes('exame') || lower.includes('dentista')) {
      category = 'Saúde';
    } else if (lower.includes('aluguel') || lower.includes('condomínio') || lower.includes('luz') || lower.includes('água') || lower.includes('internet') || lower.includes('consultório')) {
      category = 'Moradia & Consultório';
    } else if (type === 'INCOME') {
      category = isProfessionalShift ? 'Plantões Médicos' : 'Renda & Honorários';
    }

    // 5. Installments detection (e.g. "em 3x", "3 parcelas", "10x")
    let installments: number | undefined = undefined;
    const installmentMatch = lower.match(/(?:em\s*)?(\d+)\s*(?:x|parcelas)/i);
    if (installmentMatch) {
      installments = parseInt(installmentMatch[1], 10);
      type = 'CARD_PURCHASE';
      paymentMethod = 'CREDIT_CARD';
    }

    // 6. Hospital / Source extraction
    if (lower.includes('einstein')) hospitalOrSource = 'Hospital Albert Einstein';
    else if (lower.includes('sírio') || lower.includes('sirio')) hospitalOrSource = 'Hospital Sírio-Libanês';
    else if (lower.includes('são luiz') || lower.includes('sao luiz')) hospitalOrSource = 'Hospital São Luiz';
    else if (lower.includes('unimed')) hospitalOrSource = 'Unimed Cooperativa';
    else if (lower.includes('sabará') || lower.includes('sabara')) hospitalOrSource = 'Hospital Infantil Sabará';

    // 7. Clean Description
    // Remove amount phrases to leave meaningful subject
    let description = raw
      .replace(/(?:r\$\s*|rs\s*)?(\d+(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(?:reais|real)?/gi, '')
      .replace(/\s+(?:no\s+débito|no\s+crédito|no\s+pix|em\s+\d+x|\d+x)\s*/gi, '')
      .trim();

    if (!description || description.length < 2) {
      description = category;
    } else {
      // Capitalize first letter
      description = description.charAt(0).toUpperCase() + description.slice(1);
    }

    const confidenceScore = amountCents > 0 ? 0.92 : 0.6;
    const reasoning = `Valor identificado: ${amountCents > 0 ? 'R$ ' + (amountCents / 100).toFixed(2) : 'Ajustar valor'}; Categoria: ${category}; Pagamento: ${paymentMethod}${installments ? ` (${installments}x)` : ''}.`;

    return {
      rawText: raw,
      type,
      amountCents,
      description,
      category,
      paymentMethod,
      date: todayIso,
      installments,
      isProfessionalShift,
      hospitalOrSource: hospitalOrSource || undefined,
      confidenceScore,
      reasoning,
    };
  }
}
