import sqlite3, unittest
from datetime import date, datetime
from rules import *

class T(unittest.TestCase):
    def test_sessions(self):
        at=lambda h,m: datetime(2026,12,28,h,m,tzinfo=IST)
        self.assertEqual(session_for("student",at(8,0)),"morning")
        self.assertEqual(session_for("student",at(13,30)),"afternoon")
        self.assertIsNone(session_for("student",at(15,0)))
        self.assertEqual(session_for("teacher",at(15,0)),"afternoon")
        self.assertIsNone(session_for("teacher",at(8,31)))
    def test_days(self):
        self.assertEqual([day_value(1,1),day_value(1,0),day_value(0,1),day_value(0,0)],[1,.5,.5,0])
    def test_percentage(self):
        self.assertEqual(percentage([1,.5,0]),50.0); self.assertEqual(percentage([]),0)
    def test_sunday_and_holiday(self):
        self.assertEqual(working_days(date(2027,1,24),date(2027,1,26),["2027-01-26"]),["2027-01-25"])
    def test_duplicate_blocked(self):
        c=sqlite3.connect(":memory:"); c.executescript(open("schema.sql").read())
        for _ in range(2): c.execute("INSERT OR IGNORE INTO attendance VALUES('S1','d','morning','t','face')")
        self.assertEqual(c.execute("SELECT count(*) FROM attendance").fetchone()[0],1)
unittest.main()
