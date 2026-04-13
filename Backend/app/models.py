from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base


class Session(Base):
    __tablename__ = "sessions"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String, nullable=False)
    upload_time = Column(DateTime, default=datetime.utcnow)
    total_entries = Column(Integer, default=0)
    error_count = Column(Integer, default=0)

    log_entries = relationship("LogEntry", back_populates="session")


class LogEntry(Base):
    __tablename__ = "log_entries"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("sessions.id"), nullable=False)
    timestamp = Column(DateTime, nullable=True)
    level = Column(String, nullable=False)
    source = Column(String, nullable=True)
    message = Column(Text, nullable=False)
    raw_line = Column(Text, nullable=True)
    line_number = Column(Integer, nullable=True)

    session = relationship("Session", back_populates="log_entries")
