import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Space,
  Spin,
  Tag,
  Typography,
  message
} from 'antd'
import { ArrowLeftOutlined, CloseOutlined, EditOutlined, SaveOutlined } from '@ant-design/icons'
import ReactMarkdown from 'react-markdown'

const { TextArea } = Input
const { Text, Title } = Typography

const TEXT_FIELDS = [
  { name: 'monitoringRetentionDays', label: '监控数据保留时间(天)' },
  { name: 'taskDataRetention', label: '任务数据保留时间' },
  { name: 'alertConfigured', label: '是否有配置告警' },
  { name: 'backupConfigured', label: '是否配置备份' },
  { name: 'clusterHaStatus', label: '集群 HA 状态' },
  { name: 'ntpSyncCheck', label: 'NTP 同步检查' },
  { name: 'idleNodes', label: '是否有闲置节点' },
  { name: 'fschedVersion', label: 'fsched 版本' },
  { name: 'authSystem', label: '认证系统' }
]

const LONG_FIELDS = [
  { name: 'accountInfo', label: '账号信息', placeholder: '支持 Markdown，例如列表、代码块、链接等' },
  { name: 'customConfig', label: '定制配置', placeholder: '支持 Markdown，记录客户特殊配置、定制参数等' },
  { name: 'notes', label: '备注', placeholder: '支持 Markdown，记录其他补充信息' }
]

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString('zh-CN') : '-'
}

async function readJsonResponse(res) {
  const contentType = res.headers.get('content-type') || ''
  const text = await res.text()

  if (!contentType.includes('application/json')) {
    throw new Error(`接口返回了非 JSON 内容，请确认 test 后端已重启并加载新接口。HTTP ${res.status}`)
  }

  return text ? JSON.parse(text) : {}
}

function valueOrDash(value) {
  if (value === null || value === undefined || value === '') return '-'
  if (Array.isArray(value)) return value.join(', ')
  return String(value)
}

function ReadOnlyField({ label, value, tagColor }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <Text strong>{label}</Text>
      <div style={{ marginTop: 8 }}>
        {tagColor ? (
          <Tag color={tagColor}>{valueOrDash(value)}</Tag>
        ) : (
          <Input value={valueOrDash(value)} disabled />
        )}
      </div>
    </div>
  )
}

function MarkdownBlock({ label, value }) {
  const content = value || ''

  return (
    <div style={{ marginBottom: 18 }}>
      <Text strong>{label}</Text>
      <Card size="small" style={{ marginTop: 8, minHeight: 92 }}>
        {content ? (
          <ReactMarkdown>{content}</ReactMarkdown>
        ) : (
          <Text type="secondary">未填写</Text>
        )}
      </Card>
    </div>
  )
}

export default function CustomerProfile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const returnPath = location.state?.from || '/customers'
  const [form] = Form.useForm()
  const [customer, setCustomer] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    fetchProfile()
  }, [id])

  const fetchProfile = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/customers/${id}/profile`)
      const data = await readJsonResponse(res)

      if (!res.ok) {
        throw new Error(data.error || '加载客户 Profile 失败')
      }

      setCustomer(data.customer)
      setProfile(data.profile)
      form.setFieldsValue(data.profile || {})

      if (data.feishuSync?.error && !data.feishuSync?.skipped) {
        message.warning(`飞书 Profile 读取失败：${data.feishuSync.error}`)
      }
    } catch (error) {
      message.error(error.message || '加载客户 Profile 失败')
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async (values) => {
    setSaving(true)
    try {
      const res = await fetch(`/api/customers/${id}/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values)
      })
      const data = await readJsonResponse(res)

      if (!res.ok) {
        throw new Error(data.error || '保存客户 Profile 失败')
      }

      setCustomer(data.customer)
      setProfile(data.profile)
      form.setFieldsValue(data.profile || {})
      setEditing(false)

      if (data.feishuSync?.success) {
        message.success('客户 Profile 已保存并同步到飞书')
      } else if (data.feishuSync?.error) {
        message.warning(`客户 Profile 已保存，但同步飞书失败：${data.feishuSync.error}`)
      } else {
        message.success('客户 Profile 已保存')
      }
    } catch (error) {
      message.error(error.message || '保存客户 Profile 失败')
    } finally {
      setSaving(false)
    }
  }

  const handleBack = () => {
    navigate(returnPath)
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin />
      </div>
    )
  }

  if (!customer) {
    return (
      <Card>
        <Space direction="vertical">
          <Text type="danger">客户不存在或加载失败</Text>
          <Button icon={<ArrowLeftOutlined />} onClick={handleBack}>
            返回客户管理
          </Button>
        </Space>
      </Card>
    )
  }

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Space style={{ justifyContent: 'space-between', width: '100%' }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={handleBack}>
            返回
          </Button>
          <div>
            <Title level={4} style={{ margin: 0 }}>{customer.name}</Title>
            <Text type="secondary">客户 Profile</Text>
          </div>
        </Space>
        {editing ? (
          <Space>
            <Button
              icon={<CloseOutlined />}
              onClick={() => {
                form.setFieldsValue(profile || {})
                setEditing(false)
              }}
            >
              取消
            </Button>
            <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={() => form.submit()}>
              保存
            </Button>
          </Space>
        ) : (
          <Button type="primary" icon={<EditOutlined />} onClick={() => setEditing(true)}>
            编辑 Profile
          </Button>
        )}
      </Space>

      <Card title="基本信息" size="small">
        <Row gutter={16}>
          <Col span={8}><ReadOnlyField label="客户名称" value={customer.name} /></Col>
          <Col span={8}><ReadOnlyField label="部署 ID" value={customer.deployId} /></Col>
          <Col span={8}><ReadOnlyField label="云厂商" value={customer.cloudVendor} /></Col>
        </Row>
        <Row gutter={16}>
          <Col span={8}><ReadOnlyField label="产品线" value={customer.productLines} /></Col>
          <Col span={8}><ReadOnlyField label="部署区域" value={customer.deployRegion} /></Col>
          <Col span={8}><ReadOnlyField label="当前部署版本" value={customer.currentVersion} /></Col>
        </Row>
        <Row gutter={16}>
          <Col span={8}><ReadOnlyField label="价格版本" value={customer.priceVersion} /></Col>
          <Col span={8}><ReadOnlyField label="客户阶段" value={customer.stage} /></Col>
          <Col span={8}><ReadOnlyField label="SLA 等级" value={customer.slaLevel} /></Col>
        </Row>
        <Row gutter={16}>
          <Col span={8}><ReadOnlyField label="服务等级" value={customer.serviceLevel} tagColor="blue" /></Col>
          <Col span={8}><ReadOnlyField label="服务到期时间" value={formatDate(customer.serviceExpireDate)} /></Col>
          <Col span={8}><ReadOnlyField label="状态" value={customer.status === 'active' ? '活跃' : '非活跃'} /></Col>
        </Row>
        <Row gutter={16}>
          <Col span={24}><ReadOnlyField label="站点描述" value={customer.siteDescription} /></Col>
        </Row>
      </Card>

      <Card title="环境与 License 信息" size="small">
        <Row gutter={16}>
          <Col span={8}><ReadOnlyField label="环境状态" value={customer.envStatus} /></Col>
          <Col span={8}><ReadOnlyField label="环境类型" value={customer.envType} /></Col>
          <Col span={8}><ReadOnlyField label="环境创建时间" value={formatDate(customer.envCreateTime)} /></Col>
        </Row>
        <Row gutter={16}>
          <Col span={8}><ReadOnlyField label="License 状态" value={customer.licenseStatus} /></Col>
          <Col span={8}><ReadOnlyField label="License 到期时间" value={formatDate(customer.licenseExpireDate)} /></Col>
          <Col span={8}><ReadOnlyField label="License 剩余天数" value={customer.licenseRemainingDays} /></Col>
        </Row>
      </Card>

      <Card title="联系人信息" size="small">
        <Row gutter={16}>
          <Col span={8}><ReadOnlyField label="销售" value={customer.sales} /></Col>
          <Col span={8}><ReadOnlyField label="技术支持" value={customer.techSupport} /></Col>
          <Col span={8}><ReadOnlyField label="SC" value={customer.sc} /></Col>
        </Row>
        <Row gutter={16}>
          <Col span={8}><ReadOnlyField label="Support" value={customer.support} /></Col>
        </Row>
      </Card>

      <Card title="Profile 信息" size="small">
        {editing ? (
          <Form form={form} layout="vertical" onFinish={handleSave}>
            <Row gutter={16}>
              {TEXT_FIELDS.map(field => (
                <Col span={8} key={field.name}>
                  <Form.Item name={field.name} label={field.label}>
                    <Input placeholder={`请输入${field.label}`} allowClear />
                  </Form.Item>
                </Col>
              ))}
            </Row>
            {LONG_FIELDS.map(field => (
              <Form.Item key={field.name} name={field.name} label={field.label}>
                <TextArea rows={3} placeholder={field.placeholder} allowClear />
              </Form.Item>
            ))}
          </Form>
        ) : (
          <>
            <Row gutter={16}>
              {TEXT_FIELDS.map(field => (
                <Col span={8} key={field.name}>
                  <ReadOnlyField label={field.label} value={profile?.[field.name]} />
                </Col>
              ))}
            </Row>
            {LONG_FIELDS.map(field => (
              <MarkdownBlock key={field.name} label={field.label} value={profile?.[field.name]} />
            ))}
          </>
        )}
      </Card>
    </Space>
  )
}
