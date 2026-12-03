-- Run after the original Battlezone HQ schema.sql in a dedicated Supabase project.
-- Shared profile appearance only. Personal chat wallpapers never leave the browser.
begin;
create table if not exists public.profile_appearance (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 avatar_data text not null default '',
 banner_data text not null default '',
 constraint appearance_avatar_limit check (
  octet_length(avatar_data)<=48000 and (avatar_data='' or avatar_data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')
 ),
 constraint appearance_banner_limit check (
  octet_length(banner_data)<=180000 and (banner_data='' or banner_data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')
 )
);
alter table public.profile_appearance enable row level security;
revoke all on public.profile_appearance from public, anon, authenticated;
grant select, insert, update on public.profile_appearance to authenticated;
drop policy if exists appearance_read on public.profile_appearance;
create policy appearance_read on public.profile_appearance for select to authenticated
 using (
  exists(select 1 from public.profiles p where p.id=auth.uid() and p.banned=false)
  and exists(select 1 from public.profiles p where p.id=profile_appearance.user_id and p.banned=false)
 );
drop policy if exists appearance_insert on public.profile_appearance;
create policy appearance_insert on public.profile_appearance for insert to authenticated
 with check (user_id=auth.uid() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.banned=false));
drop policy if exists appearance_update on public.profile_appearance;
create policy appearance_update on public.profile_appearance for update to authenticated
 using (user_id=auth.uid() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.banned=false))
 with check (user_id=auth.uid() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.banned=false));
commit;
-- JPEG signature/decoded image validation and community content moderation should
-- also be added to a trusted upload service before scaling to public enrollment.
