import { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Button, Dropdown, theme, App, Tooltip, Drawer, Modal, Form, Input } from 'antd';
import { DashboardOutlined, AppstoreOutlined, TeamOutlined, UserOutlined, LogoutOutlined, SettingOutlined, SafetyCertificateOutlined, RocketOutlined, DollarOutlined, RestOutlined, CopyOutlined, MenuOutlined, LockOutlined } from '@ant-design/icons';
import { useAuth } from '../store/AuthContext';
import api from '../services/api';

const { Header, Sider, Content } = Layout;

const allMenuItems = [
  { key: '/', icon: <DashboardOutlined />, label: '概览', perm: null },
  {
    key: '/items', icon: <AppstoreOutlined />, label: '物品管理', perm: null,
    children: [
      { key: '/items?statusGroup=review', icon: <SafetyCertificateOutlined />, label: '审核' },
      { key: '/items?statusGroup=operation', icon: <RocketOutlined />, label: '运营' },
      { key: '/items?statusGroup=trade', icon: <DollarOutlined />, label: '交易' },
      { type: 'divider' },
      { key: '/items?trash=1', icon: <RestOutlined />, label: '回收站' },
    ],
  },
  { key: '/users', icon: <TeamOutlined />, label: '用户管理', perm: 'manageUsers' },
  { key: '/settings', icon: <SettingOutlined />, label: '系统配置', perm: 'adminOnly' },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { token: { colorBgContainer } } = theme.useToken();
  const { message } = App.useApp();
  const isAdmin = user?.role === 'admin' || user?.is_owner;
  const perms = isAdmin ? { manageUsers: true, adminOnly: true } : (user?.permissions || {});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdForm] = Form.useForm();

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const handler = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const menuItems = allMenuItems.filter(item => {
    if (!item.perm) return true;
    if (item.perm === 'adminOnly') return isAdmin;
    return perms[item.perm];
  });

  const fullPath = location.pathname + location.search;
  let selectedKey = fullPath;
  if (location.pathname === '/items' && !location.search.includes('statusGroup') && !location.search.includes('trash')) {
    selectedKey = '/items';
  }

  const handleChangePassword = async (values) => {
    setPwdLoading(true);
    try {
      await api.post('/auth/change-password', values);
      message.success('密码修改成功');
      setPwdOpen(false);
      pwdForm.resetFields();
    } catch (e) {
      message.error(e.response?.data?.message || '修改失败');
    } finally {
      setPwdLoading(false);
    }
  };

  const userMenu = {
    items: [
      { key: 'pwd', icon: <LockOutlined />, label: '修改密码', onClick: () => { setPwdOpen(true); } },
      { type: 'divider' },
      { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', onClick: () => { logout(); navigate('/login'); } },
    ],
  };

  const menuNode = (
    <>
      <div style={{ height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f0f0f0' }}>
        <span style={{ fontSize: 18, fontWeight: 700, color: '#1677ff' }}>⚔ 装备存货管理</span>
      </div>
      <Menu
        mode="inline"
        selectedKeys={[selectedKey]}
        style={{ height: 'calc(100% - 64px)', borderRight: 0 }}
        items={menuItems}
        onClick={({ key }) => { navigate(key); setMobileMenuOpen(false); }}
      />
    </>
  );

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {isMobile ? (
        <Drawer
          placement="left"
          width={220}
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          styles={{ body: { padding: 0 } }}
          closable={false}
        >
          {menuNode}
        </Drawer>
      ) : (
        <Sider width={200} style={{ background: colorBgContainer }}>
          {menuNode}
        </Sider>
      )}
      <Layout>
        <Header style={{ background: colorBgContainer, padding: '0 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, borderBottom: '1px solid #f0f0f0' }}>
          {isMobile && (
            <Button type="text" icon={<MenuOutlined />} onClick={() => setMobileMenuOpen(true)} />
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: isMobile ? 'auto' : 'auto' }}>
            {user?.code && (
              <Tooltip title="点击复制">
                <Button size="small" type="text" icon={<CopyOutlined />}
                  style={{ fontFamily: 'monospace', fontSize: 12, color: '#666' }}
                  onClick={() => {
                    const text = user.code;
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(text).then(() => message.success(`已复制 ${text}`));
                    } else {
                      const ta = document.createElement('textarea');
                      ta.value = text;
                      ta.style.position = 'fixed';
                      ta.style.left = '-9999px';
                      document.body.appendChild(ta);
                      ta.select();
                      document.execCommand('copy');
                      document.body.removeChild(ta);
                      message.success(`已复制 ${text}`);
                    }
                  }}>
                  {user.code}
                </Button>
              </Tooltip>
            )}
            <Dropdown menu={userMenu} placement="bottomRight">
              <Button icon={<UserOutlined />}>{isMobile ? '' : user?.username}</Button>
            </Dropdown>
          </div>
        </Header>
        <Content style={{ padding: isMobile ? 12 : 24, background: '#f5f5f5', minHeight: 'calc(100vh - 64px)' }}>
          <Outlet />
        </Content>
      </Layout>

      <Modal title="修改密码" open={pwdOpen} onCancel={() => { setPwdOpen(false); pwdForm.resetFields(); }} footer={null} destroyOnClose>
        <Form form={pwdForm} layout="vertical" onFinish={handleChangePassword}>
          <Form.Item name="oldPassword" label="旧密码" rules={[{ required: true, message: '请输入旧密码' }]}>
            <Input.Password maxLength={128} />
          </Form.Item>
          <Form.Item name="newPassword" label="新密码" rules={[
            { required: true, message: '请输入新密码' },
            { min: 6, max: 128, message: '密码需6-128位' },
          ]}>
            <Input.Password maxLength={128} />
          </Form.Item>
          <Form.Item name="confirmPassword" label="确认新密码" dependencies={['newPassword']}
            rules={[
              { required: true, message: '请确认新密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) return Promise.resolve();
                  return Promise.reject(new Error('两次密码不一致'));
                },
              }),
            ]}>
            <Input.Password maxLength={128} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={pwdLoading} block>确认修改</Button>
        </Form>
      </Modal>
    </Layout>
  );
}
