import './figma-make.css'
import './styles.css'

export const metadata = {
  title: { default: 'HR ДНК', template: '%s · HR ДНК' },
  description: 'Экосистема управления людьми, командами и профессиональным развитием.',
}

export default function RootLayout({ children }) {
  return <html lang="ru"><body>{children}</body></html>
}
