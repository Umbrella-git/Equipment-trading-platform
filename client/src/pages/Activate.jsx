import { useState, useEffect } from 'react';
import { Button, Card, Input, Typography, message, Space, Spin, Alert, Tag } from 'antd';
import { KeyOutlined, SafetyCertificateOutlined, DesktopOutlined, ClockCircleOutlined } from '@ant-design/icons';
import api from '../services/api';

const { Title, Text } = Typography;

export default function Activate({ onActivated }) {
  const [licenseKey, setLicenseKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    api.get('/license/status').then(res => {
      if (res.data.valid) {
        onActivated?.();
      } else {
        setStatus(res.data);
      }
    }).catch(() => {}).finally(() => setChecking(false));
  }, []);

  const handleActivate = async () => {
    if (!licenseKey.trim()) return;
    setLoading(true);
    try {
      await api.post('/license/activate', { licenseKey: licenseKey.trim() });
      message.success('激活成功');
      onActivated?.();
    } catch (e) {
      message.error(e.response?.data?.message || '激活失败，请检查许可证密钥');
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Spin size="large" />
      </div>
    );
  }

  const statusAlert = () => {
    if (!status) return null;
    switch (status.type) {
      case 'expired':
        return <Alert type="error" message="许可证已过期，请联系客服续期" showIcon />;
      case 'revoked':
        return <Alert type="error" message="许可证已被停用，请联系客服" showIcon />;
      case 'error':
        return <Alert type="warning" message="许可证校验异常，请检查网络或联系客服" showIcon />;
      default:
        return null;
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
      padding: 24,
    }}>
      <Card style={{ width: 440, borderRadius: 12, boxShadow: '0 8px 32px rgba(0,0,0,.3)' }}>
        <Space direction="vertical" size="large" style={{ width: '100%', textAlign: 'center' }}>
          <div>
            <SafetyCertificateOutlined style={{ fontSize: 48, color: '#1677ff' }} />
            <Title level={3} style={{ marginTop: 12, marginBottom: 4 }}>软件激活</Title>
            <Text type="secondary">暗黑4装备存货管理系统</Text>
          </div>

          {statusAlert()}

          <div style={{ textAlign: 'left' }}>
            <Text type="secondary" style={{ fontSize: 13 }}>许可证密钥</Text>
            <Input
              size="large"
              placeholder="D4EQ-XXXX-XXXX-XXXX-XXXX"
              value={licenseKey}
              onChange={e => setLicenseKey(e.target.value.toUpperCase())}
              onPressEnter={handleActivate}
              prefix={<KeyOutlined />}
              maxLength={24}
              style={{ marginTop: 4 }}
            />
          </div>

          <Button type="primary" size="large" block loading={loading} onClick={handleActivate} icon={<SafetyCertificateOutlined />}>
            激活
          </Button>

          {status?.machineId && (
            <div style={{
              background: '#fafafa',
              borderRadius: 6,
              padding: '8px 12px',
              textAlign: 'left',
            }}>
              <Text type="secondary" style={{ fontSize: 11 }}>
                <DesktopOutlined /> 机器码：{status.machineId}
              </Text>
            </div>
          )}

          <Text type="secondary" style={{ fontSize: 12 }}>
            购买许可证请联系客服获取激活密钥
          </Text>
        </Space>
      </Card>
    </div>
  );
}
