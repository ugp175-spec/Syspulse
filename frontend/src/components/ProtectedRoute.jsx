
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/useAuth";

function ProtectedRoute() {
    const { isAuthenticated, loading } = useAuth();

    // Wait until the saved session has been checked
    if (loading) {
        return <div>Loading SysPulse...</div>;
    }

    // Redirect users who are not logged in
    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    // Allow authenticated users to access the page
    return <Outlet />;
}

export default ProtectedRoute;
