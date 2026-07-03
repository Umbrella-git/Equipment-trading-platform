import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Tabs, Table, Button, Space, Tag, Popconfirm, Popover, Dropdown, Tooltip, Image, App, Divider } from 'antd';
import { SafetyCertificateOutlined, RocketOutlined, DollarOutlined, UploadOutlined } from '@ant-design/icons';
import { DeleteOutlined, CheckOutlined, CloseOutlined, ClockCircleOutlined, UndoOutlined, PlusOutlined, EditOutlined, InfoCircleOutlined } from '@ant-design/icons';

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
import JSZip from 'jszip';
import api from '../../services/api';
import { useAuth } from '../../store/AuthContext';
import EditableCell from '../../components/EditableCell';
import EquipmentToolbar from '../../components/EquipmentToolbar';
import UploadModal from '../../components/UploadModal';
import RecognitionModal from '../../components/RecognitionModal';
import AttributeEditModal from '../../components/AttributeEditModal';
import PriceSuggestion from '../../components/PriceSuggestion';
import useResizableColumns from '../../hooks/useResizableColumns';

const CATEGORIES = [
  { key: '', label: '全部' },
  { key: 'equipment', label: '装备' },
  { key: 'rune', label: '神符' },
  { key: 'seal', label: '封印' },
  { key: 'other', label: '其他' },
];

const STATUS_MAP = {
  pending: { label: '待审核', color: 'orange' },
  approved: { label: '已入库', color: 'blue' },
  rejected: { label: '不入库', color: 'red' },
  listed: { label: '已上架', color: 'green' },
  auction: { label: '拍卖中', color: 'purple' },
  sold: { label: '已售出', color: 'gold' },
  settled: { label: '已结算', color: 'cyan' },
};

const TRANSITIONS = {
  pending: ['approved', 'rejected'],
  rejected: ['approved'],
  approved: ['listed', 'auction', 'rejected'],
  listed: ['approved', 'sold'],
  auction: ['approved', 'sold'],
  sold: ['settled'],
  settled: [],
};

const CATEGORY_COLUMNS = {
  '': ['image','name','category','price','source','status'],
  equipment: ['image','name','equipType','props','price','source','status'],
  rune: ['image','name','props','price','source','status'],
  seal: ['image','name','props','setBonus','price','source','status'],
  other: ['image','name','note','price','source','status'],
};

const COL_LABELS = {
  image:'图片', name:'名称', category:'品类', equipType:'类型',
  props:'属性', setBonus:'套装属性', hasRuneSocket:'+1神符插槽', note:'备注',
  price:'价格', source:'来源', stock:'库存', status:'状态',
};

const SELECT_OPTS = {
  category: CATEGORIES.filter(c => c.key !== '').map(c => ({ value: c.key, label: c.label })),
  equipType: ['','匕首','长柄武器','弓','斧','双手钉锤','双手剑','传奇剑','镰刀','魔杖','剑刃戟','长杖','杖','双手斧','聚能器','弩','钉锤','双手镰刀','图腾','盾','戒指','胸甲','头盔','护符','靴子','裤子','手套','连枷'],
  classReq: ['','不限','野蛮人','法师','游侠','德鲁伊','死灵法师'],
  quality: ['','普通','魔法','稀有','传奇','暗金'],
  runeType: ['','仪式符文','召唤符文'], rarity: ['','魔法','稀有','传奇'],
  sealQuality: ['','魔法','稀有','传奇'], hasRuneSocket: ['无','有'],
  itemType: ['','宝石','骷髅','材料','药水','钥匙','消耗品','其他'],
};

const GROUPS = {
  review: { label: '审核', icon: <SafetyCertificateOutlined />, keys: ['pending','rejected','approved'] },
  operation: { label: '运营', icon: <RocketOutlined />, keys: ['listed','auction'] },
  trade: { label: '交易', icon: <DollarOutlined />, keys: ['sold','settled'] },
};
const STATUS_GROUPS = { review: 'pending,rejected,approved', operation: 'listed,auction', trade: 'sold,settled' };

function StatusBar({ statusGroup, statusFilter, onStatusFilterChange, statusCounts, total }) {
  const activeGroups = statusGroup ? [statusGroup] : ['review','operation','trade'];
  const selArr = (statusFilter || '').split(',').filter(Boolean);

  const activeKey = (groupKeys) => {
    const selected = selArr.filter(k => groupKeys.includes(k));
    return selected.length === 1 ? selected[0] : null; // null = all
  };

  const handleTag = (groupKeys, gk) => {
    const cur = activeKey(groupKeys);
    if (cur === gk) {
      // Deselect individual → back to all for this group
      const arr = selArr.filter(k => !groupKeys.includes(k));
      arr.push(...groupKeys);
      onStatusFilterChange(arr.join(','));
    } else {
      // Select this one, replace any existing selection in this group
      const arr = selArr.filter(k => !groupKeys.includes(k));
      arr.push(gk);
      onStatusFilterChange(arr.join(','));
    }
  };

  const handleAll = (groupKeys) => {
    const arr = selArr.filter(k => !groupKeys.includes(k));
    arr.push(...groupKeys);
    onStatusFilterChange(arr.join(','));
  };

  return (
    <>
      {activeGroups.map((gk, gi) => {
        const g = GROUPS[gk];
        const cur = activeKey(g.keys);
        const allActive = cur === null;
        return (
          <span key={gk} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {gi > 0 && <span style={{ color: '#e8e8e8', margin: '0 4px', fontSize: 18 }}>|</span>}
            {!statusGroup && <span style={{ color: '#999', fontSize: 13, marginRight: 2 }}>{g.label}</span>}
            <Tag color="default"
              style={{ cursor: 'pointer', opacity: allActive ? 1 : 0.35, margin: 0 }}
              onClick={() => handleAll(g.keys)}>
              全部: {g.keys.reduce((s, k) => s + (statusCounts[k] || 0), 0)}
            </Tag>
            {g.keys.map(k => (
              <Tag key={k} color={STATUS_MAP[k].color}
                style={{ cursor: 'pointer', opacity: cur === k ? 1 : 0.35, margin: 0 }}
                onClick={() => handleTag(g.keys, k)}>
                {STATUS_MAP[k].label}: {statusCounts[k]}
              </Tag>
            ))}
          </span>
        );
      })}
      <span style={{ color: '#999', fontSize: 13, marginLeft: 'auto' }}>共 {total} 条</span>
    </>
  );
}

export default function Items() {
  const { user } = useAuth();
  const { message } = App.useApp();
  const [searchParams] = useSearchParams();
  const statusGroup = searchParams.get('statusGroup') || '';
  const trashMode = searchParams.get('trash') === '1';
  const initialStatus = trashMode ? '' : (STATUS_GROUPS[statusGroup] || '');

  const perms = (user?.role === 'admin' || user?.is_owner) ? { upload: true, view: { source: true, price: true, status: true }, edit: true, delete: true } : (user?.permissions || {});
  const canUpload = perms?.upload;
  const canEdit = perms?.edit;
  const canDelete = perms?.delete;
  const canViewPrice = perms?.view?.price;
  const canViewSource = perms?.view?.source;
  const isOwner = user?.is_owner;
  const [category, setCategory] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [data, setData] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState('approved_at');
  const [sourceFilter, setSourceFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [dateRange, setDateRange] = useState(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fields, setFields] = useState({});
  const [stats, setStats] = useState({});
  const [statusCounts, setStatusCounts] = useState({});
  const [uploadOpen, setUploadOpen] = useState(false);
  const [recogOpen, setRecogOpen] = useState(false);
  const [recogImages, setRecogImages] = useState([]);
  const [attrModalOpen, setAttrModalOpen] = useState(false);
  const [attrModalItem, setAttrModalItem] = useState(null);
  const [matchedIds, setMatchedIds] = useState(null);
  const lastClickIdx = useRef(-1);
  const dataCache = useRef({});

  const refreshStats = () => {
    api.get('/items/stats', { params: { trash: trashMode ? '1' : undefined, status: statusFilter || undefined } }).then(res => setStats(res.data)).catch(() => {});
    api.get('/items/stats', { params: { trash: trashMode ? '1' : undefined } }).then(res => {
      setStatusCounts({ pending: res.data.pending || 0, approved: res.data.approved || 0, rejected: res.data.rejected || 0, listed: res.data.listed || 0, auction: res.data.auction || 0, sold: res.data.sold || 0, settled: res.data.settled || 0 });
    }).catch(() => {});
  };
  useEffect(() => {
    if (trashMode) { setStatusFilter(''); setPage(1); return; }
    setStatusFilter(STATUS_GROUPS[statusGroup] || ''); setPage(1);
  }, [statusGroup, trashMode]);
  useEffect(() => {
    const def = { review: 'created_at', operation: 'listed_at', trade: 'sold_at' };
    setSortBy(def[statusGroup] || 'approved_at');
  }, [statusGroup]);
  useEffect(() => { refreshStats(); }, [trashMode, category, statusFilter]); // eslint-disable-line
  useEffect(() => { api.get('/items/fields').then(res => setFields(res.data)).catch(() => {}); }, []);

  const loadData = async (force = false) => {
    const cacheKey = JSON.stringify({ page, pageSize, category, keyword, statusFilter, sourceFilter, dateRange, trashMode, matchedIds, sortBy });
    if (!force && dataCache.current[cacheKey]) {
      const cached = dataCache.current[cacheKey];
      setData(cached.list);
      setTotal(cached.total);
      return;
    }
    setLoading(true);
    try {
      const { data: res } = await api.get('/items', {
        params: {
          page, pageSize, category,
          keyword: keyword || undefined,
          status: statusFilter || undefined,
          source: sourceFilter || undefined,
          dateFrom: dateRange?.[0]?.format('YYYY-MM-DD') || undefined,
          dateTo: dateRange?.[1]?.format('YYYY-MM-DD') || undefined,
          trash: trashMode ? '1' : undefined,
          ids: matchedIds?.length > 0 ? matchedIds.join(',') : undefined,
          sortBy, sortOrder: sortBy === 'id' ? 'asc' : 'desc',
        },
      });
      dataCache.current[cacheKey] = { list: res.list, total: res.total };
      setData(res.list);
      setTotal(res.total);
    } catch (e) { /* ignore */ }
    setLoading(false);
  };
  const clearCache = () => { dataCache.current = {}; };
  useEffect(() => { loadData(); }, [page, pageSize, category, keyword, statusFilter, dateRange, trashMode, matchedIds, sortBy, sourceFilter]);

  const deleteAttr = async (record, attr) => {
    const attrs = (record.properties?.matchedAttrs || []).filter(a => a !== attr);
    const updated = {
      ...record,
      properties: { ...record.properties, matchedAttrs: attrs },
    };
    try {
      await api.put(`/items/${record.id}`, updated);
      clearCache();
      setData(prev => prev.map(d => d.id === record.id ? { ...d, ...updated } : d));
    } catch (e) { message.error('删除失败'); }
  };

  const propsSummary = (record) => {
    const p = record.properties || {};
    const cat = record.category;
    const attrs = p.matchedAttrs || [];
    const parts = [];
    if (cat === 'equipment' && p.equipType) parts.push({ v: p.equipType, star: false, meta: true });
    if (cat === 'rune' && p.runeSet) parts.push({ v: p.runeSet + ' 套装', star: false, meta: true });
    if (cat === 'seal') {
      if (p.sealSlots) parts.push({ v: p.sealSlots, star: false, meta: true });
      if (p.setBonus) parts.push({ v: p.setBonus, star: false, meta: false });
    }
    for (const a of attrs) parts.push({ v: a, star: a.startsWith('*'), meta: false });
    if (parts.length === 0) {
      if (canEdit) {
        return <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={(e) => { e.stopPropagation(); setAttrModalItem(record); setAttrModalOpen(true); }}>添加属性</Button>;
      }
      return <span style={{ color: '#ccc', fontSize: 12 }}>-</span>;
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '2px 0' }}>
        {parts.map((t, i) => {
          const star = t.star;
          if (t.meta) {
            return (
              <span key={i} style={{
                display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, lineHeight: '22px', padding: '2px 8px', borderRadius: 4,
                background: '#f5f5f5', color: '#666', border: '1px solid #d9d9d9',
                maxWidth: 'fit-content', whiteSpace: 'nowrap',
              }}>{t.v}</span>
            );
          }
          const clean = star ? t.v.slice(1) : t.v;
          const { name, val } = splitAttr(clean);
          return (
            <span key={i} style={{
              display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, lineHeight: '22px', padding: '2px 8px', borderRadius: 4,
              background: star ? '#fff3e0' : '#e8f5e9',
              color: star ? '#ad4e00' : '#1a5319',
              border: `1px solid ${star ? '#ffcc80' : '#a5d6a7'}`,
              maxWidth: 'fit-content', whiteSpace: 'nowrap', fontWeight: 400,
            }}>
              {val && <span style={{ fontWeight: 800, fontSize: 13, color: '#cf1322', marginRight: 2 }}>{val}</span>}
              <span style={{ fontWeight: 500 }}>{name}</span>
              {canEdit && (
                <span onClick={(e) => { e.stopPropagation(); deleteAttr(record, t.v); }} style={{
                  cursor: 'pointer', color: '#999', fontSize: 14, fontWeight: 700, lineHeight: 1,
                  marginLeft: 1, padding: '0 2px',
                }} title="删除此属性">×</span>
              )}
            </span>
          );
        })}
        {canEdit && (
          <Button size="small" type="dashed" icon={<PlusOutlined />}
            onClick={(e) => { e.stopPropagation(); setAttrModalItem(record); setAttrModalOpen(true); }}
            style={{ fontSize: 11, height: 22, padding: '0 8px' }}>添加属性</Button>
        )}
      </div>
    );
  };

  const saveCell = async (row, col, value) => {
    let updates;
    if (['name','price','source','note','category'].includes(col)) {
      updates = { ...row, [col]: col === 'price' ? Number(value) : value };
    } else {
      updates = { ...row, properties: { ...row.properties, [col]: value } };
    }
    try {
      await api.put(`/items/${row.id}`, updates);
      clearCache();
      setData(prev => prev.map(d => d.id === row.id ? { ...d, ...updates, properties: updates.properties || d.properties } : d));
      message.success('已更新');
    } catch (e) { message.error('保存失败'); }
  };

  const changeStatus = async (row, newStatus) => {
    await api.put(`/items/${row.id}`, { ...row, status: newStatus, properties: row.properties });
    clearCache(); loadData(); refreshStats();
  };

  const batchStatus = async (status) => {
    if (selectedRowKeys.length === 0) return;
    await api.put('/items/batch-status', { ids: selectedRowKeys, status });
    setSelectedRowKeys([]);
    clearCache(); loadData(); refreshStats();
    message.success(`已将 ${selectedRowKeys.length} 条标记为${STATUS_MAP[status]?.label}`);
  };

  const deleteSelected = async () => {
    for (const id of selectedRowKeys) await api.delete(`/items/${id}`).catch(() => {});
    message.success(`已移入回收站 ${selectedRowKeys.length} 条`);
    setSelectedRowKeys([]);
    clearCache(); loadData(); refreshStats();
  };

  const restoreItem = async (id) => { await api.put(`/items/${id}/restore`); message.success('已恢复'); clearCache(); loadData(); refreshStats(); };
  const permanentDeleteItem = async (id) => { await api.delete(`/items/${id}/permanent`); message.success('已彻底删除'); clearCache(); loadData(); refreshStats(); };

  const downloadImages = async () => {
    const items = data.filter(d => selectedRowKeys.includes(d.id) && d.image);
    if (items.length === 0) { message.warning('选中项无图片可下载'); return; }
    message.loading({ content: `正在打包 ${items.length} 张图片...`, key: 'dl', duration: 0 });
    const zip = new JSZip();
    for (let i = 0; i < items.length; i++) {
      try {
        const res = await fetch(items[i].image);
        const blob = await res.blob();
        const ext = items[i].image.split('.').pop().split('?')[0] || 'jpg';
        const fname = items[i].code || items[i].name || String(items[i].id);
        zip.file(`${fname}.${ext}`, blob);
      } catch (e) { /* skip failed */ }
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.href = url; a.download = `装备图片_${ts}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    message.destroy('dl');
    message.success(`已打包下载 ${items.length} 张`);
  };

  const handleImageSearch = async (files) => {
    if (!files || files.length === 0) return;
    const fileList = Array.isArray(files) ? files : [files];
    setLoading(true);

    const uploaded = [];
    for (const file of fileList) {
      const form = new FormData(); form.append('image', file);
      try { const { data } = await api.post('/upload', form); uploaded.push(data.image); } catch (e) {}
    }
    if (uploaded.length === 0) { setLoading(false); message.error('图片上传失败'); return; }

    const { data: ocrRes } = await api.post('/ocr/recognize', { images: uploaded }, { timeout: 60000 });
    if (!ocrRes.results?.length) { setLoading(false); message.warning('OCR 未能识别任何物品'); return; }

    const foundIds = new Set();
    for (const r of ocrRes.results) {
      try {
        const codeMatch = r.text?.match(/D4-\d{6}-\d{4}/);
        if (codeMatch) {
          const { data: codeResult } = await api.get(`/items/code/${codeMatch[0]}`);
          if (codeResult.found) { foundIds.add(codeResult.item.id); continue; }
        }
        const { data: match } = await api.post('/items/search-props', { category: r.category, properties: r.properties });
        if (match.found && match.items?.length > 0) {
          for (const item of match.items) foundIds.add(item.id);
        }
      } catch (e) {}
    }

    setLoading(false);
    if (foundIds.size === 0) {
      setMatchedIds(null);
      message.info('没有找到匹配的物品记录');
    } else {
      const ids = [...foundIds];
      setMatchedIds(ids);
      setKeyword(''); setCategory(''); setPage(1);
      message.success(`找到 ${ids.length} 条匹配记录`);
    }
  };

  const buildColumns = () => {
    let cols = CATEGORY_COLUMNS[category] || [];
    if (!canViewPrice) cols = cols.filter(c => c !== 'price');
    if (!canViewSource) cols = cols.filter(c => c !== 'source');
    const tableCols = cols.map(col => ({
      title: COL_LABELS[col] || col,
      dataIndex: col,
      key: col,
      width: col === 'name' || col === 'props' ? 200
        : col === 'setBonus' ? 180 : col === 'image' ? 88 : col === 'source' ? 80
        : col === 'status' ? 110 : 90,
      ...(col === 'image' || col === 'props' || col === 'source' ? {} : {
        sorter: (a, b) => {
          const getVal = (r) => {
            if (col === 'name') return r.name || '';
            if (col === 'category') { const idx = CATEGORIES.findIndex(c => c.key === r.category); return idx < 0 ? 99 : idx; }
            if (col === 'note') return r.note || '';
            if (col === 'status') { const order = ['pending','rejected','approved','listed','auction','sold','settled']; return order.indexOf(r.status); }
            if (col === 'price') return Number(r[col]) || 0;
            return (r.properties?.[col] || '');
          };
          const va = getVal(a), vb = getVal(b);
          if (typeof va === 'number') return va - vb;
          return String(va).localeCompare(String(vb), 'zh');
        },
        sortDirections: ['descend', 'ascend'],
      }),
      render: (val, record) => {
        if (col === 'image') {
          const codeShort = record.code ? record.code.split('-').pop() : '';
          return record.image ? (
            <div onClick={e => e.stopPropagation()} title={record.code || ''} style={{ textAlign: 'center' }}>
              <Image src={record.image} width={64} height={64} style={{ objectFit: 'cover', borderRadius: 6, border: '1px solid #f0f0f0' }} fallback="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64'%3E%3Crect fill='%23f5f5f5' width='64' height='64'/%3E%3Ctext x='32' y='38' text-anchor='middle' font-size='24'%3E⚔%3C/text%3E%3C/svg%3E" />
              {codeShort && <div style={{ fontSize: 10, color: '#999', fontFamily: 'monospace', marginTop: 2 }}>{codeShort}</div>}
            </div>
          ) : <div onClick={e => e.stopPropagation()} style={{ width: 64, height: 64, borderRadius: 6, background: '#f5f5f5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>⚔</div>;
        }
        if (col === 'price') {
          return (
            <span>
              <span style={{ color: '#ff4d4f', fontWeight: 600 }}>{Number(val || 0).toLocaleString()}</span>
              {isOwner && (
                <span onClick={e => e.stopPropagation()}>
                  <Popover content={<PriceSuggestion itemId={record.id} />} trigger="click" placement="right">
                    <InfoCircleOutlined style={{ marginLeft: 4, fontSize: 12, color: '#1677ff', cursor: 'pointer' }} />
                  </Popover>
                </span>
              )}
            </span>
          );
        }
        if (col === 'status') {
          const s = record.status || 'pending';
          const cfg = STATUS_MAP[s] || STATUS_MAP.pending;
          const steps = [
            { label: '上传', time: record.created_at },
            { label: '入库', time: record.approved_at },
            { label: '上架', time: record.listed_at },
            { label: '售出', time: record.sold_at },
            { label: '拍卖', time: record.auctioned_at },
            { label: '结算', time: record.settled_at },
          ].filter(t => t.time);
          return (
            <span>
              <Popover content={
                <div style={{ fontSize: 13, minWidth: 180 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 4 }}><ClockCircleOutlined /> 状态时间线</div>
                  {steps.map((t, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, color: '#666', gap: 16 }}>
                      <span>{t.label}</span>
                      <span style={{ fontFamily: 'monospace' }}>{t.time}</span>
                    </div>
                  ))}
                  {steps.length === 0 && <span style={{ color: '#999' }}>暂无记录</span>}
                </div>
              } trigger="hover" placement="left">
                {canEdit ? (
                  <Dropdown menu={{
                    items: (TRANSITIONS[record.status] || []).map(k => ({ key: k, label: STATUS_MAP[k]?.label || k, onClick: () => changeStatus(record, k) })),
                  }} trigger={['click']}>
                    <Tag color={cfg.color} style={{ cursor: 'pointer' }}>{cfg.label}</Tag>
                  </Dropdown>
                ) : (
                  <Tag color={cfg.color}>{cfg.label}</Tag>
                )}
              </Popover>
              {record.restored ? <Tag color="orange" style={{ marginLeft: 2, fontSize: 10, lineHeight: '16px', padding: '0 2px' }}>恢复</Tag> : null}
            </span>
          );
        }
        if (col === 'category') { const cat = CATEGORIES.find(c => c.key === record.category); return cat ? cat.label : record.category || '-'; }
        if (col === 'props') return <span style={{ fontSize: 12 }}>{propsSummary(record) || <span style={{ color: '#ccc' }}>-</span>}</span>;
        if (col === 'setBonus') {
          const bonus = record.properties?.setBonus;
          return bonus
            ? <span style={{ color: '#1a5319', background: '#e8f5e9', padding: '2px 8px', borderRadius: 3, fontSize: 12, border: '1px solid #a5d6a7', display: 'inline-block' }}>{bonus}</span>
            : <span style={{ color: '#ccc' }}>-</span>;
        }
        if (col === 'note') return record.note || <span style={{ color: '#ccc' }}>-</span>;
        const v = col === 'name' ? record.name : col === 'source' ? (record.source || '') : (record.properties?.[col] || '');
        return v || (<span style={{ color: '#ccc' }}>-</span>);
      },
      onCell: (record) => (col === 'image' || col === 'status' || col === 'props' || !canEdit) ? {} : ({
        record, dataIndex: col, editable: true,
        onEdit: (value) => saveCell(record, col, value),
        selectOptions: SELECT_OPTS[col],
        inputType: col === 'price' ? 'number' : 'text',
      }),
    }));

    if (canDelete || trashMode) {
      tableCols.push({
        title: '操作', key: 'ops', width: trashMode ? 120 : 60, fixed: 'right',
        render: (_, record) => trashMode ? (
          <Space size={4}>
            {canDelete && <Tooltip title="恢复"><Button size="small" icon={<UndoOutlined />} onClick={() => restoreItem(record.id)} /></Tooltip>}
            {canDelete && <Popconfirm title="彻底删除后无法恢复" onConfirm={() => permanentDeleteItem(record.id)}>
              <Tooltip title="彻底删除"><Button size="small" danger icon={<DeleteOutlined />} /></Tooltip>
            </Popconfirm>}
          </Space>
        ) : (
          canDelete && <Popconfirm title="移入回收站？" onConfirm={async () => { await api.delete(`/items/${record.id}`); clearCache(); loadData(); }}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        ),
        onCell: () => ({}),
      });
    }

    return tableCols;
  };

  const tabItems = CATEGORIES.map(c => {
    const n = c.key ? ((stats.byCategory || {})[c.key] || 0) : (stats.total || 0);
    return { key: c.key, label: `${c.label} (${n})` };
  });

  const tableCols = useResizableColumns(buildColumns());

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <h2 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>物品管理</h2>
        {canUpload && <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadOpen(true)} disabled={trashMode}>批量上传</Button>}
      </div>

      <EquipmentToolbar
        keyword={keyword} onKeywordChange={v => { setKeyword(v); setPage(1); setMatchedIds(null); }}
        dateRange={dateRange} onDateRangeChange={v => { setDateRange(v); setPage(1); setMatchedIds(null); }}
        pageSize={pageSize} onPageSizeChange={v => { setPageSize(v); setPage(1); }}
        sortBy={sortBy} onSortByChange={v => { setSortBy(v); setPage(1); setMatchedIds(null); }}
        sourceFilter={sourceFilter} onSourceFilterChange={v => { setSourceFilter(v || ''); setPage(1); setMatchedIds(null); }}
        statusGroup={statusGroup}
        selectedRowKeys={selectedRowKeys} trashMode={trashMode} stats={stats}
        onBatchStatus={batchStatus} onDeleteSelected={deleteSelected}
        batchAllowedStatuses={
          selectedRowKeys.length === 0 ? [] :
          (() => {
            const sets = data.filter(d => selectedRowKeys.includes(d.id)).map(d => TRANSITIONS[d.status] || []);
            return sets.length > 0 ? sets.reduce((a, s) => a.filter(x => s.includes(x)), sets[0]) : [];
          })()
        }
        onImageSearch={handleImageSearch}
        onDownloadImages={downloadImages}
        canEdit={canEdit} canDelete={canDelete}
      />

      <div style={{ marginBottom: 12, padding: '8px 16px', background: trashMode ? '#fff2f0' : '#fff', borderRadius: 6, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', border: trashMode ? '1px solid #ffccc7' : '1px solid #f0f0f0' }}>
        {trashMode ? (
          <>
            <span style={{ color: '#ff4d4f', fontSize: 13, fontWeight: 500 }}>回收站 — 共 {total} 条已删除记录</span>
            <span style={{ color: '#999', fontSize: 12, marginLeft: 'auto' }}>恢复或彻底删除操作不可批量，请逐条处理</span>
          </>
        ) : (
          <StatusBar statusGroup={trashMode ? '' : statusGroup} statusFilter={statusFilter} onStatusFilterChange={setStatusFilter} statusCounts={statusCounts} total={total} />
        )}
      </div>

      <Tabs activeKey={category} onChange={k => { setCategory(k); setPage(1); setSelectedRowKeys([]); setMatchedIds(null); setSourceFilter(''); }} items={tabItems} centered />

      <Table
        rowKey="id"
        columns={tableCols.columns}
        dataSource={data}
        loading={loading}
        components={{ ...tableCols.components, body: { cell: EditableCell } }}
        onHeaderRow={tableCols.onHeaderRow}
        rowSelection={{ selectedRowKeys, onChange: setSelectedRowKeys }}
        rowClassName={(r) => `row-${r.status || 'pending'}`}
        pagination={{ current: page, total, pageSize, onChange: p => setPage(p), showTotal: t => `共 ${t} 条`, showSizeChanger: false }}
        scroll={{ x: 'max-content' }}
        size="middle"
        onRow={(record, idx) => ({
          onMouseDown: (e) => { if (e.shiftKey) e.preventDefault(); },
          onClick: (e) => {
            const tag = e.target.tagName;
            if (['BUTTON','A','IMG','INPUT','SELECT','TEXTAREA'].includes(tag)) return;
            if (e.target.closest('.ant-dropdown,.ant-popconfirm,.ant-btn,.ant-image,.ant-tag')) return;
            if (e.target.closest('[data-editable="true"]')) return;

            const rowIdx = data.findIndex(d => d.id === record.id);
            if (e.shiftKey && lastClickIdx.current >= 0) {
              e.preventDefault();
              window.getSelection().removeAllRanges();
              const start = Math.min(lastClickIdx.current, rowIdx);
              const end = Math.max(lastClickIdx.current, rowIdx);
              const rangeIds = data.slice(start, end + 1).map(d => d.id);
              setSelectedRowKeys(prev => [...new Set([...prev, ...rangeIds])]);
              return;
            }
            lastClickIdx.current = rowIdx;
            setSelectedRowKeys(prev =>
              prev.includes(record.id) ? prev.filter(k => k !== record.id) : [...prev, record.id]
            );
          },
        })}
      />

      <UploadModal open={uploadOpen} onCancel={() => setUploadOpen(false)}
        onUploaded={(images) => { setRecogImages(images); setRecogOpen(true); }} />

      <RecognitionModal open={recogOpen} onCancel={() => setRecogOpen(false)} images={recogImages}
        onImported={(count) => { message.success(`成功入库 ${count} 条 — 状态: 已入库`); clearCache(); loadData(); refreshStats(); }} />

      <AttributeEditModal open={attrModalOpen} onCancel={() => { setAttrModalOpen(false); setAttrModalItem(null); }}
        existingAttrs={attrModalItem?.properties?.matchedAttrs || []}
        onConfirm={async (newAttrs) => {
          if (!attrModalItem) return;
          const updated = {
            ...attrModalItem,
            properties: { ...attrModalItem.properties, matchedAttrs: newAttrs },
          };
          try {
            await api.put(`/items/${attrModalItem.id}`, updated);
            clearCache();
            setData(prev => prev.map(d => d.id === attrModalItem.id ? { ...d, ...updated } : d));
            message.success('属性已更新');
          } catch (e) { message.error('保存失败'); }
          setAttrModalOpen(false);
          setAttrModalItem(null);
        }} />
    </div>
  );
}
