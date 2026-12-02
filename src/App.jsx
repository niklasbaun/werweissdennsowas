import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { auth } from "./hooks/firebaseConfig.js";
import LoginPage from "./pages/LoginPage.jsx";
import SignupPage from "./pages/SignupPage.jsx";
import QuestionsPage from "./pages/QuestionsPage.jsx";
import LeaderboardPage from "./pages/LeaderboardPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import { useEffect, useState } from "react";

function useAuth() {
    const [currentUser, setCurrentUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const unsub = auth.onAuthStateChanged(user => {
            setCurrentUser(user);
            setLoading(false);
        });
        return () => unsub();
    }, []);

    return { currentUser, loading };
}

// Protected Route Component (Redirects to Login if NOT logged in)
const ProtectedRoute = ({ children }) => {
    const { currentUser, loading } = useAuth();
    if (loading) return <div className="text-white p-10 min-h-screen bg-slate-950 flex items-center justify-center">Lade...</div>;
    if (!currentUser) return <Navigate to="/" replace />;
    return children;
};

// NEW: Public Route Component (Redirects to Questions if ALREADY logged in)
const PublicRoute = ({ children }) => {
    const { currentUser, loading } = useAuth();
    if (loading) return <div className="text-white p-10 min-h-screen bg-slate-950 flex items-center justify-center">Lade...</div>;
    if (currentUser) return <Navigate to="/question" replace />;
    return children;
};

function App() {
    return (
        <HashRouter>
            <Routes>
                {/* Public Routes - Wrapped to auto-redirect logged-in users */}
                <Route path="/" element={
                    <PublicRoute>
                        <LoginPage />
                    </PublicRoute>
                } />

                <Route path="/signup" element={
                    <PublicRoute>
                        <SignupPage />
                    </PublicRoute>
                } />

                {/* Protected Routes - Kept exactly as you had them */}
                <Route path="/question" element={
                    <ProtectedRoute>
                        <QuestionsPage />
                    </ProtectedRoute>
                } />

                <Route path="/leaderboard" element={
                    <ProtectedRoute>
                        <LeaderboardPage />
                    </ProtectedRoute>
                } />

                <Route path="/settings" element={
                    <ProtectedRoute>
                        <SettingsPage />
                    </ProtectedRoute>
                } />
            </Routes>
        </HashRouter>
    );
}

export default App;