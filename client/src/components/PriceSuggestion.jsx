import { useState, useEffect } from 'react';
import { Spin, Image, Tag } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import api from '../services/api';

const METHOD_LABELS = {
  'hedonic': '词缀分解模型',
  'named-unique': '同名暗金匹配',
  'degraded-median': '中位数参考（数据不足）',
};

export default function PriceSuggestion({ itemId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    api.get(`/items/${itemId}/price-suggest`).then(res => setData(res.data)).catch(() => setData(null)).finally(() => setLoading(false));
  }, [itemId]);

  if (loading) return <div style={{ minWidth: 200, textAlign: 'center', padding: 16 }}><Spin size="small" /></div>;
  if (!data || !data.sufficient) {
    return (
      <div style={{ minWidth: 200 }}>
        <InfoCircleOutlined style={{ color: '#faad14', marginRight: 4 }} />
        <span style={{ color: '#999', fontSize: 13 }}>{data?.message || '加载失败'}</span>
      </div>
    );
  }

  return (
    <div style={{ minWidth: 280, maxWidth: 380 }}>
      <div style={{ marginBottom: 4, display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 22, fontWeight: 700, color: '#ff4d4f' }}>{data.suggested.toLocaleString()}</span>
        <Tag style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>{METHOD_LABELS[data.method] || data.method}</Tag>
      </div>
      <div style={{ fontSize: 12, color: '#999', marginBottom: 4 }}>
        {data.equipType && <span>「{data.equipType}」</span>}
        底价 {data.basePrice?.toLocaleString() || '-'} · 区间 {data.range[0].toLocaleString()} ~ {data.range[1].toLocaleString()} · {data.count}条
      </div>
      {data.note && <div style={{ fontSize: 12, color: '#faad14', marginBottom: 4 }}>{data.note}</div>}

      {data.affixDetails && data.affixDetails.length > 0 && (
        <div style={{ borderTop: '1px solid #f0f0f0', paddingTop: 8, marginTop: 8 }}>
          <div style={{ fontSize: 12, color: '#999', marginBottom: 6 }}>词缀价值分解</div>
          {data.affixDetails.map((d, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <span style={{ flex: 1, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.affix}</span>
              <Tag color={d.impact > 0 ? 'green' : d.impact < 0 ? 'red' : 'default'} style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', margin: 0 }}>
                {d.impact > 0 ? '+' : ''}{d.impact}%
              </Tag>
            </div>
          ))}
        </div>
      )}

      <div style={{ borderTop: '1px solid #f0f0f0', paddingTop: 8, marginTop: 8 }}>
        <div style={{ fontSize: 12, color: '#999', marginBottom: 6 }}>最近参考</div>
        {data.samples.map(s => (
          <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            {s.image ? <Image src={s.image} width={32} height={32} style={{ objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} preview={{ mask: null }} /> : <div style={{ width: 32, height: 32, borderRadius: 4, background: '#f5f5f5', flexShrink: 0 }} />}
            <span style={{ flex: 1, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#ff4d4f', whiteSpace: 'nowrap' }}>{s.price.toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
