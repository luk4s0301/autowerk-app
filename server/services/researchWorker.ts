import type { DatabaseSync } from 'node:sqlite';
import type {
  FuelType,
  MaintenanceCategory,
  QuickLookupResult,
  ResearchFindings,
  ResearchJob,
  ResearchSourceItem,
  Vehicle,
} from '../../shared/types.js';
import {
  getDb,
  getSettings,
  mapResearchJobRow,
  mapVehicleRow,
  newId,
} from '../db.js';
import {
  decodeVinLocally,
  lookupHsn,
  lookupHsnTsn,
} from '../data/hsnDatabase.js';
import { findManufacturerSpec } from '../data/manufacturerSpecs.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';
const KBA_RECALLS_URL = 'https://www.kba-online.de/gpsg/startServlet?adress=gpsg';

interface DdgResult {
  title: string;
  url: string;
  snippet: string;
}

interface NhtsaVpicData {
  make?: string;
  model?: string;
  variant?: string;
  modelYear?: number;
  fuelType?: FuelType;
  fuelTypeRaw?: string;
  displacementL?: string;
  displacementCc?: number;
  engineCylinders?: string;
  powerKw?: number;
  plantCountry?: string;
  bodyClass?: string;
}

interface ParsedWebHints {
  oilSpec?: string;
  oilViscosity?: string;
  oilCapacityLiters?: string;
  oilIntervalKm?: number;
  oilIntervalMonths?: number;
  inspectionIntervalKm?: number;
  inspectionIntervalMonths?: number;
  timingSystem?: string;
  timingIntervalKm?: number;
  timingIntervalMonths?: number;
}

interface QueueItem {
  jobId: string;
  vehicleId: string;
  db: DatabaseSync;
}

const jobQueue: QueueItem[] = [];
let isProcessingQueue = false;

// ---------- HTML & HTTP Utilities ----------

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&auml;/g, 'ä')
    .replace(/&ouml;/g, 'ö')
    .replace(/&uuml;/g, 'ü')
    .replace(/&Auml;/g, 'Ä')
    .replace(/&Ouml;/g, 'Ö')
    .replace(/&Uuml;/g, 'Ü')
    .replace(/&szlig;/g, 'ß')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDdgRedirectUrl(rawHref: string): string | null {
  const decodedHref = decodeHtmlEntities(rawHref).trim();
  if (!decodedHref) return null;

  let normalized = decodedHref;
  if (normalized.startsWith('//')) {
    normalized = `https:${normalized}`;
  } else if (normalized.startsWith('/l/?') || normalized.startsWith('/l?')) {
    normalized = `https://duckduckgo.com${normalized}`;
  }

  try {
    const parsed = new URL(normalized);
    if (parsed.hostname.includes('duckduckgo.com')) {
      const uddg = parsed.searchParams.get('uddg');
      if (uddg) {
        const target = decodeURIComponent(uddg);
        if (target.startsWith('http://') || target.startsWith('https://')) {
          return target;
        }
      }
      // Skip internal DuckDuckGo ad/tracking links
      return null;
    }
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchTextSafe(
  url: string,
  timeoutMs = 7500,
  extraHeaders: Record<string, string> = {}
): Promise<{ ok: boolean; status: number; text: string } | null> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
        ...extraHeaders,
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch {
    return null;
  }
}

async function fetchJsonSafe<T>(
  url: string,
  timeoutMs = 7500,
  extraHeaders: Record<string, string> = {}
): Promise<T | null> {
  const res = await fetchTextSafe(url, timeoutMs, {
    Accept: 'application/json',
    ...extraHeaders,
  });
  if (!res || !res.ok) return null;
  try {
    return JSON.parse(res.text) as T;
  } catch {
    return null;
  }
}

// ---------- External Providers ----------

function mapExternalFuelType(raw?: string): FuelType | undefined {
  if (!raw) return undefined;
  const low = raw.toLowerCase();
  if (low.includes('electric') && low.includes('plug')) return 'plugin_hybrid';
  if (low.includes('plug-in') || low.includes('phev')) return 'plugin_hybrid';
  if (low.includes('electric') || low.includes('elektro') || low.includes('bev')) return 'elektro';
  if (low.includes('hybrid')) return 'hybrid';
  if (low.includes('diesel')) return 'diesel';
  if (low.includes('lpg') || low.includes('propane') || low.includes('autogas')) return 'lpg';
  if (low.includes('cng') || low.includes('natural gas') || low.includes('erdgas')) return 'cng';
  if (low.includes('gasoline') || low.includes('petrol') || low.includes('benzin')) return 'benzin';
  return undefined;
}

function cleanVpicVal(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed.toLowerCase() === 'not applicable' || trimmed === '0') {
    return undefined;
  }
  return trimmed;
}

async function decodeVinOnlineNhtsa(vin: string): Promise<NhtsaVpicData | null> {
  const url = `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(
    vin
  )}?format=json`;
  const data = await fetchJsonSafe<{ Results?: Array<Record<string, unknown>> }>(url, 7000);
  const row = data?.Results?.[0];
  if (!row) return null;

  const make = cleanVpicVal(row.Make);
  const model = cleanVpicVal(row.Model);
  const trim = cleanVpicVal(row.Trim) ?? cleanVpicVal(row.Series);
  const yearRaw = cleanVpicVal(row.ModelYear);
  const modelYear = yearRaw ? Number.parseInt(yearRaw, 10) : undefined;
  const fuelTypeRaw = cleanVpicVal(row.FuelTypePrimary);
  const fuelType = mapExternalFuelType(fuelTypeRaw);
  const displacementL = cleanVpicVal(row.DisplacementL);
  const displacementCcRaw = cleanVpicVal(row.DisplacementCC);
  let displacementCc: number | undefined;
  if (displacementCcRaw && Number.isFinite(Number(displacementCcRaw))) {
    displacementCc = Math.round(Number(displacementCcRaw));
  } else if (displacementL && Number.isFinite(Number(displacementL))) {
    displacementCc = Math.round(Number(displacementL) * 1000);
  }

  const kwRaw = cleanVpicVal(row.EngineKW);
  const hpRaw = cleanVpicVal(row.EngineHP);
  let powerKw: number | undefined;
  if (kwRaw && Number.isFinite(Number(kwRaw))) {
    powerKw = Math.round(Number(kwRaw));
  } else if (hpRaw && Number.isFinite(Number(hpRaw))) {
    powerKw = Math.round(Number(hpRaw) * 0.7355);
  }

  const engineCylinders = cleanVpicVal(row.EngineCylinders);
  const plantCountry = cleanVpicVal(row.PlantCountry);
  const bodyClass = cleanVpicVal(row.BodyClass);

  if (!make && !model && !modelYear && !fuelTypeRaw && !displacementL) {
    return null;
  }

  return {
    make,
    model,
    variant: trim,
    modelYear: modelYear && Number.isFinite(modelYear) ? modelYear : undefined,
    fuelType,
    fuelTypeRaw,
    displacementL: displacementL ? Number(displacementL).toFixed(1) : undefined,
    displacementCc,
    engineCylinders,
    powerKw,
    plantCountry,
    bodyClass,
  };
}

async function searchDuckDuckGo(query: string, maxResults = 5, timeoutMs = 7500): Promise<DdgResult[]> {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=de-de`;
  const res = await fetchTextSafe(url, timeoutMs, {
    Accept: 'text/html,application/xhtml+xml',
  });
  if (!res || !res.ok || !res.text) return [];

  const html = res.text;
  const results: DdgResult[] = [];
  const seenUrls = new Set<string>();

  // Split by result containers to reliably pair links with snippets
  const blocks = html.split(/<div[^>]*class="[^"]*\bresult\b[^"]*results_links[^"]*"[^>]*>/i).slice(1);

  for (const block of blocks) {
    if (results.length >= maxResults) break;

    const linkMatch =
      block.match(/<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i) ??
      block.match(/<a[^>]*href="([^"]+)"[^>]*class="[^"]*result__a[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;

    const cleanUrl = cleanDdgRedirectUrl(linkMatch[1]);
    if (!cleanUrl || seenUrls.has(cleanUrl)) continue;

    const title = stripHtml(linkMatch[2]);
    if (!title) continue;

    const snippetMatch =
      block.match(/<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/i) ??
      block.match(/<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const snippet = snippetMatch ? stripHtml(snippetMatch[1]) : '';

    seenUrls.add(cleanUrl);
    results.push({ title, url: cleanUrl, snippet });
  }

  // Fallback regex scan if DuckDuckGo HTML markup changed slightly
  if (results.length === 0) {
    const linkRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = linkRegex.exec(html)) !== null && results.length < maxResults) {
      const cleanUrl = cleanDdgRedirectUrl(m[1]);
      if (!cleanUrl || seenUrls.has(cleanUrl)) continue;
      const title = stripHtml(m[2]);
      if (!title) continue;
      seenUrls.add(cleanUrl);
      results.push({ title, url: cleanUrl, snippet: '' });
    }
  }

  return results;
}

async function fetchWikipediaSummary(
  make: string,
  model: string
): Promise<{ title: string; url: string; extract: string } | null> {
  const query = `${make} ${model}`.trim();
  const makeLow = make.toLowerCase();
  const modelToken = model.split(/[\s(/]+/)[0]?.toLowerCase() ?? '';

  for (const lang of ['de', 'en'] as const) {
    const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srlimit=3&format=json&utf8=1`;
    const searchData = await fetchJsonSafe<{
      query?: { search?: Array<{ title: string; snippet?: string }> };
    }>(searchUrl, 6000);

    const hits = searchData?.query?.search ?? [];
    const matched = hits.find((h) => {
      const t = h.title.toLowerCase();
      return (
        (t.includes(makeLow) || (makeLow === 'volkswagen' && t.includes('vw'))) &&
        (modelToken.length < 2 || t.includes(modelToken))
      );
    });
    if (!matched) continue;

    const summaryUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      matched.title
    )}`;
    const summary = await fetchJsonSafe<{
      title?: string;
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    }>(summaryUrl, 6000);

    if (summary?.extract) {
      return {
        title: summary.title || matched.title,
        url:
          summary.content_urls?.desktop?.page ||
          `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(matched.title.replace(/ /g, '_'))}`,
        extract: summary.extract.slice(0, 420),
      };
    }
  }

  return null;
}

function normalizeModelForNhtsa(make: string, model: string): string[] {
  const candidates: string[] = [];
  const raw = model.trim();
  if (raw) candidates.push(raw);

  // Strip Roman generation numerals & parenthetical chassis codes, e.g. "Golf VII" -> "Golf"
  const stripped = raw
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(I|II|III|IV|V|VI|VII|VIII|IX|X|B\d|F\d{2}|G\d{2}|E\d{2}|W\d{3}|8V|8Y|5F)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (stripped && stripped !== raw) {
    candidates.push(stripped);
  }

  const makeLow = make.toLowerCase();
  if (makeLow.includes('mercedes')) {
    const mClass = stripped.match(/^([A-Z])-?Klasse$/i);
    if (mClass) candidates.push(`${mClass[1].toUpperCase()}-Class`);
  }
  if (makeLow.includes('bmw')) {
    const mSeries = stripped.match(/^(\d)er$/i);
    if (mSeries) candidates.push(`${mSeries[1]} Series`);
  }

  return [...new Set(candidates.filter(Boolean))];
}

async function fetchNhtsaRecalls(
  make: string,
  model: string,
  modelYear: number
): Promise<{
  recalls: NonNullable<ResearchFindings['recalls']>;
  queryUrl: string;
}> {
  const normalizedMake = make.toLowerCase() === 'vw' ? 'Volkswagen' : make;
  const modelCandidates = normalizeModelForNhtsa(normalizedMake, model);
  let lastUrl = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(
    normalizedMake
  )}&model=${encodeURIComponent(modelCandidates[0] || model)}&modelYear=${modelYear}`;

  for (const candidateModel of modelCandidates) {
    const url = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(
      normalizedMake
    )}&model=${encodeURIComponent(candidateModel)}&modelYear=${modelYear}`;
    lastUrl = url;
    const data = await fetchJsonSafe<{
      results?: Array<Record<string, unknown>>;
    }>(url, 7000);

    if (data?.results && data.results.length > 0) {
      const recalls = data.results.slice(0, 15).map((r) => ({
        campaignNumber: String(r.NHTSACampaignNumber ?? r.CampaignNumber ?? 'Unbekannt'),
        component: String(r.Component ?? 'Allgemein'),
        summary: String(r.Summary ?? ''),
        consequence: r.Consequence ? String(r.Consequence) : undefined,
        remedy: r.Remedy ? String(r.Remedy) : undefined,
        reportDate: r.ReportReceivedDate ? String(r.ReportReceivedDate) : undefined,
      }));
      return { recalls, queryUrl: url };
    }
  }

  return { recalls: [], queryUrl: lastUrl };
}

// ---------- Snippet Parsing Heuristics ----------

function parseGermanKmNumber(raw: string): number | null {
  const cleaned = raw.replace(/[.\s']/g, '');
  const val = Number.parseInt(cleaned, 10);
  return Number.isFinite(val) ? val : null;
}

function pickMostFrequent<T>(items: T[]): T | undefined {
  if (items.length === 0) return undefined;
  const counts = new Map<T, number>();
  for (const item of items) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }
  let best: T = items[0];
  let bestCount = 0;
  for (const [val, count] of counts.entries()) {
    if (count > bestCount) {
      best = val;
      bestCount = count;
    }
  }
  return best;
}

function extractMaintenanceHintsFromTexts(
  texts: string[],
  context?: { fuelType?: FuelType; baselineOilKm?: number; baselineOilMonths?: number }
): ParsedWebHints {
  const combined = texts.join('\n');
  const hints: ParsedWebHints = {};

  // 1) Oil specs (OEM norms)
  const specPatterns = [
    /\bVW\s*50[2456789]\s*0[01]\b/gi,
    /\bMB(?:-Freigabe)?\s*229\.\d{1,2}\b/gi,
    /\bBMW\s*(?:Longlife|LL)[- ]?(?:01|04|12\s*FE|14\s*FE\+?|17\s*FE\+?|19\s*FE)\b/gi,
    /\bFord\s*WSS-M2C\d{3}-[A-Z]\d?\b/gi,
    /\bPorsche\s*(?:A40|C20|C30|C40)\b/gi,
    /\bPSA\s*B71\s*\d{4}\b/gi,
    /\b(?:Renault\s*)?RN\s*(?:0700|0710|0720|17)\b/gi,
    /\b(?:Opel\s*)?(?:OV\s*040\s*1547|Dexos\s*[12](?:\s*Gen\s*[23])?)\b/gi,
    /\bVolvo\s*VCC\s*RBS0-2AE\b/gi,
    /\bACEA\s*[ABC]\d(?:\/[ABC]\d)?\b/gi,
  ];
  const foundSpecs = new Set<string>();
  for (const pat of specPatterns) {
    let m: RegExpExecArray | null;
    while ((m = pat.exec(combined)) !== null) {
      const normalized = m[0].replace(/\s+/g, ' ').trim();
      // Filter pure gasoline norms on diesel vehicles (DPF requires Low-SAPS e.g. VW 507 00 / ACEA C3)
      if (context?.fuelType === 'diesel') {
        if (/VW\s*50[248]\s*00/i.test(normalized) || /ACEA\s*A\d/i.test(normalized)) {
          continue;
        }
      }
      foundSpecs.add(normalized);
    }
  }
  if (foundSpecs.size > 0) {
    hints.oilSpec = [...foundSpecs].slice(0, 3).join(' / ');
  }

  // 2) Oil viscosity
  const viscosities: string[] = [];
  const viscRegex = /\b(0W-16|0W-20|0W-30|0W-40|5W-20|5W-30|5W-40|10W-40)\b/gi;
  let vm: RegExpExecArray | null;
  while ((vm = viscRegex.exec(combined)) !== null) {
    viscosities.push(vm[1].toUpperCase());
  }
  const topVisc = pickMostFrequent(viscosities);
  if (topVisc) {
    hints.oilViscosity = topVisc;
  }

  // 3) Oil capacity (e.g. "4,7 Liter" near oil keywords)
  const capRegex =
    /(?:Ölmenge|Füllmenge|Motoröl|Ölfüllmenge|oil capacity)[^.\n]{0,60}?(\d[.,]\d)\s*(?:Liter|l\b)/gi;
  const capMatch = capRegex.exec(combined);
  if (capMatch) {
    const num = Number.parseFloat(capMatch[1].replace(',', '.'));
    if (Number.isFinite(num) && num >= 2.5 && num <= 11.0) {
      hints.oilCapacityLiters = `${num.toFixed(1).replace('.', ',')} Liter`;
    }
  }

  // 4) Oil interval km & months
  const oilKmCandidates: number[] = [];
  const oilMonthCandidates: number[] = [];
  for (const text of texts) {
    const isOilText = /ölwechsel|ölservice|motoröl|longlife|oil/i.test(text);
    if (isOilText) {
      const kmRegex = /\b(\d{2}[.\s]000)\s*km\b/gi;
      let kmM: RegExpExecArray | null;
      while ((kmM = kmRegex.exec(text)) !== null) {
        const km = parseGermanKmNumber(kmM[1]);
        if (km && km >= 10000 && km <= 35000) {
          oilKmCandidates.push(km);
        }
      }
      const monRegex = /\b(12|18|24)\s*Monat/gi;
      let monM: RegExpExecArray | null;
      while ((monM = monRegex.exec(text)) !== null) {
        oilMonthCandidates.push(Number.parseInt(monM[1], 10));
      }
      const yrRegex = /\balle\s*(1|2)\s*Jahr|\b(1|2)\s*Jahre?n?\b/gi;
      let yrM: RegExpExecArray | null;
      while ((yrM = yrRegex.exec(text)) !== null) {
        const y = Number.parseInt(yrM[1] || yrM[2], 10);
        if (y === 1 || y === 2) oilMonthCandidates.push(y * 12);
      }
    }
  }
  const bestOilKm =
    context?.baselineOilKm && oilKmCandidates.includes(context.baselineOilKm)
      ? context.baselineOilKm
      : pickMostFrequent(oilKmCandidates);
  const bestOilMonths =
    context?.baselineOilMonths && oilMonthCandidates.includes(context.baselineOilMonths)
      ? context.baselineOilMonths
      : pickMostFrequent(oilMonthCandidates);
  if (bestOilKm) hints.oilIntervalKm = bestOilKm;
  if (bestOilMonths) hints.oilIntervalMonths = bestOilMonths;

  // 5) Inspection interval km & months
  const inspKmCandidates: number[] = [];
  const inspMonthCandidates: number[] = [];
  for (const text of texts) {
    if (/inspektion|wartungsintervall|serviceintervall/i.test(text)) {
      const kmRegex = /\b(\d{2}[.\s]000)\s*km\b/gi;
      let kmM: RegExpExecArray | null;
      while ((kmM = kmRegex.exec(text)) !== null) {
        const km = parseGermanKmNumber(kmM[1]);
        if (km && km >= 15000 && km <= 40000) {
          inspKmCandidates.push(km);
        }
      }
      const monRegex = /\b(12|24|36)\s*Monat/gi;
      let monM: RegExpExecArray | null;
      while ((monM = monRegex.exec(text)) !== null) {
        inspMonthCandidates.push(Number.parseInt(monM[1], 10));
      }
    }
  }
  const bestInspKm = pickMostFrequent(inspKmCandidates);
  const bestInspMonths = pickMostFrequent(inspMonthCandidates);
  if (bestInspKm) hints.inspectionIntervalKm = bestInspKm;
  if (bestInspMonths) hints.inspectionIntervalMonths = bestInspMonths;

  // 6) Timing belt vs chain
  const timingBeltHits = (combined.match(/zahnriemen/gi) ?? []).length;
  const timingChainHits = (combined.match(/steuerkette/gi) ?? []).length;
  const wetBeltHit = /zahnriemen\s+im\s+ölbad|nasser\s+zahnriemen|oil\s+belt/i.test(combined);

  if (timingBeltHits > 0 || timingChainHits > 0) {
    if (wetBeltHit) {
      hints.timingSystem = 'Zahnriemen im Ölbad (besonders strenge Ölnorm & Wechselintervall beachten!)';
    } else if (timingBeltHits >= timingChainHits) {
      hints.timingSystem = 'Zahnriemen (laut Online-Recherche)';
    } else {
      hints.timingSystem = 'Steuerkette (laut Online-Recherche, regelmäßig akustisch prüfen)';
    }
  }

  const timingKmCandidates: number[] = [];
  const timingMonthCandidates: number[] = [];
  for (const text of texts) {
    if (/zahnriemen/i.test(text)) {
      const kmRegex = /\b(\d{2,3}[.\s]000)\s*km\b/gi;
      let kmM: RegExpExecArray | null;
      while ((kmM = kmRegex.exec(text)) !== null) {
        const km = parseGermanKmNumber(kmM[1]);
        if (km && km >= 60000 && km <= 240000) {
          timingKmCandidates.push(km);
        }
      }
      const yrRegex = /\b(5|6|7|8|9|10)\s*Jahr/gi;
      let yrM: RegExpExecArray | null;
      while ((yrM = yrRegex.exec(text)) !== null) {
        timingMonthCandidates.push(Number.parseInt(yrM[1], 10) * 12);
      }
    }
  }
  const bestTimingKm = pickMostFrequent(timingKmCandidates);
  const bestTimingMonths = pickMostFrequent(timingMonthCandidates);
  if (bestTimingKm) hints.timingIntervalKm = bestTimingKm;
  if (bestTimingMonths) hints.timingIntervalMonths = bestTimingMonths;

  return hints;
}

// ---------- Quick Lookup (HSN / TSN / FIN) ----------

export async function quickLookupVehicle(params: {
  hsn?: string | null;
  tsn?: string | null;
  vin?: string | null;
}): Promise<QuickLookupResult> {
  const hsnClean = params.hsn
    ? params.hsn.trim().replace(/\D/g, '').padStart(4, '0').slice(0, 4)
    : undefined;
  const tsnClean = params.tsn
    ? params.tsn.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3)
    : undefined;
  const vinClean = params.vin
    ? params.vin.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
    : undefined;

  const result: QuickLookupResult = {
    hsn: hsnClean || undefined,
    tsn: tsnClean || undefined,
    vin: vinClean || undefined,
    sources: [],
    notes: [],
  };

  let localHsnTsnMatched = false;

  // 1) Local HSN/TSN lookup
  if (hsnClean && tsnClean) {
    const exact = lookupHsnTsn(hsnClean, tsnClean);
    if (exact) {
      localHsnTsnMatched = true;
      result.make = exact.make;
      result.model = exact.model;
      result.variant = exact.variant;
      result.powerKw = exact.powerKw;
      result.displacementCc = exact.displacementCc || undefined;
      result.fuelType = exact.fuelType;
      result.sources.push('KBA HSN/TSN Datenbank (lokal)');
      result.notes.push(
        `HSN ${exact.hsn} / TSN ${exact.tsn} eindeutig erkannt: ${exact.make} ${exact.model} ${exact.variant}.`
      );
    }
  }

  if (!localHsnTsnMatched && hsnClean) {
    const hsnEntry = lookupHsn(hsnClean);
    if (hsnEntry) {
      result.make = hsnEntry.manufacturer;
      result.sources.push('KBA HSN Verzeichnis (lokal)');
      result.notes.push(
        `HSN ${hsnEntry.hsn} entspricht Hersteller ${hsnEntry.manufacturer} (${hsnEntry.country}).`
      );
    } else {
      result.notes.push(
        `HSN ${hsnClean} ist nicht im lokalen Kurzverzeichnis hinterlegt – es wird online nach Hinweisen gesucht.`
      );
    }
  }

  // 2) Local VIN decode
  if (vinClean) {
    const localVin = decodeVinLocally(vinClean);
    if (localVin.validFormat) {
      if (!result.make && localVin.manufacturer) {
        result.make = localVin.manufacturer;
      }
      if (!result.modelYear && localVin.modelYear) {
        result.modelYear = localVin.modelYear;
      }
      result.sources.push('FIN/WMI Dekodierung (lokal)');
      result.notes.push(
        `FIN gültig (WMI ${localVin.wmi}${localVin.manufacturer ? ` · ${localVin.manufacturer}` : ''}${
          localVin.modelYear ? ` · Modelljahr ${localVin.modelYear}` : ''
        }).`
      );
    } else {
      result.notes.push(
        'Die eingegebene FIN hat nicht das gültige 17-stellige Standardformat (ohne I, O, Q).'
      );
    }
  }

  // 3) Online lookups (parallel, offline-safe)
  const settings = getSettings();
  if (settings.onlineResearchEnabled) {
    const tasks: Array<Promise<void>> = [];

    if (vinClean && vinClean.length === 17) {
      tasks.push(
        (async () => {
          const vpic = await decodeVinOnlineNhtsa(vinClean);
          if (!vpic) {
            result.notes.push('NHTSA vPIC Online-FIN-Abfrage lieferte keine zusätzlichen Daten oder war nicht erreichbar.');
            return;
          }
          if (!result.make && vpic.make) result.make = vpic.make;
          if (!result.model && vpic.model) result.model = vpic.model;
          if (!result.variant && vpic.variant) result.variant = vpic.variant;
          if (!result.modelYear && vpic.modelYear) result.modelYear = vpic.modelYear;
          if (!result.fuelType && vpic.fuelType) result.fuelType = vpic.fuelType;
          if (!result.powerKw && vpic.powerKw) result.powerKw = vpic.powerKw;
          if (!result.displacementCc && vpic.displacementCc) result.displacementCc = vpic.displacementCc;
          result.sources.push('NHTSA vPIC API');
          result.notes.push(
            `NHTSA vPIC FIN-Decode: ${[vpic.make, vpic.model, vpic.modelYear, vpic.displacementL ? `${vpic.displacementL}L` : null]
              .filter(Boolean)
              .join(' ')}.`
          );
        })()
      );
    }

    if (hsnClean && tsnClean && !localHsnTsnMatched) {
      tasks.push(
        (async () => {
          const ddgHits = await searchDuckDuckGo(`HSN ${hsnClean} TSN ${tsnClean} kW PS`, 4, 6000);
          if (ddgHits.length === 0) return;

          const combined = ddgHits.map((h) => `${h.title} ${h.snippet}`).join(' ');
          const kwMatch = combined.match(/\b(\d{2,3})\s*kW\b/i);
          const psMatch = combined.match(/\b(\d{2,3})\s*PS\b/i);
          if (!result.powerKw) {
            if (kwMatch) {
              const kw = Number.parseInt(kwMatch[1], 10);
              if (kw >= 25 && kw <= 750) result.powerKw = kw;
            } else if (psMatch) {
              const ps = Number.parseInt(psMatch[1], 10);
              if (ps >= 35 && ps <= 1000) result.powerKw = Math.round(ps * 0.7355);
            }
          }

          const ccmMatch = combined.match(/\b(\d{3,4})\s*(?:ccm|cm³|cm3)\b/i);
          if (!result.displacementCc && ccmMatch) {
            const cc = Number.parseInt(ccmMatch[1], 10);
            if (cc >= 600 && cc <= 6500) result.displacementCc = cc;
          }

          if (!result.fuelType) {
            if (/\b(TDI|CDI|dCi|HDi|CRDi|Diesel)\b/i.test(combined)) {
              result.fuelType = 'diesel';
            } else if (/\b(Plug-in|PHEV|e-Hybrid|GTE)\b/i.test(combined)) {
              result.fuelType = 'plugin_hybrid';
            } else if (/\b(Elektro|BEV|EV)\b/i.test(combined)) {
              result.fuelType = 'elektro';
            } else if (/\b(Hybrid|eTSI|MHEV)\b/i.test(combined)) {
              result.fuelType = 'hybrid';
            } else if (/\b(TSI|TFSI|Benzin|EcoBoost|T-GDI)\b/i.test(combined)) {
              result.fuelType = 'benzin';
            }
          }

          if (!result.model) {
            const topTitle = ddgHits[0].title
              .replace(/HSN\s*\d{4}/gi, '')
              .replace(/TSN\s*[A-Z0-9]{3}/gi, '')
              .replace(/\s*[-|–:]\s*.*$/, '')
              .trim();
            if (result.make && topTitle.toLowerCase().startsWith(result.make.toLowerCase())) {
              const strippedModel = topTitle.slice(result.make.length).trim();
              if (strippedModel.length >= 2 && strippedModel.length <= 45) {
                result.model = strippedModel;
              }
            } else if (topTitle.length >= 2 && topTitle.length <= 45 && !/\d{4}/.test(topTitle)) {
              result.model = topTitle;
            }
          }

          result.sources.push('DuckDuckGo HSN/TSN Online-Suche');
          result.notes.push(
            `Online-Treffer für HSN ${hsnClean} / TSN ${tsnClean}: „${ddgHits[0].title}“. Bitte Werte kurz prüfen.`
          );
        })()
      );
    }

    await Promise.all(tasks);
  }

  return result;
}

// ---------- Optional AI Synthesis ----------

async function runOptionalAiSynthesis(
  vehicle: Vehicle,
  findings: ResearchFindings,
  aiBaseUrl: string,
  aiApiKey: string,
  aiModel: string
): Promise<Partial<ResearchFindings> | null> {
  const endpoint = `${aiBaseUrl.replace(/\/$/, '')}/chat/completions`;
  const systemPrompt =
    'Du bist ein deutscher Kfz-Meister und Wartungsexperte. Analysiere die gesammelten Fahrzeug- und Recherchedaten und liefere ein präzises JSON-Objekt auf Deutsch mit realistischen Wartungsintervallen für den deutschen Markt.';

  const userPayload = {
    vehicle: {
      make: vehicle.make,
      model: vehicle.model,
      variant: vehicle.variant,
      hsn: vehicle.hsn,
      tsn: vehicle.tsn,
      modelYear: vehicle.modelYear,
      fuelType: vehicle.fuelType,
      transmission: vehicle.transmission,
      powerKw: vehicle.powerKw,
      displacementCc: vehicle.displacementCc,
      engineCode: vehicle.engineCode,
    },
    currentFindings: {
      oilSpec: findings.oilSpec,
      oilViscosity: findings.oilViscosity,
      oilCapacityLiters: findings.oilCapacityLiters,
      oilIntervalKm: findings.oilIntervalKm,
      oilIntervalMonths: findings.oilIntervalMonths,
      inspectionIntervalKm: findings.inspectionIntervalKm,
      inspectionIntervalMonths: findings.inspectionIntervalMonths,
      brakeFluidIntervalMonths: findings.brakeFluidIntervalMonths,
      timingSystem: findings.timingSystem,
      timingIntervalKm: findings.timingIntervalKm,
      timingIntervalMonths: findings.timingIntervalMonths,
      recallsCount: findings.recallsCount,
    },
    snippets: findings.sources.slice(0, 6).map((s) => `${s.title}: ${s.snippet}`),
    requestedJsonKeys: [
      'oilSpec',
      'oilViscosity',
      'oilCapacityLiters',
      'oilIntervalKm',
      'oilIntervalMonths',
      'inspectionIntervalKm',
      'inspectionIntervalMonths',
      'brakeFluidIntervalMonths',
      'timingSystem',
      'timingIntervalKm',
      'timingIntervalMonths',
      'sparkPlugsIntervalKm',
      'sparkPlugsIntervalMonths',
      'tireRecommendations',
      'summaryText',
    ],
  };

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${aiApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: aiModel || 'gpt-4o-mini',
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: JSON.stringify(userPayload) },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content) as Record<string, unknown>;

    const refined: Partial<ResearchFindings> = {};
    if (typeof parsed.oilSpec === 'string' && parsed.oilSpec.trim()) refined.oilSpec = parsed.oilSpec.trim();
    if (typeof parsed.oilViscosity === 'string' && parsed.oilViscosity.trim()) refined.oilViscosity = parsed.oilViscosity.trim();
    if (typeof parsed.oilCapacityLiters === 'string' && parsed.oilCapacityLiters.trim()) refined.oilCapacityLiters = parsed.oilCapacityLiters.trim();
    if (typeof parsed.oilIntervalKm === 'number' && parsed.oilIntervalKm > 0) refined.oilIntervalKm = Math.round(parsed.oilIntervalKm);
    if (typeof parsed.oilIntervalMonths === 'number' && parsed.oilIntervalMonths > 0) refined.oilIntervalMonths = Math.round(parsed.oilIntervalMonths);
    if (typeof parsed.inspectionIntervalKm === 'number' && parsed.inspectionIntervalKm > 0) refined.inspectionIntervalKm = Math.round(parsed.inspectionIntervalKm);
    if (typeof parsed.inspectionIntervalMonths === 'number' && parsed.inspectionIntervalMonths > 0) refined.inspectionIntervalMonths = Math.round(parsed.inspectionIntervalMonths);
    if (typeof parsed.brakeFluidIntervalMonths === 'number' && parsed.brakeFluidIntervalMonths > 0) refined.brakeFluidIntervalMonths = Math.round(parsed.brakeFluidIntervalMonths);
    if (typeof parsed.timingSystem === 'string' && parsed.timingSystem.trim()) refined.timingSystem = parsed.timingSystem.trim();
    if (typeof parsed.timingIntervalKm === 'number' && parsed.timingIntervalKm > 0) refined.timingIntervalKm = Math.round(parsed.timingIntervalKm);
    if (typeof parsed.timingIntervalMonths === 'number' && parsed.timingIntervalMonths > 0) refined.timingIntervalMonths = Math.round(parsed.timingIntervalMonths);
    if (typeof parsed.sparkPlugsIntervalKm === 'number' && parsed.sparkPlugsIntervalKm > 0) refined.sparkPlugsIntervalKm = Math.round(parsed.sparkPlugsIntervalKm);
    if (typeof parsed.sparkPlugsIntervalMonths === 'number' && parsed.sparkPlugsIntervalMonths > 0) refined.sparkPlugsIntervalMonths = Math.round(parsed.sparkPlugsIntervalMonths);
    if (typeof parsed.tireRecommendations === 'string' && parsed.tireRecommendations.trim()) refined.tireRecommendations = parsed.tireRecommendations.trim();
    if (typeof parsed.summaryText === 'string' && parsed.summaryText.trim()) refined.summaryText = parsed.summaryText.trim();

    return refined;
  } catch {
    return null;
  }
}

// ---------- Background Research Worker ----------

function updateJobProgress(
  db: DatabaseSync,
  jobId: string,
  fields: {
    status?: ResearchJob['status'];
    progress?: number;
    currentStep?: string;
    findings?: ResearchFindings | null;
    errorMessage?: string | null;
    startedAt?: string | null;
    completedAt?: string | null;
  }
): void {
  const parts: string[] = [];
  const values: Array<string | number | null> = [];

  if (fields.status !== undefined) {
    parts.push('status = ?');
    values.push(fields.status);
  }
  if (fields.progress !== undefined) {
    parts.push('progress = ?');
    values.push(fields.progress);
  }
  if (fields.currentStep !== undefined) {
    parts.push('current_step = ?');
    values.push(fields.currentStep);
  }
  if (fields.findings !== undefined) {
    parts.push('findings_json = ?');
    values.push(fields.findings ? JSON.stringify(fields.findings) : null);
  }
  if (fields.errorMessage !== undefined) {
    parts.push('error_message = ?');
    values.push(fields.errorMessage);
  }
  if (fields.startedAt !== undefined) {
    parts.push('started_at = ?');
    values.push(fields.startedAt);
  }
  if (fields.completedAt !== undefined) {
    parts.push('completed_at = ?');
    values.push(fields.completedAt);
  }

  if (parts.length === 0) return;
  values.push(jobId);
  try {
    db.prepare(`UPDATE research_jobs SET ${parts.join(', ')} WHERE id = ?`).run(...values);
  } catch {
    // Job or vehicle may have been deleted concurrently
  }
}

function buildGermanSummary(vehicle: Vehicle, findings: ResearchFindings): string {
  const title = `${vehicle.make} ${vehicle.model}${vehicle.variant ? ` ${vehicle.variant}` : ''}`;
  const isElectric = vehicle.fuelType === 'elektro';
  const parts: string[] = [];

  if (isElectric) {
    parts.push(
      `Für den ${title} (Elektroantrieb) ist kein Motorölwechsel erforderlich. Die Inspektion wird alle ${
        findings.inspectionIntervalMonths ?? 24
      } Monate${findings.inspectionIntervalKm ? ` bzw. alle ${findings.inspectionIntervalKm.toLocaleString('de-DE')} km` : ''} empfohlen, Bremsflüssigkeit alle ${
        findings.brakeFluidIntervalMonths ?? 24
      } Monate.`
    );
  } else {
    const oilKm = findings.oilIntervalKm
      ? `${findings.oilIntervalKm.toLocaleString('de-DE')} km`
      : 'Herstellervorgabe';
    const oilMo = findings.oilIntervalMonths ? `${findings.oilIntervalMonths} Monate` : '';
    parts.push(
      `Für den ${title} liegt das empfohlene Ölwechsel-Intervall bei ${oilKm}${
        oilMo ? ` oder ${oilMo}` : ''
      } (${findings.oilSpec ?? 'nach Herstellerfreigabe'}${
        findings.oilViscosity ? `, ${findings.oilViscosity}` : ''
      }${findings.oilCapacityLiters ? `, Füllmenge ${findings.oilCapacityLiters}` : ''}).`
    );
    parts.push(
      `Inspektion alle ${
        findings.inspectionIntervalKm ? `${findings.inspectionIntervalKm.toLocaleString('de-DE')} km / ` : ''
      }${findings.inspectionIntervalMonths ?? 24} Monate, Bremsflüssigkeit alle ${
        findings.brakeFluidIntervalMonths ?? 24
      } Monate.`
    );
  }

  if (findings.timingSystem && !isElectric) {
    const timingBit = findings.timingIntervalKm
      ? ` (Richtwert: ca. ${findings.timingIntervalKm.toLocaleString('de-DE')} km${
          findings.timingIntervalMonths ? ` / ${Math.round(findings.timingIntervalMonths / 12)} Jahre` : ''
        })`
      : '';
    parts.push(`Steuertrieb: ${findings.timingSystem}${timingBit}.`);
  }

  if (findings.recalls && findings.recalls.length > 0) {
    parts.push(
      `Es wurden ${findings.recalls.length} Rückruf-Einträge in der NHTSA-Datenbank für diese Baureihe gefunden – bitte zusätzlich anhand der FIN beim KBA prüfen.`
    );
  } else {
    parts.push(
      'Für offizielle deutsche Rückrufe empfiehlt sich der direkte Abgleich über die verlinkte KBA-Rückrufdatenbank.'
    );
  }

  if (!findings.onlineVerified) {
    parts.push('Hinweis: Online-Quellen waren teilweise nicht erreichbar – es wurden hinterlegte Hersteller-Richtwerte verwendet.');
  }

  return parts.join(' ');
}

export async function runResearchJobNow(
  jobId: string,
  vehicleId: string,
  db: DatabaseSync = getDb()
): Promise<ResearchJob | null> {
  const startedAt = new Date().toISOString();

  const vRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicleId) as
    | Record<string, unknown>
    | undefined;
  if (!vRow) {
    updateJobProgress(db, jobId, {
      status: 'failed',
      progress: 100,
      currentStep: 'Fahrzeug nicht mehr vorhanden',
      errorMessage: 'Das zugehörige Fahrzeug wurde gelöscht.',
      completedAt: new Date().toISOString(),
    });
    return null;
  }

  const vehicle = mapVehicleRow(vRow);
  const settings = getSettings(db);
  const sources: ResearchSourceItem[] = [];
  let onlineVerified = false;
  let onlineHintsMatched = 0;

  try {
    // Stage 1 (15%): Identification (FIN / HSN / TSN)
    updateJobProgress(db, jobId, {
      status: 'running',
      startedAt,
      progress: 15,
      currentStep: 'Identifikation (FIN / HSN / TSN)...',
    });

    let vinDecoded: ResearchFindings['vinDecoded'] | undefined;
    let hsnResolved: ResearchFindings['hsnResolved'] | undefined;

    if (vehicle.hsn) {
      const hsnTsn = lookupHsnTsn(vehicle.hsn, vehicle.tsn);
      const hsnInfo = lookupHsn(vehicle.hsn);
      if (hsnTsn) {
        hsnResolved = {
          hsn: hsnTsn.hsn,
          manufacturer: hsnTsn.make,
          tsn: hsnTsn.tsn,
          modelHint: `${hsnTsn.model} ${hsnTsn.variant}`,
        };
        sources.push({
          title: `KBA HSN/TSN ${hsnTsn.hsn}/${hsnTsn.tsn} – ${hsnTsn.make} ${hsnTsn.model}`,
          url: KBA_RECALLS_URL,
          snippet: `${hsnTsn.make} ${hsnTsn.model} ${hsnTsn.variant} (${hsnTsn.powerKw} kW, ${hsnTsn.displacementCc} ccm)`,
          provider: 'kba_hsn',
        });
      } else if (hsnInfo) {
        hsnResolved = {
          hsn: hsnInfo.hsn,
          manufacturer: hsnInfo.manufacturer,
          tsn: vehicle.tsn ?? undefined,
        };
        sources.push({
          title: `KBA HSN ${hsnInfo.hsn} – ${hsnInfo.manufacturer}`,
          url: KBA_RECALLS_URL,
          snippet: `Herstellerschlüsselnummer ${hsnInfo.hsn} zugeordnet zu ${hsnInfo.manufacturer} (${hsnInfo.country}).`,
          provider: 'kba_hsn',
        });
      }
    }

    if (vehicle.vin) {
      const localVin = decodeVinLocally(vehicle.vin);
      if (localVin.validFormat) {
        vinDecoded = {
          wmiManufacturer: localVin.manufacturer,
          modelYear: localVin.modelYear,
        };
      }
      if (settings.onlineResearchEnabled && vehicle.vin.trim().length === 17) {
        const vpic = await decodeVinOnlineNhtsa(vehicle.vin.trim());
        if (vpic) {
          onlineVerified = true;
          vinDecoded = {
            ...vinDecoded,
            make: vpic.make,
            model: vpic.model,
            modelYear: vpic.modelYear ?? vinDecoded?.modelYear,
            fuelType: vpic.fuelTypeRaw,
            displacementL: vpic.displacementL,
            engineCylinders: vpic.engineCylinders,
            plantCountry: vpic.plantCountry,
            bodyClass: vpic.bodyClass,
          };
          sources.push({
            title: `NHTSA vPIC FIN-Dekodierung (${vehicle.vin})`,
            url: `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(
              vehicle.vin
            )}?format=json`,
            snippet: [
              vpic.make,
              vpic.model,
              vpic.modelYear ? `MJ ${vpic.modelYear}` : null,
              vpic.displacementL ? `${vpic.displacementL}L` : null,
              vpic.bodyClass,
              vpic.plantCountry ? `Werk: ${vpic.plantCountry}` : null,
            ]
              .filter(Boolean)
              .join(' · '),
            provider: 'nhtsa_vpic',
          });
        }
      }
    }

    // Stage 2 (35%): Manufacturer baseline specs
    updateJobProgress(db, jobId, {
      progress: 35,
      currentStep: 'Hersteller-Richtwerte laden...',
    });

    const baseline = findManufacturerSpec(vehicle.make);
    const isElectric = vehicle.fuelType === 'elektro';
    const isDiesel = vehicle.fuelType === 'diesel';

    const findings: ResearchFindings = {
      vinDecoded,
      hsnResolved,
      oilSpec: isElectric
        ? 'Kein Motoröl (Elektrofahrzeug)'
        : isDiesel
        ? baseline.oilSpecDiesel
        : baseline.oilSpecBenzin,
      oilViscosity: isElectric ? 'Nicht zutreffend' : baseline.oilViscosity,
      oilCapacityLiters: isElectric ? 'Nicht zutreffend' : baseline.oilCapacityHint,
      oilIntervalKm: isElectric ? null : baseline.oilIntervalKm || 15000,
      oilIntervalMonths: isElectric ? null : baseline.oilIntervalMonths || 12,
      inspectionIntervalKm: baseline.inspectionIntervalKm || 30000,
      inspectionIntervalMonths: baseline.inspectionIntervalMonths || 24,
      brakeFluidIntervalMonths: baseline.brakeFluidIntervalMonths || 24,
      timingSystem: isElectric
        ? 'Elektroantrieb – kein Zahnriemen / keine Steuerkette'
        : baseline.timingSystemHint,
      timingIntervalKm: isElectric ? null : baseline.timingIntervalKm,
      timingIntervalMonths: isElectric ? null : baseline.timingIntervalMonths,
      sparkPlugsIntervalKm: isElectric || isDiesel ? null : baseline.sparkPlugsIntervalKm,
      sparkPlugsIntervalMonths: isElectric || isDiesel ? null : baseline.sparkPlugsIntervalMonths,
      tireRecommendations:
        'Profiltiefe regelmäßig prüfen (ADAC-Empfehlung: min. 3 mm Sommer, 4 mm Winter; gesetzlich 1,6 mm). Reifen ab 8 Jahren ersetzen; O-bis-O-Regel beachten.',
      recallsCount: 0,
      recalls: [],
      summaryText: '',
      confidence: 'estimate',
      onlineVerified: false,
      sources,
      researchedAt: new Date().toISOString(),
    };

    sources.push({
      title: `Hersteller-Richtwerte (${vehicle.make})`,
      url: 'https://www.adac.de/rund-ums-fahrzeug/reparatur-pflege-wartung/wartung-inspektion/',
      snippet: baseline.notes,
      provider: 'manufacturer_db',
    });

    // Stage 3 (55%): Online research (DuckDuckGo HTML + Wikipedia)
    updateJobProgress(db, jobId, {
      progress: 55,
      currentStep: settings.onlineResearchEnabled
        ? 'Online-Recherche Wartungsintervalle & Motoröl...'
        : 'Offline-Modus: Hersteller-Richtwerte werden genutzt...',
    });

    if (settings.onlineResearchEnabled) {
      const variantBit = vehicle.variant ? ` ${vehicle.variant}` : '';
      const yearBit = vehicle.modelYear ? ` ${vehicle.modelYear}` : '';
      const oilQuery = isElectric
        ? `${vehicle.make} ${vehicle.model}${yearBit} Wartungsintervall Inspektion Bremsflüssigkeit`
        : `${vehicle.make} ${vehicle.model}${variantBit} Ölwechsel Intervall km Monate Ölspezifikation`;
      const inspQuery = isElectric
        ? `${vehicle.make} ${vehicle.model}${yearBit} Serviceplan Wartung km Jahre`
        : `${vehicle.make} ${vehicle.model}${yearBit} Inspektionsintervall Zahnriemen Steuerkette`;

      const [oilResults, inspResults, wikiResult] = await Promise.all([
        searchDuckDuckGo(oilQuery, 4, 8000),
        searchDuckDuckGo(inspQuery, 4, 8000),
        fetchWikipediaSummary(vehicle.make, vehicle.model),
      ]);

      const seenUrls = new Set(sources.map((s) => s.url));
      const allDdg = [...oilResults, ...inspResults];
      const textCorpus: string[] = [];

      for (const hit of allDdg) {
        textCorpus.push(`${hit.title}. ${hit.snippet}`);
        if (!seenUrls.has(hit.url)) {
          seenUrls.add(hit.url);
          sources.push({
            title: hit.title,
            url: hit.url,
            snippet: hit.snippet || 'Web-Suchergebnis zur Fahrzeugwartung',
            provider: 'duckduckgo',
          });
        }
      }

      if (wikiResult) {
        onlineVerified = true;
        textCorpus.push(`${wikiResult.title}. ${wikiResult.extract}`);
        if (!seenUrls.has(wikiResult.url)) {
          seenUrls.add(wikiResult.url);
          sources.push({
            title: `Wikipedia: ${wikiResult.title}`,
            url: wikiResult.url,
            snippet: wikiResult.extract,
            provider: 'wikipedia',
          });
        }
      }

      if (allDdg.length > 0) {
        onlineVerified = true;
        const parsed = extractMaintenanceHintsFromTexts(textCorpus, {
          fuelType: vehicle.fuelType,
          baselineOilKm: baseline.oilIntervalKm,
          baselineOilMonths: baseline.oilIntervalMonths,
        });
        if (!isElectric) {
          if (parsed.oilSpec) {
            findings.oilSpec = parsed.oilSpec;
            onlineHintsMatched++;
          }
          if (parsed.oilViscosity) {
            findings.oilViscosity = parsed.oilViscosity;
            onlineHintsMatched++;
          }
          if (parsed.oilCapacityLiters) {
            findings.oilCapacityLiters = parsed.oilCapacityLiters;
            onlineHintsMatched++;
          }
          if (parsed.oilIntervalKm) {
            findings.oilIntervalKm = parsed.oilIntervalKm;
            onlineHintsMatched++;
          }
          if (parsed.oilIntervalMonths) {
            findings.oilIntervalMonths = parsed.oilIntervalMonths;
            onlineHintsMatched++;
          }
          if (parsed.timingSystem) {
            findings.timingSystem = parsed.timingSystem;
            onlineHintsMatched++;
          }
          if (parsed.timingIntervalKm) {
            findings.timingIntervalKm = parsed.timingIntervalKm;
            onlineHintsMatched++;
          }
          if (parsed.timingIntervalMonths) {
            findings.timingIntervalMonths = parsed.timingIntervalMonths;
            onlineHintsMatched++;
          }
        }
        if (parsed.inspectionIntervalKm) {
          findings.inspectionIntervalKm = parsed.inspectionIntervalKm;
          onlineHintsMatched++;
        }
        if (parsed.inspectionIntervalMonths) {
          findings.inspectionIntervalMonths = parsed.inspectionIntervalMonths;
          onlineHintsMatched++;
        }
      }
    }

    // Stage 4 (75%): Recalls & safety check
    updateJobProgress(db, jobId, {
      progress: 75,
      currentStep: 'Rückruf- & Sicherheits-Check...',
    });

    sources.push({
      title: 'KBA Rückrufdatenbank (Kraftfahrt-Bundesamt)',
      url: KBA_RECALLS_URL,
      snippet: `Offizielle deutsche Rückruf-Prüfung für ${vehicle.make} ${vehicle.model}${
        vehicle.vin ? ` (FIN: ${vehicle.vin})` : ''
      }.`,
      provider: 'kba_hsn',
    });

    const recallYear =
      vehicle.modelYear ??
      findings.vinDecoded?.modelYear ??
      (vehicle.firstRegistration ? Number.parseInt(vehicle.firstRegistration.slice(0, 4), 10) : null);

    if (settings.onlineResearchEnabled && recallYear && Number.isFinite(recallYear)) {
      const nhtsaRes = await fetchNhtsaRecalls(vehicle.make, vehicle.model, recallYear);
      findings.recalls = nhtsaRes.recalls;
      findings.recallsCount = nhtsaRes.recalls.length;
      if (nhtsaRes.recalls.length > 0) {
        onlineVerified = true;
        sources.push({
          title: `NHTSA Sicherheitsrückrufe (${nhtsaRes.recalls.length} Treffer für ${recallYear})`,
          url: nhtsaRes.queryUrl,
          snippet: nhtsaRes.recalls
            .slice(0, 2)
            .map((r) => `${r.campaignNumber}: ${r.component}`)
            .join(' | '),
          provider: 'nhtsa_recalls',
        });
      }
    }

    // Stage 5 (90%): Optional AI synthesis + German summary
    updateJobProgress(db, jobId, {
      progress: 90,
      currentStep:
        settings.aiApiKey.trim() && settings.aiApiBaseUrl.trim()
          ? 'KI-Synthese der Wartungsdaten...'
          : 'Ergebnisse aufbereiten...',
    });

    findings.onlineVerified = onlineVerified;
    findings.confidence =
      onlineVerified && onlineHintsMatched >= 2
        ? 'high'
        : onlineVerified
        ? 'medium'
        : 'estimate';

    if (settings.aiApiKey.trim() && settings.aiApiBaseUrl.trim()) {
      const aiRefined = await runOptionalAiSynthesis(
        vehicle,
        findings,
        settings.aiApiBaseUrl.trim(),
        settings.aiApiKey.trim(),
        settings.aiModel.trim()
      );
      if (aiRefined) {
        Object.assign(findings, aiRefined);
        findings.confidence = 'high';
        sources.push({
          title: `KI-Auswertung (${settings.aiModel || 'OpenAI-kompatibel'})`,
          url: settings.aiApiBaseUrl.trim(),
          snippet: 'Wartungsintervalle und Spezifikationen wurden durch das konfigurierte KI-Modell verfeinert.',
          provider: 'ai_synthesis',
        });
      }
    }

    if (!findings.summaryText) {
      findings.summaryText = buildGermanSummary(vehicle, findings);
    }
    findings.researchedAt = new Date().toISOString();

    // Stage 6 (100%): Save findings & auto-apply intervals (respecting user_custom)
    updateJobProgress(db, jobId, {
      status: 'completed',
      progress: 100,
      currentStep: 'Recherche abgeschlossen',
      findings,
      completedAt: new Date().toISOString(),
    });

    applyResearchJobToIntervals(vehicleId, jobId, false, db);

    const updatedRow = db.prepare('SELECT * FROM research_jobs WHERE id = ?').get(jobId) as
      | Record<string, unknown>
      | undefined;
    return updatedRow ? mapResearchJobRow(updatedRow) : null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    updateJobProgress(db, jobId, {
      status: 'failed',
      progress: 100,
      currentStep: 'Recherche fehlgeschlagen',
      errorMessage: message,
      completedAt: new Date().toISOString(),
    });
    return null;
  }
}

async function processQueue(): Promise<void> {
  if (isProcessingQueue) return;
  isProcessingQueue = true;
  try {
    while (jobQueue.length > 0) {
      const next = jobQueue.shift()!;
      await runResearchJobNow(next.jobId, next.vehicleId, next.db);
    }
  } finally {
    isProcessingQueue = false;
  }
}

export function enqueueResearchJob(
  vehicleId: string,
  db: DatabaseSync = getDb()
): ResearchJob {
  const jobId = newId();
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO research_jobs (
      id, vehicle_id, status, progress, current_step, findings_json, error_message, started_at, completed_at, created_at
    ) VALUES (?, ?, 'queued', 5, 'In Warteschlange...', NULL, NULL, NULL, NULL, ?)
  `).run(jobId, vehicleId, nowIso);

  const row = db.prepare('SELECT * FROM research_jobs WHERE id = ?').get(jobId) as Record<
    string,
    unknown
  >;
  const job = mapResearchJobRow(row);

  jobQueue.push({ jobId, vehicleId, db });
  setImmediate(() => {
    void processQueue();
  });

  return job;
}

export function applyResearchJobToIntervals(
  vehicleId: string,
  jobId: string,
  force = false,
  db: DatabaseSync = getDb()
): number {
  const jobRow = db
    .prepare('SELECT * FROM research_jobs WHERE id = ? AND vehicle_id = ?')
    .get(jobId, vehicleId) as Record<string, unknown> | undefined;
  if (!jobRow) return 0;

  const job = mapResearchJobRow(jobRow);
  const findings = job.findings;
  if (!findings) return 0;

  const vRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicleId) as
    | Record<string, unknown>
    | undefined;
  if (!vRow) return 0;

  const vehicle = mapVehicleRow(vRow);
  const isElectric = vehicle.fuelType === 'elektro';
  const isDiesel = vehicle.fuelType === 'diesel';

  const candidates: Array<{
    category: MaintenanceCategory;
    label: string;
    intervalMonths: number | null;
    intervalKm: number | null;
    notes: string | null;
  }> = [];

  if (!isElectric && (findings.oilIntervalMonths || findings.oilIntervalKm)) {
    const noteBits = [
      findings.oilSpec ? `Spezifikation: ${findings.oilSpec}` : null,
      findings.oilViscosity ? `Viskosität: ${findings.oilViscosity}` : null,
      findings.oilCapacityLiters ? `Füllmenge: ${findings.oilCapacityLiters}` : null,
    ].filter(Boolean);
    candidates.push({
      category: 'oil_service',
      label: 'Ölservice / Ölwechsel',
      intervalMonths: findings.oilIntervalMonths ?? null,
      intervalKm: findings.oilIntervalKm ?? null,
      notes: noteBits.length > 0 ? noteBits.join(' · ') : null,
    });
  }

  if (findings.inspectionIntervalMonths || findings.inspectionIntervalKm) {
    candidates.push({
      category: 'inspection',
      label: 'Inspektion',
      intervalMonths: findings.inspectionIntervalMonths ?? null,
      intervalKm: findings.inspectionIntervalKm ?? null,
      notes: findings.onlineVerified
        ? 'Aus Online-Wartungsrecherche übernommen.'
        : 'Hersteller-Richtwert aus Recherche.',
    });
  }

  if (findings.brakeFluidIntervalMonths) {
    candidates.push({
      category: 'brake_fluid',
      label: 'Bremsflüssigkeit',
      intervalMonths: findings.brakeFluidIntervalMonths,
      intervalKm: null,
      notes: 'Regelmäßiger Bremsflüssigkeitswechsel gemäß Recherche/Herstellerangabe.',
    });
  }

  if (!isElectric && (findings.timingIntervalKm || findings.timingIntervalMonths)) {
    candidates.push({
      category: 'timing_belt',
      label: 'Zahnriemen / Steuerkette prüfen',
      intervalMonths: findings.timingIntervalMonths ?? null,
      intervalKm: findings.timingIntervalKm ?? null,
      notes: findings.timingSystem ?? null,
    });
  }

  if (!isElectric && !isDiesel && (findings.sparkPlugsIntervalKm || findings.sparkPlugsIntervalMonths)) {
    candidates.push({
      category: 'spark_plugs',
      label: 'Zündkerzen',
      intervalMonths: findings.sparkPlugsIntervalMonths ?? null,
      intervalKm: findings.sparkPlugsIntervalKm ?? null,
      notes: 'Zündkerzen-Wechselintervall gemäß Recherche/Hersteller.',
    });
  }

  const nowIso = new Date().toISOString();
  let updatedCount = 0;

  for (const item of candidates) {
    const existing = db
      .prepare('SELECT id, source FROM service_intervals WHERE vehicle_id = ? AND category = ?')
      .get(vehicleId, item.category) as { id: string; source: string } | undefined;

    if (existing) {
      if (existing.source === 'user_custom' && !force) {
        continue;
      }
      db.prepare(`
        UPDATE service_intervals
        SET interval_months = ?, interval_km = ?, source = 'online_research', confidence = ?, notes = COALESCE(?, notes), updated_at = ?
        WHERE id = ?
      `).run(
        item.intervalMonths,
        item.intervalKm,
        findings.confidence,
        item.notes,
        nowIso,
        existing.id
      );
      updatedCount++;
    } else {
      db.prepare(`
        INSERT INTO service_intervals (
          id, vehicle_id, category, label, interval_months, interval_km, source, confidence, notes, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'online_research', ?, ?, ?)
      `).run(
        newId(),
        vehicleId,
        item.category,
        item.label,
        item.intervalMonths,
        item.intervalKm,
        findings.confidence,
        item.notes,
        nowIso
      );
      updatedCount++;
    }
  }

  return updatedCount;
}
