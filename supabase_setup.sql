-- ============================================================================
-- SAS4ERP — Complete Multi-Tenant PostgreSQL Schema & Row Level Security (RLS)
-- Paste this entire file into: Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================
-- Guarantees:
-- 1. Every Holding company gets its own isolated workspace & tenant_code.
-- 2. All 16 ERP modules + Companies + Projects + POs + Audit Logs are strictly
--    isolated per holding_id at the PostgreSQL engine level via RLS.
-- 3. No client can ever read or modify another Holding's records.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.users (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.holdings (
  id TEXT PRIMARY KEY,
  tenant_code TEXT UNIQUE,
  isolation_mode TEXT NOT NULL DEFAULT 'ISOLATED_TENANT',
  subscription_plan TEXT NOT NULL DEFAULT 'TRIAL_14D',
  owner_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_ku TEXT,
  name_ar TEXT,
  chairman_name TEXT,
  chairman_email TEXT,
  legal_reg_no TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  total_revenue_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_expenses_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tenant_members (
  id TEXT PRIMARY KEY,
  holding_id TEXT NOT NULL REFERENCES public.holdings(id) ON DELETE CASCADE,
  user_uid TEXT REFERENCES public.users(uid) ON DELETE SET NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'MEMBER',
  invited_by_uid TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.companies (
  id TEXT PRIMARY KEY,
  holding_id TEXT NOT NULL REFERENCES public.holdings(id) ON DELETE CASCADE,
  owner_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  name_ku TEXT,
  name_ar TEXT,
  sector TEXT,
  general_manager TEXT,
  gm_phone TEXT,
  annual_budget_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  spent_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  employee_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.projects (
  id TEXT PRIMARY KEY,
  holding_id TEXT NOT NULL REFERENCES public.holdings(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  owner_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  name_ku TEXT,
  name_ar TEXT,
  location TEXT,
  manager TEXT,
  budget_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  spent_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  progress INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id TEXT PRIMARY KEY,
  holding_id TEXT NOT NULL REFERENCES public.holdings(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  owner_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  po_number TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  purpose TEXT,
  total_amount_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  requested_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_OWNER_APPROVAL',
  owner_decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id TEXT PRIMARY KEY,
  holding_id TEXT NOT NULL REFERENCES public.holdings(id) ON DELETE CASCADE,
  owner_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.holding_module_records (
  id TEXT PRIMARY KEY,
  holding_id TEXT NOT NULL REFERENCES public.holdings(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  record_count INTEGER NOT NULL DEFAULT 0,
  payload_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by_uid TEXT REFERENCES public.users(uid) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast per-holding isolation queries
CREATE INDEX IF NOT EXISTS idx_holdings_owner_uid ON public.holdings(owner_uid);
CREATE INDEX IF NOT EXISTS idx_tenant_members_holding ON public.tenant_members(holding_id);
CREATE INDEX IF NOT EXISTS idx_tenant_members_email ON public.tenant_members(lower(email));
CREATE INDEX IF NOT EXISTS idx_tenant_members_user_uid ON public.tenant_members(user_uid);
CREATE INDEX IF NOT EXISTS idx_companies_holding ON public.companies(holding_id);
CREATE INDEX IF NOT EXISTS idx_projects_holding ON public.projects(holding_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_holding ON public.purchase_orders(holding_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_holding ON public.activity_logs(holding_id);
CREATE INDEX IF NOT EXISTS idx_module_records_holding ON public.holding_module_records(holding_id);

-- ============================================================================
-- SECURITY DEFINER HELPERS (Prevent RLS recursion & enforce tenant isolation)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sas_is_holding_member(target_holding_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.holdings h
    WHERE h.id = target_holding_id
      AND h.owner_uid = auth.uid()::text
  )
  OR EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.holding_id = target_holding_id
      AND (
        tm.user_uid = auth.uid()::text
        OR lower(tm.email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.sas_is_holding_admin(target_holding_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.holdings h
    WHERE h.id = target_holding_id
      AND h.owner_uid = auth.uid()::text
  )
  OR EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.holding_id = target_holding_id
      AND tm.role IN ('HOLDING_OWNER', 'HOLDING_ADMIN')
      AND (
        tm.user_uid = auth.uid()::text
        OR lower(tm.email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      )
  );
$$;

-- ============================================================================
-- ENABLE ROW LEVEL SECURITY ON ALL 8 TABLES
-- ============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holdings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holding_module_records ENABLE ROW LEVEL SECURITY;

-- Drop existing policies safely so this script can be re-run idempotently
DROP POLICY IF EXISTS "users_self_all" ON public.users;
DROP POLICY IF EXISTS "holdings_member_select" ON public.holdings;
DROP POLICY IF EXISTS "holdings_owner_insert" ON public.holdings;
DROP POLICY IF EXISTS "holdings_admin_update" ON public.holdings;
DROP POLICY IF EXISTS "holdings_owner_delete" ON public.holdings;
DROP POLICY IF EXISTS "tenant_members_select" ON public.tenant_members;
DROP POLICY IF EXISTS "tenant_members_admin_insert" ON public.tenant_members;
DROP POLICY IF EXISTS "tenant_members_admin_or_self_update" ON public.tenant_members;
DROP POLICY IF EXISTS "tenant_members_admin_delete" ON public.tenant_members;
DROP POLICY IF EXISTS "companies_tenant_all" ON public.companies;
DROP POLICY IF EXISTS "projects_tenant_all" ON public.projects;
DROP POLICY IF EXISTS "purchase_orders_tenant_all" ON public.purchase_orders;
DROP POLICY IF EXISTS "activity_logs_tenant_all" ON public.activity_logs;
DROP POLICY IF EXISTS "module_records_tenant_all" ON public.holding_module_records;

-- 1. users: strictly own profile
CREATE POLICY "users_self_all"
  ON public.users
  FOR ALL
  TO authenticated
  USING (uid = auth.uid()::text)
  WITH CHECK (uid = auth.uid()::text);

-- 2. holdings: isolated per owner & invited members
CREATE POLICY "holdings_member_select"
  ON public.holdings
  FOR SELECT
  TO authenticated
  USING (public.sas_is_holding_member(id));

CREATE POLICY "holdings_owner_insert"
  ON public.holdings
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_uid = auth.uid()::text);

CREATE POLICY "holdings_admin_update"
  ON public.holdings
  FOR UPDATE
  TO authenticated
  USING (public.sas_is_holding_admin(id))
  WITH CHECK (public.sas_is_holding_admin(id));

CREATE POLICY "holdings_owner_delete"
  ON public.holdings
  FOR DELETE
  TO authenticated
  USING (owner_uid = auth.uid()::text);

-- 3. tenant_members: scoped to holding
CREATE POLICY "tenant_members_select"
  ON public.tenant_members
  FOR SELECT
  TO authenticated
  USING (
    public.sas_is_holding_member(holding_id)
    OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

CREATE POLICY "tenant_members_admin_insert"
  ON public.tenant_members
  FOR INSERT
  TO authenticated
  WITH CHECK (public.sas_is_holding_admin(holding_id));

CREATE POLICY "tenant_members_admin_or_self_update"
  ON public.tenant_members
  FOR UPDATE
  TO authenticated
  USING (
    public.sas_is_holding_admin(holding_id)
    OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  )
  WITH CHECK (
    public.sas_is_holding_admin(holding_id)
    OR (
      lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      AND user_uid = auth.uid()::text
    )
  );

CREATE POLICY "tenant_members_admin_delete"
  ON public.tenant_members
  FOR DELETE
  TO authenticated
  USING (public.sas_is_holding_admin(holding_id));

-- 4-8. Operational tables: strictly isolated by holding_id
CREATE POLICY "companies_tenant_all"
  ON public.companies
  FOR ALL
  TO authenticated
  USING (public.sas_is_holding_member(holding_id))
  WITH CHECK (public.sas_is_holding_member(holding_id));

CREATE POLICY "projects_tenant_all"
  ON public.projects
  FOR ALL
  TO authenticated
  USING (public.sas_is_holding_member(holding_id))
  WITH CHECK (public.sas_is_holding_member(holding_id));

CREATE POLICY "purchase_orders_tenant_all"
  ON public.purchase_orders
  FOR ALL
  TO authenticated
  USING (public.sas_is_holding_member(holding_id))
  WITH CHECK (public.sas_is_holding_member(holding_id));

CREATE POLICY "activity_logs_tenant_all"
  ON public.activity_logs
  FOR ALL
  TO authenticated
  USING (public.sas_is_holding_member(holding_id))
  WITH CHECK (public.sas_is_holding_member(holding_id));

CREATE POLICY "module_records_tenant_all"
  ON public.holding_module_records
  FOR ALL
  TO authenticated
  USING (public.sas_is_holding_member(holding_id))
  WITH CHECK (public.sas_is_holding_member(holding_id));

-- ============================================================================
-- KELEGRAM REALTIME TABLES (Instant Multi-Subsidiary Sync & Broadcasts)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.kelegram_channels (
  id TEXT PRIMARY KEY,
  holding_id TEXT NOT NULL REFERENCES public.holdings(id) ON DELETE CASCADE,
  channel_key TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'group',
  name TEXT NOT NULL,
  name_ku TEXT,
  name_ar TEXT,
  avatar TEXT NOT NULL DEFAULT '💬',
  avatar_bg TEXT,
  online_status TEXT,
  bio TEXT,
  username TEXT,
  phone TEXT,
  company_name TEXT,
  pinned_message TEXT,
  last_message_text TEXT,
  last_message_time TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  subscribers_count INTEGER NOT NULL DEFAULT 1,
  members_count INTEGER NOT NULL DEFAULT 1,
  created_by_uid TEXT REFERENCES public.users(uid) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (holding_id, channel_key)
);

CREATE TABLE IF NOT EXISTS public.kelegram_messages (
  id TEXT PRIMARY KEY,
  holding_id TEXT NOT NULL REFERENCES public.holdings(id) ON DELETE CASCADE,
  channel_key TEXT NOT NULL,
  client_msg_id TEXT NOT NULL,
  sender_uid TEXT,
  sender_name TEXT NOT NULL,
  sender_avatar TEXT,
  sender_role TEXT,
  text TEXT,
  timestamp_label TEXT,
  status TEXT NOT NULL DEFAULT 'sent',
  is_directive BOOLEAN NOT NULL DEFAULT FALSE,
  priority TEXT NOT NULL DEFAULT 'NORMAL',
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  views_count INTEGER NOT NULL DEFAULT 1,
  reply_to_json JSONB,
  reactions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  attachment_json JSONB,
  voice_note_json JSONB,
  sticker_json JSONB,
  bot_buttons_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (holding_id, client_msg_id)
);

CREATE TABLE IF NOT EXISTS public.kelegram_scheduled_messages (
  id TEXT PRIMARY KEY,
  holding_id TEXT NOT NULL REFERENCES public.holdings(id) ON DELETE CASCADE,
  channel_key TEXT NOT NULL,
  client_sched_id TEXT NOT NULL,
  sender_uid TEXT,
  sender_name TEXT NOT NULL,
  sender_avatar TEXT,
  sender_role TEXT,
  text TEXT NOT NULL,
  scheduled_for_ms BIGINT NOT NULL,
  is_directive BOOLEAN NOT NULL DEFAULT FALSE,
  priority TEXT NOT NULL DEFAULT 'NORMAL',
  reply_to_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (holding_id, client_sched_id)
);

-- Indexes for fast holding-scoped realtime queries
CREATE INDEX IF NOT EXISTS idx_kelegram_channels_holding ON public.kelegram_channels(holding_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_kelegram_messages_holding_channel ON public.kelegram_messages(holding_id, channel_key, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_kelegram_scheduled_holding ON public.kelegram_scheduled_messages(holding_id, scheduled_for_ms ASC);

-- Enable FULL replica identity so realtime DELETE events carry holding_id & keys
ALTER TABLE public.kelegram_channels REPLICA IDENTITY FULL;
ALTER TABLE public.kelegram_messages REPLICA IDENTITY FULL;
ALTER TABLE public.kelegram_scheduled_messages REPLICA IDENTITY FULL;

-- Enable Row Level Security on all Kelegram realtime tables
ALTER TABLE public.kelegram_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kelegram_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kelegram_scheduled_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kelegram_channels_tenant_all" ON public.kelegram_channels;
DROP POLICY IF EXISTS "kelegram_messages_tenant_all" ON public.kelegram_messages;
DROP POLICY IF EXISTS "kelegram_scheduled_tenant_all" ON public.kelegram_scheduled_messages;

CREATE POLICY "kelegram_channels_tenant_all"
  ON public.kelegram_channels
  FOR ALL
  TO authenticated
  USING (public.sas_is_holding_member(holding_id))
  WITH CHECK (public.sas_is_holding_member(holding_id));

CREATE POLICY "kelegram_messages_tenant_all"
  ON public.kelegram_messages
  FOR ALL
  TO authenticated
  USING (public.sas_is_holding_member(holding_id))
  WITH CHECK (public.sas_is_holding_member(holding_id));

CREATE POLICY "kelegram_scheduled_tenant_all"
  ON public.kelegram_scheduled_messages
  FOR ALL
  TO authenticated
  USING (public.sas_is_holding_member(holding_id))
  WITH CHECK (public.sas_is_holding_member(holding_id));

-- Publish Kelegram tables to Supabase Realtime idempotently
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'kelegram_channels'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.kelegram_channels;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'kelegram_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.kelegram_messages;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'kelegram_scheduled_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.kelegram_scheduled_messages;
  END IF;
END
$$;

