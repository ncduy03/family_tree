import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { ROLE_LABELS, useAuth } from '../context/AuthContext.jsx';
import { FEATURES } from '../config/features.js';

export default function Layout() {
  const { user, logout, settings, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, setPending] = useState(0);

  // Đóng menu khi chuyển trang
  useEffect(() => {
    setMenuOpen(false);
    document.querySelectorAll('details.nav-menu[open]').forEach((d) => d.removeAttribute('open'));
  }, [location.pathname]);

  // Bấm ra ngoài thì đóng menu tài khoản
  useEffect(() => {
    const onClick = (e) => {
      document.querySelectorAll('details.nav-menu[open]').forEach((d) => {
        if (!d.contains(e.target)) d.removeAttribute('open');
      });
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  // Số đề xuất chờ duyệt (cho quản trị)
  useEffect(() => {
    if (!isAdmin) return setPending(0);
    api.pendingProposalCount().then(setPending).catch(() => {});
  }, [isAdmin, location.pathname]);

  return (
    <div className="app">
      <header className="topbar no-print">
        <Link to="/" className="brand" title={settings?.origin ? `Nguyên quán: ${settings.origin}` : undefined}>
          <span className="brand-icon">🌳</span>
          <span className="brand-text">{settings?.clanName || 'Gia phả'}</span>
        </Link>
        <button type="button" className="menu-toggle" aria-label="Mở menu" onClick={() => setMenuOpen((v) => !v)}>
          ☰
        </button>
        <nav className={`nav ${menuOpen ? 'open' : ''}`}>
          <NavLink to="/" end>
            Phả đồ
          </NavLink>
          {FEATURES.events ? <NavLink to="/events">Lịch giỗ</NavLink> : null}
          {FEATURES.news ? <NavLink to="/news">Bảng tin</NavLink> : null}
          {FEATURES.library ? <NavLink to="/library">Tư liệu</NavLink> : null}
          {FEATURES.fund && user ? <NavLink to="/fund">Sổ quỹ</NavLink> : null}
          <NavLink to="/book">In gia phả</NavLink>
          {user ? (
            <details className="nav-menu">
              <summary>
                👤 {user.displayName || user.username}
                {pending ? <span className="badge">{pending}</span> : null}
              </summary>
              <div className="nav-menu-list">
                <div className="nav-menu-role">{ROLE_LABELS[user.role]}</div>
                <Link to="/admin">Quản lý thành viên</Link>
                <Link to="/admin/proposals">
                  {isAdmin ? 'Duyệt đề xuất' : 'Đề xuất của tôi'}
                  {pending ? <span className="badge">{pending}</span> : null}
                </Link>
                {isAdmin ? (
                  <>
                    <Link to="/admin/history">Nhật ký thay đổi</Link>
                    <Link to="/admin/users">Tài khoản</Link>
                    <Link to="/admin/settings">Cài đặt dòng họ</Link>
                    <Link to="/admin/backup">Sao lưu</Link>
                  </>
                ) : null}
                <Link to="/account">Tài khoản của tôi</Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                >
                  Đăng xuất
                </button>
              </div>
            </details>
          ) : (
            <NavLink to="/admin/login" className="nav-login">
              Đăng nhập
            </NavLink>
          )}
        </nav>
      </header>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
