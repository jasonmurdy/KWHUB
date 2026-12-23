import React, { useState } from 'react';
import {
    LayoutDashboardIcon,
    ListTodoIcon,
    FolderKanbanIcon,
    PlusIcon,
    CommandIcon,
    EditIcon,
    TagIcon,
    XIcon,
    SparklesIcon
} from './icons';
import { useAppContext } from '../contexts/AppContext';
import { parseTaskInput } from '../services/geminiService';
import { TaskPriority } from '../types';
import { motion, AnimatePresence } from 'framer-motion';

const MicrophoneIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>
    </svg>
);

interface BottomNavBarProps {
    activeAuxTab: string | null;
    onAuxTabChange: (tab: string | null) => void;
}

interface SpeechRecognitionEvent {
    results: {
        [key: number]: {
            [key: number]: {
                transcript: string;
            };
        };
    };
}

interface SpeechRecognitionInstance {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    onstart: () => void;
    onend: () => void;
    onresult: (event: SpeechRecognitionEvent) => void;
    start: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

const BottomNavBar: React.FC<BottomNavBarProps> = ({ activeAuxTab, onAuxTabChange }) => {
    const {
        activeView,
        setActiveView,
        projects,
        selectedProject,
        teams,
        selectedTeam,
        selectProject,
        selectTeam,
        editTask,
        openCreateLeadModal,
        addTask,
        projectSubView,
        setProjectSubView,
        addToast,
    } = useAppContext();

    const [isQuickSheetOpen, setIsQuickSheetOpen] = useState(false);
    const [quickText, setQuickText] = useState('');
    const [isListening, setIsListening] = useState(false);
    const [isSubmittingQuick, setIsSubmittingQuick] = useState(false);

    const handleNavClick = (view: string, subView?: 'kanban' | 'list') => {
        setIsQuickSheetOpen(false);
        onAuxTabChange(null);
        setActiveView(view);
        if (subView) {
            setProjectSubView(subView);
        }
        if (view === 'project' && projects.length > 0 && !selectedProject) {
            selectProject(projects[0].id, false);
        }
        if (view === 'teams' && teams.length > 0 && !selectedTeam) {
            selectTeam(teams[0].id, false);
        }
    };

    const handleQuickAddSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = quickText.trim();
        if (!trimmed) return;

        const targetProject = selectedProject || projects.find(p => !p.isArchived);
        if (!targetProject) {
            setIsQuickSheetOpen(false);
            editTask('new', { title: trimmed });
            setQuickText('');
            return;
        }

        setIsSubmittingQuick(true);
        try {
            const parsed = await parseTaskInput(trimmed);
            let priority = TaskPriority.MEDIUM;
            if (parsed.priority?.toLowerCase().includes('high')) priority = TaskPriority.HIGH;
            else if (parsed.priority?.toLowerCase().includes('low')) priority = TaskPriority.LOW;

            await addTask({
                projectId: targetProject.id,
                title: parsed.title || trimmed,
                description: parsed.description || '',
                priority,
                dueDate: parsed.dueDate ? new Date(parsed.dueDate) : new Date(),
                startDate: new Date(),
            });
            setQuickText('');
            setIsQuickSheetOpen(false);
        } catch {
            editTask('new', { title: trimmed });
            setQuickText('');
            setIsQuickSheetOpen(false);
        } finally {
            setIsSubmittingQuick(false);
        }
    };

    const handleVoiceCapture = () => {
        const win = window as unknown as { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor };
        const SpeechRecognition = win.SpeechRecognition || win.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            addToast({ type: 'info', title: 'Voice Not Supported', message: 'Use the quick-add box above to create a task.' });
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onstart = () => setIsListening(true);
        recognition.onend = () => setIsListening(false);

        recognition.onresult = async (event: SpeechRecognitionEvent) => {
            const transcript = event.results[0][0].transcript;
            if (transcript) {
                setQuickText(transcript);
            }
        };

        recognition.start();
    };

    const isProjectViewActive = activeView === 'project';
    const isToolsActive = activeAuxTab !== null;

    const navItemClass = (active: boolean) => `
        relative flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[48px] px-2 py-1.5 rounded-2xl transition-colors
        ${active ? 'text-primary' : 'text-on-surface-variant/70 hover:text-on-surface'}
    `;

    return (
        <>
            {/* Mobile Quick-Create Bottom Sheet */}
            <AnimatePresence>
                {isQuickSheetOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0, pointerEvents: 'none' }}
                            onClick={() => setIsQuickSheetOpen(false)}
                            className="fixed inset-0 bg-black/45 backdrop-blur-xs z-[115] lg:hidden"
                        />
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%', pointerEvents: 'none' }}
                            transition={{ type: 'spring', damping: 32, stiffness: 380 }}
                            drag="y"
                            dragConstraints={{ top: 0, bottom: 0 }}
                            dragElastic={{ top: 0, bottom: 0.45 }}
                            onDragEnd={(_, info) => {
                                if (info.offset.y > 70 || info.velocity.y > 400) setIsQuickSheetOpen(false);
                            }}
                            className="fixed inset-x-0 bottom-0 z-[120] lg:hidden bg-surface rounded-t-[1.75rem] border-t border-outline/30 shadow-2xl px-4 pt-3 safe-area-bottom"
                        >
                            <div className="w-10 h-1 bg-outline/50 rounded-full mx-auto mb-4" />
                            <div className="flex items-center justify-between mb-3">
                                <div>
                                    <h3 className="text-base font-bold text-on-surface tracking-tight">Quick Create</h3>
                                    <p className="text-xs text-on-surface-variant">
                                        Try: &ldquo;Call buyer tomorrow !high&rdquo;
                                    </p>
                                </div>
                                <button
                                    onClick={() => setIsQuickSheetOpen(false)}
                                    className="w-10 h-10 flex items-center justify-center rounded-xl bg-surface-variant text-on-surface-variant"
                                    aria-label="Close quick create"
                                >
                                    <XIcon className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Instant Smart Quick-Add Bar */}
                            <form onSubmit={handleQuickAddSubmit} className="flex items-center gap-2 mb-4">
                                <div className="relative flex-1">
                                    <input
                                        autoFocus
                                        type="text"
                                        value={quickText}
                                        onChange={e => setQuickText(e.target.value)}
                                        placeholder="Add a task instantly..."
                                        className="w-full h-12 pl-4 pr-11 rounded-2xl bg-surface-variant border border-outline/40 text-on-surface placeholder-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleVoiceCapture}
                                        className={`absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${isListening ? 'bg-danger text-white animate-pulse' : 'text-on-surface-variant hover:text-primary'}`}
                                        aria-label="Dictate task"
                                    >
                                        <MicrophoneIcon className="w-4 h-4" />
                                    </button>
                                </div>
                                <button
                                    type="submit"
                                    disabled={!quickText.trim() || isSubmittingQuick}
                                    className="h-12 px-5 rounded-2xl bg-primary text-on-primary font-semibold text-sm shadow-m3-sm disabled:opacity-40 shrink-0"
                                >
                                    {isSubmittingQuick ? '...' : 'Add'}
                                </button>
                            </form>

                            {/* Structured Quick Actions */}
                            <div className="grid grid-cols-3 gap-2.5 pb-4">
                                <button
                                    onClick={() => { setIsQuickSheetOpen(false); editTask('new'); }}
                                    className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-2xl bg-surface-variant/80 border border-outline/25 text-on-surface hover:border-primary/40 min-h-[76px]"
                                >
                                    <div className="w-9 h-9 rounded-xl bg-primary/12 text-primary flex items-center justify-center">
                                        <SparklesIcon className="w-5 h-5" />
                                    </div>
                                    <span className="text-xs font-semibold">Full Task</span>
                                </button>
                                <button
                                    onClick={() => { setIsQuickSheetOpen(false); openCreateLeadModal(); }}
                                    className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-2xl bg-surface-variant/80 border border-outline/25 text-on-surface hover:border-primary/40 min-h-[76px]"
                                >
                                    <div className="w-9 h-9 rounded-xl bg-danger/12 text-danger flex items-center justify-center">
                                        <TagIcon className="w-5 h-5" />
                                    </div>
                                    <span className="text-xs font-semibold">New Lead</span>
                                </button>
                                <button
                                    onClick={() => { setIsQuickSheetOpen(false); onAuxTabChange('brain'); }}
                                    className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-2xl bg-surface-variant/80 border border-outline/25 text-on-surface hover:border-primary/40 min-h-[76px]"
                                >
                                    <div className="w-9 h-9 rounded-xl bg-secondary/12 text-secondary flex items-center justify-center">
                                        <EditIcon className="w-5 h-5" />
                                    </div>
                                    <span className="text-xs font-semibold">Quick Note</span>
                                </button>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* Compact Thumb-Zone Bottom Navigation Bar */}
            <div className="fixed inset-x-0 bottom-0 z-[100] lg:hidden">
                <div className="bg-surface/92 backdrop-blur-xl border-t border-outline/30 shadow-[0_-4px_24px_rgba(15,23,42,0.08)] safe-area-bottom">
                    <nav className="flex justify-around items-center h-16 px-2 max-w-lg mx-auto" aria-label="Mobile Navigation">
                        <button
                            onClick={() => handleNavClick('dashboard')}
                            className={navItemClass(activeView === 'dashboard' && !isToolsActive)}
                        >
                            {activeView === 'dashboard' && !isToolsActive && (
                                <motion.div layoutId="mobileTabPill" className="absolute inset-x-1 top-1 bottom-1 bg-primary/10 rounded-xl -z-10" />
                            )}
                            <LayoutDashboardIcon className="h-5 w-5" />
                            <span className="text-[11px] font-semibold">Home</span>
                        </button>

                        <button
                            onClick={() => handleNavClick('project', 'kanban')}
                            className={navItemClass(isProjectViewActive && projectSubView === 'kanban' && !isToolsActive)}
                        >
                            {isProjectViewActive && projectSubView === 'kanban' && !isToolsActive && (
                                <motion.div layoutId="mobileTabPill" className="absolute inset-x-1 top-1 bottom-1 bg-primary/10 rounded-xl -z-10" />
                            )}
                            <FolderKanbanIcon className="h-5 w-5" />
                            <span className="text-[11px] font-semibold">Board</span>
                        </button>

                        <button
                            onClick={() => setIsQuickSheetOpen(prev => !prev)}
                            className={`flex items-center justify-center w-12 h-12 rounded-2xl shadow-m3-md transition-all ${
                                isQuickSheetOpen
                                    ? 'bg-on-surface text-surface rotate-45'
                                    : 'bg-primary text-on-primary'
                            }`}
                            aria-label="Quick create"
                        >
                            <PlusIcon className="h-6 w-6" />
                        </button>

                        <button
                            onClick={() => handleNavClick('project', 'list')}
                            className={navItemClass(isProjectViewActive && projectSubView === 'list' && !isToolsActive)}
                        >
                            {isProjectViewActive && projectSubView === 'list' && !isToolsActive && (
                                <motion.div layoutId="mobileTabPill" className="absolute inset-x-1 top-1 bottom-1 bg-primary/10 rounded-xl -z-10" />
                            )}
                            <ListTodoIcon className="h-5 w-5" />
                            <span className="text-[11px] font-semibold">Tasks</span>
                        </button>

                        <button
                            onClick={() => { setIsQuickSheetOpen(false); onAuxTabChange(activeAuxTab ? null : 'tasks'); }}
                            className={navItemClass(isToolsActive)}
                        >
                            {isToolsActive && (
                                <motion.div layoutId="mobileTabPill" className="absolute inset-x-1 top-1 bottom-1 bg-primary/10 rounded-xl -z-10" />
                            )}
                            <CommandIcon className="h-5 w-5" />
                            <span className="text-[11px] font-semibold">Tools</span>
                        </button>
                    </nav>
                </div>
            </div>
        </>
    );
};

export default BottomNavBar;