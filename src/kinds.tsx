import React from 'react';
import type { UpdateKind } from './lib';

/* The four kinds of update, in the order students read them.
   Each carries one glyph from the same family (? ✓ − +) so a kind is still
   readable in grayscale, and one colour from the theme. */
export const KIND_ORDER: UpdateKind[] = ['questions', 'correction', 'removed', 'new'];

export const KIND_VAR: Record<UpdateKind, string> = {
    questions: '--k-q',
    correction: '--k-fix',
    removed: '--k-off',
    new: '--k-new',
};

export const kindStyle = (kind: UpdateKind) => ({ ['--k' as string]: `var(${KIND_VAR[kind]})` });

/* i18n keys for each kind's name and one-line description. */
export const KIND_LABEL = {
    questions: 'kindQuestions', correction: 'kindCorrection', removed: 'kindRemoved', new: 'kindNew',
} as const;
export const KIND_DESC = {
    questions: 'kindQuestionsDesc', correction: 'kindCorrectionDesc', removed: 'kindRemovedDesc', new: 'kindNewDesc',
} as const;

const S = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
};

export function KindIcon({ kind, size = 20 }: { kind: UpdateKind; size?: number }) {
    return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="8.4" {...S} opacity=".55" />
        {kind === 'questions' && <>
            <path d="M9.7 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.9v.3" {...S} />
            <path d="M12 16.9h.01" {...S} strokeWidth={2.3} />
        </>}
        {kind === 'correction' && <path d="M8.5 12.3l2.4 2.4 4.6-5" {...S} />}
        {kind === 'removed' && <path d="M8.7 12h6.6" {...S} />}
        {kind === 'new' && <path d="M12 8.6v6.8M8.6 12h6.8" {...S} />}
    </svg>;
}

/* Small "why" mark used next to a reason. */
export function WhyIcon({ size = 15 }: { size?: number }) {
    return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="8.6" {...S} opacity=".55" />
        <path d="M12 11.2v4.6" {...S} />
        <path d="M12 8.2h.01" {...S} strokeWidth={2.3} />
    </svg>;
}
