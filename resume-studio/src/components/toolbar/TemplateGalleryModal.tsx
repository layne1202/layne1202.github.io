'use client';

import React, { useMemo, useState } from 'react';
import { Check, LayoutGrid, Palette, Search, Sparkles, Wand2, X } from 'lucide-react';
import {
  TEMPLATE_CATALOG,
  TEMPLATE_CATEGORIES,
  type TemplateCategory,
  type TemplateMetadata,
} from '@/components/templates/templateCatalog';
import { Modal } from '@/components/ui/primitives';
import { cn, getClashAccentHex, hexToRgba, normalizeHex } from '@/lib/utils';
import type { TemplateId } from '@/types/resume';

interface TemplateGalleryModalProps {
  open: boolean;
  onClose: () => void;
  activeTemplateId: TemplateId;
  currentColor: string;
  onSelectTemplate: (
    templateId: TemplateId,
    applyRecommendedColor?: string,
    autoOptimize?: boolean
  ) => void;
}

function MiniBodyLines({
  color,
  count = 2,
  pillHeading = false,
  leftBarHeading = false,
  greyBarHeading = false,
  clashAccent,
  monochrome = false,
}: {
  color: string;
  count?: number;
  pillHeading?: boolean;
  leftBarHeading?: boolean;
  greyBarHeading?: boolean;
  clashAccent?: string;
  monochrome?: boolean;
}): React.ReactElement {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-1">
          {pillHeading ? (
            <div className="flex items-center gap-1">
              <div className="h-2 w-10 rounded-full" style={{ backgroundColor: color }} />
              <div className="h-[1px] flex-1" style={{ backgroundColor: hexToRgba(color, 0.3) }} />
            </div>
          ) : clashAccent ? (
            <div
              className="flex items-end"
              style={{ borderBottom: `1.5px solid ${clashAccent}` }}
            >
              <div
                className="h-2.5 w-10"
                style={{
                  backgroundColor: color,
                  clipPath: 'polygon(0 0, 82% 0, 100% 100%, 0 100%)',
                }}
              />
              <div
                className="-ml-0.5 h-2.5 w-1.5 skew-x-[16deg]"
                style={{ backgroundColor: clashAccent }}
              />
            </div>
          ) : greyBarHeading ? (
            <div className="flex h-2.5 w-full items-center bg-slate-100">
              <div className="h-full w-9" style={{ backgroundColor: color }} />
            </div>
          ) : leftBarHeading ? (
            <div
              className="flex items-center gap-1 rounded-r-[1px] py-0.5 pl-1"
              style={{
                backgroundColor: hexToRgba(color, 0.09),
                borderLeft: `2px solid ${color}`,
              }}
            >
              <div className="h-1 w-9 rounded-xs" style={{ backgroundColor: color }} />
            </div>
          ) : (
            <div
              className="pb-0.5"
              style={{
                borderBottom: monochrome ? '1.5px solid #111827' : `1px solid ${color}`,
              }}
            >
              <div
                className="h-1.5 w-10 rounded-xs"
                style={{ backgroundColor: monochrome ? '#111827' : color }}
              />
            </div>
          )}
          <div className="flex justify-between">
            <div className="h-1 w-14 rounded-xs bg-slate-500" />
            <div className="h-1 w-7 rounded-xs bg-slate-300" />
          </div>
          <div className="h-1 w-full rounded-xs bg-slate-200" />
          <div className="h-1 w-10/12 rounded-xs bg-slate-200" />
        </div>
      ))}
    </div>
  );
}

/**
 * High-fidelity live A4 wireframe preview tailored individually for all 24 templates.
 */
function TemplateMiniatureThumb({
  templateId,
  color,
}: {
  templateId: TemplateId;
  color: string;
}): React.ReactElement {
  const c = normalizeHex(color);
  const clash = getClashAccentHex(c);
  const frameClass =
    'relative aspect-[210/278] w-full overflow-hidden rounded-lg border border-slate-200/90 bg-white shadow-xs select-none';

  // 1. Academic
  if (templateId === 'academic') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="relative mb-2.5 flex flex-col items-center pb-1.5">
          <div className="h-2.5 w-12 rounded-xs bg-slate-800" />
          <div className="mt-1 h-1 w-20 rounded-xs bg-slate-400" />
          <div className="mt-1 h-1 w-24 rounded-xs bg-slate-300" />
          <div className="absolute top-0 right-0 h-8 w-6 rounded-[2px] border border-slate-300 bg-slate-100" />
        </div>
        <MiniBodyLines color={c} count={3} />
      </div>
    );
  }

  // 2. Formal Badge (YC idx 5)
  if (templateId === 'formal-badge') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="mb-2 flex items-start gap-2">
          <div className="h-8 w-6 shrink-0 rounded-[2px] border border-slate-300 bg-slate-100" />
          <div className="flex-1 space-y-1">
            <div className="flex items-start justify-between">
              <div className="h-2 w-10 rounded-xs bg-slate-800" />
              <div className="px-1.5 py-0.5 text-[6px] font-bold text-white" style={{ backgroundColor: c }}>
                简历
              </div>
            </div>
            <div className="h-1 w-full rounded-xs bg-slate-300" />
            <div className="h-1 w-4/5 rounded-xs bg-slate-300" />
          </div>
        </div>
        <div className="mb-2 h-[2.5px] w-full" style={{ backgroundColor: c }} />
        <MiniBodyLines color={c} count={3} greyBarHeading />
      </div>
    );
  }

  // 3. Minimal Grid
  if (templateId === 'minimal-grid') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div
          className="mb-2.5 flex items-start justify-between gap-2 pb-2"
          style={{ borderBottom: `1.5px solid ${c}` }}
        >
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-1.5">
              <div className="h-2 w-10 rounded-xs bg-slate-800" />
              <div className="h-1.5 w-10 rounded-xs" style={{ backgroundColor: c }} />
            </div>
            <div className="grid grid-cols-2 gap-1 pt-0.5">
              <div className="h-1 rounded-xs bg-slate-300" />
              <div className="h-1 rounded-xs bg-slate-300" />
              <div className="h-1 rounded-xs bg-slate-300" />
              <div className="h-1 rounded-xs bg-slate-300" />
            </div>
          </div>
          <div className="h-8 w-6 shrink-0 rounded-[2px] border border-slate-300 bg-slate-100" />
        </div>
        <MiniBodyLines color={c} count={3} leftBarHeading />
      </div>
    );
  }

  // 4. Capsule Banner
  if (templateId === 'capsule-banner') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="mb-2 flex items-center gap-1.5">
          <div className="h-4 w-20 rounded-r-full" style={{ backgroundColor: c }} />
          <div className="h-[1px] flex-1" style={{ backgroundColor: hexToRgba(c, 0.3) }} />
        </div>
        <div className="mb-2.5 flex items-start justify-between">
          <div className="space-y-1">
            <div className="h-2 w-12 rounded-xs" style={{ backgroundColor: c }} />
            <div className="h-1 w-20 rounded-xs bg-slate-300" />
          </div>
          <div className="h-7 w-5.5 rounded-[2px] border border-slate-300 bg-slate-100" />
        </div>
        <MiniBodyLines color={c} count={3} pillHeading />
      </div>
    );
  }

  // 5. Dual Header
  if (templateId === 'dual-header') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="mb-1 flex items-baseline justify-between">
          <div className="h-2 w-14 rounded-xs" style={{ backgroundColor: c }} />
          <div className="h-1 w-10 rounded-xs bg-slate-300" />
        </div>
        <div className="mb-2.5 flex h-[2.5px] w-full">
          <div className="w-3/4" style={{ backgroundColor: c }} />
          <div className="w-1/4 bg-[#C89B54]" />
        </div>
        <div className="mb-2.5 flex justify-between">
          <div className="space-y-1">
            <div className="h-2 w-10 rounded-xs bg-slate-800" />
            <div className="h-1 w-20 rounded-xs bg-slate-300" />
          </div>
          <div className="h-7 w-5.5 rounded-[2px] border border-slate-300 bg-slate-100" />
        </div>
        <MiniBodyLines color={c} count={3} />
      </div>
    );
  }

  // 6. Slashed Flag
  if (templateId === 'slashed-flag') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="mb-1.5 flex items-center justify-between">
          <div className="h-3 w-12" style={{ backgroundColor: c }} />
          <div className="h-7 w-5.5 rounded-[2px] border border-slate-300 bg-slate-100" />
        </div>
        <div className="ml-1 space-y-2 border-l border-slate-200 pl-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1">
              <div className="flex items-center border-b" style={{ borderColor: hexToRgba(c, 0.35) }}>
                <div
                  className="-ml-3 h-3 w-12"
                  style={{
                    backgroundColor: c,
                    clipPath: 'polygon(0 0, 82% 0, 100% 100%, 0 100%)',
                  }}
                />
              </div>
              <div className="h-1 w-full rounded-xs bg-slate-200" />
              <div className="h-1 w-5/6 rounded-xs bg-slate-200" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 7. Wall Street
  if (templateId === 'wall-street') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="mb-2.5 border-b-[1.5px] border-slate-900 pb-2 text-center">
          <div className="mx-auto h-2.5 w-16 rounded-xs bg-slate-900" />
          <div className="mx-auto mt-1 h-1 w-24 rounded-xs bg-slate-400" />
        </div>
        <MiniBodyLines color="#111827" count={3} monochrome />
      </div>
    );
  }

  // 8. Modern Banner
  if (templateId === 'modern') {
    return (
      <div className={cn(frameClass, 'flex flex-col')}>
        <div className="flex items-center justify-between px-3 py-3" style={{ backgroundColor: c }}>
          <div className="space-y-1">
            <div className="h-2.5 w-12 rounded-xs bg-white" />
            <div className="h-1 w-18 rounded-xs bg-white/75" />
            <div className="h-1 w-14 rounded-xs bg-white/55" />
          </div>
          <div className="h-8 w-6 rounded-[2px] border border-white/80 bg-white/25" />
        </div>
        <div className="flex-1 p-3">
          <MiniBodyLines color={c} count={3} leftBarHeading />
        </div>
      </div>
    );
  }

  // 9. Diagonal Banner
  if (templateId === 'diagonal-banner') {
    return (
      <div className={cn(frameClass, 'flex flex-col')}>
        <div
          className="relative flex items-center justify-between px-3 pt-2.5 pb-4"
          style={{ backgroundColor: c }}
        >
          <div className="space-y-1">
            <div className="h-2.5 w-12 rounded-xs bg-white" />
            <div className="h-1 w-20 rounded-xs bg-white/75" />
            <div className="h-1 w-16 rounded-xs bg-white/60" />
          </div>
          <div className="h-8 w-6 rounded-[2px] border border-white/80 bg-white/25" />
          <svg
            viewBox="0 0 100 14"
            preserveAspectRatio="none"
            className="absolute right-0 bottom-0 left-0 h-3 w-full"
          >
            <polygon points="0,14 100,0 100,14" fill="#ffffff" />
          </svg>
        </div>
        <div className="flex-1 space-y-2 p-3 pt-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1">
              <div className="flex items-center gap-1.5">
                <div className="h-3 w-3 rounded-full" style={{ backgroundColor: c }} />
                <div className="h-1.5 w-10 rounded-xs" style={{ backgroundColor: c }} />
                <div className="h-[1px] flex-1 bg-slate-200" />
              </div>
              <div className="ml-1.5 space-y-1 border-l border-slate-200 pl-2">
                <div className="h-1 w-full rounded-xs bg-slate-200" />
                <div className="h-1 w-4/5 rounded-xs bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 10. Banner Split (20/80)
  if (templateId === 'banner-split') {
    return (
      <div className={cn(frameClass, 'flex flex-col')}>
        <div className="flex items-center justify-between px-3 py-2.5" style={{ backgroundColor: c }}>
          <div className="space-y-1">
            <div className="h-2.5 w-12 rounded-xs bg-white" />
            <div className="h-1 w-24 rounded-xs bg-white/75" />
          </div>
          <div className="h-7 w-5.5 rounded-[2px] border border-white/80 bg-white/25" />
        </div>
        <div className="flex-1 divide-y divide-slate-200 px-3 py-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-[24%_76%] gap-2 py-2 first:pt-1">
              <div>
                <div className="h-1.5 w-7 rounded-xs" style={{ backgroundColor: c }} />
                <div className="mt-1 h-[1.5px] w-4 rounded-full" style={{ backgroundColor: c }} />
              </div>
              <div className="space-y-1">
                <div className="h-1 w-full rounded-xs bg-slate-400" />
                <div className="h-1 w-full rounded-xs bg-slate-200" />
                <div className="h-1 w-4/5 rounded-xs bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 11. Top Accent Clean
  if (templateId === 'top-accent-clean') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="mb-2.5 h-2.5 w-full" style={{ backgroundColor: c }} />
        <div className="mb-2.5 flex items-center gap-2 border-b border-slate-200 pb-2">
          <div className="pr-2" style={{ borderRight: `1.5px solid ${c}` }}>
            <div className="h-2.5 w-10 rounded-xs" style={{ backgroundColor: c }} />
            <div className="mt-1 h-1 w-8 rounded-xs bg-slate-400" />
          </div>
          <div className="flex-1 space-y-1">
            <div className="h-1 w-full rounded-xs bg-slate-300" />
            <div className="h-1 w-4/5 rounded-xs bg-slate-300" />
          </div>
          <div className="h-7 w-5.5 rounded-[2px] border border-slate-300 bg-slate-100" />
        </div>
        <MiniBodyLines color={c} count={3} />
      </div>
    );
  }

  // 12. Executive (Dark Left Sidebar)
  if (templateId === 'executive') {
    return (
      <div className={cn(frameClass, 'grid grid-cols-[31%_69%]')}>
        <div className="flex flex-col items-center gap-1.5 p-2" style={{ backgroundColor: c }}>
          <div className="h-8 w-6 rounded-[2px] border border-white/80 bg-white/25" />
          <div className="h-2 w-10 rounded-xs bg-white" />
          <div className="h-1 w-11 rounded-xs bg-white/60" />
          <div className="mt-2 h-1 w-full rounded-xs bg-white/40" />
          <div className="h-1 w-4/5 rounded-xs bg-white/30" />
          <div className="mt-2 h-1 w-full rounded-xs bg-white/40" />
          <div className="h-1 w-3/4 rounded-xs bg-white/30" />
        </div>
        <div className="p-2.5">
          <MiniBodyLines color={c} count={3} />
        </div>
      </div>
    );
  }

  // 13. Clash Executive
  if (templateId === 'clash-executive') {
    return (
      <div className={cn(frameClass, 'grid grid-cols-[31%_69%]')}>
        <div className="flex flex-col items-center gap-1.5 p-2" style={{ backgroundColor: c }}>
          <div className="h-8 w-6 rounded-[2px] border border-white/80 bg-white/25" />
          <div className="h-2 w-10 rounded-xs bg-white" />
          <div className="mt-1.5 w-full border-y border-white/40 py-0.5">
            <div className="mx-auto h-1 w-8 bg-white/80" />
          </div>
          <div className="h-1 w-full rounded-xs bg-white/45" />
          <div className="h-1 w-4/5 rounded-xs bg-white/35" />
        </div>
        <div className="p-2.5">
          <MiniBodyLines color={c} count={3} clashAccent={clash} />
        </div>
      </div>
    );
  }

  // 14. Deep Icon Sidebar
  if (templateId === 'deep-icon-sidebar') {
    return (
      <div className={cn(frameClass, 'grid grid-cols-[29%_71%]')}>
        <div className="flex flex-col items-center gap-1.5 p-2" style={{ backgroundColor: c }}>
          <div className="h-8 w-6 rounded-[2px] border border-white/80 bg-white/25" />
          <div className="mt-1.5 w-full space-y-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-1">
                <div className="h-2 w-2 rounded-full bg-white/40" />
                <div className="h-1 flex-1 rounded-xs bg-white/55" />
              </div>
            ))}
          </div>
          <div className="mt-2 h-1 w-full rounded-xs bg-white/35" />
          <div className="h-1 w-3/4 rounded-xs bg-white/35" />
        </div>
        <div className="p-2.5">
          <div className="mb-2 border-b-[1.5px] pb-1.5" style={{ borderColor: c }}>
            <div className="h-2.5 w-14 rounded-xs" style={{ backgroundColor: c }} />
            <div className="mt-1 h-1 w-16 rounded-xs bg-slate-400" />
          </div>
          <MiniBodyLines color={c} count={3} />
        </div>
      </div>
    );
  }

  // 15. Right Sidebar
  if (templateId === 'right-sidebar') {
    return (
      <div className={cn(frameClass, 'grid grid-cols-[68%_32%]')}>
        <div className="p-2.5">
          <div className="mb-2 border-b-[1.5px] pb-1.5" style={{ borderColor: c }}>
            <div className="h-2.5 w-14 rounded-xs" style={{ backgroundColor: c }} />
            <div className="mt-1 h-1 w-16 rounded-xs bg-slate-400" />
          </div>
          <MiniBodyLines color={c} count={3} />
        </div>
        <div
          className="flex flex-col items-center gap-1.5 border-l border-slate-200 p-2"
          style={{ backgroundColor: hexToRgba(c, 0.08) }}
        >
          <div className="h-8 w-6 rounded-[2px] border border-slate-300 bg-white" />
          <div className="mt-1 h-1 w-full rounded-xs" style={{ backgroundColor: c }} />
          <div className="h-1 w-full rounded-xs bg-slate-300" />
          <div className="h-1 w-4/5 rounded-xs bg-slate-300" />
          <div className="mt-2 h-1 w-full rounded-xs" style={{ backgroundColor: c }} />
          <div className="h-1 w-3/4 rounded-xs bg-slate-300" />
        </div>
      </div>
    );
  }

  // 16. Two Column (Light Sidebar)
  if (templateId === 'two-column') {
    return (
      <div className={cn(frameClass, 'grid grid-cols-[30%_70%]')}>
        <div
          className="flex flex-col items-center gap-1.5 p-2"
          style={{ backgroundColor: hexToRgba(c, 0.08), borderTop: `2.5px solid ${c}` }}
        >
          <div className="h-8 w-6 rounded-[2px] border border-slate-300 bg-white" />
          <div className="h-2 w-10 rounded-xs bg-slate-800" />
          <div className="h-1 w-full rounded-xs bg-slate-300" />
          <div className="h-1 w-4/5 rounded-xs bg-slate-300" />
          <div className="mt-2 h-1 w-full rounded-xs" style={{ backgroundColor: c }} />
          <div className="h-1 w-4/5 rounded-xs bg-slate-300" />
        </div>
        <div className="p-2.5">
          <MiniBodyLines color={c} count={3} />
        </div>
      </div>
    );
  }

  // 17. Folded Ribbon (YC idx 19)
  if (templateId === 'folded-ribbon') {
    return (
      <div className={cn(frameClass, 'grid grid-cols-[32%_68%]')}>
        <div className="flex flex-col items-center gap-1.5 bg-[#f1f3f6] p-2">
          <div className="h-8 w-6 rounded-[2px] border border-slate-300 bg-white" />
          <div className="h-2 w-10 rounded-xs bg-slate-800" />
          <div className="h-1 w-full rounded-xs bg-slate-300" />
          <div className="h-1 w-4/5 rounded-xs bg-slate-300" />
          <div className="mt-2 h-1 w-full rounded-xs" style={{ backgroundColor: c }} />
          <div className="h-1 w-3/4 rounded-xs bg-slate-300" />
        </div>
        <div className="space-y-2.5 p-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1">
              <div
                className="-ml-4 h-3 w-14"
                style={{
                  backgroundColor: c,
                  clipPath: 'polygon(0 0, 100% 0, 88% 50%, 100% 100%, 0 100%)',
                }}
              />
              <div className="h-1 w-full rounded-xs bg-slate-200" />
              <div className="h-1 w-5/6 rounded-xs bg-slate-200" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 18. Chevron Sidebar (YC idx 18)
  if (templateId === 'chevron-sidebar') {
    return (
      <div className={cn(frameClass, 'grid grid-cols-[32%_68%]')}>
        <div className="flex flex-col items-center gap-1.5 border-r border-slate-200 p-2">
          <div
            className="h-8 w-8 rounded-full border bg-slate-100"
            style={{ borderColor: c }}
          />
          <div className="h-2 w-10 rounded-xs bg-slate-800" />
          <div
            className="h-2.5 w-full"
            style={{
              backgroundColor: c,
              clipPath: 'polygon(0 0, 100% 0, 92% 50%, 100% 100%, 0 100%, 8% 50%)',
            }}
          />
          <div className="h-1 w-full rounded-xs bg-slate-300" />
          <div className="h-1 w-4/5 rounded-xs bg-slate-300" />
          <div
            className="mt-1 h-2.5 w-full"
            style={{
              backgroundColor: c,
              clipPath: 'polygon(0 0, 100% 0, 92% 50%, 100% 100%, 0 100%, 8% 50%)',
            }}
          />
          <div className="h-1 w-4/5 rounded-xs bg-slate-300" />
        </div>
        <div className="p-2.5">
          <MiniBodyLines color={c} count={3} />
        </div>
      </div>
    );
  }

  // 19. Notched Sidebar (YC idx 33)
  if (templateId === 'notched-sidebar') {
    return (
      <div className={cn(frameClass, 'flex flex-col')}>
        <div className="flex h-3.5 items-center justify-center" style={{ backgroundColor: c }}>
          <div className="h-2.5 w-14 bg-white" />
        </div>
        <div className="grid flex-1 grid-cols-[31%_69%]">
          <div className="flex flex-col items-center gap-1.5 bg-[#f1f3f6] p-2">
            <div className="h-7 w-5.5 rounded-[2px] border border-slate-300 bg-white" />
            <div className="h-1.5 w-9 rounded-xs" style={{ backgroundColor: c }} />
            <div className="h-2.5 w-full border" style={{ borderColor: c }} />
            <div className="h-1 w-full rounded-xs bg-slate-300" />
            <div className="h-2.5 w-full border" style={{ borderColor: c }} />
            <div className="h-1 w-4/5 rounded-xs bg-slate-300" />
          </div>
          <div className="p-2.5">
            <MiniBodyLines color={c} count={3} />
          </div>
        </div>
      </div>
    );
  }

  // 20. Diamond Timeline (YC idx 16)
  if (templateId === 'diamond-timeline') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="mb-2.5 flex justify-between">
          <div className="space-y-1">
            <div className="h-2.5 w-12 rounded-xs" style={{ backgroundColor: c }} />
            <div className="h-1 w-20 rounded-xs bg-slate-300" />
          </div>
          <div className="h-7 w-5.5 rounded-[2px] border border-slate-300 bg-slate-100" />
        </div>
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-[26%_74%]">
              <div className="pr-2 text-right">
                <div className="ml-auto h-1.5 w-8 rounded-xs" style={{ backgroundColor: c }} />
                <div className="mt-2 ml-auto h-1 w-7 rounded-xs bg-slate-300" />
              </div>
              <div className="relative border-l pl-2.5" style={{ borderColor: c }}>
                <div
                  className="absolute top-0 -left-[4px] h-2 w-2 rounded-[1px]"
                  style={{ backgroundColor: c }}
                />
                <div
                  className="absolute top-3.5 -left-[3px] h-1.5 w-1.5 rotate-45"
                  style={{ backgroundColor: c }}
                />
                <div className="mt-0.5 h-[1px] w-full bg-slate-200" />
                <div className="mt-2 h-1 w-full rounded-xs bg-slate-400" />
                <div className="mt-1 h-1 w-4/5 rounded-xs bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 21. Boxed Timeline (YC idx 29)
  if (templateId === 'boxed-timeline') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="mb-2.5 flex items-start gap-2">
          <div className="h-7 w-5.5 rounded-[2px] border border-slate-300 bg-slate-100" />
          <div className="flex-1 space-y-1">
            <div className="h-2.5 w-12 rounded-xs" style={{ backgroundColor: c }} />
            <div className="h-1 w-full rounded-xs bg-slate-300" />
          </div>
        </div>
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-[28%_72%]">
              <div className="pr-2.5">
                <div className="h-3 w-full border" style={{ borderColor: c }} />
              </div>
              <div className="relative border-l-[1.5px] pl-3" style={{ borderColor: c }}>
                <div
                  className="absolute top-0 -left-[6px] h-2.5 w-2.5 rounded-full border border-white"
                  style={{ backgroundColor: c }}
                />
                <div className="mt-1 h-1 w-full rounded-xs bg-slate-400" />
                <div className="mt-1 h-1 w-5/6 rounded-xs bg-slate-200" />
                <div className="mt-1 h-1 w-3/4 rounded-xs bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 22. Icon Spine (YC idx 32)
  if (templateId === 'icon-spine') {
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="mb-2.5 flex justify-between">
          <div className="space-y-1">
            <div className="h-2.5 w-12 rounded-xs" style={{ backgroundColor: c }} />
            <div className="h-1 w-20 rounded-xs bg-slate-300" />
          </div>
          <div className="h-7 w-5.5 rounded-[2px] border border-slate-300 bg-slate-100" />
        </div>
        <div className="ml-2 space-y-2.5 border-l pl-3" style={{ borderColor: hexToRgba(c, 0.5) }}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="relative space-y-1">
              <div
                className="absolute top-0 -left-[18px] h-3 w-3 rounded-full"
                style={{ backgroundColor: c }}
              />
              <div className="h-1.5 w-10 rounded-xs" style={{ backgroundColor: c }} />
              <div className="h-1 w-full rounded-xs bg-slate-200" />
              <div className="h-1 w-5/6 rounded-xs bg-slate-200" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 23. Table Grid (YC idx 35)
  if (templateId === 'table-grid') {
    const tint = hexToRgba(c, 0.11);
    return (
      <div className={cn(frameClass, 'p-3')}>
        <div className="mx-auto mb-2 h-2.5 w-12 rounded-xs" style={{ backgroundColor: c }} />
        <div className="border border-slate-300">
          {/* Top info table */}
          <div className="grid grid-cols-[20%_28%_20%_14%_18%] border-b border-slate-300">
            <div className="space-y-1 border-r border-slate-300 p-1" style={{ backgroundColor: tint }}>
              <div className="h-1 bg-slate-400" />
              <div className="h-1 bg-slate-400" />
              <div className="h-1 bg-slate-400" />
            </div>
            <div className="space-y-1 border-r border-slate-300 p-1">
              <div className="h-1 bg-slate-300" />
              <div className="h-1 bg-slate-300" />
              <div className="h-1 bg-slate-300" />
            </div>
            <div className="space-y-1 border-r border-slate-300 p-1" style={{ backgroundColor: tint }}>
              <div className="h-1 bg-slate-400" />
              <div className="h-1 bg-slate-400" />
              <div className="h-1 bg-slate-400" />
            </div>
            <div className="space-y-1 border-r border-slate-300 p-1">
              <div className="h-1 bg-slate-300" />
              <div className="h-1 bg-slate-300" />
              <div className="h-1 bg-slate-300" />
            </div>
            <div className="flex items-center justify-center p-0.5">
              <div className="h-6 w-4.5 bg-slate-200" />
            </div>
          </div>
          {/* Section rows */}
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-[20%_80%] border-b border-slate-300 last:border-b-0">
              <div
                className="flex items-center justify-center border-r border-slate-300 p-1"
                style={{ backgroundColor: tint }}
              >
                <div className="h-1.5 w-6 rounded-xs" style={{ backgroundColor: c }} />
              </div>
              <div className="space-y-1 p-1.5">
                <div className="h-1 w-full rounded-xs bg-slate-300" />
                <div className="h-1 w-5/6 rounded-xs bg-slate-200" />
                <div className="h-1 w-3/4 rounded-xs bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 24. Framed Artistic
  return (
    <div className={cn(frameClass, 'p-2')}>
      <div
        className="relative flex h-full w-full flex-col overflow-hidden border p-2.5"
        style={{ borderColor: hexToRgba(c, 0.5) }}
      >
        <div
          className="absolute top-0 left-1/2 h-1.5 w-10 -translate-x-1/2"
          style={{
            backgroundColor: c,
            clipPath: 'polygon(0 0, 100% 0, 88% 100%, 12% 100%)',
          }}
        />
        <div
          className="absolute -top-3 -right-3 h-12 w-12 rounded-full"
          style={{ backgroundColor: hexToRgba(c, 0.14) }}
        />
        <div className="relative z-10 mb-2 flex justify-between border-b border-slate-200 pb-1.5">
          <div className="space-y-1">
            <div className="h-2.5 w-12 rounded-xs bg-slate-800" />
            <div className="h-1 w-18 rounded-xs bg-slate-300" />
          </div>
          <div className="h-7 w-5.5 rounded-[2px] border border-slate-300 bg-white" />
        </div>
        <MiniBodyLines color={c} count={3} pillHeading />
        <div
          className="absolute bottom-0 left-1/2 h-1.5 w-10 -translate-x-1/2"
          style={{
            backgroundColor: c,
            clipPath: 'polygon(12% 0, 88% 0, 100% 100%, 0 100%)',
          }}
        />
      </div>
    </div>
  );
}

const SCENARIO_PRESETS: ReadonlyArray<{ id: string; label: string; query: string }> = [
  { id: 'research', label: '科研院所 / 申博', query: '科研' },
  { id: 'soe', label: '国企 / 事业编', query: '国企' },
  { id: 'quant', label: '量化 / 投行', query: '量化' },
  { id: 'dense', label: '多经历一页', query: '多经历' },
];

export function TemplateGalleryModal({
  open,
  onClose,
  activeTemplateId,
  currentColor,
  onSelectTemplate,
}: TemplateGalleryModalProps): React.ReactElement {
  const [category, setCategory] = useState<TemplateCategory>('all');
  const [layoutFilter, setLayoutFilter] = useState<'all' | 'single' | 'double'>('all');
  const [query, setQuery] = useState<string>('');
  const [useCuratedColors, setUseCuratedColors] = useState<boolean>(false);
  const [autoOptimizeOnSelect, setAutoOptimizeOnSelect] = useState<boolean>(true);

  const categoryCounts = useMemo(() => {
    const counts: Record<TemplateCategory, number> = {
      all: TEMPLATE_CATALOG.length,
      classic: 0,
      banner: 0,
      'sidebar-dark': 0,
      'sidebar-light': 0,
      timeline: 0,
      formal: 0,
    };
    TEMPLATE_CATALOG.forEach((item) => {
      counts[item.category] += 1;
    });
    return counts;
  }, []);

  const filteredTemplates = useMemo<ReadonlyArray<TemplateMetadata>>(() => {
    const q = query.trim().toLowerCase();
    return TEMPLATE_CATALOG.filter((tpl) => {
      if (category !== 'all' && tpl.category !== category) return false;
      if (layoutFilter !== 'all' && tpl.layout !== layoutFilter) return false;
      if (!q) return true;
      const haystack = `${tpl.name} ${tpl.enName} ${tpl.description} ${tpl.tags.join(' ')}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [category, layoutFilter, query]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`精选简历模板库（${TEMPLATE_CATALOG.length} 套免费无水印版式）`}
      description="涵盖学术科研、国企表格、量化极简、现代横幅与深浅双栏全谱系；支持切换后一键闭环重排"
      maxWidthClassName="max-w-5xl"
    >
      {/* Top Filter & Search Controls */}
      <div className="mb-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Category Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {TEMPLATE_CATEGORIES.map((cat) => {
              const selected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={cn(
                    'cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-all duration-150',
                    selected
                      ? 'bg-[#0071E3] text-white shadow-[0_2px_6px_-2px_rgba(0,113,227,0.45)]'
                      : 'bg-black/[0.045] text-[#424245] hover:bg-black/[0.08] hover:text-[#1D1D1F]'
                  )}
                >
                  {cat.label}
                  <span
                    className={cn(
                      'ml-1 text-[10px] tabular-nums',
                      selected ? 'text-white/80' : 'text-[#86868B]'
                    )}
                  >
                    {categoryCounts[cat.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜风格/场景，如：科研、国企、量化"
              className="w-full rounded-[9px] border border-black/[0.08] bg-black/[0.03] py-1.5 pr-7 pl-8 text-xs text-[#1D1D1F] placeholder:text-[#86868B] transition-all focus:border-[#0071E3] focus:bg-white focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-[#86868B] hover:text-[#1D1D1F]"
                aria-label="清空模板搜索"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Sub-Controls: Layout Toggle + Quick Scenario Chips + Smart Auto-Optimize & Color Sync */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.07] bg-[#F5F5F7]/85 px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <LayoutGrid className="h-3.5 w-3.5 text-[#86868B]" />
              <div className="flex items-center rounded-[8px] bg-black/[0.06] p-0.5">
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'single', label: '单栏' },
                    { id: 'double', label: '双栏/轴线' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayoutFilter(opt.id)}
                    className={cn(
                      'cursor-pointer rounded-[6px] px-2 py-0.5 text-[10.5px] font-medium transition-all duration-150',
                      layoutFilter === opt.id
                        ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <span className="hidden h-3.5 w-[1px] bg-black/[0.1] md:inline-block" />

            <div className="flex flex-wrap items-center gap-1">
              {SCENARIO_PRESETS.map((sc) => {
                const isSelected = query === sc.query;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setCategory('all');
                      setLayoutFilter('all');
                      setQuery(isSelected ? '' : sc.query);
                    }}
                    className={cn(
                      'cursor-pointer rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors',
                      isSelected
                        ? 'border-[#0071E3] bg-[#0071E3]/10 text-[#0071E3]'
                        : 'border-black/[0.08] bg-white text-[#515154] hover:border-[#0071E3]/35 hover:text-[#0071E3]'
                    )}
                  >
                    {sc.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-1.5 text-[#424245] select-none">
              <input
                type="checkbox"
                checked={autoOptimizeOnSelect}
                onChange={(e) => setAutoOptimizeOnSelect(e.target.checked)}
                className="h-3.5 w-3.5 cursor-pointer rounded accent-[#5E5CE6]"
              />
              <Wand2 className="h-3.5 w-3.5 text-[#5E5CE6]" />
              <span>切换后自动重排</span>
            </label>

            <label className="flex cursor-pointer items-center gap-1.5 text-[#424245] select-none">
              <input
                type="checkbox"
                checked={useCuratedColors}
                onChange={(e) => setUseCuratedColors(e.target.checked)}
                className="h-3.5 w-3.5 cursor-pointer rounded accent-[#0071E3]"
              />
              <Palette className="h-3.5 w-3.5 text-[#0071E3]" />
              <span>同步推荐配色</span>
            </label>
          </div>
        </div>
      </div>

      {/* 4-Column Responsive Visual Grid */}
      {filteredTemplates.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.1] bg-black/[0.015] py-14 text-center">
          <Sparkles className="mb-2 h-6 w-6 text-[#86868B]/60" />
          <p className="text-xs font-medium text-[#515154]">未找到匹配的模板</p>
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setLayoutFilter('all');
              setQuery('');
            }}
            className="mt-2 cursor-pointer text-xs font-medium text-[#0071E3] hover:underline"
          >
            重置筛选条件
          </button>
        </div>
      ) : (
        <div className="workbench-scroll grid max-h-[60vh] grid-cols-1 gap-3.5 overflow-y-auto pr-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {filteredTemplates.map((tpl) => {
            const active = activeTemplateId === tpl.id;
            const previewColor = useCuratedColors ? tpl.recommendedColor : currentColor;

            return (
              <div
                key={tpl.id}
                onClick={() => {
                  onSelectTemplate(
                    tpl.id,
                    useCuratedColors ? tpl.recommendedColor : undefined,
                    autoOptimizeOnSelect && !active
                  );
                  onClose();
                }}
                className={cn(
                  'group relative flex cursor-pointer flex-col rounded-2xl border p-2.5 transition-all duration-150',
                  active
                    ? 'border-[#0071E3] bg-[#0071E3]/[0.05] ring-2 ring-[#0071E3]/20'
                    : 'border-black/[0.08] bg-[#FBFBFD] hover:border-[#0071E3]/45 hover:bg-white hover:shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)]'
                )}
              >
                {/* Miniature Live Wireframe + Hover CTA */}
                <div className="relative">
                  <TemplateMiniatureThumb templateId={tpl.id} color={previewColor} />

                  {/* Badge */}
                  {tpl.badge && (
                    <span
                      className={cn(
                        'absolute top-2 left-2 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white shadow-xs',
                        tpl.badge === '热门'
                          ? 'bg-[#FF3B30]'
                          : tpl.badge === '国企'
                            ? 'bg-[#D97706]'
                            : tpl.badge === '投行'
                              ? 'bg-[#1D1D1F]'
                              : tpl.badge === '创意'
                                ? 'bg-[#5E5CE6]'
                                : 'bg-[#0071E3]'
                      )}
                    >
                      {tpl.badge}
                    </span>
                  )}

                  {/* Active Checkmark */}
                  {active && (
                    <span className="absolute top-2 right-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0071E3] text-white shadow-sm">
                      <Check className="h-3 w-3" />
                    </span>
                  )}

                  {/* Smooth Hover CTA Overlay */}
                  <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/0 opacity-0 transition-all duration-150 group-hover:bg-black/20 group-hover:opacity-100">
                    <span className="rounded-full bg-[#0071E3] px-3 py-1 text-[11px] font-semibold text-white shadow-md">
                      {active ? '当前使用中' : autoOptimizeOnSelect ? '切换并自动排版' : '一键更换模板'}
                    </span>
                  </div>
                </div>

                {/* Template Meta */}
                <div className="mt-2.5 flex flex-1 flex-col">
                  <div className="flex items-center justify-between gap-1">
                    <h4 className="truncate text-xs font-semibold text-[#1D1D1F]">{tpl.name}</h4>
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: tpl.recommendedColor }}
                      title={`推荐配色 ${tpl.recommendedColor}`}
                    />
                  </div>

                  <div className="mt-1 flex flex-wrap gap-1">
                    {tpl.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[9.5px] font-medium text-[#515154]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-[10px] leading-relaxed text-[#6E6E73]">
                    {tpl.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
