'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md';
}

export function Button({
  variant = 'outline',
  size = 'sm',
  className,
  type = 'button',
  ...props
}: ButtonProps): React.ReactElement {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[9px] font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]/45 disabled:pointer-events-none disabled:opacity-45',
        size === 'xs' && 'h-7 px-2.5 text-[11.5px]',
        size === 'sm' && 'h-8 px-3 text-xs',
        size === 'md' && 'h-9 px-4 text-[13px]',
        variant === 'primary' &&
          'bg-[#1D1D1F] text-white shadow-[0_1px_2px_rgba(0,0,0,0.16)] hover:bg-[#323236]',
        variant === 'secondary' &&
          'bg-[#0071E3] text-white shadow-[0_1px_2px_rgba(0,113,227,0.3)] hover:bg-[#0077ED]',
        variant === 'outline' &&
          'border border-black/[0.09] bg-white/90 text-[#1D1D1F] shadow-[0_0.5px_1px_rgba(0,0,0,0.04)] hover:bg-[#F5F5F7]',
        variant === 'ghost' && 'text-[#424245] hover:bg-black/[0.05] hover:text-[#1D1D1F]',
        variant === 'danger' &&
          'border border-rose-200/80 bg-rose-50/90 text-rose-600 hover:bg-rose-100/90',
        className
      )}
      {...props}
    />
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export function Input({ label, className, id, ...props }: InputProps): React.ReactElement {
  return (
    <label className="block w-full">
      {label && (
        <span className="mb-1 block text-[11px] font-medium tracking-[-0.01em] text-[#6E6E73]">
          {label}
        </span>
      )}
      <input
        id={id}
        className={cn(
          'h-8.5 w-full rounded-[9px] border border-black/[0.08] bg-black/[0.03] px-2.5 text-xs text-[#1D1D1F] placeholder:text-[#86868B] transition-all duration-150 hover:bg-black/[0.045] focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-[3px] focus:ring-[#0071E3]/15',
          className
        )}
        {...props}
      />
    </label>
  );
}

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

export function Switch({
  checked,
  onCheckedChange,
  ariaLabel,
  size = 'sm',
}: SwitchProps): React.ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        onCheckedChange(!checked);
      }}
      className={cn(
        'relative inline-flex shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]/50',
        size === 'sm' ? 'h-4.5 w-8' : 'h-5.5 w-10',
        checked ? 'bg-[#34C759]' : 'bg-black/[0.16]'
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.22)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
          size === 'sm' ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5',
          checked
            ? size === 'sm'
              ? 'translate-x-[16px]'
              : 'translate-x-[20px]'
            : 'translate-x-[2px]'
        )}
      />
    </button>
  );
}

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClassName?: string;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClassName = 'max-w-lg',
}: ModalProps): React.ReactElement | null {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-3 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'animate-mac-modal mac-popover flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-2xl border border-black/[0.08]',
          maxWidthClassName
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.06] bg-white/60 px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
              {title}
            </h3>
            {description && (
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6E6E73]">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/[0.05] text-[#6E6E73] transition-colors hover:bg-black/[0.1] hover:text-[#1D1D1F]"
            aria-label="关闭弹窗"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="workbench-scroll flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  side?: 'left' | 'right';
  widthClassName?: string;
  children: React.ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  description,
  side = 'right',
  widthClassName = 'max-w-xl',
  children,
}: DrawerProps): React.ReactElement | null {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={cn(
        'no-print fixed inset-0 z-50 flex bg-black/25 backdrop-blur-[4px]',
        side === 'right' ? 'justify-end' : 'justify-start'
      )}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'animate-mac-drawer-right mac-drawer-surface flex h-full w-full flex-col border-l border-black/[0.08] shadow-[-16px_0_48px_-12px_rgba(15,23,42,0.2)]',
          widthClassName
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.06] bg-white/70 px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
              {title}
            </h3>
            {description && (
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6E6E73]">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/[0.05] text-[#6E6E73] transition-colors hover:bg-black/[0.1] hover:text-[#1D1D1F]"
            aria-label="关闭抽屉"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="workbench-scroll flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
