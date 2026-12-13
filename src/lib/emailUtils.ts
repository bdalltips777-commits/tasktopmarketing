const PROTECTED_NON_GMAIL_DOMAINS = new Set([
  'yahoo',
  'ymail',
  'outlook',
  'hotmail',
  'live',
  'msn',
  'icloud',
  'me',
  'mac',
  'proton',
  'protonmail',
  'pm',
  'aol',
  'zoho',
  'zohomail',
  'yandex',
  'mail',
  'gmx',
  'fastmail',
  'tutanota',
  'tuta',
  'edu',
  'gov',
]);

const EXPLICIT_GMAIL_NAME_TYPOS = new Set([
  'gmail',
  'gmai',
  'gmil',
  'gmal',
  'gmul',
  'gmol',
  'gml',
  'gmial',
  'gamil',
  'gaml',
  'gmaill',
  'gmmail',
  'ggmail',
  'gnail',
  'ghail',
  'gmsil',
  'gmzil',
  'gmwil',
  'gmaik',
  'gmaio',
  'gmaip',
  'gmaol',
  'gmali',
  'gimail',
  'gmeil',
  'hmail',
  'fmail',
  'bmail',
  'vmail',
  'tmail',
  'gmaail',
  'gmaiil',
  'gamail',
  'gimal',
  'gmaila',
  'gmails',
  'gnil',
  'gnal',
]);

const COMPLETED_TLD_REGEX =
  /^(com|cm|om|con|cpm|xom|vom|dom|cmo|ocm|cim|clm|c0m|comm|conm|coom|co\.com|com\.com|com\.bd|con\.bd|co\.bd)$/i;

const ALL_TLD_REGEX =
  /^(com|co|c|cm|om|con|cpm|xom|vom|dom|cmo|ocm|cim|clm|c0m|comm|conm|coom|co\.com|com\.com|com\.bd|con\.bd|co\.bd)$/i;

const MISSING_AT_SUFFIX_REGEX =
  /^(.+?)\.?(g(?:mail|mil|mal|mul|mol|ml|mai|mial|amil|aml|maill|mmail|nail|hail|msil|mzil|mwil|maik|maio|maip)|hmail|fmail|bmail)\.?(com|co|cm|om|con|cpm|xom|vom|dom|cmo|ocm|comm|co\.com|com\.bd)$/i;

/**
 * Computes Damerau-Levenshtein edit distance (treats adjacent swaps like gmial/gamil as distance 1).
 */
function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }

  return dp[m][n];
}

function isGmailLikeName(name: string): boolean {
  const clean = name.toLowerCase();
  if (!clean || PROTECTED_NON_GMAIL_DOMAINS.has(clean)) return false;
  if (EXPLICIT_GMAIL_NAME_TYPOS.has(clean)) return true;

  // Catch nearly any other typo of "gmail" (e.g. gmaul, gmaol, ggmal, gmial, etc.)
  if (clean.length >= 3 && clean.length <= 7) {
    const dist = damerauLevenshtein(clean, 'gmail');
    if (dist <= 1) return true;
    if (dist === 2 && (clean.startsWith('g') || clean.endsWith('mail'))) return true;
  }

  return false;
}

function parseDomainParts(domainRaw: string): { name: string; tld: string } | null {
  const collapsed = domainRaw.toLowerCase().replace(/\.{2,}/g, '.').replace(/^\.+|\.+$/g, '');
  if (!collapsed) return null;

  const dotIdx = collapsed.indexOf('.');
  if (dotIdx !== -1) {
    return {
      name: collapsed.slice(0, dotIdx),
      tld: collapsed.slice(dotIdx + 1),
    };
  }

  // Handle missing dot before "com" / "co" / "con" etc. (e.g. "gmailcom", "gamilcom")
  const noDotMatch = collapsed.match(/^([a-z]+?)(com|con|cmo|comm|co)$/i);
  if (noDotMatch) {
    return {
      name: noDotMatch[1],
      tld: noDotMatch[2],
    };
  }

  return { name: collapsed, tld: '' };
}

/**
 * Fixes unambiguous completed Gmail domain typos live while typing,
 * without interfering when the user is midway through typing "@gmail.com" (e.g. "@gmail.co").
 */
export function fixCompletedGmailTypo(raw: string): string {
  if (!raw) return raw;
  const cleaned = raw.replace(/\s+/g, '');
  if (!cleaned.includes('@')) return cleaned;

  const atIndex = cleaned.lastIndexOf('@');
  const localPart = cleaned.slice(0, atIndex);
  const rawDomain = cleaned.slice(atIndex + 1);
  if (!localPart || !rawDomain) return cleaned;

  // Collapse accidental double dots like @gmail..com immediately
  const normalizedDots = rawDomain.replace(/\.{2,}/g, '.');
  const parts = parseDomainParts(normalizedDots);
  if (!parts) return `${localPart}@${normalizedDots}`;

  if (parts.tld && isGmailLikeName(parts.name) && COMPLETED_TLD_REGEX.test(parts.tld)) {
    return `${localPart}@gmail.com`;
  }

  // Also preserve uppercase @GMAIL.COM -> @gmail.com immediately
  if (parts.name === 'gmail' && parts.tld === 'com') {
    return `${localPart}@gmail.com`;
  }

  return `${localPart}@${normalizedDots}`;
}

/**
 * Full normalization run on blur and before submit:
 * Fixes all common Gmail domain typos including @gmail.co, @gmai.co, @gmailcom,
 * missing @ (e.g. usergmail.com), spaces (@ gmail.com, @gmail. com),
 * double dots (@gmail..com), first-letter typos (@hmail, @fmail, @bmail),
 * TLD typos (.cm, .om, .con, .cpm, .xom, .vom, .dom, .co.com, .com.bd), and uppercase.
 */
export function normalizeGmailAddress(raw: string): string {
  if (!raw) return '';
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return '';

  // Handle missing '@' (e.g. "johngmail.com" or "john gmail.com")
  if (!cleaned.includes('@')) {
    const missingAtMatch = cleaned.match(MISSING_AT_SUFFIX_REGEX);
    if (missingAtMatch && missingAtMatch[1]) {
      return `${missingAtMatch[1]}@gmail.com`;
    }
    return cleaned;
  }

  const atIndex = cleaned.lastIndexOf('@');
  const localPart = cleaned.slice(0, atIndex).replace(/\.+$/, '');
  const rawDomain = cleaned.slice(atIndex + 1);
  if (!localPart) return cleaned;

  const parts = parseDomainParts(rawDomain);
  if (!parts) return cleaned;

  if (isGmailLikeName(parts.name)) {
    if (!parts.tld || ALL_TLD_REGEX.test(parts.tld)) {
      return `${localPart}@gmail.com`;
    }
  }

  return `${localPart}@${rawDomain.toLowerCase().replace(/\.{2,}/g, '.').replace(/\.+$/, '')}`;
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
