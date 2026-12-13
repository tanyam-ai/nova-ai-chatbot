
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute() {
  const { currentUser, loading } = useAuth();

  if (loading) {
    return <div className="auth-loading">Loading Nova AI...</div>;
  }

  return currentUser ? <Outlet /> : <Navigate to="/login" replace />;
}

