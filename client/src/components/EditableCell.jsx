import { useState } from 'react';
import { Input, Select } from 'antd';

export default function EditableCell({ children, editable, onEdit, selectOptions, inputType, record, dataIndex, ...rest }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');

  const startEdit = () => {
    const raw = ['name', 'source'].includes(dataIndex)
      ? record[dataIndex] || ''
      : (record.properties?.[dataIndex] || '');
    setValue(raw);
    setEditing(true);
  };

  const save = () => {
    setEditing(false);
    const origVal = ['name', 'source'].includes(dataIndex)
      ? record[dataIndex] || ''
      : (record.properties?.[dataIndex] || '');
    if (String(value) !== String(origVal)) onEdit(value);
  };

  return (
    <td {...rest} data-editable={editable ? 'true' : undefined} onClick={editable ? startEdit : undefined}>
      {editing ? (
        selectOptions ? (
          <Select
            value={value}
            onChange={v => setValue(v)}
            onBlur={save}
            style={{ width: '100%' }}
            size="small"
            autoFocus
            open
            options={selectOptions.map(o => ({ value: o, label: o || '-' }))}
          />
        ) : (
          <Input
            value={value}
            onChange={e => setValue(e.target.value)}
            onBlur={save}
            onPressEnter={save}
            size="small"
            autoFocus
            style={{ width: '100%' }}
          />
        )
      ) : children}
    </td>
  );
}
