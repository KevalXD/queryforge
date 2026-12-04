import { useMemo, useState } from 'react';

/**
 * columns: [{ key, header, sortable?, render?: (row) => node }]
 * rows: array of objects (each needs a unique `id`)
 */
export default function Table({ columns, rows, empty = 'Nothing here yet.' }) {
  const [sort, setSort] = useState({ key: null, dir: 1 });

  const sorted = useMemo(() => {
    if (!sort.key) return rows;
    return [...rows].sort((a, b) => {
      const x = a[sort.key], y = b[sort.key];
      return (x > y ? 1 : x < y ? -1 : 0) * sort.dir;
    });
  }, [rows, sort]);

  const toggle = key => setSort(s => ({ key, dir: s.key === key ? -s.dir : 1 }));

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            {columns.map(c => (
              <th key={c.key} className={c.sortable ? 'sortable' : ''} onClick={c.sortable ? () => toggle(c.key) : undefined}
                  aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                {c.header}{sort.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map(row => (
            <tr key={row.id}>
              {columns.map(c => <td key={c.key}>{c.render ? c.render(row) : row[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length === 0 && <div className="empty">{empty}</div>}
    </div>
  );
}
