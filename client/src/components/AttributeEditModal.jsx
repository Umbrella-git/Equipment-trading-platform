import { useState, useMemo } from 'react';
import { Modal, Input, Button, App } from 'antd';
import { SearchOutlined, LeftOutlined, RightOutlined, PlusOutlined } from '@ant-design/icons';
import ATTR_LIST from '../data/attributes.json';

// Split attr name from value suffix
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
  if (ci >= 0 && ci <= 2) name = name.slice(ci + 1);
  return { name, val };
}

// Extract just the base attribute name (strip * prefix and value suffix)
function baseName(attr) {
  const s = attr.startsWith('*') ? attr.slice(1) : attr;
  return splitAttr(s).name;
}

export default function AttributeEditModal({ open, onCancel, onConfirm, existingAttrs }) {
  const { message } = App.useApp();
  const [step, setStep] = useState(0);
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState([]);
  const [values, setValues] = useState({});

  // Parse existing attrs on open
  const existingNames = useMemo(() => {
    return (existingAttrs || []).map(a => baseName(a));
  }, [existingAttrs]);

  // Filter attribute list
  const filtered = useMemo(() => {
    if (!keyword) return ATTR_LIST;
    const kw = keyword.toLowerCase();
    return ATTR_LIST.filter(a => a.toLowerCase().includes(kw));
  }, [keyword]);

  // Group attributes by prefix (first char or prefix before :)
  const grouped = useMemo(() => {
    const groups = {};
    for (const a of filtered) {
      const prefix = a.includes(':') ? a.split(':')[0] : a.charAt(0);
      if (!groups[prefix]) groups[prefix] = [];
      groups[prefix].push(a);
    }
    return groups;
  }, [filtered]);

  const handleOpen = () => {
    const initial = (existingAttrs || []).map(a => {
      const bn = baseName(a);
      const { val } = splitAttr(a.startsWith('*') ? a.slice(1) : a);
      return { name: bn, value: val };
    });
    setSelected(initial.map(i => i.name));
    const vals = {};
    initial.forEach(i => { vals[i.name] = i.value; });
    setValues(vals);
    setStep(0);
    setKeyword('');
  };

  const toggleSelect = (attr) => {
    setSelected(prev => {
      if (prev.includes(attr)) return prev.filter(a => a !== attr);
      return [...prev, attr];
    });
    if (!values[attr]) {
      setValues(prev => ({ ...prev, [attr]: '' }));
    }
  };

  const goStep2 = () => {
    if (selected.length === 0) { message.warning('请至少选择一个属性'); return; }
    setStep(1);
  };

  const handleConfirm = () => {
    const result = selected.map(name => {
      const v = values[name];
      return v ? `${v} ${name}` : name;
    });
    onConfirm(result);
    setStep(0);
    setSelected([]);
    setValues({});
  };

  const handleCancel = () => {
    setStep(0);
    setSelected([]);
    setValues({});
    onCancel();
  };

  return (
    <Modal
      title={step === 0 ? '选择属性' : '设置数值'}
      open={open}
      onCancel={handleCancel}
      afterOpenChange={v => { if (v) handleOpen(); }}
      width={800}
      footer={
        step === 0 ? [
          <Button key="cancel" onClick={handleCancel}>取消</Button>,
          <Button key="next" type="primary" icon={<RightOutlined />} onClick={goStep2}
            disabled={selected.length === 0}>下一步 ({selected.length})</Button>,
        ] : [
          <Button key="back" icon={<LeftOutlined />} onClick={() => setStep(0)}>返回选择</Button>,
          <Button key="cancel" onClick={handleCancel}>取消</Button>,
          <Button key="confirm" type="primary" icon={<PlusOutlined />} onClick={handleConfirm}>确认添加</Button>,
        ]
      }
      styles={{ body: { maxHeight: '70vh', overflowY: 'auto' } }}
    >
      {step === 0 ? (
        <>
          <Input prefix={<SearchOutlined />} placeholder="搜索属性名称..." value={keyword}
            onChange={e => setKeyword(e.target.value)} allowClear style={{ marginBottom: 16 }} />
          <div style={{ fontSize: 13, color: '#666', marginBottom: 8 }}>
            已选 {selected.length} 个属性（点击气泡选择/取消）
          </div>
          <div style={{ maxHeight: 420, overflowY: 'auto' }}>
            {Object.entries(grouped).map(([prefix, attrs]) => (
              <div key={prefix} style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#999', marginBottom: 4, paddingLeft: 2 }}>
                  {prefix} <span style={{ fontWeight: 400, fontSize: 11 }}>({attrs.length})</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {attrs.map(a => {
                    const isSel = selected.includes(a);
                    const isExisting = existingNames.includes(a);
                    return (
                      <span key={a} onClick={() => toggleSelect(a)} style={{
                        display: 'inline-block', fontSize: 12, lineHeight: '20px', padding: '1px 8px', borderRadius: 3,
                        cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: isSel ? 600 : 400,
                        background: isSel ? '#e6f4ff' : isExisting ? '#f6ffed' : '#fafafa',
                        color: isSel ? '#1677ff' : isExisting ? '#389e0d' : '#666',
                        border: `1px solid ${isSel ? '#91caff' : isExisting ? '#b7eb8f' : '#e8e8e8'}`,
                        transition: 'all 0.15s',
                      }}>{a}</span>
                    );
                  })}
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <div style={{ textAlign: 'center', color: '#ccc', padding: 40 }}>无匹配属性</div>
            )}
          </div>
        </>
      ) : (
        <div>
          <div style={{ fontSize: 13, color: '#666', marginBottom: 12 }}>
            为选中的 {selected.length} 个属性设置数值（留空则不显示数值）
          </div>
          <div style={{ maxHeight: 420, overflowY: 'auto' }}>
            {selected.map(attr => (
              <div key={attr} style={{
                display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8,
                padding: '6px 12px', borderRadius: 6, background: '#fafafa', border: '1px solid #f0f0f0',
              }}>
                <span style={{ flex: 1, fontSize: 13, fontWeight: 500 }}>{attr}</span>
                <Input size="small" style={{ width: 140 }} placeholder="如 +3062, 15%"
                  value={values[attr] || ''}
                  onChange={e => setValues(prev => ({ ...prev, [attr]: e.target.value }))} />
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
