import { after, NextRequest, NextResponse } from 'next/server'
import { responder } from '@/lib/telegram-bot/asistente'
import { buscarPersona, secretoValido } from '@/lib/telegram-bot/config'
import { enviarMensaje, mostrarEscribiendo } from '@/lib/telegram-bot/telegram'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Mensaje = {
  message_id: number
  from?: { id: number; is_bot: boolean }
  chat: { id: number; type: string }
  text?: string
  voice?: unknown
  audio?: unknown
  reply_to_message?: { from?: { is_bot: boolean }; text?: string }
}

async function atender(m: Mensaje) {
  if (!m.from || m.from.is_bot) return
  const chat = m.chat.id
  const persona = buscarPersona(m.from.id)

  if (!persona) {
    // En privado le damos su número para que lo autoricen. En grupos, silencio.
    if (m.chat.type === 'private') {
      await enviarMensaje(
        chat,
        `Todavía no tienes acceso. Pásale este número a tu administrador: ${m.from.id}`
      )
    }
    return
  }

  if (m.voice || m.audio) {
    await enviarMensaje(
      chat,
      'Por ahora solo leo texto. Puedes usar el micrófono del teclado para dictarme.',
      m.message_id
    )
    return
  }

  const texto = (m.text || '').replace(/@\w+/g, '').trim().slice(0, 1000)
  if (!texto) return
  if (texto.startsWith('/start')) {
    await enviarMensaje(
      chat,
      `Hola${persona.nombre ? `, ${persona.nombre}` : ''}. Pregúntame cuánto se ha vendido hoy, qué está bajito, qué se vendió más o dónde está un producto.`
    )
    return
  }

  try {
    await mostrarEscribiendo(chat).catch(() => {})
    const anterior = m.reply_to_message?.from?.is_bot
      ? m.reply_to_message.text?.slice(0, 1500)
      : undefined
    await enviarMensaje(chat, await responder(texto, persona, anterior), m.message_id)
  } catch (error) {
    console.error('[telegram-bot]', error instanceof Error ? error.message : 'error')
    await enviarMensaje(chat, 'Tuve un problema para responder. Intenta de nuevo en un momento.')
  }
}

export async function POST(request: NextRequest) {
  if (!secretoValido(request.headers.get('x-telegram-bot-api-secret-token'))) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const update = await request.json().catch(() => null)
  const mensaje = update?.message as Mensaje | undefined

  // Se contesta de una vez: si Telegram espera mucho, reenvía el mismo mensaje.
  if (mensaje?.chat) {
    after(() =>
      atender(mensaje).catch((error) =>
        console.error('[telegram-bot]', error instanceof Error ? error.message : 'error')
      )
    )
  }
  return NextResponse.json({ ok: true })
}
