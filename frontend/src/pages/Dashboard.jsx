import { useState, useEffect, useContext } from 'react'
import { Card, Row, Col, Statistic, Table, Tag, Progress, Button, Space, DatePicker, message, Select, Form } from 'antd'
import {
  FileTextOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  UserOutlined,
  DownloadOutlined,
  WarningOutlined
} from '@ant-design/icons'
import { UserContext } from '../main'

const { RangePicker } = DatePicker
const { Option } = Select

export default function Dashboard() {
  const { user } = useContext(UserContext)
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [exportDateRange, setExportDateRange] = useState(null)
  const [exportLoading, setExportLoading] = useState(false)

  // 导出筛选条件
  const [exportFilters, setExportFilters] = useState({
    customer: '',
    assignee: '',
    priority: '',
    status: ''
  })
  const [engineers, setEngineers] = useState([])
  const [customers, setCustomers] = useState([])

  useEffect(() => {
    fetchStats()
    fetchEngineers()
    fetchCustomers()
  }, [])

  const fetchEngineers = async () => {
    try {
      const res = await fetch('/api/engineers')
      const data = await res.json()
      setEngineers(data)
    } catch (error) {
      console.error('Fetch engineers error:', error)
    }
  }

  const fetchCustomers = async () => {
    try {
      const res = await fetch('/api/tickets/customers')
      const data = await res.json()
      setCustomers(data)
    } catch (error) {
      console.error('Fetch customers error:', error)
    }
  }

  const fetchStats = async () => {
    try {
      const params = new URLSearchParams()
      if (user) {
        params.append('userId', user.id)
        params.append('userRole', user.role)
      }

      const res = await fetch(`/api/stats/summary?${params}`)
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`)
      }
      const data = await res.json()
      setStats(data)
    } catch (error) {
      console.error('Fetch stats error:', error)
      message.error('加载统计数据失败：' + error.message)
    } finally {
      setLoading(false)
    }
  }

  const handleExport = async (format) => {
    if (!exportDateRange || exportDateRange.length !== 2) {
      message.warning('请选择导出时间范围')
      return
    }

    setExportLoading(true)
    try {
      const startDate = exportDateRange[0].format('YYYY-MM-DD')
      const endDate = exportDateRange[1].format('YYYY-MM-DD')

      const params = new URLSearchParams({
        startDate,
        endDate,
        format
      })

      // 添加筛选条件
      if (exportFilters.customer) params.append('customer', exportFilters.customer)
      if (exportFilters.assignee) params.append('assignee', exportFilters.assignee)
      if (exportFilters.priority) params.append('priority', exportFilters.priority)
      if (exportFilters.status) params.append('status', exportFilters.status)

      const res = await fetch(`/api/stats/export?${params}`)

      if (res.ok) {
        const blob = await res.blob()
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        const filename = `tickets_${startDate}_${endDate}.${format}`
        link.setAttribute('download', filename)
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.URL.revokeObjectURL(url)
        message.success('导出成功')
      } else {
        const data = await res.json()
        message.error('导出失败：' + (data.error || '未知错误'))
      }
    } catch (error) {
      message.error('导出失败：' + error.message)
    } finally {
      setExportLoading(false)
    }
  }

  if (loading) return <div>加载中...</div>
  if (!stats) return <div>加载失败</div>

  const { overview, byPriority, byStatus, engineerWorkload } = stats

  return (
    <div>
      {/* 概览卡片 */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={4}>
          <Card>
            <Statistic
              title="总工单数"
              value={overview.total}
              prefix={<FileTextOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic
              title="待分配"
              value={overview.pending}
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic
              title="处理中"
              value={overview.processing}
              prefix={<UserOutlined />}
              valueStyle={{ color: '#13c2c2' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic
              title="今日解决"
              value={overview.resolvedToday}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="超过两周未关闭"
              value={overview.overdueTwoWeeks || 0}
              prefix={<WarningOutlined />}
              valueStyle={{ color: '#ff4d4f', fontWeight: 'bold' }}
            />
          </Card>
        </Col>
      </Row>

      {/* 工单数据导出 */}
      <Card title="工单数据导出" style={{ marginBottom: 24 }}>
        <div style={{ marginBottom: 16 }}>
          <Space direction="vertical" style={{ width: '100%' }}>
            {/* 第一行：时间范围和导出按钮 */}
            <Space>
              <span>时间范围：</span>
              <RangePicker
                value={exportDateRange}
                onChange={setExportDateRange}
                placeholder={['开始日期', '结束日期']}
              />
              <Button
                type="primary"
                icon={<DownloadOutlined />}
                loading={exportLoading}
                onClick={() => handleExport('xlsx')}
              >
                导出 Excel
              </Button>
              <Button
                icon={<DownloadOutlined />}
                loading={exportLoading}
                onClick={() => handleExport('csv')}
              >
                导出 CSV
              </Button>
            </Space>

            {/* 第二行：筛选条件 */}
            <Space wrap>
              <span>筛选条件：</span>
              <Select
                placeholder="选择客户"
                style={{ width: 180 }}
                value={exportFilters.customer || undefined}
                onChange={(value) => setExportFilters({ ...exportFilters, customer: value })}
                allowClear
                showSearch
                filterOption={(input, option) =>
                  option.children.toLowerCase().includes(input.toLowerCase())
                }
              >
                {customers.map(c => (
                  <Option key={c.id} value={c.id}>{c.name}</Option>
                ))}
              </Select>
              <Select
                placeholder="选择负责人"
                style={{ width: 150 }}
                value={exportFilters.assignee || undefined}
                onChange={(value) => setExportFilters({ ...exportFilters, assignee: value })}
                allowClear
              >
                {engineers.map(e => (
                  <Option key={e.id} value={e.id}>{e.name}</Option>
                ))}
              </Select>
              <Select
                placeholder="选择优先级"
                style={{ width: 120 }}
                value={exportFilters.priority || undefined}
                onChange={(value) => setExportFilters({ ...exportFilters, priority: value })}
                allowClear
              >
                <Option value="P0">P0 - 紧急</Option>
                <Option value="P1">P1 - 高</Option>
                <Option value="P2">P2 - 中</Option>
                <Option value="P3">P3 - 低</Option>
              </Select>
              <Select
                placeholder="选择状态"
                style={{ width: 120 }}
                value={exportFilters.status || undefined}
                onChange={(value) => setExportFilters({ ...exportFilters, status: value })}
                allowClear
              >
                <Option value="pending">待分配</Option>
                <Option value="assigned">已分配</Option>
                <Option value="processing">处理中</Option>
                <Option value="waiting_customer">待客户确认</Option>
                <Option value="resolved">已解决</Option>
                <Option value="closed">已关闭</Option>
              </Select>
            </Space>
          </Space>
        </div>
        <div style={{ color: '#999', fontSize: 12 }}>
          <p>导出字段说明：</p>
          <ul>
            <li>工单基本信息：编号、标题、客户、优先级、状态、负责人等</li>
            <li>问题描述：工单的详细描述内容</li>
            <li>解决方案：工单关闭时的最后回复内容</li>
            <li>附件图片：回复中包含的图片链接</li>
          </ul>
        </div>
      </Card>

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
              <div key={engineer.id} style={{ marginBottom: 20 }}>
                {/* 第一行：工程师名称和在线状态 */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{engineer.name}</span>
                  <Tag color={engineer.status === 'active' ? 'green' : 'default'}>
                    {engineer.status === 'active' ? '在线' : '离线'}
                  </Tag>
                </div>

                {/* 第二行：工单统计标签 */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 13 }}>
                  <span style={{
                    backgroundColor: '#e6f7ff',
                    color: '#1890ff',
                    padding: '2px 8px',
                    borderRadius: 4,
                    border: '1px solid #91d5ff'
                  }}>
                    已分配
                  </span>
                  <span style={{ color: '#666' }}>{engineer.assigned || 0} 个</span>

                  <span style={{
                    backgroundColor: '#fff7e6',
                    color: '#fa8c16',
                    padding: '2px 8px',
                    borderRadius: 4,
                    border: '1px solid #ffd591'
                  }}>
                    处理中
                  </span>
                  <span style={{ color: '#666' }}>{engineer.processing || 0} 个</span>

                  <span style={{ color: '#999' }}>总计: {engineer.total || 0} 个</span>
                </div>

                {/* 第三行：进度条和百分比 */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Progress
                    percent={engineer.percent}
                    showInfo={false}
                    strokeColor={engineer.percent >= 100 ? '#ff4d4f' : engineer.percent >= 80 ? '#faad14' : '#52c41a'}
                    trailColor="#f0f0f0"
                    style={{ flex: 1 }}
                  />
                  <span style={{
                    fontSize: 14,
                    fontWeight: 500,
                    color: engineer.percent >= 100 ? '#ff4d4f' : '#666'
                  }}>
                    {engineer.percent}%
                  </span>
                  {engineer.percent >= 100 && (
                    <span style={{ color: '#52c41a', fontSize: 16 }}>✓</span>
                  )}
                </div>
              </div>
            ))}
          </Card>
        </Col>
      </Row>

      {/* 超过两周未关闭工单 */}
      {stats.overdueTickets && stats.overdueTickets.length > 0 && (
        <Card
          title="超过两周未关闭工单"
          style={{ marginBottom: 24 }}
          extra={<Tag color="red">共 {overview.overdueTwoWeeks || 0} 个</Tag>}
        >
          <Table
            dataSource={stats.overdueTickets}
            pagination={false}
            size="small"
            rowKey="id"
            columns={[
              {
                title: '工单编号',
                dataIndex: 'id',
                width: 180
              },
              {
                title: '标题',
                dataIndex: 'title',
                ellipsis: true
              },
              {
                title: '客户',
                dataIndex: 'customerName',
                width: 120
              },
              {
                title: '优先级',
                dataIndex: 'priority',
                width: 80,
                render: (priority) => (
                  <Tag color={priority === 'P0' ? 'red' : priority === 'P1' ? 'orange' : 'blue'}>
                    {priority}
                  </Tag>
                )
              },
              {
                title: '状态',
                dataIndex: 'status',
                width: 100,
                render: (status) => {
                  const map = {
                    pending: '待分配',
                    assigned: '已分配',
                    processing: '处理中',
                    waiting_customer: '待客户确认'
                  }
                  return map[status] || status
                }
              },
              {
                title: '负责人',
                dataIndex: 'assigneeName',
                width: 100,
                render: (name) => name || '-'
              },
              {
                title: '已开放天数',
                dataIndex: 'daysOpen',
                width: 100,
                render: (days) => <Tag color="red">{days} 天</Tag>
              }
            ]}
          />
        </Card>
      )}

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
