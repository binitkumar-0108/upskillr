import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export default function Modal({ open, onClose, title, children, size = 'md' }) {
  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  if (!open) return null;

  const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-3xl' };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
      />
      {/* Dialog */}
      <div className={`relative flex max-h-[calc(100dvh-2rem)] min-w-0 flex-col w-full ${widths[size]} bg-pg-surface border border-ui-border
                       rounded-lg shadow-modal animate-slide-up overflow-hidden`}>
        {/* Header */}
        <div className="flex items-center justify-between gap-2 shrink-0 px-4 py-3 sm:px-6 sm:py-4 border-b border-ui-border">
          <h2 className="text-base font-semibold text-ink line-clamp-2" title={title}>{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close dialog" className="btn-icon shrink-0 -mr-1 text-ink-secondary hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {/* Content */}
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
