import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Descriptions, Tag, Card, List, Input, Button,
  Space, Divider, Select, message, Timeline
} from 'antd'
import { SendOutlined, ArrowLeftOutlined } from '@ant-design/icons'

const { Option } = Select
const { TextArea } = Input

const priorityColors = { P0: 'red', P1: 'orange', P2: 'blue', P3: 'gray' }
const statusOptions = [
  { value: 'pending', label: '待分配' },
  { value: 'assigned', label: '已分配' },
  { value: 'processing', label: '处理中' },
  { value: 'waiting_customer', label: '待客户确认' },
  { value: 'resolved', label: '已解决' },
  { value: 'closed', label: '已关闭' }
]

export default function TicketDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [ticket, setTicket] = useState(null)
  const [loading, setLoading] = useState(true)
  const [replyContent, setReplyContent] = useState('')
  const [engineers, setEngineers] = useState([])

  useEffect(() => {
    fetchTicket()
    fetchEngineers()
  }, [id])

  const fetchTicket = async () => {
    try {
      const res = await fetch(`/api/tickets/${id}`)
      const data = await res.json()
      setTicket(data)
    } catch (error) {
      message.error('加载工单失败')
    } finally {
      setLoading(false)
    }
  }

  const fetchEngineers = async () => {
    try {
      const res = await fetch('/api/engineers')
      const data = await res.json()
      setEngineers(data)
    } catch (error) {
      console.error('Fetch engineers error:', error)
    }
  }

  const handleReply = async () => {
    if (!replyContent.trim()) {
      message.warning('请输入回复内容')
      return
    }

    try {
      const res = await fetch(`/api/tickets/${id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: replyContent,
          senderId: 'current_user',
          senderName: '工程师',
          senderType: 'engineer',
          visibility: 'public'
        })
      })

      if (res.ok) {
        message.success('回复已发送')
        setReplyContent('')
        fetchTicket()
      } else {
        message.error('发送失败')
      }
    } catch (error) {
      message.error('发送失败：' + error.message)
    }
  }

  const handleAssign = async (assigneeId) => {
    try {
      const engineer = engineers.find(e => e.id === assigneeId)
      const res = await fetch(`/api/tickets/${id}/assign`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assigneeId,
          assigneeName: engineer?.name || ''
        })
      })

      if (res.ok) {
        message.success('分配成功')
        fetchTicket()
      } else {
        message.error('分配失败')
      }
    } catch (error) {
      message.error('分配失败：' + error.message)
    }
  }

  const handleStatusChange = async (status) => {
    try {
      const res = await fetch(`/api/tickets/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      })

      if (res.ok) {
        message.success('状态已更新')
        fetchTicket()
      } else {
        message.error('更新失败')
      }
    } catch (error) {
      message.error('更新失败：' + error.message)
    }
  }

  if (loading) return <div>加载中...</div>
  if (!ticket) return <div>工单不存在</div>

  return (
    <div>
      <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/')}>
        返回列表
      </Button>
      <Divider />

      {/* 工单信息 */}
      <Card title="工单详情" style={{ marginBottom: 24 }}>
        <Descriptions column={3} bordered>
          <Descriptions.Item label="工单编号">{ticket.id}</Descriptions.Item>
          <Descriptions.Item label="优先级">
            <Tag color={priorityColors[ticket.priority]}>{ticket.priority}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="状态">
            <Select
              value={ticket.status}
              style={{ width: 120 }}
              onChange={handleStatusChange}
            >
              {statusOptions.map(opt => (
                <Option key={opt.value} value={opt.value}>{opt.label}</Option>
              ))}
            </Select>
          </Descriptions.Item>
          <Descriptions.Item label="客户">{ticket.customerName}</Descriptions.Item>
          <Descriptions.Item label="渠道">{ticket.channel}</Descriptions.Item>
          <Descriptions.Item label="产品线">{ticket.productLine || '-'}</Descriptions.Item>
          <Descriptions.Item label="部署区域">{ticket.deployRegion || '-'}</Descriptions.Item>
          <Descriptions.Item label="负责人">
            <Select
              value={ticket.assigneeId}
              style={{ width: 150 }}
              onChange={handleAssign}
              placeholder="选择工程师"
            >
              {engineers.map(e => (
                <Option key={e.id} value={e.id}>{e.name}</Option>
              ))}
            </Select>
          </Descriptions.Item>
          <Descriptions.Item label="创建时间">
            {new Date(ticket.createdAt).toLocaleString('zh-CN')}
          </Descriptions.Item>
        </Descriptions>
        <Divider />
        <div><strong>问题描述：</strong></div>
        <p style={{ marginTop: 8 }}>{ticket.description}</p>
      </Card>

      {/* 消息记录 */}
      <Card title="沟通记录" style={{ marginBottom: 24 }}>
        <Timeline
          items={(ticket.messages || []).map((msg, idx) => ({
            key: idx,
            color: msg.senderType === 'customer' ? 'green' : 'blue',
            children: (
              <div>
                <div style={{ fontWeight: 500 }}>
                  {msg.senderName} · {new Date(msg.createdAt).toLocaleString('zh-CN')}
                  {msg.visibility === 'internal' && <Tag color="purple">内部</Tag>}
                </div>
                <div style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{msg.content}</div>
              </div>
            )
          }))}
        />
      </Card>

      {/* 回复输入框 */}
      <Card title="回复">
        <TextArea
          rows={4}
          value={replyContent}
          onChange={(e) => setReplyContent(e.target.value)}
          placeholder="输入回复内容..."
        />
        <div style={{ marginTop: 16, textAlign: 'right' }}>
          <Space>
            <Button>添加内部备注</Button>
            <Button type="primary" icon={<SendOutlined />} onClick={handleReply}>
              发送回复
            </Button>
          </Space>
        </div>
      </Card>
    </div>
  )
}
