-- THRESHOLD H04 — Supabase schema for Live mode.
--
--   Arduino --USB serial--> bridge/threshold_bridge.py --bridge_sync()--> Supabase
--   Supabase --Realtime--> mobile Interface
--   mobile Interface --insert led_commands--> Supabase --bridge_sync()--> bridge --serial--> Arduino
--
-- The browser uses only the publishable (anon) key. The bridge also uses the
-- publishable key and proves itself with BRIDGE_TOKEN, whose SHA-256 hash is
-- stored in private.bridge_secret. No service_role key is used anywhere.
--
-- High-frequency data never accumulates: the sensor value is one row that is
-- overwritten, commands and logs are trimmed by triggers.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.bridge_secret (
  id int primary key default 1 check (id = 1),
  token_hash text not null
);

-- Latest sensor value (single row, overwritten ~10 times per second)
create table if not exists public.sensor_state (
  id int primary key default 1 check (id = 1),
  raw int check (raw between 0 and 1023),
  updated_at timestamptz not null default now()
);

-- Bridge and serial connection status (single row, heartbeat)
create table if not exists public.bridge_status (
  id int primary key default 1 check (id = 1),
  serial_ok boolean not null default false,
  serial_port text,
  heartbeat_at timestamptz,
  pong_at timestamptz
);

-- LED state confirmed by the board (LED_STATUS:<0-255>)
create table if not exists public.led_state (
  id int primary key default 1 check (id = 1),
  level int check (level between 0 and 255),
  confirmed_at timestamptz,
  confirmed_command_id bigint
);

-- Commands requested by the Interface
create table if not exists public.led_commands (
  id bigint generated always as identity primary key,
  command text not null check (command in ('LED_ON', 'LED_OFF', 'LED', 'PING', 'STATUS')),
  value int check (value between 0 and 255),
  status text not null default 'pending' check (status in ('pending', 'sent', 'acked', 'failed')),
  ack_value int,
  created_at timestamptz not null default now(),
  acked_at timestamptz,
  check ((command = 'LED') = (value is not null))
);

-- Experiment results (one row per finished run, not per sample)
create table if not exists public.experiment_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  experiment text not null check (experiment in ('grasp', 'compression', 'calibration')),
  mode text not null check (mode in ('demo', 'live')),
  summary jsonb not null check (pg_column_size(summary) < 16384)
);

insert into public.sensor_state (id) values (1) on conflict do nothing;
insert into public.bridge_status (id) values (1) on conflict do nothing;
insert into public.led_state (id) values (1) on conflict do nothing;

-- Trimming / rate limits ---------------------------------------------------

create or replace function private.trim_led_commands() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.led_commands
   where id < (select min(id) from (select id from public.led_commands order by id desc limit 200) k);
  return null;
end $$;

create or replace function private.limit_led_commands() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.led_commands where created_at > now() - interval '10 seconds') >= 30 then
    raise exception 'too many commands';
  end if;
  return new;
end $$;

create or replace function private.trim_experiment_logs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.experiment_logs
   where id < (select min(id) from (select id from public.experiment_logs order by id desc limit 500) k);
  return null;
end $$;

drop trigger if exists led_commands_limit on public.led_commands;
create trigger led_commands_limit before insert on public.led_commands
  for each row execute function private.limit_led_commands();
drop trigger if exists led_commands_trim on public.led_commands;
create trigger led_commands_trim after insert on public.led_commands
  for each statement execute function private.trim_led_commands();
drop trigger if exists experiment_logs_trim on public.experiment_logs;
create trigger experiment_logs_trim after insert on public.experiment_logs
  for each statement execute function private.trim_experiment_logs();

-- Bridge RPC ----------------------------------------------------------------
-- One call per loop: pushes the latest sensor value, heartbeat and acks,
-- and returns pending commands (marked 'sent').

create or replace function public.bridge_sync(
  p_token text,
  p_raw int default null,
  p_serial_ok boolean default false,
  p_port text default null,
  p_pong boolean default false,
  p_acks jsonb default '[]'::jsonb
) returns setof public.led_commands
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb;
begin
  if p_token is null or encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
     is distinct from (select token_hash from private.bridge_secret where id = 1) then
    raise exception 'invalid bridge token' using errcode = '28000';
  end if;

  update public.bridge_status
     set serial_ok = coalesce(p_serial_ok, false),
         serial_port = p_port,
         heartbeat_at = now(),
         pong_at = case when p_pong then now() else pong_at end
   where id = 1;

  if p_raw is not null and p_raw between 0 and 1023 then
    update public.sensor_state set raw = p_raw, updated_at = now() where id = 1;
  end if;

  for a in select * from jsonb_array_elements(coalesce(p_acks, '[]'::jsonb)) loop
    update public.led_commands
       set status = case when (a->>'ok')::boolean then 'acked' else 'failed' end,
           ack_value = (a->>'value')::int,
           acked_at = now()
     where id = (a->>'id')::bigint and status = 'sent';
    if (a->>'ok')::boolean and (a->>'value') is not null then
      update public.led_state
         set level = (a->>'value')::int, confirmed_at = now(), confirmed_command_id = (a->>'id')::bigint
       where id = 1;
    end if;
  end loop;

  -- commands nobody picked up in time are failed, never silently applied later
  update public.led_commands set status = 'failed', acked_at = now()
   where status in ('pending', 'sent') and created_at < now() - interval '6 seconds';

  return query
    update public.led_commands set status = 'sent'
     where id in (select id from public.led_commands where status = 'pending' order by id limit 10)
    returning *;
end $$;

revoke all on function public.bridge_sync(text, int, boolean, text, boolean, jsonb) from public;
grant execute on function public.bridge_sync(text, int, boolean, text, boolean, jsonb) to anon, authenticated;

-- Row Level Security ---------------------------------------------------------

alter table public.sensor_state enable row level security;
alter table public.bridge_status enable row level security;
alter table public.led_state enable row level security;
alter table public.led_commands enable row level security;
alter table public.experiment_logs enable row level security;

drop policy if exists "read sensor" on public.sensor_state;
create policy "read sensor" on public.sensor_state for select to anon, authenticated using (true);
drop policy if exists "read bridge" on public.bridge_status;
create policy "read bridge" on public.bridge_status for select to anon, authenticated using (true);
drop policy if exists "read led" on public.led_state;
create policy "read led" on public.led_state for select to anon, authenticated using (true);

drop policy if exists "read commands" on public.led_commands;
create policy "read commands" on public.led_commands for select to anon, authenticated using (true);
drop policy if exists "request command" on public.led_commands;
create policy "request command" on public.led_commands for insert to anon, authenticated
  with check (status = 'pending' and ack_value is null and acked_at is null);

drop policy if exists "read logs" on public.experiment_logs;
create policy "read logs" on public.experiment_logs for select to anon, authenticated using (true);
drop policy if exists "write logs" on public.experiment_logs;
create policy "write logs" on public.experiment_logs for insert to anon, authenticated with check (true);

-- The browser may only insert the command name and value.
revoke all on public.sensor_state, public.bridge_status, public.led_state, public.led_commands, public.experiment_logs from anon, authenticated;
grant select on public.sensor_state, public.bridge_status, public.led_state, public.led_commands, public.experiment_logs to anon, authenticated;
grant insert (command, value) on public.led_commands to anon, authenticated;
grant insert (experiment, mode, summary) on public.experiment_logs to anon, authenticated;

-- Realtime --------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['sensor_state', 'bridge_status', 'led_state', 'led_commands'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
