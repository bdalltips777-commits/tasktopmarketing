export const sendTelegramMessage = async (text: string) => {
  const botToken = '8986623311:AAEtFicwrHAIZTu1UVXibZ6GnTXXFQaNQQM';
  const chatId = '7526226876';
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

  try {
    await fetch(url, {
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
  } catch (error) {
    console.error('Failed to send Telegram message:', error);
  }
};
