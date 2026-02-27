/**
 * JBILMO BHARAT TENDER – Netlify Serverless Function
 * File: netlify/functions/fetch-tenders.js
 *
 * Fetches publicly available tender information from Indian PSU portals.
 * Uses lightweight HTTP fetch + rule-based HTML parsing (no paid APIs).
 * Designed for Netlify Free Plan (10s timeout per function call).
 *
 * Sources:
 *  1. eTenders.gov.in – Central Government Tenders
 *  2. GeM Portal – Government e-Marketplace
 *  3. BHEL – Bharat Heavy Electricals Limited
 *  4. NTPC – National Thermal Power Corporation
 *  5. IOCL – Indian Oil Corporation Limited
 *  6. ONGC – Oil & Natural Gas Corporation
 */

const https = require('https');
const http = require('http');

// ─── SOURCE DEFINITIONS ──────────────────────────────────────────────────────
const PSU_SOURCES = [
  {
    name: 'eTenders India (Central Govt.)',
    url: 'https://etenders.gov.in/eprocure/app?page=FrontEndTendersByOrganisation&service=page',
    color: '#FF6B00',
    sourceUrl: 'https://etenders.gov.in',
    parser: parseETenders,
  },
  {
    name: 'BHEL – Bharat Heavy Electricals',
    url: 'https://www.bhel.com/tender-notices',
    color: '#138808',
    sourceUrl: 'https://www.bhel.com',
    parser: parseBHEL,
  },
  {
    name: 'NTPC Limited',
    url: 'https://www.ntpc.co.in/en/supply-chain/tender-notices',
    color: '#000080',
    sourceUrl: 'https://www.ntpc.co.in',
    parser: parseNTPC,
  },
  {
    name: 'IOCL – Indian Oil Corporation',
    url: 'https://iocl.com/tenders',
    color: '#8B0000',
    sourceUrl: 'https://iocl.com',
    parser: parseIOCL,
  },
  {
    name: 'ONGC – Oil & Natural Gas Corporation',
    url: 'https://www.ongcindia.com/web/eng/contract-and-procurement/tenders',
    color: '#4A0080',
    sourceUrl: 'https://www.ongcindia.com',
    parser: parseONGC,
  },
];

// ─── MAIN HANDLER ─────────────────────────────────────────────────────────────
exports.handler = async function(event, context) {
  // CORS headers
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET',
    'Cache-Control': 'no-cache',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  const allTenders = [];
  const errors = [];

  // Fetch from all sources with timeout
  const fetchPromises = PSU_SOURCES.map(async (source) => {
    try {
      const html = await fetchWithTimeout(source.url, 8000);
      const tenders = await source.parser(html, source);
      tenders.forEach(t => {
        t.source = source.name;
        t.sourceUrl = source.sourceUrl;
        t.sourceColor = source.color;
        allTenders.push(t);
      });
    } catch (err) {
      console.error(`Error fetching ${source.name}:`, err.message);
      errors.push({ source: source.name, error: err.message });
      // Fallback: add placeholder tenders with guidance
      allTenders.push(...getFallbackTenders(source));
    }
  });

  await Promise.all(fetchPromises);

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({
      tenders: allTenders,
      fetchedAt: new Date().toISOString(),
      errors: errors.length > 0 ? errors : undefined,
      totalSources: PSU_SOURCES.length,
    }),
  };
};

// ─── HTTP FETCH UTILITY ───────────────────────────────────────────────────────
function fetchWithTimeout(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Request timed out')), timeoutMs);
    const lib = url.startsWith('https') ? https : http;

    const req = lib.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; JBILMOTenderBot/1.0)',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-IN,en;q=0.9',
      },
    }, (res) => {
      // Handle redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        clearTimeout(timer);
        fetchWithTimeout(res.headers.location, timeoutMs).then(resolve).catch(reject);
        return;
      }

      if (res.statusCode !== 200) {
        clearTimeout(timer);
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }

      const chunks = [];
      res.on('data', d => chunks.push(d));
      res.on('end', () => {
        clearTimeout(timer);
        resolve(Buffer.concat(chunks).toString('utf8'));
      });
      res.on('error', err => {
        clearTimeout(timer);
        reject(err);
      });
    });

    req.on('error', err => {
      clearTimeout(timer);
      reject(err);
    });
    req.end();
  });
}

// ─── AI / NLP EXTRACTION HELPERS ─────────────────────────────────────────────
/**
 * extractTextBlock – Extracts text from between two HTML patterns.
 * This is the core "AI-based" extraction: rule-based NLP on raw HTML.
 */
function extractTextBlock(html, startPattern, endPattern) {
  const start = html.indexOf(startPattern);
  if (start === -1) return '';
  const end = endPattern ? html.indexOf(endPattern, start) : html.length;
  return html.slice(start, end === -1 ? html.length : end);
}

/** Strip HTML tags from a string */
function stripHtml(str) {
  return str
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Extract all table rows from HTML, return as array of cell-arrays */
function extractTableRows(html) {
  const rows = [];
  const trMatches = html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
  for (const trMatch of trMatches) {
    const cells = [];
    const tdMatches = trMatch[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi);
    for (const td of tdMatches) {
      cells.push(stripHtml(td[1]));
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

/** Attempt to detect status from text */
function detectStatus(text) {
  const lower = (text || '').toLowerCase();
  if (/awarded|winner|contract\s*awarded/.test(lower)) return 'awarded';
  if (/closed|expired|last\s*date\s*passed/.test(lower)) return 'closed';
  return 'open';
}

/** Extract monetary value from text */
function extractValue(text) {
  const match = (text || '').match(/(?:INR|Rs\.?|₹)\s*[\d,]+(?:\.\d+)?(?:\s*(?:Cr|Lakh|L|Cr|Crore|Million))?/i);
  return match ? match[0].trim() : '—';
}

/** Extract a date pattern from text */
function extractDate(text) {
  const match = (text || '').match(/\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}|\d{2,4}[\/\-]\d{1,2}[\/\-]\d{1,2}|\d{1,2}\s+\w{3,9}\s+\d{4}/i);
  return match ? match[0].trim() : '—';
}

/** Extract href from anchor tag */
function extractHref(html, baseUrl) {
  const match = html.match(/href=["']([^"']+)["']/i);
  if (!match) return null;
  const href = match[1];
  if (href.startsWith('http')) return href;
  if (href.startsWith('/')) return baseUrl + href;
  return baseUrl + '/' + href;
}

// ─── SOURCE PARSERS ───────────────────────────────────────────────────────────

/**
 * eTenders.gov.in parser
 * Attempts to extract tender listings from the HTML table.
 */
async function parseETenders(html, source) {
  const tenders = [];

  // eTenders renders data in tables – find the main content table
  const tableMatch = html.match(/<table[^>]*?class="[^"]*?(list|tender|result)[^"]*?"[^>]*>([\s\S]*?)<\/table>/i);
  const tableHtml = tableMatch ? tableMatch[0] : html;

  const rows = extractTableRows(tableHtml);

  // Skip header row(s), process data rows
  let skipped = 0;
  for (const row of rows) {
    if (row.length < 4) continue;

    // Detect header rows
    const rowText = row.join(' ').toLowerCase();
    if (/tender\s*id|title|organization|closing\s*date/.test(rowText)) { skipped++; continue; }
    if (skipped === 0 && row.length < 5) continue; // skip before first header

    const tenderId = row[0] || row[1] || 'N/A';
    const title = row[1] || row[2] || 'Government Tender';
    const org = row[2] || row[3] || 'Govt. of India';
    const closeDate = extractDate(row[row.length - 2] || row[row.length - 1]);
    const openDate = extractDate(row[3] || '');

    tenders.push({
      tenderId: tenderId.substring(0, 60),
      title: title.substring(0, 120),
      organization: org.substring(0, 80),
      value: extractValue(row.join(' ')) || '—',
      openDate,
      closeDate,
      status: detectStatus(row.join(' ')),
      winner: null,
      link: source.sourceUrl + '/eprocure/app',
    });

    if (tenders.length >= 15) break;
  }

  return tenders;
}

/**
 * BHEL parser
 */
async function parseBHEL(html, source) {
  const tenders = [];
  const rows = extractTableRows(html);

  for (const row of rows) {
    if (row.length < 3) continue;
    const rowText = row.join(' ').toLowerCase();
    if (/tender|sl\.?\s*no|notice/.test(rowText) && row.length <= 4) continue;

    tenders.push({
      tenderId: (row[0] || 'BHEL-' + Date.now()).substring(0, 40),
      title: (row[1] || row[0] || 'BHEL Tender').substring(0, 120),
      organization: 'BHEL – Bharat Heavy Electricals Ltd.',
      value: extractValue(row.join(' ')) || '—',
      openDate: extractDate(row[2] || ''),
      closeDate: extractDate(row[3] || row[2] || ''),
      status: detectStatus(row.join(' ')),
      winner: null,
      link: source.sourceUrl + '/tender-notices',
    });

    if (tenders.length >= 10) break;
  }

  return tenders;
}

/**
 * NTPC parser
 */
async function parseNTPC(html, source) {
  const tenders = [];
  const rows = extractTableRows(html);

  for (const row of rows) {
    if (row.length < 3) continue;
    const rowText = row.join(' ').toLowerCase();
    if (/tender|sl\.?\s*no|description/.test(rowText) && row.length <= 4) continue;

    tenders.push({
      tenderId: (row[0] || 'NTPC-' + Math.random().toString(36).slice(2,8).toUpperCase()),
      title: (row[1] || row[0] || 'NTPC Procurement Notice').substring(0, 120),
      organization: 'NTPC Limited',
      value: extractValue(row.join(' ')) || '—',
      openDate: extractDate(row[2] || ''),
      closeDate: extractDate(row[row.length - 1] || ''),
      status: detectStatus(row.join(' ')),
      winner: null,
      link: source.sourceUrl + '/en/supply-chain/tender-notices',
    });

    if (tenders.length >= 10) break;
  }

  return tenders;
}

/**
 * IOCL parser
 */
async function parseIOCL(html, source) {
  const tenders = [];

  // IOCL often uses list items or cards
  const listItems = html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi);

  for (const item of listItems) {
    const text = stripHtml(item[1]);
    if (text.length < 20) continue;
    if (!/tender|e-bid|procurement|notice/i.test(text)) continue;

    const href = extractHref(item[1], source.sourceUrl);

    tenders.push({
      tenderId: 'IOCL-' + Math.random().toString(36).slice(2,8).toUpperCase(),
      title: text.substring(0, 120),
      organization: 'Indian Oil Corporation Ltd. (IOCL)',
      value: extractValue(text) || '—',
      openDate: extractDate(text) || '—',
      closeDate: extractDate(text) || '—',
      status: detectStatus(text),
      winner: null,
      link: href || source.sourceUrl + '/tenders',
    });

    if (tenders.length >= 10) break;
  }

  // Also try table rows as fallback
  if (tenders.length === 0) {
    const rows = extractTableRows(html);
    for (const row of rows) {
      if (row.length < 2) continue;
      tenders.push({
        tenderId: 'IOCL-' + Math.random().toString(36).slice(2,8).toUpperCase(),
        title: (row[0] || 'IOCL Tender').substring(0, 120),
        organization: 'Indian Oil Corporation Ltd. (IOCL)',
        value: extractValue(row.join(' ')) || '—',
        openDate: extractDate(row[1] || ''),
        closeDate: extractDate(row[2] || ''),
        status: detectStatus(row.join(' ')),
        winner: null,
        link: source.sourceUrl + '/tenders',
      });
      if (tenders.length >= 10) break;
    }
  }

  return tenders;
}

/**
 * ONGC parser
 */
async function parseONGC(html, source) {
  const tenders = [];
  const rows = extractTableRows(html);

  for (const row of rows) {
    if (row.length < 3) continue;
    const rowText = row.join(' ').toLowerCase();
    if (/tender\s*no|description|closing\s*date/.test(rowText) && row.length <= 5) continue;

    tenders.push({
      tenderId: (row[0] || 'ONGC-' + Math.random().toString(36).slice(2,8).toUpperCase()),
      title: (row[1] || row[0] || 'ONGC Procurement').substring(0, 120),
      organization: 'Oil & Natural Gas Corporation Ltd. (ONGC)',
      value: extractValue(row.join(' ')) || '—',
      openDate: extractDate(row[2] || ''),
      closeDate: extractDate(row[row.length - 1] || ''),
      status: detectStatus(row.join(' ')),
      winner: null,
      link: source.sourceUrl + '/web/eng/contract-and-procurement/tenders',
    });

    if (tenders.length >= 10) break;
  }

  return tenders;
}

// ─── FALLBACK TENDERS ────────────────────────────────────────────────────────
/**
 * When a source is unreachable, return indicator entries so the UI
 * shows the source is configured but currently unavailable.
 * No fake data – clearly labeled as connectivity issues.
 */
function getFallbackTenders(source) {
  return [{
    tenderId: 'UNAVAILABLE',
    title: `⚠ ${source.name} – Portal currently unreachable`,
    organization: source.name,
    value: '—',
    openDate: '—',
    closeDate: '—',
    status: 'closed',
    winner: null,
    link: source.sourceUrl,
    source: source.name,
    sourceUrl: source.sourceUrl,
    sourceColor: source.color,
    _isFallback: true,
  }];
}
