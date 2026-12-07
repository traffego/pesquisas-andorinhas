import React, { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { 
  dbService, 
  type Objeto, 
  type Pesquisa, 
  type Participante, 
  type ParticipanteComStatus, 
  type ConfigZApi,
  type ConfigWhatsAppSistema,
  type CoexyTemplateParamMap,
  type ContatoJanela24h,
  type ProvedorWhatsApp
} from '../../services/db'
import { ZApiService } from '../../services/zapi'
import { CoexyService, type MetaTemplate } from '../../services/coexy'
import { CoexyTemplateSelector } from '../../components/whatsapp/CoexyTemplateSelector'
import { 
  Users, 
  Search, 
  CheckCircle2, 
  Clock, 
  Plus, 
  Edit2, 
  Trash2, 
  MessageSquare, 
  Send, 
  X, 
  AlertCircle, 
  TrendingUp,
  Download,
  Phone,
  RotateCcw,
  History,
  CheckCheck,
  RefreshCw,
  ShieldCheck,
  Radio
} from 'lucide-react'
import * as XLSX from 'xlsx'

export const Participantes: React.FC = () => {
  const [participantes, setParticipantes] = useState<ParticipanteComStatus[]>([])
  const [objetos, setObjetos] = useState<Objeto[]>([])
  const [pesquisas, setPesquisas] = useState<Pesquisa[]>([])
  const [configZApi, setConfigZApi] = useState<ConfigZApi | null>(null)
  const [configSistema, setConfigSistema] = useState<ConfigWhatsAppSistema | null>(null)
  const provedorAtivo: ProvedorWhatsApp = configSistema?.provedor_ativo || 'zapi'
  const [metaTemplates, setMetaTemplates] = useState<MetaTemplate[]>([])
  const [carregandoMetaTemplates, setCarregandoMetaTemplates] = useState(false)
  const [loading, setLoading] = useState(true)

  // Filtros
  const [filtroObjeto, setFiltroObjeto] = useState<string>('')
  const [filtroPesquisa, setFiltroPesquisa] = useState<string>('')
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'respondeu' | 'pendente'>('todos')

  // Timeline / Histórico do Atleta
  const [timelineAtleta, setTimelineAtleta] = useState<ParticipanteComStatus | null>(null)
  const [historicoTimeline, setHistoricoTimeline] = useState<any[]>([])
  const [carregandoTimeline, setCarregandoTimeline] = useState(false)
  const [modalTimelineOpen, setModalTimelineOpen] = useState(false)
  const [busca, setBusca] = useState<string>('')

  // Modais
  const [modalEditOpen, setModalEditOpen] = useState(false)
  const [modalEnvioIndividualOpen, setModalEnvioIndividualOpen] = useState(false)

  // Participante em edição
  const [participanteAtual, setParticipanteAtual] = useState<Partial<Participante>>({})
  const [salvandoPart, setSalvandoPart] = useState(false)

  // Disparo individual
  const [partParaEnvio, setPartParaEnvio] = useState<ParticipanteComStatus | null>(null)
  const [msgIndividual, setMsgIndividual] = useState('')
  const [enviandoIndividual, setEnviandoIndividual] = useState(false)
  const [statusEnvioIndividual, setStatusEnvioIndividual] = useState<{ sucesso?: boolean; msg?: string } | null>(null)
  const [coexyModoIndividual, setCoexyModoIndividual] = useState<'template' | 'text'>('template')
  const [coexyTplNameInd, setCoexyTplNameInd] = useState('')
  const [coexyTplLangInd, setCoexyTplLangInd] = useState('pt_BR')
  const [coexyTplParamsInd, setCoexyTplParamsInd] = useState<CoexyTemplateParamMap[]>([])
  const [janela24hInd, setJanela24hInd] = useState<ContatoJanela24h | null>(null)
  const [verificandoJanela24h, setVerificandoJanela24h] = useState(false)

  useEffect(() => {
    carregarDadosIniciais()
  }, [])

  const carregarMetaTemplates = async () => {
    setCarregandoMetaTemplates(true)
    try {
      const lista = await CoexyService.listTemplates()
      setMetaTemplates(lista)
    } catch (err) {
      console.warn('Erro ao carregar templates Meta:', err)
    } finally {
      setCarregandoMetaTemplates(false)
    }
  }

  const carregarDadosIniciais = async () => {
    setLoading(true)
    try {
      const [objs, pesqs, zcfg, sysCfg] = await Promise.all([
        dbService.getObjetos(),
        dbService.getPesquisas(),
        dbService.getConfigZApi(),
        dbService.getConfigWhatsAppSistema()
      ])
      setObjetos(objs)
      setPesquisas(pesqs)
      if (zcfg) {
        setConfigZApi(zcfg)
      }
      if (sysCfg) {
        setConfigSistema(sysCfg)
        if (
          sysCfg.provedor_ativo === 'coexy' &&
          sysCfg.coexy_waba_id &&
          sysCfg.coexy_channel_token_configurado
        ) {
          carregarMetaTemplates()
        }
      }
      await carregarParticipantes()
    } catch (err) {
      console.error('Erro ao carregar dados:', err)
    } finally {
      setLoading(false)
    }
  }

  const carregarParticipantes = async () => {
    try {
      const data = await dbService.getParticipantes({
        objetoId: filtroObjeto || undefined,
        pesquisaId: filtroPesquisa || undefined,
        status: filtroStatus,
        busca: busca || undefined
      })
      setParticipantes(data)
    } catch (err) {
      console.error('Erro ao carregar participantes:', err)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      carregarParticipantes()
    }, 250)
    return () => clearTimeout(timer)
  }, [filtroObjeto, filtroPesquisa, filtroStatus, busca])

  // Métricas
  const totalInscritos = participantes.length
  const totalResponderam = useMemo(() => participantes.filter(p => p.respondeu).length, [participantes])
  const totalPendentes = totalInscritos - totalResponderam
  const taxaAdesao = totalInscritos > 0 ? ((totalResponderam / totalInscritos) * 100).toFixed(1) : '0'

  // Achar pesquisa correspondente ao objeto
  const getPesquisaPorObjeto = (objetoId: string) => {
    return pesquisas.find(p => p.objeto_id === objetoId)
  }

  // --- CRUD PARTICIPANTE ---
  const handleNovoParticipante = () => {
    setParticipanteAtual({
      nome: '',
      objeto_id: filtroObjeto || objetos[0]?.id || '',
      cpf: '',
      telefone: '',
      email: '',
      dados_extras: {
        distancia: '5KM',
        camisa: 'M',
        peito: ''
      }
    })
    setModalEditOpen(true)
  }

  const handleEditarParticipante = (p: ParticipanteComStatus) => {
    setParticipanteAtual({
      id: p.id,
      nome: p.nome,
      objeto_id: p.objeto_id,
      cpf: p.cpf || '',
      telefone: p.telefone || '',
      email: p.email || '',
      dados_extras: {
        ...(p.dados_extras || {})
      }
    })
    setModalEditOpen(true)
  }

  const handleSalvarParticipante = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!participanteAtual.nome?.trim() || !participanteAtual.objeto_id) return

    setSalvandoPart(true)
    try {
      await dbService.saveParticipante(participanteAtual)
      setModalEditOpen(false)
      await carregarParticipantes()
    } catch (err: any) {
      alert('Erro ao salvar participante: ' + (err.message || 'Tente novamente.'))
    } finally {
      setSalvandoPart(false)
    }
  }

  const handleExcluirParticipante = async (id: string, nome: string) => {
    if (!confirm(`Deseja realmente excluir o participante "${nome}"?`)) return
    try {
      await dbService.deleteParticipante(id)
      await carregarParticipantes()
    } catch (err: any) {
      alert('Erro ao excluir: ' + err.message)
    }
  }

  const handleExcluirResposta = async (p: ParticipanteComStatus) => {
    if (!p.resposta_id) {
      alert('Não foi possível localizar o ID da resposta deste atleta.')
      return
    }

    if (!confirm(`Deseja realmente excluir a resposta de "${p.nome}"?\n\nO status do atleta voltará a ser "Pendente", permitindo que ele receba e responda à pesquisa novamente.`)) {
      return
    }

    try {
      await dbService.deleteResposta(p.resposta_id, true)
      await carregarParticipantes()
      alert(`Resposta de "${p.nome}" excluída com sucesso! O atleta voltou ao status Pendente.`)
    } catch (err: any) {
      alert('Erro ao excluir resposta: ' + err.message)
    }
  }

  const handleAbrirTimeline = async (p: ParticipanteComStatus) => {
    setTimelineAtleta(p)
    setModalTimelineOpen(true)
    setCarregandoTimeline(true)
    try {
      const hist = await dbService.getHistoricoParticipante(p.id, filtroObjeto || undefined)
      setHistoricoTimeline(hist)
    } catch (e) {
      console.error(e)
    } finally {
      setCarregandoTimeline(false)
    }
  }

  // --- DISPARO INDIVIDUAL WHATSAPP ---
  const handleAbrirEnvioIndividual = (p: ParticipanteComStatus) => {
    const pesq = getPesquisaPorObjeto(p.objeto_id)
    const link = pesq 
      ? `https://pesquisas-andorinhas.vercel.app/r/${pesq.token}`
      : 'https://pesquisas-andorinhas.vercel.app/'
    
    const template = configZApi?.mensagem_padrao || 'Olá, {{primeiro_nome}}! Sua opinião sobre a {{corrida}} é fundamental para nós. Responda a pesquisa oficial no link: {{link}}'
    const msg = ZApiService.personalizarMensagem(template, p, link, p.objeto_nome || 'Corrida de Rua')
    
    setPartParaEnvio(p)
    setMsgIndividual(msg)
    setStatusEnvioIndividual(null)
    setJanela24hInd(null)

    if (provedorAtivo === 'coexy') {
      setCoexyModoIndividual('template')
      const primeiroAprovado = metaTemplates.find(t => t.status === 'APPROVED') || metaTemplates[0]
      if (primeiroAprovado) {
        setCoexyTplNameInd(primeiroAprovado.name)
        setCoexyTplLangInd(primeiroAprovado.language)
        const vars = CoexyService.extrairVariaveisBody(primeiroAprovado)
        setCoexyTplParamsInd(
          vars.map(v => ({
            index: v.index,
            parameterName: v.parameterName,
            source: v.sugestaoSource,
          }))
        )
      } else {
        setCoexyTplNameInd('')
        setCoexyTplLangInd('pt_BR')
        setCoexyTplParamsInd([])
        if (configSistema?.coexy_waba_id && configSistema?.coexy_channel_token_configurado) {
          carregarMetaTemplates()
        }
      }

      if (p.telefone) {
        setVerificandoJanela24h(true)
        dbService.isContatoJanela24hAberta(p.telefone)
          .then(janela => {
            setJanela24hInd(janela)
            if (janela) {
              setCoexyModoIndividual('text')
            }
          })
          .catch(() => setJanela24hInd(null))
          .finally(() => setVerificandoJanela24h(false))
      }
    }

    setModalEnvioIndividualOpen(true)
  }

  const handleEnviarIndividual = async () => {
    if (!partParaEnvio || !partParaEnvio.telefone) return

    const pesq = getPesquisaPorObjeto(partParaEnvio.objeto_id)
    const link = pesq
      ? `https://pesquisas-andorinhas.vercel.app/r/${pesq.token}`
      : 'https://pesquisas-andorinhas.vercel.app/'
    const nomeCorrida = partParaEnvio.objeto_nome || 'Corrida de Rua'

    // Trava estrita de exclusividade: Coexy ativo nunca envia via Z-API / wa.me
    if (provedorAtivo === 'coexy') {
      if (!CoexyService.isCanalPronto(configSistema)) {
        setStatusEnvioIndividual({
          sucesso: false,
          msg: 'Canal Meta Oficial (Coexy) não está conectado/ativo. Configure-o na página WhatsApp & APIs.'
        })
        return
      }
      if (coexyModoIndividual === 'template' && !coexyTplNameInd) {
        setStatusEnvioIndividual({
          sucesso: false,
          msg: 'Selecione um Template Oficial aprovado na Meta para enviar fora da janela de 24h.'
        })
        return
      }
      if (coexyModoIndividual === 'text' && !janela24hInd) {
        setStatusEnvioIndividual({
          sucesso: false,
          msg: 'Janela de atendimento de 24h fechada para este contato. Utilize um Template Oficial.'
        })
        return
      }
      if (coexyModoIndividual === 'text' && !msgIndividual.trim()) {
        setStatusEnvioIndividual({
          sucesso: false,
          msg: 'Digite o texto da mensagem antes de enviar.'
        })
        return
      }

      setEnviandoIndividual(true)
      setStatusEnvioIndividual(null)
      try {
        let bodyParameters: Array<{ type: 'text'; text: string; parameter_name?: string }> = []
        if (coexyModoIndividual === 'template') {
          const tplObj = metaTemplates.find(
            t => t.name === coexyTplNameInd && t.language === coexyTplLangInd
          )
          bodyParameters = tplObj
            ? CoexyService.montarParametrosTemplate(tplObj, coexyTplParamsInd, partParaEnvio, link, nomeCorrida)
            : coexyTplParamsInd
                .slice()
                .sort((a, b) => a.index - b.index)
                .map(mp => ({
                  type: 'text' as const,
                  text: CoexyService.resolverValorVariavel(mp.source, partParaEnvio, link, nomeCorrida, mp.fixedValue),
                  ...(mp.parameterName ? { parameter_name: mp.parameterName } : {}),
                }))
        }

        const res = await CoexyService.enviarMensagem({
          telefone: partParaEnvio.telefone,
          modo: coexyModoIndividual,
          participanteId: partParaEnvio.id,
          pesquisaId: pesq?.id,
          objetoId: partParaEnvio.objeto_id,
          template: coexyModoIndividual === 'template'
            ? {
                name: coexyTplNameInd,
                language: coexyTplLangInd,
                bodyParameters,
              }
            : undefined,
          textBody: coexyModoIndividual === 'text' ? msgIndividual : undefined,
          registrarLog: true,
        })

        if (res.sucesso) {
          setParticipantes(prev => prev.map(item => {
            if (item.id === partParaEnvio.id) {
              return {
                ...item,
                ja_notificado: true,
                notificado_em: new Date().toISOString(),
                status_whatsapp: 'enviado'
              }
            }
            return item
          }))
          setStatusEnvioIndividual({ sucesso: true, msg: 'Mensagem enviada pela API Oficial Meta (Coexy)!' })
          setTimeout(() => setModalEnvioIndividualOpen(false), 1500)
        } else {
          setStatusEnvioIndividual({ sucesso: false, msg: res.erro || 'Falha ao enviar mensagem pelo Coexy.' })
        }
      } catch (err: any) {
        setStatusEnvioIndividual({ sucesso: false, msg: err.message })
      } finally {
        setEnviandoIndividual(false)
      }
      return
    }

    if (!ZApiService.isConfigValida(configZApi)) {
      // Fallback para link wa.me (apenas quando Z-API está ativa mas sem credenciais)
      const url = ZApiService.gerarLinkWaMe(partParaEnvio.telefone, msgIndividual)
      window.open(url, '_blank')
      setModalEnvioIndividualOpen(false)
      return
    }

    setEnviandoIndividual(true)
    setStatusEnvioIndividual(null)
    try {
      const res = await ZApiService.enviarTexto(configZApi!, partParaEnvio.telefone, msgIndividual, 'zapi')
      if (res.sucesso) {
        // Registra o disparo na base para monitoramento do Webhook e histórico/timeline
        try {
          await dbService.registrarDisparo({
            participanteId: partParaEnvio.id,
            pesquisaId: pesq?.id,
            objetoId: partParaEnvio.objeto_id,
            telefone: partParaEnvio.telefone,
            status: 'enviado',
            provedor: 'zapi',
            messageId: res.messageId,
            zaapId: res.zaapId
          })
        } catch (logErr) {
          console.warn('Erro ao registrar log de disparo individual:', logErr)
        }

        // Atualiza o participante na lista em memória para refletir o status imediatamente
        setParticipantes(prev => prev.map(item => {
          if (item.id === partParaEnvio.id) {
            return {
              ...item,
              ja_notificado: true,
              notificado_em: new Date().toISOString(),
              status_whatsapp: 'enviado'
            }
          }
          return item
        }))

        setStatusEnvioIndividual({ sucesso: true, msg: 'Mensagem enviada com sucesso pelo WhatsApp!' })
        setTimeout(() => setModalEnvioIndividualOpen(false), 1500)
      } else {
        setStatusEnvioIndividual({ sucesso: false, msg: res.erro || 'Falha ao enviar mensagem.' })
      }
    } catch (err: any) {
      setStatusEnvioIndividual({ sucesso: false, msg: err.message })
    } finally {
      setEnviandoIndividual(false)
    }
  }

  // --- EXPORTAR EXCEL ---
  const handleExportarExcel = () => {
    const rows = participantes.map(p => ({
      'Nº Peito': p.dados_extras?.peito || p.dados_extras?.num || '-',
      'Nome': p.nome,
      'CPF': p.cpf || '-',
      'Telefone': p.telefone || '-',
      'E-mail': p.email || '-',
      'Corrida / Objeto': p.objeto_nome || '-',
      'Distância': p.dados_extras?.distancia || '-',
      'Camisa': p.dados_extras?.camisa || '-',
      'Status': p.respondeu ? 'Respondido' : 'Pendente',
      'Data Resposta': p.resposta_data ? new Date(p.resposta_data).toLocaleString('pt-BR') : '-'
    }))

    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Participantes')
    XLSX.writeFile(wb, `participantes_${filtroObjeto || 'geral'}_${Date.now()}.xlsx`)
  }

  return (
    <div className="space-y-6 animate-fade-in text-foreground pb-12">
      
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
            <Users className="h-7 w-7 text-primary" /> Participantes & Inscritos
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Gerencie a base de corredores, acompanhe adesão e envie pesquisas via{' '}
            {provedorAtivo === 'coexy' ? 'API Oficial Meta (Coexy)' : 'Z-API'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin/whatsapp"
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-border bg-card hover:bg-muted text-sm font-semibold text-foreground transition-all cursor-pointer shadow-sm"
          >
            <MessageSquare className="h-4 w-4 text-emerald-500" />
            <span>WhatsApp ({provedorAtivo === 'coexy' ? 'Meta Oficial' : 'Z-API'})</span>
          </Link>

          <button
            onClick={handleNovoParticipante}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold shadow-md shadow-primary/20 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Novo Atleta
          </button>
        </div>
      </div>

      {/* Cards de Métricas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm space-y-1">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">Total de Atletas</span>
          <p className="text-2xl font-black text-foreground">{totalInscritos}</p>
        </div>
        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm space-y-1">
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5" /> Responderam
          </span>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{totalResponderam}</p>
        </div>
        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm space-y-1">
          <span className="text-xs font-semibold text-amber-500 uppercase tracking-wider flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> Pendentes
          </span>
          <p className="text-2xl font-black text-amber-500">{totalPendentes}</p>
        </div>
        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm space-y-1">
          <span className="text-xs font-semibold text-primary uppercase tracking-wider flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5" /> Taxa de Adesão
          </span>
          <p className="text-2xl font-black text-primary">{taxaAdesao}%</p>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-1 flex-col sm:flex-row items-center gap-3">
          {/* Busca por texto */}
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Buscar por nome, CPF ou telefone..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {/* Filtro por Corrida / Objeto */}
          <select
            value={filtroObjeto}
            onChange={e => {
              setFiltroObjeto(e.target.value)
              setFiltroPesquisa('')
            }}
            className="w-full sm:w-56 px-3 py-2 rounded-xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
          >
            <option value="">Todas as Corridas / Projetos</option>
            {objetos.map(obj => (
              <option key={obj.id} value={obj.id}>{obj.nome}</option>
            ))}
          </select>

          {/* Filtro por Pesquisa Específica */}
          {filtroObjeto && (
            <select
              value={filtroPesquisa}
              onChange={e => setFiltroPesquisa(e.target.value)}
              className="w-full sm:w-56 px-3 py-2 rounded-xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer animate-in fade-in"
            >
              <option value="">Todas as Pesquisas deste Projeto</option>
              {pesquisas
                .filter(p => p.objeto_id === filtroObjeto)
                .map(p => (
                  <option key={p.id} value={p.id}>{p.titulo}</option>
                ))}
            </select>
          )}

          {/* Filtro por Status */}
          <div className="flex items-center rounded-xl border border-border bg-background p-1 text-xs font-semibold">
            <button
              onClick={() => setFiltroStatus('todos')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${filtroStatus === 'todos' ? 'bg-primary text-primary-foreground font-bold shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              Todos
            </button>
            <button
              onClick={() => setFiltroStatus('pendente')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${filtroStatus === 'pendente' ? 'bg-amber-500 text-white font-bold shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              Pendentes
            </button>
            <button
              onClick={() => setFiltroStatus('respondeu')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${filtroStatus === 'respondeu' ? 'bg-emerald-600 text-white font-bold shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              Respondidos
            </button>
          </div>
        </div>

        {/* Exportar Excel */}
        <button
          onClick={handleExportarExcel}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold text-foreground transition-all cursor-pointer shadow-sm"
        >
          <Download className="h-4 w-4 text-primary" /> Exportar Planilha
        </button>
      </div>

      {/* Tabela de Participantes */}
      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 border-b border-border text-xs uppercase font-extrabold text-muted-foreground tracking-wider">
              <tr>
                <th className="p-4 w-16 text-center">Nº</th>
                <th className="p-4">Atleta</th>
                <th className="p-4">Contato</th>
                <th className="p-4">CPF</th>
                <th className="p-4">Corrida / Objeto</th>
                <th className="p-4">Prova / Camisa</th>
                <th className="p-4 text-center">Pesquisa</th>
                <th className="p-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-muted-foreground">
                    <div className="flex items-center justify-center gap-2">
                      <Clock className="h-5 w-5 animate-spin text-primary" />
                      Carregando participantes...
                    </div>
                  </td>
                </tr>
              ) : participantes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-muted-foreground">
                    Nenhum participante encontrado com os filtros aplicados.
                  </td>
                </tr>
              ) : (
                participantes.map((p) => {
                  const peito = p.dados_extras?.peito || p.dados_extras?.num || '-'
                  const distancia = p.dados_extras?.distancia || '5KM'
                  const camisa = p.dados_extras?.camisa || '-'

                  return (
                    <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                      <td className="p-4 text-center font-mono font-bold text-xs text-muted-foreground">
                        #{peito}
                      </td>
                      <td className="p-4 font-bold text-foreground">
                        {p.nome}
                        {p.dados_extras?.equipe && (
                          <span className="block text-xs font-normal text-muted-foreground">
                            🏅 {p.dados_extras.equipe}
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-xs font-mono">
                        {p.telefone ? (
                          <span className="font-semibold text-foreground flex items-center gap-1">
                            <Phone className="h-3 w-3 text-emerald-500" /> {p.telefone}
                          </span>
                        ) : (
                          <span className="text-muted-foreground/60 italic">Sem telefone</span>
                        )}
                        {p.email && <span className="block text-muted-foreground truncate max-w-[160px]">{p.email}</span>}
                      </td>
                      <td className="p-4 text-xs font-mono text-muted-foreground">
                        {p.cpf ? p.cpf : <span className="italic text-muted-foreground/50">-</span>}
                      </td>
                      <td className="p-4 text-xs font-medium text-foreground">
                        {p.objeto_nome || '-'}
                      </td>
                      <td className="p-4 text-xs">
                        <span className="font-bold text-foreground">{distancia}</span>
                        <span className="text-muted-foreground block text-[11px]">Camisa {camisa}</span>
                      </td>
                      <td className="p-4 text-center">
                        {p.respondeu ? (
                          <div className="inline-flex items-center gap-1.5 justify-center">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Respondido
                            </span>
                            <button
                              onClick={() => handleExcluirResposta(p)}
                              title="Excluir resposta (voltar para Pendente)"
                              className="p-1 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : p.status_whatsapp === 'lido' ? (
                          <button
                            type="button"
                            onClick={() => handleAbrirTimeline(p)}
                            title={`Lido no WhatsApp em ${p.lido_em ? new Date(p.lido_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''} (Clique para ver histórico)`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-600 border border-blue-500/20 hover:bg-blue-500/20 transition-all cursor-pointer"
                          >
                            <CheckCheck className="h-3.5 w-3.5" /> Lido no Zap
                          </button>
                        ) : p.status_whatsapp === 'entregue' ? (
                          <button
                            type="button"
                            onClick={() => handleAbrirTimeline(p)}
                            title="Entregue no celular (ainda não abriu a conversa)"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-all cursor-pointer"
                          >
                            <CheckCheck className="h-3.5 w-3.5 text-muted-foreground/60" /> Entregue
                          </button>
                        ) : p.ja_notificado || p.status_whatsapp === 'enviado' ? (
                          <button
                            type="button"
                            onClick={() => handleAbrirTimeline(p)}
                            title={`Enviado em ${p.notificado_em ? new Date(p.notificado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20 hover:bg-amber-500/20 transition-all cursor-pointer"
                          >
                            <Clock className="h-3.5 w-3.5" /> Enviado
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-muted/50 text-muted-foreground/60 border border-border/40">
                            Pendente
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAbrirTimeline(p)}
                            className="p-2 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 transition-colors cursor-pointer"
                            title="Ver Linha do Tempo e histórico de mensagens deste atleta"
                          >
                            <History className="h-4 w-4" />
                          </button>
                          {p.telefone && (
                            <button
                              onClick={() => handleAbrirEnvioIndividual(p)}
                              className="p-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 transition-colors cursor-pointer"
                              title="Enviar pesquisa via WhatsApp"
                            >
                              <MessageSquare className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            onClick={() => handleEditarParticipante(p)}
                            className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                            title="Editar dados do atleta"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleExcluirParticipante(p.id, p.nome)}
                            className="p-2 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                            title="Excluir atleta"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: EDITAR / CRIAR PARTICIPANTE */}
      {modalEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-lg font-black text-foreground">
                {participanteAtual.id ? 'Editar Atleta' : 'Novo Participante'}
              </h3>
              <button onClick={() => setModalEditOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarParticipante} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold uppercase text-muted-foreground mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={participanteAtual.nome || ''}
                  onChange={e => setParticipanteAtual(prev => ({ ...prev, nome: e.target.value }))}
                  placeholder="Nome do atleta"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-muted-foreground mb-1">Corrida / Projeto *</label>
                <select
                  required
                  value={participanteAtual.objeto_id || ''}
                  onChange={e => setParticipanteAtual(prev => ({ ...prev, objeto_id: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Selecione o Projeto / Corrida...</option>
                  {objetos.map(o => (
                    <option key={o.id} value={o.id}>{o.nome}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-muted-foreground mb-1">CPF</label>
                  <input
                    type="text"
                    value={participanteAtual.cpf || ''}
                    onChange={e => setParticipanteAtual(prev => ({ ...prev, cpf: e.target.value }))}
                    placeholder="000.000.000-00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground font-mono focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-muted-foreground mb-1">Celular / WhatsApp</label>
                  <input
                    type="text"
                    value={participanteAtual.telefone || ''}
                    onChange={e => setParticipanteAtual(prev => ({ ...prev, telefone: e.target.value }))}
                    placeholder="(00) 00000-0000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground font-mono focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-muted-foreground mb-1">Nº Peito</label>
                  <input
                    type="text"
                    value={participanteAtual.dados_extras?.peito || participanteAtual.dados_extras?.num || ''}
                    onChange={e => setParticipanteAtual(prev => ({
                      ...prev,
                      dados_extras: { ...prev.dados_extras, peito: e.target.value }
                    }))}
                    placeholder="Ex: 105"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground font-mono focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-muted-foreground mb-1">Distância</label>
                  <input
                    type="text"
                    value={participanteAtual.dados_extras?.distancia || '5KM'}
                    onChange={e => setParticipanteAtual(prev => ({
                      ...prev,
                      dados_extras: { ...prev.dados_extras, distancia: e.target.value }
                    }))}
                    placeholder="5KM"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-muted-foreground mb-1">Camisa</label>
                  <input
                    type="text"
                    value={participanteAtual.dados_extras?.camisa || 'M'}
                    onChange={e => setParticipanteAtual(prev => ({
                      ...prev,
                      dados_extras: { ...prev.dados_extras, camisa: e.target.value }
                    }))}
                    placeholder="P, M, G..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-muted-foreground mb-1">Equipe / Assessoria</label>
                <input
                  type="text"
                  value={participanteAtual.dados_extras?.equipe || ''}
                  onChange={e => setParticipanteAtual(prev => ({
                    ...prev,
                    dados_extras: { ...prev.dados_extras, equipe: e.target.value }
                  }))}
                  placeholder="Nome da equipe ou assessoria"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setModalEditOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border bg-card hover:bg-muted text-sm font-semibold text-foreground cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoPart}
                  className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold shadow-md shadow-primary/20 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {salvandoPart ? 'Salvando...' : 'Salvar Atleta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ENVIO INDIVIDUAL */}
      {modalEnvioIndividualOpen && partParaEnvio && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className={`w-full ${provedorAtivo === 'coexy' ? 'max-w-lg max-h-[90vh] overflow-y-auto' : 'max-w-md'} rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4`}>
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-black text-foreground flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-emerald-500" /> Enviar Pesquisa via WhatsApp
                </h3>
                <p className="text-xs text-muted-foreground">Destinatário: <strong>{partParaEnvio.nome}</strong></p>
              </div>
              <button onClick={() => setModalEnvioIndividualOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="bg-muted/40 px-3 py-2 rounded-xl border border-border flex items-center gap-2">
                  <span className="text-muted-foreground">Telefone:</span>
                  <strong className="font-mono text-foreground font-bold">{partParaEnvio.telefone}</strong>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border font-bold text-[11px] ${
                  provedorAtivo === 'coexy'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300'
                }`}>
                  <Radio className="h-3.5 w-3.5" />
                  {provedorAtivo === 'coexy' ? 'Meta Oficial (Coexy)' : 'Z-API'}
                </span>
              </div>

              {provedorAtivo === 'coexy' ? (
                <div className="space-y-3">
                  {!CoexyService.isCanalPronto(configSistema) && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
                      <span>Canal Coexy ainda não conectado.</span>
                      <Link to="/admin/whatsapp" className="underline font-bold shrink-0">
                        Configurar
                      </Link>
                    </div>
                  )}

                  {/* Status da Janela 24h + Seletor Template vs Texto Livre */}
                  <div className="p-3 rounded-xl bg-muted/40 border border-border space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-foreground flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        Regra Janela 24h Meta:
                      </span>
                      {verificandoJanela24h ? (
                        <span className="text-muted-foreground">Verificando...</span>
                      ) : janela24hInd ? (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                          Aberta até {new Date(janela24hInd.janela_aberta_ate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                          Fechada (exige Template)
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setCoexyModoIndividual('template')}
                        className={`px-3 py-2 rounded-xl border font-bold text-center cursor-pointer transition-all ${
                          coexyModoIndividual === 'template'
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-card border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Template Oficial
                      </button>
                      <button
                        type="button"
                        disabled={!janela24hInd}
                        onClick={() => setCoexyModoIndividual('text')}
                        className={`px-3 py-2 rounded-xl border font-bold text-center transition-all ${
                          coexyModoIndividual === 'text'
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-card border-border text-muted-foreground'
                        } ${!janela24hInd ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:text-foreground'}`}
                      >
                        Texto Livre (24h)
                      </button>
                    </div>
                  </div>

                  {coexyModoIndividual === 'template' ? (
                    <CoexyTemplateSelector
                      templates={metaTemplates}
                      carregandoTemplates={carregandoMetaTemplates}
                      onRecarregarTemplates={carregarMetaTemplates}
                      selectedTemplateName={coexyTplNameInd}
                      selectedTemplateLanguage={coexyTplLangInd}
                      paramsMap={coexyTplParamsInd}
                      onSelectTemplate={(tpl) => {
                        setCoexyTplNameInd(tpl.name)
                        setCoexyTplLangInd(tpl.language)
                        const vars = CoexyService.extrairVariaveisBody(tpl)
                        setCoexyTplParamsInd(
                          vars.map(v => ({
                            index: v.index,
                            parameterName: v.parameterName,
                            source: v.sugestaoSource,
                          }))
                        )
                      }}
                      onChangeParamsMap={setCoexyTplParamsInd}
                      participantePreview={partParaEnvio}
                      linkPesquisaPreview={
                        getPesquisaPorObjeto(partParaEnvio.objeto_id)?.token
                          ? `https://pesquisas-andorinhas.vercel.app/r/${getPesquisaPorObjeto(partParaEnvio.objeto_id)?.token}`
                          : 'https://pesquisas-andorinhas.vercel.app/'
                      }
                      nomeCorridaPreview={partParaEnvio.objeto_nome || 'Corrida de Rua'}
                    />
                  ) : (
                    <div>
                      <label className="block text-xs font-bold uppercase text-muted-foreground mb-1">
                        Texto Livre (dentro da janela de 24h):
                      </label>
                      <textarea
                        rows={4}
                        value={msgIndividual}
                        onChange={e => setMsgIndividual(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-xs focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold uppercase text-muted-foreground mb-1">Mensagem a ser enviada:</label>
                  <textarea
                    rows={4}
                    value={msgIndividual}
                    onChange={e => setMsgIndividual(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-xs focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              )}

              {statusEnvioIndividual && (
                <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  statusEnvioIndividual.sucesso ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' : 'bg-red-500/10 text-red-600 border border-red-500/20'
                }`}>
                  {statusEnvioIndividual.sucesso ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
                  <span>{statusEnvioIndividual.msg}</span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setModalEnvioIndividualOpen(false)}
                className="px-4 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold text-foreground cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleEnviarIndividual}
                disabled={enviandoIndividual}
                className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-md shadow-emerald-600/20 hover:opacity-90 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                {enviandoIndividual ? (
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {enviandoIndividual ? 'Disparando...' : 'Enviar Agora'}
              </button>
            </div>
          </div>
        </div>
      )}

    
      {/* ============================================================ */}
      {/* MODAL / GAVETA: LINHA DO TEMPO DO ATLETA (HISTÓRICO DISPAROS) */}
      {/* ============================================================ */}
      {modalTimelineOpen && timelineAtleta && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-card border-l border-border h-full w-full max-w-md p-6 shadow-2xl flex flex-col space-y-6 overflow-hidden">
            {/* Header da Timeline */}
            <div className="flex items-start justify-between border-b border-border pb-4">
              <div className="space-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary block">
                  Linha do Tempo de Comunicações
                </span>
                <h3 className="text-lg font-black text-foreground">{timelineAtleta.nome}</h3>
                <p className="text-xs text-muted-foreground font-mono">
                  {timelineAtleta.telefone || 'Sem telefone'} • Peito #{timelineAtleta.dados_extras?.peito || timelineAtleta.dados_extras?.num || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalTimelineOpen(false)}
                className="p-1.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Conteúdo da Timeline */}
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {carregandoTimeline ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-primary" />
                  Carregando histórico do atleta...
                </div>
              ) : historicoTimeline.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground bg-muted/30 rounded-2xl border border-border">
                  Nenhuma mensagem registrada ainda para este atleta.
                </div>
              ) : (
                historicoTimeline.map((item, idx) => (
                  <div key={idx} className="p-4 rounded-2xl border border-border bg-muted/20 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-foreground">{item.campanha_nome}</span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {new Date(item.enviado_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    {item.mensagem_texto && (
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-foreground leading-relaxed">
                        <span className="text-[10px] font-extrabold text-emerald-600 uppercase block mb-1">Texto Enviado:</span>
                        {item.mensagem_texto}
                      </div>
                    )}

                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Disparo Z-API:</span>
                        <span className="font-mono font-semibold text-foreground">
                          {new Date(item.enviado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Entregue no Celular:</span>
                        <span className="font-mono font-semibold text-foreground">
                          {item.entregue_em ? new Date(item.entregue_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Pendente'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between p-2 rounded-lg bg-blue-500/10 text-blue-600 font-bold border border-blue-500/20">
                        <span className="flex items-center gap-1.5">
                          <CheckCheck className="h-3.5 w-3.5" /> Lido no WhatsApp:
                        </span>
                        <span className="font-mono">
                          {item.lido_em ? new Date(item.lido_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Ainda não visualizado'}
                        </span>
                      </div>

                      {item.respondeu && (
                        <div className="flex items-center justify-between p-2 rounded-lg bg-emerald-500/10 text-emerald-600 font-bold border border-emerald-500/20">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Formulário Respondido:
                          </span>
                          <span className="font-mono">
                            {item.respondeu_em ? new Date(item.respondeu_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Sim'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Rodapé da Gaveta */}
            <div className="border-t border-border pt-4 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Total de disparos: <strong>{historicoTimeline.length}</strong></span>
              <button
                type="button"
                onClick={() => setModalTimelineOpen(false)}
                className="px-4 py-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
