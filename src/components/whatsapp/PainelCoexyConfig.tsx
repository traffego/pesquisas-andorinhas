import React, { useState } from 'react'
import { CoexyService, type CoexyChannel, type MetaTemplate } from '../../services/coexy'
import type { ConfigWhatsAppSistema } from '../../services/db'
import {
  ShieldCheck,
  Key,
  Save,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Link2,
  Smartphone,
  Lock,
  Plus,
  CheckCheck,
  RotateCcw,
  Trash2,
  FileText,
  Sparkles,
  CreditCard,
  Activity,
} from 'lucide-react'

interface PainelCoexyConfigProps {
  configSistema: ConfigWhatsAppSistema | null
  supabaseUrl: string
  migrationPendente: boolean
  onConfigAtualizada: (cfg: ConfigWhatsAppSistema) => void
  onIrParaGeral: () => void
  onAtivarCoexy: () => Promise<void>
}

export const PainelCoexyConfig: React.FC<PainelCoexyConfigProps> = ({
  configSistema,
  supabaseUrl,
  migrationPendente,
  onConfigAtualizada,
  onIrParaGeral,
  onAtivarCoexy,
}) => {
  const estaAtiva = configSistema?.provedor_ativo === 'coexy'

  // Formulário de Credenciais (enviadas somente para Edge Function -> nunca retornam ao browser)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [mostrarAvancado, setMostrarAvancado] = useState(false)
  const [channelTokenInput, setChannelTokenInput] = useState('')
  const [hmacSecretInput, setHmacSecretInput] = useState('')
  const [phoneNumberIdInput, setPhoneNumberIdInput] = useState('')
  const [wabaIdInput, setWabaIdInput] = useState('')
  const [salvandoCreds, setSalvandoCreds] = useState(false)
  const [confirmandoLimpeza, setConfirmandoLimpeza] = useState(false)

  // Canais
  const [canais, setCanais] = useState<CoexyChannel[]>([])
  const [carregandoCanais, setCarregandoCanais] = useState(false)
  const [novoCanalNome, setNovoCanalNome] = useState('')
  const [criandoCanal, setCriandoCanal] = useState(false)
  const [sincronizando, setSincronizando] = useState(false)
  const [rotacionando, setRotacionando] = useState(false)
  const [syncCoexLoading, setSyncCoexLoading] = useState(false)

  // Webhook
  const [configurandoWebhook, setConfigurandoWebhook] = useState(false)
  const [copiadoConnectUrl, setCopiadoConnectUrl] = useState(false)

  // Templates Meta
  const [templatesMeta, setTemplatesMeta] = useState<MetaTemplate[]>([])
  const [carregandoTemplates, setCarregandoTemplates] = useState(false)

  // Feedbacks UI (sem alert)
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; msg: string } | null>(null)

  const webhookUrl = `${supabaseUrl}/functions/v1/coexy-webhook`

  const handleSalvarCredenciais = async (e: React.FormEvent) => {
    e.preventDefault()
    if (
      !apiKeyInput.trim() &&
      !channelTokenInput.trim() &&
      !hmacSecretInput.trim() &&
      !phoneNumberIdInput.trim() &&
      !wabaIdInput.trim()
    ) {
      setFeedback({ tipo: 'erro', msg: 'Preencha ao menos a COEXY_API_KEY ou um campo para salvar.' })
      return
    }

    setSalvandoCreds(true)
    setFeedback(null)
    try {
      const res = await CoexyService.saveCredentials({
        apiKey: apiKeyInput.trim() || undefined,
        channelToken: channelTokenInput.trim() || undefined,
        hmacSecret: hmacSecretInput.trim() || undefined,
        phoneNumberId: phoneNumberIdInput.trim() || undefined,
        wabaId: wabaIdInput.trim() || undefined,
      })

      onConfigAtualizada(res.config)
      if (res.channels && res.channels.length > 0) {
        setCanais(res.channels)
      }

      // Limpa inputs sensíveis da memória do formulário após salvar no cofre do servidor
      setApiKeyInput('')
      setChannelTokenInput('')
      setHmacSecretInput('')
      setPhoneNumberIdInput('')
      setWabaIdInput('')

      setFeedback({
        tipo: 'ok',
        msg: res.channels?.length
          ? `Credenciais validadas e armazenadas com segurança no servidor! ${res.channels.length} canal(is) encontrado(s) na Coexy.`
          : 'Credenciais salvas com segurança no servidor (cofre Edge Function).',
      })
    } catch (err: any) {
      setFeedback({ tipo: 'erro', msg: err?.message || 'Erro ao salvar credenciais Coexy.' })
    } finally {
      setSalvandoCreds(false)
    }
  }

  const handleLimparCredenciais = async () => {
    setSalvandoCreds(true)
    setFeedback(null)
    try {
      const cfg = await CoexyService.clearCredentials()
      onConfigAtualizada(cfg)
      setCanais([])
      setTemplatesMeta([])
      setConfirmandoLimpeza(false)
      setFeedback({ tipo: 'ok', msg: 'Credenciais e vínculos locais do Coexy limpos.' })
    } catch (err: any) {
      setFeedback({ tipo: 'erro', msg: err?.message || 'Erro ao limpar credenciais.' })
    } finally {
      setSalvandoCreds(false)
    }
  }

  const handleListarCanais = async () => {
    setCarregandoCanais(true)
    setFeedback(null)
    try {
      const lista = await CoexyService.listChannels()
      setCanais(lista)
      if (lista.length === 0) {
        setFeedback({ tipo: 'ok', msg: 'Nenhum canal criado ainda na sua conta Coexy. Crie um abaixo.' })
      }
    } catch (err: any) {
      setFeedback({ tipo: 'erro', msg: err?.message || 'Erro ao buscar canais Coexy.' })
    } finally {
      setCarregandoCanais(false)
    }
  }

  const handleCriarCanal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!novoCanalNome.trim()) return
    setCriandoCanal(true)
    setFeedback(null)
    try {
      const res = await CoexyService.createChannel(novoCanalNome.trim(), null)
      onConfigAtualizada(res.config)
      setCanais(prev => [res.channel, ...prev])
      setNovoCanalNome('')
      setFeedback({
        tipo: 'ok',
        msg: `Canal "${res.channel.name}" criado! Acesse o Link de Conexão abaixo para vincular o número WhatsApp Business.`,
      })
    } catch (err: any) {
      setFeedback({ tipo: 'erro', msg: err?.message || 'Erro ao criar canal no Coexy.' })
    } finally {
      setCriandoCanal(false)
    }
  }

  const handleSelecionarCanal = async (channelId: string) => {
    setCarregandoCanais(true)
    setFeedback(null)
    try {
      const res = await CoexyService.selectChannel(channelId)
      onConfigAtualizada(res.config)
      setFeedback({
        tipo: 'ok',
        msg: `Canal "${res.channel.name}" vinculado e token armazenado no servidor com segurança.`,
      })
    } catch (err: any) {
      setFeedback({ tipo: 'erro', msg: err?.message || 'Erro ao vincular canal.' })
    } finally {
      setCarregandoCanais(false)
    }
  }

  const handleSincronizarStatus = async () => {
    setSincronizando(true)
    setFeedback(null)
    try {
      const res = await CoexyService.syncStatus()
      onConfigAtualizada(res.config)
      setFeedback({
        tipo: 'ok',
        msg: 'Status do canal, verificação Meta, pagamento e webhook sincronizados.',
      })
    } catch (err: any) {
      setFeedback({ tipo: 'erro', msg: err?.message || 'Erro ao sincronizar status.' })
    } finally {
      setSincronizando(false)
    }
  }

  const handleRotacionarToken = async () => {
    setRotacionando(true)
    setFeedback(null)
    try {
      const res = await CoexyService.rotateToken(false, null)
      onConfigAtualizada(res.config)
      setFeedback({
        tipo: 'ok',
        msg: 'Novo channel_token gerado e atualizado automaticamente no cofre do servidor.',
      })
    } catch (err: any) {
      setFeedback({ tipo: 'erro', msg: err?.message || 'Erro ao rotacionar token do canal.' })
    } finally {
      setRotacionando(false)
    }
  }

  const handleAtivarWebhook = async (recreate = false) => {
    setConfigurandoWebhook(true)
    setFeedback(null)
    try {
      const res = await CoexyService.setupWebhook(recreate)
      onConfigAtualizada(res.config)
      setFeedback({
        tipo: 'ok',
        msg: 'Webhook Coexy ativado (formato Meta) e COEXY_HMAC_SECRET gravado com segurança no servidor!',
      })
    } catch (err: any) {
      setFeedback({ tipo: 'erro', msg: err?.message || 'Erro ao configurar webhook no Coexy.' })
    } finally {
      setConfigurandoWebhook(false)
    }
  }

  const handleSincronizarTemplates = async () => {
    setCarregandoTemplates(true)
    setFeedback(null)
    try {
      const lista = await CoexyService.listTemplates()
      setTemplatesMeta(lista)
      setFeedback({
        tipo: 'ok',
        msg: `${lista.length} template(s) carregado(s) da conta Meta (WABA).`,
      })
    } catch (err: any) {
      setFeedback({ tipo: 'erro', msg: err?.message || 'Erro ao listar templates da Meta.' })
    } finally {
      setCarregandoTemplates(false)
    }
  }

  const handleSolicitarSyncCoexistencia = async () => {
    setSyncCoexLoading(true)
    setFeedback(null)
    try {
      await CoexyService.requestCoexistenceSync('both')
      await handleSincronizarStatus()
      setFeedback({
        tipo: 'ok',
        msg: 'Solicitação de sincronização de contatos e histórico (180 dias) enviada para a Meta.',
      })
    } catch (err: any) {
      setFeedback({ tipo: 'erro', msg: err?.message || 'Erro ao solicitar sincronização de coexistência.' })
    } finally {
      setSyncCoexLoading(false)
    }
  }

  const copiarConnectUrl = () => {
    if (!configSistema?.coexy_connect_url) return
    navigator.clipboard.writeText(configSistema.coexy_connect_url)
    setCopiadoConnectUrl(true)
    setTimeout(() => setCopiadoConnectUrl(false), 2000)
  }

  const statusCanalBadge = () => {
    const st = configSistema?.coexy_channel_status
    if (st === 'active') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 text-xs font-black">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Canal Ativo
        </span>
      )
    }
    if (st === 'disconnected') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-destructive/10 text-destructive border border-destructive/20 text-xs font-black">
          <AlertTriangle className="h-3.5 w-3.5" /> Desconectado (Reconectar)
        </span>
      )
    }
    if (st === 'pending') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20 text-xs font-black">
          Aguardando Conexão via Link
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-muted text-muted-foreground border border-border text-xs font-bold">
        Nenhum Canal Vinculado
      </span>
    )
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Banner de Bloqueio quando Z-API estiver ativa */}
      {!estaAtiva && (
        <div className="p-5 rounded-3xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-700 dark:text-amber-400 shrink-0">
              <Lock className="h-5 w-5" />
            </div>
            <div className="space-y-0.5 text-xs">
              <h4 className="font-black text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                Meta Oficial (Coexy) Bloqueada para Uso no Momento
              </h4>
              <p className="text-muted-foreground leading-relaxed">
                A API ativa no sistema atualmente é a <strong>Z-API</strong>. Você pode preencher sua chave e preparar o canal abaixo, mas <strong>nenhuma campanha ou disparo poderá usar o Coexy</strong> enquanto a Z-API estiver ativa.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onIrParaGeral}
              className="px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold text-foreground cursor-pointer"
            >
              Aba Geral
            </button>
            <button
              type="button"
              disabled={migrationPendente}
              onClick={onAtivarCoexy}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black shadow-xs cursor-pointer"
            >
              Ativar Coexy Agora
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold flex items-center gap-2 border ${
            feedback.tipo === 'ok'
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
              : 'bg-destructive/10 text-destructive border-destructive/20'
          }`}
        >
          {feedback.tipo === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUNA ESQUERDA: CONEXÃO DO CANAL & SAÚDE META */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-black text-foreground">
                  Canal WhatsApp Coexistente
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Conecte seu número pelo fluxo oficial Embedded Signup da Meta
                </p>
              </div>
              {statusCanalBadge()}
            </div>

            {configSistema?.coexy_channel_id ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-2.5 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Canal:</span>
                    <span className="font-black text-foreground">
                      {configSistema.coexy_channel_name || configSistema.coexy_channel_id}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Número Conectado:</span>
                    <span className="font-mono font-bold text-foreground">
                      {configSistema.coexy_display_phone_number || 'Aguardando conexão'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Phone Number ID:</span>
                    <span className="font-mono text-[11px] text-foreground">
                      {configSistema.coexy_phone_number_id || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">WABA ID:</span>
                    <span className="font-mono text-[11px] text-foreground">
                      {configSistema.coexy_waba_id || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-border/60">
                    <span className="text-muted-foreground">Modo Coexistência (App Celular):</span>
                    <span
                      className={`font-black ${
                        configSistema.coexy_coexistence_enabled ? 'text-emerald-600' : 'text-muted-foreground'
                      }`}
                    >
                      {configSistema.coexy_coexistence_enabled ? '✓ Ativo no Aparelho' : 'Pendente / Cloud Padrão'}
                    </span>
                  </div>
                </div>

                {/* Connect URL (para conectar ou reconectar em caso 503 / 133010) */}
                {configSistema.coexy_connect_url && (
                  <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20 space-y-3">
                    <div className="space-y-1">
                      <span className="text-[11px] font-black uppercase text-primary tracking-wider flex items-center gap-1.5">
                        <Link2 className="h-3.5 w-3.5" />
                        {configSistema.coexy_channel_status === 'active'
                          ? 'Link de Reconexão / Coexistência'
                          : 'Passo Obrigatório: Conectar Número'}
                      </span>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Abra este link no computador (ou envie ao dono do chip) e conclua a autorização na janela da Meta. Se der erro 503/133010 no futuro, <strong>não crie outro canal</strong> — apenas reconecte por aqui.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={configSistema.coexy_connect_url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-black shadow-xs"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {configSistema.coexy_channel_status === 'active' ? 'Reconectar via Meta' : 'Conectar WhatsApp Agora'}
                      </a>
                      <button
                        type="button"
                        onClick={copiarConnectUrl}
                        className="px-3 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold text-foreground cursor-pointer inline-flex items-center gap-1"
                      >
                        {copiadoConnectUrl ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiadoConnectUrl ? 'Copiado!' : 'Copiar'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSincronizarStatus}
                    disabled={sincronizando}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold text-foreground cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 text-primary ${sincronizando ? 'animate-spin' : ''}`} />
                    {sincronizando ? 'Consultando...' : 'Atualizar Status'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRotacionarToken}
                    disabled={rotacionando}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold text-foreground cursor-pointer"
                    title="Gera um novo channel_token no Coexy e atualiza o cofre automaticamente"
                  >
                    <RotateCcw className={`h-3.5 w-3.5 ${rotacionando ? 'animate-spin' : ''}`} />
                    Rotacionar Token
                  </button>
                </div>

                {configSistema.coexy_coexistence_enabled && (
                  <button
                    type="button"
                    onClick={handleSolicitarSyncCoexistencia}
                    disabled={syncCoexLoading}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-muted hover:bg-muted/80 border border-border text-xs font-bold text-foreground cursor-pointer"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-primary" />
                    {syncCoexLoading ? 'Solicitando...' : 'Sincronizar Contatos & Histórico (Prazo 24h)'}
                  </button>
                )}
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-muted/40 border border-dashed border-border text-center space-y-3">
                <Smartphone className="h-10 w-10 mx-auto text-muted-foreground/40" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Informe sua <strong>COEXY_API_KEY</strong> ao lado para listar canais existentes ou criar um novo canal WhatsApp Coexistente.
                </p>
              </div>
            )}
          </div>

          {/* Card de Saúde & Conformidade Meta */}
          <div className="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-4">
            <h4 className="text-sm font-black text-foreground flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              Saúde, Limite Diário e Cobrança Meta
            </h4>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40 border border-border">
                <span className="text-muted-foreground font-medium">Verificação da Empresa:</span>
                <div className="flex items-center gap-2">
                  <span
                    className={`font-black uppercase text-[11px] ${
                      configSistema?.coexy_verification_status === 'verified'
                        ? 'text-emerald-600'
                        : 'text-amber-600'
                    }`}
                  >
                    {configSistema?.coexy_verification_status || 'N/A'}
                  </span>
                  {configSistema?.coexy_verification_url &&
                    configSistema.coexy_verification_status !== 'verified' && (
                      <a
                        href={configSistema.coexy_verification_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-0.5 rounded-lg bg-primary text-primary-foreground text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        Verificar <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40 border border-border">
                <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5" /> Pagamento na Meta:
                </span>
                <span
                  className={`font-black ${
                    configSistema?.coexy_payment_configured ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {configSistema?.coexy_payment_configured === true
                    ? '✓ Configurado'
                    : configSistema?.coexy_payment_configured === false
                    ? 'Pendente (Necessário p/ Templates)'
                    : '—'}
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40 border border-border">
                <span className="text-muted-foreground font-medium">Qualidade / Tier Meta:</span>
                <span className="font-mono font-bold text-foreground">
                  {configSistema?.coexy_quality_rating || '—'} •{' '}
                  {configSistema?.coexy_messaging_limit_tier || 'Sem tier'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA: CREDENCIAIS SEGURAS, CANAIS, WEBHOOK E TEMPLATES */}
        <div className="lg:col-span-7 space-y-6">
          {/* Card 1: Credenciais */}
          <div className="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <h3 className="text-lg font-black text-foreground flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  Credenciais Coexy (Protegidas no Servidor)
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  As chaves nunca ficam expostas no navegador e toda chamada passa por Edge Functions.
                </p>
              </div>
              <a
                href="https://docs.coexy.com.br/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline shrink-0"
              >
                Docs Coexy <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <form onSubmit={handleSalvarCredenciais} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <Key className="h-3.5 w-3.5 text-muted-foreground" />
                    COEXY_API_KEY (Management API):
                  </label>
                  {configSistema?.coexy_api_key_configurada && (
                    <span className="text-[11px] font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                      ✓ Salva: {configSistema.coexy_api_key_hint || 'Configurada'}
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={e => setApiKeyInput(e.target.value)}
                  placeholder={
                    configSistema?.coexy_api_key_configurada
                      ? '•••••••••••••••• (digite apenas para substituir)'
                      : 'crt_pk_...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <p className="text-[11px] text-muted-foreground">
                  Obtida em <strong>Painel Coexy → API Keys → Nova chave</strong>. Com ela o sistema gerencia seus canais e webhooks automaticamente.
                </p>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setMostrarAvancado(prev => !prev)}
                  className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                >
                  {mostrarAvancado
                    ? '▾ Ocultar campos manuais avançados'
                    : '▸ Avançado: informar channel_token / HMAC secret / IDs manualmente (opcional)'}
                </button>
              </div>

              {mostrarAvancado && (
                <div className="p-4 rounded-2xl bg-muted/30 border border-border space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <label className="font-bold text-foreground">channel_token (Meta Proxy):</label>
                      {configSistema?.coexy_channel_token_configurado && (
                        <span className="text-emerald-600 font-bold">✓ Salvo no servidor</span>
                      )}
                    </div>
                    <input
                      type="password"
                      value={channelTokenInput}
                      onChange={e => setChannelTokenInput(e.target.value)}
                      placeholder="Preenchido automaticamente ao selecionar um canal"
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <label className="font-bold text-foreground">COEXY_HMAC_SECRET:</label>
                      {configSistema?.coexy_hmac_secret_configurado && (
                        <span className="text-emerald-600 font-bold">✓ Salvo no servidor</span>
                      )}
                    </div>
                    <input
                      type="password"
                      value={hmacSecretInput}
                      onChange={e => setHmacSecretInput(e.target.value)}
                      placeholder="Capturado automaticamente ao clicar em Ativar Webhook"
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs font-mono"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-foreground">Phone Number ID:</label>
                      <input
                        type="text"
                        value={phoneNumberIdInput}
                        onChange={e => setPhoneNumberIdInput(e.target.value)}
                        placeholder={configSistema?.coexy_phone_number_id || 'Opcional'}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-foreground">WABA ID:</label>
                      <input
                        type="text"
                        value={wabaIdInput}
                        onChange={e => setWabaIdInput(e.target.value)}
                        placeholder={configSistema?.coexy_waba_id || 'Opcional'}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="submit"
                  disabled={salvandoCreds || migrationPendente}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground text-xs font-black shadow-sm cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  {salvandoCreds ? 'Validando & Salvando...' : 'Salvar Chaves no Cofre'}
                </button>

                {configSistema?.coexy_api_key_configurada && !confirmandoLimpeza && (
                  <button
                    type="button"
                    onClick={() => setConfirmandoLimpeza(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-destructive/20 text-destructive hover:bg-destructive/10 text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Limpar Chaves
                  </button>
                )}

                {confirmandoLimpeza && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmandoLimpeza(false)}
                      className="px-3 py-1.5 rounded-lg border border-border text-xs font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleLimparCredenciais}
                      className="px-3 py-1.5 rounded-lg bg-destructive text-white text-xs font-bold cursor-pointer"
                    >
                      Confirmar Limpeza
                    </button>
                  </div>
                )}
              </div>
            </form>
          </div>

          {/* Card 2: Selecionar ou Criar Canal */}
          {configSistema?.coexy_api_key_configurada && (
            <div className="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h4 className="text-sm font-black text-foreground">
                    Canais da Organização Coexy
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Vincule um canal existente ou crie um novo para obter o link de conexão.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleListarCanais}
                  disabled={carregandoCanais}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${carregandoCanais ? 'animate-spin' : ''}`} />
                  Listar Canais
                </button>
              </div>

              <form onSubmit={handleCriarCanal} className="flex gap-2">
                <input
                  type="text"
                  value={novoCanalNome}
                  onChange={e => setNovoCanalNome(e.target.value)}
                  placeholder="Nome do novo canal (ex: Andorinhas Pesquisas Oficial)"
                  className="flex-1 px-3.5 py-2 rounded-xl border border-border bg-background text-xs font-medium"
                />
                <button
                  type="submit"
                  disabled={criandoCanal || !novoCanalNome.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {criandoCanal ? 'Criando...' : 'Criar Canal'}
                </button>
              </form>

              {canais.length > 0 && (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {canais.map(ch => {
                    const selecionado = ch.id === configSistema.coexy_channel_id
                    return (
                      <div
                        key={ch.id}
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-3 text-xs ${
                          selecionado
                            ? 'bg-emerald-500/5 border-emerald-500/40'
                            : 'bg-muted/30 border-border'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-black text-foreground">{ch.name}</span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-muted text-muted-foreground border border-border">
                              {ch.status}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {ch.display_phone_number || 'Número ainda não conectado'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelecionarCanal(ch.id)}
                          disabled={carregandoCanais}
                          className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer shrink-0 ${
                            selecionado
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                              : 'bg-primary text-primary-foreground hover:bg-primary/90'
                          }`}
                        >
                          {selecionado ? '✓ Vinculado' : 'Usar Canal'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Card 3: Webhook Oficial HMAC */}
          <div className="p-5 rounded-3xl bg-muted/40 border border-border space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCheck className="h-4 w-4 text-blue-600" />
                <h4 className="text-xs font-black uppercase text-foreground tracking-wider">
                  Webhook Oficial Coexy (HMAC + Meta Format)
                </h4>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  configSistema?.coexy_webhook_ativo
                    ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                }`}
              >
                {configSistema?.coexy_webhook_ativo ? '✓ Ativo e Assinado' : 'Não configurado'}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Registra o receptor <code className="font-mono">coexy-webhook</code> assinando eventos de entrega, leitura, janelas 24h, ecos do app no celular e saúde do número, guardando o <code className="font-mono">COEXY_HMAC_SECRET</code> no servidor.
            </p>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2 border-t border-border/60">
              <span className="font-mono text-[10px] text-muted-foreground break-all">
                {webhookUrl}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAtivarWebhook(false)}
                  disabled={configurandoWebhook || !configSistema?.coexy_api_key_configurada}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${configurandoWebhook ? 'animate-spin' : ''}`} />
                  {configurandoWebhook
                    ? 'Configurando...'
                    : configSistema?.coexy_webhook_ativo
                    ? 'Sincronizar Webhook'
                    : 'Ativar Webhook Coexy'}
                </button>
              </div>
            </div>
          </div>

          {/* Card 4: Templates Meta Aprovados */}
          <div className="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h4 className="text-sm font-black text-foreground flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  Templates Aprovados na Meta
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  Obrigatórios para iniciar conversas ou disparar campanhas fora da janela de 24h.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSincronizarTemplates}
                disabled={carregandoTemplates || !configSistema?.coexy_waba_id}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-border bg-background hover:bg-muted disabled:opacity-50 text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${carregandoTemplates ? 'animate-spin' : ''}`} />
                {carregandoTemplates ? 'Buscando na Meta...' : 'Sincronizar Templates'}
              </button>
            </div>

            {templatesMeta.length === 0 ? (
              <div className="p-6 rounded-2xl bg-muted/30 border border-dashed border-border text-center text-xs text-muted-foreground space-y-1">
                <Sparkles className="h-6 w-6 mx-auto text-muted-foreground/40" />
                <p>
                  Clique em <strong>Sincronizar Templates</strong> após conectar o canal para visualizar os modelos aprovados pela Meta.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {templatesMeta.map(tpl => {
                  const bodyComp = tpl.components?.find(c => c.type === 'BODY')
                  const aprov = tpl.status === 'APPROVED'
                  return (
                    <div
                      key={`${tpl.name}_${tpl.language}`}
                      className="p-3.5 rounded-2xl border border-border bg-muted/20 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-black text-foreground">{tpl.name}</span>
                          <span className="px-2 py-0.5 rounded bg-muted text-[10px] font-bold text-muted-foreground">
                            {tpl.language} • {tpl.category}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                            aprov
                              ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                              : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                          }`}
                        >
                          {tpl.status}
                        </span>
                      </div>
                      {bodyComp?.text && (
                        <p className="text-[11px] text-muted-foreground whitespace-pre-wrap leading-relaxed bg-background p-2.5 rounded-xl border border-border/60">
                          {bodyComp.text}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
