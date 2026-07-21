import { useState, useEffect, useContext } from 'react'
import { Card, Row, Col, Statistic, Table, Tag, Progress, Button, Space, DatePicker, message } from 'antd'
import {
  FileTextOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  UserOutlined,
  DownloadOutlined
} from '@ant-design/icons'
import { UserContext } from '../main'

const { RangePicker } = DatePicker

export default function PersonalDashboard() {
  const { user } = useContext(UserContext)
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [exportDateRange, setExportDateRange] = useState(null)
  const [exportLoading, setExportLoading] = useState(false)

  useEffect(() => {
    fetchStats()
  }, [user])

  const fetchStats = async () => {
    if (!user) return
    try {
      const params = new URLSearchParams()
      params.append('userId', user.id)
      params.append('userRole', user.role)
      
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
    if (!user) {
      message.error('请先登录')
      return
    }
    
    setExportLoading(true)
    try {
      const startDate = exportDateRange[0].format('YYYY-MM-DD')
      const endDate = exportDateRange[1].format('YYYY-MM-DD')
      const res = await fetch(`/api/stats/export?startDate=${startDate}&endDate=${endDate}&format=${format}&userId=${user.id}`)
      
      if (res.ok) {
        const blob = await res.blob()
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        const filename = `my_tickets_${startDate}_${endDate}.${format}`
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

  // 过滤出当前工程师的数据
  const myWorkload = engineerWorkload?.find(e => e.id === user?.id)

  return (
    <div>
      {/* 个人概览卡片 */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="我的工单总数"
              value={overview.total}
              prefix={<FileTextOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="待处理"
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
              prefix={<UserOutlined />}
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

      {/* 个人数据导出 */}
      <Card title="我的工单数据导出" style={{ marginBottom: 24 }}>
        <div style={{ marginBottom: 16 }}>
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
        </div>
        <div style={{ color: '#999', fontSize: 12 }}>
          <p>导出说明：按选择的创建时间范围导出您负责或参与的工单数据</p>
          <ul>
            <li>工单基本信息：编号、标题、客户、优先级、状态等</li>
            <li>产品信息：产品线、产品版本、服务等级、产品阶段、部署区域</li>
            <li>问题描述：工单的详细描述内容</li>
            <li>解决方案：工单关闭时的最后回复内容</li>
            <li>附件图片：回复中包含的图片链接</li>
          </ul>
        </div>
      </Card>

      {/* 优先级分布 */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={12}>
          <Card title="我的工单优先级分布">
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

        {/* 个人负载 */}
        <Col span={12}>
          <Card title="我的工作负载">
            {myWorkload ? (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                  <span>当前处理中工单</span>
                  <span style={{ fontSize: 24, fontWeight: 'bold', color: myWorkload.tickets > 8 ? '#ff4d4f' : '#52c41a' }}>
                    {myWorkload.tickets}
                  </span>
                </div>
                <Progress
                  percent={(myWorkload.tickets / 10) * 100}
                  strokeColor={myWorkload.tickets > 8 ? '#ff4d4f' : '#52c41a'}
                  format={() => `${myWorkload.tickets}/10`}
                />
                <div style={{ marginTop: 16, color: '#999', fontSize: 12 }}>
                  {myWorkload.tickets > 8 ? '⚠️ 工单量较大，请注意分配' : '✅ 工单量正常'}
                </div>
              </div>
            ) : (
              <div style={{ color: '#999' }}>暂无数据</div>
            )}
          </Card>
        </Col>
      </Row>

      {/* 状态分布 */}
      <Card title="我的工单状态分布">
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
