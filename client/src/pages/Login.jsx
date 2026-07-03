import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Form, Input, Button, Card, Tabs, App } from 'antd';
import { UserOutlined, LockOutlined, KeyOutlined } from '@ant-design/icons';
import { useAuth } from '../store/AuthContext';

const USERNAME_RE = /^[\w一-鿿]{2,30}$/;

export default function Login() {
  const [loading, setLoading] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const { message } = App.useApp();

  const handleLogin = async (values) => {
    setLoading(true);
    try {
      await login(values.username, values.password);
      message.success('登录成功');
      navigate('/');
    } catch (e) {
      message.error(e.response?.data?.message || '登录失败');
    }
    setLoading(false);
  };

  const handleRegister = async (values) => {
    setLoading(true);
    try {
      await register(values.username, values.password, values.inviteCode);
      message.success('注册成功');
      navigate('/');
    } catch (e) {
      message.error(e.response?.data?.message || '注册失败');
    }
    setLoading(false);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)' }}>
      <Card className="login-card" style={{ width: 420, borderRadius: 12 }}>
        <h2 style={{ textAlign: 'center', marginBottom: 24 }}>暗黑4 装备交易平台</h2>
        <Tabs centered items={[
          {
            key: 'login',
            label: '登录',
            children: (
              <Form onFinish={handleLogin} size="large">
                <Form.Item name="username" rules={[
                  { required: true, message: '请输入用户名' },
                  { pattern: USERNAME_RE, message: '用户名需2-30位字母/数字/中文/下划线' },
                ]}>
                  <Input prefix={<UserOutlined />} placeholder="用户名" maxLength={30} />
                </Form.Item>
                <Form.Item name="password" rules={[
                  { required: true, message: '请输入密码' },
                  { min: 6, max: 128, message: '密码需6-128位' },
                ]}>
                  <Input.Password prefix={<LockOutlined />} placeholder="密码" maxLength={128} />
                </Form.Item>
                <Form.Item>
                  <Button type="primary" htmlType="submit" loading={loading} block>登录</Button>
                </Form.Item>
              </Form>
            ),
          },
          {
            key: 'register',
            label: '注册',
            children: (
              <Form onFinish={handleRegister} size="large">
                <Form.Item name="username" rules={[
                  { required: true, message: '请输入用户名' },
                  { pattern: USERNAME_RE, message: '用户名需2-30位字母/数字/中文/下划线' },
                ]}>
                  <Input prefix={<UserOutlined />} placeholder="用户名" maxLength={30} />
                </Form.Item>
                <Form.Item name="password" rules={[
                  { required: true, message: '请输入密码' },
                  { min: 6, max: 128, message: '密码需6-128位' },
                ]}>
                  <Input.Password prefix={<LockOutlined />} placeholder="密码" maxLength={128} />
                </Form.Item>
                <Form.Item name="confirmPassword" dependencies={['password']}
                  rules={[
                    { required: true, message: '请确认密码' },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        if (!value || getFieldValue('password') === value) return Promise.resolve();
                        return Promise.reject(new Error('两次密码不一致'));
                      },
                    }),
                  ]}>
                  <Input.Password prefix={<LockOutlined />} placeholder="确认密码" maxLength={128} />
                </Form.Item>
                <Form.Item name="inviteCode" rules={[
                  { required: true, message: '请输入邀请码' },
                  { pattern: /^[A-Z0-9]{8}$/, message: '邀请码为8位大写字母/数字' },
                ]}>
                  <Input prefix={<KeyOutlined />} placeholder="邀请码" maxLength={8}
                    style={{ textTransform: 'uppercase' }}
                    onChange={e => { e.target.value = e.target.value.toUpperCase(); }} />
                </Form.Item>
                <Form.Item>
                  <Button type="primary" htmlType="submit" loading={loading} block>注册</Button>
                </Form.Item>
              </Form>
            ),
          },
        ]} />
      </Card>
    </div>
  );
}
