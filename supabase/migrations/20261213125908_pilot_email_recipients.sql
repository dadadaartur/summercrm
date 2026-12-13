begin;

create schema hrdnk_private;
revoke all on schema hrdnk_private from public, anon, authenticated;

create table hrdnk_private.pilot_mail_recipients (
  email text primary key check (char_length(email) <= 254 and email ~ '^[a-z0-9._+%-]+@[a-z0-9-]+([.][a-z0-9-]+)+$' and email !~ '[.]test$')
);
alter table hrdnk_private.pilot_mail_recipients enable row level security;
revoke all on table hrdnk_private.pilot_mail_recipients from public, anon, authenticated;

create or replace function public.require_fictional_auth_address()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.email is null or new.is_anonymous is true or (
    pg_catalog.lower(new.email) !~ '^[^@]+@example[.]test$' and not exists (
      select 1 from hrdnk_private.pilot_mail_recipients where email = pg_catalog.lower(new.email)
    )
  ) then
    raise exception 'Fictional test address required' using errcode = '23514';
  end if;

  if new.email_change is not null and new.email_change <> '' and
    pg_catalog.lower(new.email_change) !~ '^[^@]+@example[.]test$' and not exists (
      select 1 from hrdnk_private.pilot_mail_recipients where email = pg_catalog.lower(new.email_change)
    ) then
    raise exception 'Fictional destination address required' using errcode = '23514';
  end if;
  return new;
end
$function$;
revoke all on function public.require_fictional_auth_address() from public, anon, authenticated;

drop trigger require_fictional_auth_address on auth.users;
create trigger require_fictional_auth_address
before insert or update of email, email_change, is_anonymous on auth.users
for each row execute function public.require_fictional_auth_address();

commit;
