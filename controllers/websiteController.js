const WebsiteAnalysis = require('../models/WebsiteAnalysis');
const axios = require('axios');
const cheerio = require('cheerio');
const whois = require('whois');
const dns = require('dns').promises;
const sslChecker = require('ssl-checker');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const { Parser } = require('json2csv');
const { validateTargetUrl } = require('../utils/urlValidator');

// ===============================
// CONSTANTS & HTTP AGENTS
// ===============================
const MAX_ITEMS = 100;
const MAX_LINKS = 80;
const REQUEST_TIMEOUT = 10000;
const AUX_TIMEOUT = 4500;
const MAX_HTML_BYTES = 5 * 1024 * 1024; // 5 MB safety limit
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minute in-memory cache for auxiliary lookups

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 20 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 20 });

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const axiosClient = axios.create({
  httpAgent,
  httpsAgent,
  maxContentLength: MAX_HTML_BYTES,
  maxBodyLength: MAX_HTML_BYTES,
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br'
  }
});

// Simple bounded TTL cache to speed up repeated lookups for the same domain
const lookupCache = new Map();
const getCached = (key) => {
  const entry = lookupCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    lookupCache.delete(key);
    return null;
  }
  return entry.value;
};
const setCached = (key, value, ttl = CACHE_TTL_MS) => {
  if (lookupCache.size > 500) {
    const oldestKey = lookupCache.keys().next().value;
    lookupCache.delete(oldestKey);
  }
  lookupCache.set(key, { value, expiresAt: Date.now() + ttl });
};

const STOP_WORDS = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on',
  'with', 'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from', 'they', 'we',
  'say', 'her', 'she', 'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their',
  'what', 'so', 'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me', 'when',
  'make', 'can', 'like', 'time', 'no', 'just', 'him', 'know', 'take', 'into', 'your',
  'some', 'could', 'them', 'see', 'other', 'than', 'then', 'now', 'only', 'come', 'its',
  'over', 'also', 'back', 'after', 'use', 'two', 'how', 'our', 'first', 'well', 'way',
  'even', 'new', 'want', 'because', 'any', 'these', 'give', 'most', 'us', 'is', 'are',
  'was', 'were', 'been', 'has', 'had', 'more', 'very', 'may', 'such', 'here', 'where'
]);

const resolveUrl = (raw, baseOrigin) => {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw.trim();
  if (!cleaned || cleaned.startsWith('data:') || cleaned.startsWith('javascript:') || cleaned.startsWith('mailto:') || cleaned.startsWith('tel:')) {
    return '';
  }
  try {
    return new URL(cleaned, baseOrigin).toString();
  } catch {
    return '';
  }
};

// ===============================
// TIMEOUT-SAFE HELPERS
// ===============================
const withTimeout = (promise, ms, fallback = null) =>
  Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve(fallback), ms))
  ]);

const extractWhoisField = (data, fields) => {
  for (const field of fields) {
    const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = data.match(new RegExp(`${escaped}\\s*(.+)`, 'i'));
    if (match && match[1]) return match[1].trim();
  }
  return '';
};

const extractWhoisArray = (data, fields) => {
  const results = new Set();
  for (const field of fields) {
    const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`${escaped}\\s*(.+)`, 'gi');
    let match;
    while ((match = regex.exec(data)) !== null) {
      if (match[1]) results.add(match[1].trim());
    }
  }
  return [...results].slice(0, 10);
};

const getWhoisInfo = async (domain) => {
  const cacheKey = `whois:${domain}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const result = await withTimeout(
    new Promise((resolve) => {
      try {
        whois.lookup(domain, { timeout: AUX_TIMEOUT }, (err, data) => {
          if (err || !data || typeof data !== 'string') return resolve({});
          resolve({
            registrar: extractWhoisField(data, ['Registrar:', 'registrar:']),
            registrationDate: extractWhoisField(data, ['Creation Date:', 'Created Date:', 'created:']),
            expirationDate: extractWhoisField(data, ['Registry Expiry Date:', 'Expiry Date:', 'Expiration Date:', 'expires:']),
            updatedDate: extractWhoisField(data, ['Updated Date:', 'Last Updated:', 'changed:']),
            nameServers: extractWhoisArray(data, ['Name Server:', 'nserver:']),
            registrantCountry: extractWhoisField(data, ['Registrant Country:', 'country:']),
            registrantOrg: extractWhoisField(data, ['Registrant Organization:', 'org:']),
            status: extractWhoisArray(data, ['Domain Status:', 'status:'])
          });
        });
      } catch {
        resolve({});
      }
    }),
    AUX_TIMEOUT,
    {}
  );

  if (result && result.registrar) setCached(cacheKey, result, 10 * 60 * 1000);
  return result || {};
};

const getDNSInfo = async (hostname) => {
  try {
    const ipAddresses = await withTimeout(dns.resolve4(hostname), 3000, []);
    return { ipAddress: ipAddresses[0] || '', allIPs: ipAddresses };
  } catch {
    return { ipAddress: '', allIPs: [] };
  }
};

const getSSLInfo = async (hostname, isHTTPS) => {
  if (!isHTTPS) {
    return { hasSSL: false, sslIssuer: '', sslValidFrom: '', sslValidTo: '', sslDaysRemaining: 0 };
  }
  const cacheKey = `ssl:${hostname}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const result = await withTimeout(
    sslChecker(hostname)
      .then((info) => ({
        hasSSL: Boolean(info?.valid),
        sslIssuer: info?.issuer || '',
        sslValidFrom: info?.validFrom || info?.valid_from || '',
        sslValidTo: info?.validTo || info?.valid_to || '',
        sslDaysRemaining: typeof info?.daysRemaining === 'number' ? info.daysRemaining : 0
      }))
      .catch(() => ({ hasSSL: false, sslIssuer: '', sslValidFrom: '', sslValidTo: '', sslDaysRemaining: 0 })),
    AUX_TIMEOUT,
    { hasSSL: false, sslIssuer: '', sslValidFrom: '', sslValidTo: '', sslDaysRemaining: 0 }
  );

  if (result.hasSSL) setCached(cacheKey, result, 10 * 60 * 1000);
  return result;
};

const checkRobotsTxt = async (origin) => {
  try {
    const res = await axiosClient.get(`${origin}/robots.txt`, { timeout: AUX_TIMEOUT, validateStatus: (s) => s < 500 });
    if (res.status === 200 && typeof res.data === 'string' && !res.data.trim().toLowerCase().startsWith('<!doctype')) {
      const lines = res.data.split(/\r?\n/);
      return {
        hasRobotsTxt: true,
        robotsTxtInfo: {
          hasSitemapDirective: lines.some((l) => /^sitemap:/i.test(l.trim())),
          disallowCount: lines.filter((l) => /^disallow:\s*\S+/i.test(l.trim())).length,
          sizeBytes: Buffer.byteLength(res.data, 'utf8')
        }
      };
    }
  } catch {
    // ignore unreachable robots.txt
  }
  return { hasRobotsTxt: false, robotsTxtInfo: { hasSitemapDirective: false, disallowCount: 0, sizeBytes: 0 } };
};

const checkSitemap = async (origin) => {
  try {
    const res = await axiosClient.get(`${origin}/sitemap.xml`, { timeout: AUX_TIMEOUT, validateStatus: (s) => s < 500 });
    if (res.status === 200 && typeof res.data === 'string' && /<urlset|<sitemapindex/i.test(res.data)) {
      const locMatches = res.data.match(/<loc>/gi);
      return { hasSitemap: true, sitemapUrlCount: locMatches ? locMatches.length : 0 };
    }
  } catch {
    // ignore unreachable sitemap.xml
  }
  return { hasSitemap: false, sitemapUrlCount: 0 };
};

// ===============================
// EXTRACTION HELPERS
// ===============================
const extractAllImages = ($, urlObj, hostname) => {
  const images = [];
  const imageDetails = {
    total: 0,
    withAlt: 0,
    withoutAlt: 0,
    altCoveragePercent: 100,
    external: 0,
    internal: 0,
    modernFormatCount: 0,
    formats: {},
    lazyLoaded: 0,
    cssBackgrounds: 0,
    pictureElements: 0
  };
  const seenUrls = new Set();

  const addImage = (src, alt, type = 'standard') => {
    const normalized = resolveUrl(src, urlObj.origin);
    if (!normalized || seenUrls.has(normalized)) return;

    seenUrls.add(normalized);
    imageDetails.total++;

    if (alt && alt.trim() && alt !== 'No alt text') {
      imageDetails.withAlt++;
    } else {
      imageDetails.withoutAlt++;
    }

    try {
      const imgHost = new URL(normalized).hostname;
      if (imgHost === hostname || imgHost.endsWith(`.${hostname}`)) {
        imageDetails.internal++;
      } else {
        imageDetails.external++;
      }
    } catch {
      imageDetails.external++;
    }

    const format = normalized.split('?')[0].split('#')[0].split('.').pop().toLowerCase();
    if (format && /^[a-z0-9]{2,5}$/.test(format)) {
      imageDetails.formats[format] = (imageDetails.formats[format] || 0) + 1;
      if (format === 'webp' || format === 'avif' || format === 'svg') {
        imageDetails.modernFormatCount++;
      }
    }

    if (type === 'lazy') imageDetails.lazyLoaded++;
    if (type === 'css') imageDetails.cssBackgrounds++;
    if (type === 'picture') imageDetails.pictureElements++;

    if (images.length < MAX_ITEMS) {
      images.push({ src: normalized, alt: (alt || '').trim() || 'No alt text', type });
    }
  };

  $('img').each((_, el) => {
    const src = $(el).attr('src');
    const alt = $(el).attr('alt');
    const isLazy = $(el).attr('loading') === 'lazy' || Boolean($(el).attr('data-src'));
    if (src) addImage(src, alt, isLazy ? 'lazy' : 'standard');
  });

  ['data-src', 'data-lazy-src', 'data-original', 'data-bg'].forEach((attr) => {
    $(`[${attr}]`).each((_, el) => {
      const src = $(el).attr(attr);
      if (src) addImage(src.split(',')[0].trim().split(' ')[0], $(el).attr('alt') || $(el).attr('data-alt'), 'lazy');
    });
  });

  $('picture source').each((_, el) => {
    const srcset = $(el).attr('srcset') || $(el).attr('data-srcset');
    if (srcset) addImage(srcset.split(',')[0].trim().split(' ')[0], 'Picture source', 'picture');
  });

  $('[style*="background"]').each((_, el) => {
    const style = $(el).attr('style') || '';
    const matches = style.matchAll(/url\(['"]?([^'"()]+)['"]?\)/gi);
    for (const match of matches) {
      if (match[1]) addImage(match[1], 'Background image', 'css');
    }
  });

  imageDetails.altCoveragePercent =
    imageDetails.total > 0 ? Math.round((imageDetails.withAlt / imageDetails.total) * 100) : 100;

  return { images, imageDetails };
};

const extractParagraphsAndContent = ($) => {
  const paragraphs = [];
  const paragraphDetails = {
    total: 0,
    totalWords: 0,
    totalChars: 0,
    averageWordCount: 0,
    averageCharCount: 0,
    longestParagraph: 0,
    shortestParagraph: Infinity
  };

  $('p').each((_, el) => {
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text.length < 20) return;

    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const charCount = text.length;

    paragraphDetails.total++;
    paragraphDetails.totalWords += wordCount;
    paragraphDetails.totalChars += charCount;
    paragraphDetails.longestParagraph = Math.max(paragraphDetails.longestParagraph, charCount);
    paragraphDetails.shortestParagraph = Math.min(paragraphDetails.shortestParagraph, charCount);

    if (paragraphs.length < MAX_ITEMS) {
      paragraphs.push({ text, wordCount, charCount });
    }
  });

  if (paragraphDetails.total > 0) {
    paragraphDetails.averageWordCount = Math.round(paragraphDetails.totalWords / paragraphDetails.total);
    paragraphDetails.averageCharCount = Math.round(paragraphDetails.totalChars / paragraphDetails.total);
  } else {
    paragraphDetails.shortestParagraph = 0;
  }

  // Visible text word count & top keyword extraction (excluding scripts/styles/noscript)
  const $clone = cheerio.load($.html());
  $clone('script, style, noscript, svg, template').remove();
  const visibleText = $clone('body').text().replace(/\s+/g, ' ').trim();
  const words = visibleText.toLowerCase().match(/[a-z][a-z0-9'-]{2,}/g) || [];
  const wordCount = visibleText ? visibleText.split(/\s+/).filter(Boolean).length : 0;
  const readingTimeMinutes = Math.max(1, Math.round(wordCount / 225));

  const freq = {};
  for (const w of words) {
    if (STOP_WORDS.has(w) || w.length < 3 || /^\d+$/.test(w)) continue;
    freq[w] = (freq[w] || 0) + 1;
  }

  const topKeywords = Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word, count]) => ({
      word,
      count,
      density: words.length > 0 ? Number(((count / words.length) * 100).toFixed(2)) : 0
    }));

  return { paragraphs, paragraphDetails, wordCount, readingTimeMinutes, topKeywords };
};

const extractExternalResources = ($, hostname) => {
  const external = { scripts: [], stylesheets: [], fonts: [], videos: [], iframes: [], apis: [] };
  const details = {
    totalExternal: 0,
    scriptCount: 0,
    stylesheetCount: 0,
    fontCount: 0,
    videoCount: 0,
    iframeCount: 0,
    cdnProviders: {}
  };

  const detectCDN = (url) => {
    const cdns = {
      cloudflare: /cloudflare\.com|cdnjs\.cloudflare\.com/i,
      jsdelivr: /jsdelivr\.net/i,
      unpkg: /unpkg\.com/i,
      googleapis: /googleapis\.com|gstatic\.com/i,
      amazon: /cloudfront\.net|s3\.amazonaws\.com/i,
      fastly: /fastly\.net/i,
      akamai: /akamaihd\.net/i,
      vercel: /vercel\.app|vercel-insights/i
    };
    for (const [name, pattern] of Object.entries(cdns)) {
      if (pattern.test(url)) return name;
    }
    return 'other';
  };

  $('script[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src && !src.includes(hostname)) {
      details.scriptCount++;
      details.totalExternal++;
      const cdn = detectCDN(src);
      details.cdnProviders[cdn] = (details.cdnProviders[cdn] || 0) + 1;
      if (external.scripts.length < 50) {
        external.scripts.push({
          url: src,
          cdn,
          async: $(el).attr('async') !== undefined,
          defer: $(el).attr('defer') !== undefined
        });
      }
    }
  });

  $('link[rel="stylesheet"], link[rel="preload"][as="style"]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && !href.includes(hostname)) {
      details.stylesheetCount++;
      details.totalExternal++;
      const cdn = detectCDN(href);
      details.cdnProviders[cdn] = (details.cdnProviders[cdn] || 0) + 1;
      if (external.stylesheets.length < 50) {
        external.stylesheets.push({ url: href, cdn, media: $(el).attr('media') || 'all' });
      }
    }
  });

  $('link[rel="preload"][as="font"], link[href*="fonts"]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && !href.includes(hostname)) {
      details.fontCount++;
      details.totalExternal++;
      if (external.fonts.length < 30) {
        external.fonts.push({ url: href, cdn: detectCDN(href) });
      }
    }
  });

  $('video source, video[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src && !src.includes(hostname)) {
      details.videoCount++;
      details.totalExternal++;
      if (external.videos.length < 20) {
        external.videos.push({ url: src, type: $(el).attr('type') || 'unknown' });
      }
    }
  });

  $('iframe[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src && !src.includes(hostname)) {
      details.iframeCount++;
      details.totalExternal++;
      if (external.iframes.length < 20) {
        external.iframes.push({
          url: src,
          width: $(el).attr('width') || 'auto',
          height: $(el).attr('height') || 'auto'
        });
      }
    }
  });

  return { external, details };
};

const extractStructuredData = ($) => {
  const types = new Set();
  let count = 0;

  $('script[type="application/ld+json"]').each((_, el) => {
    count++;
    const raw = $(el).html();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const collect = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          node.forEach(collect);
          return;
        }
        if (node['@type']) {
          if (Array.isArray(node['@type'])) {
            node['@type'].forEach((t) => types.add(String(t)));
          } else {
            types.add(String(node['@type']));
          }
        }
        if (Array.isArray(node['@graph'])) {
          node['@graph'].forEach(collect);
        }
      };
      collect(parsed);
    } catch {
      // malformed JSON-LD block
    }
  });

  return {
    present: count > 0,
    count,
    types: [...types].slice(0, 15)
  };
};

const extractLinks = ($, urlObj, hostname) => {
  const links = [];
  const linkDetails = { total: 0, internal: 0, external: 0, nofollow: 0, empty: 0 };
  let unsafeTargetBlankCount = 0;

  $('a').each((_, el) => {
    const rawHref = ($(el).attr('href') || '').trim();
    const rel = ($(el).attr('rel') || '').toLowerCase();
    const target = ($(el).attr('target') || '').toLowerCase();

    if (!rawHref || rawHref === '#' || rawHref.startsWith('javascript:')) {
      linkDetails.empty++;
      return;
    }

    if (rel.includes('nofollow')) linkDetails.nofollow++;
    if (target === '_blank' && !rel.includes('noopener') && !rel.includes('noreferrer')) {
      unsafeTargetBlankCount++;
    }

    const full = resolveUrl(rawHref, urlObj.origin);
    if (!full) return;

    linkDetails.total++;
    try {
      const linkHost = new URL(full).hostname;
      if (linkHost === hostname || linkHost.endsWith(`.${hostname}`)) {
        linkDetails.internal++;
      } else {
        linkDetails.external++;
      }
    } catch {
      linkDetails.external++;
    }

    if (links.length < MAX_LINKS && full.startsWith('http') && !links.includes(full)) {
      links.push(full);
    }
  });

  return { links, linkDetails, unsafeTargetBlankCount };
};

const detectTechnologies = (htmlLower, headers) => {
  const techs = new Set();
  const server = (headers['server'] || '').toLowerCase();
  const poweredBy = (headers['x-powered-by'] || '').toLowerCase();
  const headerStr = JSON.stringify(headers).toLowerCase();

  // Frontend Frameworks
  if (htmlLower.includes('__next_data__') || htmlLower.includes('/_next/')) techs.add('Next.js');
  if (htmlLower.includes('__nuxt') || htmlLower.includes('/_nuxt/')) techs.add('Nuxt.js');
  if (htmlLower.includes('gatsby')) techs.add('Gatsby');
  if (htmlLower.includes('react') || htmlLower.includes('data-reactroot')) techs.add('React');
  if (htmlLower.includes('ng-version') || htmlLower.includes('angular')) techs.add('Angular');
  if (htmlLower.includes('data-v-') || htmlLower.includes('vue.js')) techs.add('Vue.js');
  if (htmlLower.includes('svelte')) techs.add('Svelte');

  // CSS & UI
  if (htmlLower.includes('tailwind')) techs.add('Tailwind CSS');
  if (htmlLower.includes('bootstrap')) techs.add('Bootstrap');
  if (htmlLower.includes('jquery')) techs.add('jQuery');
  if (htmlLower.includes('fonts.googleapis.com')) techs.add('Google Fonts');

  // CMS & Platforms
  if (htmlLower.includes('wp-content') || htmlLower.includes('wp-includes')) techs.add('WordPress');
  if (htmlLower.includes('cdn.shopify.com') || htmlLower.includes('shopify')) techs.add('Shopify');
  if (htmlLower.includes('webflow')) techs.add('Webflow');
  if (htmlLower.includes('squarespace')) techs.add('Squarespace');
  if (htmlLower.includes('wixstatic.com')) techs.add('Wix');
  if (htmlLower.includes('drupal')) techs.add('Drupal');

  // Analytics & Marketing
  if (htmlLower.includes('googletagmanager.com')) techs.add('Google Tag Manager');
  if (htmlLower.includes('google-analytics.com') || htmlLower.includes('gtag(')) techs.add('Google Analytics');
  if (htmlLower.includes('connect.facebook.net') || htmlLower.includes('fbq(')) techs.add('Meta Pixel');
  if (htmlLower.includes('hotjar')) techs.add('Hotjar');
  if (htmlLower.includes('intercom')) techs.add('Intercom');
  if (htmlLower.includes('stripe.com')) techs.add('Stripe');

  // Servers & Hosting
  if (server.includes('nginx')) techs.add('Nginx');
  if (server.includes('apache')) techs.add('Apache');
  if (server.includes('cloudflare') || headerStr.includes('cf-ray')) techs.add('Cloudflare');
  if (headerStr.includes('x-vercel-id')) techs.add('Vercel');
  if (headerStr.includes('x-nf-request-id')) techs.add('Netlify');
  if (poweredBy.includes('express')) techs.add('Express');
  if (poweredBy.includes('php')) techs.add('PHP');
  if (poweredBy.includes('asp.net')) techs.add('ASP.NET');

  return [...techs];
};

const detectHosting = (headers, htmlLower) => {
  let hosting = 'Unknown';
  let cloudProvider = '';
  let cdn = '';
  const headerStr = JSON.stringify(headers).toLowerCase();

  if (headerStr.includes('cf-ray') || headerStr.includes('cloudflare')) {
    cloudProvider = cloudProvider || 'Cloudflare';
    cdn = 'Cloudflare CDN';
  }
  if (headerStr.includes('x-vercel-id')) {
    hosting = 'Vercel';
    cloudProvider = 'Vercel Edge Network';
    cdn = cdn || 'Vercel Edge CDN';
  }
  if (headerStr.includes('x-nf-request-id')) {
    hosting = 'Netlify';
    cloudProvider = 'Netlify';
    cdn = cdn || 'Netlify CDN';
  }
  if (headerStr.includes('x-amz-') || headerStr.includes('cloudfront')) {
    cloudProvider = cloudProvider || 'Amazon AWS';
    if (headerStr.includes('cloudfront')) cdn = cdn || 'AWS CloudFront';
  }
  if (headerStr.includes('x-goog-') || headerStr.includes('gws')) cloudProvider = cloudProvider || 'Google Cloud';
  if (headerStr.includes('azure') || headerStr.includes('x-ms-')) cloudProvider = cloudProvider || 'Microsoft Azure';
  if (headerStr.includes('fastly')) cdn = cdn || 'Fastly CDN';
  if (headerStr.includes('akamai')) cdn = cdn || 'Akamai CDN';

  if (hosting === 'Unknown') {
    if (htmlLower.includes('shopify')) hosting = 'Shopify';
    else if (htmlLower.includes('webflow')) hosting = 'Webflow';
    else if (htmlLower.includes('squarespace')) hosting = 'Squarespace';
    else if (htmlLower.includes('wp-content') && cloudProvider) hosting = cloudProvider;
  }

  return { hosting, cloudProvider, cdn };
};

const auditSecurityHeadersAndCookies = (headers, $, isHTTPS) => {
  const securityHeaders = {
    strictTransportSecurity: Boolean(headers['strict-transport-security']),
    contentSecurityPolicy: Boolean(headers['content-security-policy']),
    xFrameOptions: Boolean(headers['x-frame-options']),
    xContentTypeOptions: Boolean(headers['x-content-type-options']),
    xXSSProtection: Boolean(headers['x-xss-protection']),
    referrerPolicy: Boolean(headers['referrer-policy']),
    permissionsPolicy: Boolean(headers['permissions-policy']),
    crossOriginOpenerPolicy: Boolean(headers['cross-origin-opener-policy'])
  };

  const exposedHeaders = [];
  if (headers['x-powered-by']) exposedHeaders.push(`X-Powered-By: ${headers['x-powered-by']}`);
  if (headers['server'] && /\d+\.\d+/.test(headers['server'])) exposedHeaders.push(`Server version exposed: ${headers['server']}`);

  const rawCookies = Array.isArray(headers['set-cookie'])
    ? headers['set-cookie']
    : headers['set-cookie']
      ? [headers['set-cookie']]
      : [];

  const cookieAudit = {
    total: rawCookies.length,
    secureCount: rawCookies.filter((c) => /;\s*secure/i.test(c)).length,
    httpOnlyCount: rawCookies.filter((c) => /;\s*httponly/i.test(c)).length,
    sameSiteCount: rawCookies.filter((c) => /;\s*samesite=/i.test(c)).length
  };

  let mixedContentCount = 0;
  if (isHTTPS) {
    $('img[src^="http://"], script[src^="http://"], link[href^="http://"], iframe[src^="http://"]').each(() => {
      mixedContentCount++;
    });
  }

  let insecureFormsCount = 0;
  $('form').each((_, el) => {
    const action = ($(el).attr('action') || '').trim().toLowerCase();
    if (action.startsWith('http://')) insecureFormsCount++;
  });

  return { securityHeaders, exposedHeaders, cookieAudit, mixedContentCount, insecureFormsCount };
};

const extractContactInfo = ($, htmlRaw) => {
  const emailSet = new Set();
  const phoneSet = new Set();

  // Prefer mailto: and tel: links first (highest accuracy)
  $('a[href^="mailto:"]').each((_, el) => {
    const email = ($(el).attr('href') || '').replace(/^mailto:/i, '').split('?')[0].trim().toLowerCase();
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) emailSet.add(email);
  });
  $('a[href^="tel:"]').each((_, el) => {
    const phone = ($(el).attr('href') || '').replace(/^tel:/i, '').trim();
    if (phone && phone.replace(/\D/g, '').length >= 7) phoneSet.add(phone);
  });

  // Supplement with regex on visible text, filtering fake/asset matches
  const bodyText = $('body').text();
  const emailMatches = bodyText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  for (const e of emailMatches) {
    const clean = e.toLowerCase();
    if (/\.(png|jpg|jpeg|gif|svg|webp|css|js)$/.test(clean)) continue;
    if (clean.includes('example.com') || clean.includes('sentry')) continue;
    emailSet.add(clean);
    if (emailSet.size >= 8) break;
  }

  const phoneMatches = bodyText.match(/(?:\+\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}/g) || [];
  for (const p of phoneMatches) {
    phoneSet.add(p.trim());
    if (phoneSet.size >= 5) break;
  }

  return { email: [...emailSet], phone: [...phoneSet] };
};

// ===============================
// SCORING & RECOMMENDATIONS ENGINE
// ===============================
const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

const scoreToGrade = (score) => {
  if (score >= 92) return 'A+';
  if (score >= 85) return 'A';
  if (score >= 75) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  return 'F';
};

const evaluateIssuesAndScores = (data) => {
  const issues = [];
  let seoScore = 100;
  let securityScore = 100;
  let performanceScore = 100;
  let accessibilityScore = 100;

  const push = (type, category, title, message, recommendation, impact = 'medium') => {
    issues.push({ type, category, title, message, recommendation, impact });
  };

  // --- SECURITY ---
  if (!data.security.isHTTPS || !data.security.hasSSL) {
    securityScore -= 35;
    push(
      'critical',
      'Security',
      'Missing or Invalid SSL/HTTPS',
      'The website is not served over a valid HTTPS connection.',
      'Install a free TLS/SSL certificate (e.g., Let\'s Encrypt or Cloudflare) and redirect all HTTP traffic to HTTPS.',
      'high'
    );
  } else if (data.security.sslDaysRemaining > 0 && data.security.sslDaysRemaining < 30) {
    securityScore -= 12;
    push(
      'warning',
      'Security',
      'SSL Certificate Expiring Soon',
      `SSL certificate expires in ${data.security.sslDaysRemaining} days.`,
      'Enable automatic SSL renewal through your hosting provider or Certbot to prevent downtime.',
      'high'
    );
  }

  const sh = data.security.securityHeaders;
  if (!sh.strictTransportSecurity) {
    securityScore -= 10;
    push(
      'warning',
      'Security',
      'Missing HSTS Header',
      'Strict-Transport-Security header is not set.',
      'Add `Strict-Transport-Security: max-age=31536000; includeSubDomains` to enforce HTTPS.',
      'medium'
    );
  }
  if (!sh.contentSecurityPolicy) {
    securityScore -= 12;
    push(
      'warning',
      'Security',
      'Missing Content-Security-Policy (CSP)',
      'No Content-Security-Policy header detected.',
      'Configure a CSP header restricting trusted script, style, and image sources to reduce XSS risk.',
      'high'
    );
  }
  if (!sh.xFrameOptions) {
    securityScore -= 8;
    push(
      'warning',
      'Security',
      'Missing X-Frame-Options',
      'Site may be vulnerable to clickjacking attacks.',
      'Add `X-Frame-Options: DENY` or `SAMEORIGIN` (or use CSP `frame-ancestors`).',
      'medium'
    );
  }
  if (!sh.xContentTypeOptions) {
    securityScore -= 6;
    push(
      'info',
      'Security',
      'Missing X-Content-Type-Options',
      'Browser MIME-sniffing protection is not enabled.',
      'Add `X-Content-Type-Options: nosniff` to HTTP responses.',
      'low'
    );
  }
  if (!sh.referrerPolicy) {
    securityScore -= 4;
    push(
      'info',
      'Security',
      'Missing Referrer-Policy',
      'Referrer-Policy header is not configured.',
      'Set `Referrer-Policy: strict-origin-when-cross-origin` to protect user privacy.',
      'low'
    );
  }
  if (data.security.exposedHeaders.length > 0) {
    securityScore -= 5;
    push(
      'info',
      'Security',
      'Server Technology Header Exposed',
      data.security.exposedHeaders.join('; '),
      'Disable `X-Powered-By` and suppress exact server version numbers in production.',
      'low'
    );
  }
  if (data.security.mixedContentCount > 0) {
    securityScore -= 15;
    push(
      'critical',
      'Security',
      'Mixed Content Detected',
      `${data.security.mixedContentCount} insecure HTTP resource(s) loaded on an HTTPS page.`,
      'Update all asset URLs (`img`, `script`, `link`, `iframe`) to use HTTPS.',
      'high'
    );
  }
  if (data.security.insecureFormsCount > 0) {
    securityScore -= 15;
    push(
      'critical',
      'Security',
      'Insecure Form Action',
      `${data.security.insecureFormsCount} form(s) submit data over unencrypted HTTP.`,
      'Change all form action URLs to HTTPS to protect submitted user data.',
      'high'
    );
  }
  if (data.security.unsafeTargetBlankCount > 0) {
    securityScore -= 4;
    push(
      'info',
      'Security',
      'External Links Missing noopener',
      `${data.security.unsafeTargetBlankCount} link(s) use target="_blank" without rel="noopener".`,
      'Add `rel="noopener noreferrer"` to external links opening in a new tab.',
      'low'
    );
  }

  // --- SEO ---
  const titleLen = (data.title || '').trim().length;
  if (titleLen === 0) {
    seoScore -= 20;
    push('critical', 'SEO', 'Missing Page Title', 'No `<title>` tag was found on the page.', 'Add a descriptive, keyword-rich title between 30 and 60 characters.', 'high');
  } else if (titleLen < 25 || titleLen > 65) {
    seoScore -= 8;
    push('warning', 'SEO', 'Title Length Suboptimal', `Page title is ${titleLen} characters (recommended: 30–60).`, 'Rewrite the `<title>` tag to fit cleanly in Google search results without truncation.', 'medium');
  }

  const descLen = (data.description || '').trim().length;
  if (descLen === 0) {
    seoScore -= 15;
    push('warning', 'SEO', 'Missing Meta Description', 'No meta description tag found.', 'Add a compelling `<meta name="description">` of 120–160 characters to improve CTR.', 'high');
  } else if (descLen < 70 || descLen > 170) {
    seoScore -= 6;
    push('info', 'SEO', 'Meta Description Length Suboptimal', `Meta description is ${descLen} characters (recommended: 120–160).`, 'Adjust description length so it is neither too vague nor truncated in SERPs.', 'low');
  }

  if (data.seo.headingAudit.h1Count === 0) {
    seoScore -= 12;
    push('warning', 'SEO', 'Missing H1 Heading', 'No `<h1>` heading was detected.', 'Add exactly one clear `<h1>` heading summarizing the page topic.', 'high');
  } else if (data.seo.headingAudit.h1Count > 1) {
    seoScore -= 5;
    push('info', 'SEO', 'Multiple H1 Headings', `Found ${data.seo.headingAudit.h1Count} H1 tags on the page.`, 'Use a single primary `<h1>` per page and use `<h2>`–`<h6>` for subsections.', 'low');
  }

  if (!data.seo.canonicalUrl) {
    seoScore -= 7;
    push('info', 'SEO', 'Missing Canonical URL', 'No `<link rel="canonical">` tag found.', 'Add a canonical link tag pointing to the preferred URL to prevent duplicate content issues.', 'medium');
  }
  if (!data.seo.hasRobotsTxt) {
    seoScore -= 6;
    push('info', 'SEO', 'robots.txt Not Found', 'Could not locate a valid `/robots.txt` file.', 'Create a `robots.txt` file at the site root specifying crawl rules and your sitemap URL.', 'low');
  }
  if (!data.seo.hasSitemap) {
    seoScore -= 6;
    push('info', 'SEO', 'XML Sitemap Not Found', 'Could not locate `/sitemap.xml`.', 'Generate and submit an XML sitemap to Google Search Console and reference it in `robots.txt`.', 'medium');
  }
  if (!data.seo.openGraph.title || !data.seo.openGraph.image) {
    seoScore -= 6;
    push('info', 'SEO', 'Incomplete Open Graph Tags', 'Missing `og:title` or `og:image` for social previews.', 'Add `og:title`, `og:description`, and a 1200×630 `og:image` for rich link sharing.', 'medium');
  }
  if (!data.seo.structuredData.present) {
    seoScore -= 5;
    push('info', 'SEO', 'No Structured Data (JSON-LD)', 'No Schema.org JSON-LD markup detected.', 'Add JSON-LD schema (Organization, Article, Product, FAQ) to qualify for rich search results.', 'medium');
  }
  if (!data.seo.isIndexable) {
    seoScore -= 20;
    push('warning', 'SEO', 'Page Marked Noindex', `Meta robots directive is "${data.seo.metaRobots}".`, 'Remove `noindex` if you want search engines to index this page.', 'high');
  }

  // --- PERFORMANCE ---
  if (data.responseTime > 2500) {
    performanceScore -= 25;
    push('critical', 'Performance', 'Slow Server Response Time', `Page responded in ${data.responseTime}ms.`, 'Use CDN caching, optimize database queries, or enable server-side page caching to reach <800ms.', 'high');
  } else if (data.responseTime > 1000) {
    performanceScore -= 12;
    push('warning', 'Performance', 'Moderate Response Time', `Page responded in ${data.responseTime}ms.`, 'Aim for under 800ms TTFB by adding edge caching or reducing backend latency.', 'medium');
  }
  if (!data.performance.isCompressed) {
    performanceScore -= 15;
    push('warning', 'Performance', 'Text Compression Disabled', 'HTML response is not compressed with Gzip or Brotli.', 'Enable Brotli (`br`) or Gzip compression on your web server or CDN.', 'high');
  }
  if (!data.performance.cacheEnabled) {
    performanceScore -= 10;
    push('info', 'Performance', 'Browser Caching Not Configured', 'No effective `Cache-Control` header detected.', 'Set `Cache-Control` headers for static assets and cacheable HTML responses.', 'medium');
  }
  if (data.performance.renderBlockingScripts > 3) {
    performanceScore -= 12;
    push('warning', 'Performance', 'Render-Blocking Scripts in Head', `${data.performance.renderBlockingScripts} script(s) in \`<head>\` block initial rendering.`, 'Add `defer` or `async` attributes to non-critical scripts.', 'medium');
  }
  if (data.performance.htmlSizeKB > 250) {
    performanceScore -= 10;
    push('warning', 'Performance', 'Large HTML Payload', `HTML document size is ${data.performance.htmlSizeKB} KB.`, 'Minify HTML, remove inline bloat, and split large pages into lazy-loaded chunks.', 'medium');
  }
  if (data.performance.domNodeCount > 1500) {
    performanceScore -= 8;
    push('info', 'Performance', 'High DOM Complexity', `Page contains ~${data.performance.domNodeCount} DOM elements.`, 'Simplify nested markup to improve rendering and scroll performance on mobile.', 'low');
  }

  // --- ACCESSIBILITY ---
  if (!data.seo.viewport) {
    accessibilityScore -= 25;
    push('critical', 'Accessibility', 'Missing Viewport Meta Tag', 'Page may not scale properly on mobile devices.', 'Add `<meta name="viewport" content="width=device-width, initial-scale=1">`.', 'high');
  }
  if (!data.seo.language) {
    accessibilityScore -= 12;
    push('warning', 'Accessibility', 'Missing HTML Language Attribute', 'The `<html>` tag does not specify a `lang` attribute.', 'Add `lang="en"` (or your page language) to help screen readers and search engines.', 'medium');
  }
  if (data.imageDetails.withoutAlt > 0) {
    const penalty = Math.min(30, data.imageDetails.withoutAlt * 4);
    accessibilityScore -= penalty;
    seoScore -= Math.min(8, Math.ceil(penalty / 4));
    push(
      'warning',
      'Accessibility',
      'Images Missing Alt Text',
      `${data.imageDetails.withoutAlt} of ${data.imageDetails.total} image(s) lack descriptive alt attributes.`,
      'Add concise `alt` text describing each meaningful image (or `alt=""` for decorative images).',
      'medium'
    );
  }

  seoScore = clamp(seoScore);
  securityScore = clamp(securityScore);
  performanceScore = clamp(performanceScore);
  accessibilityScore = clamp(accessibilityScore);

  const overall = clamp(
    seoScore * 0.32 + securityScore * 0.28 + performanceScore * 0.24 + accessibilityScore * 0.16
  );

  // Sort issues by severity: critical -> warning -> info
  const order = { critical: 0, warning: 1, info: 2 };
  issues.sort((a, b) => (order[a.type] ?? 3) - (order[b.type] ?? 3));

  return {
    scores: {
      overall,
      seo: seoScore,
      security: securityScore,
      performance: performanceScore,
      accessibility: accessibilityScore,
      grade: scoreToGrade(overall)
    },
    issues
  };
};

// ===============================
// MAIN: ANALYZE WEBSITE
// ===============================
const analyzeWebsite = async (req, res) => {
  const analysisStart = Date.now();
  try {
    const { url } = req.body || {};

    // Validate URL & protect against SSRF
    const validation = await validateTargetUrl(url);
    if (!validation.valid) {
      return res.status(400).json({ message: validation.error });
    }

    const { url: validUrl, urlObj, hostname, domain } = validation;
    const isHTTPS = urlObj.protocol === 'https:';

    // Fetch HTML + auxiliary checks in PARALLEL for maximum speed!
    const htmlStart = Date.now();
    const fetchHtmlWithFallback = async (targetUrl) => {
      try {
        return await axiosClient.get(targetUrl, { timeout: REQUEST_TIMEOUT, maxRedirects: 5 });
      } catch (err) {
        if (targetUrl.startsWith('https://') && !err.response) {
          const httpUrl = targetUrl.replace(/^https:\/\//i, 'http://');
          return await axiosClient.get(httpUrl, { timeout: REQUEST_TIMEOUT, maxRedirects: 5 });
        }
        throw err;
      }
    };

    const [response, domainInfo, dnsInfo, sslInfo, robotsResult, sitemapResult] = await Promise.all([
      fetchHtmlWithFallback(validUrl),
      getWhoisInfo(domain),
      getDNSInfo(hostname),
      getSSLInfo(hostname, isHTTPS),
      checkRobotsTxt(urlObj.origin),
      checkSitemap(urlObj.origin)
    ]);
    const responseTime = Date.now() - htmlStart;

    const finalUrl = response.request?.res?.responseUrl || validUrl;
    const finalIsHTTPS = finalUrl.startsWith('https://');
    const contentType = String(response.headers['content-type'] || '');
    const rawHtml = typeof response.data === 'string' ? response.data : JSON.stringify(response.data || '');
    const htmlSizeBytes = Buffer.byteLength(rawHtml, 'utf8');
    const htmlSizeKB = Number((htmlSizeBytes / 1024).toFixed(1));
    const htmlLower = rawHtml.toLowerCase();

    const $ = cheerio.load(rawHtml);

    // Core metadata
    const title = ($('title').first().text() || '').replace(/\s+/g, ' ').trim();
    const description = ($('meta[name="description"]').attr('content') || '').trim();
    const keywords = ($('meta[name="keywords"]').attr('content') || '').trim();
    const author = ($('meta[name="author"]').attr('content') || '').trim();
    const favicon = resolveUrl(
      $('link[rel="icon"]').attr('href') ||
      $('link[rel="shortcut icon"]').attr('href') ||
      $('link[rel="apple-touch-icon"]').attr('href') ||
      '',
      urlObj.origin
    );

    // Rich SEO extraction
    const canonicalUrl = $('link[rel="canonical"]').attr('href') || '';
    const canonicalMatches = canonicalUrl
      ? canonicalUrl.replace(/\/$/, '') === finalUrl.replace(/\/$/, '')
      : false;
    const metaRobots = ($('meta[name="robots"]').attr('content') || '').trim();
    const isIndexable = !/noindex/i.test(metaRobots);
    const viewport = ($('meta[name="viewport"]').attr('content') || '').trim();
    const language = ($('html').attr('lang') || '').trim();
    const charset =
      $('meta[charset]').attr('charset') ||
      (contentType.match(/charset=([^;\s]+)/i)?.[1] || '').trim();

    const hreflangs = [];
    $('link[rel="alternate"][hreflang]').each((_, el) => {
      if (hreflangs.length < 20) {
        hreflangs.push({
          lang: $(el).attr('hreflang'),
          href: $(el).attr('href')
        });
      }
    });

    const openGraph = {
      title: $('meta[property="og:title"]').attr('content') || '',
      description: $('meta[property="og:description"]').attr('content') || '',
      image: resolveUrl($('meta[property="og:image"]').attr('content') || '', urlObj.origin),
      type: $('meta[property="og:type"]').attr('content') || '',
      url: $('meta[property="og:url"]').attr('content') || '',
      siteName: $('meta[property="og:site_name"]').attr('content') || ''
    };

    const twitterCard = {
      card: $('meta[name="twitter:card"]').attr('content') || '',
      title: $('meta[name="twitter:title"]').attr('content') || '',
      description: $('meta[name="twitter:description"]').attr('content') || '',
      image: resolveUrl($('meta[name="twitter:image"]').attr('content') || '', urlObj.origin),
      site: $('meta[name="twitter:site"]').attr('content') || ''
    };

    const structuredData = extractStructuredData($);
    const { links, linkDetails, unsafeTargetBlankCount } = extractLinks($, urlObj, hostname);
    const { images, imageDetails } = extractAllImages($, urlObj, hostname);
    const { paragraphs, paragraphDetails, wordCount, readingTimeMinutes, topKeywords } = extractParagraphsAndContent($);
    const { external, details: externalDetails } = extractExternalResources($, hostname);

    // Headings & hierarchy audit
    const headings = {
      h1: [],
      h2: [],
      h3: [],
      h4Count: $('h4').length,
      h5Count: $('h5').length,
      h6Count: $('h6').length
    };
    const h1All = $('h1').length;
    const h2All = $('h2').length;
    const h3All = $('h3').length;
    ['h1', 'h2', 'h3'].forEach((tag) => {
      $(tag).each((_, el) => {
        if (headings[tag].length < 15) {
          const t = $(el).text().replace(/\s+/g, ' ').trim();
          if (t) headings[tag].push(t);
        }
      });
    });

    const headingAudit = {
      h1Count: h1All,
      h2Count: h2All,
      h3Count: h3All,
      hasSingleH1: h1All === 1,
      skippedLevels: h1All > 0 && h2All === 0 && h3All > 0
    };

    // Performance metrics
    const contentEncoding = String(response.headers['content-encoding'] || '').toLowerCase();
    const isCompressed = /gzip|br|deflate/.test(contentEncoding);
    const cacheControl = String(response.headers['cache-control'] || '');
    const cacheEnabled = Boolean(cacheControl) && !/no-store/i.test(cacheControl);
    const renderBlockingScripts = $('head script[src]:not([async]):not([defer]):not([type="module"])').length;
    const domNodeCount = $('*').length;
    const perfRating = responseTime < 800 ? 'fast' : responseTime < 2000 ? 'moderate' : 'slow';

    const performance = {
      rating: perfRating,
      htmlSizeBytes,
      htmlSizeKB,
      isCompressed,
      compressionType: contentEncoding || 'none',
      cacheEnabled,
      hasETag: Boolean(response.headers['etag']),
      renderBlockingScripts,
      inlineStyleCount: $('style').length,
      inlineScriptCount: $('script:not([src])').length,
      domNodeCount,
      resourceHints: {
        preconnect: $('link[rel="preconnect"]').length,
        preload: $('link[rel="preload"]').length,
        dnsPrefetch: $('link[rel="dns-prefetch"]').length
      }
    };

    // HTTP Headers snapshot (sanitized summary)
    const httpHeaders = {
      server: response.headers['server'] || '',
      contentType,
      contentLength: response.headers['content-length'] || String(htmlSizeBytes),
      connection: response.headers['connection'] || '',
      cacheControl,
      etag: response.headers['etag'] || '',
      vary: response.headers['vary'] || '',
      xPoweredBy: response.headers['x-powered-by'] || '',
      date: response.headers['date'] || '',
      contentEncoding,
      transferEncoding: response.headers['transfer-encoding'] || '',
      setCookie: Array.isArray(response.headers['set-cookie']) ? response.headers['set-cookie'].slice(0, 10) : [],
      allHeaders: response.headers
    };

    // Security & Hosting & Tech
    const secAudit = auditSecurityHeadersAndCookies(response.headers, $, finalIsHTTPS);
    const hostingInfo = detectHosting(response.headers, htmlLower);
    const technologies = detectTechnologies(htmlLower, response.headers);

    // Social Media Links
    const socialMedia = {
      facebook: $('a[href*="facebook.com"]').first().attr('href') || '',
      twitter: $('a[href*="twitter.com"], a[href*="x.com"]').first().attr('href') || '',
      instagram: $('a[href*="instagram.com"]').first().attr('href') || '',
      linkedin: $('a[href*="linkedin.com"]').first().attr('href') || '',
      youtube: $('a[href*="youtube.com"]').first().attr('href') || ''
    };

    const contactInfo = extractContactInfo($, rawHtml);

    const analysisData = {
      url: validUrl,
      finalUrl,
      title,
      description,
      keywords,
      author,
      favicon,
      links,
      images,
      imageDetails,
      paragraphs,
      paragraphDetails,
      externalResources: external,
      externalResourceDetails: externalDetails,
      headings,
      technologies,
      responseTime,
      statusCode: response.status,
      performance,
      httpHeaders,
      domainInfo: domainInfo || {},
      serverInfo: {
        ipAddress: dnsInfo.ipAddress || validation.ipAddresses?.[0] || '',
        allIPs: dnsInfo.allIPs?.length ? dnsInfo.allIPs : validation.ipAddresses || [],
        serverType: response.headers['server'] || 'Unknown',
        hosting: hostingInfo.hosting,
        cloudProvider: hostingInfo.cloudProvider,
        cdn: hostingInfo.cdn
      },
      security: {
        hasSSL: sslInfo.hasSSL,
        isHTTPS: finalIsHTTPS,
        sslIssuer: sslInfo.sslIssuer,
        sslValidFrom: sslInfo.sslValidFrom,
        sslValidTo: sslInfo.sslValidTo,
        sslDaysRemaining: sslInfo.sslDaysRemaining,
        securityHeaders: secAudit.securityHeaders,
        exposedHeaders: secAudit.exposedHeaders,
        cookieAudit: secAudit.cookieAudit,
        mixedContentCount: secAudit.mixedContentCount,
        insecureFormsCount: secAudit.insecureFormsCount,
        unsafeTargetBlankCount
      },
      seo: {
        hasRobotsTxt: robotsResult.hasRobotsTxt,
        robotsTxtInfo: robotsResult.robotsTxtInfo,
        hasSitemap: sitemapResult.hasSitemap,
        sitemapUrlCount: sitemapResult.sitemapUrlCount,
        canonicalUrl,
        canonicalMatches,
        metaRobots,
        isIndexable,
        viewport,
        language,
        charset,
        hreflangs,
        openGraph,
        twitterCard,
        structuredData,
        wordCount,
        readingTimeMinutes,
        topKeywords,
        linkDetails,
        headingAudit
      },
      socialMedia,
      contactInfo,
      analyzedBy: req.user._id,
      analysisDurationMs: Date.now() - analysisStart
    };

    const { scores, issues } = evaluateIssuesAndScores(analysisData);
    analysisData.scores = scores;
    analysisData.issues = issues;

    const analysis = await WebsiteAnalysis.create(analysisData);
    return res.status(201).json(analysis);
  } catch (error) {
    console.error('Analysis error:', error.message);
    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      return res.status(504).json({ message: 'The target website took too long to respond. Please try again.' });
    }
    if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      return res.status(502).json({ message: 'Could not connect to the target website.' });
    }
    if (error.response?.status) {
      return res.status(502).json({
        message: `Target website returned HTTP ${error.response.status}. It may block automated analyzers.`
      });
    }
    return res.status(500).json({
      message: `Failed to analyze website (${error.code || error.message || 'unknown error'}). Please verify the URL and try again.`
    });
  }
};

// ===============================
// CRUD & LISTING ROUTES
// ===============================
const getAnalyses = async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const skip = (page - 1) * limit;

    const analyses = await WebsiteAnalysis.find({ analyzedBy: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('url finalUrl title description favicon responseTime statusCode technologies scores security.hasSSL seo.hasRobotsTxt seo.hasSitemap issues createdAt')
      .lean();

    res.json(analyses);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch analyses' });
  }
};

const getAllAnalyses = async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 100));
    const analyses = await WebsiteAnalysis.find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('analyzedBy', 'name email')
      .lean();
    res.json(analyses);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch analyses' });
  }
};

const getAnalysisById = async (req, res) => {
  try {
    const analysis = await WebsiteAnalysis.findById(req.params.id)
      .populate('analyzedBy', 'name email');

    if (!analysis) {
      return res.status(404).json({ message: 'Analysis not found' });
    }

    // Strict ownership check (prevent IDOR)
    if (
      analysis.analyzedBy &&
      analysis.analyzedBy._id.toString() !== req.user._id.toString() &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ message: 'Not authorized to view this analysis' });
    }

    return res.json(analysis);
  } catch (error) {
    return res.status(400).json({ message: 'Invalid analysis ID' });
  }
};

const deleteAnalysis = async (req, res) => {
  try {
    const analysis = await WebsiteAnalysis.findById(req.params.id);
    if (!analysis) return res.status(404).json({ message: 'Analysis not found' });
    if (analysis.analyzedBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized to delete this analysis' });
    }

    await analysis.deleteOne();
    return res.json({ message: 'Analysis deleted successfully' });
  } catch (error) {
    return res.status(400).json({ message: 'Invalid analysis ID' });
  }
};

// ===============================
// SUMMARY & EXPORT ROUTES
// ===============================
const summarizeAnalyses = async (req, res) => {
  try {
    const filter = req.user.role === 'admin' && req.query.scope === 'all' ? {} : { analyzedBy: req.user._id };
    const analyses = await WebsiteAnalysis.find(filter).lean();

    if (!analyses.length) {
      return res.json({ totalWebsites: 0, averageOverallScore: 0, averageSeoScore: 0, averageSecurityScore: 0 });
    }

    const total = analyses.length;
    const avg = (fn) => Math.round(analyses.reduce((sum, a) => sum + (fn(a) || 0), 0) / total);

    const summary = {
      totalWebsites: total,
      averageOverallScore: avg((a) => a.scores?.overall),
      averageSeoScore: avg((a) => a.scores?.seo),
      averageSecurityScore: avg((a) => a.scores?.security),
      averagePerformanceScore: avg((a) => a.scores?.performance),
      totalImages: 0,
      hostingPlatforms: {},
      cloudProviders: {},
      cdnProviders: {}
    };

    analyses.forEach((site) => {
      summary.totalImages += site.imageDetails?.total || 0;
      const hosting = site.serverInfo?.hosting || 'Unknown';
      summary.hostingPlatforms[hosting] = (summary.hostingPlatforms[hosting] || 0) + 1;
      if (site.serverInfo?.cloudProvider) {
        summary.cloudProviders[site.serverInfo.cloudProvider] = (summary.cloudProviders[site.serverInfo.cloudProvider] || 0) + 1;
      }
      if (site.serverInfo?.cdn) {
        summary.cdnProviders[site.serverInfo.cdn] = (summary.cdnProviders[site.serverInfo.cdn] || 0) + 1;
      }
    });

    res.json(summary);
  } catch (error) {
    res.status(500).json({ message: 'Failed to summarize analyses' });
  }
};

const exportMyAnalysesCSV = async (req, res) => {
  try {
    const analyses = await WebsiteAnalysis.find({ analyzedBy: req.user._id }).sort({ createdAt: -1 }).lean();
    const rows = analyses.map((a) => ({
      url: a.url,
      title: a.title || '',
      overallScore: a.scores?.overall ?? '',
      seoScore: a.scores?.seo ?? '',
      securityScore: a.scores?.security ?? '',
      performanceScore: a.scores?.performance ?? '',
      responseTimeMs: a.responseTime ?? '',
      statusCode: a.statusCode ?? '',
      hasSSL: a.security?.hasSSL ? 'Yes' : 'No',
      hasRobotsTxt: a.seo?.hasRobotsTxt ? 'Yes' : 'No',
      hasSitemap: a.seo?.hasSitemap ? 'Yes' : 'No',
      technologies: (a.technologies || []).join(', '),
      hosting: a.serverInfo?.hosting || '',
      analyzedAt: a.createdAt ? new Date(a.createdAt).toISOString() : ''
    }));
    const parser = new Parser();
    const csv = rows.length ? parser.parse(rows) : 'url,title,overallScore\n';
    res.header('Content-Type', 'text/csv');
    res.attachment('webcheck_pro_analyses.csv');
    res.send(csv);
  } catch (error) {
    res.status(500).json({ message: 'Failed to export CSV' });
  }
};

const exportAnalysesCSV = async (req, res) => {
  try {
    const analyses = await WebsiteAnalysis.find({}).sort({ createdAt: -1 }).lean();
    const rows = analyses.map((a) => ({
      url: a.url,
      title: a.title || '',
      overallScore: a.scores?.overall ?? '',
      hosting: a.serverInfo?.hosting || '',
      cloudProvider: a.serverInfo?.cloudProvider || '',
      emails: (a.contactInfo?.email || []).join(', '),
      phones: (a.contactInfo?.phone || []).join(', ')
    }));
    const parser = new Parser();
    const csv = rows.length ? parser.parse(rows) : 'url,title,overallScore\n';
    res.header('Content-Type', 'text/csv');
    res.attachment('website_analyses.csv');
    res.send(csv);
  } catch (error) {
    res.status(500).json({ message: 'Failed to export CSV' });
  }
};

const exportAnalysisJSON = async (req, res) => {
  try {
    const analysis = await WebsiteAnalysis.findById(req.params.id).lean();
    if (!analysis) return res.status(404).json({ message: 'Analysis not found' });
    if (analysis.analyzedBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized to export this analysis' });
    }
    const safeHost = analysis.url.replace(/^https?:\/\//, '').replace(/[^a-zA-Z0-9.-]/g, '_').slice(0, 40);
    res.header('Content-Type', 'application/json');
    res.attachment(`webcheck_pro_${safeHost}.json`);
    res.send(JSON.stringify(analysis, null, 2));
  } catch (error) {
    res.status(400).json({ message: 'Invalid analysis ID' });
  }
};

module.exports = {
  analyzeWebsite,
  getAnalyses,
  getAllAnalyses,
  getAnalysisById,
  deleteAnalysis,
  summarizeAnalyses,
  exportMyAnalysesCSV,
  exportAnalysesCSV,
  exportAnalysisJSON
};
