export class HttpError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} message Thông báo (tiếng Việt, hiển thị cho người dùng)
   * @param {Record<string, string>} [details] Lỗi theo từng trường, vd { fullName: 'Bắt buộc' }
   * @param {string} [code] Mã lỗi cho client xử lý riêng, vd 'PRIVATE'
   */
  constructor(status, message, details, code) {
    super(message);
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

export const badRequest = (message, details) => new HttpError(400, message, details);
export const notFound = (message = 'Không tìm thấy') => new HttpError(404, message);
export const unauthorized = (message = 'Chưa đăng nhập hoặc phiên đã hết hạn', code) =>
  new HttpError(401, message, undefined, code);
export const forbidden = (message = 'Bạn không có quyền thực hiện thao tác này') => new HttpError(403, message);
