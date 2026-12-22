import { useEffect, useState } from 'react';
import type { PalaceBacklog, PalaceLight } from '../../shared/palace';
import { palaceItems, summaryOf, type DaySummary } from './model';
import './palace.css';

/** The same 12 subjects as plain numbers, for devices that cannot draw the 3D palace. */
export function PalaceList({ light, backlog, readOnly }: { light: PalaceLight | null; backlog: PalaceBacklog | null; readOnly?: boolean }) {
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);
  const items = palaceItems({ light, backlog, summary, now: Math.max(Date.now(), light?.at ?? 0) });
  return (
    <div className="pl-list">
      <p>เครื่องนี้เปิดภาพ 3D ไม่ได้ จึงแสดงเป็นตัวเลขแทน</p>
      <ul>
        {items.map((i) => (
          <li key={i.k} data-l={i.l}>
            <span>{i.n}</span>
            <b>
              {i.v} <small>{i.u}</small>
            </b>
            <p>{i.t}</p>
            {i.k === 'tea' && light && !readOnly && (
              <button type="button" onClick={() => setSummary(summaryOf(light, backlog))}>
                ดูสรุปวันนี้
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
