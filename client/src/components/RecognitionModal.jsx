import { useState, useEffect } from 'react';
import { Modal, Button, Input, Select, Space, Tag, Image, Badge } from 'antd';
import { ScanOutlined, ImportOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons';
import api from '../services/api';

const CATEGORIES = [
  { key: 'equipment', label: '装备' },
  { key: 'unique', label: '暗金装备' },
  { key: 'rune', label: '神符' },
  { key: 'aspect', label: '封印/威能' },
  { key: 'other', label: '其他' },
];

export default function RecognitionModal({ open, onCancel, images, onImported }) {
  const [results, setResults] = useState([]);
  const [current, setCurrent] = useState(0);
  const [loading, setLoading] = useState(false);
  const [fields, setFields] = useState({});

  useEffect(() => {
    if (open && images.length > 0) {
      setResults(images.map(img => ({ image: img, category: 'equipment', status: 'pending', name: '', properties: {} })));
      setCurrent(0);
      api.get('/items/fields').then(res => setFields(res.data)).catch(() => {});
    }
  }, [open, images]);

  const handleRecognize = async () => {
    const pending = results.filter(r => r.status === 'pending');
    if (pending.length === 0) return;
    setLoading(true);
    try {
      const { data: res } = await api.post('/ocr/recognize', { images: pending.map(r => r.image) });
      setResults(prev => prev.map(r => {
        const match = res.results.find(m => m.image === r.image);
        return match ? { ...r, category: match.category, status: 'done', name: match.name, properties: match.properties } : r;
      }));
    } catch (e) { /* ignore */ }
    setLoading(false);
  };

  const batchConfirm = () => setResults(prev => prev.map(r => r.status === 'pending' ? { ...r, status: 'done' } : r));

  const handleImport = async () => {
    const toImport = results.filter(r => r.status === 'done');
    if (toImport.length === 0) return;
    setLoading(true);
    try {
      await api.post('/items/batch', { items: toImport.map(r => ({ name: r.name, category: r.category, image: r.image, properties: r.properties })) });
      onImported(toImport.length);
      onCancel();
    } catch (e) { /* ignore */ }
    setLoading(false);
  };

  const currentItem = results[current] || {};
  const itemFields = (fields[currentItem.category] || fields.equipment || []);
  const doneCount = results.filter(r => r.status === 'done').length;

  return (
    <Modal title={`识别结果确认 (${current + 1}/${results.length})`} open={open} onCancel={onCancel} width={900}
      footer={[
        <Button key="recognize" icon={<ScanOutlined />} onClick={handleRecognize} loading={loading}
          disabled={results.filter(r => r.status === 'pending').length === 0}>开始识别</Button>,
        <Button key="batchConfirm" onClick={batchConfirm}>批量确认</Button>,
        <Button key="import" type="primary" icon={<ImportOutlined />} onClick={handleImport}
          loading={loading} disabled={doneCount === 0}>确认入库 ({doneCount})</Button>,
      ]}>
      <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16, minHeight: 360 }}>
        <div>
          <div style={{ borderRadius: 8, overflow: 'hidden', border: '1px solid #f0f0f0', height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#1a1a2e' }}>
            {currentItem.image ? <Image src={currentItem.image} style={{ maxWidth: '100%', maxHeight: '100%' }} preview={false} /> : <span style={{ fontSize: 48 }}>⚔</span>}
          </div>
          <div style={{ display: 'flex', gap: 4, marginTop: 8, overflowX: 'auto' }}>
            {results.map((r, i) => (
              <Badge dot={r.status === 'done'} color="green" offset={[-2, 2]} key={i}>
                <div onClick={() => setCurrent(i)} style={{ width: 40, height: 40, borderRadius: 4, overflow: 'hidden', cursor: 'pointer', border: i === current ? '2px solid #1677ff' : '1px solid #e8e8e8', opacity: r.status === 'rejected' ? 0.4 : 1, flexShrink: 0 }}>
                  <img src={r.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
              </Badge>
            ))}
          </div>
          <Space style={{ marginTop: 8 }}>
            <Tag color={currentItem.status === 'done' ? 'green' : currentItem.status === 'rejected' ? 'red' : 'orange'}>
              {currentItem.status === 'done' ? '已确认' : currentItem.status === 'rejected' ? '已驳回' : '待确认'}
            </Tag>
            品类:
            <Select size="small" value={currentItem.category || 'equipment'}
              onChange={v => setResults(prev => prev.map((r, i) => i === current ? { ...r, category: v } : r))} style={{ width: 100 }}>
              {CATEGORIES.map(c => <Select.Option key={c.key} value={c.key}>{c.label}</Select.Option>)}
            </Select>
          </Space>
        </div>
        <div style={{ maxHeight: 360, overflowY: 'auto' }}>
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>物品名称</div>
            <Input value={currentItem.name || ''}
              onChange={e => setResults(prev => prev.map((r, i) => i === current ? { ...r, name: e.target.value } : r))} />
          </div>
          {itemFields.map(f => (
            <div key={f.key} style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>{f.label}</div>
              {f.type === 'select' ? (
                <Select value={currentItem.properties?.[f.key] || ''}
                  onChange={v => setResults(prev => prev.map((r, i) => i === current ? { ...r, properties: { ...r.properties, [f.key]: v } } : r))}
                  style={{ width: '100%' }} allowClear options={(f.options || []).map(o => ({ value: o, label: o }))} />
              ) : (
                <Input type={f.type === 'number' ? 'number' : 'text'}
                  value={currentItem.properties?.[f.key] ?? ''}
                  onChange={e => setResults(prev => prev.map((r, i) => i === current ? { ...r, properties: { ...r.properties, [f.key]: e.target.value } } : r))} />
              )}
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, borderTop: '1px solid #f0f0f0', paddingTop: 12 }}>
        <Space>
          <Button size="small" disabled={current === 0} onClick={() => setCurrent(i => i - 1)}>上一张</Button>
          <Button size="small" disabled={current >= results.length - 1} onClick={() => setCurrent(i => i + 1)}>下一张</Button>
        </Space>
        <Space>
          <Button size="small" danger icon={<CloseOutlined />}
            onClick={() => setResults(prev => prev.map((r, i) => i === current ? { ...r, status: 'rejected' } : r))}>驳回</Button>
          <Button size="small" type="primary" icon={<CheckOutlined />}
            onClick={() => setResults(prev => prev.map((r, i) => i === current ? { ...r, status: 'done' } : r))}
            disabled={currentItem.status === 'done'}>确认</Button>
        </Space>
      </div>
    </Modal>
  );
}
