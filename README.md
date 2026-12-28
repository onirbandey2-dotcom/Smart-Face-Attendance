# Smart Face Recognition Attendance Management System

An AI-based attendance management system for students and teachers using facial recognition technology.

## Features

- Student and teacher registration.
- Face photograph enrollment.
- Live webcam face detection and recognition.
- Automatic attendance recording.
- Morning and afternoon attendance sessions.
- Full-day and half-day attendance calculation.
- Duplicate attendance prevention.
- Attendance reports and filtering.
- Attendance percentage calculation.
- PDF, Excel and CSV export support.

## Technology Stack

- **Frontend:** React.js and Vite
- **Backend:** Python and Flask
- **Database:** SQLite
- **Computer Vision:** OpenCV
- **Face Recognition:** Pretrained facial recognition model

## Attendance Schedule

| Category | Morning | Afternoon |
|---|---|---|
| Students | 8:00–8:30 AM | 1:00–1:30 PM |
| Teachers | 8:00–8:30 AM | 3:00–3:30 PM |

## Attendance Calculation

- Both sessions present: Full day (1).
- One session present: Half day (0.5).
- No sessions present: Absent (0).

## Project Structure

```text
attendance/
├── frontend/
│   ├── public/
│   ├── src/
│   ├── package.json
│   └── vite.config.js
├── static/
├── app.py
├── config.json
├── requirements.txt
├── rules.py
├── schema.sql
├── test_app.py
└── test_rules.py
```

## Installation and Setup

### 1. Backend

Open a terminal in the `attendance` directory.

```bash
python -m venv venv
```

Activate the environment on Windows:

```powershell
.\venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the backend:

```bash
python app.py
```

### 2. Frontend

Open another terminal:

```powershell
cd attendance/frontend
npm install
npm run dev
```

Open the local URL displayed by Vite in your browser.

## Testing

Run backend tests from the `attendance` directory:

```bash
python -m unittest -v test_rules
python -m unittest -v test_app
```

## Security and Privacy

- Do not upload real student or teacher photographs.
- Do not publish facial biometric templates.
- Do not upload passwords, API keys or private database records.
- Protect biometric information and restrict access to authorized users.

## Project Status

Under development. Features should be considered complete only after successful implementation and testing.

