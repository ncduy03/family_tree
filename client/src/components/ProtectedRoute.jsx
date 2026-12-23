import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Bọc các route cần đăng nhập. `roles` (tuỳ chọn) giới hạn vai trò được vào.
 */
export default function ProtectedRoute({ roles }) {
  const { user, checking } = useAuth();
  const location = useLocation();
  if (checking) return <div className="page-loading">Đang kiểm tra đăng nhập…</div>;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="page-error">
        Bạn không có quyền truy cập trang này. <a href="/">Về trang chủ</a>
      </div>
    );
  }
  return <Outlet />;
}
