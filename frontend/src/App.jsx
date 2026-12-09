import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/Profile';
import Search from './pages/Search';
import NotFound from './pages/NotFound';
import ListingDetail from './pages/ListingDetail';
import CreateListing from './pages/CreateListing';
import EditListing from './pages/EditListing';

function MyProfileRedirect() {
  const { user } = useAuth();
  return <Navigate to={`/profil/${user._id}`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="connexion" element={<Login />} />
        <Route path="inscription" element={<Register />} />
        <Route path="recherche" element={<Search />} />
        <Route path="annonce/:id" element={<ListingDetail />} />
        <Route element={<ProtectedRoute />}>
          <Route path="profil" element={<MyProfileRedirect />} />
          <Route path="publier" element={<CreateListing />} />
          <Route path="profil/:id" element={<Profile />} />
          <Route path="annonce/:id/modifier" element={<EditListing />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
