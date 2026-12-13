import Link from 'next/link'
import { Avatar } from './account-shell'
import { sections } from './account-sections'
import DnaVisual from './dna-visual'
import { Icon } from './make-brand'

const calendarDate = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'long' })
const weekday = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', weekday: 'long' })

export function AccountHeading({ section, firstName }) {
  const { eyebrow, label, description } = sections[section]
  const overview = section === 'overview'
  const now = new Date()

  return <div className="page-heading">
    <div><span className="overline">{eyebrow}</span>
      <h1>{overview ? `Здравствуйте, ${firstName}` : label}</h1><p>{description}</p>
    </div>
    {overview && <div className="date-block"><span>{weekday.format(now)}</span><strong>{calendarDate.format(now)}</strong></div>}
  </div>
}

function CardHeader({ eyebrow, title, section }) {
  return <div className="card-head">
    <div><span className="overline">{eyebrow}</span><h2>{title}</h2></div>
    {section && <Link className="icon-button" href={sections[section].href} aria-label={`Открыть раздел «${sections[section].label}»`}>
      <Icon name="arrow" />
    </Link>}
  </div>
}

export function ProfileCard({ profile, name, initials, overview }) {
  return <article className="profile-card">
    <div className="profile-sheen" />
    <div className="profile-top">
      <span className="verified"><Icon name="shield" size={13} /> ЗАКРЫТЫЙ ПРОФИЛЬ</span>
      <span className="profile-id">ЛИЧНЫЙ АККАУНТ</span>
    </div>
    <div className="profile-main">
      <Avatar size="large" initials={initials} />
      <div><h2>{name}</h2>{profile.headline && <p>{profile.headline}</p>}</div>
    </div>
    <div className="profile-bottom">
      {profile.bio && <p className="profile-bio">{profile.bio}</p>}
      {overview && <Link href={sections.profile.href} aria-label="Открыть профиль"><Icon name="arrow" /></Link>}
    </div>
  </article>
}

function CareerCard({ overview }) {
  return <article className="surface career-card">
    <CardHeader eyebrow="КАРЬЕРНЫЙ ПУТЬ" title="Карьерная история" section={overview ? 'career' : undefined} />
    <div className="career-empty" aria-hidden="true"><i /><i /><i /></div>
    <p className="dashboard-empty">Записей о карьере пока нет.</p>
  </article>
}

function AwardsCard({ overview }) {
  return <article className="surface awards-card">
    <CardHeader eyebrow="ДОСТИЖЕНИЯ" title="Сертификаты и награды" section={overview ? 'awards' : undefined} />
    <div className="award-stack"><div className="award-item">
      <div className="award-seal"><Icon name="award" size={20} /></div>
      <p className="dashboard-empty">Добавленных достижений пока нет.</p>
    </div></div>
  </article>
}

function LearningCard({ overview }) {
  return <article className="surface learning-card">
    <div className="learning-art" aria-hidden="true"><div className="book-shape one" /><div className="book-shape two" />
      <div className="play"><Icon name="play" size={18} /></div>
    </div>
    <div className="learning-content">
      <CardHeader eyebrow="НЕПРЕРЫВНОЕ РАЗВИТИЕ" title="Обучение" section={overview ? 'learning' : undefined} />
      <p className="dashboard-empty">Учебные материалы пока недоступны.</p>
    </div>
  </article>
}

function KarmaCard() {
  return <Link className="karma-card" href={sections.karma.href}>
    <div className="karma-orb" aria-hidden="true"><span /></div>
    <div><span className="overline light">ПРОДУКТ HR ДНК</span><h2>Кармический банк</h2><p>Пока не подключён</p></div>
    <Icon name="arrow" size={16} />
  </Link>
}

export function Overview({ profile, name, initials }) {
  return <div className="dashboard-grid">
    <ProfileCard {...{ profile, name, initials }} overview />
    <article className="surface dna-card">
      <CardHeader eyebrow="ПРОФЕССИОНАЛЬНАЯ ДНК" title="Ваш уникальный профиль" section="dna" />
      <DnaVisual />
      <div className="dna-insight"><Icon name="spark" size={15} /><span>Данных о компетенциях пока нет</span></div>
    </article>
    <CareerCard overview />
    <AwardsCard overview />
    <LearningCard overview />
    <div className="small-card-grid">
      <Link href={sections.companies.href} className="surface company-card">
        <div className="company-logo"><Icon name="building" /></div>
        <div><span className="overline">МОЯ КОМПАНИЯ</span><h2>Мои компании</h2><p>Нет подключённых компаний</p></div>
        <Icon name="arrow" size={16} />
      </Link>
      <KarmaCard />
    </div>
  </div>
}

export function AccountDetail({ section }) {
  switch (section) {
    case 'dna':
      return <div className="detail-grid">
        <article className="surface dna-detail">
          <div className="section-intro"><div><span className="overline">ИНТЕРАКТИВНАЯ МОДЕЛЬ</span>
            <h2>Категории вашего профессионального контура</h2></div></div>
          <DnaVisual expanded />
          <div className="dna-legend"><span><i className="indigo" />Экспертиза</span>
            <span><i className="rose" />Лидерство</span><span><i className="teal" />Взаимодействие</span></div>
        </article>
        <article className="surface insight-panel"><span className="overline">КОМПЕТЕНЦИИ</span>
          <Icon name="spark" size={24} /><h2>Данных о компетенциях пока нет</h2>
        </article>
      </div>
    case 'career':
      return <div className="detail-single"><CareerCard /></div>
    case 'awards':
      return <div className="detail-single"><AwardsCard /></div>
    case 'learning':
      return <div className="detail-single"><LearningCard /></div>
    case 'companies':
      return <article className="surface empty-detail">
        <div className="empty-symbol"><Icon name="building" size={32} /></div>
        <span className="overline">HR ДНК</span><h2>Нет подключённых компаний</h2>
        <Link href={sections.overview.href} className="primary-button"><span>К обзору</span><Icon name="arrow" /></Link>
      </article>
    case 'products':
      return <div className="small-card-grid"><KarmaCard /></div>
    case 'karma':
      return <div className="detail-grid">
        <article className="karma-hero"><div className="karma-orb large" aria-hidden="true"><span /></div>
          <span className="overline light">ЭКОСИСТЕМА HR ДНК</span><h2>Кармический банк</h2><p>Продукт пока не подключён.</p>
        </article>
        <article className="surface transactions"><CardHeader eyebrow="КАРМИЧЕСКИЙ БАНК" title="Последние операции" />
          <p className="dashboard-empty">История операций недоступна.</p>
        </article>
      </div>
    default:
      return null
  }
}
