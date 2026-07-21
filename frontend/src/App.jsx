import { Outlet, Link, useLocation } from 'react-router-dom'
import { Layout, Menu, Button, Tag, Space } from 'antd'
import {
  FileTextOutlined,
  BarChartOutlined,
  TeamOutlined,
  SettingOutlined,
  LogoutOutlined
} from '@ant-design/icons'
import { useContext } from 'react'
import { UserContext } from './main'

const { Header, Sider, Content } = Layout

export default function App() {
  const location = useLocation()
  const { user, isAdmin, logout } = useContext(UserContext)
  const selectedKey = location.pathname.startsWith('/customer') ? '/customers' : location.pathname

  const roleMap = {
    engineer: '工程师',
    senior: '高级工程师',
    admin: '管理员',
    super_admin: '超级管理员'
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={200}>
        <div style={{ height: 32, margin: 16, background: 'rgba(255,255,255,0.2)', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 'bold' }}>
          🎫 工单系统
        </div>
        <Menu theme="dark" mode="inline" selectedKeys={[selectedKey]}>
          <Menu.Item key="/" icon={<FileTextOutlined />}>
            <Link to="/">工单列表</Link>
          </Menu.Item>
          {/* 所有用户都显示数据看板 */}
          <Menu.Item key="/dashboard" icon={<BarChartOutlined />}>
            <Link to="/dashboard">数据看板</Link>
          </Menu.Item>
          <Menu.Item key="/customers" icon={<TeamOutlined />}>
            <Link to="/customers">客户列表</Link>
          </Menu.Item>
          {/* 只有管理员显示管理后台 */}
          {isAdmin && (
            <Menu.Item key="/admin" icon={<SettingOutlined />}>
              <Link to="/admin">管理后台</Link>
            </Menu.Item>
          )}
        </Menu>
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 18, fontWeight: 500 }}>客户案例工单系统</span>
          <Space>
            <span>
              👤 {user?.name}
              <Tag color={isAdmin ? 'red' : 'blue'} style={{ marginLeft: 8 }}>
                {roleMap[user?.role] || user?.role}
              </Tag>
            </span>
            <Button icon={<LogoutOutlined />} onClick={logout}>
              退出
            </Button>
          </Space>
        </Header>
        <Content style={{ margin: 24, padding: 24, background: '#fff', minHeight: 280 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}
