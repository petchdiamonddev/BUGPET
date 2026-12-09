import { Route, Routes } from 'react-router-dom';
import { Layout, Guard } from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Labs from './pages/Labs.jsx';
import LabDetail from './pages/LabDetail.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Player from './pages/Player.jsx';
import Badges from './pages/Badges.jsx';
import Profile from './pages/Profile.jsx';
import AuthPage from './pages/Auth.jsx';
import Legal from './pages/Legal.jsx';
import AdminSecurity from './pages/admin/Security.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import Overview from './pages/admin/Overview.jsx';
import AdminLabs from './pages/admin/AdminLabs.jsx';
import LabForm from './pages/admin/LabForm.jsx';
import Audit from './pages/admin/Audit.jsx';
import System from './pages/admin/System.jsx';
import AdminUsers from './pages/admin/AdminUsers.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="labs" element={<Labs />} />
        <Route path="labs/:id" element={<LabDetail />} />
        <Route path="leaderboard" element={<Leaderboard />} />
        <Route path="players/:id" element={<Player />} />
        <Route path="badges" element={<Badges />} />
        <Route path="terms" element={<Legal page="terms" />} />
        <Route path="privacy" element={<Legal page="privacy" />} />
        <Route path="cookies" element={<Legal page="cookies" />} />
        <Route path="rules" element={<Legal page="rules" />} />
        <Route path="login" element={<AuthPage />} />
        <Route path="register" element={<AuthPage register />} />
        <Route path="profile/:tab?" element={<Guard><Profile /></Guard>} />
        <Route path="admin" element={<Guard role="ADMIN"><AdminLayout /></Guard>}>
          <Route index element={<Overview />} />
          <Route path="labs" element={<AdminLabs />} />
          <Route path="labs/new" element={<LabForm />} />
          <Route path="labs/:id" element={<LabForm />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="security" element={<AdminSecurity />} />
          <Route path="audit" element={<Audit />} />
          <Route path="system" element={<System />} />
        </Route>
        <Route path="*" element={<div className="card pad" style={{ textAlign: 'center', padding: 40 }}><b>ไม่พบหน้านี้</b></div>} />
      </Route>
    </Routes>
  );
}
