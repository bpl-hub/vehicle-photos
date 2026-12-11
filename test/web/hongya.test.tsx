import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HistoryBanner, TodayCards, goalMarks } from '../../src/web/admin/Hongya';
import type { TodaySummary } from '../../src/shared/types';

const base: TodaySummary = { date: '2026-12-11', total: 128, complete: 127, missing: 1, ocrWaiting: 9, target: 200, cutoff: '19:00', ocrComputers: 1, ocrOnline: 1 };

describe('theme H history banner (team goal)', () => {
  it('splits the goal in five equal lantern marks', () => {
    expect(goalMarks(200)).toEqual([40, 80, 120, 160, 200]);
    expect(goalMarks(7)).toEqual([1, 3, 4, 6, 7]);
  });

  it('shows how many sets the team still needs, and says it is team-only', () => {
    render(<TodayCards summary={base} canEditGoal={false} onSaveGoal={vi.fn()} />);
    expect(screen.getByText(/ทีมถ่ายอีก/).textContent).toContain('72');
    expect(screen.getByText(/ไม่มีรางวัลเงิน และไม่จัดอันดับรายคน/)).toBeTruthy();
    expect(screen.queryByText('แก้เป้า')).toBeNull();
  });

  it('goal 0 = no goal bar, no bubble, no "0/0"', () => {
    const s = { ...base, target: 0 };
    const { container } = render(
      <>
        <HistoryBanner summary={s} onRefresh={vi.fn()} refreshing={false} csv={null} />
        <TodayCards summary={s} canEditGoal={false} onSaveGoal={vi.fn()} />
      </>,
    );
    expect(container.querySelector('.hy-goal')).toBeNull();
    expect(container.querySelector('.hy-bubble')).toBeNull();
    expect(container.textContent).not.toContain('0/0');
  });

  it('admins with no goal yet get a button to set one', () => {
    render(<TodayCards summary={{ ...base, target: 0 }} canEditGoal onSaveGoal={vi.fn()} />);
    expect(screen.getByText('ตั้งเป้าทีม')).toBeTruthy();
  });

  it('CSV button is the existing export, disabled with the reason until sets are ticked', () => {
    const onClick = vi.fn();
    render(<HistoryBanner summary={base} onRefresh={vi.fn()} refreshing={false} csv={{ onClick, disabled: true, why: 'ติ๊กเลือกชุดในตารางก่อน' }} />);
    const b = screen.getByRole('button', { name: 'ส่งออก CSV' }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.title).toBe('ติ๊กเลือกชุดในตารางก่อน');
    expect(screen.getByRole('status').textContent).toBe('เหลืออีก 72 ชุด สู้ๆ ทีม!');
  });
});
