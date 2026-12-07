import React, { useState } from 'react'
import type { ConfigWhatsAppSistema, ConfigZApi, ProvedorWhatsApp } from '../../services/db'
import type { StatusZApiResultado } from '../../services/zapi'
import {
  CheckCircle2,
  Lock,
  QrCode,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Zap,
  RefreshCw,
  CheckCheck,
  Radio,
} from 'lucide-react'

interface PainelGeralApisProps {
  configSistema: ConfigWhatsAppSistema | null
  configZApi: ConfigZApi | null
  statusZApi: StatusZApiResultado | null
  webhookZApiAtivo: boolean
  migrationPendente: boolean
  onTrocarProvedor: (novo: ProvedorWhatsApp) => Promise<void>
  onIrParaAba: (aba: 'zapi' | 'coexy') => void
}

export const PainelGeralApis: React.FC<PainelGeralApisProps> = ({
  configSistema,
  configZApi,
  statusZApi,
  webhookZApiAtivo,
  migrationPendente,
  onTrocarProvedor,
  onIrParaAba,
}) => {
  const [alternandoPara, setAlternandoPara] = useState<ProvedorWhatsApp | null>(null)
  const [confirmandoTroca, setConfirmandoTroca] = useState<ProvedorWhatsApp | null>(null)
  const [erroTroca, setErroTroca] = useState<string | null>(null)

  const provedorAtivo: ProvedorWhatsApp = configSistema?.provedor_ativo || 'zapi'

  const zapiCredenciaisOk = Boolean(
    configZApi?.instance_id && configZApi?.instance_token && configZApi?.client_token
  )
  const coexyCredenciaisOk = Boolean(configSistema?.coexy_api_key_configurada)
  const coexyCanalConectado = configSistema?.coexy_channel_status === 'active'

  const handleConfirmarTroca = async (alvo: ProvedorWhatsApp) => {
    if (alvo === provedorAtivo) return
    setErroTroca(null)
    setAlternandoPara(alvo)
    try {
      await onTrocarProvedor(alvo)
      setConfirmandoTroca(null)
    } catch (err: any) {
      setErroTroca(err?.message || 'Não foi possível alternar o provedor ativo.')
    } finally {
      setAlternandoPara(null)
    }
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {migrationPendente && (
        <div className="p-5 rounded-3xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <h4 className="font-black text-amber-800 dark:text-amber-300 uppercase tracking-wider">
              Estrutura Multi-API Aguardando Migração SQL no Supabase
            </h4>
            <p className="text-muted-foreground leading-relaxed">
              A tabela <code className="font-mono bg-muted px-1 rounded">config_whatsapp_sistema</code> ainda não foi aplicada neste projeto Supabase. Enquanto a migração e as Edge Functions do Coexy não forem implantadas, o sistema opera em modo padrão com a <strong>Z-API</strong>.
            </p>
          </div>
        </div>
      )}

      {/* Aviso de Exclusividade Obrigatória */}
      <div className="p-5 rounded-3xl bg-card border border-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-primary/10 text-primary border border-primary/20 shrink-0">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-black text-foreground">
              Regra de Exclusividade entre APIs
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
              Selecione abaixo <strong>qual API</strong> comandará todos os disparos do sistema (Campanhas, Central de Disparos e Envios Individuais). Você pode deixar ambas configuradas em suas respectivas abas, mas <strong>quando uma API estiver ativa, o uso da outra fica totalmente bloqueado</strong>.
            </p>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-2 px-4 py-2 rounded-2xl bg-muted/60 border border-border text-xs">
          <Radio className="h-4 w-4 text-emerald-500 animate-pulse" />
          <span className="text-muted-foreground font-semibold">Ativa agora:</span>
          <span className="font-black text-foreground">
            {provedorAtivo === 'coexy' ? 'Meta Oficial (Coexy)' : 'Z-API (WhatsApp Web)'}
          </span>
        </div>
      </div>

      {erroTroca && (
        <div className="p-4 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{erroTroca}</span>
        </div>
      )}

      {/* Cards de Seleção Exclusiva */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CARD 1: Z-API */}
        <div
          className={`rounded-3xl border p-6 transition-all flex flex-col justify-between space-y-6 ${
            provedorAtivo === 'zapi'
              ? 'bg-card border-primary ring-2 ring-primary/20 shadow-md'
              : 'bg-card/60 border-border opacity-90'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`p-3 rounded-2xl border ${
                    provedorAtivo === 'zapi'
                      ? 'bg-primary/10 text-primary border-primary/20'
                      : 'bg-muted text-muted-foreground border-border'
                  }`}
                >
                  <QrCode className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="text-lg font-black text-foreground">
                    Z-API (Não-Oficial / WhatsApp Web)
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Conexão por QR Code com envio de texto livre
                  </p>
                </div>
              </div>

              {provedorAtivo === 'zapi' ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 text-[10px] font-black uppercase tracking-wider shrink-0">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Ativa no Sistema
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-muted text-muted-foreground border border-border text-[10px] font-black uppercase tracking-wider shrink-0">
                  <Lock className="h-3 w-3" /> Bloqueada
                </span>
              )}
            </div>

            {/* Checklist de prontidão Z-API */}
            <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Credenciais da Instância:</span>
                <span className={`font-bold ${zapiCredenciaisOk ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {zapiCredenciaisOk ? '✓ Preenchidas' : 'Pendente'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Sessão WhatsApp (QR Code):</span>
                <span className={`font-bold ${statusZApi?.connected ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {statusZApi?.connected ? '✓ Conectada' : 'Desconectada'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Webhook de Leitura/Entrega:</span>
                <span className={`font-bold ${webhookZApiAtivo ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {webhookZApiAtivo ? '✓ Ativo' : 'Não verificado'}
                </span>
              </div>
            </div>

            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li className="flex items-start gap-2">
                <Zap className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                <span>Permite enviar textos livres sem aprovação prévia de templates na Meta.</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                <span>Sujeita a limites de cadência anti-bloqueio (12–40s entre mensagens) e depende do QR Code ativo.</span>
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onIrParaAba('zapi')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold text-foreground transition-colors cursor-pointer"
            >
              Configurar Z-API <ArrowRight className="h-3.5 w-3.5" />
            </button>

            {provedorAtivo === 'zapi' ? (
              <span className="text-xs font-black text-emerald-600 inline-flex items-center gap-1.5">
                <CheckCheck className="h-4 w-4" /> Em uso exclusivo
              </span>
            ) : (
              <button
                type="button"
                disabled={migrationPendente || alternandoPara !== null}
                onClick={() => setConfirmandoTroca('zapi')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground text-xs font-black shadow-xs transition-all cursor-pointer"
              >
                Ativar Z-API
              </button>
            )}
          </div>
        </div>

        {/* CARD 2: META OFICIAL (COEXY COEXISTENTE) */}
        <div
          className={`rounded-3xl border p-6 transition-all flex flex-col justify-between space-y-6 ${
            provedorAtivo === 'coexy'
              ? 'bg-card border-emerald-500 ring-2 ring-emerald-500/20 shadow-md'
              : 'bg-card/60 border-border opacity-90'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`p-3 rounded-2xl border ${
                    provedorAtivo === 'coexy'
                      ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                      : 'bg-muted text-muted-foreground border-border'
                  }`}
                >
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="text-lg font-black text-foreground">
                    Meta Oficial (Coexy Coexistência)
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Cloud API v23.0 oficial mantendo o app WhatsApp Business
                  </p>
                </div>
              </div>

              {provedorAtivo === 'coexy' ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 text-[10px] font-black uppercase tracking-wider shrink-0">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Ativa no Sistema
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-muted text-muted-foreground border border-border text-[10px] font-black uppercase tracking-wider shrink-0">
                  <Lock className="h-3 w-3" /> Bloqueada
                </span>
              )}
            </div>

            {/* Checklist de prontidão Coexy */}
            <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">COEXY_API_KEY (Servidor):</span>
                <span className={`font-bold ${coexyCredenciaisOk ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {coexyCredenciaisOk ? `✓ Configurada (${configSistema?.coexy_api_key_hint || '***'})` : 'Pendente'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Canal Meta / Número Conectado:</span>
                <span className={`font-bold ${coexyCanalConectado ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {coexyCanalConectado
                    ? `✓ Ativo (${configSistema?.coexy_display_phone_number || configSistema?.coexy_channel_name})`
                    : configSistema?.coexy_channel_status
                    ? `Status: ${configSistema.coexy_channel_status}`
                    : 'Não conectado'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Webhook HMAC & Status Meta:</span>
                <span className={`font-bold ${configSistema?.coexy_webhook_ativo ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {configSistema?.coexy_webhook_ativo ? '✓ Ativo e Assinado' : 'Não configurado'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Verificação Empresa / Pagamento Meta:</span>
                <span
                  className={`font-bold ${
                    configSistema?.coexy_verification_status === 'verified'
                      ? 'text-emerald-600'
                      : 'text-amber-600'
                  }`}
                >
                  {configSistema?.coexy_verification_status === 'verified'
                    ? '✓ Verificada (até 100K/dia)'
                    : configSistema?.coexy_verification_status
                    ? `${configSistema.coexy_verification_status} (máx. 250/dia)`
                    : 'Aguardando canal'}
                </span>
              </div>
            </div>

            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li className="flex items-start gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                <span>API oficial com alta entrega, até 100 disparos/min e suporte a Coexistência no celular.</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="h-3.5 w-3.5 text-blue-500 shrink-0 mt-0.5" />
                <span>Campanhas frias (fora da janela de 24h) exigem Template aprovado pela Meta e cobrança por envio na Meta.</span>
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onIrParaAba('coexy')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold text-foreground transition-colors cursor-pointer"
            >
              Configurar Coexy <ArrowRight className="h-3.5 w-3.5" />
            </button>

            {provedorAtivo === 'coexy' ? (
              <span className="text-xs font-black text-emerald-600 inline-flex items-center gap-1.5">
                <CheckCheck className="h-4 w-4" /> Em uso exclusivo
              </span>
            ) : (
              <button
                type="button"
                disabled={migrationPendente || alternandoPara !== null}
                onClick={() => setConfirmandoTroca('coexy')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black shadow-xs transition-all cursor-pointer"
              >
                Ativar Meta Oficial (Coexy)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modal de Confirmação de Troca de Provedor (sem alert/confirm nativo) */}
      {confirmandoTroca && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-card border border-border w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-600 border border-amber-500/20">
                <Lock className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-foreground">
                  Alternar API Ativa para{' '}
                  {confirmandoTroca === 'coexy' ? 'Meta Oficial (Coexy)' : 'Z-API'}?
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Ao confirmar,{' '}
                  <strong>
                    {confirmandoTroca === 'coexy'
                      ? 'a Z-API será bloqueada'
                      : 'a Meta Oficial (Coexy) será bloqueada'}
                  </strong>{' '}
                  em todo o sistema (Campanhas, Participantes e Central de Disparos). Suas credenciais permanecerão salvas para quando quiser alternar novamente.
                </p>
              </div>
            </div>

            {confirmandoTroca === 'coexy' && !coexyCanalConectado && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                Atenção: O canal Coexy ainda não aparece como <code className="font-mono">active</code>. Você poderá concluir a conexão na aba <strong>Meta Oficial (Coexy)</strong> após ativar.
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                disabled={alternandoPara !== null}
                onClick={() => setConfirmandoTroca(null)}
                className="px-4 py-2 rounded-xl border border-border bg-muted hover:bg-muted/80 text-xs font-bold text-foreground cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={alternandoPara !== null}
                onClick={() => handleConfirmarTroca(confirmandoTroca)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-black shadow-sm cursor-pointer"
              >
                {alternandoPara && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                Confirmar Ativação Exclusiva
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
