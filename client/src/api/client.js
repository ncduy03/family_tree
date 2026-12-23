// Lớp gọi API duy nhất của frontend. Mọi request đi qua hàm `request`.
const TOKEN_KEY = 'ft_token';

export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t) => {
    try {
      localStorage.setItem(TOKEN_KEY, t);
    } catch {
      /* ignore */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

export class ApiError extends Error {
  constructor(message, status, details, code) {
    super(message);
    this.status = status;
    this.details = details || {};
    this.code = code;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

async function request(path, { method = 'GET', body, rawBody, contentType } = {}) {
  const headers = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (rawBody !== undefined) headers['Content-Type'] = contentType;
  else if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Không kết nối được máy chủ', 0);
  }

  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token && path !== '/auth/login' && data?.code !== 'PRIVATE') {
      tokenStore.clear();
      onUnauthorized();
    }
    throw new ApiError(data?.error || `Lỗi ${res.status}`, res.status, data?.details, data?.code);
  }
  return data;
}

const qs = (params = {}) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
  return s ? `?${s}` : '';
};
const data = (r) => r.data;

/** URL file tư liệu (kèm token để xem được khi gia phả riêng tư). */
export function mediaUrl(id) {
  const token = tokenStore.get();
  return `/api/media/${id}/file${token ? `?token=${encodeURIComponent(token)}` : ''}`;
}

export const api = {
  // Auth & tài khoản cá nhân
  login: (username, password) => request('/auth/login', { method: 'POST', body: { username, password } }),
  me: () => request('/auth/me'),
  changePassword: (currentPassword, newPassword) =>
    request('/auth/password', { method: 'POST', body: { currentPassword, newPassword } }),
  setMyPerson: (personId) => request('/auth/me/person', { method: 'PUT', body: { personId } }).then((r) => r.user),

  // Cài đặt
  getSettings: () => request('/settings').then(data),
  updateSettings: (s) => request('/admin/settings', { method: 'PUT', body: s }).then(data),

  // Thành viên & cây
  getTree: () => request('/tree').then(data),
  listPersons: (params) => request(`/persons${qs(params)}`).then(data),
  getPerson: (id) => request(`/persons/${id}`).then(data),
  createPerson: (d) => request('/persons', { method: 'POST', body: d }).then(data),
  updatePerson: (id, d) => request(`/persons/${id}`, { method: 'PUT', body: d }).then(data),
  deletePerson: (id) => request(`/persons/${id}`, { method: 'DELETE' }),

  // Đề xuất
  listProposals: (params) => request(`/proposals${qs(params)}`).then(data),
  pendingProposalCount: () => request('/proposals/pending-count').then((r) => r.data.count),
  createProposal: (d) => request('/proposals', { method: 'POST', body: d }).then(data),
  approveProposal: (id, reviewNote) => request(`/proposals/${id}/approve`, { method: 'POST', body: { reviewNote } }).then(data),
  rejectProposal: (id, reviewNote) => request(`/proposals/${id}/reject`, { method: 'POST', body: { reviewNote } }).then(data),
  cancelProposal: (id) => request(`/proposals/${id}`, { method: 'DELETE' }),

  // Tư liệu
  listMedia: (params) => request(`/media${qs(params)}`).then(data),
  uploadMedia: (file, meta) =>
    request(`/media${qs(meta)}`, { method: 'POST', rawBody: file, contentType: file.type }).then(data),
  updateMedia: (id, d) => request(`/media/${id}`, { method: 'PUT', body: d }).then(data),
  deleteMedia: (id) => request(`/media/${id}`, { method: 'DELETE' }),

  // Bảng tin
  listPosts: (params) => request(`/posts${qs(params)}`).then(data),
  createPost: (d) => request('/posts', { method: 'POST', body: d }).then(data),
  updatePost: (id, d) => request(`/posts/${id}`, { method: 'PUT', body: d }).then(data),
  deletePost: (id) => request(`/posts/${id}`, { method: 'DELETE' }),

  // Sổ quỹ
  listFund: (params) => request(`/fund${qs(params)}`).then(data),
  createFund: (d) => request('/fund', { method: 'POST', body: d }).then(data),
  updateFund: (id, d) => request(`/fund/${id}`, { method: 'PUT', body: d }).then(data),
  deleteFund: (id) => request(`/fund/${id}`, { method: 'DELETE' }),

  // Sự kiện
  listEvents: () => request('/events').then(data),
  createEvent: (d) => request('/events', { method: 'POST', body: d }).then(data),
  updateEvent: (id, d) => request(`/events/${id}`, { method: 'PUT', body: d }).then(data),
  deleteEvent: (id) => request(`/events/${id}`, { method: 'DELETE' }),

  // Quản trị
  exportData: () => request('/admin/export'),
  importData: (d) => request('/admin/import', { method: 'POST', body: d }).then(data),
  listUsers: () => request('/admin/users').then(data),
  createUser: (d) => request('/admin/users', { method: 'POST', body: d }).then(data),
  updateUser: (id, d) => request(`/admin/users/${id}`, { method: 'PUT', body: d }).then(data),
  deleteUser: (id) => request(`/admin/users/${id}`, { method: 'DELETE' }),
  listAudit: (params) => request(`/admin/audit${qs(params)}`).then(data),
  restoreAudit: (id) => request(`/admin/audit/${id}/restore`, { method: 'POST', body: {} }).then(data),
};
