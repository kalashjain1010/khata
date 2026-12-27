import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import Accounts from './pages/Accounts'
import Home from './pages/Home'
import Journal from './pages/Journal'
import Reports from './pages/Reports'

export default function App() {
  return (
    <div className="app">
      <header>
        <strong>Khata</strong>
        <nav>
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/journal">Journal</NavLink>
          <NavLink to="/accounts">Accounts</NavLink>
          <NavLink to="/reports">Reports</NavLink>
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/journal" element={<Journal />} />
        <Route path="/accounts" element={<Accounts />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}
