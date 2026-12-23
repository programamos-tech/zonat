# Bot de Telegram (solo consultas)

`POST /api/telegram/webhook` recibe los mensajes, Claude elige una consulta y Supabase responde. No escribe en la base.

## Ponerlo en marcha

1. Correr `supabase/migrations/20261223120000_bot_telegram_consultas.sql` en Supabase.
2. Agregar estas variables en Vercel (nunca en el repositorio, que es público):

| Variable | Qué es |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Token que da BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | Texto largo al azar, solo letras y números |
| `ANTHROPIC_API_KEY` | Clave de Claude Console |
| `TELEGRAM_USUARIOS` | `{"123456789":{"nombre":"Laura","tienda":"Corozal"}}`. Tienda vacía = todas |
| `ANTHROPIC_MODEL` | Opcional. Por defecto `claude-haiku-5-5` |

`SUPABASE_SERVICE_ROLE_KEY` ya la usa el proyecto y es obligatoria aquí.

3. Desplegar y registrar el webhook una vez:

```bash
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
  -d "url=https://TU-DOMINIO/api/telegram/webhook" \
  -d "secret_token=$TELEGRAM_WEBHOOK_SECRET" \
  -d 'allowed_updates=["message"]'
```

Quien escriba sin estar autorizado recibe su número de usuario para agregarlo a `TELEGRAM_USUARIOS`.
La tienda de cada persona es la que se consulta por defecto; no le impide ver las otras.
