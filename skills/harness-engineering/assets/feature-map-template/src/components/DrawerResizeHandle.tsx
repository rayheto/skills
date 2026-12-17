import React, { useEffect, useRef, useState } from 'react';
import { DEFAULT_DRAWER_WIDTH } from '../utils/storage';

interface DrawerResizeHandleProps {
  width: number;
  minWidth: number;
  maxWidth: number;
  onPreviewWidth: (nextWidth: number) => void;
  onCommitWidth: (nextWidth: number) => void;
  onResetWidth: () => void;
  onDragStateChange?: (dragging: boolean) => void;
}

export const DrawerResizeHandle: React.FC<DrawerResizeHandleProps> = ({
  width,
  minWidth,
  maxWidth,
  onPreviewWidth,
  onCommitWidth,
  onResetWidth,
  onDragStateChange,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startWidth: number;
    latestWidth: number;
    moved: boolean;
  } | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  const clamp = (v: number) => Math.max(minWidth, Math.min(maxWidth, Math.round(v)));

  const flashHint = () => {
    setShowHint(true);
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setShowHint(false), 1400);
  };

  useEffect(() => {
    return () => {
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
      document.body.classList.remove('is-resizing-drawer');
    };
  }, []);

  const endDrag = (el: HTMLElement | null, commit: boolean) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    dragStateRef.current = null;
    setIsDragging(false);
    onDragStateChange?.(false);
    document.body.classList.remove('is-resizing-drawer');
    if (el && el.hasPointerCapture(drag.pointerId)) {
      el.releasePointerCapture(drag.pointerId);
    }
    if (commit && drag.moved) {
      onCommitWidth(drag.latestWidth);
      flashHint();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startWidth: width,
      latestWidth: width,
      moved: false,
    };
    setIsDragging(true);
    setShowHint(true);
    onDragStateChange?.(true);
    document.body.classList.add('is-resizing-drawer');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const deltaX = drag.startClientX - e.clientX;
    if (!drag.moved && Math.abs(deltaX) >= 2) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const nextWidth = clamp(drag.startWidth + deltaX);
    drag.latestWidth = nextWidth;
    onPreviewWidth(nextWidth);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.stopPropagation();
    endDrag(e.currentTarget, true);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    endDrag(e.currentTarget, true);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onResetWidth();
    flashHint();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 48 : 24;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = clamp(width + step);
      onCommitWidth(next);
      flashHint();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = clamp(width - step);
      onCommitWidth(next);
      flashHint();
    } else if (e.key === 'Home') {
      e.preventDefault();
      onCommitWidth(minWidth);
      flashHint();
    } else if (e.key === 'End') {
      e.preventDefault();
      onCommitWidth(maxWidth);
      flashHint();
    } else if (e.key === '0') {
      e.preventDefault();
      onResetWidth();
      flashHint();
    }
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`调整右侧详情宽度（当前 ${width}px，左右方向键调节，双击复位 ${DEFAULT_DRAWER_WIDTH}px）`}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={width}
      aria-valuetext={`${width}px`}
      tabIndex={0}
      data-resize-handle="drawer"
      title={`拖拽调宽 · 方向键调节 · 双击复位 ${DEFAULT_DRAWER_WIDTH}px`}
      className={`drawer-resize-handle ${isDragging ? 'is-dragging' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
    >
      <span className="resize-hairline" aria-hidden="true" />
      <span className="resize-grip-pill" aria-hidden="true">
        <span className="resize-grip-dot" />
        <span className="resize-grip-dot" />
        <span className="resize-grip-dot" />
      </span>
      {(isDragging || showHint) && (
        <span className="resize-width-badge" aria-live="polite">
          {width}px · 双击复位 {DEFAULT_DRAWER_WIDTH}px
        </span>
      )}
    </div>
  );
};
