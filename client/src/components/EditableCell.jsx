import { useState } from 'react';
import { Input, Select } from 'antd';

const DIRECT_COLS = ['name', 'source', 'category', 'note'];

export default function EditableCell({ children, editable, onEdit, selectOptions, inputType, record, dataIndex, ...rest }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');

  const startEdit = (e) => {
    e.stopPropagation();
    const raw = DIRECT_COLS.includes(dataIndex)
      ? record[dataIndex] || ''
      : (record.properties?.[dataIndex] || '');
    setValue(raw);
    setEditing(true);
  };

  const save = () => {
    setEditing(false);
    const origVal = DIRECT_COLS.includes(dataIndex)
      ? record[dataIndex] || ''
      : (record.properties?.[dataIndex] || '');
    if (String(value) !== String(origVal)) onEdit(value);
  };

  return (
    <td {...rest} data-editable={editable ? 'true' : undefined}>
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
            onClick={e => e.stopPropagation()}
            popupRender={menu => <div onClick={e => e.stopPropagation()}>{menu}</div>}
            options={selectOptions.map(o => typeof o === 'object' ? o : { value: o, label: o || '-' })}
          />
        ) : (
          <Input
            value={value}
            onChange={e => setValue(e.target.value)}
            onBlur={save}
            onPressEnter={save}
            size="small"
            autoFocus
            onClick={e => e.stopPropagation()}
            style={{ width: '100%' }}
          />
        )
      ) : (
        <span onClick={editable ? startEdit : undefined} style={{ cursor: editable ? 'pointer' : undefined, display: 'inline-block', width: '100%', minHeight: 20 }}>
          {children}
        </span>
      )}
    </td>
  );
}
