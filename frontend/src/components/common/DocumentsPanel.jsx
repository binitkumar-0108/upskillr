import { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Upload,
  Download,
  Eye,
  Edit2,
  Trash2,
  File,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Modal from './Modal';
import LoadingSpinner from './LoadingSpinner';
import {
  documentService,
  DOCUMENT_CATEGORIES,
  formatFileSize,
  getCategoryLabel,
  validateDocumentFile,
} from '../../api/documentService';

const ROLE_LABELS = {
  instructor: 'Instructor',
  admin: 'Admin',
  superAdmin: 'Super Admin',
};

const EMPTY_FORM = {
  title: '',
  description: '',
  category: 'course_material',
  courseId: '',
  file: null,
};

export function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName || 'document';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function DocumentsPanel({
  courseId = null,
  courses = [],
  documents: controlledDocs,
  onDocumentsChange,
  canManage = false,
  showCategorySelect = false,
  showCourseSelect = false,
  showCourseBadge = false,
  title = 'Documents',
  buttonLabel = 'Upload Document',
  emptyTitle = 'No documents yet',
  emptyDescription = 'Upload PDF or DOCX course materials, guides, or brochures.',
  uploadTrigger = 0,
  compact = false,
}) {
  const [internalDocs, setInternalDocs] = useState([]);
  const [loading, setLoading] = useState(controlledDocs === undefined);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fileError, setFileError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busyId, setBusyId] = useState('');
  const [preview, setPreview] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);
  const lastTriggerRef = useRef(uploadTrigger);

  const docs = controlledDocs !== undefined ? controlledDocs : internalDocs;

  const setDocs = (updater) => {
    if (controlledDocs !== undefined && onDocumentsChange) {
      const next = typeof updater === 'function' ? updater(controlledDocs) : updater;
      onDocumentsChange(next);
    } else {
      setInternalDocs(updater);
    }
  };

  useEffect(() => {
    if (controlledDocs !== undefined) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    const request = courseId
      ? documentService.getByCourse(courseId)
      : documentService.list();
    request
      .then((rows) => { if (active) setInternalDocs(rows); })
      .catch((err) => {
        if (active) toast.error(err.response?.data?.message || 'Could not load documents');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [courseId, controlledDocs === undefined]);

  useEffect(() => {
    if (uploadTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = uploadTrigger;
      if (canManage) openUploadModal();
    }
  }, [uploadTrigger, canManage]);

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const openUploadModal = () => {
    setEditingDoc(null);
    setForm({
      ...EMPTY_FORM,
      category: showCategorySelect && !courseId ? 'brochure' : 'course_material',
      courseId: courseId || '',
    });
    setFileError('');
    setProgress(0);
    setModalOpen(true);
  };

  const openEditModal = (doc) => {
    setEditingDoc(doc);
    setForm({
      title: doc.title || '',
      description: doc.description || '',
      category: doc.category || 'course_material',
      courseId: doc.courseId || courseId || '',
      file: null,
    });
    setFileError('');
    setProgress(0);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (uploading) return;
    setModalOpen(false);
    setEditingDoc(null);
    setFileError('');
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFilePick = (file) => {
    if (!file) return;
    const error = validateDocumentFile(file);
    if (error) {
      setFileError(error);
      setForm((prev) => ({ ...prev, file: null }));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setFileError('');
    setForm((prev) => ({
      ...prev,
      file,
      title: prev.title.trim() ? prev.title : file.name.replace(/\.(pdf|docx)$/i, ''),
    }));
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    const file = event.dataTransfer?.files?.[0];
    handleFilePick(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) {
      toast.error('Document title is required');
      return;
    }
    if (!editingDoc && !form.file) {
      setFileError('Please select a PDF or DOCX file to upload');
      return;
    }
    if (form.file) {
      const error = validateDocumentFile(form.file);
      if (error) {
        setFileError(error);
        return;
      }
    }

    const formData = new FormData();
    formData.append('title', form.title.trim());
    formData.append('description', form.description.trim());
    if (showCategorySelect) formData.append('category', form.category);
    if (!editingDoc && showCourseSelect && form.courseId) {
      formData.append('courseId', form.courseId);
    }
    if (form.file) formData.append('file', form.file);

    setUploading(true);
    setProgress(0);
    try {
      if (editingDoc) {
        const updated = await documentService.update(editingDoc._id, formData, setProgress);
        setDocs((prev) => prev.map((row) => (row._id === updated._id ? updated : row)));
        toast.success(form.file ? 'Document replaced successfully' : 'Document details updated');
      } else if (courseId) {
        const created = await documentService.uploadToCourse(courseId, formData, setProgress);
        setDocs((prev) => [created, ...prev]);
        toast.success('Document uploaded successfully');
      } else {
        const created = await documentService.uploadPlatform(formData, setProgress);
        setDocs((prev) => [created, ...prev]);
        toast.success('Document uploaded successfully');
      }
      setUploading(false);
      closeModal();
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to upload document';
      toast.error(message);
      setProgress(0);
    } finally {
      setUploading(false);
    }
  };

  const handleView = async (doc) => {
    setBusyId(`${doc._id}-view`);
    try {
      const { blob, contentType } = await documentService.fetchBlob(doc._id, 'view');
      if (doc.extension === 'pdf' || contentType.includes('pdf')) {
        if (preview?.url) URL.revokeObjectURL(preview.url);
        const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        setPreview({ doc, url });
      } else {
        triggerBlobDownload(blob, doc.originalName);
        toast.success('DOCX files download for viewing');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not open document');
    } finally {
      setBusyId('');
    }
  };

  const handleDownload = async (doc) => {
    setBusyId(`${doc._id}-download`);
    try {
      const { blob } = await documentService.fetchBlob(doc._id, 'download');
      triggerBlobDownload(blob, doc.originalName);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not download document');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`Delete document "${doc.title}"? This action cannot be undone.`)) return;
    setBusyId(`${doc._id}-delete`);
    try {
      await documentService.remove(doc._id);
      setDocs((prev) => prev.filter((row) => row._id !== doc._id));
      toast.success('Document deleted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete document');
    } finally {
      setBusyId('');
    }
  };

  const closePreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  return (
    <div className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-ui-border">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-ink-secondary" />
          <h2 className="text-sm font-semibold text-ink">
            {title} ({docs.length})
          </h2>
        </div>
        {canManage && (
          <button onClick={openUploadModal} className="btn-secondary btn-sm">
            <Upload className="w-3.5 h-3.5" /> {buttonLabel}
          </button>
        )}
      </div>

      {loading ? (
        <div className="py-10 flex justify-center">
          <LoadingSpinner />
        </div>
      ) : docs.length === 0 ? (
        <div className={compact ? 'px-5 py-8 text-center' : 'empty-state'}>
          {!compact && <FileText className="empty-state-icon" />}
          <p className={compact ? 'text-sm text-ink-secondary' : 'empty-state-title'}>{emptyTitle}</p>
          <p className={compact ? 'text-xs text-ink-muted mt-1' : 'empty-state-desc mb-4'}>{emptyDescription}</p>
          {canManage && !compact && (
            <button onClick={openUploadModal} className="btn-primary btn-sm">
              <Upload className="w-3.5 h-3.5" /> {buttonLabel}
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-ui-border">
          {docs.map((doc) => {
            const isPdf = doc.extension === 'pdf';
            return (
              <div
                key={doc._id}
                className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-3.5 hover:bg-pg-canvas transition-colors"
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div
                    className={`w-9 h-9 rounded border flex items-center justify-center flex-shrink-0 ${
                      isPdf
                        ? 'bg-st-danger-b border-st-danger/20 text-st-danger'
                        : 'bg-accent-light border-accent/20 text-accent'
                    }`}
                  >
                    <File className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-ink truncate">{doc.title}</p>
                      <span className={`badge ${isPdf ? 'badge-red' : 'badge-blue'} uppercase`}>
                        {doc.extension}
                      </span>
                      {doc.category && doc.category !== 'course_material' && (
                        <span className="badge badge-gray">{getCategoryLabel(doc.category)}</span>
                      )}
                      {showCourseBadge && (
                        <span className="badge badge-yellow">
                          {doc.courseTitle || 'Platform-wide'}
                        </span>
                      )}
                    </div>
                    {doc.description && (
                      <p className="text-xs text-ink-secondary mt-0.5 line-clamp-2">{doc.description}</p>
                    )}
                    <p className="text-2xs text-ink-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="truncate max-w-[240px]">{doc.originalName}</span>
                      <span>·</span>
                      <span>{formatFileSize(doc.size)}</span>
                      <span>·</span>
                      <span>{new Date(doc.createdAt).toLocaleDateString()}</span>
                      {doc.uploadedBy?.name && (
                        <>
                          <span>·</span>
                          <span>
                            {doc.uploadedBy.name}
                            {doc.uploadedByRole ? ` (${ROLE_LABELS[doc.uploadedByRole] || doc.uploadedByRole})` : ''}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0 self-end sm:self-center">
                  <button
                    onClick={() => handleView(doc)}
                    disabled={busyId === `${doc._id}-view`}
                    title={isPdf ? 'Preview PDF' : 'Open DOCX'}
                    className="btn-icon text-ink-secondary hover:text-accent"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDownload(doc)}
                    disabled={busyId === `${doc._id}-download`}
                    title="Download"
                    className="btn-icon text-ink-secondary hover:text-accent"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {canManage && (
                    <>
                      <button
                        onClick={() => openEditModal(doc)}
                        title="Edit details or replace file"
                        className="btn-icon text-ink-secondary hover:text-ink"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(doc)}
                        disabled={busyId === `${doc._id}-delete`}
                        title="Delete document"
                        className="btn-icon text-st-danger hover:bg-st-danger-b"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload / Edit / Replace Modal */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editingDoc ? 'Edit / Replace Document' : 'Upload Document'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="field-group">
            <span className="field-label">Document Title *</span>
            <input
              className="field"
              placeholder="e.g. Course Syllabus & Reference Guide"
              value={form.title}
              maxLength={200}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              disabled={uploading}
              required
            />
          </label>

          <label className="field-group">
            <span className="field-label">Document Description (optional)</span>
            <textarea
              className="field resize-none h-20"
              placeholder="Brief overview of what this document contains…"
              value={form.description}
              maxLength={1000}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
              disabled={uploading}
            />
          </label>

          {showCategorySelect && (
            <label className="field-group">
              <span className="field-label">Document Type</span>
              <select
                className="field"
                value={form.category}
                onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
                disabled={uploading}
              >
                {DOCUMENT_CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
          )}

          {showCourseSelect && !editingDoc && (
            <label className="field-group">
              <span className="field-label">Attach to Course (optional)</span>
              <select
                className="field"
                value={form.courseId}
                onChange={(event) => setForm((prev) => ({ ...prev, courseId: event.target.value }))}
                disabled={uploading}
              >
                <option value="">Platform-wide official document</option>
                {courses.map((course) => (
                  <option key={course._id} value={course._id}>{course.title}</option>
                ))}
              </select>
            </label>
          )}

          <div className="field-group">
            <span className="field-label">
              {editingDoc ? 'Replace File (optional · PDF or DOCX, max 50 MB)' : 'File Upload * (PDF or DOCX, max 50 MB)'}
            </span>
            <div
              onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => !uploading && fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors ${
                dragActive
                  ? 'border-accent bg-accent-light'
                  : fileError
                    ? 'border-st-danger/50 bg-st-danger-b/40'
                    : 'border-ui-border-strong bg-pg-canvas hover:border-accent/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={(event) => handleFilePick(event.target.files?.[0])}
                disabled={uploading}
              />
              <Upload className="w-6 h-6 mx-auto text-ink-muted mb-2" />
              {form.file ? (
                <div>
                  <p className="text-sm font-medium text-ink truncate">{form.file.name}</p>
                  <p className="text-2xs text-ink-muted mt-0.5">
                    {formatFileSize(form.file.size)} · Click to choose a different file
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm text-ink-secondary">
                    <span className="text-accent font-medium">Click to browse</span> or drag and drop
                  </p>
                  <p className="text-2xs text-ink-muted mt-0.5">
                    {editingDoc
                      ? `Current file: ${editingDoc.originalName} (${formatFileSize(editingDoc.size)})`
                      : 'Accepted formats: .pdf, .docx · Max size: 50 MB'}
                  </p>
                </div>
              )}
            </div>
            {fileError && (
              <p className="text-xs text-st-danger flex items-center gap-1 mt-1.5">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> {fileError}
              </p>
            )}
          </div>

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-ink-secondary">
                <span>Uploading document…</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 bg-pg-canvas border border-ui-border rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <button type="submit" disabled={uploading} className="btn-primary flex-1 justify-center">
              {uploading
                ? `Uploading ${progress}%…`
                : editingDoc
                  ? (form.file ? 'Save & Replace' : 'Save Changes')
                  : 'Upload Document'}
            </button>
            <button type="button" onClick={closeModal} disabled={uploading} className="btn-secondary">
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      {/* PDF Preview Modal */}
      <Modal
        open={!!preview}
        onClose={closePreview}
        title={preview?.doc?.title || 'Document Preview'}
        size="xl"
      >
        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <span className="truncate">{preview.doc.originalName} · {formatFileSize(preview.doc.size)}</span>
              <div className="flex items-center gap-2">
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary btn-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open in tab
                </a>
                <button
                  onClick={() => handleDownload(preview.doc)}
                  className="btn-primary btn-sm"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
              </div>
            </div>
            <iframe
              src={preview.url}
              title={preview.doc.title}
              className="w-full h-[65vh] border border-ui-border rounded-lg bg-pg-canvas"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
