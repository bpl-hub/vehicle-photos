import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CaptureView, type CaptureViewProps } from '../../src/web/field/CaptureView';

/** Idea L (option C): the capture screen fits the phone; buttons float on the picture. */
const t = (k: string) => k;
afterEach(cleanup);

function props(over: Partial<CaptureViewProps> = {}): CaptureViewProps {
  return {
    t,
    appName: 'app',
    steps: [
      { id: 'a', label: 'Label', required: true, allowUpload: true },
      { id: 'b', label: 'Box', required: false, allowUpload: false },
    ],
    stepIndex: 0,
    slots: { a: { status: 'empty' }, b: { status: 'empty' } },
    online: true,
    publicId: null,
    doneEnabled: false,
    doneBlocker: 'missing',
    finalize: { status: 'idle' },
    flash: null,
    onTake: vi.fn(),
    onUpload: vi.fn(),
    onSkip: vi.fn(),
    onSelectStep: vi.fn(),
    onRetry: vi.fn(),
    onDone: vi.fn(),
    ...over,
  };
}

const vf: CaptureViewProps['viewfinder'] = ({ controls, top }) => (
  <div data-testid="vf">
    {top}
    {controls}
  </div>
);

describe('capture screen fit (idea L)', () => {
  it('in-app camera: round shutter, upload and phone camera float inside the viewfinder', () => {
    const p = props({ viewfinder: vf, onNativeCamera: vi.fn() });
    const { container } = render(<CaptureView {...p} />);
    expect(container.querySelector('.fa')!.classList.contains('fa-fit')).toBe(true);
    const box = screen.getByTestId('vf');
    fireEvent.click(box.querySelector('.fa-shutter')!);
    expect(p.onTake).toHaveBeenCalled();
    fireEvent.click(screen.getByText('upload_photo'));
    expect(p.onUpload).toHaveBeenCalled();
    fireEvent.click(screen.getByText('native_camera'));
    expect(p.onNativeCamera).toHaveBeenCalled();
    // The old big button row and thumbnail are gone.
    expect(container.querySelector('.fa-take')).toBeNull();
    expect(container.querySelector('.fa-current-photo')).toBeNull();
  });

  it('saved chip floats over the picture; retake label; back to DONE next to the title', () => {
    const p = props({
      viewfinder: vf,
      canReview: true,
      slots: { a: { status: 'uploaded', localId: 'x', previewUrl: 'blob:x' }, b: { status: 'empty' } },
    });
    render(<CaptureView {...p} />);
    const box = screen.getByTestId('vf');
    expect(box.textContent).toContain('status_uploaded');
    expect(box.querySelector('.fa-shutter')!.getAttribute('aria-label')).toBe('retake');
    fireEvent.click(screen.getByLabelText('back_to_done'));
    expect(p.onSelectStep).toHaveBeenCalledWith(2);
  });

  it('optional step: skip button next to the title; scanned note sits on the picture', () => {
    const p = props({ viewfinder: vf, stepIndex: 1, stepNote: <div>NOTE</div> });
    render(<CaptureView {...p} />);
    fireEvent.click(screen.getByText(/skip_step/));
    expect(p.onSkip).toHaveBeenCalledWith('b');
    expect(screen.getByTestId('vf').textContent).toContain('NOTE');
    // Upload not allowed on this step: no upload button.
    expect(screen.queryByText('upload_photo')).toBeNull();
  });

  it('phone-camera mode (no viewfinder) and the admin preview keep the old layout', () => {
    const { container } = render(<CaptureView {...props()} />);
    expect(container.querySelector('.fa-fit')).toBeNull();
    expect(container.querySelector('.fa-take')).not.toBeNull();
  });

  it('scan screen (idea I) replaces the camera as before', () => {
    const { container } = render(<CaptureView {...props({ viewfinder: vf, scanPanel: <div>SCAN</div> })} />);
    expect(container.querySelector('.fa-fit')).toBeNull();
    expect(screen.queryByTestId('vf')).toBeNull();
    expect(screen.getByText('SCAN')).toBeTruthy();
  });
});

import { cropSize } from '../../src/web/field/camera';

describe('fitted viewfinder crops the shot to the box (what you see is what is saved)', () => {
  it('portrait 1080×1920 frame in a wider box: top and bottom are cut, width kept', () => {
    expect(cropSize(1080, 1920, 0.75)).toEqual({ sw: 1080, sh: 1440 });
  });
  it('box taller than the frame: sides are cut', () => {
    expect(cropSize(1080, 1920, 0.5)).toEqual({ sw: 960, sh: 1920 });
  });
  it('no box (scan screen / old layout): whole frame; digital zoom keeps the centre', () => {
    expect(cropSize(1080, 1920, null)).toEqual({ sw: 1080, sh: 1920 });
    expect(cropSize(1080, 1920, 0.75, 2)).toEqual({ sw: 540, sh: 720 });
  });
});
