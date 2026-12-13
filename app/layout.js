import Link from 'next/link'
import './styles.css'

export const metadata = {
  title: { default: 'HR ДНК', template: '%s · HR ДНК' },
  description: 'Экосистема управления людьми, командами и профессиональным развитием.',
}

export default function RootLayout({ children }) {
  return <html lang="ru"><body>
    <header className="shell site-header">
      <Link href="/" className="wordmark"><span>HR</span> ДНК</Link>
    </header>
    {children}
  </body></html>
}
