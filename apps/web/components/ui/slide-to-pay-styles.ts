export interface SlideToPayProps {
  amountFormatted: string;
  enableOnline?: boolean;
  onSelectCash: () => void;
  onSelectOnline?: () => void;
  loading?: boolean;
  disabled?: boolean;
}

export function resetTrackHandle(
  handle: HTMLButtonElement | null,
  left: HTMLDivElement | null,
  right: HTMLDivElement | null
) {
  if (!handle) return;
  handle.style.transition = 'transform 0.28s cubic-bezier(0.2, 0.9, 0.3, 1)';
  handle.style.transform = 'translate3d(0, 0, 0)';
  if (left) left.style.opacity = '1';
  if (right) right.style.opacity = '1';
}

const laneBase = {
  position: 'absolute',
  top: 0,
  bottom: 0,
  width: 'calc(50% - 26px)',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  pointerEvents: 'none',
  zIndex: 1,
} as const;

const fillBase = {
  position: 'absolute',
  top: 0,
  bottom: 0,
  width: '50%',
  pointerEvents: 'none',
  zIndex: 0,
} as const;

const titleBase = {
  fontSize: '11.5px',
  fontWeight: 700,
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  lineHeight: 1.1,
} as const;

export const slideToPayStyles = {
  track: {
    position: 'relative',
    height: '56px',
    width: '100%',
    maxWidth: '380px',
    borderRadius: '9999px',
    backgroundColor: '#f8fafc',
    border: '1.5px solid #e2e8f0',
    overflow: 'hidden',
    userSelect: 'none',
    touchAction: 'pan-y',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    margin: '0',
  } as const,
  leftLane: { ...laneBase, left: '10px', alignItems: 'flex-start' } as const,
  rightLane: { ...laneBase, right: '10px', alignItems: 'flex-end' } as const,
  laneTitleGreen: { ...titleBase, color: '#065f46' } as const,
  laneTitleBlue: { ...titleBase, color: '#0369a1' } as const,
  amountTextGreen: {
    fontSize: '13px',
    fontWeight: 800,
    color: '#047857',
    marginTop: '1px',
  } as const,
  amountTextBlue: {
    fontSize: '13px',
    fontWeight: 800,
    color: '#0284c7',
    marginTop: '1px',
  } as const,
  leftFill: { ...fillBase, left: 0, backgroundColor: '#ecfdf5' } as const,
  rightFill: { ...fillBase, right: 0, backgroundColor: '#f0f9ff' } as const,
  handle: {
    position: 'absolute',
    top: '5px',
    width: '44px',
    height: '44px',
    borderRadius: '50%',
    backgroundColor: '#0284c7',
    color: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
    cursor: 'grab',
    zIndex: 10,
    outline: 'none',
    border: 'none',
    willChange: 'transform',
    boxSizing: 'border-box',
  } as const,
  singleLabel: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '11px',
    fontWeight: 700,
    color: '#065f46',
    paddingLeft: '50px',
    paddingRight: '12px',
    pointerEvents: 'none',
    zIndex: 1,
    whiteSpace: 'nowrap',
  } as const,
};
