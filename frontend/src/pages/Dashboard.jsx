import { useState, useEffect } from 'react'
import { Card, Row, Col, Statistic, Table, Tag, Progress } from 'antd'
import {
  TicketOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  TeamOutlined
} from '@ant-design/icons'

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchStats()
  }, [])

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/stats/summary')
      const data = await res.json()
      setStats(data)
    } catch (error) {
      console.error('Fetch stats error:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) return <div>加载中...</div>
  if (!stats) return <div>加载失败</div>

  const { overview, byPriority, byStatus, engineerWorkload } = stats

  return (
    <div>
      {/* 概览卡片 */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="总工单数"
              value={overview.total}
              prefix={<TicketOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="待分配"
              value={overview.pending}
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="处理中"
              value={overview.processing}
              prefix={<TeamOutlined />}
              valueStyle={{ color: '#13c2c2' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="今日解决"
              value={overview.resolvedToday}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      {/* 优先级分布 */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={12}>
          <Card title="优先级分布">
            {Object.entries(byPriority || {}).map(([priority, count]) => (
              <div key={priority} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Tag color={priority === 'P0' ? 'red' : priority === 'P1' ? 'orange' : 'blue'}>
                    {priority}
                  </Tag>
                  <span>{count} 个</span>
                </div>
                <Progress
                  percent={(count / overview.total) * 100}
                  showInfo={false}
                  strokeColor={
                    priority === 'P0' ? '#ff4d4f' :
                    priority === 'P1' ? '#fa8c16' : '#1890ff'
                  }
                />
              </div>
            ))}
          </Card>
        </Col>

        {/* 工程师负载 */}
        <Col span={12}>
          <Card title="工程师负载">
            {engineerWorkload.map(engineer => (
              <div key={engineer.id} style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span>{engineer.name}</span>
                  <Tag color={engineer.status === 'active' ? 'green' : 'default'}>
                    {engineer.status === 'active' ? '在线' : '离线'}
                  </Tag>
                </div>
                <div style={{ fontSize: 12, color: '#999' }}>
                  当前工单：{engineer.tickets} 个
                </div>
                <Progress
                  percent={(engineer.tickets / 10) * 100}
                  strokeColor={engineer.tickets > 8 ? '#ff4d4f' : '#52c41a'}
                />
              </div>
            ))}
          </Card>
        </Col>
      </Row>

      {/* 状态分布 */}
      <Card title="状态分布">
        <Table
          dataSource={Object.entries(byStatus || {}).map(([status, count]) => ({
            status,
            count,
            percent: ((count / overview.total) * 100).toFixed(1)
          }))}
          pagination={false}
          size="small"
          columns={[
            {
              title: '状态',
              dataIndex: 'status',
              render: (status) => {
                const map = {
                  pending: '待分配',
                  assigned: '已分配',
                  processing: '处理中',
                  waiting_customer: '待客户确认',
                  resolved: '已解决',
                  closed: '已关闭'
                }
                return map[status] || status
              }
            },
            {
              title: '数量',
              dataIndex: 'count'
            },
            {
              title: '占比',
              dataIndex: 'percent',
              render: (percent) => `${percent}%`
            }
          ]}
        />
      </Card>
    </div>
  )
}
