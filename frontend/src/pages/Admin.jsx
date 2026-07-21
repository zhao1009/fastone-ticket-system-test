import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Card, Table, Button, Tag, Space, Modal, Form, Input, Select, Tabs, Popconfirm, message, Typography, Statistic, Row, Col, InputNumber, Checkbox } from 'antd'
import { PlusCircleOutlined, EditOutlined, DeleteOutlined, KeyOutlined, SyncOutlined, SettingOutlined, SearchOutlined } from '@ant-design/icons'

const { Option } = Select
const { TabPane } = Tabs
const { Text } = Typography

// 配置类型定义
const CONFIG_TYPES = [
  { key: 'stage', label: '客户阶段', description: '临时、POC、生产、试点、推广期、成熟期、续约期' },
  { key: 'productLine', label: '产品线', description: '数据中台、AI 平台、BI 工具等' },
  { key: 'platformVersion', label: '平台版本', description: 'v1.0、v2.0、v3.0 等' },
  { key: 'deployRegion', label: '部署区域', description: '华北、华东、华南、海外等' },
  { key: 'eventType', label: '事件类型', description: '故障、咨询、需求、投诉等' }
]

// 客户阶段选项
const STAGE_OPTIONS = [
  { value: '临时', label: '临时' },
  { value: 'POC', label: 'POC' },
  { value: '生产', label: '生产' },
  { value: 'pilot', label: 'pilot' },
  { value: 'promotion', label: 'promotion' },
  { value: 'mature', label: 'mature' },
  { value: 'renewal', label: 'renewal' }
]

// 客户状态选项
const STATUS_OPTIONS = [
  { value: 'active', label: '活跃' },
  { value: 'inactive', label: '非活跃' }
]

// SLA 等级选项
const SLA_OPTIONS = [
  { value: 'standard', label: '标准' },
  { value: 'premium', label: '高级' },
  { value: 'enterprise', label: '企业' }
]

const SERVICE_LEVEL_OPTIONS = [
  { value: '标准服务', label: '标准服务' },
  { value: '高级服务', label: '高级服务' },
  { value: '定制服务', label: '定制服务' }
]

export default function Admin({ customerOnly = false }) {
  const location = useLocation()
  const [activeTab, setActiveTab] = useState(customerOnly ? 'customers' : 'engineers')

  // 工程师管理状态
  const [engineers, setEngineers] = useState([])
  const [engineerLoading, setEngineerLoading] = useState(false)
  const [engineerModalVisible, setEngineerModalVisible] = useState(false)
  const [engineerForm] = Form.useForm()
  const [editingEngineer, setEditingEngineer] = useState(null)
  const [engineerPagination, setEngineerPagination] = useState({
    current: 1,
    pageSize: 20
  })

  // 密码修改弹窗
  const [passwordModalVisible, setPasswordModalVisible] = useState(false)
  const [passwordForm] = Form.useForm()
  const [currentEngineerId, setCurrentEngineerId] = useState(null)

  // 配置管理状态
  const [configs, setConfigs] = useState({})
  const [configLoading, setConfigLoading] = useState(false)
  const [configModalVisible, setConfigModalVisible] = useState(false)
  const [configForm] = Form.useForm()
  const [currentConfigType, setCurrentConfigType] = useState('')

  // 客户管理状态
  const [customers, setCustomers] = useState([])
  const [filteredCustomers, setFilteredCustomers] = useState([])
  const [customerLoading, setCustomerLoading] = useState(false)
  const [customerModalVisible, setCustomerModalVisible] = useState(false)
  const [customerForm] = Form.useForm()
  const [editingCustomer, setEditingCustomer] = useState(null)
  const [customerStats, setCustomerStats] = useState(null)
  const [customerFieldOptions, setCustomerFieldOptions] = useState({})
  const [syncing, setSyncing] = useState(false)
  const [columnSettingVisible, setColumnSettingVisible] = useState(false)
  const [customerPagination, setCustomerPagination] = useState({
    current: 1,
    pageSize: 10
  })
  const [selectedColumns, setSelectedColumns] = useState(() => {
    const saved = localStorage.getItem('customerColumnSettings')
    return saved ? JSON.parse(saved) : ['name', 'deployId', 'productLines', 'envStatus', 'licenseStatus', 'sales']
  })
  const [customerSearchKeyword, setCustomerSearchKeyword] = useState('')

  // 可选字段配置
  const availableColumns = [
    { key: 'name', label: '客户名称', required: true },
    { key: 'deployId', label: '部署 ID' },
    { key: 'productLines', label: '产品线' },
    { key: 'cloudVendor', label: '云厂商' },
    { key: 'deployRegion', label: '部署区域' },
    { key: 'currentVersion', label: '当前版本' },
    { key: 'priceVersion', label: '价格版本' },
    { key: 'industry', label: '行业' },
    { key: 'stage', label: '客户阶段' },
    { key: 'slaLevel', label: 'SLA 等级' },
    { key: 'serviceLevel', label: '服务等级' },
    { key: 'serviceExpireDate', label: '服务到期时间' },
    { key: 'envStatus', label: '环境状态' },
    { key: 'envType', label: '环境类型' },
    { key: 'envCreateTime', label: '环境创建时间' },
    { key: 'licenseStatus', label: 'License 状态' },
    { key: 'licenseExpireDate', label: 'License 到期日' },
    { key: 'licenseRemainingDays', label: '剩余天数' },
    { key: 'sales', label: '销售' },
    { key: 'techSupport', label: '技术支持' },
    { key: 'sc', label: 'SC' },
    { key: 'support', label: 'Support' },
    { key: 'siteDescription', label: '站点描述' },
    { key: 'remark', label: '备注' },
    { key: 'status', label: '状态' },
    { key: 'source', label: '来源' }
  ]

  // 保存列配置到 localStorage
  useEffect(() => {
    localStorage.setItem('customerColumnSettings', JSON.stringify(selectedColumns))
  }, [selectedColumns])

  useEffect(() => {
    if (customerOnly) {
      setActiveTab('customers')
    }
  }, [customerOnly])

  useEffect(() => {
    if (!customerOnly) {
      fetchEngineers()
      fetchConfigs()
    }
    fetchCustomers()
    fetchCustomerStats()
    fetchCustomerFieldOptions()
  }, [customerOnly])

  // ============ 工程师管理 ============
  const fetchEngineers = async () => {
    setEngineerLoading(true)
    try {
      const res = await fetch('/api/engineers')
      const data = await res.json()
      setEngineers(data)
      setEngineerPagination(prev => ({ ...prev, current: 1 }))
    } catch (error) {
      message.error('加载工程师列表失败')
    } finally {
      setEngineerLoading(false)
    }
  }

  const handleAddEngineer = async (values) => {
    try {
      const res = await fetch('/api/engineers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          expertise: values.expertise ? values.expertise.split(',').map(s => s.trim()) : [],
          regions: values.regions ? values.regions.split(',').map(s => s.trim()) : []
        })
      })

      if (res.ok) {
        message.success('添加成功')
        setEngineerModalVisible(false)
        engineerForm.resetFields()
        fetchEngineers()
      } else {
        message.error('添加失败')
      }
    } catch (error) {
      message.error('添加失败：' + error.message)
    }
  }

  const handleEditEngineer = async (values) => {
    if (!editingEngineer) return

    try {
      const res = await fetch(`/api/engineers/${editingEngineer.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          expertise: values.expertise ? values.expertise.split(',').map(s => s.trim()) : [],
          regions: values.regions ? values.regions.split(',').map(s => s.trim()) : []
        })
      })

      if (res.ok) {
        message.success('更新成功')
        setEngineerModalVisible(false)
        setEditingEngineer(null)
        engineerForm.resetFields()
        fetchEngineers()
      } else {
        message.error('更新失败')
      }
    } catch (error) {
      message.error('更新失败：' + error.message)
    }
  }

  const handleDeleteEngineer = async (id) => {
    try {
      const res = await fetch(`/api/engineers/${id}`, { method: 'DELETE' })
      if (res.ok) {
        message.success('删除成功')
        fetchEngineers()
      } else {
        message.error('删除失败')
      }
    } catch (error) {
      message.error('删除失败：' + error.message)
    }
  }

  const openAddEngineerModal = () => {
    setEditingEngineer(null)
    engineerForm.resetFields()
    setEngineerModalVisible(true)
  }

  const openEditEngineerModal = (record) => {
    setEditingEngineer(record)
    engineerForm.setFieldsValue({
      name: record.name,
      email: record.email,
      role: record.role,
      status: record.status,
      expertise: Array.isArray(record.expertise) ? record.expertise.join(', ') : (record.expertise || ''),
      regions: Array.isArray(record.regions) ? record.regions.join(', ') : (record.regions || '')
    })
    setEngineerModalVisible(true)
  }

  const openPasswordModal = (id) => {
    setCurrentEngineerId(id)
    passwordForm.resetFields()
    setPasswordModalVisible(true)
  }

  const handleChangePassword = async (values) => {
    if (!currentEngineerId) return

    try {
      const res = await fetch(`/api/engineers/${currentEngineerId}/password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: values.password })
      })

      if (res.ok) {
        message.success('密码修改成功')
        setPasswordModalVisible(false)
        passwordForm.resetFields()
        setCurrentEngineerId(null)
      } else {
        message.error('密码修改失败')
      }
    } catch (error) {
      message.error('密码修改失败：' + error.message)
    }
  }

  // ============ 配置管理 ============
  const fetchConfigs = async () => {
    setConfigLoading(true)
    try {
      const res = await fetch('/api/configs')
      const data = await res.json()
      setConfigs(data)
    } catch (error) {
      message.error('加载配置失败')
    } finally {
      setConfigLoading(false)
    }
  }

  const handleAddConfig = async (values) => {
    try {
      const res = await fetch('/api/configs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: currentConfigType,
          value: values.value,
          label: values.label,
          sortOrder: values.sortOrder || 0,
          description: values.description
        })
      })

      if (res.ok) {
        message.success('添加成功')
        setConfigModalVisible(false)
        configForm.resetFields()
        fetchConfigs()
      } else {
        message.error('添加失败')
      }
    } catch (error) {
      message.error('添加失败：' + error.message)
    }
  }

  const handleDeleteConfig = async (id) => {
    try {
      const res = await fetch(`/api/configs/${id}`, { method: 'DELETE' })
      if (res.ok) {
        message.success('删除成功')
        fetchConfigs()
      } else {
        message.error('删除失败')
      }
    } catch (error) {
      message.error('删除失败：' + error.message)
    }
  }

  const openConfigModal = (type) => {
    setCurrentConfigType(type)
    setConfigModalVisible(true)
  }

  // ============ 客户管理 ============
  const fetchCustomers = async () => {
    setCustomerLoading(true)
    try {
      const res = await fetch('/api/customers')
      const data = await res.json()
      setCustomers(data)
      setFilteredCustomers(data)
    } catch (error) {
      message.error('加载客户列表失败')
    } finally {
      setCustomerLoading(false)
    }
  }

  const customerSearchFieldAliases = {
    name: ['name', '客户', '客户名', '客户名称', '名称'],
    deployId: ['deployid', 'deploy_id', '部署id', '部署ID', '部署'],
    productLines: ['productlines', 'productline', '产品线', '产品'],
    cloudVendor: ['cloudvendor', '云厂商', '云', '厂商'],
    deployRegion: ['deployregion', 'region', '区域', '部署区域'],
    currentVersion: ['currentversion', 'version', '版本', '当前版本', '平台版本'],
    priceVersion: ['priceversion', '价格版本'],
    sales: ['sales', '销售'],
    sc: ['sc', 'SC'],
    support: ['support', 'Support'],
    techSupport: ['techsupport', '技术支持'],
    siteDescription: ['sitedescription', '站点描述', '站点'],
    remark: ['remark', '备注'],
    envStatus: ['envstatus', '环境状态', '状态'],
    envType: ['envtype', '环境类型', '环境'],
    licenseStatus: ['licensestatus', 'license', 'License', 'license状态', 'License状态'],
    stage: ['stage', '客户阶段', '阶段'],
    slaLevel: ['slalevel', 'sla', 'SLA'],
    serviceLevel: ['servicelevel', '服务等级', '服务'],
    serviceExpireDate: ['serviceexpiredate', '服务到期时间', '服务到期'],
    industry: ['industry', '行业'],
    source: ['source', '来源']
  }

  const getCustomerSearchValue = (customer, field) => {
    const value = customer[field]
    if (Array.isArray(value)) return value.join(' ')
    return value == null ? '' : String(value)
  }

  const resolveCustomerSearchField = (fieldName) => {
    const normalized = String(fieldName || '').trim().toLowerCase()
    return Object.entries(customerSearchFieldAliases).find(([, aliases]) =>
      aliases.some(alias => alias.toLowerCase() === normalized)
    )?.[0]
  }

  const parseCustomerSearchTerms = (keyword) => {
    return String(keyword || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(term => {
        const match = term.match(/^([^:：=＝]+)[:：=＝](.+)$/)
        if (!match) return { type: 'keyword', value: term.toLowerCase() }

        const field = resolveCustomerSearchField(match[1])
        const value = match[2].trim().toLowerCase()
        return field && value
          ? { type: 'field', field, value }
          : { type: 'keyword', value: term.toLowerCase() }
      })
  }

  // 客户搜索功能 - 支持普通多关键词和 字段:值 条件组合
  const handleCustomerSearch = (keyword) => {
    setCustomerSearchKeyword(keyword)
    setCustomerPagination(prev => ({ ...prev, current: 1 }))
    if (!keyword.trim()) {
      setFilteredCustomers(customers)
      return
    }

    const terms = parseCustomerSearchTerms(keyword)

    const filtered = customers.filter(customer => {
      // 搜索多个字段
      const searchFields = [
        customer.name,
        customer.deployId,
        customer.productLines,
        customer.cloudVendor,
        customer.deployRegion,
        customer.currentVersion,
        customer.priceVersion,
        customer.sales,
        customer.sc,
        customer.support,
        customer.techSupport,
        customer.siteDescription,
        customer.remark,
        customer.envStatus,
        customer.envType,
        customer.licenseStatus,
        customer.stage,
        customer.slaLevel,
        customer.serviceLevel,
        customer.serviceExpireDate,
        customer.industry
      ].filter(Boolean).map(String).map(s => s.toLowerCase())

      return terms.every(term => {
        if (term.type === 'field') {
          return getCustomerSearchValue(customer, term.field).toLowerCase().includes(term.value)
        }
        return searchFields.some(field => field.includes(term.value))
      })
    })
    setFilteredCustomers(filtered)
  }

  const fetchCustomerStats = async () => {
    try {
      const res = await fetch('/api/customers/stats/summary')
      const data = await res.json()
      setCustomerStats(data)
    } catch (error) {
      console.error('获取客户统计失败:', error)
    }
  }

  const fetchCustomerFieldOptions = async () => {
    try {
      const res = await fetch('/api/customers/field-options')
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`)
      const data = await res.json()
      setCustomerFieldOptions(data || {})
    } catch (error) {
      console.error('获取客户字段选项失败:', error)
    }
  }

  const renderCustomerFieldOptions = (field) => {
    return (customerFieldOptions[field] || []).map(opt => (
      <Option key={opt.value} value={opt.value}>{opt.label}</Option>
    ))
  }

  const handleSyncCustomers = async () => {
    setSyncing(true)
    try {
      const res = await fetch('/api/customers/sync', { method: 'POST' })
      const data = await res.json()
      if (res.ok) {
        message.success(`同步成功！共 ${data.count} 个客户`)
        await fetchCustomers()
        fetchCustomerStats()
        fetchCustomerFieldOptions()
        // 如果有搜索关键词，重新过滤
        if (customerSearchKeyword) {
          handleCustomerSearch(customerSearchKeyword)
        }
      } else {
        message.error('同步失败：' + data.error)
      }
    } catch (error) {
      message.error('同步失败：' + error.message)
    } finally {
      setSyncing(false)
    }
  }

  const handleAddCustomer = async (values) => {
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          productLines: values.productLines ? values.productLines.split(',').map(s => s.trim()) : []
        })
      })

      if (res.ok) {
        message.success('添加成功')
        setCustomerModalVisible(false)
        customerForm.resetFields()
        await fetchCustomers()
        fetchCustomerFieldOptions()
        fetchCustomerStats()
        // 如果有搜索关键词，重新过滤
        if (customerSearchKeyword) {
          handleCustomerSearch(customerSearchKeyword)
        }
      } else {
        message.error('添加失败')
      }
    } catch (error) {
      message.error('添加失败：' + error.message)
    }
  }

  const handleEditCustomer = async (values) => {
    if (!editingCustomer) return

    try {
      const res = await fetch(`/api/customers/${editingCustomer.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          productLines: values.productLines ? values.productLines.split(',').map(s => s.trim()) : []
        })
      })

      if (res.ok) {
        message.success('更新成功')
        setCustomerModalVisible(false)
        setEditingCustomer(null)
        customerForm.resetFields()
        await fetchCustomers()
        // 如果有搜索关键词，重新过滤
        if (customerSearchKeyword) {
          handleCustomerSearch(customerSearchKeyword)
        }
      } else {
        message.error('更新失败')
      }
    } catch (error) {
      message.error('更新失败：' + error.message)
    }
  }

  const handleDeleteCustomer = async (id) => {
    try {
      const res = await fetch(`/api/customers/${id}`, { method: 'DELETE' })
      if (res.ok) {
        message.success('删除成功')
        await fetchCustomers()
        fetchCustomerStats()
        // 如果有搜索关键词，重新过滤
        if (customerSearchKeyword) {
          handleCustomerSearch(customerSearchKeyword)
        }
      } else {
        message.error('删除失败')
      }
    } catch (error) {
      message.error('删除失败：' + error.message)
    }
  }

  const openAddCustomerModal = () => {
    setEditingCustomer(null)
    customerForm.resetFields()
    setCustomerModalVisible(true)
  }

  const openEditCustomerModal = (record) => {
    setEditingCustomer(record)
    customerForm.setFieldsValue({
      name: record.name,
      deployId: record.deployId,
      productLines: Array.isArray(record.productLines) ? record.productLines.join(', ') : (record.productLines || ''),
      cloudVendor: record.cloudVendor,
      deployRegion: record.deployRegion,
      currentVersion: record.currentVersion,
      priceVersion: record.priceVersion,
      techSupport: record.techSupport,
      siteDescription: record.siteDescription,
      sales: record.sales,
      sc: record.sc,
      support: record.support,
      envStatus: record.envStatus,
      envType: record.envType,
      envCreateTime: record.envCreateTime ? new Date(record.envCreateTime).toISOString().substr(0, 10) : null,
      licenseStatus: record.licenseStatus,
      licenseExpireDate: record.licenseExpireDate ? new Date(record.licenseExpireDate).toISOString().substr(0, 10) : null,
      licenseRemainingDays: record.licenseRemainingDays,
      stage: record.stage,
      slaLevel: record.slaLevel,
      serviceLevel: record.serviceLevel || '标准服务',
      serviceExpireDate: record.serviceExpireDate ? new Date(record.serviceExpireDate).toISOString().substr(0, 10) : null,
      status: record.status,
      remark: record.remark
    })
    setCustomerModalVisible(true)
  }

  // 工程师表格列
  const engineerColumns = [
    {
      title: '姓名',
      dataIndex: 'name',
      key: 'name'
    },
    {
      title: '邮箱',
      dataIndex: 'email',
      key: 'email'
    },
    {
      title: '角色',
      dataIndex: 'role',
      key: 'role',
      render: (role) => {
        const map = {
          engineer: '工程师',
          senior: '高级工程师',
          admin: '管理员',
          super_admin: '超级管理员'
        }
        return <Tag color={role === 'admin' ? 'red' : 'blue'}>{map[role] || role}</Tag>
      }
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status) => {
        const map = {
          active: { text: '在线', color: 'green' },
          busy: { text: '忙碌', color: 'orange' },
          offline: { text: '离线', color: 'default' },
          vacation: { text: '休假', color: 'purple' }
        }
        return <Tag color={map[status]?.color}>{map[status]?.text}</Tag>
      }
    },
    {
      title: '专长',
      dataIndex: 'expertise',
      key: 'expertise',
      render: (expertise) => {
        if (Array.isArray(expertise)) {
          return <span>{expertise.join(', ') || '-'}</span>
        } else if (typeof expertise === 'string') {
          return <span>{expertise || '-'}</span>
        }
        return <span>-</span>
      }
    },
    {
      title: '负责区域',
      dataIndex: 'regions',
      key: 'regions',
      render: (regions) => {
        if (Array.isArray(regions)) {
          return <span>{regions.join(', ') || '-'}</span>
        } else if (typeof regions === 'string') {
          return <span>{regions || '-'}</span>
        }
        return <span>-</span>
      }
    },
    {
      title: '当前工单',
      dataIndex: 'currentTickets',
      key: 'currentTickets',
      render: (count) => (
        <span style={{ color: '#52c41a' }}>{count || 0}</span>
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_, record) => (
        <Space>
          <Button
            icon={<EditOutlined />}
            size="small"
            onClick={(e) => {
              e.stopPropagation()
              openEditEngineerModal(record)
            }}
          >
            编辑
          </Button>
          <Button
            icon={<KeyOutlined />}
            size="small"
            onClick={(e) => {
              e.stopPropagation()
              openPasswordModal(record.id)
            }}
          >
            密码
          </Button>
          <Popconfirm
            title="确定删除此工程师吗？"
            onConfirm={() => handleDeleteEngineer(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button icon={<DeleteOutlined />} size="small" danger>删除</Button>
          </Popconfirm>
        </Space>
      )
    },
  ]

  // 客户表格列
  const customerColumns = [
    {
      title: '客户名称',
      dataIndex: 'name',
      key: 'name',
      width: 150,
      fixed: 'left',
      render: (text, record) => (
        <Link
          to={`/customer/${encodeURIComponent(record.id)}/profile`}
          state={{ from: `${location.pathname}${location.search}` }}
        >
          <Text strong style={{ color: 'inherit' }}>{text}</Text>
        </Link>
      )
    },
    {
      title: '部署 ID',
      dataIndex: 'deployId',
      key: 'deployId',
      width: 100
    },
    {
      title: '产品线',
      dataIndex: 'productLines',
      key: 'productLines',
      width: 150,
      render: (text) => {
        if (!text) return '-';
        const lines = Array.isArray(text) ? text : text.split(/[,，;]/).map(s => s.trim());
        return <Space wrap>
          {lines.slice(0, 3).map((line, i) => (
            <Tag key={i} color="blue">{line}</Tag>
          ))}
          {lines.length > 3 && <Tag>+{lines.length - 3}</Tag>}
        </Space>;
      }
    },
    {
      title: '云厂商',
      dataIndex: 'cloudVendor',
      key: 'cloudVendor',
      width: 80
    },
    {
      title: '部署区域',
      dataIndex: 'deployRegion',
      key: 'deployRegion',
      width: 80
    },
    {
      title: '当前版本',
      dataIndex: 'currentVersion',
      key: 'currentVersion',
      width: 80
    },
    {
      title: '价格版本',
      dataIndex: 'priceVersion',
      key: 'priceVersion',
      width: 80
    },
    {
      title: '行业',
      dataIndex: 'industry',
      key: 'industry',
      width: 80
    },
    {
      title: '客户阶段',
      dataIndex: 'stage',
      key: 'stage',
      width: 80,
      render: (stage) => {
        const stageMap = {
          '临时': { color: 'orange', text: '临时' },
          'POC': { color: 'default', text: 'POC' },
          '生产': { color: 'green', text: '生产' },
          'pilot': { color: 'blue', text: 'pilot' },
          'promotion': { color: 'cyan', text: 'promotion' },
          'mature': { color: 'green', text: 'mature' },
          'renewal': { color: 'purple', text: 'renewal' }
        }
        const config = stageMap[stage] || { color: 'default', text: stage || '-' }
        return <Tag color={config.color}>{config.text}</Tag>
      }
    },
    {
      title: 'SLA 等级',
      dataIndex: 'slaLevel',
      key: 'slaLevel',
      width: 80,
      render: (level) => {
        const levelMap = {
          'standard': '标准',
          'premium': '高级',
          'enterprise': '企业'
        }
        return levelMap[level] || level || '-'
      }
    },
    {
      title: '服务等级',
      dataIndex: 'serviceLevel',
      key: 'serviceLevel',
      width: 90,
      render: (level) => {
        const colorMap = {
          '标准服务': 'blue',
          '高级服务': 'purple',
          '定制服务': 'gold'
        }
        return <Tag color={colorMap[level] || 'default'}>{level || '-'}</Tag>
      }
    },
    {
      title: '服务到期时间',
      dataIndex: 'serviceExpireDate',
      key: 'serviceExpireDate',
      width: 110,
      render: (date) => date ? new Date(date).toLocaleDateString('zh-CN') : '-'
    },
    {
      title: '环境状态',
      dataIndex: 'envStatus',
      key: 'envStatus',
      width: 80,
      render: (status) => {
        const colorMap = {
          '正常': 'green',
          '异常': 'red',
          '维护中': 'orange',
          '停用': 'default'
        }
        return <Tag color={colorMap[status] || 'default'}>{status || '-'}</Tag>
      }
    },
    {
      title: '环境类型',
      dataIndex: 'envType',
      key: 'envType',
      width: 80,
      render: (text) => text || '-'
    },
    {
      title: '环境创建时间',
      dataIndex: 'envCreateTime',
      key: 'envCreateTime',
      width: 100,
      render: (date) => date ? new Date(date).toLocaleDateString('zh-CN') : '-'
    },
    {
      title: 'License 状态',
      dataIndex: 'licenseStatus',
      key: 'licenseStatus',
      width: 80,
      render: (status) => {
        const colorMap = {
          '正常': 'green',
          '过期': 'red',
          '即将过期': 'orange',
          '未激活': 'default'
        }
        return <Tag color={colorMap[status] || 'default'}>{status || '-'}</Tag>
      }
    },
    {
      title: 'License 到期日',
      dataIndex: 'licenseExpireDate',
      key: 'licenseExpireDate',
      width: 100,
      render: (date) => date ? new Date(date).toLocaleDateString('zh-CN') : '-'
    },
    {
      title: '剩余天数',
      dataIndex: 'licenseRemainingDays',
      key: 'licenseRemainingDays',
      width: 70,
      render: (days) => {
        if (days === null || days === undefined) return '-';
        const color = days <= 7 ? 'red' : days <= 30 ? 'orange' : 'green';
        return <Text type={days <= 30 ? 'danger' : undefined}>{days}</Text>;
      }
    },
    {
      title: '销售',
      dataIndex: 'sales',
      key: 'sales',
      width: 80
    },
    {
      title: '技术支持',
      dataIndex: 'techSupport',
      key: 'techSupport',
      width: 80
    },
    {
      title: 'SC',
      dataIndex: 'sc',
      key: 'sc',
      width: 80
    },
    {
      title: 'Support',
      dataIndex: 'support',
      key: 'support',
      width: 80
    },
    {
      title: '站点描述',
      dataIndex: 'siteDescription',
      key: 'siteDescription',
      width: 150,
      ellipsis: true
    },
    {
      title: '备注',
      dataIndex: 'remark',
      key: 'remark',
      width: 150,
      ellipsis: true
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 70,
      render: (status) => (
        <Tag color={status === 'active' ? 'green' : 'default'}>
          {status === 'active' ? '活跃' : '非活跃'}
        </Tag>
      )
    },
    {
      title: '来源',
      dataIndex: 'source',
      key: 'source',
      width: 70,
      render: (source) => {
        const map = {
          feishu: { text: '飞书', color: 'blue' },
          manual: { text: '手动', color: 'orange' },
          api: { text: 'API', color: 'purple' }
        }
        return <Tag color={map[source]?.color}>{map[source]?.text || source}</Tag>
      }
    },
    {
      title: '操作',
      key: 'action',
      width: 120,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button
            icon={<EditOutlined />}
            size="small"
            onClick={() => openEditCustomerModal(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定删除此客户吗？"
            onConfirm={() => handleDeleteCustomer(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button icon={<DeleteOutlined />} size="small" danger>删除</Button>
          </Popconfirm>
        </Space>
      )
    },
  ]

  const currentConfigTypeLabel = CONFIG_TYPES.find(t => t.key === currentConfigType)?.label || ''

  // 配置表格列
  const configColumns = (type) => [
    {
      title: '值',
      dataIndex: 'value',
      key: 'value'
    },
    {
      title: '显示名称',
      dataIndex: 'label',
      key: 'label'
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      render: (desc) => desc || '-'
    },
    {
      title: '操作',
      key: 'action',
      width: 120,
      render: (_, record) => (
        <Button
          icon={<DeleteOutlined />}
          size="small"
          danger
          onClick={() => handleDeleteConfig(record.id)}
        >
          删除
        </Button>
      )
    }
  ]

  return (
    <div>
      <Tabs activeKey={activeTab} onChange={setActiveTab} tabBarStyle={customerOnly ? { display: 'none' } : undefined}>
        {!customerOnly && (
        <TabPane tab="工程师管理" key="engineers">
          <Card
            title="工程师管理"
            extra={
              <Button type="primary" icon={<PlusCircleOutlined />} onClick={openAddEngineerModal}>
                添加工程师
              </Button>
            }
          >
            <Table
              columns={engineerColumns}
              dataSource={engineers}
              loading={engineerLoading}
              rowKey="id"
              pagination={{
                current: engineerPagination.current,
                pageSize: engineerPagination.pageSize,
                showSizeChanger: true,
                pageSizeOptions: ['10', '20', '50', '100'],
                showTotal: (total) => `共 ${total} 条`,
                onChange: (current, pageSize) => {
                  setEngineerPagination({ current, pageSize })
                }
              }}
            />
          </Card>
        </TabPane>
        )}

        <TabPane tab="客户管理" key="customers">
          {/* 客户统计卡片 */}
          <Card style={{ marginBottom: 16 }}>
            <Row gutter={16}>
              <Col flex={1}>
                <Statistic
                  title="客户总数"
                  value={customerStats?.total || 0}
                  valueStyle={{ color: '#1890ff' }}
                />
              </Col>
              <Col flex={1}>
                <Statistic
                  title="活跃客户"
                  value={customerStats?.active || 0}
                  valueStyle={{ color: '#52c41a' }}
                />
              </Col>
              {!customerOnly && (
                <>
                  <Col flex={1}>
                    <Statistic
                      title="从飞书同步"
                      value={customerStats?.fromFeishu || 0}
                      valueStyle={{ color: '#13c2c2' }}
                    />
                  </Col>
                  <Col flex={1}>
                    <Statistic
                      title="手动添加"
                      value={customerStats?.manual || 0}
                      valueStyle={{ color: '#faad14' }}
                    />
                  </Col>
                </>
              )}
              {!customerOnly && (
                <Col>
                  <Button
                    type="primary"
                    icon={<SyncOutlined spin={syncing} />}
                    loading={syncing}
                    onClick={handleSyncCustomers}
                  >
                    从飞书同步
                  </Button>
                </Col>
              )}
            </Row>
          </Card>

          {/* 客户列表 */}
          <Card
            title="客户列表"
            extra={
              <Space>
                <Button
                  icon={<SettingOutlined />}
                  onClick={() => setColumnSettingVisible(true)}
                >
                  设置显示字段
                </Button>
                {!customerOnly && (
                  <Button type="primary" icon={<PlusCircleOutlined />} onClick={openAddCustomerModal}>
                    添加客户
                  </Button>
                )}
              </Space>
            }
          >
            {/* 搜索框 */}
            <div style={{ marginBottom: 16 }}>
              <Input.Search
                placeholder="搜索客户名称、部署ID、产品线、云厂商、区域、版本、销售、SC、Support、技术支持、站点描述、备注等"
                allowClear
                enterButton={<><SearchOutlined /> 搜索</>}
                size="middle"
                value={customerSearchKeyword}
                onChange={(e) => handleCustomerSearch(e.target.value)}
                onSearch={handleCustomerSearch}
                style={{ width: 600 }}
              />
              {customerSearchKeyword && (
                <Text type="secondary" style={{ marginLeft: 16 }}>
                  找到 {filteredCustomers.length} 个结果
                </Text>
              )}
              <div style={{ marginTop: 8 }}>
                <Text type="secondary">
                  组合搜索：多个条件用空格分隔，支持普通关键词和 字段:值，例如：环境状态:使用中 客户阶段:生产 云厂商:TENCENT 炬原
                </Text>
              </div>
            </div>
            <Table
              columns={customerColumns.filter(col =>
                (!customerOnly || col.key !== 'action') &&
                (!col.dataIndex || selectedColumns.includes(col.dataIndex) || col.key === 'action')
              )}
              dataSource={filteredCustomers}
              loading={customerLoading}
              rowKey="id"
              pagination={{
                total: filteredCustomers.length,
                current: customerPagination.current,
                pageSize: customerPagination.pageSize,
                showSizeChanger: true,
                showTotal: (total) => `共 ${total} 条`,
                onChange: (page, pageSize) => {
                  setCustomerPagination({ current: page, pageSize })
                }
              }}
              scroll={{ x: 2000 }}
            />
          </Card>
        </TabPane>

        {!customerOnly && (
        <TabPane tab="系统配置" key="configs">
          {CONFIG_TYPES.map(configType => (
            <Card
              key={configType.key}
              title={configType.label}
              style={{ marginBottom: 16 }}
              extra={
                <Button
                  type="primary"
                  icon={<PlusCircleOutlined />}
                  onClick={() => openConfigModal(configType.key)}
                >
                  添加
                </Button>
              }
            >
              <p style={{ color: '#999', marginBottom: 16 }}>{configType.description}</p>
              <Table
                columns={configColumns(configType.key)}
                dataSource={configs[configType.key] || []}
                loading={configLoading}
                rowKey="id"
                pagination={false}
                size="small"
              />
            </Card>
          ))}
        </TabPane>
        )}
      </Tabs>

      {/* 添加/编辑工程师弹窗 */}
      <Modal
        title={editingEngineer ? '编辑工程师' : '添加工程师'}
        open={engineerModalVisible}
        onCancel={() => {
          setEngineerModalVisible(false)
          setEditingEngineer(null)
          engineerForm.resetFields()
        }}
        onOk={() => engineerForm.submit()}
        width={600}
      >
        <Form
          form={engineerForm}
          layout="vertical"
          onFinish={editingEngineer ? handleEditEngineer : handleAddEngineer}
        >
          <Form.Item
            name="name"
            label="姓名"
            rules={[{ required: true, message: '请输入姓名' }]}
          >
            <Input placeholder="请输入姓名" />
          </Form.Item>
          <Form.Item
            name="email"
            label="邮箱"
            rules={[
              { required: true, message: '请输入邮箱' },
              { type: 'email', message: '请输入有效的邮箱' }
            ]}
          >
            <Input placeholder="请输入邮箱" disabled={!!editingEngineer} />
          </Form.Item>
          {!editingEngineer && (
            <Form.Item
              name="password"
              label="登录密码"
              rules={[{ required: true, message: '请输入登录密码' }]}
            >
              <Input.Password placeholder="请输入登录密码" />
            </Form.Item>
          )}
          <Form.Item
            name="role"
            label="角色"
            initialValue="engineer"
          >
            <Select>
              <Option value="engineer">工程师</Option>
              <Option value="senior">高级工程师</Option>
              <Option value="admin">管理员</Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="status"
            label="状态"
            initialValue="active"
          >
            <Select>
              <Option value="active">在线</Option>
              <Option value="busy">忙碌</Option>
              <Option value="offline">离线</Option>
              <Option value="vacation">休假</Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="expertise"
            label="专长（用逗号分隔）"
          >
            <Input placeholder="例如：数据中台，AI 平台，BI 工具" />
          </Form.Item>
          <Form.Item
            name="regions"
            label="负责区域（用逗号分隔）"
          >
            <Input placeholder="例如：华北，华东，华南" />
          </Form.Item>

        </Form>
      </Modal>

      {/* 修改密码弹窗 */}
      <Modal
        title="修改密码"
        open={passwordModalVisible}
        onCancel={() => {
          setPasswordModalVisible(false)
          setCurrentEngineerId(null)
          passwordForm.resetFields()
        }}
        onOk={() => passwordForm.submit()}
        width={400}
      >
        <Form
          form={passwordForm}
          layout="vertical"
          onFinish={handleChangePassword}
        >
          <Form.Item
            name="password"
            label="新密码"
            rules={[{ required: true, message: '请输入新密码' }]}
          >
            <Input.Password placeholder="请输入新密码" />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="确认密码"
            dependencies={['password']}
            rules={[
              { required: true, message: '请确认密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value) {
                    return Promise.resolve()
                  }
                  return Promise.reject(new Error('两次输入的密码不一致'))
                }
              })
            ]}
          >
            <Input.Password placeholder="请再次输入密码" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 添加/编辑客户弹窗 */}
      <Modal
        title={editingCustomer ? '编辑客户' : '添加客户'}
        open={customerModalVisible}
        onCancel={() => {
          setCustomerModalVisible(false)
          setEditingCustomer(null)
          customerForm.resetFields()
        }}
        onOk={() => customerForm.submit()}
        width={900}
        destroyOnClose
      >
        <Form
          form={customerForm}
          layout="vertical"
          onFinish={editingCustomer ? handleEditCustomer : handleAddCustomer}
        >
          {/* 基本信息 */}
          <Card title="基本信息" size="small" style={{ marginBottom: 16 }}>
            <Row gutter={16}>
              <Col span={8}>
                <Form.Item
                  name="name"
                  label="客户名称"
                  rules={[{ required: true, message: '请输入客户名称' }]}
                >
                  <Input placeholder="请输入客户名称" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item
                  name="deployId"
                  label="部署 ID"
                >
                  <Input placeholder="请输入部署 ID" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="cloudVendor" label="云厂商">
                  <Select placeholder="请选择">
                    {renderCustomerFieldOptions('cloudVendor')}
                  </Select>
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="productLines" label="产品线（用逗号分隔）">
                  <Input placeholder="例如：数据中台，BI 工具，AI 平台" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="deployRegion" label="部署区域">
                  <Input placeholder="例如：华北、华东" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="currentVersion" label="当前部署版本">
                  <Input placeholder="例如：v2.5.0" />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="priceVersion" label="价格版本">
                  <Input placeholder="例如：标准版" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="stage" label="客户阶段" initialValue="临时">
                  <Select>
                    {renderCustomerFieldOptions('stage')}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="slaLevel" label="SLA 等级" initialValue="standard">
                  <Select>
                    {renderCustomerFieldOptions('slaLevel')}
                  </Select>
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="serviceLevel" label="服务等级" initialValue="标准服务">
                  <Select options={SERVICE_LEVEL_OPTIONS} />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="serviceExpireDate" label="服务到期时间">
                  <Input type="date" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="status" label="状态" initialValue="active">
                  <Select>
                    {renderCustomerFieldOptions('status')}
                  </Select>
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={24}>
                <Form.Item name="siteDescription" label="站点描述">
                  <Input placeholder="请输入站点描述" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          {/* 环境与 License 信息 */}
          <Card title="环境与 License 信息" size="small" style={{ marginBottom: 16 }}>
            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="envStatus" label="环境状态">
                  <Select placeholder="请选择">
                    {renderCustomerFieldOptions('envStatus')}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="envType" label="环境类型">
                  <Select placeholder="请选择">
                    {renderCustomerFieldOptions('envType')}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="envCreateTime" label="环境创建时间">
                  <Input type="date" />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="licenseStatus" label="License 状态">
                  <Select placeholder="请选择">
                    {renderCustomerFieldOptions('licenseStatus')}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="licenseExpireDate" label="License 到期时间">
                  <Input type="date" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="licenseRemainingDays" label="License 剩余天数">
                  <InputNumber placeholder="请输入剩余天数" style={{ width: '100%' }} min={-9999} max={9999} />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          {/* 联系人信息 */}
          <Card title="联系人信息" size="small" style={{ marginBottom: 16 }}>
            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="sales" label="销售">
                  <Input placeholder="请输入销售姓名" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="techSupport" label="技术支持">
                  <Input placeholder="请输入技术支持姓名" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="sc" label="SC">
                  <Input placeholder="请输入 SC" />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="support" label="Support">
                  <Input placeholder="请输入 Support" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          {/* 备注 */}
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={3} placeholder="请输入备注信息" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 设置显示字段弹窗 */}
      <Modal
        title="设置显示字段"
        open={columnSettingVisible}
        onCancel={() => setColumnSettingVisible(false)}
        onOk={() => {
          setColumnSettingVisible(false)
          message.success('字段设置已保存')
        }}
        width={400}
      >
        <Form layout="vertical">
          <Form.Item label="选择要显示的字段">
            <Checkbox.Group
              value={selectedColumns}
              onChange={(values) => setSelectedColumns(values)}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              {availableColumns.map(col => (
                <Checkbox key={col.key} value={col.key} disabled={col.required}>
                  {col.label} {col.required && '（必选）'}
                </Checkbox>
              ))}
            </Checkbox.Group>
          </Form.Item>
        </Form>
      </Modal>

      {/* 添加配置项弹窗 */}
      <Modal
        title={`添加${currentConfigTypeLabel}`}
        open={configModalVisible}
        onCancel={() => setConfigModalVisible(false)}
        onOk={() => configForm.submit()}
        width={500}
      >
        <Form
          form={configForm}
          layout="vertical"
          onFinish={handleAddConfig}
        >
          <Form.Item
            name="value"
            label="值（存储值）"
            rules={[{ required: true, message: '请输入值' }]}
          >
            <Input placeholder="例如：POC、数据中台、v2.0" />
          </Form.Item>
          <Form.Item
            name="label"
            label="显示名称"
            rules={[{ required: true, message: '请输入显示名称' }]}
          >
            <Input placeholder="例如：POC 阶段、数据中台、版本 2.0" />
          </Form.Item>
          <Form.Item
            name="description"
            label="描述"
          >
            <Input placeholder="可选：配置项的详细说明" />
          </Form.Item>
          <Form.Item
            name="sortOrder"
            label="排序"
            initialValue={0}
          >
            <Input type="number" min={0} placeholder="数字越小越靠前" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
