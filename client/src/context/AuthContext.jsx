import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler, tokenStore } from '../api/client.js';

const AuthContext = createContext(null);

export const ROLE_LABELS = { admin: 'Quản trị', editor: 'Biên tập', member: 'Thành viên' };

/**
 * Trạng thái đăng nhập + cài đặt chung của dòng họ.
 *  - canEdit  : admin / editor -> sửa trực tiếp
 *  - isAdmin  : admin
 *  - user.role === 'member' -> chỉ gửi đề xuất
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(() => !!tokenStore.get());
  const [settings, setSettings] = useState(null);

  const reloadSettings = useCallback(() => api.getSettings().then(setSettings).catch(() => {}), []);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    reloadSettings();
    if (!tokenStore.get()) return;
    api
      .me()
      .then((r) => setUser(r.user))
      .catch(() => tokenStore.clear())
      .finally(() => setChecking(false));
  }, [reloadSettings]);

  useEffect(() => {
    if (settings?.clanName) document.title = settings.clanName;
  }, [settings]);

  const login = useCallback(async (username, password) => {
    const r = await api.login(username, password);
    tokenStore.set(r.token);
    setUser(r.user);
    return r.user;
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      setUser,
      checking,
      login,
      logout,
      settings,
      setSettings,
      reloadSettings,
      isAdmin: user?.role === 'admin',
      canEdit: user?.role === 'admin' || user?.role === 'editor',
    }),
    [user, checking, login, logout, settings, reloadSettings],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
