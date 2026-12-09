/**
 * HeroBook — the hero visual: the printed notebook standing on its spine side,
 * with a correction slip tucked under it. Drawn, not photographic, so it stays
 * crisp at any size and takes its colours from the theme (--ink, --acc, --card).
 *
 * No text inside the drawing: the bars stand in for a title block, which keeps
 * the illustration language-neutral (Arabic and English pages share it).
 */
export default function HeroBook() {
    return <svg className="mk-art" viewBox="0 0 440 440" role="img" aria-hidden="true" focusable="false">
        <defs>
            <linearGradient id="mkCover" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" className="mk-cover-a" />
                <stop offset="1" className="mk-cover-b" />
            </linearGradient>
            <linearGradient id="mkSpine" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="mk-spine-a" />
                <stop offset="1" className="mk-spine-b" />
            </linearGradient>
            <filter id="mkArtShadow" x="-40%" y="-40%" width="180%" height="180%">
                <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#1b2422" floodOpacity=".18" />
            </filter>
            <filter id="mkArtShadowSm" x="-50%" y="-50%" width="200%" height="200%">
                <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#1b2422" floodOpacity=".16" />
            </filter>
        </defs>

        {/* ground */}
        <ellipse className="mk-art-ground" cx="216" cy="386" rx="158" ry="17" />

        {/* back notebook, tipped away */}
        <g transform="rotate(-7 130 300)" opacity=".9">
            <rect className="mk-art-back" x="40" y="150" width="150" height="216" rx="10" />
            <rect className="mk-art-back-spine" x="40" y="150" width="14" height="216" rx="7" />
        </g>

        {/* front notebook */}
        <g filter="url(#mkArtShadow)">
            <rect x="126" y="86" width="222" height="278" rx="12" fill="url(#mkCover)" className="mk-art-cover" />
            {/* page block peeking on the open side */}
            <rect className="mk-art-pages" x="120" y="94" width="10" height="262" rx="5" />
            {/* spine, on the right: Arabic books open right to left */}
            <path className="mk-art-spine" d="M326 86h10a12 12 0 0 1 12 12v254a12 12 0 0 1-12 12h-10Z" fill="url(#mkSpine)" />
            <rect className="mk-art-spine-line" x="330" y="104" width="2" height="242" rx="1" />
            {/* title block on the cover */}
            <rect className="mk-art-rule" x="146" y="126" width="34" height="4" rx="2" />
            <rect className="mk-art-bar" x="212" y="150" width="96" height="13" rx="6.5" />
            <rect className="mk-art-bar" x="176" y="176" width="132" height="13" rx="6.5" />
            <rect className="mk-art-bar-soft" x="240" y="202" width="68" height="10" rx="5" />
            {/* bookmark ribbon */}
            <path className="mk-art-ribbon" d="M258 86h20v54l-10-9-10 9Z" />
            {/* small foot line */}
            <rect className="mk-art-bar-soft" x="146" y="326" width="52" height="6" rx="3" />
        </g>

        {/* correction slip, tucked under the notebook */}
        <g filter="url(#mkArtShadowSm)" transform="rotate(3 268 330)">
            <rect className="mk-art-slip" x="196" y="268" width="184" height="108" rx="14" />
            <rect className="mk-art-slip-tab" x="196" y="268" width="6" height="108" rx="3" />
            <circle className="mk-art-check-bg" cx="226" cy="298" r="13" />
            <path className="mk-art-check" d="M220 298.5l4.4 4.4 8-8.6" />
            <rect className="mk-art-bar-soft" x="248" y="292" width="104" height="9" rx="4.5" />
            <rect className="mk-art-bar-soft" x="216" y="318" width="136" height="8" rx="4" />
            <rect className="mk-art-bar-soft" x="216" y="336" width="96" height="8" rx="4" />
        </g>
    </svg>;
}
