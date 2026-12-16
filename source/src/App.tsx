import type { ReactNode } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { useAuth } from './auth'
import BoardEditor from './pages/BoardEditor'
import LoginPage from './pages/LoginPage'
import MyBoards from './pages/MyBoards'
import PublicBoard from './pages/PublicBoard'
import PublicBoards from './pages/PublicBoards'
import RegisterPage from './pages/RegisterPage'

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth()
  if (!ready) return <p className="muted center">Загрузка…</p>
  return user ? children : <Navigate to="/login" replace />
}

function Header() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  return (
    <header className="header">
      <Link className="header__logo" to="/">Доски</Link>
      <nav className="header__nav">
        <NavLink className="header__link" to="/" end>Публичные</NavLink>
        {user && <NavLink className="header__link" to="/boards">Мои доски</NavLink>}
      </nav>
      <div className="header__user">
        {user ? (
          <>
            <span>{user.name}</span>
            <button className="btn btn_ghost" type="button" onClick={() => logout().then(() => navigate('/login'))}>Выйти</button>
          </>
        ) : (
          <>
            <Link className="btn btn_ghost" to="/login">Вход</Link>
            <Link className="btn" to="/register">Регистрация</Link>
          </>
        )}
      </div>
    </header>
  )
}

export default function App() {
  return (
    <>
      <Header />
      <main className="main">
        <Routes>
          <Route path="/" element={<PublicBoards />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/boards" element={<RequireAuth><MyBoards /></RequireAuth>} />
          <Route path="/boards/:id" element={<RequireAuth><BoardEditor /></RequireAuth>} />
          <Route path="/board/:hash" element={<PublicBoard />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  )
}
