import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Tabs, Table, Button, Space, Tag, Popconfirm, Popover, Dropdown, Tooltip, Image, message, Divider } from 'antd';
import { SafetyCertificateOutlined, RocketOutlined, DollarOutlined } from '@ant-design/icons';
import { DeleteOutlined, CheckOutlined, CloseOutlined, ClockCircleOutlined, UndoOutlined } from '@ant-design/icons';
import JSZip from 'jszip';
import api from '../../services/api';
import { useAuth } from '../../store/AuthContext';
import EditableCell from '../../components/EditableCell';
import EquipmentToolbar from '../../components/EquipmentToolbar';
import UploadModal from '../../components/UploadModal';
import RecognitionModal from '../../components/RecognitionModal';
import useResizableColumns from '../../hooks/useResizableColumns';

const CATEGORIES = [
  { key: '', label: '全部' },
  { key: 'equipment', label: '装备' },
  { key: 'unique', label: '暗金装备' },
  { key: 'rune', label: '神符' },
  { key: 'aspect', label: '封印/威能' },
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
  '': ['image','name','category','price','stock','source','status'],
  equipment: ['image','name','slot','itemPower','requiredLevel','dps','armor','classReq','sockets','quality','price','stock','source','status'],
  unique: ['image','name','slot','itemPower','requiredLevel','uniquePowerName','isMythic','sockets','price','stock','source','status'],
  rune: ['image','name','runeType','runeEffect','rarity','offeringCost','price','stock','source','status'],
  aspect: ['image','name','aspectCategory','imprintSlots','aspectEffect','isMaxRoll','price','stock','source','status'],
  other: ['image','name','itemType','stackCount','itemDesc','price','stock','source','status'],
};

const COL_LABELS = {
  image:'图片', name:'名称', category:'品类', slot:'部位', itemPower:'物等', requiredLevel:'等级', dps:'DPS', armor:'护甲',
  classReq:'职业', sockets:'孔槽', quality:'品质', uniquePowerName:'暗金威能', isMythic:'神话',
  runeType:'类型', runeEffect:'效果', rarity:'稀有度', offeringCost:'供品',
  aspectCategory:'类别', imprintSlots:'刻印部位', aspectEffect:'效果', isMaxRoll:'满变',
  itemType:'类型', stackCount:'堆叠', itemDesc:'描述', price:'价格', stock:'库存', source:'来源', status:'状态',
};

const SELECT_OPTS = {
  slot: ['','头盔','胸甲','手套','裤子','靴子','武器','副手','戒指','护身符'],
  classReq: ['','不限','野蛮人','法师','游侠','德鲁伊','死灵法师'],
  quality: ['','普通','魔法','稀有','传奇'], isMythic: ['否','是'],
  runeType: ['','仪式符文','召唤符文'], rarity: ['','魔法','稀有','传奇'],
  aspectCategory: ['','攻击','防御','通用','资源','机动'], isMaxRoll: ['否','是'],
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
  const [searchParams] = useSearchParams();
  const statusGroup = searchParams.get('statusGroup') || '';
  const trashMode = searchParams.get('trash') === '1';
  const initialStatus = trashMode ? '' : (STATUS_GROUPS[statusGroup] || '');

  const perms = user?.role === 'admin' ? { upload: true, view: { source: true, price: true, status: true }, edit: true, delete: true } : (user?.permissions || {});
  const canUpload = perms?.upload;
  const canEdit = perms?.edit;
  const canDelete = perms?.delete;
  const canViewPrice = perms?.view?.price;
  const canViewSource = perms?.view?.source;
  const [category, setCategory] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [data, setData] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState('approved_at');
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
  const [matchedIds, setMatchedIds] = useState(null);
  const lastClickIdx = useRef(-1);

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
    const def = { review: 'approved_at', operation: 'listed_at', trade: 'sold_at' };
    setSortBy(def[statusGroup] || 'approved_at');
  }, [statusGroup]);
  useEffect(() => { refreshStats(); }, [trashMode, category, statusFilter]); // eslint-disable-line
  useEffect(() => { api.get('/items/fields').then(res => setFields(res.data)).catch(() => {}); }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const { data: res } = await api.get('/items', {
        params: {
          page, pageSize, category,
          keyword: keyword || undefined,
          status: statusFilter || undefined,
          dateFrom: dateRange?.[0]?.format('YYYY-MM-DD') || undefined,
          dateTo: dateRange?.[1]?.format('YYYY-MM-DD') || undefined,
          trash: trashMode ? '1' : undefined,
          ids: matchedIds?.length > 0 ? matchedIds.join(',') : undefined,
          sortBy, sortOrder: 'desc',
        },
      });
      setData(res.list);
      setTotal(res.total);
    } catch (e) { /* ignore */ }
    setLoading(false);
  };
  useEffect(() => { loadData(); }, [page, pageSize, category, keyword, statusFilter, dateRange, trashMode, matchedIds, sortBy]);

  const saveCell = async (row, col, value) => {
    let updates;
    if (['name','price','stock','source'].includes(col)) {
      updates = { ...row, [col]: ['price','stock'].includes(col) ? Number(value) : value };
    } else {
      updates = { ...row, properties: { ...row.properties, [col]: value } };
    }
    try {
      await api.put(`/items/${row.id}`, updates);
      setData(prev => prev.map(d => d.id === row.id ? { ...d, ...updates, properties: updates.properties || d.properties } : d));
      message.success('已更新');
    } catch (e) { message.error('保存失败'); }
  };

  const changeStatus = async (row, newStatus) => {
    await api.put(`/items/${row.id}`, { ...row, status: newStatus, properties: row.properties });
    loadData(); refreshStats();
  };

  const batchStatus = async (status) => {
    if (selectedRowKeys.length === 0) return;
    await api.put('/items/batch-status', { ids: selectedRowKeys, status });
    setSelectedRowKeys([]);
    loadData(); refreshStats();
    message.success(`已将 ${selectedRowKeys.length} 条标记为${STATUS_MAP[status]?.label}`);
  };

  const deleteSelected = async () => {
    for (const id of selectedRowKeys) await api.delete(`/items/${id}`).catch(() => {});
    message.success(`已移入回收站 ${selectedRowKeys.length} 条`);
    setSelectedRowKeys([]);
    loadData(); refreshStats();
  };

  const restoreItem = async (id) => { await api.put(`/items/${id}/restore`); message.success('已恢复'); loadData(); refreshStats(); };
  const permanentDeleteItem = async (id) => { await api.delete(`/items/${id}/permanent`); message.success('已彻底删除'); loadData(); refreshStats(); };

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

    const { data: ocrRes } = await api.post('/ocr/recognize', { images: uploaded });
    if (!ocrRes.results?.length) { setLoading(false); message.warning('OCR 未能识别任何物品'); return; }

    const foundIds = new Set();
    for (const r of ocrRes.results) {
      try {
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
    const numCols = ['price','stock','itemPower','requiredLevel','dps','armor','offeringCost','stackCount'];
    const tableCols = cols.map(col => ({
      title: COL_LABELS[col] || col,
      dataIndex: col,
      key: col,
      width: col === 'name' || col === 'aspectEffect' || col === 'runeEffect' ? 150
        : col === 'itemDesc' ? 140 : col === 'image' ? 88 : col === 'source' ? 80
        : col === 'status' ? 110 : 80,
      ...(col === 'image' ? {} : {
        sorter: (a, b) => {
          const getVal = (r) => {
            if (col === 'name') return r.name || '';
            if (col === 'category') { const idx = CATEGORIES.findIndex(c => c.key === r.category); return idx < 0 ? 99 : idx; }
            if (col === 'source') return r.source || '';
            if (col === 'status') { const order = ['pending','rejected','approved','listed','auction','sold','settled']; return order.indexOf(r.status); }
            if (numCols.includes(col)) return Number(col === 'price' || col === 'stock' ? r[col] : r.properties?.[col]) || 0;
            return (r.properties?.[col] || '');
          };
          const va = getVal(a), vb = getVal(b);
          if (typeof va === 'number') return va - vb;
          return String(va).localeCompare(String(vb), 'zh');
        },
      }),
      render: (val, record) => {
        if (col === 'image') {
          return record.image ? (
            <div onClick={e => e.stopPropagation()}><Image src={record.image} width={64} height={64} style={{ objectFit: 'cover', borderRadius: 6, border: '1px solid #f0f0f0' }} fallback="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64'%3E%3Crect fill='%23f5f5f5' width='64' height='64'/%3E%3Ctext x='32' y='38' text-anchor='middle' font-size='24'%3E⚔%3C/text%3E%3C/svg%3E" /></div>
          ) : <div onClick={e => e.stopPropagation()} style={{ width: 64, height: 64, borderRadius: 6, background: '#f5f5f5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>⚔</div>;
        }
        if (col === 'price') {
          return <span style={{ color: '#ff4d4f', fontWeight: 600 }}>{Number(val || 0).toLocaleString()}</span>;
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
        const v = col === 'name' ? record.name : col === 'source' ? (record.source || '') : (record.properties?.[col] || '');
        return v || (<span style={{ color: '#ccc' }}>-</span>);
      },
      onCell: (record) => (col === 'image' || col === 'status' || col === 'category' || !canEdit) ? {} : ({
        record, dataIndex: col, editable: true,
        onEdit: (value) => saveCell(record, col, value),
        selectOptions: SELECT_OPTS[col],
        inputType: ['price','stock','itemPower','requiredLevel','dps','armor','offeringCost','stackCount'].includes(col) ? 'number' : 'text',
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
          canDelete && <Popconfirm title="移入回收站？" onConfirm={async () => { await api.delete(`/items/${record.id}`); loadData(); }}>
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
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>物品管理</h2>

      <EquipmentToolbar
        keyword={keyword} onKeywordChange={v => { setKeyword(v); setPage(1); setMatchedIds(null); }}
        dateRange={dateRange} onDateRangeChange={v => { setDateRange(v); setPage(1); setMatchedIds(null); }}
        pageSize={pageSize} onPageSizeChange={v => { setPageSize(v); setPage(1); }}
        sortBy={sortBy} onSortByChange={v => { setSortBy(v); setPage(1); setMatchedIds(null); }}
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
        onUploadOpen={() => setUploadOpen(true)}
        onImageSearch={handleImageSearch}
        onDownloadImages={downloadImages}
        canUpload={canUpload} canEdit={canEdit} canDelete={canDelete}
      />

      <div style={{ marginBottom: 12, padding: '8px 16px', background: trashMode ? '#fff2f0' : '#fff', borderRadius: 6, display: 'flex', gap: 16, alignItems: 'center', border: trashMode ? '1px solid #ffccc7' : '1px solid #f0f0f0' }}>
        {trashMode ? (
          <>
            <span style={{ color: '#ff4d4f', fontSize: 13, fontWeight: 500 }}>回收站 — 共 {total} 条已删除记录</span>
            <span style={{ color: '#999', fontSize: 12, marginLeft: 'auto' }}>恢复或彻底删除操作不可批量，请逐条处理</span>
          </>
        ) : (
          <StatusBar statusGroup={trashMode ? '' : statusGroup} statusFilter={statusFilter} onStatusFilterChange={setStatusFilter} statusCounts={statusCounts} total={total} />
        )}
      </div>

      <Tabs activeKey={category} onChange={k => { setCategory(k); setPage(1); setSelectedRowKeys([]); setMatchedIds(null); }} items={tabItems} centered />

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
        onImported={(count) => { message.success(`成功入库 ${count} 条 — 状态: 已入库`); loadData(); refreshStats(); }} />
    </div>
  );
}
