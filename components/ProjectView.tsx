import React, { useState, useMemo, useEffect } from 'react';
import KanbanBoard from './KanbanBoard';
import GanttView from './GanttView';
import ProjectSettingsView from './ProjectSettingsView';
import TableView from './TableView';
import ProjectDocsView from './ProjectDocsView';
import {
    PlusIcon, SettingsIcon, FilterIcon,
    ListTodoIcon, LayoutDashboardIcon,
    FileTextIcon, TableIcon, ShareIcon,
    SearchIcon, ActivityIcon,
    CheckCircle2, DownloadIcon, XIcon
} from './icons';
import { useAppContext } from '../contexts/AppContext';
import { SavedFilter, TaskPriority, User } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import { isTaskCompleted } from '../utils';

type ViewMode = 'kanban' | 'list' | 'gantt' | 'table' | 'settings' | 'docs';

const ViewSwitcher: React.FC<{ viewMode: ViewMode; setViewMode: (mode: ViewMode) => void; }> = ({ viewMode, setViewMode }) => {
    const views: { id: ViewMode; label: string | null; icon: React.ReactNode; shortcut?: string }[] = [
        { id: 'kanban', label: 'Board', icon: <LayoutDashboardIcon className="h-4 w-4" />, shortcut: '1' },
        { id: 'list', label: 'List', icon: <ListTodoIcon className="h-4 w-4" />, shortcut: '2' },
        { id: 'gantt', label: 'Gantt', icon: <ActivityIcon className="h-4 w-4" />, shortcut: '3' },
        { id: 'table', label: 'Table', icon: <TableIcon className="h-4 w-4" />, shortcut: '4' },
        { id: 'docs', label: 'Docs', icon: <FileTextIcon className="h-4 w-4" />, shortcut: '5' },
        { id: 'settings', label: null, icon: <SettingsIcon className="h-4 w-4" /> },
    ];

    return (
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-surface-variant/30 border border-outline/10 max-w-full overflow-x-auto no-scrollbar shadow-inner">
            {views.map((view) => {
                const isActive = viewMode === view.id;
                return (
                    <button
                        key={view.id}
                        onClick={() => setViewMode(view.id)}
                        title={view.shortcut ? `${view.label} (Press ${view.shortcut})` : 'Project Settings'}
                        className={`group relative flex items-center gap-2 px-3 sm:px-4 py-2 text-sm font-bold rounded-xl transition-all duration-300 flex-shrink-0
                            ${isActive ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'}`}
                    >
                        {isActive && <motion.div layoutId="view-highlight" className="absolute inset-0 bg-surface shadow-sm ring-1 ring-primary/20 rounded-xl" transition={{ type: 'spring', bounce: 0.2, duration: 0.6 }} />}
                        <span className="relative z-10">{view.icon}</span>
                        {view.label && <span className={`relative z-10 whitespace-nowrap ${!isActive ? 'hidden md:inline' : 'inline'}`}>{view.label}</span>}
                    </button>
                );
            })}
        </div>
    );
};

const ProjectView: React.FC = () => {
  const { selectedProject, tasks, editTask, projectSubView, setProjectSubView, allUsers, addToast } = useAppContext();
  const [showFilters, setShowFilters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [hideCompleted, setHideCompleted] = useState(false);
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([]);
  const [newFilterName, setNewFilterName] = useState('');

  // Load saved filter views for the selected project from localStorage ($0 cost)
  useEffect(() => {
    if (!selectedProject) return;
    try {
      const raw = localStorage.getItem(`kwhub_saved_filters_${selectedProject.id}`);
      setSavedFilters(raw ? JSON.parse(raw) : []);
    } catch {
      setSavedFilters([]);
    }
  }, [selectedProject]);

  const persistSavedFilters = (next: SavedFilter[]) => {
    setSavedFilters(next);
    if (!selectedProject) return;
    try {
      localStorage.setItem(`kwhub_saved_filters_${selectedProject.id}`, JSON.stringify(next));
    } catch { /* ignore quota errors */ }
  };

  const handleSaveCurrentFilter = () => {
    const trimmed = newFilterName.trim();
    if (!trimmed) return;
    const item: SavedFilter = {
      id: `sf-${Date.now()}`,
      name: trimmed,
      filter: {
        keyword: searchQuery || undefined,
        priorities: priorityFilter !== 'all' ? [priorityFilter as TaskPriority] : undefined,
        assigneeIds: assigneeFilter !== 'all' ? [assigneeFilter] : undefined,
        hideCompleted,
      },
    };
    persistSavedFilters([...savedFilters, item]);
    setNewFilterName('');
    addToast({ type: 'success', title: 'View Saved', message: `"${trimmed}" pinned for quick access.` });
  };

  const handleApplySavedFilter = (sf: SavedFilter) => {
    setSearchQuery(sf.filter.keyword || '');
    setPriorityFilter(sf.filter.priorities?.[0] || 'all');
    setAssigneeFilter(sf.filter.assigneeIds?.[0] || 'all');
    setHideCompleted(Boolean(sf.filter.hideCompleted));
  };

  const handleExportCsv = () => {
    if (!selectedProject) return;
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const statusMap = new Map((selectedProject.workflow || []).map(s => [s.id, s.name]));
    const userMap = new Map(allUsers.map(u => [u.id, u.name]));

    const headers = ['Title', 'Status', 'Priority', 'Assignees', 'Due Date', 'Completed', 'Description'];
    const rows = filteredTasks.map(t => [
      t.title,
      statusMap.get(t.status) || t.status,
      t.priority,
      (t.assigneeIds || []).map(id => userMap.get(id) || id).join('; '),
      t.dueDate ? new Date(t.dueDate).toISOString().split('T')[0] : '',
      isTaskCompleted(t, selectedProject) ? 'Yes' : 'No',
      t.description || '',
    ].map(escapeCsv).join(','));

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-tasks.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addToast({ type: 'success', title: 'CSV Exported', message: `Exported ${filteredTasks.length} tasks.` });
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
        const matchesSearch = task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                             (task.description || '').toLowerCase().includes(searchQuery.toLowerCase());
        const matchesPriority = priorityFilter === 'all' || task.priority === priorityFilter;
        const matchesAssignee = assigneeFilter === 'all' || task.assigneeIds?.includes(assigneeFilter);
        const isHidden = hideCompleted && isTaskCompleted(task, selectedProject);

        return matchesSearch && matchesPriority && matchesAssignee && !isHidden;
    });
  }, [tasks, searchQuery, priorityFilter, assigneeFilter, hideCompleted, selectedProject]);

  const projectMembers = useMemo(() => {
    if (!selectedProject) return [];
    return (selectedProject.memberIds || [])
      .map(id => allUsers.find(u => u.id === id))
      .filter((u): u is User => !!u);
  }, [selectedProject, allUsers]);

  if (!selectedProject) return null;

  const activeFiltersCount = (searchQuery ? 1 : 0) + (priorityFilter !== 'all' ? 1 : 0) + (assigneeFilter !== 'all' ? 1 : 0) + (hideCompleted ? 1 : 0);

  return (
    <div className="h-full flex flex-col gap-3 sm:gap-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 sm:gap-4 px-0.5">
        {/* Desktop title (mobile shows active board & switcher in top Header) */}
        <div className="hidden sm:block">
            <div className="flex items-center gap-3">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: selectedProject.color }} />
                <h1 className="text-2xl lg:text-3xl font-extrabold text-on-surface tracking-tight">{selectedProject.name}</h1>
            </div>
        </div>

        {/* Compact Toolbar Row */}
        <div className="flex items-center justify-between lg:justify-end gap-2 w-full lg:w-auto">
            <div className="flex-1 lg:flex-initial min-w-0">
                <ViewSwitcher viewMode={projectSubView as ViewMode} setViewMode={setProjectSubView} />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
                <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`h-10 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors border
                        ${showFilters || activeFiltersCount > 0 ? 'bg-primary/12 text-primary border-primary/30' : 'bg-surface text-on-surface-variant border-outline/30 hover:bg-surface-variant'}
                    `}
                    title="Filter tasks"
                >
                    <FilterIcon className="w-4 h-4" />
                    <span className="hidden md:inline">{activeFiltersCount > 0 ? `Filters (${activeFiltersCount})` : 'Filter'}</span>
                    {activeFiltersCount > 0 && <span className="md:hidden text-[11px] font-bold">{activeFiltersCount}</span>}
                </button>
                <button
                    onClick={handleExportCsv}
                    className="hidden sm:flex h-10 px-3 rounded-xl text-xs font-semibold items-center gap-1.5 bg-surface text-on-surface-variant border border-outline/30 hover:bg-surface-variant transition-colors"
                    title="Export current tasks to CSV"
                >
                    <DownloadIcon className="w-4 h-4" /> CSV
                </button>
                <button
                    onClick={() => editTask('new')}
                    title="New Item (Press C)"
                    className="hidden sm:flex h-10 items-center gap-1.5 px-4 bg-primary text-on-primary rounded-xl font-semibold text-xs shadow-m3-sm hover:bg-primary/90 transition-colors"
                >
                    <PlusIcon className="w-4 h-4" /> New
                </button>
            </div>
        </div>
      </div>

      {/* Quick Chips Bar: Compliance link + Saved Filters (only renders when present) */}
      {(selectedProject.complianceLink || savedFilters.length > 0) && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-0.5 -mt-1">
            {selectedProject.complianceLink && (
                <a href={selectedProject.complianceLink} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 text-primary border border-primary/20 rounded-xl text-xs font-semibold shrink-0 hover:bg-primary/15 transition-colors">
                    <ShareIcon className="w-3.5 h-3.5" /> Contracts
                </a>
            )}
            {savedFilters.map(sf => (
                <div key={sf.id} className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-xl bg-surface border border-outline/30 text-xs font-semibold text-on-surface shrink-0">
                    <button onClick={() => handleApplySavedFilter(sf)} className="hover:text-primary transition-colors">
                        {sf.name}
                    </button>
                    <button
                        onClick={() => persistSavedFilters(savedFilters.filter(item => item.id !== sf.id))}
                        className="p-0.5 text-on-surface-variant/50 hover:text-danger rounded"
                        title="Delete saved filter"
                    >
                        <XIcon className="w-3.5 h-3.5" />
                    </button>
                </div>
            ))}
        </div>
      )}

      <AnimatePresence>
        {showFilters && (
            <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
            >
                <div className="bg-surface p-6 rounded-[2rem] border border-outline/10 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-5 mb-2">
                    <div className="relative">
                        <label className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest mb-2 block px-1">Search Keywords</label>
                        <div className="relative">
                            <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant opacity-40" />
                            <input
                                type="text"
                                placeholder="Filter title..."
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                className="w-full bg-surface-variant/30 border border-outline/10 rounded-xl pl-11 pr-4 py-3 text-sm font-bold focus:ring-2 ring-primary/20 outline-none transition-all"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest mb-2 block px-1">Priority Strategy</label>
                        <select
                            value={priorityFilter}
                            onChange={e => setPriorityFilter(e.target.value)}
                            className="w-full bg-surface-variant/30 border border-outline/10 rounded-xl px-4 py-3 text-sm font-bold focus:ring-2 ring-primary/20 outline-none appearance-none cursor-pointer"
                        >
                            <option value="all">All Priorities</option>
                            <option value={TaskPriority.HIGH}>High Priority</option>
                            <option value={TaskPriority.MEDIUM}>Medium Priority</option>
                            <option value={TaskPriority.LOW}>Low Priority</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest mb-2 block px-1">Assigned Agent</label>
                        <select
                            value={assigneeFilter}
                            onChange={e => setAssigneeFilter(e.target.value)}
                            className="w-full bg-surface-variant/30 border border-outline/10 rounded-xl px-4 py-3 text-sm font-bold focus:ring-2 ring-primary/20 outline-none appearance-none cursor-pointer"
                        >
                            <option value="all">Everyone</option>
                            {projectMembers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                        </select>
                    </div>
                    <div className="flex flex-col justify-center">
                        <label className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest mb-2 block px-1">Visibility</label>
                        <button
                            onClick={() => setHideCompleted(!hideCompleted)}
                            className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-sm font-bold
                                ${hideCompleted ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-surface-variant/30 border-outline/10 text-on-surface-variant'}
                            `}
                        >
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${hideCompleted ? 'bg-primary border-primary text-white' : 'border-outline/50'}`}>
                                {hideCompleted && <CheckCircle2 className="w-3 h-3" />}
                            </div>
                            Hide Completed
                        </button>
                    </div>
                    <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-3 border-t border-outline/5 pt-4">
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                value={newFilterName}
                                onChange={e => setNewFilterName(e.target.value)}
                                placeholder="Name this filter view..."
                                className="bg-surface-variant/30 border border-outline/10 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 ring-primary/20"
                            />
                            <button
                                onClick={handleSaveCurrentFilter}
                                disabled={!newFilterName.trim()}
                                className="px-4 py-2 bg-primary text-on-primary rounded-xl text-[10px] font-black uppercase tracking-widest disabled:opacity-40"
                            >
                                Save View
                            </button>
                        </div>
                        <button
                            onClick={() => { setSearchQuery(''); setPriorityFilter('all'); setAssigneeFilter('all'); setHideCompleted(false); }}
                            className="px-4 py-2 text-[10px] font-black text-on-surface-variant uppercase tracking-widest hover:text-danger transition-colors"
                        >
                            Clear All Filters
                        </button>
                    </div>
                </div>
            </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 overflow-hidden sm:bg-surface/50 sm:rounded-[3rem] sm:border border-outline/10 sm:p-2">
        {projectSubView === 'kanban' && <KanbanBoard tasks={filteredTasks} mode="kanban" />}
        {projectSubView === 'list' && <KanbanBoard tasks={filteredTasks} mode="list" />}
        {projectSubView === 'gantt' && <GanttView tasks={filteredTasks} />}
        {projectSubView === 'table' && <TableView tasks={filteredTasks} project={selectedProject} />}
        {projectSubView === 'settings' && <ProjectSettingsView />}
        {projectSubView === 'docs' && <ProjectDocsView />}
      </div>
    </div>
  );
};

export default ProjectView;
