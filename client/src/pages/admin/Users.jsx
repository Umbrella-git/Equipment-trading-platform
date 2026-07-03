import { useState, useEffect } from 'react';
import { Table, Tag, Input, InputNumber, Button, Modal, Select, Switch, Space, App, Divider, Checkbox, Form, Tabs, Popconfirm, List } from 'antd';
import { EditOutlined, UploadOutlined, EyeOutlined, FormOutlined, DeleteOutlined, UserAddOutlined, CloudUploadOutlined, KeyOutlined } from '@ant-design/icons';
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

const ROLE_DEFAULTS = {
  admin: { upload: true, view: { source: true, price: true, status: true }, edit: true, delete: true, manageUsers: true },
  user: { upload: true, view: { source: false, price: false, status: false }, edit: false, delete: false, manageUsers: false },
};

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
  const { message } = App.useApp();
  const isAdmin = currentUser?.role === 'admin' || currentUser?.is_owner;
  const isOwner = currentUser?.is_owner;
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [roleFilter, setRoleFilter] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [unusedCodes, setUnusedCodes] = useState([]);
  const [genLoading, setGenLoading] = useState(false);

  const loadUsers = () => {
    api.get('/users', { params: { page, pageSize: 10, keyword: keyword || undefined } }).then(res => {
      setUsers(res.data.list);
      setTotal(res.data.total);
    });
  };
  useEffect(() => { loadUsers(); }, [page, keyword]);

  const loadUnusedCodes = () => {
    api.get('/invite/unused').then(res => setUnusedCodes(res.data)).catch(() => {});
  };

  const openInvite = () => {
    loadUnusedCodes();
    setInviteOpen(true);
  };

  const generateCode = async () => {
    setGenLoading(true);
    try {
      await api.post('/invite/generate');
      message.success('邀请码已生成');
      loadUnusedCodes();
    } catch (e) { message.error(e.response?.data?.message || '生成失败'); }
    setGenLoading(false);
  };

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
      await api.post('/users', { username: values.username, password: values.password });
      message.success('用户创建成功');
      setCreateOpen(false);
      createForm.resetFields();
      loadUsers();
    } catch (e) { if (e.errorFields) return; message.error(e.response?.data?.message || '创建失败'); }
  };

  const saveUser = async () => {
    try {
      await api.put(`/users/${editingUser.id}`, {
        role: editingUser.role,
        permissions: editingUser.permissions,
        daily_upload_limit: editingUser.daily_upload_limit,
      });
      message.success('已更新');
      setEditOpen(false);
      loadUsers();
    } catch (e) { message.error(e.response?.data?.message || '保存失败'); }
  };

  const handleDelete = async (record) => {
    try {
      await api.delete(`/users/${record.id}`);
      message.success('已删除');
      loadUsers();
    } catch (e) { message.error(e.response?.data?.message || '删除失败'); }
  };

  const canEditUser = (record) => {
    if (record.is_owner) return false;
    if (record.role === 'admin' && !isOwner) return false;
    return true;
  };

  const columns = [
    { title: 'ID', dataIndex: 'id', width: 55 },
    { title: '用户ID', dataIndex: 'code', width: 130, render: v => v ? <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{v}</span> : '-' },
    { title: '用户名', dataIndex: 'username', width: 100, sorter: (a, b) => a.username.localeCompare(b.username, 'zh') },
    { title: '邀请码', dataIndex: 'invite_code', width: 110, render: v => v ? <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{v}</span> : '-' },
    {
      title: '每日上限', dataIndex: 'daily_upload_limit', width: 80,
      render: v => (v && v > 0) ? v : <span style={{ color: '#ccc' }}>-</span>,
    },
    {
      title: '角色', dataIndex: 'role', width: 90, sorter: (a, b) => a.role.localeCompare(b.role),
      render: (v, r) => r.is_owner ? <Tag color="gold">大王</Tag> : <Tag color={v === 'admin' ? 'red' : 'blue'}>{v === 'admin' ? '管理员' : '用户'}</Tag>,
    },
    {
      title: '权限', dataIndex: 'permissions', width: 200,
      render: v => <PermsSummary perms={v} />,
    },
    { title: '注册时间', dataIndex: 'created_at', width: 140, defaultSortOrder: 'descend', sorter: (a, b) => (a.created_at || '').localeCompare(b.created_at || '') },
    ...(isAdmin ? [{
      title: '操作', width: 140, fixed: 'right',
      render: (_, record) => (
        <Space size={4}>
          {canEditUser(record) && <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>权限</Button>}
          {!record.is_owner && String(currentUser.id) !== String(record.id) && !(record.role === 'admin' && !isOwner) && (
            <Popconfirm
              title="确认删除该用户？此操作不可恢复"
              onConfirm={() => handleDelete(record)}
            >
              <Button size="small" danger>删除</Button>
            </Popconfirm>
          )}
        </Space>
      ),
    }] : []),
  ];

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>用户管理</h2>
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }} wrap>
        <Input.Search placeholder="ID/用户名/邀请码搜索..." value={keyword} onChange={e => { setKeyword(e.target.value); setPage(1); }} style={{ width: 260 }} />
        <Space>
          {isAdmin && <Button icon={<KeyOutlined />} onClick={openInvite}>邀请码</Button>}
          {isAdmin && <Button type="primary" icon={<UserAddOutlined />} onClick={() => { createForm.resetFields(); setCreateOpen(true); }}>创建用户</Button>}
        </Space>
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
        scroll={{ x: 960 }}
      />

      <Modal title="创建用户" open={createOpen} onCancel={() => setCreateOpen(false)} onOk={handleCreate} width={400}>
        <Form form={createForm} layout="vertical">
          <Form.Item name="username" label="用户名" rules={[
            { required: true, message: '请输入用户名' },
            { pattern: /^[\w一-鿿]{2,30}$/, message: '2-30位字母/数字/中文/下划线' },
          ]}>
            <Input placeholder="登录用户名" maxLength={30} />
          </Form.Item>
          <Form.Item name="password" label="密码" rules={[
            { required: true, message: '请输入密码' },
            { min: 6, max: 128, message: '密码需6-128位' },
          ]}>
            <Input.Password placeholder="至少6位" maxLength={128} />
          </Form.Item>
          <Form.Item name="confirmPassword" label="确认密码" dependencies={['password']}
            rules={[
              { required: true, message: '请确认密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value) return Promise.resolve();
                  return Promise.reject(new Error('两次密码不一致'));
                },
              }),
            ]}>
            <Input.Password placeholder="再次输入密码" maxLength={128} />
          </Form.Item>
        </Form>
      </Modal>

      {isAdmin && (
        <Modal title={`编辑权限 — ${editingUser?.username || ''}`} open={editOpen} onCancel={() => setEditOpen(false)} onOk={saveUser} width={520}>
          <div style={{ marginBottom: 16 }}>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>角色</div>
            <Select value={editingUser?.role || 'user'} onChange={v => setEditingUser(prev => ({ ...prev, role: v, permissions: ROLE_DEFAULTS[v] }))} style={{ width: '100%' }}
              options={[{ value: 'admin', label: '管理员 (全部权限)' }, { value: 'user', label: '普通用户 (受控权限)' }]} />
          </div>
          <Divider plain><CloudUploadOutlined /> 上传限制</Divider>
          <div style={{ marginBottom: 16 }}>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>每日上传上限</div>
            <InputNumber min={0} max={999} value={editingUser?.daily_upload_limit ?? 0}
              onChange={v => setEditingUser(prev => ({ ...prev, daily_upload_limit: v || 0 }))}
              style={{ width: '100%' }} placeholder="0 表示不限制" />
            <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>0 = 不限制，超过后阻止上传并提示</div>
          </div>
          <Divider plain>详细权限</Divider>
          {editingUser && (
            <PermissionsEditor value={editingUser.permissions}
              onChange={v => setEditingUser(prev => ({ ...prev, permissions: v }))} />
          )}
        </Modal>
      )}

      <Modal title="邀请码管理" open={inviteOpen} onCancel={() => setInviteOpen(false)} footer={null} width={500}>
        <div style={{ marginBottom: 16 }}>
          <Button type="primary" icon={<KeyOutlined />} onClick={generateCode} loading={genLoading}>生成邀请码</Button>
          <span style={{ marginLeft: 12, fontSize: 13, color: '#999' }}>每次生成一个唯一的 8 位邀请码</span>
        </div>
        <Divider plain>未使用的邀请码 ({unusedCodes.length})</Divider>
        {unusedCodes.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#ccc', padding: 24 }}>暂无可用邀请码</div>
        ) : (
          <List size="small" dataSource={unusedCodes}
            renderItem={item => (
              <List.Item>
                <span style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: 600, letterSpacing: 2 }}>{item.code}</span>
                <span style={{ fontSize: 12, color: '#999' }}>{item.created_at}</span>
              </List.Item>
            )} />
        )}
      </Modal>
    </div>
  );
}
