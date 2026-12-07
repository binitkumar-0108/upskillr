const express = require('express');
const router = express.Router();
const {
  getVideoById,
  updateVideo,
  deleteVideo,
  recordVideoView,
  getVideoViews,
} = require('../controllers/videoController');
const { allowRoles } = require('../middleware/auth');

router.post('/:id/views', allowRoles('learner'), recordVideoView);
router.get('/:id/views', allowRoles('instructor', 'admin', 'superAdmin'), getVideoViews);
router.get('/:id', getVideoById);
router.put('/:id', allowRoles('instructor'), updateVideo);
router.delete('/:id', allowRoles('instructor', 'admin', 'superAdmin'), deleteVideo);

module.exports = router;
