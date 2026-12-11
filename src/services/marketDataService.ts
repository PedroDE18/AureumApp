/**
 * Aureum — Decoupled Market Data Service
 *
 * Fontes suportadas (sem dados falsos silenciosos):
 * 1. Taxa Selic Meta anual via API oficial do Banco Central do Brasil (SGS 432)
 *    com cache local de 24h e fallback editável caso offline.
 * 2. Ponte Google Sheets (URL publicada, link de compartilhamento, upload de .csv
 *    ou colagem direta) contendo colunas:
 *    ticker,preco,pvp,ultimo_dividendo_cota,data_com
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
  resolvedUrl?: string;
  error?: string;
  warnings?: string[];
}

const INVALID_TOKENS = new Set([
  '',
  '-',
  '—',
  '–',
  'N/A',
  'NA',
  'NAN',
  'NULL',
  'UNDEFINED',
  'LOADING...',
]);

/**
 * Parseia número em formato pt-BR ("R$ 1.234,56" ou "10,45") ou internacional ("R$ 56.72")
 * Trata NaN, #N/A, #ERROR!, -, — e células vazias explicitamente como null.
 */
export function parseFlexibleDecimal(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.replace(/[R$\s\u00A0%"]/g, '').trim();
  const upper = trimmed.toUpperCase();
  if (INVALID_TOKENS.has(upper) || trimmed.startsWith('#')) {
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
  if (!clean || INVALID_TOKENS.has(clean.toUpperCase())) return null;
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
 * Normaliza qualquer link do Google Sheets (/edit, /pubhtml, /pub, /export, /gviz)
 * em uma lista priorizada de URLs CSV compatíveis com CORS no navegador.
 */
export function normalizeGoogleSheetsCsvUrls(rawUrl: string): string[] {
  const trimmed = rawUrl.trim();
  if (!trimmed) return [];

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return [trimmed];
  }

  const candidates: string[] = [];
  const pushUnique = (u: string) => {
    if (u && !candidates.includes(u)) {
      candidates.push(u);
    }
  };

  if (parsed.hostname.includes('docs.google.com') && parsed.pathname.includes('/spreadsheets/')) {
    // Extract gid from query string or hash (#gid=12345)
    let gid = parsed.searchParams.get('gid');
    if (!gid && parsed.hash) {
      const hashMatch = /gid=(\d+)/.exec(parsed.hash);
      if (hashMatch) gid = hashMatch[1];
    }

    // Case 1: Published-to-web URL (/spreadsheets/d/e/2PACX-.../pubhtml or /pub)
    const pubMatch = /\/spreadsheets\/d\/e\/([^/]+)/.exec(parsed.pathname);
    if (pubMatch) {
      const pubId = pubMatch[1];
      const pubCsv = new URL(`https://docs.google.com/spreadsheets/d/e/${pubId}/pub`);
      if (gid) pubCsv.searchParams.set('gid', gid);
      if (gid) pubCsv.searchParams.set('single', 'true');
      pubCsv.searchParams.set('output', 'csv');
      pushUnique(pubCsv.toString());

      // Also try original if it already had output=csv
      if (parsed.searchParams.get('output') === 'csv') {
        pushUnique(trimmed);
      }
      return candidates;
    }

    // Case 2: Standard spreadsheet URL (/spreadsheets/d/<SHEET_ID>/edit | /export | /gviz/tq)
    const sheetMatch = /\/spreadsheets\/d\/([^/]+)/.exec(parsed.pathname);
    if (sheetMatch && sheetMatch[1] !== 'e') {
      const sheetId = sheetMatch[1];

      // Priority 1: Google Visualization CSV endpoint — supports CORS directly without redirect issues
      const gvizUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq`);
      gvizUrl.searchParams.set('tqx', 'out:csv');
      if (gid) gvizUrl.searchParams.set('gid', gid);
      pushUnique(gvizUrl.toString());

      // Priority 2: Official export CSV endpoint
      const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/export`);
      exportUrl.searchParams.set('format', 'csv');
      if (gid) exportUrl.searchParams.set('gid', gid);
      pushUnique(exportUrl.toString());

      // Priority 3: Published CSV endpoint fallback
      const pubUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/pub`);
      pubUrl.searchParams.set('output', 'csv');
      if (gid) {
        pubUrl.searchParams.set('gid', gid);
        pubUrl.searchParams.set('single', 'true');
      }
      pushUnique(pubUrl.toString());

      return candidates;
    }
  }

  pushUnique(trimmed);
  return candidates;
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
 * Detecta se o texto retornado é uma página HTML (ex.: tela de login Google ou /pubhtml)
 */
export function isHtmlResponse(text: string): boolean {
  const head = text.trimStart().slice(0, 250).toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html') || head.includes('<head>');
}

/**
 * Parser determinístico para o CSV do Google Sheets.
 * Colunas esperadas: ticker,preco,pvp,ultimo_dividendo_cota,data_com
 * Ignora ativos fora do universo fixo (e RF, que tem saldo gerenciado diretamente)
 * e nunca inventa dados para linhas inválidas ou com preço R$ 0,00.
 */
export function parseMarketCsv(csvText: string): {
  rows: ParsedMarketRow[];
  warnings: string[];
} {
  const warnings: string[] = [];

  if (isHtmlResponse(csvText)) {
    return {
      rows: [],
      warnings: [
        'A URL retornou uma página HTML em vez de CSV (planilha privada ou link de visualização). Publique como CSV na Web ou compartilhe como "Qualquer pessoa com o link", ou importe o arquivo .csv diretamente.',
      ],
    };
  }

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

    if (parsedPreco !== null && parsedPreco <= 0) {
      warnings.push(
        `${rawTicker}: cotação veio R$ 0,00 no CSV (verifique a fórmula GOOGLEFINANCE) — preço anterior mantido.`
      );
    }

    const precoCents = parsedPreco !== null && parsedPreco > 0 ? Math.round(parsedPreco * 100) : null;
    const pvp = parsedPvp !== null && parsedPvp > 0 ? round4(parsedPvp) : null;
    const ultimoDividendoCotaCents =
      parsedDiv !== null && parsedDiv >= 0 ? Math.round(parsedDiv * 100) : null;

    if (precoCents === null && pvp === null && (ultimoDividendoCotaCents === null || ultimoDividendoCotaCents === 0) && !parsedDataCom) {
      continue;
    }

    rows.push({
      ticker: rawTicker,
      precoCents,
      pvp,
      ultimoDividendoCotaCents,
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
 * Busca e faz parse do CSV do Google Sheets com normalização automática de URLs
 * (/edit, /pubhtml, /export -> /gviz/tq?tqx=out:csv ou /pub?output=csv) e detecção de HTML/CORS.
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
      error: 'Nenhuma URL do Google Sheets está configurada.',
    };
  }

  try {
    const parsedUrl = new URL(trimmed);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error('Protocolo inválido');
    }
  } catch {
    return {
      ok: false,
      rows: [],
      syncedAt,
      error: 'URL do Google Sheets inválida. Cole o link da planilha ou use "Importar .csv".',
    };
  }

  const candidateUrls = normalizeGoogleSheetsCsvUrls(trimmed);
  let lastError = 'Erro de rede ou bloqueio CORS';
  let sawHtml = false;

  for (const targetUrl of candidateUrls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      const response = await fetch(targetUrl, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        lastError = `HTTP ${response.status}`;
        continue;
      }

      const text = await response.text();
      if (isHtmlResponse(text)) {
        sawHtml = true;
        lastError = 'A planilha retornou HTML (verifique se está publicada como CSV ou compartilhada com o link).';
        continue;
      }

      const { rows, warnings } = parseMarketCsv(text);
      if (rows.length > 0) {
        return {
          ok: true,
          rows,
          syncedAt,
          resolvedUrl: targetUrl,
          warnings: warnings.length > 0 ? warnings : undefined,
        };
      }

      lastError =
        warnings[0] ||
        'Nenhum dos 5 tickers fixos (WRLD11, DIVD11, MXRF11, BTLG11, SNEL11) foi encontrado no CSV.';
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : 'Erro de rede ou CORS';
    }
  }

  const corsHint = sawHtml
    ? 'Verifique se a planilha está em "Publicar na Web → CSV" ou compartilhada como "Qualquer pessoa com o link (Leitor)".'
    : 'Se o Google bloquear CORS no navegador, use a opção "Importar arquivo .csv" logo abaixo.';

  return {
    ok: false,
    rows: [],
    syncedAt,
    error: `Falha ao sincronizar Google Sheets (${lastError}). ${corsHint} Os valores salvos localmente foram mantidos.`,
  };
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
    'Mantenha as 5 colunas na linha 1: ticker, preco, pvp, ultimo_dividendo_cota, data_com (RF é ignorado automaticamente pois o saldo fica na carteira).',
    'No Google Sheets, vá em Arquivo → Compartilhar → Publicar na Web → selecione a aba e "Valores separados por vírgula (.csv)", OU compartilhe a planilha como "Qualquer pessoa com o link (Leitor)".',
    'Cole qualquer link da planilha acima (o Aureum converte /edit e /pubhtml automaticamente para CSV) e clique em Sincronizar.',
    'Alternativa imediata sem publicar na web: baixe a aba como .csv no Google Sheets e use "Importar arquivo .csv" ou cole o conteúdo abaixo.',
  ],
};
