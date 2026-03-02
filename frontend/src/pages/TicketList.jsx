import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Table, Tag, Input, Select, Button, Space } from 'antd'
import { SearchOutlined, PlusOutlined } from '@ant-design/icons'

const { Option } = Select

// 优先级颜色映射
const priorityColors = {
  P0: 'red',
  P1: 'orange',
  P2: 'blue',
  P3: 'gray'
}

// 状态映射
const statusMap = {
  pending: { text: '待分配', color: 'default' },
  assigned: { text: '已分配', color: 'processing' },
  processing: { text: '处理中', color: 'processing' },
  waiting_customer: { text: '待客户确认', color: 'warning' },
  resolved: { text: '已解决', color: 'success' },
  closed: { text: '已关闭', color: 'default' }
}

export default function TicketList() {
  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(false)
  const [total, setTotal] = useState(0)
  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    search: ''
  })

  useEffect(() => {
    fetchTickets()
  }, [filters])

  const fetchTickets = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filters.status) params.append('status', filters.status)
      if (filters.priority) params.append('priority', filters.priority)
      
      const res = await fetch(`/api/tickets?${params}`)
      const data = await res.json()
      setTickets(data.data || [])
      setTotal(data.total || 0)
    } catch (error) {
      console.error('Fetch tickets error:', error)
    } finally {
      setLoading(false)
    }
  }

  const columns = [
    {
      title: '工单编号',
      dataIndex: 'id',
      key: 'id',
      width: 160,
      render: (id) => <Link to={`/ticket/${id}`}>{id}</Link>
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true
    },
    {
      title: '客户',
      dataIndex: 'customerName',
      key: 'customerName',
      width: 120
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (priority) => (
        <Tag color={priorityColors[priority]}>{priority}</Tag>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status) => (
        <Tag color={statusMap[status]?.color}>{statusMap[status]?.text}</Tag>
      )
    },
    {
      title: '负责人',
      dataIndex: ['assignee', 'name'],
      key: 'assignee',
      width: 100,
      render: (name) => name || '-'
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      width: 160,
      render: (date) => date ? new Date(date).toLocaleString('zh-CN') : '-'
    }
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <Space>
          <Input
            placeholder="搜索工单..."
            prefix={<SearchOutlined />}
            style={{ width: 200 }}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          />
          <Select
            placeholder="状态"
            style={{ width: 120 }}
            allowClear
            onChange={(value) => setFilters({ ...filters, status: value })}
          >
            <Option value="pending">待分配</Option>
            <Option value="assigned">已分配</Option>
            <Option value="processing">处理中</Option>
            <Option value="resolved">已解决</Option>
            <Option value="closed">已关闭</Option>
          </Select>
          <Select
            placeholder="优先级"
            style={{ width: 100 }}
            allowClear
            onChange={(value) => setFilters({ ...filters, priority: value })}
          >
            <Option value="P0">P0</Option>
            <Option value="P1">P1</Option>
            <Option value="P2">P2</Option>
            <Option value="P3">P3</Option>
          </Select>
        </Space>
        <Button type="primary" icon={<PlusOutlined />}>
          新建工单
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={tickets}
        loading={loading}
        rowKey="id"
        pagination={{
          total,
          pageSize: 20,
          showTotal: (total) => `共 ${total} 条`
        }}
      />
    </div>
  )
}
