import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { requireAccount } from '../../../lib/account'
import { documents } from '../../../lib/documents.mjs'
import ActionForm from '../../../components/action-form'
import StableField from '../../../components/stable-field'
import ProfileAvatar from '../../../components/profile-avatar'
import { acceptDocuments, changePassword, confirmEmailChange, requestEmailChange, saveProfile, signOut } from '../actions'
import { pilotMailRecipients } from '../../../lib/forms.mjs'
import { authConfig } from '../../../lib/supabase/config.mjs'

export const dynamic = 'force-dynamic'

const sections = {
  profile: { label: 'Мой профиль', href: '/account' },
  settings: { label: 'Настройки аккаунта', href: '/account/settings' },
  security: { label: 'Безопасность', href: '/account/security' },
  privacy: { label: 'Конфиденциальность', href: '/account/privacy' },
}

function Agreements() {
  return <main className="shell form-shell">
    <section className="panel">
      <h1>Условия личного аккаунта</h1>
      <p className="muted">Перед созданием профиля ознакомьтесь с условиями и отдельно подтвердите согласие.</p>
      <ActionForm action={acceptDocuments} label="Создать профиль">
        {Object.entries(documents).map(([id, doc]) => <div key={id} className="agreement">
          <details>
            <summary>{doc.title} · {doc.version}</summary>
            <p>{doc.text}</p>
          </details>
          <label className="check"><input type="checkbox" name={id === 'terms' ? 'terms' : 'consent'} value={doc.version} required />
            {id === 'terms' ? 'Принимаю условия использования' : 'Соглашаюсь на обработку данных для работы профиля'}
          </label>
        </div>)}
      </ActionForm>
      <form className="auth-links" action={signOut}><button className="text-button">Выйти</button></form>
    </section>
  </main>
}

function Profile({ profile }) {
  return <div className="profile-grid">
    <section className="panel" aria-labelledby="profile-fields">
      <h2 id="profile-fields">Основные сведения</h2>
      <ActionForm action={saveProfile} label="Сохранить профиль">
        <div className="field-pair">
          <label>Имя<StableField name="first_name" autoComplete="given-name" maxLength={80} defaultValue={profile.first_name} required /></label>
          <label>Фамилия<StableField name="last_name" autoComplete="family-name" maxLength={80} defaultValue={profile.last_name} required /></label>
        </div>
        <label>Профессиональный заголовок<StableField name="headline" maxLength={120} defaultValue={profile.headline} /></label>
        <label>О себе<StableField multiline name="bio" rows={4} maxLength={600} defaultValue={profile.bio} /></label>
      </ActionForm>
    </section>
    <ProfileAvatar initials={Array.from(profile.first_name)[0] + Array.from(profile.last_name)[0]} />
  </div>
}

function AccountSettings({ user, notice }) {
  const canChangeEmail = authConfig()?.local || pilotMailRecipients().has(user.email)
  return <section className="panel">
    <h2>Учётная запись</h2>
    <dl className="list">
      <div><dt>Электронная почта</dt><dd>{user.email}</dd></div>
      <div><dt>Статус почты</dt><dd><span className="status">Подтверждена</span></dd></div>
    </dl>
    {notice === 'email-updated' && <p className="feedback success" role="status">Адрес электронной почты обновлён.</p>}
    {canChangeEmail && <>
      <h2>Изменить электронную почту</h2>
      <p className="muted">Подтвердите код с текущего и нового адресов. До этого для входа используется текущий адрес.</p>
      <ActionForm action={requestEmailChange} label="Запросить коды">
        <label>Новая электронная почта<StableField name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      </ActionForm>
      {user.new_email && <ActionForm key={user.new_email} action={confirmEmailChange} label="Подтвердить код">
        <fieldset>
          <legend>Куда пришёл код</legend>
          <label className="check"><input type="radio" name="mailbox" value="current" required />Текущий адрес</label>
          <label className="check"><input type="radio" name="mailbox" value="new" required />Новый адрес</label>
        </fieldset>
        <label>Код из письма<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} required /></label>
      </ActionForm>}
    </>}
    <Link href="/account/security">Изменить пароль</Link>
  </section>
}

function Security() {
  return <section className="panel">
    <h2>Изменить пароль</h2>
    <p className="muted">После изменения пароля потребуется войти снова.</p>
    <ActionForm action={changePassword} label="Обновить пароль">
      <label>Текущий пароль<input name="current_password" type="password" autoComplete="current-password" maxLength={72} required /></label>
      <label>Новый пароль<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
    </ActionForm>
    <nav className="auth-links" aria-label="Восстановление пароля"><Link href="/auth/recover">Не помню текущий пароль</Link></nav>
  </section>
}

function Privacy({ acceptances }) {
  return <section className="panel">
    <h2>Видимость профиля</h2>
    <p><span className="status">Закрыт</span></p>
    <p className="muted">Сведения профиля и фотография доступны вам после входа.</p>
    <h2>Принятые документы</h2>
    <dl className="list">
      {acceptances.map(row => <div key={`${row.document}:${row.version}`}>
        <dt>{documents[row.document]?.title} · {row.version}</dt>
        <dd><time dateTime={row.accepted_at}>{new Intl.DateTimeFormat('ru-RU', {
          timeZone: 'Europe/Moscow', dateStyle: 'medium', timeStyle: 'short',
        }).format(new Date(row.accepted_at))} МСК</time></dd>
      </div>)}
    </dl>
    {Object.values(documents).map(doc => <details key={doc.title}>
      <summary>{doc.title}</summary><p>{doc.text}</p>
    </details>)}
  </section>
}

export default async function AccountPage({ params, searchParams }) {
  const { parts = [] } = await params
  const section = parts[0] || 'profile'
  if (parts.length > 1 || (section !== 'agreements' && !Object.hasOwn(sections, section))) notFound()
  const { client, user, acceptances, ready } = await requireAccount({ onboarding: section === 'agreements' })
  if (section === 'agreements') {
    if (ready) redirect('/account')
    return <Agreements />
  }
  const { data: profile, error } = await client.from('personal_profiles')
    .select('first_name, last_name, headline, bio').eq('user_id', user.id).single()
  if (error || !profile) throw new Error('Personal profile unavailable')
  return <main className="shell account">
    <header className="account-heading">
      <div><p className="muted compact">Личный кабинет</p><h1>{profile.first_name} {profile.last_name}</h1></div>
      <form action={signOut}><button className="button secondary">Выйти</button></form>
    </header>
    <div className="account-grid">
      <nav className="account-nav" aria-label="Разделы личного кабинета">
        {Object.entries(sections).map(([id, tab]) => <Link key={id} href={tab.href}
          aria-current={section === id ? 'page' : undefined}>{tab.label}</Link>)}
      </nav>
      <div className="account-main">
        <h2 className="section-title">{sections[section].label}</h2>
        {section === 'profile' && <Profile profile={profile} />}
        {section === 'settings' && <AccountSettings user={user} notice={(await searchParams).notice} />}
        {section === 'security' && <Security />}
        {section === 'privacy' && <Privacy acceptances={acceptances} />}
      </div>
    </div>
  </main>
}
