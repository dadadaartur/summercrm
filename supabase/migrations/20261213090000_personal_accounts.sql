begin;

create table public.personal_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 80),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 80),
  headline text not null default '' check (char_length(headline) <= 120),
  bio text not null default '' check (char_length(bio) <= 600),
  created_at timestamptz not null default now()
);

create table public.account_acceptances (
  user_id uuid not null references auth.users(id) on delete cascade,
  document text not null check (document in ('terms', 'personal_data')),
  version text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, document, version)
);

alter table public.personal_profiles enable row level security;
alter table public.account_acceptances enable row level security;
revoke all on public.personal_profiles, public.account_acceptances from public, anon, authenticated;
grant select on public.personal_profiles, public.account_acceptances to authenticated;
grant update (first_name, last_name, headline, bio) on public.personal_profiles to authenticated;
create policy "Profile owner reads" on public.personal_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Profile owner edits" on public.personal_profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Account owner reads acceptances" on public.account_acceptances for select to authenticated
  using ((select auth.uid()) = user_id);

-- Register the two currently displayed versions and create the personal profile
-- together. The caller cannot supply an actor, time, role, or unknown version.
create function public.accept_account_documents(terms_version text, consent_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := auth.uid();
  first_name text;
  last_name text;
begin
  if actor is null then
    raise exception 'Verified account required' using errcode = '42501';
  end if;
  if terms_version is distinct from '2026-12-13-test.1'
     or consent_version is distinct from '2026-12-13-test.1' then
    raise exception 'Document version changed' using errcode = '22023';
  end if;

  select btrim(u.raw_user_meta_data ->> 'first_name'), btrim(u.raw_user_meta_data ->> 'last_name')
  into first_name, last_name
  from auth.users u
  where u.id = actor and u.email_confirmed_at is not null;
  if not found then
    raise exception 'Verified account required' using errcode = '42501';
  end if;

  if not exists (select 1 from public.personal_profiles p where p.user_id = actor) then
    if first_name is null or char_length(first_name) not between 1 and 80
      or last_name is null or char_length(last_name) not between 1 and 80 then
      raise exception 'Valid profile names required' using errcode = '22023';
    end if;
    insert into public.personal_profiles (user_id, first_name, last_name)
    values (actor, first_name, last_name)
    on conflict (user_id) do nothing;
  end if;

  insert into public.account_acceptances (user_id, document, version)
  values (actor, 'terms', terms_version), (actor, 'personal_data', consent_version)
  on conflict (user_id, document, version) do nothing;
end
$function$;
revoke all on function public.accept_account_documents(text, text) from public, anon, authenticated;
grant execute on function public.accept_account_documents(text, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('personal-avatars', 'personal-avatars', false, 2097152, array['image/webp']);

create policy "Account owner reads avatar" on storage.objects for select to authenticated
  using (bucket_id = 'personal-avatars' and name = (select auth.uid())::text || '/avatar.webp');
create policy "Account owner uploads avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'personal-avatars' and name = (select auth.uid())::text || '/avatar.webp'
    and exists (select 1 from public.personal_profiles p where p.user_id = (select auth.uid())));
create policy "Account owner replaces avatar" on storage.objects for update to authenticated
  using (bucket_id = 'personal-avatars' and name = (select auth.uid())::text || '/avatar.webp')
  with check (bucket_id = 'personal-avatars' and name = (select auth.uid())::text || '/avatar.webp');

commit;
