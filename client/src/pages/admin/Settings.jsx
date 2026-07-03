import { useState, useEffect } from 'react';
import { Form, Select, Input, Button, Card, App, Divider, Table, Space, Popconfirm, InputNumber, Modal, Tabs, Tag, Descriptions } from 'antd';
import { ApiOutlined, KeyOutlined, LinkOutlined, ThunderboltOutlined, SaveOutlined, WechatOutlined, ScanOutlined, PlusOutlined, DeleteOutlined, SafetyCertificateOutlined, DesktopOutlined, ClockCircleOutlined } from '@ant-design/icons';
import api from '../../services/api';
import { useAuth } from '../../store/AuthContext';
import ATTR_LIST from '../../data/attributes.json';

const CATEGORIES = [
  { key: 'equipment', label: '装备' },
  { key: 'rune', label: '神符' },
  { key: 'seal', label: '封印' },
  { key: 'other', label: '其他' },
];

const EQUIP_SLOTS = ['头盔','胸甲','手套','裤子','靴子','戒指','护符',
  '匕首','长柄武器','弓','斧','双手钉锤','双手剑','传奇剑','镰刀','魔杖',
  '剑刃戟','长杖','杖','双手斧','聚能器','弩','钉锤','双手镰刀','图腾','盾','连枷'];

const OTHER_SLOTS = ['default'];

export default function Settings() {
  const { message } = App.useApp();
  const { user } = useAuth();
  const isOwner = !!user?.is_owner;
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [attrs, setAttrs] = useState(ATTR_LIST);
  const [attrLoading, setAttrLoading] = useState(false);
  const [config, setConfig] = useState({ equipment:{}, rune:{}, seal:{}, other:{} });
  const [catTab, setCatTab] = useState('equipment');

  const [addOpen, setAddOpen] = useState(false);
  const [selSlot, setSelSlot] = useState(null);
  const [selAttrs, setSelAttrs] = useState([]);
  const [attrVals, setAttrVals] = useState({});
  const [slotFilter, setSlotFilter] = useState(null);
  const [attrFilter, setAttrFilter] = useState('');
  const [editingKey, setEditingKey] = useState(null);
  const [editVal, setEditVal] = useState(null);
  const [license, setLicense] = useState(null);

  useEffect(() => {
    api.get('/settings').then(res => form.setFieldsValue(res.data)).catch(() => {});
    loadConfig();
    api.get('/license/status').then(res => setLicense(res.data)).catch(() => {});
  }, [form]);

  const loadConfig = async () => {
    setAttrLoading(true);
    try {
      const { data } = await api.get('/ocr/attribute-config');
      setConfig(data.config || {});
    } catch (e) {
      message.error('加载属性配置失败，请刷新页面重试');
    }
    setAttrLoading(false);
  };

  const catConfig = config[catTab] || {};
  const slots = catTab === 'equipment' ? EQUIP_SLOTS : OTHER_SLOTS;

  const rows = [];
  for (const [slot, slotConfig] of Object.entries(catConfig)) {
    if (typeof slotConfig !== 'object') continue;
    if (slotFilter && slot !== slotFilter) continue;
    for (const [attr, threshold] of Object.entries(slotConfig)) {
      if (attrFilter && !attr.includes(attrFilter)) continue;
      rows.push({ key: `${slot}::${attr}`, attr, slot, threshold });
    }
  }

  const save = async (values) => {
    setLoading(true);
    try { await api.put('/settings', values); message.success('配置已保存'); }
    catch (e) { message.error('保存失败'); }
    setLoading(false);
  };

  const saveSlotThresholds = async (slot, thresholds) => {
    try {
      await api.put('/ocr/attribute-config', { category: catTab, slot, thresholds });
      message.success(`「${slot}」阈值已保存`);
      loadConfig();
    } catch (e) { message.error('保存失败'); }
  };

  const deleteRow = async (slot, attr) => {
    try {
      await api.delete(`/ocr/attribute-config/${catTab}/${encodeURIComponent(slot)}/${encodeURIComponent(attr)}`);
      loadConfig();
    } catch (e) { message.error('删除失败'); }
  };

  const openAdd = () => {
    setSelSlot(catTab === 'equipment' ? null : 'default');
    setSelAttrs([]);
    setAttrVals({});
    setAddOpen(true);
  };

  const confirmAdd = async () => {
    if (!selSlot || selAttrs.length === 0) return;
    const thresholds = {};
    for (const a of selAttrs) {
      const v = attrVals[a];
      if (v > 0) thresholds[a] = v;
    }
    if (Object.keys(thresholds).length === 0) {
      message.warning('至少为一个属性设置大于0的阈值');
      return;
    }
    await saveSlotThresholds(selSlot, thresholds);
    setAddOpen(false);
  };

  const startEdit = (key, val) => { setEditingKey(key); setEditVal(val || null); };

  const saveEdit = async (slot, attr) => {
    const v = editVal || 0;
    try {
      await api.put('/ocr/attribute-config', { category: catTab, slot, thresholds: { [attr]: v } });
      setEditingKey(null);
      loadConfig();
    } catch (e) { message.error('保存失败'); }
  };

  const cols = [
    { title: '属性名称', dataIndex: 'attr', key: 'attr', width: 280, sorter: (a, b) => a.attr.localeCompare(b.attr, 'zh') },
    {
      title: '部位', dataIndex: 'slot', key: 'slot', width: 130,
      sorter: (a, b) => a.slot.localeCompare(b.slot, 'zh'),
    },
    {
      title: '太古阈值', dataIndex: 'threshold', key: 'threshold', width: 150,
      render: (v, r) => {
        if (editingKey === r.key) {
          return (
            <InputNumber size="small" min={0} value={editVal} autoFocus style={{ width: 100 }}
              onChange={setEditVal}
              onPressEnter={() => saveEdit(r.slot, r.attr)}
              onBlur={() => saveEdit(r.slot, r.attr)} />
          );
        }
        return (
          <span onClick={() => startEdit(r.key, v)} style={{ fontWeight: 600, color: '#d48806', cursor: 'pointer', borderBottom: '1px dashed #d48806' }}>
            {v === 0 ? '-' : v}
          </span>
        );
      },
    },
    {
      title: '操作', key: 'ops', width: 60,
      render: (_, r) => (
        <Popconfirm title="删除此配置？" onConfirm={() => deleteRow(r.slot, r.attr)}>
          <Button size="small" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  const catTabItems = CATEGORIES.map(c => {
    const cfg = config[c.key] || {};
    const count = Object.values(cfg).reduce((s, sc) => s + (typeof sc === 'object' ? Object.keys(sc).length : 0), 0);
    return { key: c.key, label: `${c.label} (${count})` };
  });

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>系统配置</h2>

      {license && (
        <Card style={{ maxWidth: 560, marginBottom: 24 }}>
          <Descriptions column={1} size="small" title={<span><SafetyCertificateOutlined /> 许可证信息</span>} bordered>
            <Descriptions.Item label="状态">
              {license.type === 'dev' && <Tag color="purple">开发模式</Tag>}
              {license.type === 'activated' && <Tag color="green">已激活</Tag>}
              {license.type === 'expired' && <Tag color="red">已过期</Tag>}
              {license.type === 'revoked' && <Tag color="red">已吊销</Tag>}
              {license.type === 'none' && <Tag color="default">未激活</Tag>}
              {license.type === 'error' && <Tag color="orange">校验异常</Tag>}
            </Descriptions.Item>
            <Descriptions.Item label={<span><DesktopOutlined /> 机器码</span>}>
              <code style={{ fontSize: 12 }}>{license.machineId}</code>
            </Descriptions.Item>
            {license.expiresAt && (
              <Descriptions.Item label={<span><ClockCircleOutlined /> 到期时间</span>}>
                {new Date(license.expiresAt).toLocaleDateString('zh-CN')}
                {new Date(license.expiresAt) < new Date() && <Tag color="red" style={{ marginLeft: 8 }}>已过期</Tag>}
              </Descriptions.Item>
            )}
          </Descriptions>
        </Card>
      )}

      <Card style={{ maxWidth: 560, marginBottom: 24 }}>
        <Form form={form} layout="vertical" onFinish={save}>
          {isOwner && (
            <>
              <Form.Item name="ocr_provider" label="OCR 服务商" rules={[{ required: true }]}>
                <Select options={[
                  { value: 'mock', label: 'Mock 模拟' },
                  { value: 'baidu', label: '百度 OCR' },
                  { value: 'tesseract', label: 'Tesseract (自建)' },
                  { value: 'custom', label: '自定义 API' },
                ]} />
              </Form.Item>
              <Divider plain style={{ fontSize: 13, color: '#999' }}><ApiOutlined /> API 配置</Divider>
              <Form.Item name="ocr_api_url" label={<span><LinkOutlined /> API 地址</span>}>
                <Input placeholder="https://api.example.com/ocr" />
              </Form.Item>
              <Form.Item name="ocr_api_key" label={<span><KeyOutlined /> API Key</span>}>
                <Input.Password placeholder="sk-..." />
              </Form.Item>
              <Form.Item name="ocr_secret_key" label={<span><KeyOutlined /> Secret Key</span>}>
                <Input.Password placeholder="百度OCR Secret Key" />
              </Form.Item>
              <Form.Item name="ocr_mode" label={<span><ScanOutlined /> 识别模式</span>}>
                <Select options={[
                  { value: 'general_basic', label: '通用文字识别（标准版）' },
                  { value: 'accurate_basic', label: '高精度识别' },
                ]} />
              </Form.Item>
              <Form.Item name="ocr_model" label={<span><ThunderboltOutlined /> 模型</span>}>
                <Input placeholder="模型名称 (可选)" />
              </Form.Item>
            </>
          )}
          <Divider plain style={{ fontSize: 13, color: '#999' }}><WechatOutlined /> 企业微信通知</Divider>
          <Form.Item name="wechat_webhook" label={<span><LinkOutlined /> Webhook URL</span>} extra="道具变为「不入库」时自动通知">
            <Input placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..." />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={loading}>保存配置</Button>
          </Form.Item>
        </Form>
      </Card>

      <Card title={<span><ScanOutlined /> 太古属性配置</span>} extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>添加配置</Button>
      }>
        <Tabs activeKey={catTab} onChange={v => { setCatTab(v); setSlotFilter(null); setAttrFilter(''); }} items={catTabItems} />

        <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          {catTab === 'equipment' && (
            <>
              <span style={{ fontSize: 13, color: '#666', whiteSpace: 'nowrap' }}>筛选部位：</span>
              <Select allowClear placeholder="全部部位" value={slotFilter} onChange={setSlotFilter}
                style={{ width: 180 }} showSearch
                options={[{ value: '', label: '全部' }, ...EQUIP_SLOTS.map(s => ({ value: s, label: s }))]} />
            </>
          )}
          <Input allowClear placeholder="搜索属性名称..." value={attrFilter}
            onChange={e => setAttrFilter(e.target.value)} style={{ width: 200 }} />
        </div>

        <Table rowKey="key" columns={cols} dataSource={rows} loading={attrLoading}
          size="small" pagination={{ pageSize: 50, showTotal: t => `共 ${t} 条` }}
          scroll={{ y: 420 }}
          locale={{ emptyText: '暂无配置，点击"添加配置"开始' }} />
      </Card>

      <Modal title={`添加太古阈值 — ${CATEGORIES.find(c=>c.key===catTab)?.label}`} open={addOpen}
        onCancel={() => setAddOpen(false)} onOk={confirmAdd} width={640}
        okText="确认添加" okButtonProps={{ disabled: !selSlot || selAttrs.length === 0 }}>
        {catTab === 'equipment' && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>选择部位</div>
            <Select value={selSlot} onChange={v => { setSelSlot(v); setSelAttrs([]); setAttrVals({}); }}
              style={{ width: '100%' }} placeholder="选择部位..."
              showSearch
              options={slots.map(s => ({ value: s, label: s }))} />
          </div>
        )}
        {selSlot && (
          <>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>选择属性（多选搜索，共 {attrs.length} 条）</div>
              <Select mode="multiple" showSearch value={selAttrs} onChange={v => {
                setSelAttrs(v);
                const vals = {};
                v.forEach(a => { vals[a] = attrVals[a] ?? null; });
                setAttrVals(vals);
              }} style={{ width: '100%' }} placeholder="搜索属性名..."
                loading={attrs.length === 0}
                notFoundContent={
                  <div style={{ height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                    {attrs.length === 0 ? '加载属性列表中...' : '无匹配属性'}
                  </div>
                }
                filterOption={(input, option) => option.label.toLowerCase().includes(input.toLowerCase())}
                options={attrs.map(a => ({ value: a, label: a }))}
                popupMatchSelectWidth={false}
                listHeight={400} />
            </div>
            {selAttrs.length > 0 && (
              <div style={{ border: '1px solid #f0f0f0', borderRadius: 6, padding: 12, maxHeight: 300, overflowY: 'auto' }}>
                <div style={{ fontSize: 13, color: '#666', marginBottom: 8 }}>{catTab === 'equipment' ? `「${selSlot}」太古阈值` : '太古阈值'}（数值 ≥ 阈值时标记太古）</div>
                {selAttrs.map(a => (
                  <div key={a} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                    <span style={{ flex: 1, fontSize: 13 }}>{a}</span>
                    <InputNumber size="small" min={0} style={{ width: 140 }} placeholder="阈值"
                      value={attrVals[a]}
                      onChange={v => setAttrVals(prev => ({ ...prev, [a]: v }))} />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
