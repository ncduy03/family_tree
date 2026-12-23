import { Navigate, Route, Routes } from 'react-router-dom';
import { FEATURES } from './config/features.js';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import TreePage from './pages/TreePage.jsx';
import EventsPage from './pages/EventsPage.jsx';
import NewsPage from './pages/NewsPage.jsx';
import LibraryPage from './pages/LibraryPage.jsx';
import FundPage from './pages/FundPage.jsx';
import BookPage from './pages/BookPage.jsx';
import AccountPage from './pages/AccountPage.jsx';
import LoginPage from './pages/admin/LoginPage.jsx';
import PersonListPage from './pages/admin/PersonListPage.jsx';
import PersonFormPage from './pages/admin/PersonFormPage.jsx';
import ProposalsPage from './pages/admin/ProposalsPage.jsx';
import HistoryPage from './pages/admin/HistoryPage.jsx';
import UsersPage from './pages/admin/UsersPage.jsx';
import SettingsPage from './pages/admin/SettingsPage.jsx';
import BackupPage from './pages/admin/BackupPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        {/* Công khai (hoặc cần đăng nhập nếu gia phả để chế độ riêng tư) */}
        <Route path="/" element={<TreePage />} />
        {FEATURES.events ? <Route path="/events" element={<EventsPage />} /> : null}
        {FEATURES.news ? <Route path="/news" element={<NewsPage />} /> : null}
        {FEATURES.library ? <Route path="/library" element={<LibraryPage />} /> : null}
        <Route path="/book" element={<BookPage />} />
        <Route path="/admin/login" element={<LoginPage />} />
        <Route path="/login" element={<Navigate to="/admin/login" replace />} />

        {/* Mọi tài khoản đã đăng nhập */}
        <Route element={<ProtectedRoute />}>
          {FEATURES.fund ? <Route path="/fund" element={<FundPage />} /> : null}
          <Route path="/account" element={<AccountPage />} />
          <Route path="/admin" element={<PersonListPage />} />
          <Route path="/admin/persons/new" element={<PersonFormPage />} />
          <Route path="/admin/persons/:id/edit" element={<PersonFormPage />} />
          <Route path="/admin/proposals" element={<ProposalsPage />} />
        </Route>

        {/* Chỉ quản trị */}
        <Route element={<ProtectedRoute roles={['admin']} />}>
          <Route path="/admin/history" element={<HistoryPage />} />
          <Route path="/admin/users" element={<UsersPage />} />
          <Route path="/admin/settings" element={<SettingsPage />} />
          <Route path="/admin/backup" element={<BackupPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
