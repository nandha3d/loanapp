'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { SidebarFrame, TopbarFrame } from './WorkspaceFrames';

export type WorkspaceNavigationItem = { href: string; label: string; icon: string; badge?: number };
type Navigation = { label: string; items: WorkspaceNavigationItem[] }[];

const sidebarChange = 'workspace-sidebar-change';

function subscribeSidebar(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(sidebarChange, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(sidebarChange, callback);
  };
}

function stripQuery(href: string) {
  const idx = href.indexOf('?');
  return idx === -1 ? href : href.slice(0, idx);
}

function getPhaseParam(href: string): string | null {
  const idx = href.indexOf('?');
  if (idx === -1) return null;
  return new URLSearchParams(href.slice(idx + 1)).get('phase');
}

export default function WorkspaceShell({ brand, home, title, navigation, activeHref, controls, footerSlot, children, labels }: {
  brand: string;
  home: string;
  title: string;
  navigation: Navigation;
  activeHref: string;
  controls: ReactNode;
  footerSlot?: ReactNode;
  children: ReactNode;
  labels: { navigation: string; menu: string; close: string; collapse: string; expand: string };
}) {
  const activePath = stripQuery(activeHref);
  const homePath = stripQuery(home);
  const phaseSplitPaths = new Set<string>();
  for (const group of navigation) {
    for (const item of group.items) {
      if (getPhaseParam(item.href) !== null) {
        phaseSplitPaths.add(stripQuery(item.href));
      }
    }
  }
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const preference = `workspace-sidebar:${home.split('?')[0]}`;

  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    () => localStorage.getItem(preference) === 'collapsed',
    () => false,
  );

  useEffect(() => {
    if (!drawerOpen) return;
    close.current?.focus();
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        menu.current?.focus();
      }
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [drawerOpen]);

  function closeDrawer() {
    setDrawerOpen(false);
    menu.current?.focus();
  }

  function toggleCollapse() {
    localStorage.setItem(preference, collapsed ? 'expanded' : 'collapsed');
    window.dispatchEvent(new Event(sidebarChange));
  }

  return (
    <div className="app-layout app-layout--workspace" data-sidebar-collapsed={collapsed}>
      <SidebarFrame isOpen={drawerOpen}>
        <div className="sidebar-brand">
          <Link href={home} aria-label={brand} onClick={closeDrawer}>
            <span aria-hidden="true" className="material-icons-outlined">account_balance</span>
            <span className="workspace-nav-label">{brand}</span>
          </Link>
          <button ref={close} type="button" className="btn btn-ghost workspace-mobile-menu" aria-label={labels.close} onClick={closeDrawer}>
            <span aria-hidden="true" className="material-icons-outlined">close</span>
          </button>
        </div>
        <nav className="sidebar-nav" aria-label={labels.navigation}>
          {navigation.map((group) => (
            <details key={group.label} open>
              <summary className="nav-section">{group.label}</summary>
              {group.items.map((item) => {
                const itemPath = stripQuery(item.href);
                const isActive =
                  itemPath === activePath && phaseSplitPaths.has(itemPath)
                    ? (getPhaseParam(item.href) === '5'
                      ? getPhaseParam(activeHref) === '5'
                      : getPhaseParam(activeHref) !== '5')
                    : item.href === activeHref ||
                      itemPath === activePath ||
                      (itemPath !== homePath && activePath.startsWith(itemPath + '/'));
                return (
                  <Link key={item.href} href={item.href} className={isActive ? 'active' : undefined}
                    aria-current={isActive ? 'page' : undefined} aria-label={item.label} onClick={closeDrawer}>
                    <span className="material-icons-outlined" aria-hidden="true">{item.icon}</span>
                    <span className="workspace-nav-label">{item.label}</span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="nav-badge workspace-nav-label">{item.badge}</span>
                    )}
                  </Link>
                );
              })}
            </details>
          ))}
        </nav>
        <div className="sidebar-footer">
          {footerSlot}
          <button type="button" className="btn btn-ghost workspace-sidebar-toggle"
            aria-label={collapsed ? labels.expand : labels.collapse} aria-pressed={collapsed} onClick={toggleCollapse}>
            <span className="material-icons-outlined" aria-hidden="true">{collapsed ? 'chevron_right' : 'chevron_left'}</span>
            <span className="workspace-nav-label">{labels.collapse}</span>
          </button>
        </div>
      </SidebarFrame>
      {drawerOpen && <button type="button" className="workspace-drawer-overlay" aria-label={labels.close} onClick={closeDrawer} tabIndex={-1} />}
      <main className="main-content">
        <TopbarFrame heading={<>
          <button ref={menu} type="button" className="btn btn-ghost workspace-mobile-menu" aria-controls="sidebar"
            aria-label={labels.menu} aria-expanded={drawerOpen} onClick={() => setDrawerOpen(!drawerOpen)}>
            <span aria-hidden="true" className="material-icons-outlined">menu</span>
          </button>
          <nav aria-label={labels.navigation} className="breadcrumb"><span aria-current="page">{title}</span></nav>
        </>} controls={controls} />
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}
