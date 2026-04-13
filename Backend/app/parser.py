import re
from datetime import datetime
from typing import List, Dict, Optional


def parse_log_file(file_content: str) -> List[Dict]:
    """
    Parse log file content and return a list of log entry dictionaries.
    Auto-detects the log format based on the first few lines.
    """
    lines = file_content.strip().split('\n')
    
    if not lines:
        return []
    
    # Detect format from first non-empty line
    format_type = detect_log_format(lines)
    
    parsed_entries = []
    line_number = 0
    
    for line in lines:
        line_number += 1
        line = line.strip()
        
        if not line:
            continue
        
        parsed = parse_line(line, format_type, line_number)
        parsed_entries.append(parsed)
    
    return parsed_entries


def detect_log_format(lines: List[str]) -> str:
    """
    Detect the log format based on the first few lines.
    Returns: 'standard', 'bracket_level', or 'unknown'
    """
    for line in lines:
        line = line.strip()
        if not line:
            continue
        
        # Check for bracket-level format: [timestamp] [level]  message
        # Example: [2026-04-13 08:00:01] [INFO]  Application starting up...
        if re.match(r'^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\] \[\w+\]', line):
            return 'bracket_level'
        
        # Check for standard format: [timestamp] level - [source] message
        # Example: [2010-04-24 07:51:54,393]  INFO - [main] Attempting to log in...
        if re.match(r'^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}', line):
            return 'standard'
        
        # Check for other common formats can be added here
        
        break
    
    return 'unknown'


def parse_line(line: str, format_type: str, line_number: int) -> Dict:
    """
    Parse a single log line based on the detected format.
    Returns a dict with: timestamp, level, source, message, raw
    """
    if format_type == 'bracket_level':
        return parse_bracket_level_format(line, line_number)
    elif format_type == 'standard':
        return parse_standard_format(line, line_number)
    else:
        return parse_unknown_format(line, line_number)


def parse_bracket_level_format(line: str, line_number: int) -> Dict:
    """
    Parse bracket-level log format: [timestamp] [level]  message
    Example: [2026-04-13 08:00:01] [INFO]  Application starting up...
    """
    # Pattern: [timestamp] [level]  message
    pattern = r'^\[([^\]]+)\]\s+\[([^\]]+)\]\s+(.*)$'
    match = re.match(pattern, line)
    
    if match:
        timestamp_str, level, message = match.groups()
        
        # Parse timestamp
        timestamp = parse_timestamp(timestamp_str)
        
        return {
            'timestamp': timestamp,
            'level': level.upper(),
            'source': None,
            'message': message,
            'raw': line,
            'line_number': line_number
        }
    
    # Fallback to unknown format
    return parse_unknown_format(line, line_number)


def parse_standard_format(line: str, line_number: int) -> Dict:
    """
    Parse standard log format: [timestamp] level - [source] message
    Example: [2010-04-24 07:51:54,393]  INFO - [main] Attempting to log in...
    """
    # Pattern: [timestamp] level - [source] message
    pattern = r'^\[([^\]]+)\]\s+(\w+)\s*-\s*\[([^\]]*)\]\s*(.*)$'
    match = re.match(pattern, line)
    
    if match:
        timestamp_str, level, source, message = match.groups()
        
        # Parse timestamp
        timestamp = parse_timestamp(timestamp_str)
        
        return {
            'timestamp': timestamp,
            'level': level.upper(),
            'source': source,
            'message': message,
            'raw': line,
            'line_number': line_number
        }
    
    # Fallback to unknown format
    return parse_unknown_format(line, line_number)


def parse_unknown_format(line: str, line_number: int) -> Dict:
    """
    Parse unknown format lines.
    Returns level="UNKNOWN" and raw line as message.
    """
    return {
        'timestamp': None,
        'level': 'UNKNOWN',
        'source': None,
        'message': line,
        'raw': line,
        'line_number': line_number
    }


def parse_timestamp(timestamp_str: str) -> Optional[datetime]:
    """
    Parse timestamp string to datetime object.
    Handles various timestamp formats.
    """
    formats = [
        '%Y-%m-%d %H:%M:%S,%f',  # 2010-04-24 07:51:54,393
        '%Y-%m-%d %H:%M:%S',     # 2010-04-24 07:51:54
        '%Y-%m-%dT%H:%M:%S.%f',  # ISO format with microseconds
        '%Y-%m-%dT%H:%M:%S',     # ISO format
        '%d/%b/%Y:%H:%M:%S',     # Apache format
    ]
    
    for fmt in formats:
        try:
            return datetime.strptime(timestamp_str, fmt)
        except ValueError:
            continue
    
    return None
