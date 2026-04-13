from fastapi import FastAPI, UploadFile, File, HTTPException, Query, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from app.database import engine, Base, SessionLocal
from app import models, parser
from datetime import datetime
from typing import Optional, List
from collections import Counter

app = FastAPI()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)


@app.get("/")
def read_root():
    return {"message": "Log Analyzer API"}


@app.post("/api/sessions")
async def create_session(file: UploadFile = File(...)):
    # Check file size limit (50MB)
    MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB
    
    content = await file.read()
    
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File size exceeds 50MB limit")
    
    # Check file extension
    if not file.filename.endswith('.log'):
        raise HTTPException(status_code=400, detail="Only .log files are allowed")
    
    # Parse the log file
    try:
        file_content = content.decode('utf-8')
        parsed_entries = parser.parse_log_file(file_content)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse log file: {str(e)}")
    
    # Calculate statistics
    total_entries = len(parsed_entries)
    error_count = sum(1 for entry in parsed_entries if entry['level'] == 'ERROR')
    
    # Save to database
    db = SessionLocal()
    try:
        # Create session
        session = models.Session(
            filename=file.filename,
            upload_time=datetime.utcnow(),
            total_entries=total_entries,
            error_count=error_count
        )
        db.add(session)
        db.commit()
        db.refresh(session)
        
        # Create log entries
        for entry in parsed_entries:
            log_entry = models.LogEntry(
                session_id=session.id,
                timestamp=entry['timestamp'],
                level=entry['level'],
                source=entry['source'],
                message=entry['message'],
                raw_line=entry['raw'],
                line_number=entry['line_number']
            )
            db.add(log_entry)
        
        db.commit()
        
        return {
            "id": session.id,
            "filename": session.filename,
            "upload_time": session.upload_time.isoformat(),
            "total_entries": session.total_entries,
            "error_count": session.error_count
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to save to database: {str(e)}")
    finally:
        db.close()


@app.get("/api/sessions")
def get_sessions(db: Session = Depends(get_db)):
    sessions = db.query(models.Session).order_by(desc(models.Session.upload_time)).all()
    return [
        {
            "id": session.id,
            "filename": session.filename,
            "upload_time": session.upload_time.isoformat(),
            "total_entries": session.total_entries,
            "error_count": session.error_count
        }
        for session in sessions
    ]


@app.get("/api/sessions/{session_id}/logs")
def get_session_logs(
    session_id: int,
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    levels: Optional[List[str]] = Query(None),
    start_time: Optional[str] = Query(None),
    end_time: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    # Check if session exists
    session = db.query(models.Session).filter(models.Session.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Build query
    query = db.query(models.LogEntry).filter(models.LogEntry.session_id == session_id)
    
    # Apply filters
    if levels:
        query = query.filter(models.LogEntry.level.in_(levels))
    
    if start_time:
        try:
            start_dt = datetime.fromisoformat(start_time)
            query = query.filter(models.LogEntry.timestamp >= start_dt)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_time format")
    
    if end_time:
        try:
            end_dt = datetime.fromisoformat(end_time)
            query = query.filter(models.LogEntry.timestamp <= end_dt)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_time format")
    
    if search:
        query = query.filter(models.LogEntry.message.ilike(f"%{search}%"))
    
    # Get total count
    total = query.count()
    
    # Apply pagination
    offset = (page - 1) * page_size
    logs = query.order_by(models.LogEntry.line_number).offset(offset).limit(page_size).all()
    
    return {
        "session_id": session_id,
        "page": page,
        "page_size": page_size,
        "total": total,
        "logs": [
            {
                "id": log.id,
                "timestamp": log.timestamp.isoformat() if log.timestamp else None,
                "level": log.level,
                "source": log.source,
                "message": log.message,
                "line_number": log.line_number
            }
            for log in logs
        ]
    }


@app.get("/api/sessions/{session_id}/levels")
def get_session_levels(session_id: int, db: Session = Depends(get_db)):
    # Check if session exists
    session = db.query(models.Session).filter(models.Session.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Get unique log levels for the entire session
    levels = db.query(models.LogEntry.level).filter(
        models.LogEntry.session_id == session_id
    ).distinct().all()
    
    unique_levels = sorted([level[0] for level in levels if level[0]])
    
    return {"levels": unique_levels}


@app.get("/api/sessions/{session_id}/analytics")
def get_session_analytics(session_id: int, db: Session = Depends(get_db)):
    # Check if session exists
    session = db.query(models.Session).filter(models.Session.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Get all logs for this session
    logs = db.query(models.LogEntry).filter(
        models.LogEntry.session_id == session_id
    ).all()
    
    # Calculate level counts
    level_counts: Dict[str, int] = {}
    for log in logs:
        level_counts[log.level] = level_counts.get(log.level, 0) + 1
    
    # Calculate entries per 30 seconds
    entries_per_interval: Dict[str, int] = {}
    for log in logs:
        if log.timestamp:
            # Round to 30-second intervals
            timestamp_str = log.timestamp.strftime('%Y-%m-%d %H:%M')
            minute = int(timestamp_str.split(':')[1])
            interval_minute = (minute // 30) * 30
            interval_key = f"{timestamp_str.split(':')[0]}:{interval_minute:02d}"
            entries_per_interval[interval_key] = entries_per_interval.get(interval_key, 0) + 1
    
    # Find top 5 error messages
    error_messages: Dict[str, int] = {}
    for log in logs:
        if log.level == 'ERROR' and log.message:
            error_messages[log.message] = error_messages.get(log.message, 0) + 1
    
    top_errors = sorted(error_messages.items(), key=lambda x: x[1], reverse=True)[:5]
    top_errors_list = [{"message": msg, "count": count} for msg, count in top_errors]
    
    return {
        "level_counts": level_counts,
        "entries_per_interval": entries_per_interval,
        "top_errors": top_errors_list
    }


@app.get("/api/sessions/{session_id}/stats")
def get_session_stats(session_id: int, db: Session = Depends(get_db)):
    # Check if session exists
    session = db.query(models.Session).filter(models.Session.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Get level counts
    level_counts = db.query(
        models.LogEntry.level,
        func.count(models.LogEntry.id).label('count')
    ).filter(
        models.LogEntry.session_id == session_id
    ).group_by(models.LogEntry.level).all()
    
    level_counts_dict = {level: count for level, count in level_counts}
    
    # Get entries per hour
    entries_per_hour = db.query(
        func.strftime('%Y-%m-%d %H', models.LogEntry.timestamp).label('hour'),
        func.count(models.LogEntry.id).label('count')
    ).filter(
        models.LogEntry.session_id == session_id,
        models.LogEntry.timestamp.isnot(None)
    ).group_by('hour').order_by('hour').all()
    
    entries_per_hour_dict = {hour: count for hour, count in entries_per_hour}
    
    # Get top 5 error messages
    error_messages = db.query(
        models.LogEntry.message,
        func.count(models.LogEntry.id).label('count')
    ).filter(
        models.LogEntry.session_id == session_id,
        models.LogEntry.level == 'ERROR'
    ).group_by(models.LogEntry.message).order_by(desc('count')).limit(5).all()
    
    top_errors = [{"message": msg, "count": count} for msg, count in error_messages]
    
    return {
        "session_id": session_id,
        "level_counts": level_counts_dict,
        "entries_per_hour": entries_per_hour_dict,
        "top_errors": top_errors
    }
