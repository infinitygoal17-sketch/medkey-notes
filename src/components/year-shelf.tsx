import React from 'react';
import { useI18n } from '../i18n';
import { BookFaces } from './book3d';

/* Step one of "your book in two steps": the five years stand on a shelf as five books.
   Picking a year pulls its book out and turns it to show the cover; the heartbeat runs
   behind the shelf. Arrow keys move along the shelf, and the number keys 1-5 still work. */

const YEARS = [1, 2, 3, 4, 5];
const HEIGHTS = [0, 0.9, 0.97, 1, 0.94, 0.88];

function stagePath(w: number, mid: number) {
    let d = `M0 ${mid}`;
    for (let x = 0; x + 240 <= w; x += 240) {
        d += ` H${x + 70} Q${x + 80} ${mid} ${x + 86} ${mid - 9} Q${x + 92} ${mid} ${x + 100} ${mid}`;
        d += ` L${x + 112} ${mid} L${x + 118} ${mid + 7} L${x + 127} ${mid - 46} L${x + 136} ${mid + 20} L${x + 142} ${mid}`;
        d += ` H${x + 168} Q${x + 180} ${mid} ${x + 188} ${mid - 13} Q${x + 196} ${mid} ${x + 208} ${mid}`;
    }
    return d + ` H${w}`;
}
const STAGE_D = stagePath(1200, 70);

export function plural(lang: string, n: number, one: string, two: string, few: string, many: string) {
    if (lang !== 'ar') return n === 1 ? one : few;
    return n === 1 ? one : n === 2 ? two : n <= 10 ? few : many;
}

export function YearShelf({ n, setN, counts, onPick }: { n: number; setN: (v: number) => void; counts: number[]; onPick?: (v: number) => void }) {
    const { t, d, lang } = useI18n();
    const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
    const pick = (v: number) => { setN(v); onPick?.(v); };
    const onKey = (e: React.KeyboardEvent) => {
        const rtl = lang === 'ar';
        const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
        const back = rtl ? 'ArrowRight' : 'ArrowLeft';
        let v = n;
        if (e.key === fwd) v = Math.min(5, n + 1);
        else if (e.key === back) v = Math.max(1, n - 1);
        else if (e.key === 'Home') v = 1;
        else if (e.key === 'End') v = 5;
        else return;
        e.preventDefault();
        setN(v);
        refs.current[v]?.focus();
    };
    return <div className="mk-stage">
        <svg className="mk-stage-ecg" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path className="mk-stage-base" d={STAGE_D} />
            <path className="mk-stage-run" d={STAGE_D} pathLength={1} />
        </svg>
        <div className="mk-shelf" role="tablist" aria-label={t('pickYear')} onKeyDown={onKey}>
            {YEARS.map(v => {
                const c = counts[v] || 0;
                const meta = c ? plural(lang, c, t('modules1'), t('modules2'), t('modulesCount', { n: c }), t('modulesMany', { n: c })) : t('comingSoon');
                return <button
                    key={v}
                    ref={el => { refs.current[v] = el; }}
                    type="button"
                    role="tab"
                    id={`mk-yt-${v}`}
                    aria-selected={v === n}
                    aria-controls="mk-mods"
                    tabIndex={v === n ? 0 : -1}
                    aria-label={`${t('yearTitle', { y: d.yearName[v] })}, ${meta}`}
                    className={`mk-bk mk-bk-${v}${v === n ? ' is-on' : ''}${c ? '' : ' is-empty'}`}
                    style={{ ['--hf' as string]: HEIGHTS[v] } as React.CSSProperties}
                    onClick={() => pick(v)}
                >
                    <span className="mk-bk-body">
                        <BookFaces
                            title={<>{lang === 'ar' ? 'السنة' : 'Year'}<br />{d.yearName[v]}</>}
                            meta={meta}
                            spine={<>
                                <b className="mk-sp-n">{v}</b>
                                <span className="mk-sp-t"><span>{t('yearTitle', { y: d.yearName[v] })}</span></span>
                                <i className="mk-sp-mk" dir="ltr">MK</i>
                            </>}
                        />
                    </span>
                </button>;
            })}
        </div>
        <div className="mk-board" aria-hidden="true" />
    </div>;
}
