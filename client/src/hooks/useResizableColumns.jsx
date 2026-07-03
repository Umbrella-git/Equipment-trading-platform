import { useState, useCallback, useMemo, useRef, useEffect } from 'react';

export default function useResizableColumns(baseColumns) {
  const [widths, setWidths] = useState({});
  const [order, setOrder] = useState(null);
  const resizing = useRef(null);

  useEffect(() => {
    const onMove = (e) => {
      if (!resizing.current) return;
      const { key, startX, startWidth } = resizing.current;
      const diff = e.clientX - startX;
      setWidths(prev => ({ ...prev, [key]: Math.max(60, startWidth + diff) }));
    };
    const onUp = () => {
      if (resizing.current) {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        resizing.current = null;
      }
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
  }, []);

  const columns = useMemo(() => {
    const ordered = order || baseColumns;
    const merged = ordered
      .filter(col => baseColumns.some(bc => bc.key === col.key))
      .map(col => ({ ...baseColumns.find(bc => bc.key === col.key) || col, width: widths[col.key] || col.width }));
    baseColumns.forEach(col => {
      if (!merged.find(c => c.key === col.key)) merged.push({ ...col, width: widths[col.key] || col.width });
    });
    return merged;
  }, [baseColumns, widths, order]);

  function ResizableHeader(props) {
    const { width: colWidth, ...rest } = props;
    if (!colWidth) return <th {...rest} />;

    const handleMouseDown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      resizing.current = {
        key: rest['data-col-key'],
        startX: e.clientX,
        startWidth: colWidth,
      };
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    };

    return (
      <th {...rest} style={{ ...rest.style, position: 'relative' }}>
        {rest.children}
        <div
          onMouseDown={handleMouseDown}
          style={{
            position: 'absolute', right: 0, top: 0, bottom: 0,
            width: 8, cursor: 'col-resize', zIndex: 1,
            background: 'transparent',
          }}
        />
      </th>
    );
  }

  const wrappedColumns = columns.map((col, idx) => {
    const origOnCell = col.onCell;
    return {
      ...col,
      onHeaderCell: () => ({
        width: col.width,
        'data-col-key': col.key,
        'data-col-idx': idx,
        draggable: true,
        onDragStart: (e) => {
          if (resizing.current) { e.preventDefault(); return; }
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/colIdx', String(idx));
        },
      }),
      onCell: (record) => {
        const base = origOnCell ? origOnCell(record) : {};
        return { ...base, style: { ...(base.style || {}), width: col.width, minWidth: col.width } };
      },
    };
  });

  const onHeaderRow = () => ({
    onDragOver: (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; },
    onDrop: (e) => {
      e.preventDefault();
      const th = e.target.closest('th');
      if (!th) return;
      const from = parseInt(e.dataTransfer.getData('text/colIdx'));
      const to = parseInt(th.getAttribute('data-col-idx'));
      if (!isNaN(from) && !isNaN(to) && from !== to) {
        const merged = order || baseColumns;
        const arr = [...merged];
        const [moved] = arr.splice(from, 1);
        arr.splice(to, 0, moved);
        setOrder(arr);
      }
    },
  });

  const components = { header: { cell: ResizableHeader } };

  return { columns: wrappedColumns, components, onHeaderRow };
}
