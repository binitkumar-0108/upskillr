const mongoose = require('mongoose');
const Note = require('../models/Note');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const Document = require('../models/Document');
const { safeUnlink, removeStoredFile } = require('../middleware/uploadDocument');

const canManage = (course, user) => ['admin', 'superAdmin'].includes(user.role)
  || (user.role === 'instructor' && String(course.instructor) === String(user._id));

const cleanupReqFile = (req) => {
  if (req.file?.path) safeUnlink(req.file.path);
};

const formatAttachment = (doc) => {
  if (!doc || typeof doc !== 'object' || !doc._id) return null;
  return {
    _id: String(doc._id),
    title: doc.title,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    extension: doc.extension,
    size: doc.size,
    createdAt: doc.createdAt,
  };
};

const formatNote = (note) => {
  const obj = typeof note.toObject === 'function' ? note.toObject() : note;
  return {
    ...obj,
    attachment: formatAttachment(obj.attachment),
  };
};

/**
 * GET /api/courses/:courseId/notes
 * Enrolled learners and the course instructor can read the notes.
 */
const listCourseNotes = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) return res.status(404).json({ message: 'Course not found' });
    const course = await Course.findById(courseId).select('instructor isPublished');
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (req.user.role === 'learner') {
      const enrolled = await Enrollment.exists({ learner: req.user._id, course: courseId });
      if (!enrolled && !course.isPublished) return res.status(404).json({ message: 'Course not found' });
    }
    const notes = await Note.find({ course: courseId })
      .populate('addedBy', 'name role')
      .populate('attachment', 'title originalName mimeType extension size createdAt')
      .sort({ order: 1, createdAt: 1 });
    return res.json(notes.map(formatNote));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * POST /api/courses/:courseId/notes
 * Accepts JSON or multipart/form-data (with optional PDF/DOCX file attachment up to 50 MB).
 */
const addNote = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      cleanupReqFile(req);
      return res.status(404).json({ message: 'Course not found' });
    }
    const course = await Course.findById(courseId);
    if (!course) {
      cleanupReqFile(req);
      return res.status(404).json({ message: 'Course not found' });
    }
    if (!canManage(course, req.user)) {
      cleanupReqFile(req);
      return res.status(403).json({ message: 'You can only add notes to your own courses' });
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      cleanupReqFile(req);
      return res.status(400).json({ message: 'Note title is required' });
    }
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!content) {
      cleanupReqFile(req);
      return res.status(400).json({ message: 'Note content is required' });
    }

    let attachmentDoc = null;
    if (req.file && req.fileMeta) {
      attachmentDoc = await Document.create({
        course: courseId,
        title,
        description: content.slice(0, 1000),
        category: 'course_material',
        originalName: req.file.originalname,
        fileName: req.file.filename,
        mimeType: req.fileMeta.mime,
        extension: req.fileMeta.ext,
        size: req.file.size,
        uploadedBy: req.user._id,
        uploadedByRole: req.user.role,
      });
    }

    const last = await Note.findOne({ course: courseId }).sort({ order: -1 }).select('order').lean();
    let note;
    try {
      note = await Note.create({
        course: courseId,
        title,
        content,
        order: (last?.order ?? -1) + 1,
        attachment: attachmentDoc ? attachmentDoc._id : null,
        addedBy: req.user._id,
      });
    } catch (createErr) {
      if (attachmentDoc) {
        await attachmentDoc.deleteOne().catch(() => {});
        removeStoredFile(attachmentDoc.fileName);
      }
      throw createErr;
    }

    await note.populate('addedBy', 'name role');
    await note.populate('attachment', 'title originalName mimeType extension size createdAt');
    return res.status(201).json(formatNote(note));
  } catch (error) {
    cleanupReqFile(req);
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

const loadForAuthor = async (req) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return { status: 404, message: 'Note not found' };
  const note = await Note.findById(req.params.id);
  if (!note) return { status: 404, message: 'Note not found' };
  const course = await Course.findById(note.course).select('instructor');
  if (!course) return { status: 404, message: 'Course not found' };
  if (!canManage(course, req.user)) return { status: 403, message: 'You can only manage notes in your own courses' };
  return { note };
};

/**
 * PUT /api/notes/:id
 * Supports updating title/content, replacing the attached document, or removing it.
 */
const updateNote = async (req, res) => {
  try {
    const loaded = await loadForAuthor(req);
    if (loaded.status) {
      cleanupReqFile(req);
      return res.status(loaded.status).json({ message: loaded.message });
    }
    const { note } = loaded;

    if (req.body?.title !== undefined) {
      if (typeof req.body.title !== 'string' || !req.body.title.trim()) {
        cleanupReqFile(req);
        return res.status(400).json({ message: 'Note title is required' });
      }
      note.title = req.body.title.trim();
    }
    if (req.body?.content !== undefined) {
      if (typeof req.body.content !== 'string' || !req.body.content.trim()) {
        cleanupReqFile(req);
        return res.status(400).json({ message: 'Note content is required' });
      }
      note.content = req.body.content.trim();
    }

    const shouldRemoveAttachment = req.body?.removeAttachment === true || req.body?.removeAttachment === 'true';
    let oldDocToDelete = null;

    if (req.file && req.fileMeta) {
      if (note.attachment) {
        oldDocToDelete = await Document.findById(note.attachment);
      }
      const newDoc = await Document.create({
        course: note.course,
        title: note.title,
        description: note.content.slice(0, 1000),
        category: 'course_material',
        originalName: req.file.originalname,
        fileName: req.file.filename,
        mimeType: req.fileMeta.mime,
        extension: req.fileMeta.ext,
        size: req.file.size,
        uploadedBy: req.user._id,
        uploadedByRole: req.user.role,
      });
      note.attachment = newDoc._id;
    } else if (shouldRemoveAttachment && note.attachment) {
      oldDocToDelete = await Document.findById(note.attachment);
      note.attachment = null;
    }

    await note.save();

    if (oldDocToDelete) {
      const oldFileName = oldDocToDelete.fileName;
      await oldDocToDelete.deleteOne().catch(() => {});
      removeStoredFile(oldFileName);
    }

    await note.populate('addedBy', 'name role');
    await note.populate('attachment', 'title originalName mimeType extension size createdAt');
    return res.json(formatNote(note));
  } catch (error) {
    cleanupReqFile(req);
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * DELETE /api/notes/:id
 */
const deleteNote = async (req, res) => {
  try {
    const loaded = await loadForAuthor(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const { note } = loaded;
    const attachmentId = note.attachment;
    await note.deleteOne();
    if (attachmentId) {
      const doc = await Document.findById(attachmentId);
      if (doc) {
        const fileName = doc.fileName;
        await doc.deleteOne().catch(() => {});
        removeStoredFile(fileName);
      }
    }
    return res.json({ message: 'Note deleted successfully' });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { listCourseNotes, addNote, updateNote, deleteNote };
