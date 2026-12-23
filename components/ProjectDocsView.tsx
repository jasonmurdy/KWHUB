import React, { useMemo, useRef, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { FileTextIcon, PlusIcon, TrashIcon, SearchIcon, UploadIcon } from './icons';
import { Document } from '../types';
import { markdownToHtml } from './DocumentEditor';

const ProjectDocsView: React.FC = () => {
    const {
        projectDocuments,
        createDocument,
        deleteDocument,
        selectedProject,
        viewFile,
        addToast,
    } = useAppContext();

    const [scopeFilter, setScopeFilter] = useState<'all' | 'project' | 'workspace'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleOpenInViewer = (doc: Document) => {
        viewFile({
            id: doc.id,
            name: doc.title,
            url: '#',
            fileType: 'hub_doc',
            docId: doc.id,
            projectId: doc.projectId,
        });
    };

    const handleCreateDoc = async (parentId: string | null = null, isWorkspaceWide = false) => {
        const title = parentId ? 'Untitled Sub-page' : isWorkspaceWide ? 'Untitled Workspace SOP' : 'Untitled Strategy';
        const newId = await createDocument(title, '', {
            parentId,
            projectId: isWorkspaceWide ? null : selectedProject?.id || null,
        });
        viewFile({
            id: newId,
            name: title,
            url: '#',
            fileType: 'hub_doc',
            docId: newId,
            projectId: isWorkspaceWide ? undefined : selectedProject?.id,
        });
    };

    const handleImportMarkdown = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const headingMatch = text.match(/^#\s+(.+)$/m);
            const title = headingMatch ? headingMatch[1].trim() : file.name.replace(/\.md$/i, '');
            const html = markdownToHtml(text);
            const newId = await createDocument(title, html, {
                projectId: scopeFilter === 'workspace' ? null : selectedProject?.id || null,
            });
            addToast({ type: 'success', title: 'Markdown Imported', message: title });
            viewFile({
                id: newId,
                name: title,
                url: '#',
                fileType: 'hub_doc',
                docId: newId,
                projectId: scopeFilter === 'workspace' ? undefined : selectedProject?.id,
            });
        } catch {
            addToast({ type: 'error', title: 'Import Failed', message: 'Could not read Markdown file.' });
        } finally {
            e.target.value = '';
        }
    };

    const filteredDocs = useMemo(() => {
        const q = searchQuery.toLowerCase();
        return projectDocuments.filter(doc => {
            if (scopeFilter === 'project' && !doc.projectId) return false;
            if (scopeFilter === 'workspace' && doc.projectId) return false;
            if (!q) return true;
            const plain = (doc.content || '').replace(/<[^>]*>?/gm, '').toLowerCase();
            return doc.title.toLowerCase().includes(q) || plain.includes(q);
        });
    }, [projectDocuments, scopeFilter, searchQuery]);

    // Build nested tree (root pages + their children)
    const { rootDocs, childrenByParent } = useMemo(() => {
        const docIds = new Set(filteredDocs.map(d => d.id));
        const byParent = new Map<string, Document[]>();
        const roots: Document[] = [];

        filteredDocs.forEach(d => {
            if (d.parentId && docIds.has(d.parentId)) {
                const list = byParent.get(d.parentId) || [];
                list.push(d);
                byParent.set(d.parentId, list);
            } else {
                roots.push(d);
            }
        });
        return { rootDocs: roots, childrenByParent: byParent };
    }, [filteredDocs]);

    if (!selectedProject) {
        return (
            <div className="flex h-full items-center justify-center text-center p-8">
                <p className="text-on-surface-variant">Please select a project to view its documents.</p>
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col gap-5 relative overflow-y-auto custom-scrollbar p-2 pb-24">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-on-surface">Knowledge Vault</h1>
                    <p className="text-on-surface-variant mt-1">
                        Nested SOPs, project wikis, and shared workspace docs for {selectedProject.name}.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".md,.markdown,.txt"
                        onChange={handleImportMarkdown}
                        className="hidden"
                    />
                    <button
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-2 px-4 py-2.5 text-xs font-black uppercase tracking-widest text-on-surface bg-surface border border-outline/20 rounded-2xl hover:border-primary/40 transition-all"
                    >
                        <UploadIcon className="h-4 w-4" /> Import .md
                    </button>
                    <button
                        onClick={() => handleCreateDoc(null, true)}
                        className="flex items-center gap-2 px-4 py-2.5 text-xs font-black uppercase tracking-widest text-primary bg-primary/10 border border-primary/20 rounded-2xl hover:bg-primary/20 transition-all"
                    >
                        <PlusIcon className="h-4 w-4" /> Workspace Wiki
                    </button>
                    <button
                        onClick={() => handleCreateDoc(null, false)}
                        className="flex items-center gap-2 px-5 py-2.5 text-xs font-black uppercase tracking-widest text-on-primary bg-primary rounded-2xl hover:bg-primary/90 transition-all shadow-m3-md"
                    >
                        <PlusIcon className="h-4 w-4" /> New Page
                    </button>
                </div>
            </div>

            {/* Scope Tabs + Search */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                <div className="flex items-center gap-1 p-1 bg-surface-variant/30 rounded-2xl border border-outline/10 w-fit">
                    {([
                        { id: 'all', label: 'All Docs' },
                        { id: 'project', label: selectedProject.name },
                        { id: 'workspace', label: 'Workspace Wiki' },
                    ] as const).map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setScopeFilter(tab.id)}
                            className={`px-4 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${
                                scopeFilter === tab.id ? 'bg-surface text-primary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="relative sm:w-72">
                    <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant/40" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Search vault pages..."
                        className="w-full pl-10 pr-4 py-2 bg-surface border border-outline/20 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 ring-primary/20"
                    />
                </div>
            </div>

            {/* Nested Page Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {rootDocs.map((doc) => {
                    const children = childrenByParent.get(doc.id) || [];
                    return (
                        <div
                            key={doc.id}
                            onClick={() => handleOpenInViewer(doc)}
                            className="group bg-surface p-6 rounded-[2rem] shadow-m3-sm border border-outline/30 hover:border-primary/50 hover:shadow-m3-lg transition-all cursor-pointer flex flex-col min-h-[16rem] relative overflow-hidden"
                        >
                            <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    <div className="p-2.5 bg-primary/5 rounded-2xl text-primary shadow-sm">
                                        <FileTextIcon className="w-5 h-5" />
                                    </div>
                                    <span className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest ${doc.projectId ? 'bg-surface-variant/50 text-on-surface-variant' : 'bg-primary/10 text-primary'}`}>
                                        {doc.projectId ? 'Project' : 'Workspace'}
                                    </span>
                                </div>
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); handleCreateDoc(doc.id, !doc.projectId); }}
                                        className="p-2 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded-xl"
                                        title="Add Sub-page"
                                    >
                                        <PlusIcon className="h-4 w-4" />
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); if (confirm('Delete this document permanently?')) deleteDocument(doc.id); }}
                                        className="p-2 text-on-surface-variant hover:text-danger hover:bg-danger/10 rounded-xl"
                                        title="Delete Page"
                                    >
                                        <TrashIcon className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>

                            <h3 className="font-black text-lg text-on-surface mb-2 line-clamp-2 tracking-tight">{doc.title}</h3>
                            <p className="text-xs text-on-surface-variant line-clamp-3 flex-1 opacity-65 leading-relaxed">
                                {(doc.content || '').replace(/<[^>]*>?/gm, '') || 'Type "/" inside to insert checklists, tables, or [[links]]...'}
                            </p>

                            {children.length > 0 && (
                                <div className="mt-3 pt-3 border-t border-outline/10 space-y-1">
                                    <p className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant/50">Sub-pages</p>
                                    {children.slice(0, 3).map(child => (
                                        <button
                                            key={child.id}
                                            onClick={(e) => { e.stopPropagation(); handleOpenInViewer(child); }}
                                            className="w-full text-left px-2.5 py-1 rounded-lg text-xs font-bold text-on-surface/80 hover:bg-primary/10 hover:text-primary truncate transition-colors"
                                        >
                                            ↳ {child.title}
                                        </button>
                                    ))}
                                    {children.length > 3 && (
                                        <p className="text-[10px] text-primary font-bold pl-2">+{children.length - 3} more</p>
                                    )}
                                </div>
                            )}

                            <div className="mt-4 pt-3 border-t border-outline/10 flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-on-surface-variant/40">
                                <span>Synced {doc.updatedAt ? new Date(doc.updatedAt).toLocaleDateString() : 'Just now'}</span>
                                <span className="text-primary opacity-0 group-hover:opacity-100 transition-all">Open →</span>
                            </div>
                        </div>
                    );
                })}

                {rootDocs.length === 0 && (
                    <div className="col-span-full flex flex-col items-center justify-center py-28 bg-surface-variant/10 border-2 border-dashed border-outline/10 rounded-[2.5rem] text-on-surface-variant/40">
                        <FileTextIcon className="h-16 w-16 opacity-20 mb-4" />
                        <p className="font-black uppercase tracking-[0.2em] text-sm">Vault Empty</p>
                        <p className="text-xs font-bold mt-2">Create nested SOPs, import Markdown (.md), or build a workspace wiki.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProjectDocsView;