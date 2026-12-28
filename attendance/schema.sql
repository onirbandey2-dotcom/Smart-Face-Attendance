CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY, role TEXT, name TEXT, dept TEXT, grp TEXT, contact TEXT, template BLOB, joined TEXT);
CREATE TABLE IF NOT EXISTS attendance(pid TEXT REFERENCES people(id) ON DELETE CASCADE, day TEXT, session TEXT, at TEXT, method TEXT, UNIQUE(pid,day,session));
