import React from 'react';
import DOMPurify from 'dompurify';
export const clean = (html: string) => DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
/* Book material only: wrap each image so the watermark overlay rides on it. The additions stay free, so Prose leaves them alone. */
export const watermarked = (html: string) => html.replace(/<img\b[^>]*>/gi, m => `<span class="mk-wm">${m}</span>`);
export function Prose({ html, wm = false }: { html: string; wm?: boolean }) {
    const body = clean(html);
    return <div className="mk-prose" dangerouslySetInnerHTML={{ __html: wm ? watermarked(body) : body }} />;
}
