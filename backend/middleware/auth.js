const jwt = require('jsonwebtoken');
const User = require('../models/User');

const requireAuth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ message: 'Authentication required' });
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'upskillr-development-secret');
    const user = await User.findById(payload.id).select('_id name email role isActive');
    if (!user) return res.status(401).json({ message: 'Account no longer exists' });
    if (!user.isActive) return res.status(403).json({ message: 'This account has been deactivated' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired session' });
  }
};

const allowRoles = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ message: 'You do not have permission to do this' });
  next();
};

module.exports = { requireAuth, allowRoles };
