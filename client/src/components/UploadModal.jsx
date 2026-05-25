import { useState, useRef, useEffect, useCallback } from 'react';
import { Modal, Upload, Image } from 'antd';
import { InboxOutlined, DeleteOutlined } from '@ant-design/icons';

const { Dragger } = Upload;

export default function UploadModal({ open, onCancel, onUploaded }) {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const previewUrls = useRef({});

  const addFile = useCallback((file) => {
    const url = URL.createObjectURL(file);
    const uid = file.uid || url;
    previewUrls.current[uid] = url;
    file.thumbUrl = url;
    file._uid = uid;
    setFiles(prev => {
      if (prev.length >= 20) return prev;
      return [...prev, file];
    });
    return false;
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) addFile(blob);
        }
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [open, addFile]);

  const removeFile = (uid) => {
    if (previewUrls.current[uid]) {
      URL.revokeObjectURL(previewUrls.current[uid]);
      delete previewUrls.current[uid];
    }
    setFiles(prev => prev.filter(f => f._uid !== uid));
  };

  const clearAll = () => {
    Object.values(previewUrls.current).forEach(url => URL.revokeObjectURL(url));
    previewUrls.current = {};
    setFiles([]);
  };

  const handleUpload = async () => {
    if (files.length === 0) return;
    setUploading(true);
    const uploaded = [];
    for (const file of files) {
      const form = new FormData();
      form.append('image', file);
      try {
        const { default: api } = await import('../services/api');
        const { data } = await api.post('/upload', form);
        uploaded.push(data.image);
      } catch (e) { /* skip */ }
    }
    setUploading(false);
    clearAll();
    onCancel();
    if (uploaded.length > 0) onUploaded(uploaded);
  };

  const handleCancel = () => { clearAll(); onCancel(); };

  return (
    <Modal title="批量上传装备图片" open={open} onCancel={handleCancel} onOk={handleUpload}
      okText={`上传 (${files.length}张)`} confirmLoading={uploading} width={720}>
      <Dragger multiple accept="image/jpeg,image/png,image/webp,image/gif"
        beforeUpload={addFile}
        showUploadList={false}
        style={{ marginBottom: 16 }}>
        <p className="ant-upload-drag-icon"><InboxOutlined /></p>
        <p className="ant-upload-text">点击或拖拽图片到此处</p>
        <p className="ant-upload-hint">支持 jpg/png/webp/gif，单张 ≤ 10MB，最多 20 张 | 截图后 Ctrl+V 可直接粘贴</p>
      </Dragger>

      {files.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, maxHeight: 280, overflowY: 'auto', padding: '8px 0' }}>
          <Image.PreviewGroup>
            {files.map((f, i) => (
              <div key={f._uid} style={{ position: 'relative', width: 100, height: 100, flexShrink: 0 }}>
                <Image src={f.thumbUrl} width={100} height={100} style={{ objectFit: 'cover', borderRadius: 6, border: '1px solid #f0f0f0' }}
                  preview={{ mask: <span style={{ fontSize: 12 }}>放大</span> }} />
                <span
                  onClick={() => removeFile(f._uid)}
                  style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: '50%', background: '#ff4d4f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: 12, lineHeight: 1, zIndex: 2 }}>
                  <DeleteOutlined style={{ fontSize: 10 }} />
                </span>
                <span style={{ position: 'absolute', bottom: 2, left: 4, fontSize: 10, color: '#fff', background: 'rgba(0,0,0,0.55)', borderRadius: 3, padding: '0 4px', lineHeight: '16px' }}>{i + 1}</span>
              </div>
            ))}
          </Image.PreviewGroup>
        </div>
      )}
    </Modal>
  );
}
