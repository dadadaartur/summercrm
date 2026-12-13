begin;

-- This project is reserved for the fictional pilot. Remove the trigger only
-- in a reviewed migration for a legally approved environment.
create function public.require_fictional_auth_address()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.email is null or pg_catalog.lower(new.email) !~ '^[^@]+@example[.]test$'
    or new.is_anonymous is true then
    raise exception 'Fictional test address required' using errcode = '23514';
  end if;
  return new;
end
$function$;
revoke all on function public.require_fictional_auth_address() from public, anon, authenticated;

create trigger require_fictional_auth_address
before insert or update of email, is_anonymous on auth.users
for each row execute function public.require_fictional_auth_address();

create function public.hrdnk_database_ready()
returns boolean
language sql
stable
set search_path = ''
as $function$ select true $function$;
revoke all on function public.hrdnk_database_ready() from public, anon, authenticated;
grant execute on function public.hrdnk_database_ready() to anon, authenticated;

commit;
