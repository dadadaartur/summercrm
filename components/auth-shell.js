import Link from 'next/link'
import { Brand, Icon } from './make-brand'

export default function AuthShell({ title, eyebrow, description, footer, children }) {
  return <main className="login-shell">
    <section className="login-visual" aria-labelledby="login-hero-title">
      <div className="login-top">
        <Link href="/"><Brand /></Link>
        <span className="secure-label"><Icon name="shield" size={14} /> Защищённая среда</span>
      </div>
      <div className="login-copy">
        <span className="overline light">ЕДИНЫЙ ПРОФЕССИОНАЛЬНЫЙ ПРОФИЛЬ</span>
        <h1 id="login-hero-title">Ваша карьера.<br /><em>Ваша ДНК.</em></h1>
        <p>Пространство, где опыт превращается в репутацию, а развитие — в осознанную траекторию.</p>
      </div>
      <div className="login-orbit" aria-hidden="true">
        <div className="orbit-glow" />
        <div className="orbit-ring ring-one" />
        <div className="orbit-ring ring-two" />
        <div className="orbit-ring ring-three" />
        <div className="orbit-core"><Icon name="dna" size={37} /></div>
        <div className="orbit-node node-one"><Icon name="spark" size={15} /><span>Лидерство</span></div>
        <div className="orbit-node node-two"><Icon name="award" size={15} /><span>Достижения</span></div>
        <div className="orbit-node node-three"><Icon name="layers" size={15} /><span>Компетенции</span></div>
      </div>
      <div className="login-foot"><span>© 2026 HR ДНК</span><span>Репутация принадлежит вам</span></div>
    </section>
    <section className="login-panel" aria-labelledby="login-panel-title">
      <div className="login-form">
        <div className="form-heading">
          {eyebrow && <span className="overline">{eyebrow}</span>}
          <h2 id="login-panel-title">{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {children}
      </div>
      {footer && <div className="login-help">{footer}</div>}
    </section>
  </main>
}
