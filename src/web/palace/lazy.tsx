import { lazy, type ComponentType } from 'react';

/** Load a page piece on demand. A failed load (offline, or a new version replaced the file) shows a button, not a blank page. */
export const lazyPiece = <P extends object>(load: () => Promise<{ default: ComponentType<P> }>) =>
  lazy<ComponentType<P>>(() =>
    load().catch(() => ({
      default: () => (
        <div className="pl-load-fail" role="alert">
          <p>โหลดหน้านี้ไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่</p>
          <button type="button" className="btn" onClick={() => location.reload()}>
            โหลดใหม่
          </button>
        </div>
      ),
    })),
  );
