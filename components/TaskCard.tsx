import React, { useMemo } from 'react';
import { Task, TaskPriority, User } from '../types';
import { CheckCircle2, CalendarDaysIcon, ClockIcon, PlayIcon, PauseIcon, TagIcon } from './icons';
import { useAppContext } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { motion } from 'framer-motion';
import { isTaskCompleted, isTaskOverdue, isTaskDueToday, safeDate } from '../utils';

interface TaskCardProps {
  task: Task;
  isSelected?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}

const priorityConfig: Record<TaskPriority, { bar: string; bg: string; text: string; label: string }> = {
  [TaskPriority.HIGH]: { bar: 'bg-danger', bg: 'bg-danger/10', text: 'text-danger', label: 'High' },
  [TaskPriority.MEDIUM]: { bar: 'bg-warning', bg: 'bg-warning/10', text: 'text-warning', label: 'Med' },
  [TaskPriority.LOW]: { bar: 'bg-success', bg: 'bg-success/10', text: 'text-success', label: 'Low' },
};

const TaskCardComponent: React.FC<TaskCardProps> = ({ task, isSelected, onClick }) => {
    const { projects, allUsers, updateTask, startFocusSession, focusState, pauseFocusSession, cardVisibilityConfig } = useAppContext();
    const { addToast } = useToast();

    const project = useMemo(() => projects.find(p => p.id === task.projectId), [projects, task.projectId]);
    const workflow = useMemo(() => project?.workflow || [], [project]);
    const currentStatusObj = useMemo(() => workflow.find(s => s.id === task.status), [workflow, task.status]);

    const assignees = useMemo(() => {
        const ids = task.assigneeIds || [];
        if (task.assignees && Array.isArray(task.assignees) && task.assignees.length > 0) return task.assignees;
        return ids
            .map(id => allUsers.find(u => u.id === id))
            .filter((u): u is User => !!u);
    }, [task.assignees, task.assigneeIds, allUsers]);

    const activeCustomFields = useMemo(() => {
        if (!project?.customFields || !task.customFieldValues) return [];
        return project.customFields.filter(f => {
            const val = task.customFieldValues?.[f.id];
            return val !== undefined && val !== null && val !== '';
        });
    }, [project, task.customFieldValues]);

    const subtasks = task.subtasks || [];
    const completedSubtasks = subtasks.filter(s => s.isCompleted).length;

    const doneStatus = useMemo(() => {
        return workflow.find(s => ['done', 'complete', 'closed', 'archived', 'sold', 'launched'].includes(s.name.toLowerCase()) || s.id === 'done') || (workflow.length > 0 ? workflow[workflow.length - 1] : undefined);
    }, [workflow]);

    const isCompleted = isTaskCompleted(task, project);
    const dueDate = safeDate(task.dueDate);
    const isOverdue = isTaskOverdue(task, project);
    const isDueToday = isTaskDueToday(task, project);
    const isFocused = focusState.taskId === task.id && focusState.isActive;
    const config = priorityConfig[task.priority] || priorityConfig[TaskPriority.MEDIUM];

    const handleToggleComplete = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!project) return;
        if (isCompleted && workflow.length > 0) {
            updateTask(task.id, { status: workflow[0].id });
        } else if (doneStatus) {
            updateTask(task.id, { status: doneStatus.id });
            addToast({ type: 'success', title: 'Task Completed', message: task.title });
        }
    };

    const handleToggleFocus = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (isFocused) pauseFocusSession();
        else startFocusSession(task);
    };

    const handleQuickMoveStatus = (e: React.ChangeEvent<HTMLSelectElement>) => {
        e.stopPropagation();
        const nextStatusId = e.target.value;
        if (nextStatusId && nextStatusId !== task.status) {
            updateTask(task.id, { status: nextStatusId });
        }
    };

    return (
        <motion.div
            layout="position"
            onClick={onClick}
            className={`group relative bg-surface rounded-2xl shadow-m3-sm border transition-all duration-150 cursor-pointer overflow-hidden
                ${isSelected ? 'ring-2 ring-primary border-primary z-10' : 'border-outline/35 hover:border-primary/40 hover:shadow-m3-md'}
                ${isFocused ? 'ring-2 ring-primary/50 ' + config.bg : ''}
                ${isCompleted ? 'opacity-65' : ''}
            `}
        >
            {/* Priority edge indicator */}
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${config.bar} ${isCompleted ? 'opacity-30' : ''}`} />

            <div className="pl-3.5 pr-3 py-3 sm:pl-4 sm:pr-3.5 sm:py-3.5 flex flex-col gap-2.5">
                {/* Title + Touch-Friendly Action Controls */}
                <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                            {cardVisibilityConfig.showPriority && (
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${config.bg} ${config.text}`}>
                                    {config.label}
                                </span>
                            )}
                            {project && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-on-surface-variant truncate">
                                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: project.color }} />
                                    <span className="truncate">{project.name}</span>
                                </span>
                            )}
                        </div>
                        <h4 className={`font-semibold text-[15px] sm:text-base leading-snug text-on-surface line-clamp-2 ${isCompleted ? 'line-through text-on-surface-variant' : ''}`}>
                            {task.title}
                        </h4>
                    </div>

                    <div className="flex items-center gap-0.5 flex-shrink-0 -mr-1 -mt-1">
                        {!isCompleted && (
                            <button
                                onClick={handleToggleFocus}
                                className={`w-9 h-9 flex items-center justify-center rounded-xl transition-colors ${isFocused ? 'text-primary bg-primary/12' : 'text-on-surface-variant/50 hover:text-primary hover:bg-primary/10'}`}
                                aria-label={isFocused ? 'Pause focus' : 'Start focus'}
                            >
                                {isFocused && !focusState.isPaused ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
                            </button>
                        )}
                        <button
                            onClick={handleToggleComplete}
                            className={`w-9 h-9 flex items-center justify-center rounded-xl transition-colors ${isCompleted ? 'text-success bg-success/10' : 'text-on-surface-variant/40 hover:text-success hover:bg-success/10'}`}
                            aria-label={isCompleted ? 'Reopen task' : 'Complete task'}
                        >
                            <CheckCircle2 className={`w-5 h-5 ${isCompleted ? 'fill-success/15' : ''}`} />
                        </button>
                    </div>
                </div>

                {/* Custom Fields Row */}
                {activeCustomFields.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                        {activeCustomFields.map(field => (
                            <div key={field.id} className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-variant border border-outline/15 text-[11px] font-medium text-on-surface-variant">
                                <TagIcon className="w-3 h-3 opacity-50" />
                                <span className="opacity-70">{field.name}:</span>
                                <span className="text-on-surface font-semibold truncate max-w-[90px]">
                                    {field.type === 'boolean' ? (task.customFieldValues?.[field.id] ? 'Yes' : 'No') : String(task.customFieldValues?.[field.id])}
                                </span>
                            </div>
                        ))}
                    </div>
                )}

                {/* Metadata + Touch-First Stage Mover */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                        {cardVisibilityConfig.showDueDate && (
                            <div className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold ${
                                isOverdue ? 'bg-danger/12 text-danger' : isDueToday ? 'bg-primary/12 text-primary' : 'bg-surface-variant text-on-surface-variant'
                            }`}>
                                {isOverdue ? <ClockIcon className="h-3.5 w-3.5" /> : <CalendarDaysIcon className="h-3.5 w-3.5" />}
                                <span>{dueDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                            </div>
                        )}
                        {cardVisibilityConfig.showSubtasks && subtasks.length > 0 && (
                            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-variant text-xs font-semibold text-on-surface-variant">
                                <span className={completedSubtasks === subtasks.length ? 'text-success' : ''}>
                                    {completedSubtasks}/{subtasks.length}
                                </span>
                            </div>
                        )}

                        {/* Touch-friendly 1-tap Stage Mover (replaces desktop-only drag on mobile/tablets) */}
                        {workflow.length > 1 && (
                            <div onClick={e => e.stopPropagation()} className="sm:hidden relative inline-flex items-center">
                                <span
                                    className="w-2 h-2 rounded-full absolute left-2 pointer-events-none"
                                    style={{ backgroundColor: currentStatusObj?.color || '#6366f1' }}
                                />
                                <select
                                    aria-label="Move stage"
                                    value={task.status}
                                    onChange={handleQuickMoveStatus}
                                    className="pl-5 pr-2 py-1 rounded-lg bg-surface-variant border border-outline/30 text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 ring-primary/30 max-w-[130px] truncate"
                                    style={{ fontSize: '12px' }}
                                >
                                    {workflow.map(s => (
                                        <option key={s.id} value={s.id}>{s.name}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {cardVisibilityConfig.showAssignees && assignees.length > 0 && (
                            <div className="flex -space-x-2">
                                {assignees.slice(0, 3).map(user => (
                                    <img key={user.id} src={user.avatarUrl} alt={user.name} className="h-6 w-6 sm:h-7 sm:w-7 rounded-full border-2 border-surface bg-surface-variant object-cover" />
                                ))}
                                {assignees.length > 3 && (
                                    <div className="h-6 w-6 sm:h-7 sm:w-7 rounded-full bg-surface-variant text-on-surface-variant text-[10px] font-bold flex items-center justify-center border-2 border-surface">
                                        +{assignees.length - 3}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </motion.div>
    );
};

const TaskCard = React.memo(TaskCardComponent, (p, n) => {
    const pDate = safeDate(p.task.updatedAt).getTime();
    const nDate = safeDate(n.task.updatedAt).getTime();
    return (
        p.task.id === n.task.id &&
        p.task.status === n.task.status &&
        p.task.title === n.task.title &&
        p.task.priority === n.task.priority &&
        (p.task.subtasks?.length || 0) === (n.task.subtasks?.length || 0) &&
        pDate === nDate &&
        p.isSelected === n.isSelected
    );
});

TaskCard.displayName = 'TaskCard';

export default TaskCard;
