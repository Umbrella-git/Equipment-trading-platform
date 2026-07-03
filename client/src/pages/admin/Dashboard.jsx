import { useState, useEffect } from 'react';
import { Row, Col, Card, Statistic, Divider } from 'antd';
import { AppstoreOutlined, ClockCircleOutlined, CheckCircleOutlined, CloseCircleOutlined, CloudUploadOutlined, DollarOutlined, WalletOutlined, RocketOutlined } from '@ant-design/icons';
import api from '../../services/api';

const GROUPS = [
  {
    label: '审核', keys: [
      { key: 'pending', title: '待审核', icon: <ClockCircleOutlined />, color: '#fa8c16' },
      { key: 'rejected', title: '不入库', icon: <CloseCircleOutlined />, color: '#ff4d4f' },
      { key: 'approved', title: '已入库', icon: <CheckCircleOutlined />, color: '#1677ff' },
    ],
  },
  {
    label: '运营', keys: [
      { key: 'listed', title: '已上架', icon: <CloudUploadOutlined />, color: '#52c41a' },
      { key: 'auction', title: '拍卖中', icon: <RocketOutlined />, color: '#722ed1' },
    ],
  },
  {
    label: '交易', keys: [
      { key: 'sold', title: '已售出', icon: <DollarOutlined />, color: '#faad14' },
      { key: 'settled', title: '已结算', icon: <WalletOutlined />, color: '#13c2c2' },
    ],
  },
];

export default function Dashboard() {
  const [stats, setStats] = useState({});

  useEffect(() => {
    api.get('/items/stats').then(res => setStats(res.data)).catch(() => {});
  }, []);

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>管理后台概览</h2>
      <Card style={{ marginBottom: 16 }}>
        <Statistic title="物品总数" value={stats.total || 0} prefix={<AppstoreOutlined />} styles={{ content: { color: '#1677ff' } }} />
      </Card>
      {GROUPS.map(g => (
        <div key={g.label} style={{ marginBottom: 16 }}>
          <Divider titlePlacement="left" plain style={{ fontSize: 14, fontWeight: 500 }}>{g.label}</Divider>
          <Row gutter={[16, 16]} className="dashboard-cols">
            {g.keys.map(c => (
              <Col span={g.keys.length <= 3 ? 8 : 12} key={c.key}>
                <Card><Statistic title={c.title} value={stats[c.key] || 0} prefix={c.icon} styles={{ content: { color: c.color } }} /></Card>
              </Col>
            ))}
          </Row>
        </div>
      ))}
    </div>
  );
}
