const IP_CACHE_KEY = 'ttm_client_ip';

async function fetchIpFromEndpoint(url: string, timeoutMs: number): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    const ip = typeof data?.ip === 'string' ? data.ip.trim() : '';
    return ip || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getClientIP(forceFresh = false): Promise<string> {
  if (!forceFresh) {
    try {
      const cached = sessionStorage.getItem(IP_CACHE_KEY);
      if (cached) return cached;
    } catch {
      // Ignore sessionStorage errors
    }
  }

  const endpoints = [
    { url: 'https://api.ipify.org?format=json', timeout: 2500 },
    { url: 'https://api64.ipify.org?format=json', timeout: 2000 },
    { url: 'https://api.seeip.org/jsonip', timeout: 2000 },
  ];

  for (const ep of endpoints) {
    const ip = await fetchIpFromEndpoint(ep.url, ep.timeout);
    if (ip) {
      try {
        sessionStorage.setItem(IP_CACHE_KEY, ip);
      } catch {
        // Ignore sessionStorage errors
      }
      return ip;
    }
  }

  try {
    const cached = sessionStorage.getItem(IP_CACHE_KEY);
    if (cached) return cached;
  } catch {
    // Ignore
  }

  return 'Unknown';
}

export function getDeviceSummary(): string {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent || '';

  let os = 'Unknown OS';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return `${browser} on ${os}`;
}
