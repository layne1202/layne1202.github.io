'use client';

import React from 'react';
import { ResumeRenderer } from '@/components/preview/ResumeRenderer';
import { CoverLetterSheet } from '@/components/templates/SharedParts';
import { cn } from '@/lib/utils';
import type { ResumeVersion } from '@/types/resume';

interface PrintContainerProps {
  version: ResumeVersion;
  privacyMode?: boolean;
}

/**
 * Dedicated unscaled, transform-free print surface rendered exclusively during @media print.
 * Includes optional Cover Letter as a clean separate page before the main resume.
 */
export function PrintContainer({
  version,
  privacyMode = false,
}: PrintContainerProps): React.ReactElement {
  return (
    <div
      className={cn('print-only', privacyMode && 'privacy-redact-active')}
      aria-hidden="true"
    >
      <CoverLetterSheet version={version} interactive={false} />
      <ResumeRenderer version={version} interactive={false} />
    </div>
  );
}
