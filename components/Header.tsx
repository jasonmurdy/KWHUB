import React, { useState, useRef, useEffect } from 'react';
import { 
  MenuIcon, BellIcon, SearchIcon, ChevronDownIcon,
  MessageSquareIcon, EditIcon, TargetIcon, ListTodoIcon,
  ClockIcon, UsersIcon, FormInputIcon, TrashIcon,
  XIcon, RocketIcon
} from './icons';
import { useAppContext } from '../contexts/AppContext';
import { Notification } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import { Avatar } from './Avatar';

const NotificationIcon = ({ type }: { type: Notification['type'] }) => {
    switch(type) {
        case 'deadline': return <ClockIcon className="w-4 h-4 text-danger" />;
        case 'mention': return <div className="p-1 bg-primary text-white rounded-lg"><UsersIcon className="w-3 h-3" /></div>;
        case 'assignment': return <ListTodoIcon className="w-4 h-4 text-warning" />;
        case 'goal': return <div className="p-1 bg-success text-white rounded-lg"><RocketIcon className="w-3 h-3" /></div>;
        case 'form': return <FormInputIcon className="w-4 h-4 text-secondary" />;
        default: return <BellIcon className="w-4 h-4 text-on-surface-variant" />;
    }
};

const NotificationPanel: React.FC<{ notifications: Notification[]; onClose: () => void }> = ({ notifications, onClose }) => {
    const { selectProject, viewTask, fetchTaskById, setActiveView, selectTeam, clearAllNotifications } = useAppContext();

    const handleNotificationClick = async (notif: Notification) => {
        if (notif.link) {
            const params = new URLSearchParams(notif.link);
            const view = params.get('view');
            const id = params.get('id');
            const taskId = params.get('taskId');

            if (view === 'project' && id) {
                selectProject(id);
                if (taskId) {
                    const task = await fetchTaskById(taskId);
                    if (task) viewTask(task);
                }
            } else if (view === 'teams' && id) {
                selectTeam(id);
            } else if (view === 'forms') {
                setActiveView('forms');
            } else if (view) {
                setActiveView(view);
            }
        } 
        else if (notif.projectId) {
            selectProject(notif.projectId, false);
            if (notif.taskId) {
                const task = await fetchTaskById(notif.taskId);
                if (task) viewTask(task);
            }
        }
        
        onClose();
    };

    return (
        <motion.div 
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-3 sm:w-96 bg-surface rounded-3xl shadow-2xl border border-outline/40 z-[130] overflow-hidden" 
            role="region" aria-live="polite"
        >
            <div className="px-5 py-4 border-b border-outline/20 flex justify-between items-center bg-surface-variant/30">
                <div>
                    <h3 className="text-sm font-bold text-on-surface">Notifications</h3>
                    <p className="text-[11px] text-on-surface-variant">Recent updates &amp; alerts</p>
                </div>
                <div className="flex items-center gap-2">
                    {notifications.length > 0 && (
                        <button 
                            onClick={(e) => { e.stopPropagation(); clearAllNotifications(); }} 
                            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-danger hover:bg-danger/10 rounded-xl transition-all"
                        >
                            <TrashIcon className="w-3.5 h-3.5" /> Clear
                        </button>
                    )}
                    <button onClick={onClose} className="w-9 h-9 flex items-center justify-center bg-surface-variant hover:bg-on-surface/10 rounded-xl transition-colors" aria-label="Close notifications">
                        <XIcon className="h-4 w-4" />
                    </button>
                </div>
            </div>
            <div className="max-h-[65dvh] sm:max-h-[60vh] overflow-y-auto custom-scrollbar">
                {notifications.length === 0 ? (
                    <div className="py-14 text-center text-on-surface-variant/60">
                        <BellIcon className="w-10 h-10 text-primary/40 mx-auto mb-3" />
                        <p className="text-sm font-semibold text-on-surface">You&apos;re all caught up</p>
                        <p className="text-xs mt-1">No new notifications</p>
                    </div>
                ) : (
                    notifications.map(notif => (
                        <div key={notif.id} onClick={() => handleNotificationClick(notif)} className={`flex items-start gap-3.5 p-4 border-b border-outline/15 last:border-b-0 hover:bg-primary/[0.04] cursor-pointer transition-colors ${!notif.read ? 'bg-primary/[0.05] border-l-4 border-l-primary' : ''}`}>
                            <div className="relative shrink-0">
                                <Avatar src={notif.actorAvatarUrl} alt={notif.actorName} className="h-10 w-10 rounded-xl ring-2 ring-surface" />
                                <div className="absolute -bottom-1 -right-1 bg-surface rounded-lg p-0.5 border border-outline/20 shadow-sm">
                                    <NotificationIcon type={notif.type} />
                                </div>
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm text-on-surface leading-snug">
                                    <span className="font-bold">{notif.actorName}</span>{' '}
                                    <span className="text-on-surface-variant">{notif.message}</span>
                                </p>
                                <p className="text-[11px] text-on-surface-variant/70 mt-1">
                                    {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(notif.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                                </p>
                            </div>
                            {!notif.read && <div className="w-2 h-2 bg-primary rounded-full mt-2 shrink-0" />}
                        </div>
                    ))
                )}
            </div>
        </motion.div>
    );
};

interface HeaderProps {
  onMenuClick: () => void;
  activeAuxTab: string | null;
  onAuxTabChange: (tab: string | null) => void;
}

const ToolButton: React.FC<{ icon: React.ElementType, label: string, isActive: boolean, onClick: () => void }> = ({ icon: Icon, label, isActive, onClick }) => (
    <button 
        onClick={onClick}
        title={label}
        className={`p-2.5 rounded-xl transition-all relative group ${isActive ? 'text-primary bg-primary/10' : 'text-on-surface-variant hover:bg-on-surface/5'}`}
    >
        <Icon className="h-5 w-5" />
        {isActive && <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-primary" />}
    </button>
);

const Header: React.FC<HeaderProps> = ({ onMenuClick, activeAuxTab, onAuxTabChange }) => {
  const { projects, selectedProject, selectedTeam, activeView, notifications, markNotificationsAsRead, openGlobalSearch, currentUser, selectProject } = useAppContext();
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);
  const unreadCount = notifications.filter(n => !n.read).length;
  
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (switcherRef.current && !switcherRef.current.contains(event.target as Node)) {
            setIsSwitcherOpen(false);
        }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [switcherRef]);

  const handleBellClick = () => {
    setIsNotificationsOpen(!isNotificationsOpen);
    if (!isNotificationsOpen && unreadCount > 0) {
        markNotificationsAsRead();
    }
  };
  
  const handleProjectSelect = (projectId: string) => {
    selectProject(projectId);
    setIsSwitcherOpen(false);
  };

  const renderActiveViewTitle = () => {
    if (activeView === 'project' && selectedProject) {
      return (
        <div className="relative min-w-0" ref={switcherRef}>
          <button onClick={() => setIsSwitcherOpen(!isSwitcherOpen)} className="flex items-center gap-2 text-left py-1.5 px-2 -ml-2 rounded-xl hover:bg-on-surface/5 transition-colors min-h-[44px]">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: selectedProject.color }} />
            <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-on-surface truncate max-w-[160px] sm:max-w-md tracking-tight leading-tight">{selectedProject.name}</h2>
            </div>
            <ChevronDownIcon className={`h-4 w-4 text-on-surface-variant shrink-0 transition-transform ${isSwitcherOpen ? 'rotate-180' : ''}`} />
          </button>
          <AnimatePresence>
          {isSwitcherOpen && (
            <motion.div 
                initial={{ opacity: 0, y: -8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                className="absolute top-full left-0 mt-1.5 w-64 sm:w-72 bg-surface border border-outline/40 rounded-2xl shadow-m3-lg z-[130] p-2 overflow-hidden"
            >
              <p className="text-[11px] font-semibold text-on-surface-variant px-3 py-2 border-b border-outline/15">Switch Board</p>
              <div className="max-h-64 overflow-y-auto custom-scrollbar pt-1">
                {projects.filter(p => !p.isArchived && p.id !== selectedProject.id).map(project => (
                    <button 
                        key={project.id}
                        onClick={() => handleProjectSelect(project.id)}
                        className="w-full text-left px-3 py-2.5 text-sm font-medium rounded-xl hover:bg-primary/10 hover:text-primary transition-colors text-on-surface flex items-center gap-2.5 min-h-[42px]"
                    >
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: project.color }} />
                        <span className="truncate">{project.name}</span>
                    </button>
                ))}
                {projects.filter(p => !p.isArchived).length <= 1 && <p className="text-xs text-on-surface-variant px-3 py-4 text-center">No other active boards.</p>}
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </div>
      );
    }
    if (activeView === 'teams' && selectedTeam) {
      return (
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-on-surface truncate max-w-[180px] sm:max-w-md tracking-tight">{selectedTeam.name}</h2>
        </div>
      );
    }
    const labelMap: Record<string, string> = {
      dashboard: 'Home',
      'ideal-week': 'Ideal Week',
      leads: 'Leads',
    };
    return (
      <div>
        <h2 className="text-base sm:text-lg font-bold text-on-surface capitalize tracking-tight">{labelMap[activeView] || activeView}</h2>
      </div>
    );
  };

  return (
    <header className="flex-shrink-0 bg-surface/85 backdrop-blur-xl border-b border-outline/25 sticky top-0 z-[110] safe-area-top">
      <div className="flex items-center justify-between px-3 sm:px-6 h-14 sm:h-16">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <button
            onClick={onMenuClick}
            className="lg:hidden w-11 h-11 -ml-1.5 flex items-center justify-center rounded-xl text-on-surface-variant hover:text-primary hover:bg-on-surface/5"
            aria-label="Open menu"
          >
            <MenuIcon className="h-5 w-5" />
          </button>
          {renderActiveViewTitle()}
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
            <div className="hidden lg:flex items-center gap-1 mr-3 pr-3 border-r border-outline/20">
                <ToolButton 
                    icon={MessageSquareIcon} 
                    label="Team Chat" 
                    isActive={activeAuxTab === 'chat'} 
                    onClick={() => onAuxTabChange(activeAuxTab === 'chat' ? null : 'chat')} 
                />
                <ToolButton 
                    icon={EditIcon} 
                    label="Quick Capture" 
                    isActive={activeAuxTab === 'brain'} 
                    onClick={() => onAuxTabChange(activeAuxTab === 'brain' ? null : 'brain')} 
                />
                <ToolButton 
                    icon={TargetIcon} 
                    label="Focus Mode" 
                    isActive={activeAuxTab === 'focus'} 
                    onClick={() => onAuxTabChange(activeAuxTab === 'focus' ? null : 'focus')} 
                />
                <ToolButton 
                    icon={ListTodoIcon} 
                    label="Scratchpad Checklist" 
                    isActive={activeAuxTab === 'tasks'} 
                    onClick={() => onAuxTabChange(activeAuxTab === 'tasks' ? null : 'tasks')} 
                />
            </div>

            <button 
                onClick={openGlobalSearch}
                className="w-11 h-11 flex items-center justify-center text-on-surface-variant hover:text-primary rounded-xl hover:bg-on-surface/5 transition-colors"
                aria-label="Global Search"
            >
                <SearchIcon className="h-5 w-5" />
            </button>
            
            <div className="relative">
                <button 
                    onClick={handleBellClick} 
                    className={`w-11 h-11 flex items-center justify-center rounded-xl hover:bg-on-surface/5 transition-colors ${unreadCount > 0 ? 'text-primary' : 'text-on-surface-variant hover:text-primary'}`}
                    aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                >
                    <BellIcon className="h-5 w-5" />
                    {unreadCount > 0 && (
                        <span className="absolute top-1.5 right-1.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-[10px] font-bold text-white border-2 border-surface">
                            {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                    )}
                </button>
                <AnimatePresence>
                    {isNotificationsOpen && <NotificationPanel notifications={notifications} onClose={() => setIsNotificationsOpen(false)} />}
                </AnimatePresence>
            </div>

            {currentUser && (
                <div className="hidden sm:block ml-1 pl-3 border-l border-outline/20">
                    <Avatar
                        className="h-8 w-8 rounded-xl ring-2 ring-surface"
                        src={currentUser.avatarUrl}
                        alt={currentUser.name}
                    />
                </div>
            )}
        </div>
      </div>
    </header>
  );
};

export default Header;