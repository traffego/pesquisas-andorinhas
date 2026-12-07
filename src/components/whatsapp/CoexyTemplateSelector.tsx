import React, { useMemo } from 'react'
import { CoexyService, type MetaTemplate } from '../../services/coexy'
import type { CoexyTemplateParamMap, CoexyVariavelSource, Participante } from '../../services/db'
import { CheckCheck, FileText, RefreshCw, AlertTriangle } from 'lucide-react'

interface CoexyTemplateSelectorProps {
  templates: MetaTemplate[]
  carregandoTemplates: boolean
  onRecarregarTemplates: () => void
  selectedTemplateName: string
  selectedTemplateLanguage: string
  paramsMap: CoexyTemplateParamMap[]
  onSelectTemplate: (tpl: MetaTemplate) => void
  onChangeParamsMap: (novo: CoexyTemplateParamMap[]) => void
  participantePreview?: Participante
  linkPesquisaPreview: string
  nomeCorridaPreview: string
}

const OPCOES_VARIAVEL: Array<{ value: CoexyVariavelSource; label: string }> = [
  { value: 'primeiro_nome', label: 'Primeiro Nome ({{primeiro_nome}})' },
  { value: 'nome', label: 'Nome Completo ({{nome}})' },
  { value: 'corrida', label: 'Nome da Corrida/Projeto ({{corrida}})' },
  { value: 'link', label: 'Link Oficial da Pesquisa ({{link}})' },
  { value: 'distancia', label: 'Distância / Prova ({{distancia}})' },
  { value: 'peito', label: 'Número de Peito ({{peito}})' },
  { value: 'fixo', label: 'Texto Fixo Personalizado' },
]

export const CoexyTemplateSelector: React.FC<CoexyTemplateSelectorProps> = ({
  templates,
  carregandoTemplates,
  onRecarregarTemplates,
  selectedTemplateName,
  selectedTemplateLanguage,
  paramsMap,
  onSelectTemplate,
  onChangeParamsMap,
  participantePreview,
  linkPesquisaPreview,
  nomeCorridaPreview,
}) => {
  const aprovados = useMemo(
    () => templates.filter(t => t.status === 'APPROVED'),
    [templates]
  )

  const templateAtivo = useMemo(
    () =>
      aprovados.find(
        t => t.name === selectedTemplateName && (!selectedTemplateLanguage || t.language === selectedTemplateLanguage)
      ) || null,
    [aprovados, selectedTemplateName, selectedTemplateLanguage]
  )

  const variaveis = useMemo(
    () => (templateAtivo ? CoexyService.extrairVariaveisBody(templateAtivo) : []),
    [templateAtivo]
  )

  const exemploAtleta: Participante = participantePreview || {
    id: 'preview',
    objeto_id: 'preview',
    nome: 'Lucas Silva',
    cpf: null,
    telefone: '(21) 98161-2199',
    email: null,
    dados_extras: { peito: '421', distancia: '10KM' },
  }

  const previewRenderizado = useMemo(() => {
    if (!templateAtivo) return ''
    return CoexyService.renderizarPreviewTemplate(
      templateAtivo,
      paramsMap,
      exemploAtleta,
      linkPesquisaPreview,
      nomeCorridaPreview,
    )
  }, [templateAtivo, paramsMap, exemploAtleta, linkPesquisaPreview, nomeCorridaPreview])

  const handleAlterarParam = (
    index: number,
    parameterName: string | undefined,
    source: CoexyVariavelSource,
    fixedValue?: string,
  ) => {
    const semAtual = paramsMap.filter(p =>
      parameterName ? p.parameterName !== parameterName : p.index !== index
    )
    onChangeParamsMap([
      ...semAtual,
      { index, parameterName, source, fixedValue },
    ].sort((a, b) => a.index - b.index))
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-extrabold text-foreground uppercase tracking-wider flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-emerald-600" />
            Template Oficial Aprovado (Meta):
          </label>
          <button
            type="button"
            onClick={onRecarregarTemplates}
            disabled={carregandoTemplates}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${carregandoTemplates ? 'animate-spin' : ''}`} />
            {carregandoTemplates ? 'Atualizando...' : 'Atualizar Lista'}
          </button>
        </div>

        {aprovados.length === 0 ? (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Nenhum template com status <code className="font-mono">APPROVED</code> foi encontrado na WABA conectada. Crie e aprove um template no painel da Coexy/Meta antes de disparar campanhas frias.
            </span>
          </div>
        ) : (
          <select
            value={templateAtivo ? `${templateAtivo.name}::${templateAtivo.language}` : ''}
            onChange={e => {
              const [name, lang] = e.target.value.split('::')
              const found = aprovados.find(t => t.name === name && t.language === lang)
              if (found) onSelectTemplate(found)
            }}
            className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm font-bold text-foreground cursor-pointer"
          >
            <option value="">Selecione um template aprovado...</option>
            {aprovados.map(t => (
              <option key={`${t.name}::${t.language}`} value={`${t.name}::${t.language}`}>
                {t.name} ({t.language} • {t.category})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Mapeamento de Variáveis do Template */}
      {templateAtivo && variaveis.length > 0 && (
        <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-3">
          <p className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
            Preenchimento das Variáveis do Template
          </p>
          <div className="space-y-2">
            {variaveis.map(v => {
              const atual = paramsMap.find(p =>
                v.parameterName ? p.parameterName === v.parameterName : p.index === v.index
              )
              const currentSource = atual?.source || v.sugestaoSource

              return (
                <div
                  key={v.token}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-background p-2.5 rounded-xl border border-border"
                >
                  <span className="sm:col-span-3 font-mono text-xs font-black text-primary">
                    {v.token}
                  </span>
                  <select
                    value={currentSource}
                    onChange={e =>
                      handleAlterarParam(
                        v.index,
                        v.parameterName,
                        e.target.value as CoexyVariavelSource,
                        atual?.fixedValue,
                      )
                    }
                    className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-border bg-card text-xs font-bold text-foreground cursor-pointer"
                  >
                    {OPCOES_VARIAVEL.map(op => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>
                  {currentSource === 'fixo' && (
                    <input
                      type="text"
                      value={atual?.fixedValue || ''}
                      onChange={e =>
                        handleAlterarParam(v.index, v.parameterName, 'fixo', e.target.value)
                      }
                      placeholder="Texto fixo..."
                      className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-border bg-card text-xs"
                    />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Preview no Balão WhatsApp */}
      {templateAtivo && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-2 shadow-xs">
          <div className="flex items-center justify-between text-[11px] text-emerald-800 dark:text-emerald-300 font-bold border-b border-emerald-500/20 pb-1.5">
            <span>Para: {exemploAtleta.nome}</span>
            <span className="font-mono text-[10px]">Meta Template • {templateAtivo.category}</span>
          </div>
          <p className="text-xs text-foreground font-sans leading-relaxed whitespace-pre-wrap">
            {previewRenderizado}
          </p>
          <div className="flex items-center justify-end gap-1 text-[10px] text-emerald-700/80 dark:text-emerald-400 font-mono pt-1">
            <span>{new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
            <CheckCheck className="h-3.5 w-3.5 text-blue-500" />
          </div>
        </div>
      )}
    </div>
  )
}
