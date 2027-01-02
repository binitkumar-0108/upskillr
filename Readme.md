# UpSkillr

[UpSkillr v1.0](https://upskillr-518b2.web.app)

UpSkillr is a full-stack MERN learning management system with role-based dashboards, sequential video lessons, notes with PDF/DOCX attachments, server-graded assessments, course ratings, and real-time progress tracking.

## Team

- Binit Kumar (Leader)
- Laksh Gatla
- Nikhil Dhuria
- Varad Baraskar
- Shubham Yadav

## Stack

- **Frontend:** React, Vite, Tailwind CSS, Axios, React Router, Lucide Icons, React Hot Toast
- **Backend:** Node.js, Express 5, Multer (file uploads)
- **Database:** MongoDB with Mongoose 9
- **Authentication & Security:** JWT (`7d` expiry), bcryptjs, role-based access control (RBAC)

## Features

### Existing Features
- **Authentication & RBAC:** Secure JWT auth with 4 roles (`learner`, `instructor`, `admin`, `superAdmin`), active/inactive account controls, and a one-time Super Admin bootstrap flow locked via `SetupState`.
- **Instructor Verification Workflow:** Newly registered instructors start as `pending` and must be verified by an Admin or Super Admin (with audit history) before their published courses are visible to learners.
- **Course Management:** Instructors create draft courses, edit details, publish/unpublish courses (with publication history), and manage content with cascading deletes.
- **Video Lessons:** YouTube video integration with automatic ID extraction and thumbnail generation, ordering, and per-student video view tracking (`VideoView`).
- **Sequential Lecture Unlocking:** Server-enforced progression — Lecture 1 is open, a lecture's quiz unlocks after completing the video, and the next lecture unlocks only after completing the video and passing its assessment (locked video IDs are stripped from API responses).
- **Assessments & Quizzes:** Lecture-linked quizzes and final course assessments with 4-option MCQs, server-side grading, hidden answer keys (`select: false`), configurable passing scores, and attempt history.
- **Notes:** Written course notes ordered per course, editable by instructors and readable by enrolled learners inside the course player.
- **Enrollments, Progress & Ratings:** Free enrollment for verified published courses, lesson completion tracking (`LessonProgress`), and 1–5 star course reviews (unlocked after completing all videos).
- **FR-07 & FR-08 Course Progress:** The server exposes `GET /api/progress/courses`, which calculates each enrolled course’s completed and total videos, passed and total assessments, progress percentage (capped at 100), and status (`completed`, `in_progress`, or `not_started`) from MongoDB. Deleted videos and assessments are excluded, so orphaned progress records do not inflate totals. The learner dashboard uses this server-computed progress; course cards show a percentage, a status badge, and an action label (`Review`, `Continue`, or `Start`). Client-side progress is also capped at 100%.
- **Analytics & Dashboards:**
  - *Admin / Super Admin:* live platform totals, recent activity feed, weekly/monthly enrollment trends, user management, and instructor verification panel.
  - *Instructor:* course overview, active students, completion percentages, weekly/monthly progress & view stats, top videos, recent viewers, and average ratings.

### Course notes and attachments
- Open **Notes** on the course page or inside the player to search notes, preview PDFs and download attachments. Enrolled learners can read all notes immediately. Viewing or downloading a file does not affect progress or unlock lessons.
- **Attachments Inside Notes:** Instructors can optionally attach **PDF or DOCX** documents (study guides, syllabus, reference materials) directly inside the **Add / Edit Note** modal on the Course Build page.
  - Shows selected filename, format badge, and file size before saving.
  - Supports **replace** and **remove** before submitting.
  - Displays an **upload progress bar** and toast notifications.
  - Attachments appear directly with their respective note for both instructors and enrolled learners.
- Admins and super admins can also open **Notes** from the course list. Only files attached to notes appear in the app. Standalone uploads remain in storage.
- **Security & Validation (50 MB Limit):**
  - Accepts **only PDF (`.pdf`) and DOCX (`.docx`)** files up to **50 MB per file** (enforced on both frontend and backend).
  - Validates file extension, MIME type, and file header **magic bytes** (`%PDF-` / `PK\x03\x04`) to reject spoofed files.
  - Files are validated in `backend/uploads/documents/` and streamed into the shared MongoDB GridFS bucket `courseFiles`. The temporary copy is removed after upload. Back up both `courseFiles.files` and `courseFiles.chunks` along with the document records.
  - Earlier uploads still use the original backend’s local folder. If a file is missing, use **Edit Note** to replace the attachment with the original PDF or DOCX. The new upload will be available to all updated servers using the same database.
  - Served strictly through authenticated, role- and enrollment-checked API endpoints with `X-Content-Type-Options: nosniff`.
  - Inline PDF preview modal and safe attachment download for DOCX/PDF files.
  - Deleting or replacing a note, document, or course removes its old files from storage.

## Document & Note Attachment APIs

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/courses/:courseId/notes` | Instructor (owner) | Create note (JSON or `multipart/form-data` with optional `file`, max 50 MB) |
| `PUT` | `/api/notes/:id` | Instructor (owner), Admin, Super Admin | Update note, replace attachment, or remove via `removeAttachment=true` |
| `DELETE` | `/api/notes/:id` | Instructor (owner), Admin, Super Admin | Delete note and its attached file from disk |
| `GET` | `/api/courses/:courseId/documents` | Authenticated (role/enrollment checked) | List documents attached to a course |
| `POST` | `/api/courses/:courseId/documents` | Instructor (owner), Admin, Super Admin | Upload PDF/DOCX document to a course |
| `GET` | `/api/documents` | Authenticated (role-scoped) | List documents (`?scope=`, `?courseId=`, `?category=`, `?search=`) |
| `POST` | `/api/documents` | Admin, Super Admin | Upload platform-wide or course-attached official document |
| `GET` | `/api/documents/:id/view` | Authenticated (authorized) | Stream document inline (`Content-Disposition: inline`) |
| `GET` | `/api/documents/:id/download` | Authenticated (authorized) | Download document (`Content-Disposition: attachment`) |
| `PUT` | `/api/documents/:id` | Instructor (owner), Admin, Super Admin | Update document metadata and/or replace file |
| `DELETE` | `/api/documents/:id` | Instructor (owner), Admin, Super Admin | Delete document metadata and file from disk |

## Local setup

Prerequisites: Node.js/npm and a MongoDB database that the backend can reach.

1. Copy the environment template to `backend/.env` (keep `.env` local; do not commit it):

   ```powershell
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

- **Super Admin:** review platform totals and activity, manage Admin accounts, verify instructors, and browse all courses and their notes.
- **Admin:** view live user/course/enrollment data, manage user roles and active status, verify instructors, browse courses and their notes, and inspect video view records.
- **Instructor:** create and publish courses, add videos, notes (with optional PDF/DOCX attachments up to 50 MB), and MCQ assessments, play lessons, and track student progress and video views.
- **Learner:** register, browse verified published courses, enroll, watch lectures in sequence, read notes, view/download attached PDF/DOCX documents, take server-graded assessments, track progress, and submit course ratings.

## Checks

From `frontend/`:

```powershell
npm run build
npm run lint
```

There is currently no backend test script in `backend/package.json`.
