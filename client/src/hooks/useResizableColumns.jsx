import { useState, useCallback, useMemo } from 'react';
import { Resizable } from 'react-resizable';
import 'react-resizable/css/styles.css';

export default function useResizableColumns(baseColumns) {
  const [widths, setWidths] = useState({});
  const [order, setOrder] = useState(null);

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

  const handleResize = useCallback((key) => (e, { size }) => {
    setWidths(prev => ({ ...prev, [key]: Math.max(60, size.width) }));
  }, []);

  function ResizableHeader(props) {
    const { onResize, width, ...rest } = props;
    if (!width) return <th {...rest} />;
    return (
      <Resizable width={width} height={0} onResize={onResize} axis="x" resizeHandles={['e']} draggableOpts={{ enableUserSelectHack: false }}>
        <th {...rest} />
      </Resizable>
    );
  }

  const wrappedColumns = columns.map((col, idx) => ({
    ...col,
    onHeaderCell: () => ({
      width: col.width,
      onResize: handleResize(col.key),
      'data-col-idx': idx,
      draggable: true,
      onDragStart: (e) => {
        if (e.target.closest('.react-resizable-handle')) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/colIdx', String(idx));
      },
    }),
  }));

  const onHeaderRow = () => ({
    onDragOver: (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    },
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

  const components = {
    header: { cell: ResizableHeader },
  };

  return { columns: wrappedColumns, components, onHeaderRow };
}
