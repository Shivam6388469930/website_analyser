const { URL } = require('url');
const dns = require('dns').promises;
const net = require('net');

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.goog',
  'kubernetes.default.svc'
]);

const isPrivateIPv4 = (ip) => {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
};

const isPrivateIPv6 = (ip) => {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::' || normalized === '0:0:0:0:0:0:0:1') {
    return true;
  }
  // IPv4-mapped IPv6 address (e.g. ::ffff:127.0.0.1)
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) return isPrivateIPv4(mapped);
  }
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (normalized.startsWith('fe80') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // link-local fe80::/10
  }
  if (normalized.startsWith('ff')) return true; // multicast
  return false;
};

const isPrivateIP = (ip) => {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip);
  if (net.isIPv6(ip)) return isPrivateIPv6(ip);
  return true;
};

/**
 * Validates and normalizes an external URL while guarding against SSRF attacks.
 */
const validateTargetUrl = async (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, error: 'Please provide a valid URL string.' };
  }

  let candidate = rawUrl.trim();
  if (!candidate) {
    return { valid: false, error: 'URL cannot be empty.' };
  }
  if (candidate.length > 2048) {
    return { valid: false, error: 'URL is too long (maximum 2048 characters).' };
  }

  // Only allow http/https; prepend https:// if no scheme is given
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let urlObj;
  try {
    urlObj = new URL(candidate);
  } catch {
    return { valid: false, error: 'Invalid URL format. Example: https://example.com' };
  }

  if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTP and HTTPS protocols are supported.' };
  }

  if (urlObj.username || urlObj.password) {
    return { valid: false, error: 'URLs with embedded credentials are not allowed.' };
  }

  const hostname = urlObj.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname || !hostname.includes('.')) {
    return { valid: false, error: 'Please enter a valid public domain name.' };
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return { valid: false, error: 'Local and internal hostnames cannot be analyzed.' };
  }

  // Block raw private/reserved IP literals
  if (net.isIP(hostname) && isPrivateIP(hostname)) {
    return { valid: false, error: 'Private or reserved IP addresses cannot be analyzed.' };
  }

  // Resolve DNS and verify all resulting IPs are public
  let ipAddresses = [];
  try {
    const records = await Promise.race([
      dns.lookup(hostname, { all: true, verbatim: true }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('DNS timeout')), 4000))
    ]);
    ipAddresses = records.map((r) => r.address);
    if (ipAddresses.some(isPrivateIP)) {
      return { valid: false, error: 'Target resolves to a private or restricted IP address.' };
    }
  } catch (err) {
    if (err.message === 'DNS timeout') {
      return { valid: false, error: 'DNS resolution timed out for this domain.' };
    }
    return { valid: false, error: 'Could not resolve domain name. Please check the URL and try again.' };
  }

  return {
    valid: true,
    url: urlObj.toString(),
    urlObj,
    hostname,
    domain: hostname.replace(/^www\./, ''),
    ipAddresses
  };
};

module.exports = {
  validateTargetUrl,
  isPrivateIP
};
