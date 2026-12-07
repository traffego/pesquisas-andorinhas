import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const COEXY_META_PROXY_BASE = 'https://api.coexy.com.br/functions/v1/meta-proxy'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function formatarTelefoneDDI55(phone: string): string {
  const limpo = (phone || '').replace(/\D/g, '')
  if (!limpo) return ''
  return limpo.startsWith('55') ? limpo : `55${limpo}`
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ sucesso: false, erro: 'Não autorizado: token ausente.' }, 401)
    }

    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: authData, error: authErr } = await supabaseUser.auth.getUser()
    if (authErr || !authData?.user) {
      return jsonResponse({ sucesso: false, erro: 'Sessão administrativa expirada.' }, 401)
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    const [{ data: sysConfig }, { data: secrets }] = await Promise.all([
      supabaseAdmin.from('config_whatsapp_sistema').select('*').limit(1).maybeSingle(),
      supabaseAdmin.from('config_coexy_secrets').select('*').limit(1).maybeSingle(),
    ])

    // Trava estrita de exclusividade: se outra API estiver ativa, bloqueia o envio pelo Coexy
    if (!sysConfig || sysConfig.provedor_ativo !== 'coexy') {
      return jsonResponse({
        sucesso: false,
        erro: 'Envio bloqueado: a API ativa no sistema é Z-API. Para enviar via Meta Oficial (Coexy), ative-a na aba Geral em WhatsApp.',
      }, 403)
    }

    const channelToken = secrets?.channel_token || Deno.env.get('COEXY_CHANNEL_TOKEN') || ''
    const phoneNumberId = sysConfig.coexy_phone_number_id || ''

    if (!channelToken || !phoneNumberId) {
      return jsonResponse({
        sucesso: false,
        erro: 'Canal Coexy incompleto (falta channel_token ou phone_number_id). Conclua a configuração e conexão do número na aba Meta Oficial (Coexy).',
      }, 400)
    }

    if (sysConfig.coexy_channel_status && sysConfig.coexy_channel_status !== 'active') {
      return jsonResponse({
        sucesso: false,
        reconectarNecessario: true,
        connectUrl: sysConfig.coexy_connect_url,
        erro: `Canal Coexy está com status "${sysConfig.coexy_channel_status}". Reconecte pelo link de conexão antes de enviar.`,
      }, 403)
    }

    const body = await req.json().catch(() => ({}))
    const formattedPhone = formatarTelefoneDDI55(body?.telefone || '')

    if (formattedPhone.length < 12) {
      return jsonResponse({
        sucesso: false,
        erro: 'Número de telefone incompleto ou inválido.',
      }, 400)
    }

    const modo = body?.modo === 'text' ? 'text' : 'template'
    const metaPayload: Record<string, unknown> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: formattedPhone,
    }

    if (body?.idempotencyKey) {
      metaPayload.idempotency_key = String(body.idempotencyKey)
    }

    if (modo === 'text') {
      const texto = String(body?.textBody || '').trim()
      if (!texto) {
        return jsonResponse({ sucesso: false, erro: 'Corpo da mensagem de texto vazio.' }, 400)
      }
      metaPayload.type = 'text'
      metaPayload.text = {
        preview_url: true,
        body: texto,
      }
    } else {
      const tpl = body?.template
      if (!tpl?.name) {
        return jsonResponse({
          sucesso: false,
          erro: 'Selecione um Template aprovado pela Meta para disparos fora da janela de 24h.',
        }, 400)
      }

      const components: any[] = []
      if (Array.isArray(tpl.headerParameters) && tpl.headerParameters.length > 0) {
        components.push({
          type: 'header',
          parameters: tpl.headerParameters,
        })
      }
      if (Array.isArray(tpl.bodyParameters) && tpl.bodyParameters.length > 0) {
        components.push({
          type: 'body',
          parameters: tpl.bodyParameters,
        })
      }
      if (Array.isArray(tpl.buttonComponents) && tpl.buttonComponents.length > 0) {
        components.push(...tpl.buttonComponents)
      }

      metaPayload.type = 'template'
      metaPayload.template = {
        name: tpl.name,
        language: { code: tpl.language || 'pt_BR' },
        ...(components.length > 0 ? { components } : {}),
      }
    }

    const url = `${COEXY_META_PROXY_BASE}/${phoneNumberId}/messages`
    const metaRes = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${channelToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metaPayload),
    })

    const metaJson = await metaRes.json().catch(() => ({}))

    if (!metaRes.ok) {
      const metaCode = metaJson?.error?.code
      const coexyCode = metaJson?.code
      let erroMsg =
        metaJson?.coexy?.message ||
        metaJson?.error?.message ||
        metaJson?.error ||
        `Erro Meta/Coexy [HTTP ${metaRes.status}]`

      let reconectarNecessario = false
      let retryAfter: number | undefined

      if (metaRes.status === 429) {
        retryAfter = Number(metaRes.headers.get('Retry-After') || '10')
        erroMsg = `Limite temporário de envio (100/min). Aguarde ${retryAfter}s.`
      } else if (metaRes.status === 503 || coexyCode === 'CHANNEL_DISCONNECTED' || metaCode === 133010) {
        reconectarNecessario = true
        await supabaseAdmin
          .from('config_whatsapp_sistema')
          .update({
            coexy_channel_status: 'disconnected',
            coexy_updated_at: new Date().toISOString(),
          })
          .eq('id', sysConfig.id)
        erroMsg =
          'Conexão com o WhatsApp Business caiu (erro 503/133010). Não exclua o canal: reconecte usando o link de conexão.'
      } else if (metaCode === 131047) {
        erroMsg =
          'Erro Meta #131047: Contato fora da janela de 24h. Utilize um Template aprovado pela Meta para iniciar a conversa.'
      } else if (metaRes.status === 401 && coexyCode === 'token_expired') {
        erroMsg = 'Token do canal Coexy expirado. Gere novo token na aba Meta Oficial (Coexy).'
      }

      if (body?.registrarLog !== false && body?.participanteId && body?.objetoId) {
        await supabaseAdmin.from('disparo_whatsapp_log').insert({
          campanha_id: body.campanhaId || null,
          participante_id: body.participanteId,
          pesquisa_id: body.pesquisaId || null,
          objeto_id: body.objetoId,
          telefone: String(body.telefone).replace(/\D/g, ''),
          status: 'erro',
          provedor: 'coexy',
          canal_id: phoneNumberId,
          erro: erroMsg,
        })
      }

      return jsonResponse({
        sucesso: false,
        erro: erroMsg,
        metaCode,
        rateLimited: metaRes.status === 429,
        retryAfter,
        reconectarNecessario,
      }, metaRes.status >= 400 ? 200 : metaRes.status)
    }

    const wamid = metaJson?.messages?.[0]?.id || metaJson?.id || null

    if (body?.registrarLog !== false && body?.participanteId && body?.objetoId) {
      await supabaseAdmin.from('disparo_whatsapp_log').insert({
        campanha_id: body.campanhaId || null,
        participante_id: body.participanteId,
        pesquisa_id: body.pesquisaId || null,
        objeto_id: body.objetoId,
        telefone: String(body.telefone).replace(/\D/g, ''),
        status: 'enviado',
        provedor: 'coexy',
        message_id: wamid,
        canal_id: phoneNumberId,
      })
    }

    return jsonResponse({
      sucesso: true,
      messageId: wamid,
      provedor: 'coexy',
    })
  } catch (err: any) {
    console.error('Erro em coexy-dispatch:', err)
    return jsonResponse({
      sucesso: false,
      erro: err?.message || 'Falha interna ao despachar via Coexy.',
    }, 500)
  }
})
