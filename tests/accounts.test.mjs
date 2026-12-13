import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { currentDocumentsAccepted, documents } from '../lib/documents.mjs'
import { emailCode, emailField, profileFields, strongPassword } from '../lib/forms.mjs'
import { authConfig } from '../lib/supabase/config.mjs'

const userA = '00000000-0000-4000-8000-000000000001'
const userB = '00000000-0000-4000-8000-000000000002'
const pending = '00000000-0000-4000-8000-000000000003'
const version = documents.terms.version
const consent = documents.personal_data.version

test('only explicit test environments can enable auth and topai is blocked', () => {
  const env = {
    HRDNK_AUTH_ENABLED: 'true', HRDNK_AUTH_MODE: 'fictional-test',
    HRDNK_SUPABASE_URL: 'http://127.0.0.1:54321',
    HRDNK_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake',
  }
  assert.ok(authConfig(env))
  assert.equal(authConfig({ ...env, VERCEL_ENV: 'production' }), null)
  assert.equal(authConfig({ ...env, HRDNK_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_fake' }), null)
  assert.equal(authConfig({
    ...env, HRDNK_SUPABASE_URL: 'https://squlluvygxhlusosxxhr.supabase.co',
    HRDNK_SUPABASE_PROJECT_REF: 'squlluvygxhlusosxxhr',
  }), null)
})

test('input handling normalizes names and email and bounds password bytes', () => {
  const form = new FormData()
  form.set('first_name', '  Лада ')
  form.set('last_name', ' Тестова ')
  form.set('email', ' Person@Example.Test ')
  form.set('code', ' 00426700 ')
  assert.deepEqual(profileFields(form), { first_name: 'Лада', last_name: 'Тестова', headline: '', bio: '' })
  assert.equal(emailField(form), 'person@example.test')
  assert.equal(emailCode(form), '00426700')
  assert.equal(strongPassword('Ф'.repeat(37)), false)
  assert.equal(strongPassword('ф'.repeat(12)), true)
  form.set('first_name', '   ')
  assert.equal(profileFields(form), null)
})

test('the account requires both current documents', () => {
  const terms = { document: 'terms', version }
  assert.equal(currentDocumentsAccepted([terms]), false)
  assert.equal(currentDocumentsAccepted([terms, { document: 'personal_data', version: 'old' }]), false)
  assert.equal(currentDocumentsAccepted([terms, { document: 'personal_data', version: consent }]), true)
})

test('SQL migration keeps consent, profile and photos private and immutable where required', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  // Only synthetic auth identities and storage rows are needed for policy checks.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema storage;
    create table auth.users(id uuid primary key, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth,storage to anon,authenticated;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(bucket_id text, name text, primary key(bucket_id,name));
    alter table storage.objects enable row level security;
    grant select,insert,update on storage.objects to authenticated;
  `)
  await db.exec(await readFile(new URL('../supabase/migrations/20261213090000_personal_accounts.sql', import.meta.url), 'utf8'))
  for (const [id, verified, name] of [[userA, true, 'Лада'], [userB, true, 'Клим'], [pending, false, 'Мира']]) {
    await db.query('insert into auth.users values ($1,$2,$3)', [
      id, verified ? '2026-12-13T10:00:00Z' : null,
      JSON.stringify({ first_name: name, last_name: 'Тест', role: 'owner' }),
    ])
  }
  const actor = async (id, role = 'authenticated') => {
    await db.exec('reset role')
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id ?? ''])
    await db.exec(role === 'anon' ? 'set role anon' : 'set role authenticated')
  }
  const accept = (v = version) => db.query('select public.accept_account_documents($1,$2)', [v, consent])
  await actor(null, 'anon')
  await assert.rejects(accept(), { code: '42501' })
  await assert.rejects(db.query('select * from public.personal_profiles'), { code: '42501' })
  await actor(pending)
  await assert.rejects(accept(), { code: '42501' })
  await actor(userA)
  await assert.rejects(accept('other-version'), { code: '22023' })
  await accept()
  const historyA = (await db.query('select document,accepted_at from public.account_acceptances order by document')).rows
  await accept()
  assert.equal(historyA.length, 2)
  assert.deepEqual((await db.query('select document,accepted_at from public.account_acceptances order by document')).rows, historyA)
  await db.query('update public.personal_profiles set headline=$1', ['Дизайнер'])
  await assert.rejects(db.query('update public.personal_profiles set user_id=$1', [userB]), { code: '42501' })
  await assert.rejects(db.query("update public.account_acceptances set accepted_at=now()"), { code: '42501' })
  await db.query("insert into storage.objects values ('personal-avatars',$1)", [userA + '/avatar.webp'])
  await actor(userB)
  assert.deepEqual((await db.query('select * from public.personal_profiles')).rows, [])
  assert.deepEqual((await db.query('select * from public.account_acceptances')).rows, [])
  assert.deepEqual((await db.query('select * from storage.objects')).rows, [])
  await accept()
  assert.equal((await db.query('select first_name from public.personal_profiles')).rows[0].first_name, 'Клим')
  assert.equal((await db.query('update public.personal_profiles set headline=$1 where user_id=$2', ['Other', userA])).affectedRows, 0)
  assert.equal((await db.query('update storage.objects set name=name where name=$1', [userA + '/avatar.webp'])).affectedRows, 0)
  await assert.rejects(db.query("insert into storage.objects values ('personal-avatars',$1)", [userA + '/avatar.webp']), { code: '42501' })
  await db.query("insert into storage.objects values ('personal-avatars',$1)", [userB + '/avatar.webp'])
  await db.exec('reset role')
  assert.equal((await db.query("select public from storage.buckets where id='personal-avatars'")).rows[0].public, false)
})
