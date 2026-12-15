import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HistoryBanner, TodayCards } from '../../src/web/admin/Hongya';
import type { TodaySummary } from '../../src/shared/types';

const base: TodaySummary = { date: '2026-12-11', total: 128, complete: 127, missing: 1, ocrWaiting: 9, ocrComputers: 1, ocrOnline: 1 };

describe('theme H history banner', () => {
  it('shows the four team cards for today', () => {
    const { container } = render(<TodayCards summary={base} />);
    expect(container.querySelectorAll('.hy-card')).toHaveLength(4);
    expect(container.textContent).toContain('128');
    expect(container.querySelector('.hy-card.is-alert')).toBeTruthy();
  });

  it('no team goal anywhere (removed 2026-12-15)', () => {
    const { container } = render(
      <>
        <HistoryBanner onRefresh={vi.fn()} refreshing={false} csv={null} />
        <TodayCards summary={base} />
      </>,
    );
    expect(container.textContent).not.toMatch(/เป้า|ปิดรอบ|สู้ๆ/);
    expect(container.querySelector('.hy-horse')).toBeTruthy();
  });

  it('CSV button is the existing export, disabled with the reason until sets are ticked', () => {
    const onClick = vi.fn();
    render(<HistoryBanner onRefresh={vi.fn()} refreshing={false} csv={{ onClick, disabled: true, why: 'ติ๊กเลือกชุดในตารางก่อน' }} />);
    const b = screen.getByRole('button', { name: 'ส่งออก CSV' }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.title).toBe('ติ๊กเลือกชุดในตารางก่อน');
  });
});
