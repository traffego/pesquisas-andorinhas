import { supabase } from '../lib/supabase'
import type {
  ConfigWhatsAppSistema,
  CoexyTemplateParamMap,
  CoexyVariavelSource,
  Participante,
  ProvedorWhatsApp,
} from './db'
import type { EnvioResultado } from './zapi'

export interface CoexyChannel {
  id: string
  name: string
  status: 'pending' | 'active' | 'disconnected' | 'suspended'
  channel_type?: 'whatsapp'
  display_phone_number: string | null
  phone_number_id: string | null
  waba_id: string | null
  channel_token_expires_at?: string | null
  connect_url: string
  connected_at: string | null
  created_at: string
  verification?: {
    status: 'not_verified' | 'pending' | 'verified' | 'rejected' | 'failed'
    attempts: number
    max_attempts: number
    rejection_reasons: string[] | null
    verified_at: string | null
    url: string | null
  }
  payment?: {
    configured: boolean | null
    currency: string | null
  }
  coexistence?: {
    enabled: boolean
    contacts_sync_requested_at: string | null
    history_sync_requested_at: string | null
    sync_deadline: string | null
  } | null
}

export interface MetaTemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS' | string
  format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | string
  text?: string
  buttons?: Array<{
    type: string
    text: string
    url?: string
  }>
  example?: {
    body_text?: string[][]
    body_text_named_params?: Array<{ param_name: string; example: string }>
    header_text?: string[]
  }
}

export interface MetaTemplate {
  id?: string
  name: string
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED' | 'DISABLED' | string
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION' | string
  language: string
  components: MetaTemplateComponent[]
}

export interface CoexyTemplateVariavelInfo {
  index: number
  token: string
  parameterName?: string
  sugestaoSource: CoexyVariavelSource
}

async function invokeAdmin<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('coexy-admin', {
    body,
  })

  if (error) {
    let msg = error.message || 'Erro ao comunicar com a Edge Function coexy-admin.'
    try {
      const ctx = await (error as any).context?.json?.()
      if (ctx?.error) msg = ctx.error
    } catch {
      // ignora erro de parse
    }
    throw new Error(msg)
  }

  if (data?.error) {
    throw new Error(data.error)
  }

  return data as T
}

export class CoexyService {
  static isCanalPronto(config: ConfigWhatsAppSistema | null): boolean {
    if (!config) return false
    return Boolean(
      config.coexy_channel_token_configurado &&
        config.coexy_phone_number_id &&
        config.coexy_channel_status === 'active'
    )
  }

  static async getConfig(): Promise<ConfigWhatsAppSistema> {
    const res = await invokeAdmin<{ sucesso: boolean; config: ConfigWhatsAppSistema }>({
      action: 'get_config',
    })
    return res.config
  }

  static async setProvedorAtivo(provedor: ProvedorWhatsApp): Promise<ConfigWhatsAppSistema> {
    const res = await invokeAdmin<{ sucesso: boolean; config: ConfigWhatsAppSistema }>({
      action: 'set_provider',
      provedor_ativo: provedor,
    })
    return res.config
  }

  static async saveCredentials(payload: {
    apiKey?: string
    hmacSecret?: string
    channelToken?: string
    phoneNumberId?: string
    wabaId?: string
  }): Promise<{ config: ConfigWhatsAppSistema; channels?: CoexyChannel[] }> {
    return await invokeAdmin({
      action: 'save_credentials',
      ...payload,
    })
  }

  static async clearCredentials(): Promise<ConfigWhatsAppSistema> {
    const res = await invokeAdmin<{ sucesso: boolean; config: ConfigWhatsAppSistema }>({
      action: 'clear_credentials',
    })
    return res.config
  }

  static async listChannels(): Promise<CoexyChannel[]> {
    const res = await invokeAdmin<{ sucesso: boolean; channels: CoexyChannel[] }>({
      action: 'list_channels',
    })
    return res.channels || []
  }

  static async createChannel(
    name: string,
    tokenExpiresInDays?: 1 | 7 | 30 | 90 | null,
  ): Promise<{ channel: CoexyChannel; config: ConfigWhatsAppSistema }> {
    return await invokeAdmin({
      action: 'create_channel',
      name,
      tokenExpiresInDays,
    })
  }

  static async selectChannel(
    channelId: string,
  ): Promise<{ channel: CoexyChannel; config: ConfigWhatsAppSistema }> {
    return await invokeAdmin({
      action: 'select_channel',
      channelId,
    })
  }

  static async syncStatus(channelId?: string): Promise<{
    channel: CoexyChannel | null
    config: ConfigWhatsAppSistema
    webhook: any
  }> {
    return await invokeAdmin({
      action: 'sync_status',
      channelId,
    })
  }

  static async rotateToken(
    rotateConnectUrl = false,
    tokenExpiresInDays?: 1 | 7 | 30 | 90 | null,
  ): Promise<{ channel: CoexyChannel; config: ConfigWhatsAppSistema }> {
    return await invokeAdmin({
      action: 'rotate_token',
      rotateConnectUrl,
      tokenExpiresInDays,
    })
  }

  static async setupWebhook(recreate = false): Promise<{
    config: ConfigWhatsAppSistema
    webhookId?: string
  }> {
    return await invokeAdmin({
      action: 'setup_webhook',
      recreate,
    })
  }

  static async listTemplates(wabaId?: string): Promise<MetaTemplate[]> {
    const res = await invokeAdmin<{ sucesso: boolean; templates: MetaTemplate[] }>({
      action: 'list_templates',
      wabaId,
    })
    return res.templates || []
  }

  static async requestCoexistenceSync(
    syncType: 'smb_app_state_sync' | 'history' | 'both' = 'both',
  ): Promise<Record<string, unknown>> {
    const res = await invokeAdmin<{ sucesso: boolean; resultados: Record<string, unknown> }>({
      action: 'request_coexistence_sync',
      syncType,
    })
    return res.resultados
  }

  /**
   * Extrai variáveis {{1}}, {{2}} ou {{nome_variavel}} do corpo (BODY) de um template Meta
   */
  static extrairVariaveisBody(tpl: MetaTemplate): CoexyTemplateVariavelInfo[] {
    const bodyComp = tpl.components?.find(c => c.type === 'BODY')
    const texto = bodyComp?.text || ''
    const matches = Array.from(texto.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g))
    const vistos = new Set<string>()
    const vars: CoexyTemplateVariavelInfo[] = []

    const sugerirSource = (nomeToken: string, pos: number): CoexyVariavelSource => {
      const lower = nomeToken.toLowerCase()
      if (lower.includes('primeiro') || lower.includes('first')) return 'primeiro_nome'
      if (lower.includes('nome') || lower.includes('atleta') || lower.includes('cliente')) return 'nome'
      if (lower.includes('corrida') || lower.includes('evento') || lower.includes('projeto')) return 'corrida'
      if (lower.includes('link') || lower.includes('url')) return 'link'
      if (lower.includes('distancia') || lower.includes('prova')) return 'distancia'
      if (lower.includes('peito') || lower.includes('numero')) return 'peito'
      if (pos === 1) return 'primeiro_nome'
      if (pos === 2) return 'corrida'
      if (pos === 3) return 'link'
      return 'fixo'
    }

    matches.forEach(m => {
      const rawName = m[1]
      if (vistos.has(rawName)) return
      vistos.add(rawName)

      const isNumeric = /^\d+$/.test(rawName)
      const index = isNumeric ? parseInt(rawName, 10) : vars.length + 1
      vars.push({
        index,
        token: m[0],
        parameterName: isNumeric ? undefined : rawName,
        sugestaoSource: sugerirSource(rawName, index),
      })
    })

    return vars.sort((a, b) => a.index - b.index)
  }

  static resolverValorVariavel(
    source: CoexyVariavelSource,
    part: Participante,
    linkPesquisa: string,
    nomeCorrida: string,
    fixedValue?: string,
  ): string {
    const primeiroNome = (part.nome || 'Atleta').trim().split(' ')[0] || 'Atleta'
    let val = ''
    switch (source) {
      case 'primeiro_nome':
        val = primeiroNome
        break
      case 'nome':
        val = part.nome || 'Atleta'
        break
      case 'corrida':
        val = nomeCorrida || 'Corrida Atleta Para Sempre'
        break
      case 'link':
        val = linkPesquisa
        break
      case 'distancia':
        val = String(part.dados_extras?.distancia || '5KM')
        break
      case 'peito':
        val = String(part.dados_extras?.peito || part.dados_extras?.num || '-')
        break
      case 'fixo':
      default:
        val = fixedValue || '-'
        break
    }
    // Meta Cloud API rejeita texto vazio em parâmetros de template
    return val.trim() || '-'
  }

  static montarParametrosTemplate(
    tpl: MetaTemplate,
    paramsMap: CoexyTemplateParamMap[],
    part: Participante,
    linkPesquisa: string,
    nomeCorrida: string,
  ): Array<{ type: 'text'; text: string; parameter_name?: string }> {
    const vars = this.extrairVariaveisBody(tpl)
    return vars.map(v => {
      const mapeado = paramsMap.find(
        p => (v.parameterName ? p.parameterName === v.parameterName : p.index === v.index)
      )
      const source = mapeado?.source || v.sugestaoSource
      const text = this.resolverValorVariavel(
        source,
        part,
        linkPesquisa,
        nomeCorrida,
        mapeado?.fixedValue,
      )

      return {
        type: 'text',
        text,
        ...(v.parameterName ? { parameter_name: v.parameterName } : {}),
      }
    })
  }

  static renderizarPreviewTemplate(
    tpl: MetaTemplate,
    paramsMap: CoexyTemplateParamMap[],
    part: Participante,
    linkPesquisa: string,
    nomeCorrida: string,
  ): string {
    const header = tpl.components?.find(c => c.type === 'HEADER')
    const body = tpl.components?.find(c => c.type === 'BODY')
    const footer = tpl.components?.find(c => c.type === 'FOOTER')
    const buttons = tpl.components?.find(c => c.type === 'BUTTONS')

    let corpoTexto = body?.text || ''
    const vars = this.extrairVariaveisBody(tpl)

    vars.forEach(v => {
      const mapeado = paramsMap.find(
        p => (v.parameterName ? p.parameterName === v.parameterName : p.index === v.index)
      )
      const source = mapeado?.source || v.sugestaoSource
      const val = this.resolverValorVariavel(
        source,
        part,
        linkPesquisa,
        nomeCorrida,
        mapeado?.fixedValue,
      )
      const regex = new RegExp(`\\{\\{\\s*${v.parameterName || v.index}\\s*\\}\\}`, 'g')
      corpoTexto = corpoTexto.replace(regex, val)
    })

    const partes: string[] = []
    if (header?.format === 'TEXT' && header.text) {
      partes.push(`*${header.text}*`)
    } else if (header?.format && header.format !== 'TEXT') {
      partes.push(`[Cabeçalho: ${header.format}]`)
    }
    if (corpoTexto) partes.push(corpoTexto)
    if (footer?.text) partes.push(`_${footer.text}_`)
    if (buttons?.buttons && buttons.buttons.length > 0) {
      partes.push(
        buttons.buttons.map(b => `[Botão: ${b.text}]`).join('  '),
      )
    }

    return partes.join('\n\n')
  }

  /**
   * Envia mensagem via Edge Function coexy-dispatch (nunca expõe channel_token no browser)
   */
  static async enviarMensagem(params: {
    telefone: string
    modo: 'template' | 'text'
    participanteId?: string
    pesquisaId?: string
    objetoId?: string
    campanhaId?: string
    template?: {
      name: string
      language: string
      bodyParameters?: Array<{ type: 'text'; text: string; parameter_name?: string }>
    }
    textBody?: string
    idempotencyKey?: string
    registrarLog?: boolean
  }): Promise<EnvioResultado & { rateLimited?: boolean; retryAfter?: number; reconectarNecessario?: boolean }> {
    const { data, error } = await supabase.functions.invoke('coexy-dispatch', {
      body: params,
    })

    if (error) {
      let msg = error.message || 'Erro ao invocar coexy-dispatch'
      try {
        const ctx = await (error as any).context?.json?.()
        if (ctx?.erro || ctx?.error) msg = ctx.erro || ctx.error
      } catch {
        // ignora parse
      }
      return {
        sucesso: false,
        erro: msg,
      }
    }

    return data
  }
}
