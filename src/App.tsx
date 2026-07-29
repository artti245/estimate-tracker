import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext.tsx";
import { LogIn, Loader2, ShieldAlert } from "lucide-react";
import { OwnerDashboard } from "./pages/OwnerDashboard.tsx";
import { ForemanDashboard } from "./pages/ForemanDashboard.tsx";

const roleLabels: Record<string, string> = {
  owner: "Владелец",
  foreman: "Прораб",
  pending: "Без доступа",
};

export default function App() {
  const { firebaseUser, appUser, loading, signIn, logOut } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white p-8 rounded-xl shadow-sm max-w-sm w-full text-center">
          <h1 className="text-2xl font-bold mb-2">Система учёта</h1>
          <p className="text-gray-500 mb-6">Войдите для управления объектами и отчётами.</p>
          <button
            onClick={signIn}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors"
          >
            <LogIn className="w-5 h-5" />
            Войти через Google
          </button>
        </div>
      </div>
    );
  }

  // Ждём, пока подтянется профиль из БД
  if (!appUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  // Новые аккаунты создаются без роли: вход выполнен, но доступа к данным нет,
  // пока владелец не назначит роль явно.
  if (appUser.role === "pending") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="bg-white p-8 rounded-xl shadow-sm max-w-md w-full text-center">
          <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto mb-4" />
          <h1 className="text-xl font-bold mb-2">Доступ не выдан</h1>
          <p className="text-gray-500 mb-6">
            Аккаунт <span className="font-medium text-gray-700">{appUser.username}</span> зарегистрирован,
            но роль ещё не назначена. Обратитесь к владельцу, чтобы получить доступ.
          </p>
          <button onClick={logOut} className="text-sm text-gray-500 hover:text-gray-900">
            Выйти
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans">
      <header className="bg-white border-b px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="font-bold text-lg text-blue-900">Система учёта</div>
        <div className="flex items-center gap-4">
          <span className="text-sm font-medium">
            {appUser.username} ({roleLabels[appUser.role] ?? appUser.role})
          </span>
          <button onClick={logOut} className="text-sm text-gray-500 hover:text-gray-900">Выйти</button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full">
        <Routes>
          <Route path="/" element={<Navigate to={appUser.role === 'owner' ? '/owner' : '/foreman'} replace />} />

          <Route path="/owner/*" element={
            appUser.role === 'owner' ? <OwnerDashboard /> : <Navigate to="/foreman" replace />
          } />

          <Route path="/foreman/*" element={
            appUser.role === 'foreman' ? <ForemanDashboard /> : <Navigate to="/owner" replace />
          } />
        </Routes>
      </main>
    </div>
  );
}
