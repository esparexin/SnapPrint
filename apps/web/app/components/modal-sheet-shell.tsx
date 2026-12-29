'use client';

import React, { CSSProperties, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialog } from '../hooks/use-dialog';
import { useMobileKeyboard } from '../hooks/use-mobile-keyboard';

export interface ModalSheetShellProps {
  isOpen?: boolean;
  onClose: () => void;
  titleId?: string;
  title?: React.ReactNode;
  maxWidth?: string;
  isNested?: boolean;
  enableSwipeDown?: boolean;
  closeOnEscape?: boolean;
  closeOnBackdropClick?: boolean;
  children: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  contentStyle?: CSSProperties;
  bodyStyle?: CSSProperties;
  dialogId?: string;
  hideCloseButton?: boolean;
  inShell?: boolean;
}

export function ModalSheetShell(props: ModalSheetShellProps) {
  const {
    isOpen = true,
    onClose,
    titleId,
    title,
    maxWidth = '540px',
    isNested = false,
    enableSwipeDown = true,
    closeOnEscape = true,
    closeOnBackdropClick = true,
    children,
    headerActions,
    footer,
    contentStyle,
    bodyStyle,
    dialogId,
    hideCloseButton = false,
    inShell = false,
  } = props;
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isKeyboardOpen = useMobileKeyboard();

  const { handleBackdropClick, swipeHandlers } = useDialog({
    isOpen: isOpen && !inShell,
    onClose,
    containerRef: dialogRef,
    enableSwipeDown,
    closeOnEscape,
    closeOnBackdropClick,
    dialogId,
  });

  if (inShell) {
    if (!isOpen) return null;
    return (
      <div
        className="portal-section-card"
        style={{ display: 'flex', flexDirection: 'column', ...contentStyle }}
      >
        {children}
        {footer && <div className="dialog-footer">{footer}</div>}
      </div>
    );
  }

  if (!isOpen) return null;

  const { padding: bodyPadding, ...shellLayoutStyle } = contentStyle || {};
  const resolvedBodyStyle: CSSProperties = {
    ...(bodyPadding !== undefined ? { padding: bodyPadding } : {}),
    ...bodyStyle,
  };

  const closeButton = !hideCloseButton && (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close"
      className={title ? 'dialog-close-btn' : 'dialog-close-btn dialog-floating-close'}
    >
      ✕
    </button>
  );

  const dialogTree = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className={`dialog-overlay${isNested ? ' dialog-overlay-nested' : ''}`}
      onClick={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="dialog-content dialog-sheet"
        data-keyboard-open={isKeyboardOpen ? 'true' : undefined}
        style={{ maxWidth, ...shellLayoutStyle }}
        onClick={(e) => e.stopPropagation()}
      >
        <div {...swipeHandlers} className="dialog-drag-handle" aria-hidden="true" />
        {title ? (
          <div {...swipeHandlers} className="dialog-header">
            <div style={{ minWidth: 0, flex: '1 1 auto' }}>
              {typeof title === 'string' ? (
                <h3 id={titleId} className="dialog-header-title">
                  {title}
                </h3>
              ) : (
                title
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              {headerActions}
              {closeButton}
            </div>
          </div>
        ) : (
          closeButton
        )}
        <div className={footer ? 'dialog-body' : 'dialog-body pb-safe'} style={resolvedBodyStyle}>
          {children}
        </div>
        {footer && <div className="dialog-footer pb-safe">{footer}</div>}
      </div>
    </div>
  );

  return mounted && typeof document !== 'undefined'
    ? createPortal(dialogTree, document.body)
    : dialogTree;
}
