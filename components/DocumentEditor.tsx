import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Link from '@tiptap/extension-link';
import { useAppContext } from '../contexts/AppContext';
import {
    BoldIcon, ItalicIcon, ListIcon, H1Icon, H2Icon,
    XIcon, CheckCircle2, FileTextIcon, UsersIcon,
    TableIcon, ListTodoIcon, PlusIcon, LinkIcon, DownloadIcon
} from './icons';
import { motion, AnimatePresence } from 'framer-motion';

interface DocumentEditorProps {
    docId: string | 'new';
    onClose: () => void;
    isEmbedded?: boolean;
    initialParentId?: string | null;
    initialProjectId?: string | null;
}

const AUTOSAVE_DEBOUNCE_MS = 2500;

/**
 * Lightweight client-side HTML <-> Markdown converters ($0 backend cost).
 */
function htmlToMarkdown(html: string): string {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const walk = (node: Node): string => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
        if (node.nodeType !== Node.ELEMENT_NODE) return '';
        const el = node as HTMLElement;
        const tag = el.tagName.toLowerCase();
        const children = Array.from(el.childNodes).map(walk).join('');

        switch (tag) {
            case 'h1': return `# ${children.trim()}\n\n`;
            case 'h2': return `## ${children.trim()}\n\n`;
            case 'h3': return `### ${children.trim()}\n\n`;
            case 'p': return `${children.trim()}\n\n`;
            case 'strong':
            case 'b': return `**${children}**`;
            case 'em':
            case 'i': return `*${children}*`;
            case 'code': return el.parentElement?.tagName.toLowerCase() === 'pre' ? children : `\`${children}\``;
            case 'pre': return `\`\`\`\n${el.textContent || ''}\n\`\`\`\n\n`;
            case 'blockquote': return children.trim().split('\n').map(l => `> ${l}`).join('\n') + '\n\n';
            case 'hr': return `---\n\n`;
            case 'a': return `[${children}](${el.getAttribute('href') || ''})`;
            case 'ul': {
                if (el.getAttribute('data-type') === 'taskList') {
                    return Array.from(el.children).map(li => {
                        const checked = li.getAttribute('data-checked') === 'true';
                        return `- [${checked ? 'x' : ' '}] ${walk(li).trim()}`;
                    }).join('\n') + '\n\n';
                }
                return Array.from(el.children).map(li => `- ${walk(li).trim()}`).join('\n') + '\n\n';
            }
            case 'ol':
                return Array.from(el.children).map((li, i) => `${i + 1}. ${walk(li).trim()}`).join('\n') + '\n\n';
            case 'li': return children.trim();
            case 'table': {
                const rows = Array.from(el.querySelectorAll('tr'));
                if (rows.length === 0) return '';
                const mdRows = rows.map(r => '| ' + Array.from(r.children).map(c => walk(c).trim().replace(/\n+/g, ' ')).join(' | ') + ' |');
                if (mdRows.length > 0) {
                    const colCount = rows[0].children.length;
                    mdRows.splice(1, 0, '| ' + Array(colCount).fill('---').join(' | ') + ' |');
                }
                return mdRows.join('\n') + '\n\n';
            }
            case 'br': return '\n';
            default: return children;
        }
    };

    return walk(doc.body).replace(/\n{3,}/g, '\n\n').trim();
}

export function markdownToHtml(md: string): string {
    const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const inline = (s: string) =>
        escapeHtml(s)
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.+?)\*/g, '<em>$1</em>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

    const lines = md.replace(/\r\n/g, '\n').split('\n');
    const out: string[] = [];
    let inList: 'ul' | 'ol' | 'task' | null = null;

    const closeList = () => {
        if (!inList) return;
        out.push(inList === 'ol' ? '</ol>' : '</ul>');
        inList = null;
    };

    for (const rawLine of lines) {
        const line = rawLine.trimEnd();
        if (!line.trim()) {
            closeList();
            continue;
        }
        const taskMatch = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
        if (taskMatch) {
            if (inList !== 'task') { closeList(); out.push('<ul data-type="taskList">'); inList = 'task'; }
            const checked = taskMatch[1].toLowerCase() === 'x';
            out.push(`<li data-type="taskItem" data-checked="${checked}"><p>${inline(taskMatch[2])}</p></li>`);
            continue;
        }
        const ulMatch = line.match(/^\s*[-*]\s+(.*)$/);
        if (ulMatch) {
            if (inList !== 'ul') { closeList(); out.push('<ul>'); inList = 'ul'; }
            out.push(`<li><p>${inline(ulMatch[1])}</p></li>`);
            continue;
        }
        const olMatch = line.match(/^\s*\d+\.\s+(.*)$/);
        if (olMatch) {
            if (inList !== 'ol') { closeList(); out.push('<ol>'); inList = 'ol'; }
            out.push(`<li><p>${inline(olMatch[1])}</p></li>`);
            continue;
        }
        closeList();
        if (line.startsWith('### ')) out.push(`<h3>${inline(line.slice(4))}</h3>`);
        else if (line.startsWith('## ')) out.push(`<h2>${inline(line.slice(3))}</h2>`);
        else if (line.startsWith('# ')) out.push(`<h1>${inline(line.slice(2))}</h1>`);
        else if (line.startsWith('> ')) out.push(`<blockquote><p>${inline(line.slice(2))}</p></blockquote>`);
        else if (/^---+$/.test(line.trim())) out.push('<hr />');
        else out.push(`<p>${inline(line)}</p>`);
    }
    closeList();
    return out.join('');
}

interface SlashItem {
    id: string;
    label: string;
    hint: string;
    run: (editor: Editor) => void;
}

const MenuBar: React.FC<{
    editor: Editor | null;
    onOpenLinkPicker: () => void;
    onExportMarkdown: () => void;
}> = ({ editor, onOpenLinkPicker, onExportMarkdown }) => {
    if (!editor) return null;

    const btnClass = (active: boolean) => `
        p-2 rounded-xl transition-all duration-150 flex items-center justify-center
        ${active ? 'bg-primary text-on-primary shadow-m3-sm' : 'text-on-surface-variant hover:bg-surface-variant hover:text-on-surface'}
    `;

    return (
        <div className="flex flex-wrap items-center gap-1 p-1.5 bg-surface/95 backdrop-blur-md rounded-2xl border border-outline/20 shadow-m3-lg sticky top-4 z-20 mx-auto w-fit max-w-[95%]">
            <button type="button" onClick={() => editor.chain().focus().toggleBold().run()} className={btnClass(editor.isActive('bold'))} title="Bold">
                <BoldIcon className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()} className={btnClass(editor.isActive('italic'))} title="Italic">
                <ItalicIcon className="h-4 w-4" />
            </button>

            <div className="w-px h-5 bg-outline/20 mx-0.5" />

            <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} className={btnClass(editor.isActive('heading', { level: 1 }))} title="Heading 1">
                <H1Icon className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} className={btnClass(editor.isActive('heading', { level: 2 }))} title="Heading 2">
                <H2Icon className="h-4 w-4" />
            </button>

            <div className="w-px h-5 bg-outline/20 mx-0.5" />

            <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()} className={btnClass(editor.isActive('bulletList'))} title="Bullet List">
                <ListIcon className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleOrderedList().run()} className={btnClass(editor.isActive('orderedList'))} title="Ordered List">
                <span className="font-black text-xs px-0.5">1.</span>
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleTaskList().run()} className={btnClass(editor.isActive('taskList'))} title="Checklist">
                <ListTodoIcon className="h-4 w-4" />
            </button>

            <div className="w-px h-5 bg-outline/20 mx-0.5" />

            <button
                type="button"
                onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
                className={btnClass(editor.isActive('table'))}
                title="Insert 3x3 Table"
            >
                <TableIcon className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleBlockquote().run()} className={btnClass(editor.isActive('blockquote'))} title="Callout / Quote">
                <span className="font-black text-xs px-1">&ldquo;&rdquo;</span>
            </button>
            <button type="button" onClick={() => editor.chain().focus().toggleCodeBlock().run()} className={btnClass(editor.isActive('codeBlock'))} title="Code Block">
                <span className="font-mono font-bold text-xs px-0.5">&lt;/&gt;</span>
            </button>
            <button type="button" onClick={onOpenLinkPicker} className={btnClass(false)} title="Insert [[Task]] or [[Doc]] Link">
                <LinkIcon className="h-4 w-4" />
            </button>

            <div className="w-px h-5 bg-outline/20 mx-0.5" />

            <button type="button" onClick={onExportMarkdown} className={btnClass(false)} title="Export as Markdown (.md)">
                <DownloadIcon className="h-4 w-4" />
            </button>
        </div>
    );
};

const DocumentEditor: React.FC<DocumentEditorProps> = ({
    docId,
    onClose,
    isEmbedded = false,
    initialParentId = null,
    initialProjectId,
}) => {
    const {
        allDocuments,
        allTasks,
        createDocument,
        updateDocument,
        viewTask,
        viewFile,
        selectProject,
        addToast,
    } = useAppContext();

    const [activeDocId, setActiveDocId] = useState<string>(docId);
    const existingDoc = useMemo(() => allDocuments.find(d => d.id === activeDocId), [allDocuments, activeDocId]);

    const [title, setTitle] = useState(existingDoc?.title || '');
    const [status, setStatus] = useState<'saving' | 'saved' | 'idle'>('idle');
    const [slashOpen, setSlashOpen] = useState(false);
    const [slashQuery, setSlashQuery] = useState('');
    const [slashIndex, setSlashIndex] = useState(0);
    const [linkPickerOpen, setLinkPickerOpen] = useState(false);
    const [linkQuery, setLinkQuery] = useState('');

    const saveTimeoutRef = useRef<number | null>(null);
    const pendingContentRef = useRef<string | null>(null);
    const titleRef = useRef(title);
    titleRef.current = title;
    const activeDocIdRef = useRef(activeDocId);
    activeDocIdRef.current = activeDocId;

    const flushSave = useCallback(async (overrideContent?: string) => {
        if (saveTimeoutRef.current) {
            window.clearTimeout(saveTimeoutRef.current);
            saveTimeoutRef.current = null;
        }
        const currentId = activeDocIdRef.current;
        if (currentId === 'new') return;
        const contentToSave = overrideContent !== undefined ? overrideContent : pendingContentRef.current;
        if (contentToSave === null && titleRef.current === existingDoc?.title) return;

        try {
            setStatus('saving');
            const payload: { title: string; content?: string } = { title: titleRef.current || 'Untitled Document' };
            if (contentToSave !== null) payload.content = contentToSave;
            await updateDocument(currentId, payload);
            pendingContentRef.current = null;
            setStatus('saved');
            window.setTimeout(() => setStatus('idle'), 2000);
        } catch (error) {
            console.error("Save failed", error);
            setStatus('idle');
        }
    }, [existingDoc?.title, updateDocument]);

    const scheduleSave = useCallback((htmlContent: string) => {
        pendingContentRef.current = htmlContent;
        if (activeDocIdRef.current === 'new') return;
        setStatus('saving');
        if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = window.setTimeout(() => {
            flushSave(htmlContent);
        }, AUTOSAVE_DEBOUNCE_MS);
    }, [flushSave]);

    const editor = useEditor({
        extensions: [
            StarterKit,
            Placeholder.configure({
                placeholder: 'Type "/" for blocks (headings, checklists, tables, callouts, [[links]]) or start writing...',
            }),
            TaskList,
            TaskItem.configure({ nested: true }),
            Table.configure({ resizable: true }),
            TableRow,
            TableHeader,
            TableCell,
            Link.configure({
                openOnClick: false,
                autolink: true,
                HTMLAttributes: {
                    class: 'text-primary underline decoration-primary/40 hover:decoration-primary cursor-pointer font-semibold',
                },
            }),
        ],
        content: existingDoc?.content || '',
        onUpdate: ({ editor: ed }) => {
            scheduleSave(ed.getHTML());

            // Detect trailing "/" slash command trigger
            const { from } = ed.state.selection;
            const textBefore = ed.state.doc.textBetween(Math.max(0, from - 30), from, '\n');
            const slashMatch = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9]*)$/);
            if (slashMatch) {
                setSlashOpen(true);
                setSlashQuery(slashMatch[1].toLowerCase());
                setSlashIndex(0);
            } else if (slashOpen) {
                setSlashOpen(false);
                setSlashQuery('');
            }
        },
        onBlur: () => {
            flushSave();
        },
        editorProps: {
            attributes: {
                class: `prose prose-sm sm:prose lg:prose-lg max-w-none focus:outline-none min-h-[600px] px-6 sm:px-14 py-10 [&_ul[data-type="taskList"]]:list-none [&_ul[data-type="taskList"]]:pl-0 [&_li[data-type="taskItem"]]:flex [&_li[data-type="taskItem"]]:items-start [&_li[data-type="taskItem"]]:gap-2 [&_table]:border-collapse [&_td]:border [&_td]:border-outline/30 [&_td]:p-2 [&_th]:border [&_th]:border-outline/30 [&_th]:p-2 [&_th]:bg-surface-variant/30 ${isEmbedded ? 'prose-headings:font-heading' : ''}`,
            },
            handleClick: (_view, _pos, event) => {
                const target = (event.target as HTMLElement)?.closest('a');
                if (!target) return false;
                const href = target.getAttribute('href') || '';
                if (href.startsWith('#kwhub-task:')) {
                    event.preventDefault();
                    const tid = href.replace('#kwhub-task:', '');
                    const found = allTasks.find(t => t.id === tid);
                    if (found) {
                        if (found.projectId) selectProject(found.projectId, false);
                        viewTask(found);
                    }
                    return true;
                }
                if (href.startsWith('#kwhub-doc:')) {
                    event.preventDefault();
                    const did = href.replace('#kwhub-doc:', '');
                    const found = allDocuments.find(d => d.id === did);
                    if (found) {
                        viewFile({
                            id: found.id,
                            name: found.title,
                            url: '#',
                            fileType: 'hub_doc',
                            docId: found.id,
                            projectId: found.projectId,
                        });
                    }
                    return true;
                }
                if (href.startsWith('http://') || href.startsWith('https://')) {
                    window.open(href, '_blank', 'noopener,noreferrer');
                    return true;
                }
                return false;
            },
        },
    });

    // Sync state when switching documents inside the persistent FileViewerModal
    useEffect(() => {
        flushSave();
        setActiveDocId(docId);
        const target = allDocuments.find(d => d.id === docId);
        setTitle(target?.title || '');
        if (editor && docId !== activeDocIdRef.current) {
            editor.commands.setContent(target?.content || '', false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [docId]);

    // Flush any pending autosave on unmount so edits are never lost
    useEffect(() => {
        return () => {
            if (saveTimeoutRef.current) {
                window.clearTimeout(saveTimeoutRef.current);
            }
            if (activeDocIdRef.current !== 'new' && pendingContentRef.current !== null) {
                updateDocument(activeDocIdRef.current, {
                    title: titleRef.current || 'Untitled Document',
                    content: pendingContentRef.current,
                }).catch(() => {});
            }
        };
    }, [updateDocument]);

    const deleteSlashTrigger = useCallback((ed: Editor) => {
        const { from } = ed.state.selection;
        const textBefore = ed.state.doc.textBetween(Math.max(0, from - 30), from, '\n');
        const match = textBefore.match(/\/([a-zA-Z0-9]*)$/);
        if (match) {
            ed.chain().focus().deleteRange({ from: from - match[0].length, to: from }).run();
        }
    }, []);

    const slashItems: SlashItem[] = useMemo(() => [
        { id: 'h1', label: 'Heading 1', hint: 'Large section heading', run: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run() },
        { id: 'h2', label: 'Heading 2', hint: 'Medium section heading', run: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run() },
        { id: 'h3', label: 'Heading 3', hint: 'Small section heading', run: (ed) => ed.chain().focus().toggleHeading({ level: 3 }).run() },
        { id: 'todo', label: 'Checklist / To-do', hint: 'Interactive checkboxes', run: (ed) => ed.chain().focus().toggleTaskList().run() },
        { id: 'bullet', label: 'Bullet List', hint: 'Unordered list', run: (ed) => ed.chain().focus().toggleBulletList().run() },
        { id: 'numbered', label: 'Numbered List', hint: 'Ordered steps', run: (ed) => ed.chain().focus().toggleOrderedList().run() },
        { id: 'table', label: 'Table (3x3)', hint: 'Structured grid', run: (ed) => ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
        { id: 'quote', label: 'Callout / Quote', hint: 'Highlighted note block', run: (ed) => ed.chain().focus().toggleBlockquote().run() },
        { id: 'code', label: 'Code Block', hint: 'Monospace snippet', run: (ed) => ed.chain().focus().toggleCodeBlock().run() },
        { id: 'divider', label: 'Divider', hint: 'Horizontal separator', run: (ed) => ed.chain().focus().setHorizontalRule().run() },
        { id: 'link', label: 'Link Task or Doc [[ ]]', hint: 'Cross-link workspace item', run: () => setLinkPickerOpen(true) },
    ], []);

    const filteredSlashItems = useMemo(
        () => slashItems.filter(i => i.label.toLowerCase().includes(slashQuery) || i.id.includes(slashQuery)),
        [slashItems, slashQuery]
    );

    const executeSlashItem = useCallback((item: SlashItem) => {
        if (!editor) return;
        deleteSlashTrigger(editor);
        setSlashOpen(false);
        setSlashQuery('');
        item.run(editor);
    }, [editor, deleteSlashTrigger]);

    const handleEditorKeyDown = (e: React.KeyboardEvent) => {
        if (!slashOpen || filteredSlashItems.length === 0) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSlashIndex(i => (i + 1) % filteredSlashItems.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSlashIndex(i => (i - 1 + filteredSlashItems.length) % filteredSlashItems.length);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            executeSlashItem(filteredSlashItems[slashIndex]);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setSlashOpen(false);
        }
    };

    const insertCrossLink = (label: string, href: string) => {
        if (!editor) return;
        editor
            .chain()
            .focus()
            .insertContent(`<a href="${href}">[[${label}]]</a> `)
            .run();
        setLinkPickerOpen(false);
        setLinkQuery('');
    };

    const handleCreate = async () => {
        const cleanTitle = title.trim() || 'Untitled Document';
        try {
            setStatus('saving');
            const newId = await createDocument(cleanTitle, editor?.getHTML() || '', {
                parentId: initialParentId,
                projectId: initialProjectId,
            });
            setActiveDocId(newId);
            setStatus('saved');
            addToast({ type: 'success', title: 'Document Created', message: cleanTitle });
        } catch (error) {
            console.error("Create failed", error);
            setStatus('idle');
            addToast({ type: 'error', title: 'Create Failed' });
        }
    };

    const handleExportMarkdown = () => {
        if (!editor) return;
        const md = `# ${title || 'Untitled Document'}\n\n${htmlToMarkdown(editor.getHTML())}`;
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(title || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        addToast({ type: 'success', title: 'Markdown Exported' });
    };

    const handleCreateSubpage = async () => {
        if (activeDocId === 'new') {
            addToast({ type: 'warning', title: 'Save Page First', message: 'Publish this page before adding sub-pages.' });
            return;
        }
        const subId = await createDocument('Untitled Sub-page', '', {
            parentId: activeDocId,
            projectId: existingDoc?.projectId ?? null,
        });
        viewFile({
            id: subId,
            name: 'Untitled Sub-page',
            url: '#',
            fileType: 'hub_doc',
            docId: subId,
            projectId: existingDoc?.projectId,
        });
    };

    const parentDoc = existingDoc?.parentId ? allDocuments.find(d => d.id === existingDoc.parentId) : null;
    const childDocs = useMemo(() => activeDocId !== 'new' ? allDocuments.filter(d => d.parentId === activeDocId) : [], [allDocuments, activeDocId]);

    const filteredLinkTasks = useMemo(() => {
        const q = linkQuery.toLowerCase();
        return allTasks.filter(t => t.title.toLowerCase().includes(q)).slice(0, 6);
    }, [allTasks, linkQuery]);

    const filteredLinkDocs = useMemo(() => {
        const q = linkQuery.toLowerCase();
        return allDocuments.filter(d => d.id !== activeDocId && d.title.toLowerCase().includes(q)).slice(0, 6);
    }, [allDocuments, activeDocId, linkQuery]);

    const containerClasses = isEmbedded
        ? "w-full h-full bg-transparent flex flex-col"
        : "fixed inset-0 z-[200] bg-surface flex flex-col overflow-hidden";

    return (
        <motion.div
            initial={isEmbedded ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, pointerEvents: 'none' }}
            className={containerClasses}
        >
            {/* Header Bar (Full mode) */}
            {!isEmbedded && (
                <header className="h-20 border-b border-outline/10 bg-surface flex items-center justify-between px-8 flex-shrink-0 z-30 shadow-sm">
                    <div className="flex items-center gap-4 flex-1">
                        <div className="p-3 bg-primary/10 rounded-2xl text-primary">
                            <FileTextIcon className="h-6 w-6" />
                        </div>
                        <div className="flex-1 max-w-xl">
                            <input
                                type="text"
                                value={title}
                                onChange={e => { setTitle(e.target.value); if (activeDocId !== 'new') scheduleSave(editor?.getHTML() || ''); }}
                                onBlur={() => flushSave()}
                                placeholder="Untitled Document"
                                className="text-2xl font-black bg-transparent border-none focus:outline-none w-full placeholder-on-surface-variant/20 text-on-surface tracking-tight"
                            />
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        {activeDocId === 'new' && (
                            <button
                                onClick={handleCreate}
                                disabled={!title.trim()}
                                className="px-6 py-2.5 bg-primary text-on-primary text-xs font-black uppercase tracking-widest rounded-2xl shadow-m3-md hover:bg-primary/90 disabled:opacity-50 transition-all"
                            >
                                Publish Doc
                            </button>
                        )}
                        <button onClick={onClose} className="p-3 bg-surface-variant/30 hover:bg-danger/10 text-on-surface-variant hover:text-danger rounded-2xl transition-all border border-outline/10">
                            <XIcon className="h-5 w-5" />
                        </button>
                    </div>
                </header>
            )}

            {/* Scrollable Editor Container */}
            <div className={`flex-1 overflow-y-auto relative custom-scrollbar pb-24 ${isEmbedded ? 'bg-transparent' : 'bg-surface-variant/30'}`}>
                <div className="max-w-[960px] mx-auto pt-6 px-4 flex flex-col items-center">

                    {/* Floating Toolbar */}
                    <MenuBar
                        editor={editor}
                        onOpenLinkPicker={() => setLinkPickerOpen(true)}
                        onExportMarkdown={handleExportMarkdown}
                    />

                    {/* Page Container */}
                    <div
                        className={`mt-6 w-full max-w-[850px] bg-surface shadow-[0_20px_50px_rgba(0,0,0,0.08)] border border-outline/10 cursor-text transition-all relative ${isEmbedded ? 'rounded-[2rem] min-h-[75vh]' : 'rounded-[0.75rem] min-h-[900px]'}`}
                        onKeyDown={handleEditorKeyDown}
                    >
                        {/* Notion-style Page Header (always editable, even in embedded viewer) */}
                        <div className="px-6 sm:px-14 pt-10 pb-2 border-b border-outline/10">
                            {parentDoc && (
                                <button
                                    type="button"
                                    onClick={() => viewFile({ id: parentDoc.id, name: parentDoc.title, url: '#', fileType: 'hub_doc', docId: parentDoc.id, projectId: parentDoc.projectId })}
                                    className="text-[10px] font-black uppercase tracking-widest text-primary/70 hover:text-primary mb-2 inline-flex items-center gap-1"
                                >
                                    ← Back to {parentDoc.title}
                                </button>
                            )}

                            <div className="flex items-center gap-3 justify-between">
                                <input
                                    type="text"
                                    value={title}
                                    onChange={e => { setTitle(e.target.value); if (activeDocId !== 'new') scheduleSave(editor?.getHTML() || ''); }}
                                    onBlur={() => flushSave()}
                                    placeholder="Untitled Page"
                                    className="text-3xl font-black bg-transparent border-none focus:outline-none w-full placeholder-on-surface-variant/25 text-on-surface tracking-tight"
                                />
                                {activeDocId === 'new' && (
                                    <button
                                        type="button"
                                        onClick={handleCreate}
                                        className="px-5 py-2.5 bg-primary text-on-primary text-[11px] font-black uppercase tracking-widest rounded-xl shadow-m3-sm hover:bg-primary/90 shrink-0"
                                    >
                                        Publish
                                    </button>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-3 mt-2 pb-3 text-[10px] font-black uppercase tracking-widest text-on-surface-variant/50">
                                <AnimatePresence mode="wait">
                                    {status === 'saved' ? (
                                        <motion.span key="saved" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-1 text-success">
                                            <CheckCircle2 className="h-3 w-3" /> Saved
                                        </motion.span>
                                    ) : status === 'saving' ? (
                                        <motion.span key="saving" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-1">
                                            <span className="h-2 w-2 rounded-full border-2 border-primary border-t-transparent animate-spin" /> Syncing...
                                        </motion.span>
                                    ) : (
                                        <span key="idle">{activeDocId === 'new' ? 'Unsaved Draft' : 'Synced'}</span>
                                    )}
                                </AnimatePresence>
                                <span>•</span>
                                <span>Type &quot;/&quot; for blocks</span>
                                {activeDocId !== 'new' && (
                                    <>
                                        <span>•</span>
                                        <button type="button" onClick={handleCreateSubpage} className="text-primary hover:underline inline-flex items-center gap-1">
                                            <PlusIcon className="h-3 w-3" /> Add Sub-page
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Slash Command Palette */}
                        <AnimatePresence>
                            {slashOpen && filteredSlashItems.length > 0 && (
                                <motion.div
                                    initial={{ opacity: 0, y: -6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    className="mx-6 sm:mx-14 mt-3 p-2 bg-surface border border-outline/30 rounded-2xl shadow-2xl z-30 max-w-sm"
                                >
                                    <p className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-on-surface-variant/50">Insert Block</p>
                                    {filteredSlashItems.map((item, idx) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onMouseDown={(e) => { e.preventDefault(); executeSlashItem(item); }}
                                            className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between text-xs transition-colors ${idx === slashIndex ? 'bg-primary/15 text-primary font-bold' : 'text-on-surface hover:bg-surface-variant/40'}`}
                                        >
                                            <span>{item.label}</span>
                                            <span className="text-[10px] opacity-60">{item.hint}</span>
                                        </button>
                                    ))}
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* [[Task]] / [[Doc]] Cross-Link Picker */}
                        <AnimatePresence>
                            {linkPickerOpen && (
                                <motion.div
                                    initial={{ opacity: 0, y: -6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    className="mx-6 sm:mx-14 mt-3 p-4 bg-surface border border-primary/30 rounded-2xl shadow-2xl z-30 max-w-md space-y-3"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-primary">Link Workspace Task or Doc</span>
                                        <button type="button" onClick={() => setLinkPickerOpen(false)} className="text-on-surface-variant hover:text-danger"><XIcon className="w-4 h-4" /></button>
                                    </div>
                                    <input
                                        autoFocus
                                        type="text"
                                        value={linkQuery}
                                        onChange={e => setLinkQuery(e.target.value)}
                                        placeholder="Filter tasks or documents..."
                                        className="w-full px-3 py-2 text-xs rounded-xl bg-surface-variant/30 border border-outline/20 focus:outline-none focus:ring-2 ring-primary/30"
                                    />
                                    <div className="max-h-48 overflow-y-auto space-y-1">
                                        {filteredLinkDocs.map(d => (
                                            <button
                                                key={d.id}
                                                type="button"
                                                onClick={() => insertCrossLink(d.title, `#kwhub-doc:${d.id}`)}
                                                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-primary/10 text-xs flex items-center justify-between"
                                            >
                                                <span className="font-semibold truncate">📄 {d.title}</span>
                                                <span className="text-[9px] uppercase opacity-50">Doc</span>
                                            </button>
                                        ))}
                                        {filteredLinkTasks.map(t => (
                                            <button
                                                key={t.id}
                                                type="button"
                                                onClick={() => insertCrossLink(t.title, `#kwhub-task:${t.id}`)}
                                                className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-primary/10 text-xs flex items-center justify-between"
                                            >
                                                <span className="font-semibold truncate">✅ {t.title}</span>
                                                <span className="text-[9px] uppercase opacity-50">Task</span>
                                            </button>
                                        ))}
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <div onClick={() => editor?.chain().focus().run()}>
                            <EditorContent editor={editor} />
                        </div>

                        {/* Child Sub-pages Footer */}
                        {childDocs.length > 0 && (
                            <div className="px-6 sm:px-14 pb-8 pt-4 border-t border-outline/10">
                                <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant/50 mb-3">Sub-pages ({childDocs.length})</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {childDocs.map(child => (
                                        <button
                                            key={child.id}
                                            type="button"
                                            onClick={() => viewFile({ id: child.id, name: child.title, url: '#', fileType: 'hub_doc', docId: child.id, projectId: child.projectId })}
                                            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-variant/20 hover:bg-primary/10 text-left text-xs font-bold text-on-surface transition-colors"
                                        >
                                            <FileTextIcon className="w-4 h-4 text-primary shrink-0" />
                                            <span className="truncate">{child.title}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="mt-6 flex items-center gap-3 opacity-30">
                        <UsersIcon className="h-4 w-4" />
                        <span className="text-[10px] font-black uppercase tracking-widest">Auto-synced Knowledge Vault</span>
                    </div>
                </div>
            </div>
        </motion.div>
    );
};

export default DocumentEditor;
