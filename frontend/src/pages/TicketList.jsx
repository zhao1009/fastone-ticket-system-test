import { useState, useEffect, useContext } from 'react'
import { Link } from 'react-router-dom'
import { Table, Tag, Input, Select, Button, Space, Modal, Form, message, Image, Card, DatePicker } from 'antd'
import { SearchOutlined, PlusCircleOutlined, PictureOutlined } from '@ant-design/icons'
import { UserContext } from '../main'
import ReactMarkdown from 'react-markdown'

const { Option } = Select
const { TextArea } = Input
const { RangePicker } = DatePicker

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
  const { user, isAdmin } = useContext(UserContext)
  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(false)
  const [total, setTotal] = useState(0)
  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    search: '',
    searchField: 'all',
    dateRange: null
  })
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 20
  })
  const [modalVisible, setModalVisible] = useState(false)
  const [form] = Form.useForm()
  const descriptionValue = Form.useWatch('description', form) || ''
  const selectedCustomerId = Form.useWatch('customerId', form)

  // 客户列表（从飞书文档获取）
  const [customers, setCustomers] = useState([])
  const [customersLoading, setCustomersLoading] = useState(false)

  // 配置项状态
  const [configs, setConfigs] = useState({
    stage: [],
    customerName: [],
    productLine: [],
    platformVersion: [],
    deployRegion: [],
    eventType: []
  })
  const [engineers, setEngineers] = useState([])

  // 问题描述中的图片
  const [descriptionImages, setDescriptionImages] = useState([])
  const [descriptionContent, setDescriptionContent] = useState('')

  useEffect(() => {
    fetchCustomers()
    fetchConfigs()
    fetchEngineers()
  }, [])

  // 监听筛选条件变化（状态、优先级、日期范围），自动重新获取数据
  useEffect(() => {
    // 确保 user 已加载后再获取数据
    if (user) {
      // 筛选条件变化时重置到第一页
      setPagination(prev => ({ ...prev, current: 1 }))
      fetchTickets(1)
    }
  }, [filters.status, filters.priority, filters.dateRange, user])

  // 搜索防抖处理 - 增加延迟时间避免频繁请求
  useEffect(() => {
    // 确保 user 已加载后再获取数据
    if (!user) return

    const timer = setTimeout(() => {
      if (filters.search !== undefined) {
        // 搜索时重置到第一页
        setPagination(prev => ({ ...prev, current: 1 }))
        fetchTickets(1)
      }
    }, 800) // 800ms 防抖，减少请求频率
    return () => clearTimeout(timer)
  }, [filters.search, filters.searchField, user])

  const fetchTickets = async (page = pagination.current) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      // 添加分页参数
      params.append('page', page)
      params.append('limit', pagination.pageSize)

      if (filters.status) params.append('status', filters.status)
      if (filters.priority) params.append('priority', filters.priority)
      if (filters.search) {
        params.append('search', filters.search)
        params.append('searchField', filters.searchField || 'all')
      }
      // 时间范围
      if (filters.dateRange && filters.dateRange.length === 2) {
        params.append('startDate', filters.dateRange[0].format('YYYY-MM-DD'))
        params.append('endDate', filters.dateRange[1].format('YYYY-MM-DD'))
      }

      // 传递用户信息用于权限过滤
      if (user) {
        params.append('userId', user.id)
        params.append('userRole', user.role)
      }

      const res = await fetch(`/api/tickets?${params}`)
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`)
      }
      const data = await res.json()
      setTickets(data.data || [])
      setTotal(data.total || 0)
    } catch (error) {
      console.error('Fetch tickets error:', error)
      message.error('加载工单列表失败：' + error.message)
    } finally {
      setLoading(false)
    }
  }

  // 从飞书文档获取客户列表
  const fetchCustomers = async () => {
    setCustomersLoading(true)
    try {
      const res = await fetch('/api/tickets/customers')
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`)
      const data = await res.json()
      setCustomers(data || [])
    } catch (error) {
      console.error('Fetch customers error:', error)
      message.error('加载客户列表失败：' + error.message)
    } finally {
      setCustomersLoading(false)
    }
  }

  const fetchConfigs = async () => {
    try {
      const res = await fetch('/api/configs')
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`)
      const data = await res.json()
      setConfigs({
        stage: data.stage || [],
        customerName: data.customerName || [],
        productLine: data.productLine || [],
        platformVersion: data.platformVersion || [],
        deployRegion: data.deployRegion || [],
        eventType: data.eventType || []
      })
    } catch (error) {
      console.error('Fetch configs error:', error)
      message.error('加载配置失败')
    }
  }

  const fetchEngineers = async () => {
    try {
      const res = await fetch('/api/engineers')
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`)
      const data = await res.json()
      setEngineers(data)
    } catch (error) {
      console.error('Fetch engineers error:', error)
      message.error('加载工程师列表失败')
    }
  }

  // 处理图片上传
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

  const formatDateValue = (date) => {
    if (!date) return undefined
    const parsed = new Date(date)
    if (Number.isNaN(parsed.getTime())) return undefined
    return parsed.toLocaleDateString('zh-CN')
  }

  const selectedCustomer = customers.find(customer => customer.value === selectedCustomerId)
  const selectedServiceLevel = selectedCustomer?.serviceLevel || ''
  const selectedServiceExpireDate = formatDateValue(selectedCustomer?.serviceExpireDate) || ''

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
        setDescriptionImages([...descriptionImages, data.url])
        // 在内容中插入图片 markdown
        const imageMarkdown = `\n![image](${data.url})\n`
        const newContent = descriptionValue + imageMarkdown
        setDescriptionContent(newContent)
        form.setFieldsValue({ description: newContent })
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

  // 处理客户选择变化 - 自动填充客户信息
  const handleCustomerChange = (customerId) => {
    if (!customerId) {
      // 清空自动填充的字段
      form.setFieldsValue({
        stage: undefined,
        productLine: undefined,
        platformVersion: undefined,
        deployRegion: undefined,
        serviceLevel: undefined,
        serviceExpireDate: undefined
      })
      return
    }

    const customer = customers.find(c => c.value === customerId)
    if (customer) {
      // 自动填充客户信息
      const updates = {}
      if (customer.stage) updates.stage = customer.stage
      if (customer.productLines) {
        // productLines 可能是字符串或数组
        updates.productLine = Array.isArray(customer.productLines)
          ? customer.productLines[0]
          : customer.productLines
      }
      const platformVersion = customer.platformVersion || customer.currentVersion
      if (platformVersion) updates.platformVersion = platformVersion
      if (customer.deployRegion) updates.deployRegion = customer.deployRegion
      updates.serviceLevel = customer.serviceLevel || ''
      updates.serviceExpireDate = formatDateValue(customer.serviceExpireDate) || ''

      form.setFieldsValue(updates)

      message.success(`已自动填充客户信息：${customer.label}`)
    }
  }

  const handleCreateTicket = async (values) => {
    try {
      // 生成格式化时间戳: YYYYMMDDHHmmss
      const now = new Date()
      const timestamp = now.getFullYear().toString() +
                       String(now.getMonth() + 1).padStart(2, '0') +
                       String(now.getDate()).padStart(2, '0') +
                       String(now.getHours()).padStart(2, '0') +
                       String(now.getMinutes()).padStart(2, '0') +
                       String(now.getSeconds()).padStart(2, '0')
      const randomCode = Math.random().toString(36).substr(2, 4).toUpperCase()
      const ticketId = `TK-${timestamp}-${randomCode}`;

      // 获取选中的工程师信息
      const selectedEngineer = values.assigneeId ? engineers.find(e => e.id === values.assigneeId) : null;

      // 只有管理员可以直接分配给其他工程师
      // 工程师只能分配给自己
      let assigneeId = values.assigneeId || null;
      let assigneeName = selectedEngineer ? selectedEngineer.name : null;

      if (!isAdmin && assigneeId && assigneeId !== user.id) {
        message.warning('您只能将工单分配给自己');
        assigneeId = null;
        assigneeName = null;
      }

      // 获取客户信息
      const customer = customers.find(c => c.value === values.customerId);

      // 检查是否选择了客户
      if (!values.customerId) {
        message.error('请选择客户');
        return;
      }

      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: ticketId,
          title: values.title,
          description: values.description,
          customerId: values.customerId,
          customerName: customer ? customer.label : '未知客户',
          channel: values.channel || 'web',
          priority: values.priority || 'P2',
          status: 'pending',
          stage: values.stage,
          productLine: values.productLine,
          platformVersion: values.platformVersion,
          deployRegion: values.deployRegion,
          category: values.eventType,
          // 如果选择了工程师，直接分配
          assigneeId: assigneeId,
          assigneeName: assigneeName
        })
      })

      if (res.ok) {
        const submittedDescription = values.description || ''
        const unusedImages = descriptionImages.filter(url => !submittedDescription.includes(url))
        if (unusedImages.length > 0) {
          await deleteUploadedImages(unusedImages)
        }
        message.success('工单创建成功')
        setModalVisible(false)
        form.resetFields()
        setDescriptionContent('')
        setDescriptionImages([])
        fetchTickets()
      } else {
        const errorData = await res.json().catch(() => ({}));
        message.error('创建失败：' + (errorData.error || '未知错误'));
        console.error('Create ticket error:', errorData);
      }
    } catch (error) {
      message.error('创建失败：' + error.message)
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
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 160,
      render: (date) => date ? new Date(date).toLocaleString('zh-CN') : '-'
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
      {/* 搜索区域 */}
      <Card style={{ marginBottom: 16 }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          {/* 第一行：搜索范围和搜索框 */}
          <Space>
            <Select
              placeholder="搜索范围"
              style={{ width: 120 }}
              value={filters.searchField}
              onChange={(value) => setFilters({ ...filters, searchField: value })}
            >
              <Option value="all">全部字段</Option>
              <Option value="id">工单编号</Option>
              <Option value="title">标题</Option>
              <Option value="customerName">客户名称</Option>
              <Option value="assigneeName">负责人</Option>
            </Select>
            <Input
              placeholder="搜索关键词..."
              prefix={<SearchOutlined />}
              style={{ width: 200 }}
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              onPressEnter={() => {
                setPagination(prev => ({ ...prev, current: 1 }))
                fetchTickets(1)
              }}
              allowClear
            />
            <Button type="primary" icon={<SearchOutlined />} onClick={() => {
              setPagination(prev => ({ ...prev, current: 1 }))
              fetchTickets(1)
            }}>
              搜索
            </Button>
          </Space>

          {/* 第二行：筛选条件 */}
          <Space>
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
            <RangePicker
              placeholder={['开始日期', '结束日期']}
              value={filters.dateRange}
              onChange={(dates) => setFilters({ ...filters, dateRange: dates })}
            />
          </Space>
        </Space>
      </Card>

      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" icon={<PlusCircleOutlined />} onClick={() => setModalVisible(true)}>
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
          current: pagination.current,
          pageSize: pagination.pageSize,
          showTotal: (total) => `共 ${total} 条`,
          onChange: (page, pageSize) => {
            setPagination({ current: page, pageSize })
            fetchTickets(page)
          }
        }}
      />

      {/* 新建工单弹窗 */}
      <Modal
        title="新建工单"
        open={modalVisible}
        onCancel={() => {
          setModalVisible(false)
          form.resetFields()
          deleteUploadedImages(descriptionImages)
          setDescriptionContent('')
          setDescriptionImages([])
        }}
        onOk={() => {
          form.validateFields()
            .then(handleCreateTicket)
            .catch(() => message.error('请填写必填项后再提交'))
        }}
        width={700}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreateTicket}
          onFinishFailed={() => message.error('请填写必填项后再提交')}
        >
          <Form.Item
            name="title"
            label="工单标题"
            rules={[{ required: true, message: '请输入工单标题' }]}
          >
            <Input placeholder="请输入工单标题" />
          </Form.Item>
          <Form.Item
            name="description"
            label="问题描述"
            rules={[{ required: true, message: '请输入问题描述' }]}
          >
            <TextArea
              rows={4}
              placeholder="请输入问题描述，支持直接粘贴图片..."
              onPaste={async (e) => {
              const items = e.clipboardData.items
              for (const item of items) {
                if (item.type.startsWith('image/')) {
                  e.preventDefault()
                  const file = item.getAsFile()
                  await handleImageUpload(file)
                  break
                }
              }
            }}
              onChange={(e) => setDescriptionContent(e.target.value)}
            />
          </Form.Item>

          {/* 图片预览 */}
          {descriptionImages.length > 0 && (
            <Form.Item label="已添加图片">
              <Space wrap>
                {descriptionImages.map((url, idx) => (
                  <div key={idx} style={{ position: 'relative' }}>
                    <Image
                      src={url}
                      alt={`upload-${idx}`}
                      style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 4 }}
                      preview={{ mask: '查看' }}
                    />
                    <Button
                      size="small"
                      danger
                      style={{ position: 'absolute', top: -8, right: -8, padding: '0 4px', minWidth: 'auto' }}
                      onClick={() => {
                        setDescriptionImages(descriptionImages.filter((_, i) => i !== idx))
                        // 从内容中移除该图片的 markdown
                        const imgMarkdown = `![image](${url})`
                        const newContent = descriptionValue.replace(imgMarkdown, '').trim()
                        setDescriptionContent(newContent)
                        form.setFieldsValue({ description: newContent })
                        deleteUploadedImage(url)
                      }}
                    >
                      ×
                    </Button>
                  </div>
                ))}
              </Space>
            </Form.Item>
          )}

          {/* 上传图片按钮 */}
          <Form.Item>
            <input
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              id="desc-image-upload"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  handleImageUpload(e.target.files[0])
                }
              }}
            />
            <Button
              icon={<PictureOutlined />}
              onClick={() => document.getElementById('desc-image-upload').click()}
            >
              上传图片
            </Button>
            <span style={{ marginLeft: 8, color: '#999', fontSize: 12 }}>
              或直接粘贴截图
            </span>
          </Form.Item>
          <Form.Item
            name="customerId"
            label="客户名称"
            rules={[{ required: true, message: '请选择客户名称' }]}
          >
            <Select
              placeholder="请选择客户"
              allowClear
              showSearch
              loading={customersLoading}
              onChange={handleCustomerChange}
              optionFilterProp="label"
              optionLabelProp="label"
            >
              {customers.map(item => {
                // 构建额外信息字符串
                const extraInfo = [
                  item.deployId,
                  item.productLines,
                  item.currentVersion,
                  item.deployRegion,
                  item.stage,
                  item.serviceLevel,
                  formatDateValue(item.serviceExpireDate),
                  item.siteDescription
                ].filter(Boolean).join(' | ')

                return (
                  <Option key={item.value} value={item.value} label={item.label}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span>{item.label}</span>
                      {extraInfo && (
                        <span style={{ fontSize: '12px', color: '#999' }}>
                          {extraInfo}
                        </span>
                      )}
                    </div>
                  </Option>
                )
              })}
            </Select>
          </Form.Item>

          {/* 只有管理员可以分配给任意工程师，工程师只能分配给自己 */}
          {isAdmin ? (
            <Form.Item
              name="assigneeId"
              label="分配给工程师（可选）"
            >
              <Select placeholder="请选择工程师（不选则为待分配）" allowClear>
                {engineers.map(engineer => (
                  <Option key={engineer.id} value={engineer.id}>{engineer.name}</Option>
                ))}
              </Select>
            </Form.Item>
          ) : (
            <Form.Item
              name="assigneeId"
              label="分配给自己"
              initialValue={user?.id}
            >
              <Select disabled>
                <Option value={user?.id}>{user?.name}（我自己）</Option>
              </Select>
            </Form.Item>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <Form.Item
              label="服务等级"
            >
              <Input readOnly value={selectedServiceLevel} placeholder="选择客户后自动带入" />
            </Form.Item>

            <Form.Item
              label="服务到期时间"
            >
              <Input readOnly value={selectedServiceExpireDate} placeholder="选择客户后自动带入" />
            </Form.Item>

            <Form.Item
              name="stage"
              label="客户阶段"
            >
              <Select placeholder="请选择" allowClear>
                {configs.stage.map(item => (
                  <Option key={item.value} value={item.value}>{item.label}</Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item
              name="productLine"
              label="产品线"
            >
              <Select placeholder="请选择" allowClear>
                {configs.productLine.map(item => (
                  <Option key={item.value} value={item.value}>{item.label}</Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item
              name="platformVersion"
              label="平台版本"
            >
              <Select placeholder="请选择" allowClear>
                {configs.platformVersion.map(item => (
                  <Option key={item.value} value={item.value}>{item.label}</Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item
              name="deployRegion"
              label="部署区域"
            >
              <Select placeholder="请选择" allowClear>
                {configs.deployRegion.map(item => (
                  <Option key={item.value} value={item.value}>{item.label}</Option>
                ))}
              </Select>
            </Form.Item>
          </div>

          <Form.Item
            name="eventType"
            label="事件类型"
          >
            <Select placeholder="请选择" allowClear>
              {configs.eventType.map(item => (
                <Option key={item.value} value={item.value}>{item.label}</Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            name="channel"
            label="来源渠道"
            initialValue="web"
          >
            <Select>
              <Option value="web">Web</Option>
              <Option value="feishu">飞书</Option>
              <Option value="wechat">微信</Option>
              <Option value="email">邮件</Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="priority"
            label="优先级"
            initialValue="P2"
          >
            <Select>
              <Option value="P0">P0 - 紧急</Option>
              <Option value="P1">P1 - 高</Option>
              <Option value="P2">P2 - 中</Option>
              <Option value="P3">P3 - 低</Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
