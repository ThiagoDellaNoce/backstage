-- =====================================================================
-- Backstage · migration 32 (19/12/2026)
-- Registro de cada login (nova sessão no Supabase Auth), para o agente
-- "Vigia de logins" avisar o Della no app do Claude.
-- Já aplicada no Supabase pelo conector (nome login_eventos).
-- Só acrescenta: tabela nova + gatilho em auth.sessions que nunca
-- impede o login (erro no registro é engolido).
-- =====================================================================

create table if not exists public.login_eventos (
  id bigint generated always as identity primary key,
  usuario_id uuid not null,
  sessao_id uuid unique,
  em timestamptz not null default now(),
  avisado_em timestamptz
);
create index if not exists login_eventos_pendentes_idx on public.login_eventos (em) where avisado_em is null;

alter table public.login_eventos enable row level security;
drop policy if exists login_eventos_planejamento_le on public.login_eventos;
create policy login_eventos_planejamento_le on public.login_eventos
  for select to authenticated using (public.fn_sou_planejamento());

create or replace function public.fn_login_registrado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    insert into public.login_eventos (usuario_id, sessao_id, em)
    values (new.user_id, new.id, coalesce(new.created_at, now()))
    on conflict (sessao_id) do nothing;
  exception when others then
    -- nunca impedir o login por causa do registro
    null;
  end;
  return new;
end;
$$;
revoke all on function public.fn_login_registrado() from public, anon, authenticated;

drop trigger if exists trg_login_registrado on auth.sessions;
create trigger trg_login_registrado
  after insert on auth.sessions
  for each row execute function public.fn_login_registrado();

-- sessões já existentes entram como já avisadas (só histórico)
insert into public.login_eventos (usuario_id, sessao_id, em, avisado_em)
select user_id, id, created_at, now() from auth.sessions
on conflict (sessao_id) do nothing;
