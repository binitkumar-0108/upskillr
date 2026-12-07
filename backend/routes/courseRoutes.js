const express = require('express');
const router = express.Router();
const {
  getAllCourses,
  getCourseById,
  createCourse,
  updateCourse,
  setCoursePublication,
  deleteCourse,
} = require('../controllers/courseController');
const { allowRoles } = require('../middleware/auth');

router.get('/', getAllCourses);
router.post('/', allowRoles('instructor'), createCourse);
router.patch('/:id/publish', allowRoles('instructor', 'admin', 'superAdmin'), setCoursePublication);
router.put('/:id', allowRoles('instructor'), updateCourse);
router.get('/:id', getCourseById);
router.delete('/:id', allowRoles('instructor', 'admin', 'superAdmin'), deleteCourse);

module.exports = router;
