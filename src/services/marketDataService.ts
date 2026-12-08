/**
 * Aureum — Decoupled Market Data Service
 *
 * Fontes suportadas (sem dados falsos silenciosos):
 * 1. Taxa Selic Meta anual via API oficial do Banco Central do Brasil (SGS 432)
 *    com cache local de 24h e fallback editável caso offline.
 * 2. Ponte Google Sheets (CSV publicado com fórmulas =GOOGLEFINANCE) contendo
 *    colunas: ticker,preco,pvp,ultimo_dividendo_cota,data_com
 *
 * REGRA ESTRITA: Nunca inventa nem substitui silenciosamente preços, Selic ou
 * dividendos por valores mockados quando a requisição falhar.
 */

import { FixedPortfolioTicker } from '../types';
import { isFixedPortfolioTicker, round4 } from '../domain/investmentEngine';

export const BCB_SELIC_URL =
  'https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json';

const SELIC_CACHE_KEY = 'aureum_bcb_selic_cache_v1';
const SELIC_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

export interface SelicCacheRecord {
  ratePct: number;
  referenceDate: string; // dd/MM/yyyy retornado pelo BCB
  fetchedAt: string; // ISO timestamp
}

export interface SelicFetchResult {
  ok: boolean;
  ratePct?: number;
  referenceDate?: string;
  fetchedAt?: string;
  fromCache?: boolean;
  error?: string;
}

export interface ParsedMarketRow {
  ticker: FixedPortfolioTicker;
  precoCents: number | null;
  pvp: number | null;
  ultimoDividendoCotaCents: number | null;
  dataCom: string | null; // YYYY-MM-DD
}

export interface SheetsSyncResult {
  ok: boolean;
  rows: ParsedMarketRow[];
  syncedAt: string;
  error?: string;
  warnings?: string[];
}

/**
 * Parseia número em formato pt-BR ("1.234,56" ou "10,45") ou internacional ("10.45")
 */
export function parseFlexibleDecimal(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.replace(/[R$\s%"]/g, '').trim();
  if (!trimmed || trimmed === '-' || trimmed.toUpperCase() === 'N/A' || trimmed.startsWith('#')) {
    return null;
  }
  let normalized = trimmed;
  if (normalized.includes(',') && normalized.includes('.')) {
    // Decide which is decimal separator by last occurrence
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (normalized.includes(',')) {
    normalized = normalized.replace(',', '.');
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return num;
}

/**
 * Converte data dd/MM/yyyy ou YYYY-MM-DD para ISO YYYY-MM-DD
 */
export function parseFlexibleDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const clean = raw.replace(/["\s]/g, '').trim();
  if (!clean) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const brMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(clean);
  if (brMatch) {
    const dd = brMatch[1].padStart(2, '0');
    const mm = brMatch[2].padStart(2, '0');
    const yyyy = brMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  return null;
}

/**
 * Divide uma linha CSV respeitando aspas duplas (suporta vírgula ou ponto-e-vírgula)
 */
function splitCsvLine(line: string, delimiter: string): string[] {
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
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parser determinístico para o CSV publicado do Google Sheets.
 * Colunas esperadas: ticker,preco,pvp,ultimo_dividendo_cota,data_com
 * Ignora ativos fora do universo fixo e nunca inventa dados para linhas inválidas.
 */
export function parseMarketCsv(csvText: string): {
  rows: ParsedMarketRow[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const rawLines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length < 2) {
    return {
      rows: [],
      warnings: ['CSV vazio ou sem linhas de dados após o cabeçalho.'],
    };
  }

  // Detect delimiter from header
  const headerLine = rawLines[0];
  const delimiter =
    (headerLine.match(/;/g)?.length ?? 0) > (headerLine.match(/,/g)?.length ?? 0) ? ';' : ',';

  const headers = splitCsvLine(headerLine, delimiter).map((h) =>
    h
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_]/g, '')
  );

  const tickerIdx = headers.findIndex((h) => h === 'ticker' || h === 'ativo' || h === 'codigo');
  const precoIdx = headers.findIndex((h) => h === 'preco' || h === 'price' || h === 'cotacao');
  const pvpIdx = headers.findIndex((h) => h === 'pvp' || h === 'p_vp');
  const divIdx = headers.findIndex(
    (h) =>
      h === 'ultimo_dividendo_cota' ||
      h === 'dividendo_cota' ||
      h === 'dividendo' ||
      h === 'provento'
  );
  const dataComIdx = headers.findIndex((h) => h === 'data_com' || h === 'datacom');

  if (tickerIdx === -1) {
    return {
      rows: [],
      warnings: ['Cabeçalho obrigatório "ticker" não encontrado no CSV.'],
    };
  }

  const rows: ParsedMarketRow[] = [];

  for (let i = 1; i < rawLines.length; i++) {
    const cols = splitCsvLine(rawLines[i], delimiter);
    const rawTicker = (cols[tickerIdx] || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!rawTicker) continue;

    if (!isFixedPortfolioTicker(rawTicker) || rawTicker === 'RF') {
      continue; // Isolamento estrito ao universo dos 5 tickers negociados em bolsa
    }

    const parsedPreco = precoIdx >= 0 ? parseFlexibleDecimal(cols[precoIdx]) : null;
    const parsedPvp = pvpIdx >= 0 ? parseFlexibleDecimal(cols[pvpIdx]) : null;
    const parsedDiv = divIdx >= 0 ? parseFlexibleDecimal(cols[divIdx]) : null;
    const parsedDataCom = dataComIdx >= 0 ? parseFlexibleDate(cols[dataComIdx]) : null;

    if (parsedPreco === null && parsedPvp === null && parsedDiv === null) {
      warnings.push(`Linha ${i + 1} (${rawTicker}): nenhum valor numérico válido encontrado.`);
      continue;
    }

    rows.push({
      ticker: rawTicker,
      precoCents: parsedPreco !== null && parsedPreco > 0 ? Math.round(parsedPreco * 100) : null,
      pvp: parsedPvp !== null && parsedPvp > 0 ? round4(parsedPvp) : null,
      ultimoDividendoCotaCents:
        parsedDiv !== null && parsedDiv >= 0 ? Math.round(parsedDiv * 100) : null,
      dataCom: parsedDataCom,
    });
  }

  return { rows, warnings };
}

function readSelicCache(): SelicCacheRecord | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(SELIC_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SelicCacheRecord;
    if (typeof parsed.ratePct !== 'number' || !parsed.fetchedAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSelicCache(record: SelicCacheRecord): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SELIC_CACHE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Consulta a Taxa Selic Meta anual oficial do Banco Central do Brasil (SGS 432).
 * Usa cache local de 24h (a menos que forceRefresh = true).
 * Em caso de falha/offline, retorna ok: false sem inventar valor.
 */
export async function fetchSelicBCB(forceRefresh = false): Promise<SelicFetchResult> {
  const cached = readSelicCache();
  if (!forceRefresh && cached) {
    const ageMs = Date.now() - new Date(cached.fetchedAt).getTime();
    if (ageMs >= 0 && ageMs < SELIC_CACHE_TTL_MS) {
      return {
        ok: true,
        ratePct: cached.ratePct,
        referenceDate: cached.referenceDate,
        fetchedAt: cached.fetchedAt,
        fromCache: true,
      };
    }
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(BCB_SELIC_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`BCB retornou HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!Array.isArray(data) || data.length === 0 || !data[0]?.valor) {
      throw new Error('Resposta inesperada da API do Banco Central.');
    }

    const ratePct = parseFlexibleDecimal(String(data[0].valor));
    if (ratePct === null || ratePct <= 0) {
      throw new Error('Valor de Taxa Selic inválido retornado pelo BCB.');
    }

    const record: SelicCacheRecord = {
      ratePct: round4(ratePct),
      referenceDate: String(data[0].data || ''),
      fetchedAt: new Date().toISOString(),
    };
    writeSelicCache(record);

    return {
      ok: true,
      ratePct: record.ratePct,
      referenceDate: record.referenceDate,
      fetchedAt: record.fetchedAt,
      fromCache: false,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Não foi possível consultar a API do BCB.';
    return {
      ok: false,
      ratePct: cached?.ratePct,
      referenceDate: cached?.referenceDate,
      fetchedAt: cached?.fetchedAt,
      error: `Falha ao consultar Selic no BCB (${message}). Mantido o último valor salvo.`,
    };
  }
}

/**
 * Busca e faz parse do CSV publicado do Google Sheets configurado pelo usuário.
 * Nunca substitui silenciosamente por valores fictícios em caso de erro.
 */
export async function fetchGoogleSheetsMarketCsv(csvUrl: string): Promise<SheetsSyncResult> {
  const syncedAt = new Date().toISOString();
  const trimmed = csvUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      rows: [],
      syncedAt,
      error: 'Nenhuma URL de CSV publicado do Google Sheets está configurada.',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error('Protocolo inválido');
    }
  } catch {
    return {
      ok: false,
      rows: [],
      syncedAt,
      error: 'URL do Google Sheets inválida. Cole o link "Publicar na Web (CSV)".',
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    const response = await fetch(parsedUrl.toString(), {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const text = await response.text();
    const { rows, warnings } = parseMarketCsv(text);

    if (rows.length === 0) {
      return {
        ok: false,
        rows: [],
        syncedAt,
        warnings,
        error:
          warnings[0] ||
          'Nenhum dos 5 tickers fixos (WRLD11, DIVD11, MXRF11, BTLG11, SNEL11) foi encontrado no CSV.',
      };
    }

    return {
      ok: true,
      rows,
      syncedAt,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro de rede ou CORS';
    return {
      ok: false,
      rows: [],
      syncedAt,
      error: `Falha ao baixar CSV do Google Sheets (${message}). Os valores salvos localmente foram mantidos.`,
    };
  }
}

export const GOOGLE_SHEETS_CSV_TEMPLATE = {
  headers: ['ticker', 'preco', 'pvp', 'ultimo_dividendo_cota', 'data_com'],
  sampleRows: [
    ['WRLD11', '=GOOGLEFINANCE("BVMF:WRLD11";"price")', '', '0', ''],
    ['DIVD11', '=GOOGLEFINANCE("BVMF:DIVD11";"price")', '', '0,82', '28/11/2026'],
    ['MXRF11', '=GOOGLEFINANCE("BVMF:MXRF11";"price")', '0,98', '0,10', '30/11/2026'],
    ['BTLG11', '=GOOGLEFINANCE("BVMF:BTLG11";"price")', '0,95', '0,78', '15/11/2026'],
    ['SNEL11', '=GOOGLEFINANCE("BVMF:SNEL11";"price")', '1,03', '0,10', '15/11/2026'],
  ],
  instructions: [
    'Crie uma planilha no Google Sheets com exatamente estas 5 colunas na linha 1: ticker, preco, pvp, ultimo_dividendo_cota, data_com.',
    'Use =GOOGLEFINANCE("BVMF:TICKER"; "price") na coluna preco e mantenha P/VP e dividendo por cota atualizados para os FIIs e DIVD11.',
    'No Google Sheets, vá em Arquivo → Compartilhar → Publicar na Web, escolha a aba e o formato "Valores separados por vírgula (.csv)".',
    'Cole o link CSV gerado no campo de configuração acima e clique em Sincronizar.',
  ],
};
