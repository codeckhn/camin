create table public.sesiones (
  id uuid primary key default gen_random_uuid(),
  usuario uuid not null default auth.uid() references auth.users on delete cascade,
  inicio timestamptz not null,
  segundos int not null check (segundos > 0),
  km numeric(7,3) not null,
  vel_max numeric(4,1) not null,
  inc_max numeric(4,1) not null
);
alter table public.sesiones enable row level security;
revoke all on public.sesiones from anon, authenticated;
grant select, insert on public.sesiones to authenticated;
create policy "ver las mias" on public.sesiones for select to authenticated
  using ((select auth.uid()) = usuario);
create policy "guardar las mias" on public.sesiones for insert to authenticated
  with check ((select auth.uid()) = usuario);
