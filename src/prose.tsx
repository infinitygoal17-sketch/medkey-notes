import React from 'react';
import DOMPurify from 'dompurify';
export const clean = (html: string) => DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
export function Prose({ html }: { html: string }) {
    return <div className="mk-prose" dangerouslySetInnerHTML={{ __html: clean(html) }} />;
}
