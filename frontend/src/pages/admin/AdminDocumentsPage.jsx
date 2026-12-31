import { useCallback, useEffect, useState } from 'react';
import { Search, Upload, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { courseService } from '../../api/courseService';
import { documentService, DOCUMENT_CATEGORIES } from '../../api/documentService';
import DocumentsPanel from '../../components/common/DocumentsPanel';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export default function AdminDocumentsPage() {
  const { user } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [scopeFilter, setScopeFilter] = useState('all');
  const [uploadTrigger, setUploadTrigger] = useState(0);

  const isSuperAdmin = user?.role === 'superAdmin';

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [docs, allCourses] = await Promise.all([
        documentService.list(),
        courseService.getAll(),
      ]);
      setDocuments(docs);
      setCourses(allCourses);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load documents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = documents.filter((doc) => {
    if (scopeFilter === 'platform' && doc.courseId) return false;
    if (scopeFilter === 'course' && !doc.courseId) return false;
    if (categoryFilter !== 'all' && doc.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${doc.title} ${doc.description} ${doc.originalName} ${doc.courseTitle}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (loading) {
    return (
      <div className="flex justify-center py-32">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="page-chrome animate-fade-in">
      <div className="page-header">
        <div>
          <p className="breadcrumb">{isSuperAdmin ? 'Super Admin' : 'Admin'}</p>
          <h1 className="page-title">Documents</h1>
          <p className="text-sm text-ink-secondary mt-0.5">
            Upload and manage course brochures, information documents, PDF guides, and DOCX files.
          </p>
        </div>
        <button
          onClick={() => setUploadTrigger((n) => n + 1)}
          className="btn-primary"
        >
          <Upload className="w-4 h-4" /> Upload Document
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted" />
          <input
            className="field pl-9"
            placeholder="Search documents by title, file name, or course…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <select
          className="field w-auto"
          value={scopeFilter}
          onChange={(event) => setScopeFilter(event.target.value)}
        >
          <option value="all">All scopes</option>
          <option value="platform">Platform-wide</option>
          <option value="course">Course-attached</option>
        </select>
        <select
          className="field w-auto"
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
        >
          <option value="all">All types</option>
          {DOCUMENT_CATEGORIES.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </div>

      {error ? (
        <div className="bg-pg-surface border border-ui-border rounded-lg p-8 text-center">
          <p className="text-sm text-st-danger mb-3">{error}</p>
          <button onClick={loadData} className="btn-secondary btn-sm">
            <RefreshCw className="w-3.5 h-3.5" /> Try again
          </button>
        </div>
      ) : (
        <DocumentsPanel
          documents={filtered}
          onDocumentsChange={(next) => {
            // Keep source list in sync on add/edit/delete
            if (next.length > filtered.length) {
              const added = next.find((item) => !documents.some((row) => row._id === item._id));
              if (added) setDocuments((prev) => [added, ...prev]);
            } else if (next.length < filtered.length) {
              const nextIds = new Set(next.map((item) => item._id));
              const removed = filtered.find((item) => !nextIds.has(item._id));
              if (removed) setDocuments((prev) => prev.filter((row) => row._id !== removed._id));
            } else {
              const byId = new Map(next.map((item) => [item._id, item]));
              setDocuments((prev) => prev.map((row) => byId.get(row._id) || row));
            }
          }}
          courses={courses}
          canManage
          showCategorySelect
          showCourseSelect
          showCourseBadge
          uploadTrigger={uploadTrigger}
          title="All Documents"
          emptyTitle="No documents found"
          emptyDescription="Upload brochures, PDF guides, information documents, or course materials (PDF/DOCX, max 50 MB)."
        />
      )}
    </div>
  );
}
