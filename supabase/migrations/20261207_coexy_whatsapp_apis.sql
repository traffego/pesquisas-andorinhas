-- ============================================================
-- MIGRATION: SUPORTE MULTI-API WHATSAPP (Z-API vs META OFICIAL / COEXY)
-- ============================================================

-- 1. Configuração Global de APIs WhatsApp (metadados seguros visíveis ao Admin autenticado)
CREATE TABLE IF NOT EXISTS public.config_whatsapp_sistema (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provedor_ativo TEXT NOT NULL DEFAULT 'zapi' CHECK (provedor_ativo IN ('zapi', 'coexy')),

  -- Flags e hints seguros (nunca expõem chaves reais ao browser)
  coexy_api_key_configurada BOOLEAN NOT NULL DEFAULT false,
  coexy_api_key_hint TEXT,
  coexy_channel_token_configurado BOOLEAN NOT NULL DEFAULT false,
  coexy_hmac_secret_configurado BOOLEAN NOT NULL DEFAULT false,

  -- Estado do Canal Coexy / Coexistência
  coexy_channel_id TEXT,
  coexy_channel_name TEXT,
  coexy_channel_status TEXT CHECK (coexy_channel_status IN ('pending', 'active', 'disconnected', 'suspended')),
  coexy_connect_url TEXT,
  coexy_display_phone_number TEXT,
  coexy_phone_number_id TEXT,
  coexy_waba_id TEXT,
  coexy_channel_token_expires_at TIMESTAMPTZ,

  -- Coexistência (WhatsApp Business App + Cloud API)
  coexy_coexistence_enabled BOOLEAN NOT NULL DEFAULT false,
  coexy_sync_deadline TIMESTAMPTZ,
  coexy_contacts_sync_requested_at TIMESTAMPTZ,
  coexy_history_sync_requested_at TIMESTAMPTZ,

  -- Conformidade, Verificação, Pagamento e Saúde Meta
  coexy_verification_status TEXT,
  coexy_verification_url TEXT,
  coexy_payment_configured BOOLEAN,
  coexy_quality_rating TEXT,
  coexy_messaging_limit_tier TEXT,
  coexy_health_state TEXT,

  -- Webhook Coexy
  coexy_webhook_id TEXT,
  coexy_webhook_url TEXT,
  coexy_webhook_ativo BOOLEAN NOT NULL DEFAULT false,

  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.config_whatsapp_sistema (provedor_ativo)
SELECT 'zapi'
WHERE NOT EXISTS (SELECT 1 FROM public.config_whatsapp_sistema);

ALTER TABLE public.config_whatsapp_sistema ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins autenticados leem config whatsapp" ON public.config_whatsapp_sistema;
CREATE POLICY "Admins autenticados leem config whatsapp"
ON public.config_whatsapp_sistema
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Admins autenticados atualizam provedor whatsapp" ON public.config_whatsapp_sistema;
CREATE POLICY "Admins autenticados atualizam provedor whatsapp"
ON public.config_whatsapp_sistema
FOR UPDATE
TO authenticated
USING ((SELECT auth.uid()) IS NOT NULL)
WITH CHECK ((SELECT auth.uid()) IS NOT NULL);


-- 2. Cofre Privado de Segredos Coexy (ACESSO EXCLUSIVO DE SERVICE_ROLE VIA EDGE FUNCTIONS)
CREATE TABLE IF NOT EXISTS public.config_coexy_secrets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  api_key TEXT,
  channel_token TEXT,
  hmac_secret TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.config_coexy_secrets (api_key, channel_token, hmac_secret)
SELECT NULL, NULL, NULL
WHERE NOT EXISTS (SELECT 1 FROM public.config_coexy_secrets);

-- RLS ativo sem nenhuma política = bloqueio total a anon e authenticated
ALTER TABLE public.config_coexy_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.config_coexy_secrets FROM anon, authenticated;


-- 3. Controle de Janela de 24h (Meta Cloud API) por telefone
CREATE TABLE IF NOT EXISTS public.whatsapp_contatos_janela (
  telefone TEXT PRIMARY KEY,
  phone_number_id TEXT,
  nome_perfil TEXT,
  ultimo_wamid TEXT,
  ultima_mensagem_recebida_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  janela_aberta_ate TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_contatos_janela ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins autenticados consultam janelas 24h" ON public.whatsapp_contatos_janela;
CREATE POLICY "Admins autenticados consultam janelas 24h"
ON public.whatsapp_contatos_janela
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_whatsapp_janela_expiracao
  ON public.whatsapp_contatos_janela (janela_aberta_ate);


-- 4. Log de Idempotência de Webhooks Coexy (somente Edge Functions)
CREATE TABLE IF NOT EXISTS public.coexy_webhook_entregas (
  webhook_id TEXT PRIMARY KEY,
  evento TEXT,
  recebido_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.coexy_webhook_entregas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coexy_webhook_entregas FROM anon, authenticated;


-- 5. Evolução de disparo_campanha para suportar templates oficiais da Meta
ALTER TABLE public.disparo_campanha
  ADD COLUMN IF NOT EXISTS provedor TEXT NOT NULL DEFAULT 'zapi' CHECK (provedor IN ('zapi', 'coexy')),
  ADD COLUMN IF NOT EXISTS coexy_template_name TEXT,
  ADD COLUMN IF NOT EXISTS coexy_template_language TEXT DEFAULT 'pt_BR',
  ADD COLUMN IF NOT EXISTS coexy_template_params JSONB DEFAULT '[]'::jsonb;


-- 6. Evolução de disparo_whatsapp_log para métricas de custo/status Meta e histórico unificado
ALTER TABLE public.disparo_whatsapp_log
  ADD COLUMN IF NOT EXISTS provedor TEXT NOT NULL DEFAULT 'zapi' CHECK (provedor IN ('zapi', 'coexy')),
  ADD COLUMN IF NOT EXISTS event_timestamp TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pricing_category TEXT,
  ADD COLUMN IF NOT EXISTS billable BOOLEAN,
  ADD COLUMN IF NOT EXISTS pricing_type TEXT,
  ADD COLUMN IF NOT EXISTS canal_id TEXT;

CREATE INDEX IF NOT EXISTS idx_disparo_log_provedor
  ON public.disparo_whatsapp_log (provedor);

CREATE INDEX IF NOT EXISTS idx_disparo_log_campanha_provedor
  ON public.disparo_whatsapp_log (campanha_id, provedor);
