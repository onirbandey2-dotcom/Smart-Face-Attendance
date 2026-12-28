from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo
__all__ = ["IST","TIMES","session_for","working_days","day_value","percentage"]
IST = ZoneInfo("Asia/Kolkata")
TIMES = {"student": {"morning": ("08:00","08:30"), "afternoon": ("13:00","13:30")},
         "teacher": {"morning": ("08:00","08:30"), "afternoon": ("15:00","15:30")}}

def session_for(role, now, times=TIMES):
    for name, (a, b) in times[role].items():
        if time.fromisoformat(a) <= now.time() <= time.fromisoformat(b + ":59"):
            return name

def working_days(start, end, holidays=(), weekdays=(0,1,2,3,4,5)):
    d, out = start, []
    while d <= end:
        if d.weekday() != 6 and d.weekday() in weekdays and d.isoformat() not in holidays:
            out.append(d.isoformat())
        d += timedelta(1)
    return out

def day_value(morning, afternoon):
    return (bool(morning) + bool(afternoon)) / 2

def percentage(values):
    return round(100 * sum(values) / len(values), 2) if values else 0.0
