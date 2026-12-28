# Smart Face Recognition Attendance Management System

## Project Overview
A web-based attendance management application designed to automate student and teacher attendance using facial recognition technology.

## Key Features
- Student and teacher registration.
- Face photograph enrollment.
- Live webcam face detection and recognition.
- Automatic attendance recording.
- Separate morning and afternoon sessions.
- Full-day and half-day attendance calculation.
- Duplicate attendance prevention.
- Present and absent filtering.
- Date-range attendance reports.
- Attendance percentage calculation.
- PDF, Excel and CSV exports.

## Technology Stack
- Frontend: React.js, Vite, Tailwind CSS.
- Backend: Python, Flask.
- Database: SQLite.
- Computer Vision: OpenCV.
- Face Recognition: Pretrained facial recognition model.

## Attendance Schedule

| Category | Morning | Afternoon |
|---|---|---|
| Students | 8:00 AM | 1:00 PM |
| Teachers | 8:00 AM | 3:00 PM |

## Attendance Calculation
- Both sessions present: Full Day.
- One session present: Half Day.
- Both sessions absent: Absent.

## Installation
See the project setup instructions for frontend and backend dependencies.

## Security
Biometric information should be stored securely. Do not upload actual student or teacher photographs, facial templates, passwords or private database records to GitHub.

## Project Status
Under development.
