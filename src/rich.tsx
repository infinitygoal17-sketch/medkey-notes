import React, { useEffect } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { useI18n } from './i18n';

export function RichEditor({ value, onChange }: { value: string; onChange: (h: string) => void }) {
    const { t, d } = useI18n();
    const ed = useEditor({
        extensions: [StarterKit.configure({ heading: { levels: [2, 3] } }), Placeholder.configure({ placeholder: d.edPlaceholder })],
        content: value,
        onUpdate: ({ editor }) => onChange(editor.isEmpty ? '' : editor.getHTML()),
    });
    useEffect(() => { if (ed && value === '' && !ed.isEmpty) ed.commands.clearContent(); }, [value]);
    if (!ed) return null;
    const B = (label: string, active: boolean, run: () => void, title: string, cls = '') =>
        <button type="button" title={title} aria-label={title} aria-pressed={active} className={`mk-tb ${cls}${active ? ' is-on' : ''}`} onMouseDown={e => e.preventDefault()} onClick={run}>{label}</button>;
    const c = () => ed.chain().focus();
    return <div className="mk-rich">
        <div className="mk-toolbar" role="toolbar" aria-label={t('edFormatting')}>
            {B('H1', ed.isActive('heading', { level: 2 }), () => c().toggleHeading({ level: 2 }).run(), t('edHeading'))}
            {B('H2', ed.isActive('heading', { level: 3 }), () => c().toggleHeading({ level: 3 }).run(), t('edSubheading'))}
            {B('B', ed.isActive('bold'), () => c().toggleBold().run(), t('edBold'), 'mk-tb-b')}
            {B('I', ed.isActive('italic'), () => c().toggleItalic().run(), t('edItalic'), 'mk-tb-i')}
            {B('•', ed.isActive('bulletList'), () => c().toggleBulletList().run(), t('edBullets'))}
            {B('1.', ed.isActive('orderedList'), () => c().toggleOrderedList().run(), t('edNumbers'))}
            {B('❝', ed.isActive('blockquote'), () => c().toggleBlockquote().run(), t('edQuote'))}
            {B('―', false, () => c().setHorizontalRule().run(), t('edDivider'))}
            {B('↶', false, () => c().undo().run(), t('edUndo'))}
        </div>
        <EditorContent editor={ed} className="mk-editor" />
    </div>;
}
