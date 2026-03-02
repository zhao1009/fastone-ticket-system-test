import { Outlet, Link, useLocation } from 'react-router-dom'
import { Layout, Menu } from 'antd'
import {
  TicketOutlined,
  DashboardOutlined,
  SettingOutlined
} from '@ant-design/icons'

const { Header, Sider, Content } = Layout

export default function App() {
  const location = useLocation()

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={200}>
        <div style={{ height: 32, margin: 16, background: 'rgba(255,255,255,0.2)', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 'bold' }}>
          🎫 工单系统
        </div>
        <Menu theme="dark" mode="inline" selectedKeys={[location.pathname]}>
          <Menu.Item key="/" icon={<TicketOutlined />}>
            <Link to="/">工单列表</Link>
          </Menu.Item>
          <Menu.Item key="/dashboard" icon={<DashboardOutlined />}>
            <Link to="/dashboard">数据看板</Link>
          </Menu.Item>
          <Menu.Item key="/admin" icon={<SettingOutlined />}>
            <Link to="/admin">管理后台</Link>
          </Menu.Item>
        </Menu>
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 18, fontWeight: 500 }}>客户案例工单系统</span>
          <span>👤 工程师</span>
        </Header>
        <Content style={{ margin: 24, padding: 24, background: '#fff', minHeight: 280 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}
