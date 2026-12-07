const express = require('express');
const router = express.Router({ mergeParams: true });
const { getVideosByCourse, addVideo } = require('../controllers/videoController');
const { allowRoles } = require('../middleware/auth');

router.get('/:courseId/videos', getVideosByCourse);
router.post('/:courseId/videos', allowRoles('instructor'), addVideo);

module.exports = router;
