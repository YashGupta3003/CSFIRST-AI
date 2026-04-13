# Log Analyzer

A full-stack log analysis application with FastAPI backend and React frontend.

## Features

- Upload and parse log files with auto-detection of log formats
- Filter logs by level, time range, and search text
- View analytics including level distribution, entries per 30 seconds, and top error messages
- Dynamic log level detection from parsed files
- Pagination for large log files

## Running with Docker

### Prerequisites

- Docker installed on your system
- Docker Compose installed (usually comes with Docker)

### Quick Start

1. Clone the repository and navigate to the project root:

```bash
cd /home/yash/Desktop/CSFIRST-AI
```

2. Start the application using Docker Compose:

```bash
docker-compose up --build
```

This will:
- Build and start the backend (FastAPI) on port 8000
- Build and start the frontend (React) on port 5173
- Create a volume for persistent database storage

3. Access the application:
- Frontend: http://localhost:5173
- Backend API: http://localhost:8000
- API Documentation: http://localhost:8000/docs

### Stopping the Application

To stop the application:

```bash
docker-compose down
```

To stop and remove volumes (clear database):

```bash
docker-compose down -v
```

### Development Mode

For local development without Docker:

#### Backend

```bash
cd Backend
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r app/requirements.txt
./venv/bin/uvicorn app.main:app --reload
```

#### Frontend

```bash
cd Frontend
npm install
npm run dev
```

## API Endpoints

- `POST /api/sessions` - Upload a log file
- `GET /api/sessions` - List all sessions
- `GET /api/sessions/{session_id}/logs` - Get paginated logs with filters
- `GET /api/sessions/{session_id}/levels` - Get unique log levels for a session
- `GET /api/sessions/{session_id}/analytics` - Get analytics for a session
- `GET /api/sessions/{session_id}/stats` - Get statistics for a session

## Environment Variables

- `VITE_API_URL` - Backend API URL (default: http://localhost:8000)
- `DATABASE_URL` - Database connection string (default: sqlite:///./data/logs.db)

## Supported Log Formats

- Standard format: `[timestamp] level - [source] message`
- Bracket-level format: `[timestamp] [level] message`
- Unknown lines are parsed with level="UNKNOWN"
