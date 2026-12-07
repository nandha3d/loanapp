import type { ReactNode } from 'react';

export function SidebarFrame({ children, isOpen }: { children: ReactNode; isOpen: boolean }) {
  return <aside className={`sidebar ${isOpen ? 'open' : ''}`} id="sidebar">{children}</aside>;
}

export function TopbarFrame({ heading, controls }: { heading: ReactNode; controls: ReactNode }) {
  return (
    <header className="topbar" id="topbar">
      <div className="topbar-left">{heading}</div>
      <div className="topbar-right">{controls}</div>
    </header>
  );
}
