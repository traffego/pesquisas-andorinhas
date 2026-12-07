/// <reference types="https://esm.sh/@supabase/functions-js/src/edge-runtime.d.ts" />
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

const encoder = new TextEncoder()

async function verifySignature(
  body: string,
  signatureHeader: string,
  secret: string,
): Promise<boolean> {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=') || !secret) return false

  const expectedHex = signatureHeader.slice(7)
  if (expectedHex.length === 0 || expectedHex.length % 2 !== 0) return false

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )

  const expectedBytes = new Uint8Array(expectedHex.length / 2)
  for (let i = 0; i < expectedHex.length; i += 2) {
    const byte = parseInt(expectedHex.slice(i, i + 2), 16)
    if (Number.isNaN(byte)) return false
    expectedBytes[i / 2] = byte
  }

  return crypto.subtle.verify('HMAC', key, expectedBytes, encoder.encode(body))
}

function readEvents(body: Record<string, unknown>): Array<{ field: string | null; value: Record<string, unknown> }> {
  // Suporta formato "meta" ({ object, entry: [{ changes: [{ field, value }] }] }) e legado "coexy" (value direto)
  if (!Array.isArray(body.entry)) {
    return [{ field: null, value: body }]
  }
  return body.entry.flatMap((e: any) =>
    Array.isArray(e?.changes)
      ? e.changes.map((c: any) => ({ field: c?.field ?? null, value: c?.value ?? {} }))
      : []
  )
}

function normalizePhoneDDI55(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '')
  if (!digits) return ''
  return digits.startsWith('55') ? digits : `55${digits}`
}

const STATUS_RANK: Record<string, number> = {
  erro: 0,
  enviado: 1,
  entregue: 2,
  lido: 3,
}

async function processStatusUpdate(st: Record<string, any>): Promise<void> {
  const wamid = st.id as string | undefined
  const metaStatus = st.status as string | undefined
  if (!wamid || !metaStatus) return

  let mappedStatus: 'enviado' | 'entregue' | 'lido' | 'erro' = 'enviado'
  if (metaStatus === 'sent') mappedStatus = 'enviado'
  else if (metaStatus === 'delivered') mappedStatus = 'entregue'
  else if (metaStatus === 'read') mappedStatus = 'lido'
  else if (metaStatus === 'failed') mappedStatus = 'erro'
  else return

  const eventTs = st.timestamp
    ? new Date(Number(st.timestamp) * 1000).toISOString()
    : new Date().toISOString()

  const { data: existingLog } = await supabase
    .from('disparo_whatsapp_log')
    .select('id, status, entregue_em, lido_em')
    .eq('message_id', wamid)
    .maybeSingle()

  if (!existingLog) return

  const currentRank = STATUS_RANK[existingLog.status] ?? 1
  const newRank = STATUS_RANK[mappedStatus] ?? 1

  const updatePayload: Record<string, unknown> = {}

  // Ordena pelo progresso real sem regredir (ex: se 'read' chegar antes de 'delivered' por retry)
  if (mappedStatus === 'erro') {
    if (currentRank <= 1) {
      updatePayload.status = 'erro'
    }
    const err0 = Array.isArray(st.errors) ? st.errors[0] : null
    if (err0) {
      updatePayload.erro = `[#${err0.code || 'META'}] ${err0.title || err0.message || 'Falha na entrega'}`
    }
  } else if (newRank > currentRank) {
    updatePayload.status = mappedStatus
    updatePayload.event_timestamp = eventTs
  }

  if ((mappedStatus === 'entregue' || mappedStatus === 'lido') && !existingLog.entregue_em) {
    updatePayload.entregue_em = eventTs
  }
  if (mappedStatus === 'lido' && !existingLog.lido_em) {
    updatePayload.lido_em = eventTs
  }

  if (st.pricing) {
    if (st.pricing.category) updatePayload.pricing_category = st.pricing.category
    if (st.pricing.billable !== undefined) updatePayload.billable = Boolean(st.pricing.billable)
    if (st.pricing.type) updatePayload.pricing_type = st.pricing.type
  }

  if (Object.keys(updatePayload).length > 0) {
    await supabase
      .from('disparo_whatsapp_log')
      .update(updatePayload)
      .eq('id', existingLog.id)
  }
}

async function processIncomingMessage(
  msg: Record<string, any>,
  value: Record<string, any>,
): Promise<void> {
  const fromRaw = String(msg.from || '')
  const phone = normalizePhoneDDI55(fromRaw)
  if (!phone) return

  const phoneNumberId = (value.metadata as any)?.phone_number_id ?? null
  const msgTimeMs = msg.timestamp ? Number(msg.timestamp) * 1000 : Date.now()
  const ultimaRecebidaIso = new Date(msgTimeMs).toISOString()
  const janelaAteIso = new Date(msgTimeMs + 24 * 60 * 60 * 1000).toISOString()

  const contacts = Array.isArray(value.contacts) ? value.contacts : []
  const nomePerfil = contacts[0]?.profile?.name ?? null

  await supabase.from('whatsapp_contatos_janela').upsert(
    {
      telefone: phone,
      phone_number_id: phoneNumberId,
      nome_perfil: nomePerfil,
      ultimo_wamid: msg.id || null,
      ultima_mensagem_recebida_em: ultimaRecebidaIso,
      janela_aberta_ate: janelaAteIso,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'telefone' },
  )
}

async function processCoexySystemEvent(value: Record<string, any>): Promise<void> {
  const { data: sysRow } = await supabase
    .from('config_whatsapp_sistema')
    .select('id, coexy_channel_id')
    .limit(1)
    .maybeSingle()

  if (!sysRow) return

  // Se houver um canal vinculado e o evento for de outro canal, ignora
  if (sysRow.coexy_channel_id && value.channel_id && value.channel_id !== sysRow.coexy_channel_id) {
    return
  }

  if (value.event === 'channel_status_update') {
    const patch: Record<string, unknown> = {
      coexy_channel_status: value.status || null,
      coexy_updated_at: new Date().toISOString(),
    }
    if (value.channel_id) patch.coexy_channel_id = value.channel_id
    if (value.phone_number_id) patch.coexy_phone_number_id = value.phone_number_id
    if (value.waba_id) patch.coexy_waba_id = value.waba_id
    if (value.display_phone_number) patch.coexy_display_phone_number = value.display_phone_number

    await supabase.from('config_whatsapp_sistema').update(patch).eq('id', sysRow.id)
    return
  }

  if (value.event === 'channel_health_update') {
    const patch: Record<string, unknown> = {
      coexy_health_state: value.health_state || null,
      coexy_quality_rating: value.quality_rating || null,
      coexy_messaging_limit_tier: value.messaging_limit_tier || null,
      coexy_updated_at: new Date().toISOString(),
    }
    if (value.phone_status === 'DISCONNECTED') {
      patch.coexy_channel_status = 'disconnected'
    }
    await supabase.from('config_whatsapp_sistema').update(patch).eq('id', sysRow.id)
  }
}

async function processWebhookEvent(
  body: Record<string, unknown>,
  webhookId: string | null,
): Promise<void> {
  // Idempotência por header webhook-id
  if (webhookId) {
    const { data: jaProcessado } = await supabase
      .from('coexy_webhook_entregas')
      .select('webhook_id')
      .eq('webhook_id', webhookId)
      .maybeSingle()

    if (jaProcessado) {
      return
    }
  }

  for (const { field, value } of readEvents(body)) {
    if (
      value.event === 'channel_status_update' ||
      value.event === 'channel_health_update' ||
      field === 'channel_status_update' ||
      field === 'channel_health_update'
    ) {
      await processCoexySystemEvent(value)
      continue
    }

    if (Array.isArray(value.messages)) {
      for (const msg of value.messages as Record<string, any>[]) {
        await processIncomingMessage(msg, value)
      }
    }

    if (Array.isArray(value.statuses)) {
      for (const st of value.statuses as Record<string, any>[]) {
        await processStatusUpdate(st)
      }
    }
  }

  if (webhookId) {
    await supabase
      .from('coexy_webhook_entregas')
      .upsert(
        {
          webhook_id: webhookId,
          evento: 'processed',
        },
        { onConflict: 'webhook_id', ignoreDuplicates: true },
      )
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'GET') {
    return new Response(
      JSON.stringify({ status: 'online', message: 'Coexy Webhook Endpoint Ativo' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  const rawBody = await req.text()
  const signature =
    req.headers.get('x-hub-signature-256') ??
    req.headers.get('x-coexy-signature') ??
    ''
  const webhookId = req.headers.get('webhook-id')

  const { data: secretRow } = await supabase
    .from('config_coexy_secrets')
    .select('hmac_secret')
    .limit(1)
    .maybeSingle()

  const secret = secretRow?.hmac_secret || Deno.env.get('COEXY_HMAC_SECRET') || ''
  if (!secret) {
    console.error('COEXY_HMAC_SECRET não configurado no servidor.')
    return new Response('Server Misconfigured', { status: 500 })
  }

  const valid = await verifySignature(rawBody, signature, secret)
  if (!valid) {
    console.warn('Assinatura HMAC Coexy inválida — requisição rejeitada.')
    return new Response('Unauthorized', { status: 401 })
  }

  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(rawBody) as Record<string, unknown>
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  // Responder 200 imediatamente (<10s exigidos pelo Coexy) e processar em background
  if (typeof EdgeRuntime !== 'undefined') {
    EdgeRuntime.waitUntil(processWebhookEvent(parsed, webhookId).catch(console.error))
  } else {
    processWebhookEvent(parsed, webhookId).catch(console.error)
  }

  return new Response('OK', { status: 200 })
})
