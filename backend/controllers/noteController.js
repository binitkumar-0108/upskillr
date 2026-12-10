const mongoose = require('mongoose');
const Note = require('../models/Note');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');

const canManage = (course, user) => ['admin', 'superAdmin'].includes(user.role)
  || (user.role === 'instructor' && String(course.instructor) === String(user._id));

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
    const notes = await Note.find({ course: courseId }).populate('addedBy', 'name role').sort({ order: 1, createdAt: 1 });
    return res.json(notes);
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * POST /api/courses/:courseId/notes
 */
const addNote = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) return res.status(404).json({ message: 'Course not found' });
    const course = await Course.findById(courseId);
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (!canManage(course, req.user)) return res.status(403).json({ message: 'You can only add notes to your own courses' });

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) return res.status(400).json({ message: 'Note title is required' });
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!content) return res.status(400).json({ message: 'Note content is required' });

    const last = await Note.findOne({ course: courseId }).sort({ order: -1 }).select('order').lean();
    const note = await Note.create({
      course: courseId,
      title,
      content,
      order: (last?.order ?? -1) + 1,
      addedBy: req.user._id,
    });
    await note.populate('addedBy', 'name role');
    return res.status(201).json(note);
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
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
 */
const updateNote = async (req, res) => {
  try {
    const loaded = await loadForAuthor(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const { note } = loaded;

    if (req.body?.title !== undefined) {
      if (typeof req.body.title !== 'string' || !req.body.title.trim()) return res.status(400).json({ message: 'Note title is required' });
      note.title = req.body.title.trim();
    }
    if (req.body?.content !== undefined) {
      if (typeof req.body.content !== 'string') return res.status(400).json({ message: 'Note content must be text' });
      note.content = req.body.content.trim();
    }
    await note.save();
    await note.populate('addedBy', 'name role');
    return res.json(note);
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * DELETE /api/notes/:id
 */
const deleteNote = async (req, res) => {
  try {
    const loaded = await loadForAuthor(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    await loaded.note.deleteOne();
    return res.json({ message: 'Note deleted successfully' });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { listCourseNotes, addNote, updateNote, deleteNote };
