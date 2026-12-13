'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { signOut } from '../app/account/actions'
import { mainSections, productSections, sections, settingsSections } from './account-sections'
import { Brand, Icon } from './make-brand'

export function Avatar({ size, initials }) {
  return <div className={`avatar ${size}`} aria-hidden="true">{initials}</div>
}

function NavLink({ section, active, collapsed, onNavigate }) {
  const { href, icon, label } = sections[section]
  return <Link href={href} className={section === active ? 'active' : undefined}
    aria-current={section === active ? 'page' : undefined} aria-label={collapsed ? label : undefined}
    title={collapsed ? label : undefined} onClick={onNavigate}>
    {section === 'karma' ? <div className="karma-icon" aria-hidden="true"><span /></div> : <Icon name={icon} />}
    <span>{label}</span>
  </Link>
}

function Sidebar({ active, collapsed, toggle, firstName, email, initials }) {
  return <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
    <div className="sidebar-head">
      <Link href="/account" aria-label="HR ДНК, обзор"><Brand compact={collapsed} /></Link>
      <button className="collapse-btn" onClick={toggle} aria-expanded={!collapsed}
        aria-label={collapsed ? 'Развернуть навигацию' : 'Свернуть навигацию'}><Icon name="chevron" size={16} /></button>
    </div>
    <nav className="main-nav" aria-label="Основная навигация">
      {mainSections.map(section => <NavLink key={section} {...{ section, active, collapsed }} />)}
    </nav>
    <nav className="nav-section" aria-label="Продукты">
      {!collapsed && <small>ПРОДУКТЫ</small>}
      {productSections.map(section => <NavLink key={section} {...{ section, active, collapsed }} />)}
    </nav>
    <div className="sidebar-foot">
      {settingsSections.map(section => <NavLink key={section} {...{ section, active, collapsed }} />)}
      <div className="side-person">
        <Avatar size="small" initials={initials} />
        {!collapsed && <div><strong>{firstName}</strong><small>{email}</small></div>}
      </div>
    </div>
  </aside>
}

function AccountSearch({ open, setOpen }) {
  const inputRef = useRef(null)
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const normalized = query.trim().toLocaleLowerCase('ru')
  const results = normalized && Object.values(sections).filter(item => item.label.toLocaleLowerCase('ru').includes(normalized))

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(true)
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [setOpen])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  function close() {
    setQuery('')
    setOpen(false)
    setFocused(false)
    inputRef.current?.blur()
  }

  return <div className={`search-box ${open ? 'open' : ''}`} role="search"
    onFocus={() => setFocused(true)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}
    onKeyDown={event => { if (event.key === 'Escape') close() }}>
    <Icon name="search" size={17} />
    <input ref={inputRef} id="account-search" type="search" value={query} placeholder="Поиск по HR ДНК"
      aria-label="Поиск по разделам" onChange={event => setQuery(event.target.value)} />
    <kbd>⌘ K</kbd>
    {focused && results && <div className="search-results">
      {results.length ? results.map(item => <Link key={item.href} href={item.href} onClick={close}>
        <Icon name={item.icon} size={16} />{item.label}
      </Link>) : <p role="status">Разделы не найдены</p>}
    </div>}
  </div>
}

export default function AccountShell({ firstName, name, headline, email, initials, heading, children }) {
  const active = usePathname().split('/')[2] || 'overview'
  const [collapsed, setCollapsed] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const drawer = useRef(null)

  useEffect(() => {
    setCollapsed(window.sessionStorage.getItem('hrdnk-sidebar-collapsed') === 'true')
    const desktop = window.matchMedia('(min-width: 861px)')
    const closeOnDesktop = event => { if (event.matches) drawer.current?.close() }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  function toggle() {
    window.sessionStorage.setItem('hrdnk-sidebar-collapsed', String(!collapsed))
    setCollapsed(!collapsed)
  }

  return <div className="app-shell">
    <Sidebar {...{ active, collapsed, toggle, firstName, email, initials }} />
    <dialog ref={drawer} className="mobile-drawer" id="account-navigation" aria-label="Личный кабинет">
      <div className="drawer-head"><Brand />
        <button onClick={() => drawer.current.close()} aria-label="Закрыть меню" autoFocus><Icon name="close" /></button>
      </div>
      {[...mainSections, ...productSections, ...settingsSections].map(section => <NavLink key={section}
        section={section} active={active} onNavigate={() => drawer.current.close()} />)}
      <form className="drawer-logout" action={signOut}><button className="logout">Выйти из профиля</button></form>
    </dialog>
    <div className={`main-area ${collapsed ? 'wide' : ''}`}>
      <header className="topbar">
        <button className="mobile-menu" onClick={() => drawer.current.showModal()} aria-haspopup="dialog"
          aria-controls="account-navigation" aria-label="Открыть меню"><Icon name="menu" /></button>
        <AccountSearch key={active} open={searchOpen} setOpen={setSearchOpen} />
        <button className="mobile-search" onClick={() => setSearchOpen(!searchOpen)} aria-expanded={searchOpen}
          aria-controls="account-search" aria-label="Поиск по разделам"><Icon name="search" /></button>
        <div className="top-actions">
          <details className="account-notifications">
            <summary className="notification" aria-label="Уведомления"><Icon name="bell" /></summary>
            <p className="search-results">Уведомления пока недоступны</p>
          </details>
          <form action={signOut}>
            <button type="submit" className="top-profile" title="Выйти" aria-label="Выйти из аккаунта">
              <Avatar size="tiny" initials={initials} />
              <div><strong>{name}</strong>{headline && <small>{headline}</small>}</div>
              <Icon name="chevron" size={14} />
            </button>
          </form>
        </div>
      </header>
      <main className="content" key={active}>
        {heading}
        <div className="page-stage">{children}</div>
      </main>
    </div>
  </div>
}
