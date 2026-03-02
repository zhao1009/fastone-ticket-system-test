import { useState, useEffect } from 'react'
import { Card, Table, Button, Tag, Space, Modal, Form, Input, Select, message } from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'

const { Option } = Select

export default function Admin() {
  const [engineers, setEngineers] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalVisible, setModalVisible] = useState(false)
  const [form] = Form.useForm()

  useEffect(() => {
    fetchEngineers()
  }, [])

  const fetchEngineers = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/engineers')
      const data = await res.json()
      setEngineers(data)
    } catch (error) {
      message.error('加载工程师列表失败')
    } finally {
      setLoading(false)
    }
  }

  const handleAddEngineer = async (values) => {
    try {
      const res = await fetch('/api/engineers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values)
      })

      if (res.ok) {
        message.success('添加成功')
        setModalVisible(false)
        form.resetFields()
        fetchEngineers()
      } else {
        message.error('添加失败')
      }
    } catch (error) {
      message.error('添加失败：' + error.message)
    }
  }

  const columns = [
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
      render: (expertise) => (
        <span>{(expertise || []).join(', ') || '-'}</span>
      )
    },
    {
      title: '最大工单数',
      dataIndex: 'maxTickets',
      key: 'maxTickets'
    },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Space>
          <Button icon={<EditOutlined />} size="small">编辑</Button>
          <Button icon={<DeleteOutlined />} size="small" danger>删除</Button>
        </Space>
      )
    }
  ]

  return (
    <div>
      <Card
        title="工程师管理"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalVisible(true)}>
            添加工程师
          </Button>
        }
      >
        <Table
          columns={columns}
          dataSource={engineers}
          loading={loading}
          rowKey="id"
          pagination={{ pageSize: 10 }}
        />
      </Card>

      {/* 添加工程师弹窗 */}
      <Modal
        title="添加工程师"
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={() => form.submit()}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleAddEngineer}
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
            <Input placeholder="请输入邮箱" />
          </Form.Item>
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
            name="expertise"
            label="专长（用逗号分隔）"
          >
            <Input placeholder="例如：数据中台, AI平台, BI工具" />
          </Form.Item>
          <Form.Item
            name="maxTickets"
            label="最大并发工单数"
            initialValue={10}
          >
            <Input type="number" min={1} max={50} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
