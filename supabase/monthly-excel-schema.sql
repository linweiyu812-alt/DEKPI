create table if not exists public.monthly_group_kpi (
 month date not null check (extract(day from month)=1), center text not null check (center in ('台北','新北','桃園','台中','台南','高雄')),
 payload jsonb not null check (jsonb_typeof(payload)='array'), updated_at timestamptz not null default now(), primary key(month,center));
create table if not exists public.monthly_ges_export (
 month date not null check (extract(day from month)=1),center text not null check (center in ('台北','新北','桃園','台中','台南','高雄')),
 payload jsonb not null check (jsonb_typeof(payload)='object'), updated_at timestamptz not null default now(),primary key(month,center));
alter table public.monthly_group_kpi enable row level security;
alter table public.monthly_ges_export enable row level security;
revoke all on public.monthly_group_kpi,public.monthly_ges_export from anon;
grant select,insert,update on public.monthly_group_kpi, public.monthly_ges_export to authenticated;
create policy monthly_group_kpi_read on public.monthly_group_kpi for select to authenticated using (exists(select 1 from public.profiles p where p.user_id=auth.uid() and (p.role='op' or p.role='center' and p.center=monthly_group_kpi.center)));
create policy monthly_group_kpi_insert on public.monthly_group_kpi for insert to authenticated with check (exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.role='op'));
create policy monthly_group_kpi_update on public.monthly_group_kpi for update to authenticated using (exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.role='op')) with check (exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.role='op'));
create policy monthly_ges_export_read on public.monthly_ges_export for select to authenticated using (exists(select 1 from public.profiles p where p.user_id=auth.uid() and (p.role='op' or p.role='center' and p.center=monthly_ges_export.center)));
create policy monthly_ges_export_insert on public.monthly_ges_export for insert to authenticated with check (exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.role='op'));
create policy monthly_ges_export_update on public.monthly_ges_export for update to authenticated using (exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.role='op')) with check (exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.role='op'));