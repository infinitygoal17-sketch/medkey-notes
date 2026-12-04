import { motion, useReducedMotion } from 'framer-motion';

/**
 * Arabic-safe text reveal: splits by WORDS (never letters, which would break
 * Arabic shaping) and rises each word in with a small stagger.
 */
export function WordRise({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
    const reduce = useReducedMotion();
    if (reduce) return <span className={className}>{text}</span>;
    const words = text.split(' ');
    return (
        <span className={className} aria-label={text} role="text">
            {words.map((w, i) => (
                <span key={i} aria-hidden="true" style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'bottom', paddingBottom: '0.08em', marginBottom: '-0.08em' }}>
                    <motion.span
                        style={{ display: 'inline-block' }}
                        initial={{ y: '112%' }}
                        animate={{ y: 0 }}
                        transition={{ delay: delay + i * 0.05, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                    >
                        {w}
                    </motion.span>
                    {i < words.length - 1 ? ' ' : ''}
                </span>
            ))}
        </span>
    );
}
