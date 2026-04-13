FROM python:3.12-slim

WORKDIR /app

# Create workspace directory for devcontainer
RUN mkdir -p /workspace

# Install system dependencies
RUN apt-get update && apt-get install -y \
    gcc \
    curl \
    procps \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements first for better caching
COPY app/requirements.txt .

# Install Python dependencies
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY app ./app

# Create database directory
RUN mkdir -p /app/data

# Expose port
EXPOSE 8000

# Set PYTHONPATH and run the application
ENV PYTHONPATH=/app
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
