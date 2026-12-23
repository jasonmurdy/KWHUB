import { useEffect, useRef } from 'react';
import { useToast } from '../contexts/ToastContext';
import { useAppContext } from '../contexts/AppContext';

/**
 * Displays real-time toast alerts for newly arriving unread notifications
 * by observing the single shared notifications stream in AppContext
 * (eliminating a duplicate Firestore onSnapshot listener).
 */
export const NotificationListener = ({ currentUserId }: { currentUserId: string }) => {
  const { addToast } = useToast();
  const { notifications, viewTask, fetchTaskById, selectProject, setActiveView } = useAppContext();
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!currentUserId) return;

    if (!initializedRef.current) {
      notifications.forEach((n) => seenIdsRef.current.add(n.id));
      initializedRef.current = true;
      return;
    }

    const now = Date.now();
    for (const notif of notifications) {
      if (seenIdsRef.current.has(notif.id)) continue;
      seenIdsRef.current.add(notif.id);

      const createdMs = notif.createdAt ? new Date(notif.createdAt).getTime() : now;
      if (!notif.read && now - createdMs < 15000) {
        addToast({
          type: 'info',
          title: notif.actorName || 'New Notification',
          message: notif.message,
          action: notif.taskId
            ? {
                label: 'View Task',
                onClick: async () => {
                  if (notif.projectId) selectProject(notif.projectId, false);
                  const task = await fetchTaskById(notif.taskId!);
                  if (task) viewTask(task);
                },
              }
            : notif.link
              ? {
                  label: 'View',
                  onClick: () => {
                    const params = new URLSearchParams(notif.link);
                    const v = params.get('view');
                    if (v) setActiveView(v);
                  },
                }
              : undefined,
        });
      }
    }
  }, [currentUserId, notifications, addToast, fetchTaskById, selectProject, viewTask, setActiveView]);

  return null;
};
