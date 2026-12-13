export const escapeTelegramHtml = (value: unknown): string => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
};

export const formatBdTime = (date: Date = new Date()): string => {
  try {
    return date.toLocaleString('en-US', {
      timeZone: 'Asia/Dhaka',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return date.toLocaleString('en-US');
  }
};

export const sendTelegramMessage = async (text: string) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }

  const botToken = '8986623311:AAEtFicwrHAIZTu1UVXibZ6GnTXXFQaNQQM';
  const chatId = '7526226876';
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

  const params = new URLSearchParams({
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
  });

  try {
    const res = await fetch(url, {
      method: 'POST',
      body: params,
      keepalive: true,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.warn('Telegram notification warning:', res.status, errText);
    }
  } catch {
    // Fallback for restricted CORS/iframe contexts; silently ignore if network blocks Telegram
    try {
      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        body: params,
        keepalive: true,
      });
    } catch {
      // Best-effort notification: ignore network/ISP blocks without disrupting user flow
    }
  }
};
