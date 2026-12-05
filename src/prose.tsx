import React from 'react';
import DOMPurify from 'dompurify';
export const clean = (html: string) => DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
/* Images the site serves carry a visible MedKey watermark, so wrap each one and let the overlay ride on it. */
export const watermarked = (html: string) => html.replace(/<img\b[^>]*>/gi, m => `<span class="mk-wm">${m}</span>`);
export function Prose({ html }: { html: string }) {
    return <div className="mk-prose" dangerouslySetInnerHTML={{ __html: watermarked(clean(html)) }} />;
}
