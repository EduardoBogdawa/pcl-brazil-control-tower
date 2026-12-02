/*
# Avisos do time e verificação de links

1. Novas tabelas
- `ct_announcements`: avisos publicados pelo time e exibidos no topo da Control Tower para todos.
  - `id` (uuid, chave primária)
  - `message` (texto, 1 a 200 caracteres)
  - `tone` (info | warning | critical): cor do aviso
  - `expires_at` (timestamp): o aviso some sozinho depois dessa data
  - `created_at`, `deleted_at` (remoção sem perda: só marca a data)
- `ct_link_health`: resultado da verificação diária dos links dos painéis.
  - `url` (texto, chave primária)
  - `status` (código HTTP recebido, nulo quando o site não respondeu)
  - `state` (ok | down | unreachable)
  - `ever_ok` (o link já respondeu alguma vez; evita alarme falso para sites só da rede interna)
  - `checked_at` (quando foi verificado)

2. Segurança
- RLS ativo nas duas tabelas.
- `ct_announcements`: leitura, criação e atualização liberadas para o app (mesmo modelo compartilhado de `ct_panels`, sem login no banco). Sem DELETE: remoção é por `deleted_at`.
- `ct_link_health`: somente leitura para o app; apenas a função de servidor (service_role) grava.

3. Observações
1. Tudo é idempotente e pode ser reaplicado.
*/

CREATE TABLE IF NOT EXISTS ct_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 200),
  tone text NOT NULL DEFAULT 'info' CHECK (tone IN ('info', 'warning', 'critical')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 day'),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS ct_announcements_active_idx ON ct_announcements (expires_at) WHERE deleted_at IS NULL;

ALTER TABLE ct_announcements ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON ct_announcements TO anon, authenticated;

DROP POLICY IF EXISTS "public_select_announcements" ON ct_announcements;
CREATE POLICY "public_select_announcements" ON ct_announcements FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "public_insert_announcements" ON ct_announcements;
CREATE POLICY "public_insert_announcements" ON ct_announcements FOR INSERT TO anon, authenticated WITH CHECK (deleted_at IS NULL);
DROP POLICY IF EXISTS "public_update_announcements" ON ct_announcements;
CREATE POLICY "public_update_announcements" ON ct_announcements FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS ct_link_health (
  url text PRIMARY KEY CHECK (char_length(url) <= 2000),
  status integer,
  state text NOT NULL CHECK (state IN ('ok', 'down', 'unreachable')),
  ever_ok boolean NOT NULL DEFAULT false,
  checked_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ct_link_health ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON ct_link_health TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ct_link_health TO service_role;

DROP POLICY IF EXISTS "public_select_link_health" ON ct_link_health;
CREATE POLICY "public_select_link_health" ON ct_link_health FOR SELECT TO anon, authenticated USING (true);
