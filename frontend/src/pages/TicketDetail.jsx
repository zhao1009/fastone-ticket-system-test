import { useState, useEffect, useContext } from 'react'
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom'
import {
  Descriptions, Tag, Card, List, Input, Button,
  Space, Divider, Select, message, Timeline, Image
} from 'antd'
import { SendOutlined, ArrowLeftOutlined, PictureOutlined, CloseCircleOutlined } from '@ant-design/icons'
import ReactMarkdown from 'react-markdown'
import { UserContext } from '../main'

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
  const location = useLocation()
  const { user, isAdmin } = useContext(UserContext)
  const [ticket, setTicket] = useState(null)
  const [loading, setLoading] = useState(true)
  const [replyContent, setReplyContent] = useState('')
  const [replyImages, setReplyImages] = useState([])
  const [engineers, setEngineers] = useState([])

  useEffect(() => {
    fetchTicket()
    fetchEngineers()
  }, [id])

  const fetchTicket = async () => {
    try {
      const res = await fetch(`/api/tickets/${id}`)
      if (!res.ok) {
        if (res.status === 404) {
          message.error('工单不存在')
        } else {
          throw new Error(`HTTP error! status: ${res.status}`)
        }
        return
      }
      const data = await res.json()
      setTicket(data)
    } catch (error) {
      console.error('Fetch ticket error:', error)
      message.error('加载工单失败：' + error.message)
    } finally {
      setLoading(false)
    }
  }

  const fetchEngineers = async () => {
    try {
      const res = await fetch('/api/engineers')
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`)
      }
      const data = await res.json()
      setEngineers(data)
    } catch (error) {
      console.error('Fetch engineers error:', error)
      message.error('加载工程师列表失败')
    }
  }

  const deleteUploadedImage = async (url) => {
    if (!url) return
    const filename = url.split('/').pop()
    if (!filename) return
    try {
      await fetch(`/api/upload/${encodeURIComponent(filename)}`, { method: 'DELETE' })
    } catch (error) {
      console.warn('Delete uploaded image failed:', error)
    }
  }

  const deleteUploadedImages = async (urls) => {
    await Promise.all((urls || []).map(deleteUploadedImage))
  }

  const handleImageUpload = async (file) => {
    const formData = new FormData()
    formData.append('file', file)
    
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      })
      const data = await res.json()
      if (res.ok) {
        setReplyImages([...replyImages, data.url])
        // 在内容中插入图片 markdown
        const imageMarkdown = `\n![${file.name}](${data.url})\n`
        setReplyContent(replyContent + imageMarkdown)
        return true
      } else {
        message.error('上传失败：' + data.error)
        return false
      }
    } catch (error) {
      message.error('上传失败：' + error.message)
      return false
    }
  }

  const handleReply = async (isInternal = false, closeTicket = false) => {
    if (!replyContent.trim() && replyImages.length === 0) {
      message.warning('请输入回复内容或上传图片')
      return
    }

    if (!user) {
      message.error('请先登录')
      return
    }

    try {
      const res = await fetch(`/api/tickets/${id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: replyContent,
          senderId: user.id,
          senderName: user.name,
          senderType: 'engineer',
          visibility: isInternal ? 'internal' : 'public',
          // 图片已经包含在 content 的 markdown 中，不需要单独保存 attachments
          closeTicket
        })
      })

      if (res.ok) {
        const submittedContent = replyContent
        const unusedImages = replyImages.filter(url => !submittedContent.includes(url))
        if (unusedImages.length > 0) {
          await deleteUploadedImages(unusedImages)
        }
        message.success(closeTicket ? '回复已发送，工单已关闭' : isInternal ? '内部备注已添加' : '回复已发送')
        setReplyContent('')
        setReplyImages([])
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

  const customerDetail = ticket.customerDetail || {}
  const platformVersion = ticket.platformVersion || customerDetail.currentVersion || '-'
  const siteDescription = customerDetail.siteDescription || '-'
  const serviceLevel = customerDetail.serviceLevel || '-'
  const customerStage = ticket.stage || customerDetail.stage || '-'
  const renderInfoTag = (value) => (
    value && value !== '-'
      ? <Tag color="blue" style={{ marginInlineEnd: 0 }}>{value}</Tag>
      : '-'
  )
  const renderStageTag = (value) => (
    value && value !== '-'
      ? <Tag color="green" style={{ marginInlineEnd: 0 }}>{value}</Tag>
      : '-'
  )

  return (
    <div>
      <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/')}>
        返回列表
      </Button>
      <Divider />

      {/* 工单标题 */}
      <div style={{ marginBottom: 16, padding: '16px', background: '#f0f5ff', borderRadius: 8, borderLeft: '4px solid #1890ff' }}>
        <div style={{ fontSize: 16, fontWeight: 500, color: '#1f1f1f' }}>{ticket.title}</div>
      </div>

      {/* 工单信息 */}
      <Card style={{ marginBottom: 24 }}>
        <Descriptions column={3} bordered>
          <Descriptions.Item label="工单编号">{ticket.id}</Descriptions.Item>
          <Descriptions.Item label="优先级">
            <Tag color={priorityColors[ticket.priority]}>{ticket.priority}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="客户">
            {ticket.customerId ? (
              <Link
                to={`/customer/${encodeURIComponent(ticket.customerId)}/profile`}
                state={{ from: `${location.pathname}${location.search}` }}
              >
                {ticket.customerName || ticket.customerId}
              </Link>
            ) : (
              ticket.customerName || '-'
            )}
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
          <Descriptions.Item label="客户阶段">{renderStageTag(customerStage)}</Descriptions.Item>
          <Descriptions.Item label="产品线">{renderInfoTag(ticket.productLine)}</Descriptions.Item>
          <Descriptions.Item label="版本">{renderInfoTag(platformVersion)}</Descriptions.Item>
          <Descriptions.Item label="部署区域">{ticket.deployRegion || '-'}</Descriptions.Item>
          <Descriptions.Item label="站点描述">{siteDescription}</Descriptions.Item>
          <Descriptions.Item label="服务等级">{renderInfoTag(serviceLevel)}</Descriptions.Item>
          <Descriptions.Item label="创建时间">
            {new Date(ticket.createdAt).toLocaleString('zh-CN')}
          </Descriptions.Item>
        </Descriptions>
        <Divider />
        <div><strong>问题描述：</strong></div>
        <div style={{ marginTop: 8 }}>
          <ReactMarkdown
            components={{
              img: ({ node, ...props }) => (
                <Image 
                  {...props} 
                  style={{ maxWidth: '100%', maxHeight: 400, borderRadius: 4 }}
                  preview={{ mask: '点击放大' }}
                />
              )
            }}
          >
            {ticket.description || ''}
          </ReactMarkdown>
        </div>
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
                <div style={{ marginTop: 8 }}>
                  <ReactMarkdown
                    components={{
                      img: ({ node, ...props }) => (
                        <Image 
                          {...props} 
                          style={{ maxWidth: '100%', maxHeight: 400, borderRadius: 4 }}
                          preview={{ 
                            mask: '点击放大',
                            maskClassName: 'image-preview-mask'
                          }}
                        />
                      )
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>
              </div>
            )
          }))}
        />
      </Card>

      {/* 回复输入框 */}
      <Card title="回复">
        <div onPaste={async (e) => {
          const items = e.clipboardData.items
          for (const item of items) {
            if (item.type.startsWith('image/')) {
              e.preventDefault()
              const file = item.getAsFile()
              const formData = new FormData()
              formData.append('file', file)
              
              try {
                const res = await fetch('/api/upload', {
                  method: 'POST',
                  body: formData
                })
                const data = await res.json()
                if (res.ok) {
                  const imageMarkdown = `\n![image](${data.url})\n`
                  setReplyContent(prev => prev + imageMarkdown)
                  setReplyImages(prev => [...prev, data.url])
                  message.success('图片已粘贴')
                }
              } catch (error) {
                message.error('图片上传失败')
              }
              break
            }
          }
        }}>
          <TextArea
            rows={4}
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            onKeyDown={(e) => {
              if (e.ctrlKey && e.key === 'Enter') {
                handleReply(false)
              }
            }}
            placeholder="输入回复内容，支持 Markdown 格式，可直接粘贴图片..."
          />
        </div>
        
        {/* 提示文字 */}
        <div style={{ marginTop: 4, fontSize: 12, color: '#999' }}>
          提示：可直接粘贴截图，支持 Ctrl+Enter 快速发送
        </div>
        
        {/* Markdown 预览 */}
        {replyContent && (
          <div style={{ marginTop: 12, padding: 12, background: '#f5f5f5', borderRadius: 4 }}>
            <div style={{ fontSize: 12, color: '#666', marginBottom: 8 }}>预览：</div>
            <ReactMarkdown
              components={{
                img: ({ node, ...props }) => (
                  <img 
                    {...props} 
                    style={{ maxWidth: '100%', maxHeight: 200, borderRadius: 4 }}
                  />
                )
              }}
            >
              {replyContent}
            </ReactMarkdown>
          </div>
        )}
        
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space>
            <input
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              id="image-upload"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  handleImageUpload(e.target.files[0])
                }
              }}
            />
            <Button icon={<PictureOutlined />} onClick={() => document.getElementById('image-upload').click()}>
              上传图片
            </Button>
          </Space>
          <Space>
            <Button onClick={() => handleReply(true)}>添加内部备注</Button>
            <Button type="primary" icon={<SendOutlined />} onClick={() => handleReply(false)}>
              发送回复
            </Button>
            <Button type="primary" danger icon={<CloseCircleOutlined />} onClick={() => handleReply(false, true)}>
              回复并关闭
            </Button>
          </Space>
        </div>
      </Card>
    </div>
  )
}
