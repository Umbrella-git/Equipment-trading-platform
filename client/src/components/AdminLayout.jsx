import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Button, Dropdown, theme } from 'antd';
import { DashboardOutlined, AppstoreOutlined, TeamOutlined, UserOutlined, LogoutOutlined, SettingOutlined, SafetyCertificateOutlined, RocketOutlined, DollarOutlined, RestOutlined } from '@ant-design/icons';
import { useAuth } from '../store/AuthContext';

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
  const isAdmin = user?.role === 'admin';
  const perms = isAdmin ? { manageUsers: true } : (user?.permissions || {});

  const menuItems = allMenuItems.filter(item => {
    if (!item.perm) return true;
    if (item.perm === 'adminOnly') return isAdmin;
    return perms[item.perm];
  });

  // Determine selected menu key: use full path+search for submenu items, path only for top-level
  const fullPath = location.pathname + location.search;
  let selectedKey = fullPath;
  // If path is /items with no query or unrecognized query, default to /items
  if (location.pathname === '/items' && !location.search.includes('statusGroup') && !location.search.includes('trash')) {
    selectedKey = '/items';
  }

  const userMenu = {
    items: [{ key: 'logout', icon: <LogoutOutlined />, label: '退出登录', onClick: () => { logout(); navigate('/login'); } }],
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={200} style={{ background: colorBgContainer }}>
        <div style={{ height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f0f0f0' }}>
          <span style={{ fontSize: 18, fontWeight: 700, color: '#1677ff' }}>⚔ 装备存货管理</span>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[selectedKey]}
          style={{ height: 'calc(100% - 64px)', borderRight: 0 }}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header style={{ background: colorBgContainer, padding: '0 24px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', borderBottom: '1px solid #f0f0f0' }}>
          <Dropdown menu={userMenu} placement="bottomRight">
            <Button icon={<UserOutlined />}>{user?.username}</Button>
          </Dropdown>
        </Header>
        <Content style={{ padding: 24, background: '#f5f5f5', minHeight: 'calc(100vh - 64px)' }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
