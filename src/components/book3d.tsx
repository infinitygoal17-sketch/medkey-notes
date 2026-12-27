import React from 'react';

/* A printed MedKey book drawn in CSS 3D: spine, front cover and the top edge of the pages.
   The same faces serve the year shelf on the home page and the single book on a module's
   "The Book" page, so every book on the site is the same object. */

export function CoverPulse() {
    return <svg className="mk-cv-ecg" viewBox="0 0 120 24" aria-hidden="true" focusable="false">
        <path d="M0 14 H34 Q38 14 40 10 Q42 14 46 14 L52 14 L56 17 L61 3 L66 21 L70 14 H82 Q88 14 92 9 Q96 14 100 14 H120" />
    </svg>;
}

type Props = {
    title: React.ReactNode;
    meta?: React.ReactNode;
    spine?: React.ReactNode;
    emblem?: React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
};

export function BookFaces({ title, meta, spine, emblem }: Omit<Props, 'className' | 'style'>) {
    return <>
        <span className="mk-bk-face mk-bk-spine">{spine}</span>
        <span className="mk-bk-face mk-bk-cover">
            <span className="mk-cv-brand" dir="ltr">Med<b>Key</b></span>
            {emblem && <span className="mk-cv-emb">{emblem}</span>}
            <span className="mk-cv-title">{title}</span>
            <CoverPulse />
            {meta && <span className="mk-cv-meta">{meta}</span>}
        </span>
        <span className="mk-bk-face mk-bk-back" />
        <span className="mk-bk-face mk-bk-top" />
        <span className="mk-bk-face mk-bk-edge" />
    </>;
}

/* A single book standing on its own, turned to show the cover. */
export function Book3D({ title, meta, spine, emblem, className = '', style }: Props) {
    return <span className={`mk-book3d ${className}`} style={style} aria-hidden="true">
        <span className="mk-bk-body"><BookFaces title={title} meta={meta} spine={spine} emblem={emblem} /></span>
        <span className="mk-book3d-shadow" />
    </span>;
}
