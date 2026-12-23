/**
 * Bật / tắt tính năng trên giao diện. Đổi `false` -> `true` để hiện lại.
 * Tắt = ẩn mục menu, chặn route (chuyển về trang phả đồ) và ẩn các phần liên quan ở trang khác.
 * Backend & dữ liệu KHÔNG bị ảnh hưởng.
 */
export const FEATURES = {
  events: false, // Lịch giỗ & sự kiện (/events)
  news: false, // Bảng tin, tộc ước, gia huấn, bảng vàng (/news)
  library: false, // Thư viện tư liệu (/library) + mục "Tư liệu" trong khung chi tiết
  fund: false, // Sổ quỹ (/fund)
};
