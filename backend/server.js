require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');

// Connect to Database
connectDB();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Health check route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'UpSkillr API running' });
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/dashboard', require('./middleware/auth').requireAuth, require('./routes/dashboardRoutes'));
app.use('/api/admins', require('./middleware/auth').requireAuth, require('./routes/adminRoutes'));
app.use('/api/users', require('./middleware/auth').requireAuth, require('./routes/userRoutes'));
app.use('/api/instructors', require('./middleware/auth').requireAuth, require('./routes/instructorRoutes'));
app.use('/api/enrollments', require('./middleware/auth').requireAuth, require('./routes/enrollmentRoutes'));
app.use('/api/progress', require('./middleware/auth').requireAuth, require('./routes/progressRoutes'));
app.use('/api/ratings', require('./middleware/auth').requireAuth, require('./routes/ratingRoutes'));
app.use('/api/courses', require('./middleware/auth').requireAuth, require('./routes/courseRoutes'));
app.use('/api/courses', require('./middleware/auth').requireAuth, require('./routes/courseVideoRoutes'));
app.use('/api/courses', require('./middleware/auth').requireAuth, require('./routes/courseContentRoutes'));
app.use('/api/videos', require('./middleware/auth').requireAuth, require('./routes/videoRoutes'));
app.use('/api/assessments', require('./middleware/auth').requireAuth, require('./routes/assessmentRoutes'));
app.use('/api/notes', require('./middleware/auth').requireAuth, require('./routes/noteRoutes'));
app.use('/api/documents', require('./middleware/auth').requireAuth, require('./routes/documentRoutes'));

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
