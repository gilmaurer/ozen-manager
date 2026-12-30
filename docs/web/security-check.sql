-- Read-only security check. Changes nothing: a single SELECT over the catalog.
-- Reads no business data. Email addresses are replaced with <email>.
-- Run in Supabase: SQL Editor > New query > paste all of this > Run.

with rel as (
  select c.oid, c.relname, c.relkind, c.relrowsecurity, c.reloptions
  from pg_class c
  where c.relnamespace = 'public'::regnamespace
    and c.relkind in ('r', 'p', 'v', 'm', 'f')
),
access as (
  select rel.oid, r.role,
    nullif(concat_ws(', ',
      case when has_any_column_privilege(r.role, rel.oid, 'SELECT') then 'select' end,
      case when has_any_column_privilege(r.role, rel.oid, 'INSERT') then 'insert' end,
      case when has_any_column_privilege(r.role, rel.oid, 'UPDATE') then 'update' end,
      case when has_table_privilege(r.role, rel.oid, 'DELETE') then 'delete' end,
      case when has_table_privilege(r.role, rel.oid, 'TRUNCATE') then 'truncate' end
    ), '') as privs
  from rel cross join (values ('anon'), ('authenticated')) as r(role)
),
pol as (
  select p.tablename,
    string_agg(
      format('[%s] %s for %s to %s using (%s) check (%s)',
        p.policyname, lower(p.permissive), lower(p.cmd),
        array_to_string(p.roles, ','),
        coalesce(p.qual, '-'), coalesce(p.with_check, '-')),
      E'\n' order by p.policyname) as policies
  from pg_policies p
  where p.schemaname = 'public'
  group by p.tablename
),
report as (
  select
    case when rel.relkind in ('r', 'p') then '1 table' else '2 view / other' end as kind,
    rel.relname::text as name,
    case
      when rel.relkind in ('r', 'p') then case when rel.relrowsecurity then 'ON' else 'OFF !!!' end
      else coalesce(array_to_string(rel.reloptions, ', '), 'no options (runs as owner)')
    end as rls,
    coalesce((select privs from access a where a.oid = rel.oid and a.role = 'anon'), '-') as not_signed_in_grants,
    coalesce((select privs from access a where a.oid = rel.oid and a.role = 'authenticated'), '-') as signed_in_grants,
    coalesce(pol.policies, 'no policies') as details
  from rel left join pol on pol.tablename = rel.relname

  union all

  select
    '3 function',
    format('%s(%s)', p.proname, pg_get_function_identity_arguments(p.oid)),
    case when p.prosecdef then 'security definer' else 'security invoker' end,
    case when has_function_privilege('anon', p.oid, 'EXECUTE') then 'execute' else '-' end,
    case when has_function_privilege('authenticated', p.oid, 'EXECUTE') then 'execute' else '-' end,
    regexp_replace(pg_get_functiondef(p.oid),
      '[[:alnum:]._%+-]+@[[:alnum:].-]+', '<email>', 'g')
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.prokind in ('f', 'p')
    -- skip functions that belong to an extension
    and not exists (
      select 1 from pg_depend d
      where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
    )
)
select * from report order by kind, name;
