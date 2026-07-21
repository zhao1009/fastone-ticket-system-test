import React, { useState, useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'

import App from './App'
import Login from './pages/Login'
import TicketList from './pages/TicketList'
import TicketDetail from './pages/TicketDetail'
import Dashboard from './pages/Dashboard'
import PersonalDashboard from './pages/PersonalDashboard'
import Admin from './pages/Admin'
import CustomerProfile from './pages/CustomerProfile'

// 用户上下文
export const UserContext = React.createContext(null)

function AppWithAuth() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // 检查本地存储的用户信息
    const storedUser = localStorage.getItem('ticket_user')
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser))
      } catch (e) {
        localStorage.removeItem('ticket_user')
      }
    }
    setLoading(false)
  }, [])

  const handleLogin = (userData) => {
    setUser(userData)
    localStorage.setItem('ticket_user', JSON.stringify(userData))
  }

  const handleLogout = () => {
    setUser(null)
    localStorage.removeItem('ticket_user')
  }

  if (loading) {
    return <div style={{ height: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>加载中...</div>
  }

  // 未登录，显示登录页面
  if (!user) {
    return <Login onLogin={handleLogin} />
  }

  // 判断是否为管理员
  const isAdmin = user.role === 'admin' || user.role === 'super_admin'

  return (
    <UserContext.Provider value={{ user, isAdmin, logout: handleLogout }}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<App />}>            <Route index element={<TicketList />} />
            <Route path="ticket/:id" element={<TicketDetail />} />
            {/* 管理员显示全局数据看板，工程师显示个人数据看板 */}
            <Route path="dashboard" element={isAdmin ? <Dashboard /> : <PersonalDashboard />} />
            <Route path="customers" element={<Admin customerOnly />} />
            {/* 只有管理员可以访问管理后台 */}
            <Route path="admin" element={isAdmin ? <Admin /> : <Navigate to="/" />} />
            <Route path="customer/:id/profile" element={<CustomerProfile />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </UserContext.Provider>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ConfigProvider locale={zhCN}>
      <AppWithAuth />
    </ConfigProvider>
  </React.StrictMode>
)
