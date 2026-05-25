import { useState, useEffect } from 'react';
import { Table, Tag, Input, Button, Modal, Select, Switch, Space, message, Divider, Checkbox, Form, Tabs } from 'antd';
import { EditOutlined, UploadOutlined, EyeOutlined, FormOutlined, DeleteOutlined, UserAddOutlined } from '@ant-design/icons';
import api from '../../services/api';
import { useAuth } from '../../store/AuthContext';

const PERM_LABELS = {
  upload: { label: '上传物品', icon: <UploadOutlined /> },
  edit: { label: '修改物品', icon: <FormOutlined /> },
  delete: { label: '删除物品', icon: <DeleteOutlined /> },
  manageUsers: { label: '管理用户', icon: <EditOutlined /> },
};

const VIEW_OPTS = [
  { key: 'source', label: '来源' },
  { key: 'price', label: '价格' },
  { key: 'status', label: '状态' },
];

const DEFAULT_PERMS = { upload: false, view: { source: false, price: false, status: false }, edit: false, delete: false, manageUsers: false };

function PermsSummary({ perms }) {
  if (!perms) return <span style={{ color: '#ccc' }}>无权限</span>;
  const p = { ...DEFAULT_PERMS, ...perms, view: { ...DEFAULT_PERMS.view, ...(perms.view || {}) } };
  const tags = [];
  if (p.upload) tags.push('上传');
  if (p.edit) tags.push('修改');
  if (p.delete) tags.push('删除');
  if (p.manageUsers) tags.push('管理用户');
  const v = [];
  if (p.view.source) v.push('来源');
  if (p.view.price) v.push('价格');
  if (p.view.status) v.push('状态');
  if (v.length > 0) tags.push(`查看(${v.join('/')})`);
  return tags.length > 0 ? <Space size={2} wrap>{tags.map(t => <Tag key={t} color="blue" style={{ fontSize: 11 }}>{t}</Tag>)}</Space> : <span style={{ color: '#ccc' }}>无权限</span>;
}

function PermissionsEditor({ value = {}, onChange }) {
  const perms = { ...DEFAULT_PERMS, ...value, view: { ...DEFAULT_PERMS.view, ...(value.view || {}) } };

  const setPerm = (key, v) => {
    const np = { ...perms };
    np[key] = v;
    onChange(np);
  };

  const viewAll = Object.values(perms.view).every(Boolean);
  const viewNone = Object.values(perms.view).every(v => !v);

  const setViewAll = (v) => {
    onChange({ ...perms, view: { source: v, price: v, status: v } });
  };

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
        {Object.entries(PERM_LABELS).map(([k, { label, icon }]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', background: '#fafafa', borderRadius: 4 }}>
            <span>{icon} {label}</span>
            <Switch size="small" checked={perms[k]} onChange={v => setPerm(k, v)} />
          </div>
        ))}
      </div>
      <Divider plain style={{ fontSize: 13, margin: '8px 0' }}><EyeOutlined /> 查看权限</Divider>
      <div style={{ padding: '8px 12px', background: '#fafafa', borderRadius: 4 }}>
        <div style={{ marginBottom: 8 }}>
          <Checkbox indeterminate={!viewAll && !viewNone} checked={viewAll} onChange={e => setViewAll(e.target.checked)}>全选</Checkbox>
        </div>
        <Space size={24}>
          {VIEW_OPTS.map(o => (
            <Checkbox key={o.key} checked={perms.view[o.key]} onChange={e => onChange({ ...perms, view: { ...perms.view, [o.key]: e.target.checked } })}>{o.label}</Checkbox>
          ))}
        </Space>
      </div>
    </div>
  );
}

export default function AdminUsers() {
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [roleFilter, setRoleFilter] = useState('');

  const loadUsers = () => {
    api.get('/users', { params: { page, pageSize: 10, keyword: keyword || undefined } }).then(res => {
      setUsers(res.data.list);
      setTotal(res.data.total);
    });
  };
  useEffect(() => { loadUsers(); }, [page, keyword]);

  const openEdit = (user) => {
    setEditingUser({
      ...user,
      permissions: { ...DEFAULT_PERMS, ...user.permissions, view: { ...DEFAULT_PERMS.view, ...(user.permissions?.view || {}) } }
    });
    setEditOpen(true);
  };

  const handleCreate = async () => {
    try {
      const values = await createForm.validateFields();
      await api.post('/auth/register', values);
      message.success('用户创建成功');
      setCreateOpen(false);
      createForm.resetFields();
      loadUsers();
    } catch (e) { if (e.errorFields) return; message.error(e.response?.data?.message || '创建失败'); }
  };

  const saveUser = async () => {
    try {
      await api.put(`/users/${editingUser.id}`, { role: editingUser.role, permissions: editingUser.permissions });
      message.success('已更新');
      setEditOpen(false);
      loadUsers();
    } catch (e) { message.error('保存失败'); }
  };

  const columns = [
    { title: 'ID', dataIndex: 'id', width: 60, sorter: (a, b) => a.id - b.id, defaultSortOrder: 'descend' },
    { title: '用户名', dataIndex: 'username', width: 100, sorter: (a, b) => a.username.localeCompare(b.username, 'zh') },
    {
      title: '角色', dataIndex: 'role', width: 80, sorter: (a, b) => a.role.localeCompare(b.role),
      render: v => <Tag color={v === 'admin' ? 'red' : 'blue'}>{v === 'admin' ? '管理员' : '用户'}</Tag>,
    },
    {
      title: '权限', dataIndex: 'permissions', width: 200,
      render: v => <PermsSummary perms={v} />,
    },
    { title: '手机号', dataIndex: 'phone', render: v => v || '-', width: 100, sorter: (a, b) => (a.phone || '').localeCompare(b.phone || '') },
    { title: '地址', dataIndex: 'address', render: v => v || '-', width: 120, sorter: (a, b) => (a.address || '').localeCompare(b.address || '') },
    { title: '注册时间', dataIndex: 'created_at', width: 140, sorter: (a, b) => (a.created_at || '').localeCompare(b.created_at || '') },
    ...(isAdmin ? [{
      title: '操作', width: 80, fixed: 'right',
      render: (_, record) => <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>权限</Button>,
    }] : []),
  ];

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>用户管理</h2>
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}>
        <Input.Search placeholder="搜索用户名..." value={keyword} onChange={e => { setKeyword(e.target.value); setPage(1); }} style={{ width: 240 }} />
        {isAdmin && <Button type="primary" icon={<UserAddOutlined />} onClick={() => { createForm.resetFields(); setCreateOpen(true); }}>创建用户</Button>}
      </Space>
      <Tabs activeKey={roleFilter} onChange={k => { setRoleFilter(k); setPage(1); }} items={[
        { key: '', label: `全部 (${total})` },
        { key: 'admin', label: '管理员' },
        { key: 'user', label: '普通用户' },
      ]} style={{ marginBottom: -16 }} />
      <Table
        rowKey="id"
        columns={columns}
        dataSource={users.filter(u => !roleFilter || u.role === roleFilter)}
        pagination={{ current: page, total, pageSize: 10, onChange: setPage, showTotal: t => `共 ${t} 条` }}
        scroll={{ x: 800 }}
      />

      <Modal title="创建用户" open={createOpen} onCancel={() => setCreateOpen(false)} onOk={handleCreate} width={400}>
        <Form form={createForm} layout="vertical">
          <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
            <Input placeholder="登录用户名" />
          </Form.Item>
          <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password placeholder="至少6位" />
          </Form.Item>
          <Form.Item name="phone" label="手机号"><Input placeholder="可选" /></Form.Item>
          <Form.Item name="address" label="地址"><Input placeholder="可选" /></Form.Item>
        </Form>
      </Modal>

      {isAdmin && (
        <Modal title={`编辑权限 — ${editingUser?.username || ''}`} open={editOpen} onCancel={() => setEditOpen(false)} onOk={saveUser} width={520}>
          <div style={{ marginBottom: 16 }}>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>角色</div>
            <Select value={editingUser?.role || 'user'} onChange={v => setEditingUser(prev => ({ ...prev, role: v }))} style={{ width: '100%' }}
              options={[{ value: 'admin', label: '管理员 (全部权限)' }, { value: 'user', label: '普通用户 (受控权限)' }]} />
          </div>
          <Divider plain>详细权限</Divider>
          {editingUser && (
            <PermissionsEditor value={editingUser.permissions}
              onChange={v => setEditingUser(prev => ({ ...prev, permissions: v }))} />
          )}
        </Modal>
      )}
    </div>
  );
}
