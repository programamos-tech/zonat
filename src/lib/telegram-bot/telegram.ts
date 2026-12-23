async function llamar(metodo: string, cuerpo: Record<string, unknown>) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) throw new Error('Falta TELEGRAM_BOT_TOKEN')
  const res = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  })
  if (!res.ok) {
    const detalle = await res.json().catch(() => null)
    throw new Error(`Telegram ${metodo}: ${detalle?.description || res.status}`)
  }
}

const LIMITE = 4000

export function enviarMensaje(chatId: number, texto: string, respondeA?: number) {
  return llamar('sendMessage', {
    chat_id: chatId,
    text: texto.length > LIMITE ? `${texto.slice(0, LIMITE)}…` : texto,
    ...(respondeA
      ? { reply_parameters: { message_id: respondeA, allow_sending_without_reply: true } }
      : {}),
  })
}

export function mostrarEscribiendo(chatId: number) {
  return llamar('sendChatAction', { chat_id: chatId, action: 'typing' })
}
