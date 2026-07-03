import { useState, useEffect } from 'react';
import { Modal, Button, Input, Select, Space, Tag, Image, Badge, Divider, App } from 'antd';
import { ScanOutlined, ImportOutlined, CheckOutlined, CloseOutlined, PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import api from '../services/api';
import ATTR_LIST from '../data/attributes.json';
import RUNE_SET_LIST from '../data/runeSets.json';

// Match leading value: [+6-8]%, [80-120]%, +5,500, ×30%, 15%, etc.
const VAL_RE = /^(\[?[+×]?\d[\d,.]*(?:\s*[-~]\s*[+×]?\d[\d,.]*)?\]?\s*%?(?:\[[xX]\])?(?:\[[+\d.\-,]+\s*[-~]\s*[+\d.\-,]+\]%?(?:\[[xX]\])?)?)\s+/;

function splitAttr(attr) {
  const clean = attr.startsWith('*') ? attr.slice(1) : attr;
  const m = clean.match(VAL_RE);
  let name, val;
  if (m) {
    val = m[1].trim();
    name = clean.slice(m[0].length).trim();
  } else {
    val = '';
    name = clean;
  }
  const ci = name.search(/[:：]/);
  // Only strip short/noise prefixes (≤2 chars). Keep game prefixes like 幸运一击：
  if (ci >= 0 && ci <= 2) name = name.slice(ci + 1);
  return { name, val };
}

const CATEGORIES = [
  { key: 'equipment', label: '装备' },
  { key: 'rune', label: '神符' },
  { key: 'seal', label: '封印' },
  { key: 'other', label: '其他' },
];

const EQUIP_TYPES = ['','匕首','长柄武器','弓','斧','双手钉锤','双手剑','传奇剑','镰刀','魔杖','剑刃戟','长杖','杖','双手斧','聚能器','弩','钉锤','双手镰刀','图腾','盾','戒指','胸甲','头盔','护符','靴子','裤子','手套','连枷'];

export default function RecognitionModal({ open, onCancel, images, onImported }) {
  const { message } = App.useApp();
  const [results, setResults] = useState([]);
  const [current, setCurrent] = useState(0);
  const [loading, setLoading] = useState(false);
  const [attrList, setAttrList] = useState([]);
  const [runeSetList, setRuneSetList] = useState([]);
  const [editIdx, setEditIdx] = useState(null); // index being edited, or 'add' for new
  const [editVal, setEditVal] = useState('');
  const [editName, setEditName] = useState('');

  useEffect(() => {
    if (open && images.length > 0) {
      setResults(images.map(img => ({ image: img, category: 'other', status: 'pending', name: '', properties: {} })));
      setCurrent(0);
      setEditIdx(null);
      setAttrList(ATTR_LIST);
      setRuneSetList(RUNE_SET_LIST);
    }
  }, [open, images]);

  const handleRecognize = async () => {
    const pending = results.filter(r => r.status === 'pending');
    if (pending.length === 0) return;
    setLoading(true);
    try {
      const { data: res } = await api.post('/ocr/recognize', { images: pending.map(r => r.image) }, { timeout: 60000 });
      setResults(prev => prev.map(r => {
        const match = res.results.find(m => m.image === r.image);
        if (!match) return r;
        const props = match.properties || {};
        return {
          ...r,
          category: match.category,
          status: 'done',
          name: match.name,
          properties: {
            matchedAttrs: props.matchedAttrs || [],
            equipType: props.equipType || '',
            runeSet: props.runeSet || '',
            sealSlots: props.sealSlots || '5孔',
            hasRuneSocket: props.hasRuneSocket || '无',
            setBonus: props.setBonus || '',
          },
        };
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
      await api.post('/items/batch', { items: toImport.map(r => ({ name: r.name, category: r.category, image: r.image, properties: r.properties })) }, { timeout: 120000 });
      onImported(toImport.length);
      onCancel();
    } catch (e) {
      const errData = e.response?.data;
      if (errData?.code === 'UPLOAD_LIMIT') {
        message.error(errData.message);
      } else {
        message.error('入库失败，请重试');
      }
    }
    setLoading(false);
  };

  const updateProp = (key, value) => {
    setResults(prev => prev.map((r, i) => i === current ? { ...r, properties: { ...r.properties, [key]: value } } : r));
  };

  const currentItem = results[current] || {};
  const doneCount = results.filter(r => r.status === 'done').length;
  const props = currentItem.properties || {};
  const matchedAttrs = props.matchedAttrs || [];
  const cat = currentItem.category || 'other';

  const matchedNames = matchedAttrs.map(a => {
    const clean = a.startsWith('*') ? a.slice(1) : a;
    return splitAttr(clean).name;
  });
  const remainingAttrs = attrList.filter(a => !matchedNames.includes(a));

  // When switching images, close any open editor
  useEffect(() => { setEditIdx(null); }, [current]);

  const startEdit = (idx, attr) => {
    const clean = attr.startsWith('*') ? attr.slice(1) : attr;
    const { name, val } = splitAttr(clean);
    setEditIdx(idx);
    setEditVal(val);
    setEditName(name);
  };

  const startAdd = () => {
    setEditIdx('add');
    setEditVal('');
    setEditName('');
  };

  const confirmEdit = () => {
    if (!editName) { setEditIdx(null); return; }
    let result = editVal ? `${editVal} ${editName}` : editName;
    if (editIdx === 'add') {
      if (!matchedAttrs.includes(result)) {
        updateProp('matchedAttrs', [...matchedAttrs, result]);
      }
    } else {
      const attrs = [...matchedAttrs];
      const oldAttr = attrs[editIdx];
      if (oldAttr && oldAttr.startsWith('*')) result = '*' + result;
      if (typeof editIdx === 'number' && editIdx >= 0 && editIdx < attrs.length) {
        if (result !== attrs[editIdx] && attrs.includes(result)) {
          attrs.splice(editIdx, 1);
        } else {
          attrs[editIdx] = result;
        }
      }
      updateProp('matchedAttrs', attrs);
    }
    setEditIdx(null);
  };

  const removeAttr = (attr) => {
    updateProp('matchedAttrs', matchedAttrs.filter(a => a !== attr));
    setEditIdx(null);
  };

  return (
    <Modal title={`识别结果确认 (${current + 1}/${results.length})`} open={open} onCancel={onCancel} width={900}
      footer={[
        <Button key="recognize" icon={<ScanOutlined />} onClick={handleRecognize} loading={loading}
          disabled={results.filter(r => r.status === 'pending').length === 0}>开始识别</Button>,
        <Button key="batchConfirm" onClick={batchConfirm}>批量确认</Button>,
        <Button key="import" type="primary" icon={<ImportOutlined />} onClick={handleImport}
          loading={loading} disabled={doneCount === 0}>确认入库 ({doneCount})</Button>,
      ]}>
      <div className="recog-grid" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16, minHeight: 360 }}>
        <div>
          <div className="recog-image-area" style={{ borderRadius: 8, overflow: 'hidden', border: '1px solid #f0f0f0', height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#1a1a2e' }}>
            {currentItem.image ? <Image src={currentItem.image} style={{ maxWidth: '100%', maxHeight: '100%', cursor: 'pointer' }} preview={{ mask: '点击放大' }} /> : <span style={{ fontSize: 48 }}>⚔</span>}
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
            <Select size="small" value={cat}
              onChange={v => setResults(prev => prev.map((r, i) => i === current ? { ...r, category: v } : r))} style={{ width: 100 }}>
              {CATEGORIES.map(c => <Select.Option key={c.key} value={c.key}>{c.label}</Select.Option>)}
            </Select>
          </Space>
        </div>

        <div style={{ maxHeight: 380, overflowY: 'auto' }}>
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>物品名称</div>
            <Input value={currentItem.name || ''}
              onChange={e => setResults(prev => prev.map((r, i) => i === current ? { ...r, name: e.target.value } : r))} />
          </div>

          {cat === 'equipment' && (
            <>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>类型</div>
                <Select value={props.equipType || ''} onChange={v => updateProp('equipType', v)}
                  style={{ width: '100%' }} showSearch allowClear
                  options={EQUIP_TYPES.filter(Boolean).map(t => ({ value: t, label: t }))} />
              </div>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>品质</div>
                <Select value={props.quality || ''} onChange={v => updateProp('quality', v)}
                  style={{ width: '100%' }}
                  options={['','普通','魔法','稀有','传奇','暗金'].map(q => ({ value: q, label: q || '-' }))} />
              </div>
            </>
          )}

          {cat === 'rune' && matchedAttrs.length < 3 && (
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>套装神符</div>
              <Select value={props.runeSet || ''} onChange={v => updateProp('runeSet', v)}
                style={{ width: '100%' }} showSearch allowClear
                options={runeSetList.map(s => ({ value: s, label: s }))} />
            </div>
          )}

          {cat === 'seal' && (
            <>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>槽位</div>
                <Tag color="blue" style={{ fontSize: 14, padding: '2px 12px' }}>{props.sealSlots || '5孔'}</Tag>
              </div>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>套装属性</div>
                <Input value={props.setBonus || ''} onChange={e => updateProp('setBonus', e.target.value)}
                  style={{ color: '#1a5319', background: '#e8f5e9', border: '1px solid #a5d6a7', borderRadius: 4 }}
                  placeholder="绿色文字（可手动输入）" />
              </div>
            </>
          )}

          {cat !== 'other' && (
            <>
              <Divider style={{ margin: '12px 0' }} />

              <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>属性 ({matchedAttrs.length})</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 4, minHeight: 32, padding: 8, border: '1px solid #f0f0f0', borderRadius: 6, maxHeight: 220, overflowY: 'auto' }}>
                {matchedAttrs.length === 0 && editIdx !== 'add' && <span style={{ color: '#ccc', fontSize: 12 }}>暂无匹配属性</span>}
                {matchedAttrs.map((attr, idx) => {
                  const isStar = attr.startsWith('*');
                  const clean = isStar ? attr.slice(1) : attr;
                  const { name, val } = splitAttr(clean);
                  if (editIdx === idx) {
                    const otherNames = matchedAttrs.filter((_, i) => i !== idx).map(a => {
                      const clean = a.startsWith('*') ? a.slice(1) : a;
                      return splitAttr(clean).name;
                    });
                    const nameOpts = attrList.filter(a => a === editName || !otherNames.includes(a));
                    return (
                      <div key={attr} style={{ display: 'flex', gap: 4, width: '100%' }}>
                        <Input size="small" style={{ width: 140, flexShrink: 0 }} placeholder="如 +3062, 15%"
                          value={editVal} autoFocus
                          onChange={e => setEditVal(e.target.value)}
                          onPressEnter={confirmEdit} />
                        <Select showSearch value={editName}
                          style={{ flex: 1 }}
                          filterOption={(input, option) => option.label.toLowerCase().includes(input.toLowerCase())}
                          onChange={v => setEditName(v)}
                          onPressEnter={confirmEdit}
                          options={nameOpts.map(a => ({ value: a, label: a }))} />
                        <Button size="small" type="primary" icon={<CheckOutlined />} onClick={confirmEdit} />
                      </div>
                    );
                  }
                  return (
                    <div key={attr} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{
                        flex: 1, fontSize: 12, lineHeight: '20px', padding: '2px 8px', borderRadius: 3,
                        background: isStar ? '#fff3e0' : '#e8f5e9',
                        color: isStar ? '#ad4e00' : '#1a5319',
                        border: `1px solid ${isStar ? '#ffcc80' : '#a5d6a7'}`,
                        cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: 400,
                      }} onClick={() => startEdit(idx, attr)}>
                        {val && <span style={{ fontWeight: 800, fontSize: 13, color: '#cf1322', marginRight: 3 }}>{val}</span>}
                        <span style={{ fontWeight: 500 }}>{name}</span>
                      </span>
                      <Button size="small" type="text" icon={<EditOutlined />} style={{ color: '#999', fontSize: 11 }} onClick={() => startEdit(idx, attr)} />
                      <Button size="small" type="text" danger icon={<DeleteOutlined />} style={{ fontSize: 11 }} onClick={() => removeAttr(attr)} />
                    </div>
                  );
                })}
                {editIdx === 'add' && (
                  <div style={{ display: 'flex', gap: 4, width: '100%' }}>
                    <Input size="small" style={{ width: 140, flexShrink: 0 }} placeholder="如 +3062, 15%"
                      value={editVal} autoFocus
                      onChange={e => setEditVal(e.target.value)}
                      onPressEnter={confirmEdit} />
                    <Select showSearch value={editName || null}
                      style={{ flex: 1 }} placeholder="搜索并选择属性..."
                      filterOption={(input, option) => option.label.toLowerCase().includes(input.toLowerCase())}
                      onChange={v => setEditName(v)}
                      onPressEnter={confirmEdit}
                      options={remainingAttrs.map(a => ({ value: a, label: a }))} />
                    <Button size="small" type="primary" icon={<CheckOutlined />} onClick={confirmEdit} />
                  </div>
                )}
              </div>
              {editIdx !== 'add' && (
                <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={startAdd}
                  style={{ fontSize: 12, width: '100%' }}>添加属性</Button>
              )}
            </>
          )}

          <Divider style={{ margin: '12px 0' }} />
          <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>备注</div>
          <Input.TextArea
            value={props.note || ''}
            onChange={e => updateProp('note', e.target.value)}
            rows={3}
            placeholder="备注信息（可编辑）"
          />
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
