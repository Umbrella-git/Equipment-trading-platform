import { useRef, useState, useEffect } from 'react';
import { Button, Input, Select, Space, DatePicker, Popconfirm, Dropdown, Tooltip } from 'antd';
import { DeleteOutlined, CameraOutlined, DownloadOutlined } from '@ant-design/icons';
import api from '../services/api';

const STATUS_MAP = {
  pending: { label: '待审核', color: 'orange' },
  approved: { label: '已入库', color: 'blue' },
  rejected: { label: '不入库', color: 'red' },
  listed: { label: '已上架', color: 'green' },
  auction: { label: '拍卖中', color: 'purple' },
  sold: { label: '已售出', color: 'gold' },
  settled: { label: '已结算', color: 'cyan' },
};

const SORT_OPTS = [
  { value: 'created_at', label: '上传时间', groups: ['review','operation','trade'] },
  { value: 'approved_at', label: '入库时间', groups: ['review','operation','trade'] },
  { value: 'listed_at', label: '上架时间', groups: ['operation','trade'] },
  { value: 'auctioned_at', label: '拍卖时间', groups: ['operation','trade'] },
  { value: 'sold_at', label: '售出时间', groups: ['trade'] },
  { value: 'settled_at', label: '结算时间', groups: ['trade'] },
  { value: 'id', label: '图片编号', groups: ['review','operation','trade'] },
];

export default function EquipmentToolbar({
  keyword, onKeywordChange,
  dateRange, onDateRangeChange,
  pageSize, onPageSizeChange,
  sortBy, onSortByChange,
  sourceFilter, onSourceFilterChange,
  statusGroup,
  selectedRowKeys, trashMode, stats,
  onBatchStatus, onDeleteSelected,
  onImageSearch, onDownloadImages,
  canEdit = true, canDelete = true,
  batchAllowedStatuses = [],
}) {
  const imgInputRef = useRef(null);
  const [imgSearching, setImgSearching] = useState(false);
  const [sources, setSources] = useState([]);

  useEffect(() => {
    api.get('/items/sources').then(res => setSources(res.data || [])).catch(() => {});
  }, []);

  const handleSearch = async (files) => {
    setImgSearching(true);
    await onImageSearch(files);
    setImgSearching(false);
  };

  return (
    <>
      <Space style={{ marginBottom: 12, width: '100%', justifyContent: 'space-between' }} wrap className="mobile-stack">
        <Space wrap className="mobile-stack">
          <Input.Search
            placeholder="编号/名称搜索..."
            value={keyword}
            onChange={e => onKeywordChange(e.target.value)}
            style={{ width: 200 }}
            className="mobile-full"
            allowClear
            suffix={
              <Tooltip title="以图搜物（支持多选）"><Button size="small" type="text" icon={<CameraOutlined />} loading={imgSearching} onClick={() => imgInputRef.current?.click()} style={{ color: '#999' }} /></Tooltip>
            }
          />
          <DatePicker.RangePicker value={dateRange} onChange={onDateRangeChange} allowClear style={{ width: 240 }} className="mobile-full" placeholder={['上传起', '上传止']} />
          <Select value={sourceFilter || undefined} onChange={v => onSourceFilterChange(v || '')} showSearch
            placeholder="来源筛选" style={{ width: 140 }} className="mobile-full"
            filterOption={(input, option) => option.label.toLowerCase().includes(input.toLowerCase())}
            options={[{ value: '', label: '全部' }, ...sources.map(s => ({ value: s.code, label: s.username !== s.code ? `${s.username} (${s.code})` : s.code }))]} />
          <Select value={pageSize} onChange={onPageSizeChange} style={{ width: 100 }}>
            <Select.Option value={10}>10条/页</Select.Option>
            <Select.Option value={20}>20条/页</Select.Option>
            <Select.Option value={50}>50条/页</Select.Option>
          </Select>
          <Select value={sortBy} onChange={onSortByChange} style={{ width: 110 }}>
            {SORT_OPTS.filter(o => !statusGroup || o.groups.includes(statusGroup)).map(o => <Select.Option key={o.value} value={o.value}>{o.label}</Select.Option>)}
          </Select>
        </Space>
        <Space>
          <span style={{ visibility: selectedRowKeys.length > 0 && !trashMode ? 'visible' : 'hidden' }}>
            <Space>
              {canEdit && <Dropdown menu={{
                items: batchAllowedStatuses.map(k => ({ key: k, label: `标记为「${STATUS_MAP[k]?.label || k}」`, onClick: () => onBatchStatus(k) })),
              }}>
                <Button>批量改状态 ({selectedRowKeys.length || 0})</Button>
              </Dropdown>}
              {canDelete && <Popconfirm title={`确认移入回收站 ${selectedRowKeys.length} 条？`} onConfirm={onDeleteSelected}>
                <Button danger icon={<DeleteOutlined />}>移入回收站</Button>
              </Popconfirm>}
              <Button icon={<DownloadOutlined />} onClick={onDownloadImages}>下载图片</Button>
            </Space>
          </span>
        </Space>
      </Space>
      <input ref={imgInputRef} type="file" accept="image/*" multiple style={{ display: 'none' }}
        onChange={e => { if (e.target.files?.length > 0) { handleSearch(Array.from(e.target.files)); e.target.value = ''; } }} />
    </>
  );
}
