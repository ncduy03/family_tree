import { Link } from 'react-router-dom';

/** Hiển thị khi API trả lỗi: gia phả riêng tư cần đăng nhập, hoặc lỗi khác. */
export default function PageError({ error }) {
  if (error?.code === 'PRIVATE' || error?.status === 401) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🔒</div>
        <h2>Gia phả đang ở chế độ riêng tư</h2>
        <p>Chỉ người trong dòng họ có tài khoản mới xem được. Vui lòng đăng nhập.</p>
        <Link className="btn btn-primary" to="/admin/login">
          Đăng nhập
        </Link>
      </div>
    );
  }
  return <div className="page-error">Không tải được dữ liệu: {error?.message || String(error)}</div>;
}
