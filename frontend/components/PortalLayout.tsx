import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Users, UserPlus, Menu, X, LogOut, LogIn } from 'lucide-react';
import { usePortal } from '@/lib/store';
import { UserRole } from '@/lib/types';

export default function PortalLayout({
  title,
  allowPublic = false,
  children,
}: {
  title: string;
  allowPublic?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { hydrated, user, role, setRole, logout, dsas } = usePortal();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (hydrated && !user && !allowPublic) {
      router.replace('/login');
    }
  }, [hydrated, user, allowPublic, router]);

  if (!hydrated) {
    return null;
  }

  if (!user && !allowPublic) {
    return null;
  }

  const pendingCount = dsas.filter((d) => d.status === 'Pending').length;

  const navItems = user
    ? [
        {
          href: '/',
          label: role === 'ADMIN' ? 'DSA Network' : 'My Status',
          icon: <Users size={17} />,
          badge: role === 'ADMIN' && pendingCount > 0 ? pendingCount : undefined,
        },
        {
          href: '/register',
          label: role === 'ADMIN' ? 'Add New DSA' : 'Register as DSA',
          icon: <UserPlus size={17} />,
        },
      ]
    : [
        {
          href: '/register',
          label: 'DSA Registration',
          icon: <UserPlus size={17} />,
        },
        {
          href: '/login',
          label: 'Sign In',
          icon: <LogIn size={17} />,
        },
      ];

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Portal Navigation">
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">
            RF
          </div>
          <div>
            <div className="brand-title">Ramoli Finance</div>
            <div className="brand-sub">DSA Network</div>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            style={{ marginLeft: 'auto', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">
            {!user ? 'Partner Onboarding' : role === 'ADMIN' ? 'Admin Portal' : 'DSA Partner Portal'}
          </div>
          {navItems.map((item) => {
            const isActive =
              item.href === '/'
                ? router.pathname === '/'
                : router.pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link ${isActive ? 'active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setSidebarOpen(false)}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && <span className="nav-badge">{item.badge}</span>}
              </Link>
            );
          })}

          {user && (
            <button
              type="button"
              className="nav-link"
              style={{
                background: 'transparent',
                border: 'none',
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
                marginTop: '0.25rem',
              }}
              onClick={async () => {
                setSidebarOpen(false);
                await logout();
                router.push('/login');
              }}
            >
              <LogOut size={17} />
              <span>Sign Out</span>
            </button>
          )}
        </nav>

        <div className="sidebar-footer" style={{ paddingBottom: '1.25rem' }}>
          {user ? (
            <>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#fff' }}>{user.name}</div>
              <div style={{ fontSize: '0.73rem', color: '#94a3b8', marginBottom: '0.6rem' }}>
                {user.email}
              </div>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  width: '100%',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#e2e8f0',
                  borderColor: 'rgba(255,255,255,0.14)',
                }}
                onClick={async () => {
                  await logout();
                  router.push('/login');
                }}
              >
                <LogOut size={13} /> Sign Out
              </button>
            </>
          ) : (
            <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
              Already registered?{' '}
              <Link href="/login" style={{ color: '#fff', fontWeight: 600, textDecoration: 'underline' }}>
                Sign In
              </Link>
            </div>
          )}
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <h1 className="topbar-title">{title}</h1>
          </div>

          <div className="topbar-right">
            {user ? (
              <>
                <div className="role-switcher">
                  <label htmlFor="portal-role-select">Role:</label>
                  <select
                    id="portal-role-select"
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value as UserRole);
                      router.push('/');
                    }}
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="DSA">DSA Partner</option>
                  </select>
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={async () => {
                    await logout();
                    router.push('/login');
                  }}
                >
                  <LogOut size={14} /> Sign Out
                </button>
              </>
            ) : (
              <Link href="/login" className="btn btn-primary btn-sm">
                <LogIn size={14} /> Sign In
              </Link>
            )}
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
