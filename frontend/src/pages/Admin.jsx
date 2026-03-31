import { useState, useEffect } from 'react'
import { Card, Table, Button, Tag, Space, Modal, Form, Input, Select, Tabs, Popconfirm, message } from 'antd'
import { PlusCircleOutlined, EditOutlined, DeleteOutlined, KeyOutlined } from '@ant-design/icons'

const { Option } = Select
const { TabPane } = Tabs

// 配置类型定义
const CONFIG_TYPES = [
  { key: 'stage', label: '客户阶段', description: 'POC、试点、推广期、成熟期、续约期' },
  { key: 'customerName', label: '客户名称', description: '可选择的客户列表' },
  { key: 'productLine', label: '产品线', description: '数据中台、AI平台、BI工具等' },
  { key: 'platformVersion', label: '平台版本', description: 'v1.0、v2.0、v3.0 等' },
  { key: 'deployRegion', label: '部署区域', description: '华北、华东、华南、海外等' },
  { key: 'eventType', label: '事件类型', description: '故障、咨询、需求、投诉等' }
]

export default function Admin() {
  const [activeTab, setActiveTab] = useState('engineers')
  
  // 工程师管理状态
  const [engineers, setEngineers] = useState([])
  const [engineerLoading, setEngineerLoading] = useState(false)
  const [engineerModalVisible, setEngineerModalVisible] = useState(false)
  const [engineerForm] = Form.useForm()
  const [editingEngineer, setEditingEngineer] = useState(null)
  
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

  useEffect(() => {
    fetchEngineers()
    fetchConfigs()
  }, [])

  // ============ 工程师管理 ============
  const fetchEngineers = async () => {
    setEngineerLoading(true)
    try {
      const res = await fetch('/api/engineers')
      const data = await res.json()
      setEngineers(data)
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
    console.log('Opening edit modal for:', record)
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
        // 处理 expertise 可能是字符串或数组的情况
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
        // 处理 regions 可能是字符串或数组的情况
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
    }
  ]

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

  const currentConfigTypeLabel = CONFIG_TYPES.find(t => t.key === currentConfigType)?.label || ''

  return (
    <div>
      <Tabs activeKey={activeTab} onChange={setActiveTab}>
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
              pagination={{ pageSize: 10 }}
            />
          </Card>
        </TabPane>
        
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
            <Input placeholder="例如：数据中台, AI平台, BI工具" />
          </Form.Item>
          <Form.Item
            name="regions"
            label="负责区域（用逗号分隔）"
          >
            <Input placeholder="例如：华北, 华东, 华南" />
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
            <Input placeholder="例如：POC阶段、数据中台、版本2.0" />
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
