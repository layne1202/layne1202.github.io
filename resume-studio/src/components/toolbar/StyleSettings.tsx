'use client';

import React, { useEffect, useState } from 'react';
import { Palette, RotateCcw, SlidersHorizontal, Type } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { cn, normalizeHex } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import { COLOR_PRESETS, type FontFamily, type TemplateId, type ThemeConfig } from '@/types/resume';

interface StyleSettingsProps {
  themeConfig: ThemeConfig;
}

const TEMPLATE_OPTIONS: ReadonlyArray<{
  id: TemplateId;
  name: string;
  subtitle: string;
}> = [
  { id: 'academic', name: 'Academic', subtitle: '经典学术紧凑风' },
  { id: 'modern', name: 'Modern', subtitle: '现代商务色块风' },
  { id: 'two-column', name: 'TwoColumn', subtitle: '30/70 双栏紧凑风' },
];

function TemplateMiniPreview({
  templateId,
  color,
}: {
  templateId: TemplateId;
  color: string;
}): React.ReactElement {
  if (templateId === 'academic') {
    return (
      <div className="flex h-12 w-full flex-col gap-1 rounded border border-slate-200 bg-white p-1.5">
        <div className="mx-auto h-1.5 w-8 rounded-xs bg-slate-800" />
        <div className="mx-auto h-1 w-12 rounded-xs bg-slate-300" />
        <div className="mt-0.5 h-[1.5px] w-full" style={{ backgroundColor: color }} />
        <div className="h-1 w-full rounded-xs bg-slate-200" />
        <div className="h-1 w-4/5 rounded-xs bg-slate-200" />
        <div className="mt-0.5 h-[1.5px] w-full" style={{ backgroundColor: color }} />
        <div className="h-1 w-3/4 rounded-xs bg-slate-200" />
      </div>
    );
  }
  if (templateId === 'modern') {
    return (
      <div className="flex h-12 w-full flex-col overflow-hidden rounded border border-slate-200 bg-white">
        <div className="h-3.5 w-full px-1.5 py-1" style={{ backgroundColor: color }}>
          <div className="h-1 w-7 rounded-xs bg-white/90" />
        </div>
        <div className="flex flex-1 flex-col gap-1 p-1.5">
          <div className="flex items-center gap-1">
            <div className="h-2 w-0.5 rounded-full" style={{ backgroundColor: color }} />
            <div className="h-1 w-10 rounded-xs bg-slate-300" />
          </div>
          <div className="h-1 w-full rounded-xs bg-slate-200" />
          <div className="h-1 w-5/6 rounded-xs bg-slate-200" />
        </div>
      </div>
    );
  }
  return (
    <div className="grid h-12 w-full grid-cols-[32%_68%] overflow-hidden rounded border border-slate-200 bg-white">
      <div
        className="flex flex-col gap-1 p-1"
        style={{ backgroundColor: `${color}18`, borderTop: `2px solid ${color}` }}
      >
        <div className="h-1.5 w-full rounded-xs bg-slate-700" />
        <div className="h-1 w-3/4 rounded-xs bg-slate-400" />
        <div className="mt-1 h-1 w-full rounded-xs bg-slate-300" />
        <div className="h-1 w-2/3 rounded-xs bg-slate-300" />
      </div>
      <div className="flex flex-col gap-1 p-1.5">
        <div className="h-1 w-8 rounded-xs" style={{ backgroundColor: color }} />
        <div className="h-1 w-full rounded-xs bg-slate-200" />
        <div className="h-1 w-5/6 rounded-xs bg-slate-200" />
        <div className="mt-0.5 h-1 w-7 rounded-xs" style={{ backgroundColor: color }} />
        <div className="h-1 w-4/5 rounded-xs bg-slate-200" />
      </div>
    </div>
  );
}

export function StyleSettings({ themeConfig }: StyleSettingsProps): React.ReactElement {
  const updateThemeConfig = useResumeStore((s) => s.updateThemeConfig);
  const resetThemeConfig = useResumeStore((s) => s.resetThemeConfig);

  const [hexDraft, setHexDraft] = useState<string>(themeConfig.primaryColor);

  useEffect(() => {
    setHexDraft(themeConfig.primaryColor);
  }, [themeConfig.primaryColor]);

  const handleHexChange = (value: string): void => {
    setHexDraft(value);
    const cleaned = value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
      updateThemeConfig({ primaryColor: cleaned.toUpperCase() });
    }
  };

  const handleHexBlur = (): void => {
    const normalized = normalizeHex(hexDraft);
    setHexDraft(normalized);
    updateThemeConfig({ primaryColor: normalized });
  };

  return (
    <div className="space-y-5 p-3.5 text-xs">
      {/* 1. Template Switcher */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <span className="font-semibold text-slate-800">排版模板</span>
          <span className="text-[11px] text-slate-400">内容与样式解耦</span>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {TEMPLATE_OPTIONS.map((tpl) => {
            const active = themeConfig.templateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => updateThemeConfig({ templateId: tpl.id })}
                className={cn(
                  'group flex items-center gap-2.5 rounded-lg border p-2 text-left transition-all cursor-pointer',
                  active
                    ? 'border-blue-600 bg-blue-50/60 ring-1 ring-blue-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                )}
              >
                <div className="w-16 shrink-0">
                  <TemplateMiniPreview
                    templateId={tpl.id}
                    color={themeConfig.primaryColor}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'font-semibold',
                        active ? 'text-blue-700' : 'text-slate-900'
                      )}
                    >
                      {tpl.name}
                    </span>
                    {active && (
                      <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        使用中
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">{tpl.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Primary Color */}
      <section className="border-t border-slate-100 pt-4">
        <div className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800">
          <Palette className="h-3.5 w-3.5 text-slate-500" />
          <span>主题色 (HEX)</span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {COLOR_PRESETS.map((preset) => {
            const selected =
              themeConfig.primaryColor.toUpperCase() === preset.hex.toUpperCase();
            return (
              <button
                key={preset.hex}
                type="button"
                title={`${preset.name} (${preset.hex})`}
                onClick={() => updateThemeConfig({ primaryColor: preset.hex })}
                className={cn(
                  'flex h-7 w-full items-center justify-center rounded-md border transition-transform hover:scale-105 cursor-pointer',
                  selected
                    ? 'border-slate-900 ring-2 ring-slate-900/20'
                    : 'border-black/10'
                )}
                style={{ backgroundColor: preset.hex }}
              >
                {selected && <span className="h-2 w-2 rounded-full bg-white shadow-xs" />}
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          <input
            type="color"
            aria-label="自定义主题色"
            value={normalizeHex(themeConfig.primaryColor)}
            onChange={(e) =>
              updateThemeConfig({ primaryColor: e.target.value.toUpperCase() })
            }
            className="h-8 w-9 shrink-0 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
          />
          <input
            type="text"
            value={hexDraft}
            onChange={(e) => handleHexChange(e.target.value)}
            onBlur={handleHexBlur}
            placeholder="#0F3D73"
            maxLength={7}
            className="h-8 flex-1 rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs uppercase text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </section>

      {/* 3. Font Family */}
      <section className="border-t border-slate-100 pt-4">
        <div className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800">
          <Type className="h-3.5 w-3.5 text-slate-500" />
          <span>字体风格</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
          {(
            [
              { value: 'sans', label: '无衬线 Sans', previewClass: 'resume-font-sans' },
              { value: 'serif', label: '衬线 Serif', previewClass: 'resume-font-serif' },
            ] as ReadonlyArray<{ value: FontFamily; label: string; previewClass: string }>
          ).map((opt) => {
            const active = themeConfig.fontFamily === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateThemeConfig({ fontFamily: opt.value })}
                className={cn(
                  'rounded-md py-1.5 text-center text-xs font-medium transition-all cursor-pointer',
                  opt.previewClass,
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Typography & Layout Sliders */}
      <section className="space-y-3.5 border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-slate-800">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            <span>字号与页距微调</span>
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={resetThemeConfig}
            className="h-6 px-1.5 text-[11px] text-slate-500"
          >
            <RotateCcw className="h-3 w-3" />
            重置
          </Button>
        </div>

        {/* Font Size */}
        <label className="block">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-slate-600">基础字号</span>
            <span className="font-mono font-semibold text-slate-900">
              {themeConfig.fontSize.toFixed(1)} px
            </span>
          </div>
          <input
            type="range"
            min={12}
            max={16}
            step={0.5}
            value={themeConfig.fontSize}
            onChange={(e) => updateThemeConfig({ fontSize: Number(e.target.value) })}
            className="w-full accent-blue-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>12px 紧凑</span>
            <span>16px 宽松</span>
          </div>
        </label>

        {/* Line Height */}
        <label className="block">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-slate-600">正文行高</span>
            <span className="font-mono font-semibold text-slate-900">
              {themeConfig.lineHeight.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={1.2}
            max={1.8}
            step={0.05}
            value={themeConfig.lineHeight}
            onChange={(e) => updateThemeConfig({ lineHeight: Number(e.target.value) })}
            className="w-full accent-blue-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>1.20</span>
            <span>1.80</span>
          </div>
        </label>

        {/* Page Padding */}
        <label className="block">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-slate-600">A4 页边距</span>
            <span className="font-mono font-semibold text-slate-900">
              {themeConfig.pagePadding} mm
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={30}
            step={1}
            value={themeConfig.pagePadding}
            onChange={(e) => updateThemeConfig({ pagePadding: Number(e.target.value) })}
            className="w-full accent-blue-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>10mm</span>
            <span>30mm</span>
          </div>
        </label>

        {/* Section Gap */}
        <label className="block">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-slate-600">模块间距</span>
            <span className="font-mono font-semibold text-slate-900">
              {themeConfig.sectionGap} px
            </span>
          </div>
          <input
            type="range"
            min={6}
            max={32}
            step={1}
            value={themeConfig.sectionGap}
            onChange={(e) => updateThemeConfig({ sectionGap: Number(e.target.value) })}
            className="w-full accent-blue-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>6px</span>
            <span>32px</span>
          </div>
        </label>
      </section>
    </div>
  );
}
