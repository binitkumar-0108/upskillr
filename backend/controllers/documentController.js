const { pipeline } = require('node:stream/promises');
const mongoose = require('mongoose');
const Document = require('../models/Document');
const Note = require('../models/Note');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const { safeUnlink } = require('../middleware/uploadDocument');
const { saveUpload, openFile, deleteFile } = require('../utils/documentStorage');

const { DOCUMENT_CATEGORIES } = Document;
const isStaffAdmin = (user) => ['admin', 'superAdmin'].includes(user.role);

const canManageCourse = (course, user) =>
  isStaffAdmin(user) || (user.role === 'instructor' && String(course.instructor) === String(user._id));

const sanitizeDownloadName = (name) =>
  String(name || 'document')
    .replace(/[\r\n"\\/:*?<>|]/g, '_')
    .trim() || 'document';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatDocument = (doc) => {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    _id: String(obj._id),
    course: obj.course && typeof obj.course === 'object' && obj.course._id
      ? { _id: String(obj.course._id), title: obj.course.title }
      : (obj.course ? String(obj.course) : null),
    courseId: obj.course && typeof obj.course === 'object' && obj.course._id
      ? String(obj.course._id)
      : (obj.course ? String(obj.course) : null),
    courseTitle: obj.course && typeof obj.course === 'object' ? obj.course.title || '' : '',
    title: obj.title,
    description: obj.description || '',
    category: obj.category || 'course_material',
    originalName: obj.originalName,
    mimeType: obj.mimeType,
    extension: obj.extension,
    size: obj.size,
    order: obj.order ?? 0,
    uploadedBy: obj.uploadedBy && typeof obj.uploadedBy === 'object' && obj.uploadedBy._id
      ? { _id: String(obj.uploadedBy._id), name: obj.uploadedBy.name, role: obj.uploadedBy.role }
      : obj.uploadedBy,
    uploadedByRole: obj.uploadedByRole,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

const cleanupReqFile = (req) => {
  if (req.file?.path) safeUnlink(req.file.path);
};

const validateCategory = (value, fallback = 'course_material') => {
  if (value === undefined || value === null || value === '') return fallback;
  return DOCUMENT_CATEGORIES.includes(value) ? value : null;
};

/**
 * GET /api/courses/:courseId/documents
 */
const listCourseDocuments = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) return res.status(404).json({ message: 'Course not found' });
    const course = await Course.findById(courseId).select('instructor');
    if (!course) return res.status(404).json({ message: 'Course not found' });

    if (req.user.role === 'learner') {
      const enrolled = await Enrollment.exists({ learner: req.user._id, course: courseId });
      if (!enrolled) return res.status(403).json({ message: 'Enroll in this course to access its documents' });
    } else if (req.user.role === 'instructor' && String(course.instructor) !== String(req.user._id)) {
      return res.status(403).json({ message: 'You can only view documents of your own courses' });
    }

    const docs = await Document.find({ course: courseId })
      .populate('uploadedBy', 'name role')
      .populate('course', 'title')
      .sort({ order: 1, createdAt: -1 });
    return res.json(docs.map(formatDocument));
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * POST /api/courses/:courseId/documents
 */
const uploadCourseDocument = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      cleanupReqFile(req);
      return res.status(404).json({ message: 'Course not found' });
    }
    const course = await Course.findById(courseId).select('instructor title');
    if (!course) {
      cleanupReqFile(req);
      return res.status(404).json({ message: 'Course not found' });
    }
    if (!canManageCourse(course, req.user)) {
      cleanupReqFile(req);
      return res.status(403).json({ message: 'You can only upload documents to your own courses' });
    }
    if (!req.file || !req.fileMeta) {
      return res.status(400).json({ message: 'Please select a PDF or DOCX file to upload' });
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      cleanupReqFile(req);
      return res.status(400).json({ message: 'Document title is required' });
    }
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const category = validateCategory(req.body?.category, 'course_material');
    if (!category) {
      cleanupReqFile(req);
      return res.status(400).json({ message: 'Invalid document category' });
    }

    const last = await Document.findOne({ course: courseId }).sort({ order: -1 }).select('order').lean();
    const doc = new Document({
      course: courseId,
      title,
      description,
      category,
      originalName: req.file.originalname,
      fileName: req.file.filename,
      mimeType: req.fileMeta.mime,
      extension: req.fileMeta.ext,
      size: req.file.size,
      order: (last?.order ?? -1) + 1,
      uploadedBy: req.user._id,
      uploadedByRole: req.user.role,
    });
    await saveUpload(doc, req.file);
    await doc.populate('uploadedBy', 'name role');
    await doc.populate('course', 'title');
    return res.status(201).json(formatDocument(doc));
  } catch (error) {
    cleanupReqFile(req);
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * GET /api/documents
 * Admin/SuperAdmin: all documents (supports ?scope=platform|course, ?courseId=, ?category=, ?search=)
 * Instructor: own course documents + platform-wide official documents
 * Learner: enrolled course documents + platform-wide official documents
 */
const listDocuments = async (req, res) => {
  try {
    const query = {};
    const { scope, courseId, category, search } = req.query;

    if (category && category !== 'all') {
      if (!DOCUMENT_CATEGORIES.includes(category)) {
        return res.status(400).json({ message: 'Invalid document category' });
      }
      query.category = category;
    }

    if (search && String(search).trim()) {
      const pattern = new RegExp(escapeRegex(String(search).trim()), 'i');
      query.$or = [{ title: pattern }, { description: pattern }, { originalName: pattern }];
    }

    if (isStaffAdmin(req.user)) {
      if (scope === 'platform') query.course = null;
      else if (scope === 'course') query.course = { $ne: null };
      if (courseId && mongoose.Types.ObjectId.isValid(courseId)) query.course = courseId;
    } else if (req.user.role === 'instructor') {
      const ownCourses = await Course.find({ instructor: req.user._id }).distinct('_id');
      query.$and = [{ $or: [{ course: null }, { course: { $in: ownCourses } }] }];
    } else {
      const enrolledCourses = await Enrollment.find({ learner: req.user._id }).distinct('course');
      query.$and = [{ $or: [{ course: null }, { course: { $in: enrolledCourses } }] }];
    }

    const docs = await Document.find(query)
      .populate('uploadedBy', 'name role')
      .populate('course', 'title')
      .sort({ createdAt: -1 });
    return res.json(docs.map(formatDocument));
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * POST /api/documents (Admin / Super Admin)
 * Upload platform-wide brochures/guides/info docs, or optionally attach to a course via courseId.
 */
const uploadPlatformDocument = async (req, res) => {
  try {
    if (!req.file || !req.fileMeta) {
      return res.status(400).json({ message: 'Please select a PDF or DOCX file to upload' });
    }
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      cleanupReqFile(req);
      return res.status(400).json({ message: 'Document title is required' });
    }
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const category = validateCategory(req.body?.category, 'brochure');
    if (!category) {
      cleanupReqFile(req);
      return res.status(400).json({ message: 'Invalid document category' });
    }

    let courseId = null;
    if (req.body?.courseId && String(req.body.courseId).trim()) {
      if (!mongoose.Types.ObjectId.isValid(req.body.courseId)) {
        cleanupReqFile(req);
        return res.status(400).json({ message: 'Invalid course selected' });
      }
      const course = await Course.findById(req.body.courseId).select('_id');
      if (!course) {
        cleanupReqFile(req);
        return res.status(404).json({ message: 'Course not found' });
      }
      courseId = course._id;
    }

    const doc = new Document({
      course: courseId,
      title,
      description,
      category,
      originalName: req.file.originalname,
      fileName: req.file.filename,
      mimeType: req.fileMeta.mime,
      extension: req.fileMeta.ext,
      size: req.file.size,
      uploadedBy: req.user._id,
      uploadedByRole: req.user.role,
    });
    await saveUpload(doc, req.file);
    await doc.populate('uploadedBy', 'name role');
    await doc.populate('course', 'title');
    return res.status(201).json(formatDocument(doc));
  } catch (error) {
    cleanupReqFile(req);
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

const loadAuthorizedDocument = async (req, { manage = false } = {}) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) return { status: 404, message: 'Document not found' };
  const doc = await Document.findById(id);
  if (!doc) return { status: 404, message: 'Document not found' };

  if (isStaffAdmin(req.user)) return { doc };

  if (!doc.course) {
    if (manage) return { status: 403, message: 'Only Admins or Super Admins can manage official documents' };
    return { doc };
  }

  if (req.user.role === 'instructor') {
    const course = await Course.findById(doc.course).select('instructor');
    if (!course || String(course.instructor) !== String(req.user._id)) {
      return { status: 403, message: 'You can only manage documents for your own courses' };
    }
    return { doc };
  }

  if (manage) return { status: 403, message: 'You do not have permission to manage this document' };

  const enrolled = await Enrollment.exists({ learner: req.user._id, course: doc.course });
  if (!enrolled) {
    return { status: 403, message: 'Enroll in this course to access its documents' };
  }
  return { doc };
};

const serveDocument = (disposition) => async (req, res) => {
  try {
    const loaded = await loadAuthorizedDocument(req, { manage: false });
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const { doc } = loaded;
    const stream = await openFile(doc);
    if (!stream) {
      return res.status(404).json({
        code: 'FILE_UNAVAILABLE',
        message: 'The file is missing from storage. Ask the instructor or an administrator to upload it again.',
      });
    }
    const safeName = sanitizeDownloadName(doc.originalName);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', doc.size);
    await pipeline(stream, res);
  } catch (error) {
    if (res.headersSent || res.destroyed) return;
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * PUT /api/documents/:id
 * Update metadata and/or replace uploaded file.
 */
const updateDocument = async (req, res) => {
  try {
    const loaded = await loadAuthorizedDocument(req, { manage: true });
    if (loaded.status) {
      cleanupReqFile(req);
      return res.status(loaded.status).json({ message: loaded.message });
    }
    const { doc } = loaded;

    if (req.body?.title !== undefined) {
      const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
      if (!title) {
        cleanupReqFile(req);
        return res.status(400).json({ message: 'Document title is required' });
      }
      doc.title = title;
    }

    if (req.body?.description !== undefined) {
      if (typeof req.body.description !== 'string') {
        cleanupReqFile(req);
        return res.status(400).json({ message: 'Document description must be text' });
      }
      doc.description = req.body.description.trim();
    }

    if (req.body?.category !== undefined) {
      const category = validateCategory(req.body.category, null);
      if (!category) {
        cleanupReqFile(req);
        return res.status(400).json({ message: 'Invalid document category' });
      }
      doc.category = category;
    }

    if (req.file && req.fileMeta) {
      const previous = { gridFsId: doc.gridFsId, fileName: doc.fileName };
      doc.originalName = req.file.originalname;
      doc.fileName = req.file.filename;
      doc.mimeType = req.fileMeta.mime;
      doc.extension = req.fileMeta.ext;
      doc.size = req.file.size;
      await saveUpload(doc, req.file);
      await deleteFile(previous);
    } else {
      await doc.save();
    }

    await doc.populate('uploadedBy', 'name role');
    await doc.populate('course', 'title');
    return res.json(formatDocument(doc));
  } catch (error) {
    cleanupReqFile(req);
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * DELETE /api/documents/:id
 */
const deleteDocument = async (req, res) => {
  try {
    const loaded = await loadAuthorizedDocument(req, { manage: true });
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const { doc } = loaded;
    await doc.deleteOne();
    await Note.updateMany({ attachment: doc._id }, { $set: { attachment: null } });
    await deleteFile(doc);
    return res.json({ message: 'Document deleted successfully' });
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

module.exports = {
  listCourseDocuments,
  uploadCourseDocument,
  listDocuments,
  uploadPlatformDocument,
  viewDocument: serveDocument('inline'),
  downloadDocument: serveDocument('attachment'),
  updateDocument,
  deleteDocument,
};
