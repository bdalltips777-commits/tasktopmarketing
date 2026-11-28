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
  const botToken = '8986623311:AAEtFicwrHAIZTu1UVXibZ6GnTXXFQaNQQM';
  const chatId = '7526226876';
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        parse_mode: 'HTML',
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('Telegram API error:', res.status, errText);
    }
  } catch (error) {
    console.error('Failed to send Telegram message:', error);
  }
};
