import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Eye, FileText, Paperclip, X } from 'lucide-react';
import { noteService } from '../../api/noteService';
import { documentService, formatFileSize, triggerBlobDownload } from '../../api/documentService';
import LoadingSpinner from './LoadingSpinner';

export function NoteAttachment({ file }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const frame = useRef(null);
  const openLink = useRef(null);

  useEffect(() => {
    if (!preview) return;
    const url = URL.createObjectURL(preview);
    openLink.current.href = url;
    if (frame.current) frame.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [preview]);

  const openFile = async (mode) => {
    if (mode === 'view' && preview) {
      setPreview(null);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { blob } = await documentService.fetchBlob(file._id, mode);
      if (mode === 'download') {
        triggerBlobDownload(blob, file.originalName);
      } else {
        setPreview(blob);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load this file. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-pg-canvas p-3">
        <div className="min-w-0 flex-1 basis-40">
          <p className="break-words text-xs font-medium">{file.originalName}</p>
          <p className="text-2xs text-ink-secondary">{formatFileSize(file.size)}</p>
        </div>
        {file.extension === 'pdf' && (
          <button className="btn-secondary btn-sm" disabled={busy} onClick={() => openFile('view')} aria-expanded={!!preview}>
            <Eye size={14} /> {preview ? 'Hide PDF' : 'View PDF'}
          </button>
        )}
        <button className="btn-primary btn-sm" disabled={busy} onClick={() => openFile('download')}>
          <Download size={14} /> Download
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-st-danger">{error}</p>}
      {preview && (
        <div className="mt-3 text-xs text-ink-secondary">
          <a ref={openLink} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline">
            Open PDF in a new tab
          </a>
          {navigator.pdfViewerEnabled === false
            ? <p className="mt-2">Inline preview is unavailable in this browser. You can download the PDF to read it.</p>
            : <iframe ref={frame} title={file.originalName} className="mt-3 h-[55dvh] w-full rounded-lg border border-ui-border" />}
        </div>
      )}
    </div>
  );
}

function NotesList({ courseId }) {
  const [notes, setNotes] = useState(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let current = true;
    noteService.getByCourse(courseId)
      .then(rows => { if (current) setNotes(rows); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [courseId]);

  if (failed) return <p className="p-4" role="alert">Could not load notes. Reopen to retry.</p>;
  if (!notes) return <LoadingSpinner className="py-10" />;

  const query = search.trim().toLowerCase();
  const matches = (...fields) => fields.some(field => field?.toLowerCase().includes(query));
  const visibleNotes = notes.filter(note => matches(note.title, note.content, note.attachment?.originalName));

  return (
    <>
      <div className="px-4 py-3">
        <input className="field" type="search" aria-label="Search notes" placeholder="Search notes"
          value={search} onChange={event => setSearch(event.target.value)} />
      </div>
      <div className="overflow-y-auto px-4 pb-4 space-y-2">
        {visibleNotes.map(note => (
          <details key={note._id} className="group rounded-lg border border-ui-border">
            <summary className="flex cursor-pointer list-none items-center gap-2 p-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <FileText size={16} className="shrink-0 text-accent" />
              <span className="min-w-0 flex-1 break-words">{note.title}</span>
              {note.attachment && <Paperclip size={14} className="shrink-0 text-ink-secondary" />}
              <ChevronDown size={16} className="shrink-0 group-open:rotate-180" />
            </summary>
            <div className="px-3 pb-3">
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{note.content}</p>
              {note.attachment && <NoteAttachment file={note.attachment} />}
            </div>
          </details>
        ))}
        {!visibleNotes.length && (
          <p className="py-6 text-center text-sm text-ink-secondary">
            {query ? 'No matching notes.' : 'No notes have been added yet.'}
          </p>
        )}
      </div>
    </>
  );
}

export default function CourseNotesButton({ courseId }) {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="btn-secondary btn-sm w-full justify-center whitespace-nowrap" aria-haspopup="dialog"
        onClick={() => { setOpen(true); dialog.current.showModal(); }}>
        <FileText size={15} /> Notes
      </button>
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-label="Notes"
        className="m-auto w-[calc(100%-2rem)] max-w-3xl rounded-xl bg-pg-surface text-left text-ink shadow-modal backdrop:bg-black/50">
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-center justify-between border-b border-ui-border px-4 py-3">
            <h2 className="text-lg font-semibold">Notes</h2>
            <button className="btn-icon" aria-label="Close notes" onClick={() => dialog.current.close()}><X size={18} /></button>
          </div>
          {open && <NotesList key={courseId} courseId={courseId} />}
        </div>
      </dialog>
    </>
  );
}
