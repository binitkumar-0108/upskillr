# UpSkillr

UpSkillr is a MERN learning management system with role-based dashboards, video lessons, notes, assessments, enrollments, and student progress tracking.

## Team

- Binit Kumar (Leader)
- Laksh Gatla
- Nikhil Dhuria
- Varad Baraskar
- Shubham Yadav

## Stack

- Frontend: React, Vite, Tailwind CSS
- Backend: Node.js, Express
- Database: MongoDB with Mongoose
- Authentication: JWT

## Local setup

Prerequisites: Node.js/npm and a MongoDB database that the backend can reach.

1. Copy the environment template to `backend/.env` (keep `.env` local; do not commit it):

   ```env
   Copy-Item backend/.env.example backend/.env
   ```

   Edit `backend/.env` and replace the placeholder values. Use the MongoDB URI for your environment. Keep `.env` values private; `backend/.env` is git-ignored.

2. In one terminal, install and start the backend:

   ```powershell
   cd backend
   npm install
   npm run dev
   ```

   The API runs on `http://localhost:5000`; its health endpoint is `/api/health`.

3. In a second terminal, install and start the frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

4. Open `http://localhost:5173`. Vite proxies `/api` requests to the backend on port 5000.

## First-time staff setup

1. While the backend is running with `SUPERADMIN_SETUP_KEY` set, open `http://localhost:5173/setup/super-admin`.
2. Create the first Super Admin using the setup key, name, email, and a password of at least 8 characters. The key must match the value in `backend/.env`.
3. Sign in with the Super Admin email and password, then open **Administrators → Add Admin** to create Admin accounts. Give each Admin their email and initial password through a secure channel.
4. After the first Super Admin is created, remove `SUPERADMIN_SETUP_KEY` from `backend/.env` and restart the backend. The initial setup is recorded in MongoDB and cannot be repeated.

Public registration only allows learner and instructor accounts. It does not allow users to grant themselves Admin or Super Admin access.

## Quick role walkthrough

- **Super Admin:** review platform totals and activity, manage Admin accounts, and browse platform courses.
- **Admin:** view live user/course/enrollment data, manage user roles and active status, browse courses, and view student-wise video records.
- **Instructor:** create courses, add videos, notes and assessments, write each MCQ with its options and correct answer, play lessons, and inspect student-wise video views.
- **Learner:** register, browse courses, enroll, play lessons, read notes, take assessments, and track progress. Enrollments, progress and video-view records are stored in MongoDB.

## Checks

From `frontend/`:

```powershell
npm run build
npm run lint
```

There is currently no backend test script in `backend/package.json`.


