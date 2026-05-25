import { useState, useEffect } from 'react';
import { Form, Select, Input, Button, Card, message, Divider } from 'antd';
import { ApiOutlined, KeyOutlined, LinkOutlined, ThunderboltOutlined, SaveOutlined, WechatOutlined } from '@ant-design/icons';
import api from '../../services/api';

export default function Settings() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/settings').then(res => form.setFieldsValue(res.data)).catch(() => {});
  }, [form]);

  const save = async (values) => {
    setLoading(true);
    try {
      await api.put('/settings', values);
      message.success('配置已保存');
    } catch (e) { message.error('保存失败'); }
    setLoading(false);
  };

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>系统配置</h2>
      <Card style={{ maxWidth: 560 }}>
        <Form form={form} layout="vertical" onFinish={save}>
          <Form.Item name="ocr_provider" label="OCR 服务商" rules={[{ required: true }]}>
            <Select options={[
              { value: 'mock', label: 'Mock 模拟 (本地随机生成)' },
              { value: 'baidu', label: '百度 OCR' },
              { value: 'tesseract', label: 'Tesseract (自建)' },
              { value: 'custom', label: '自定义 API' },
            ]} />
          </Form.Item>
          <Divider plain style={{ fontSize: 13, color: '#999' }}><ApiOutlined /> API 配置（mock模式无需填写）</Divider>
          <Form.Item name="ocr_api_url" label={<span><LinkOutlined /> API 地址</span>}>
            <Input placeholder="https://api.example.com/ocr" />
          </Form.Item>
          <Form.Item name="ocr_api_key" label={<span><KeyOutlined /> API Key</span>}>
            <Input.Password placeholder="sk-..." />
          </Form.Item>
          <Form.Item name="ocr_model" label={<span><ThunderboltOutlined /> 模型</span>}>
            <Input placeholder="模型名称 (可选)" />
          </Form.Item>
          <Divider plain style={{ fontSize: 13, color: '#999' }}><WechatOutlined /> 企业微信通知配置</Divider>
          <Form.Item name="wechat_webhook" label={<span><LinkOutlined /> 群机器人 Webhook URL</span>} extra="道具变为「不入库」时自动通知">
            <Input placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..." />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={loading}>保存配置</Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}
