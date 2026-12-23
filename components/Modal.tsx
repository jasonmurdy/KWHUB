import React from 'react';
import { motion, Variants } from 'framer-motion';

const backdropVariants: Variants = {
  visible: { opacity: 1, pointerEvents: "auto" },
  hidden: { opacity: 0, pointerEvents: "none" },
};

const modalVariants: Variants = {
  hidden: { y: "48px", opacity: 0, scale: 0.98 },
  visible: {
    y: "0px",
    opacity: 1,
    scale: 1,
    transition: { type: "spring", stiffness: 360, damping: 32 },
  },
  exit: { y: "48px", opacity: 0, scale: 0.98, transition: { duration: 0.16 }, pointerEvents: "none" },
};

interface ModalProps {
  onClose: () => void;
  children: React.ReactNode;
  /**
   * Classes for the backdrop container. Use for z-index and alignment.
   */
  containerClassName?: string;
  /**
   * Classes for the modal panel itself. Use for width, height, background, border.
   */
  panelClassName?: string;
}

export const Modal: React.FC<ModalProps> = ({
  onClose,
  children,
  containerClassName = "z-[150] flex items-end sm:items-center justify-center",
  panelClassName = "w-full sm:max-w-2xl max-h-[92dvh] sm:max-h-[90vh] bg-surface border-t sm:border border-outline/30 rounded-t-[1.75rem] sm:rounded-3xl shadow-m3-lg",
}) => {
  return (
    <motion.div
      className={`fixed inset-0 bg-black/50 backdrop-blur-xs p-0 sm:p-4 ${containerClassName}`}
      onClick={onClose}
      variants={backdropVariants}
      initial="hidden"
      animate="visible"
      exit="hidden"
    >
      <motion.div
        className={`flex flex-col overflow-hidden safe-area-bottom ${panelClassName}`}
        onClick={(e) => e.stopPropagation()}
        variants={modalVariants}
      >
        {/* Subtle bottom-sheet grabber pill on mobile */}
        <div className="sm:hidden w-10 h-1 bg-outline/45 rounded-full mx-auto mt-2.5 mb-1 shrink-0" />
        {children}
      </motion.div>
    </motion.div>
  );
};
