import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { XIcon } from './icons';

interface ResponsiveDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

const ResponsiveDrawer: React.FC<ResponsiveDrawerProps> = ({ isOpen, onClose, title, children }) => {
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : true));

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, pointerEvents: 'none' }}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs z-[115]"
            onClick={onClose}
          />

          <motion.div
            initial={isMobile ? { y: '100%', x: 0 } : { x: '100%', y: 0 }}
            animate={{ x: 0, y: 0 }}
            exit={isMobile ? { y: '100%', x: 0, pointerEvents: 'none' } : { x: '100%', y: 0, pointerEvents: 'none' }}
            transition={{ type: 'spring', damping: 34, stiffness: 390, mass: 0.95 }}
            drag={isMobile ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (isMobile && (info.offset.y > 90 || info.velocity.y > 450)) {
                onClose();
              }
            }}
            className={`
              fixed z-[120] bg-surface shadow-2xl flex flex-col border-outline/25
              md:top-0 md:right-0 md:h-[100dvh] md:w-[400px] md:border-l md:backdrop-blur-xl md:bg-surface/95
              bottom-0 left-0 right-0 h-[84dvh] w-full rounded-t-[1.75rem] md:rounded-none border-t md:border-t-0 safe-area-bottom
            `}
          >
            {/* Mobile Drag Handle */}
            <div className="md:hidden w-10 h-1 bg-outline/50 rounded-full mx-auto mt-3 shrink-0" />

            {/* Compact Header */}
            <div className="flex items-center justify-between px-5 py-3.5 md:p-6 border-b border-outline/15 shrink-0">
                <div className="min-w-0">
                    <h2 className="text-lg md:text-xl font-bold text-on-surface tracking-tight truncate leading-tight">{title}</h2>
                    <p className="text-xs text-on-surface-variant">Workspace tools</p>
                </div>
                <button
                    onClick={onClose}
                    className="w-10 h-10 flex items-center justify-center bg-surface-variant hover:bg-danger/10 hover:text-danger rounded-xl transition-colors"
                    aria-label="Close drawer"
                >
                    <XIcon className="h-5 w-5" />
                </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default ResponsiveDrawer;
