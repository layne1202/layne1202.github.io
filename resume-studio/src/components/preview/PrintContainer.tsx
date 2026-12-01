'use client';

import React from 'react';
import { ResumeRenderer } from '@/components/preview/ResumeRenderer';
import { CoverLetterSheet } from '@/components/templates/SharedParts';
import type { ResumeVersion } from '@/types/resume';

interface PrintContainerProps {
  version: ResumeVersion;
}

/**
 * Dedicated unscaled, transform-free print surface rendered exclusively during @media print.
 * Includes optional Cover Letter as a clean separate page before the main resume.
 */
export function PrintContainer({ version }: PrintContainerProps): React.ReactElement {
  return (
    <div className="print-only" aria-hidden="true">
      <CoverLetterSheet version={version} interactive={false} />
      <ResumeRenderer version={version} interactive={false} />
    </div>
  );
}
