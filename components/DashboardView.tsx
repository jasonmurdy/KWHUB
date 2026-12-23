import React, { useMemo, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import {
    CheckCircle2,
    ClockIcon,
    PlusIcon,
    CalendarDaysIcon,
    AlertCircleIcon,
    ActivityIcon,
    MLSIcon,
    GlobeIcon,
    RocketIcon,
    ChevronRightIcon,
    SettingsIcon,
    CanvaIcon,
    XIcon,
    FlameIcon,
    TargetIcon,
    FormInputIcon
} from './icons';
import WelcomeEmptyState from './WelcomeEmptyState';
import { motion, AnimatePresence } from 'framer-motion';
import { isTaskCompleted, isTaskOverdue, isTaskDueToday, safeDate } from '../utils';
import { Task } from '../types';

const DTD2_WEEKLY_LETTERS = [
    ['A', 'W'], ['B', 'E'], ['D', 'O'], ['H', 'V'], ['C', 'K'],
    ['F', 'G'], ['J', 'Q', 'S'], ['L', 'N'], ['M', 'R'], ['I', 'U'],
    ['P', 'T'], ['X', 'Y', 'Z'], ['V', 'W']
];

const getDTD2Letters = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 1);
    const diff = now.getTime() - start.getTime();
    const week = Math.floor(Math.floor(diff / (1000 * 60 * 60 * 24)) / 7);
    return DTD2_WEEKLY_LETTERS[week % 13];
};

const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
};

const UtilityBelt: React.FC = () => {
    const { currentUser, updateUserProfile } = useAppContext();
    const [isManaging, setIsManaging] = useState(false);

    const links = useMemo(() => currentUser?.quickLinks || [
        { id: '1', label: 'MLS', url: 'https://matrix.mls.com', iconType: 'mls' as const },
        { id: '2', label: 'GeoWarehouse', url: 'https://www.geowarehouse.ca', iconType: 'geo' as const },
        { id: '3', label: 'ShowingTime', url: 'https://www.showingtime.com', iconType: 'showing' as const },
        { id: '4', label: 'Canva', url: 'https://canva.com', iconType: 'canva' as const },
    ], [currentUser?.quickLinks]);

    const getIcon = (type: string) => {
        switch (type) {
            case 'mls': return <MLSIcon className="w-4 h-4" />;
            case 'geo': return <GlobeIcon className="w-4 h-4" />;
            case 'showing': return <ClockIcon className="w-4 h-4" />;
            case 'canva': return <CanvaIcon className="w-4 h-4" />;
            default: return <RocketIcon className="w-4 h-4" />;
        }
    };

    const addLink = () => {
        const label = prompt("Link Name:");
        if (!label) return;
        const url = prompt("URL (https://...):");
        if (!url) return;
        const type = prompt("Icon Type (mls, geo, showing, canva, custom):", "custom") as 'mls' | 'geo' | 'showing' | 'canva' | 'custom';
        updateUserProfile({ quickLinks: [...links, { id: Date.now().toString(), label, url, iconType: type }] });
    };

    const removeLink = (id: string) => {
        if (confirm("Remove this shortcut?")) {
            updateUserProfile({ quickLinks: links.filter(l => l.id !== id) });
        }
    };

    return (
        <div className="flex items-center gap-1.5 bg-surface border border-outline/30 p-1.5 rounded-2xl w-full sm:w-auto shadow-m3-sm">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 sm:max-w-[420px]">
                {links.map(link => (
                    <div key={link.id} className="relative flex-shrink-0">
                        <a
                            href={link.url}
                            target="_blank"
                            rel="noreferrer"
                            className={`flex items-center gap-2 px-3 py-2 min-h-[36px] hover:bg-surface-variant rounded-xl transition-colors whitespace-nowrap
                                ${isManaging ? 'pr-8 bg-surface-variant/60 border border-outline/20' : ''}
                            `}
                        >
                            <span className="text-primary">{getIcon(link.iconType)}</span>
                            <span className="text-xs font-semibold text-on-surface">{link.label}</span>
                        </a>
                        {isManaging && (
                            <button
                                onClick={() => removeLink(link.id)}
                                className="absolute right-1 top-1/2 -translate-y-1/2 bg-danger text-white rounded-lg p-1 shadow-sm z-10"
                                aria-label={`Remove ${link.label}`}
                            >
                                <XIcon className="w-3 h-3" />
                            </button>
                        )}
                    </div>
                ))}
            </div>
            <div className="h-5 w-px bg-outline/25 shrink-0" />
            <div className="flex items-center gap-1 shrink-0">
                <button
                    onClick={() => setIsManaging(!isManaging)}
                    className={`w-9 h-9 flex items-center justify-center rounded-xl transition-colors ${isManaging ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:bg-surface-variant'}`}
                    title="Manage Shortcuts"
                >
                    <SettingsIcon className="w-4 h-4" />
                </button>
                {isManaging && (
                    <button
                        onClick={addLink}
                        className="w-9 h-9 flex items-center justify-center text-primary hover:bg-primary/10 rounded-xl transition-colors"
                        title="Add Shortcut"
                    >
                        <PlusIcon className="w-4 h-4" />
                    </button>
                )}
            </div>
        </div>
    );
};
UtilityBelt.displayName = 'UtilityBelt';

const StatCard = ({
    label,
    count,
    icon: Icon,
    color,
    isActive = false,
    onClick,
}: {
    label: string;
    count: number;
    icon: React.ElementType;
    color: string;
    isActive?: boolean;
    onClick: () => void;
}) => (
    <button
        onClick={onClick}
        className={`w-full bg-surface border rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 shadow-m3-sm transition-all text-left min-h-[72px]
            ${isActive
                ? 'border-primary ring-2 ring-primary/15 shadow-m3-md'
                : 'border-outline/30 hover:border-outline/60'}`}
    >
        <div
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${color}16`, color }}
        >
            <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
            <p className="text-xl sm:text-2xl font-extrabold text-on-surface leading-none mb-1">{count}</p>
            <p className="text-xs font-medium text-on-surface-variant truncate">{label}</p>
        </div>
    </button>
);
StatCard.displayName = 'StatCard';

const DashboardView: React.FC = () => {
    const {
        currentUser,
        projects,
        allTasks,
        habits,
        habitLogs,
        viewTask,
        viewLead,
        editTask,
        updateTask,
        setActiveView,
        logHabit,
        addToast,
        isLoading,
    } = useAppContext();

    const dtd2 = useMemo(() => getDTD2Letters(), []);
    const todayStr = new Date().toISOString().split('T')[0];
    const [activeFilter, setActiveFilter] = useState<'action' | 'today' | 'scheduled' | 'events'>('today');

    const metrics = useMemo(() => {
        const myTasks = allTasks.filter(t => t.assigneeIds?.includes(currentUser?.id || ''));

        const actionNeeded = myTasks.filter(t => {
            if (!t.dueDate) return false;
            return isTaskOverdue(t, projects.find(p => p.id === t.projectId));
        });

        const todayTasks = myTasks.filter(t => {
            if (!t.dueDate) return false;
            return isTaskDueToday(t, projects.find(p => p.id === t.projectId));
        });

        const scheduledTasks = myTasks.filter(t => {
            if (!t.dueDate || isTaskCompleted(t, projects.find(p => p.id === t.projectId))) return false;
            const due = new Date(t.dueDate);
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            return due > today && !isTaskDueToday(t, projects.find(p => p.id === t.projectId));
        });

        const eventsToday = myTasks.filter(t => {
            if (!t.eventDate) return false;
            const eventDate = safeDate(t.eventDate);
            return eventDate.toISOString().split('T')[0] === todayStr;
        });

        return {
            actionCount: actionNeeded.length,
            todayCount: todayTasks.length,
            scheduledCount: scheduledTasks.length,
            eventCount: eventsToday.length,
            actionNeeded,
            todayTasks,
            scheduledTasks,
            eventsToday,
            leads: allTasks.filter(t =>
                (t.taskType === 'Listing' || t.taskType === 'Consult' || t.tags?.includes('Lead')) &&
                !isTaskCompleted(t, projects.find(p => p.id === t.projectId)) &&
                !t.isUrgentDismissed
            ).slice(0, 5)
        };
    }, [allTasks, currentUser, projects, todayStr]);

    const queueTasks = useMemo(() => {
        switch (activeFilter) {
            case 'action': return metrics.actionNeeded;
            case 'scheduled': return metrics.scheduledTasks;
            case 'events': return metrics.eventsToday;
            case 'today':
            default: return metrics.todayTasks;
        }
    }, [activeFilter, metrics]);

    const handleQuickComplete = (e: React.MouseEvent, task: Task) => {
        e.stopPropagation();
        const project = projects.find(p => p.id === task.projectId);
        if (!project?.workflow?.length) return;
        const doneStatus =
            project.workflow.find(s => ['done', 'complete', 'closed', 'archived', 'sold', 'launched'].includes(s.name.toLowerCase()) || s.id === 'done') ||
            project.workflow[project.workflow.length - 1];
        if (!doneStatus) return;
        updateTask(task.id, { status: doneStatus.id });
        addToast({ type: 'success', title: 'Completed', message: task.title });
    };

    if (!currentUser) return null;
    if (projects.length === 0 && !isLoading) return <WelcomeEmptyState />;

    return (
        <div className="flex flex-col gap-4 sm:gap-6 max-w-[1600px] mx-auto pb-6">
            {/* Compact Mobile-First Header */}
            <div className="flex flex-col gap-3 sm:gap-4">
                <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold text-primary">{getGreeting()}, {currentUser.name.split(' ')[0]}</p>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight leading-tight">Today&apos;s Hub</h1>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            onClick={() => editTask('new')}
                            className="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-bold shadow-m3-sm hover:bg-primary/90"
                        >
                            <PlusIcon className="w-4 h-4" /> New Task
                        </button>
                        <button
                            onClick={() => setActiveView('habits')}
                            className="w-10 h-10 sm:w-auto sm:px-3.5 sm:py-2.5 bg-surface border border-outline/30 text-on-surface rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold hover:border-primary/40 shadow-m3-sm"
                            title="Habits"
                        >
                            <TargetIcon className="w-4 h-4 text-secondary" />
                            <span className="hidden sm:inline">Habits</span>
                        </button>
                        <button
                            onClick={() => setActiveView('forms')}
                            className="w-10 h-10 sm:w-auto sm:px-3.5 sm:py-2.5 bg-surface border border-outline/30 text-on-surface rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold hover:border-primary/40 shadow-m3-sm"
                            title="Forms"
                        >
                            <FormInputIcon className="w-4 h-4 text-success" />
                            <span className="hidden sm:inline">Forms</span>
                        </button>
                    </div>
                </div>

                <UtilityBelt />
            </div>

            {/* Responsive 2x2 Mobile / 4-Col Desktop Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                <StatCard label="Overdue" count={metrics.actionCount} icon={AlertCircleIcon} color="#EF4444" isActive={activeFilter === 'action'} onClick={() => setActiveFilter('action')} />
                <StatCard label="Due Today" count={metrics.todayCount} icon={ClockIcon} color="#6366f1" isActive={activeFilter === 'today'} onClick={() => setActiveFilter('today')} />
                <StatCard label="Upcoming" count={metrics.scheduledCount} icon={CalendarDaysIcon} color="#ec4899" isActive={activeFilter === 'scheduled'} onClick={() => setActiveFilter('scheduled')} />
                <StatCard label="Events Today" count={metrics.eventCount} icon={CalendarDaysIcon} color="#10b981" isActive={activeFilter === 'events'} onClick={() => setActiveFilter('events')} />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6 items-start">
                {/* Priority Queue */}
                <div className="xl:col-span-8">
                    <div className="bg-surface rounded-3xl border border-outline/30 shadow-m3-sm flex flex-col min-h-[340px] sm:min-h-[460px] overflow-hidden">
                        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-outline/15 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <span className={`w-2 h-2 rounded-full ${activeFilter === 'action' ? 'bg-danger' : 'bg-primary'}`} />
                                <h2 className="text-sm font-bold text-on-surface">
                                    {activeFilter === 'action' ? 'Overdue & Action Needed' : activeFilter === 'scheduled' ? 'Upcoming Schedule' : activeFilter === 'events' ? 'Events Today' : "Today's Focus"}
                                </h2>
                            </div>
                            <span className="text-[11px] font-semibold text-primary bg-primary/10 px-3 py-1 rounded-full">
                                DTD2: {dtd2.join(' & ')}
                            </span>
                        </div>

                        <div className="flex-1 overflow-y-auto divide-y divide-outline/10 custom-scrollbar">
                            <AnimatePresence mode="popLayout">
                                {queueTasks.map(task => {
                                    const proj = projects.find(p => p.id === task.projectId);
                                    return (
                                        <motion.div
                                            key={task.id}
                                            layout
                                            initial={{ opacity: 0, y: 4 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, height: 0 }}
                                            onClick={() => (task.taskType === 'Listing' || task.taskType === 'Consult') ? viewLead(task) : viewTask(task)}
                                            className="flex items-center gap-3 px-4 py-3.5 sm:px-6 hover:bg-surface-variant/60 active:bg-surface-variant cursor-pointer transition-colors"
                                        >
                                            <button
                                                type="button"
                                                onClick={(e) => handleQuickComplete(e, task)}
                                                className="w-10 h-10 -ml-2 flex items-center justify-center rounded-xl text-on-surface-variant/50 hover:text-success hover:bg-success/10 shrink-0 transition-colors"
                                                aria-label={`Complete ${task.title}`}
                                                title="Mark done"
                                            >
                                                <CheckCircle2 className="w-6 h-6" />
                                            </button>
                                            <div className="flex-1 min-w-0">
                                                <h4 className="text-sm sm:text-[15px] font-semibold text-on-surface truncate leading-snug">{task.title}</h4>
                                                <div className="flex items-center gap-2 mt-0.5 text-xs text-on-surface-variant">
                                                    {proj && (
                                                        <span className="inline-flex items-center gap-1.5 truncate">
                                                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: proj.color }} />
                                                            <span className="truncate">{proj.name}</span>
                                                        </span>
                                                    )}
                                                    <span>•</span>
                                                    <span className="shrink-0">
                                                        {safeDate(activeFilter === 'events' ? task.eventDate : task.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                                    </span>
                                                </div>
                                            </div>
                                            <ChevronRightIcon className="w-4 h-4 text-on-surface-variant/40 shrink-0" />
                                        </motion.div>
                                    );
                                })}
                            </AnimatePresence>

                            {queueTasks.length === 0 && (
                                <div className="py-20 text-center text-on-surface-variant/60 flex flex-col items-center gap-2 px-4">
                                    <CheckCircle2 className="w-12 h-12 text-success/50 mb-1" />
                                    <p className="text-sm font-bold text-on-surface">All clear here</p>
                                    <p className="text-xs">Tap the + button below to add a new task.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Secondary Column: Leads + Habits */}
                <div className="xl:col-span-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-4 sm:gap-6">
                    {/* Live Lead Feed */}
                    <section className="bg-surface rounded-3xl border border-outline/30 shadow-m3-sm overflow-hidden flex flex-col">
                        <div className="px-5 py-4 border-b border-outline/15 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <ActivityIcon className="w-4 h-4 text-danger" />
                                <h3 className="text-sm font-bold text-on-surface">Active Leads</h3>
                            </div>
                            <button onClick={() => setActiveView('leads')} className="text-xs font-semibold text-primary hover:underline py-1 px-2">
                                Pipeline →
                            </button>
                        </div>
                        <div className="p-3.5 space-y-2.5">
                            {metrics.leads.length > 0 ? (
                                metrics.leads.map(lead => (
                                    <button
                                        key={lead.id}
                                        onClick={() => viewLead(lead)}
                                        className="w-full text-left p-3.5 bg-surface-variant/50 border border-outline/20 rounded-2xl hover:border-primary/40 transition-colors"
                                    >
                                        <div className="flex justify-between items-start gap-2">
                                            <h4 className="text-sm font-semibold text-on-surface truncate">{lead.title.split('(')[0]}</h4>
                                            <span className="text-[11px] font-semibold text-danger bg-danger/10 px-2 py-0.5 rounded-lg shrink-0">{lead.tags?.[1] || 'Lead'}</span>
                                        </div>
                                        <p className="text-xs text-on-surface-variant mt-1">
                                            Captured {safeDate(lead.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </p>
                                    </button>
                                ))
                            ) : (
                                <p className="py-8 text-center text-xs text-on-surface-variant">No open leads right now</p>
                            )}
                        </div>
                    </section>

                    {/* Growth Tracks (Habits) */}
                    <section className="bg-surface rounded-3xl border border-outline/30 shadow-m3-sm overflow-hidden flex flex-col">
                        <div className="px-5 py-4 border-b border-outline/15 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <FlameIcon className="w-4 h-4 text-secondary" />
                                <h3 className="text-sm font-bold text-on-surface">Daily Habits</h3>
                            </div>
                            <button onClick={() => setActiveView('habits')} className="text-xs font-semibold text-primary hover:underline py-1 px-2">
                                View all →
                            </button>
                        </div>
                        <div className="p-4 space-y-3.5">
                            {habits.slice(0, 3).map(habit => {
                                const log = habitLogs.find(l => l.habitId === habit.id && l.date === todayStr);
                                const count = log?.count || 0;
                                const progress = Math.min((count / habit.targetCount) * 100, 100);
                                return (
                                    <div key={habit.id} className="space-y-1.5">
                                        <div className="flex justify-between items-center">
                                            <span className="text-sm font-semibold text-on-surface truncate pr-2">{habit.title}</span>
                                            <span className="text-xs font-semibold text-on-surface-variant shrink-0">{count} / {habit.targetCount}</span>
                                        </div>
                                        <div className="flex items-center gap-2.5">
                                            <div className="flex-1 h-2.5 bg-surface-variant rounded-full overflow-hidden">
                                                <motion.div
                                                    initial={{ width: 0 }}
                                                    animate={{ width: `${progress}%` }}
                                                    className="h-full rounded-full"
                                                    style={{ backgroundColor: habit.color || 'rgb(var(--color-primary))' }}
                                                />
                                            </div>
                                            <button
                                                onClick={() => logHabit(habit.id, count + 1)}
                                                className="w-9 h-9 flex items-center justify-center bg-surface-variant hover:bg-primary/15 text-on-surface hover:text-primary rounded-xl transition-colors shrink-0"
                                                aria-label={`Log ${habit.title}`}
                                            >
                                                <PlusIcon className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                            {habits.length === 0 && (
                                <p className="py-6 text-center text-xs text-on-surface-variant">No daily habits tracked yet</p>
                            )}
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
};

export default DashboardView;
