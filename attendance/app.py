import csv, io, json, os, random, re, secrets, shutil, sqlite3, time
from datetime import date, datetime
import cv2, numpy as np
from flask import Flask, request, session, jsonify, send_from_directory, Response
from werkzeug.security import check_password_hash, generate_password_hash
from rules import *

PASSWORD = os.environ.get("ADMIN_PASSWORD", "")
if len(PASSWORD) < 10: raise SystemExit("Set ADMIN_PASSWORD (10+ characters) first.")
HASH = generate_password_hash(PASSWORD)
CFG = json.load(open("config.json"))
app = Flask(__name__, static_folder="static")
app.config.update(SECRET_KEY=secrets.token_hex(32), SESSION_COOKIE_SAMESITE="Strict",
                  MAX_CONTENT_LENGTH=6_000_000)
detector = cv2.FaceDetectorYN.create("models/face_detection_yunet_2023mar.onnx", "", (320,320), 0.9)
recog = cv2.FaceRecognizerSF.create("models/face_recognition_sface_2021dec.onnx", "")
state, cooldown, fails = {}, {}, []

def db():
    c = sqlite3.connect("attendance.db"); c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON"); return c
with db() as c:
    c.executescript(open("schema.sql").read())

@app.before_request
def guard():
    if request.host.split(":")[0] not in ("127.0.0.1","localhost"): return "Forbidden", 403
    if request.method == "POST" and not request.is_json: return "JSON only", 415
    if request.path.startswith("/api/") and request.path != "/api/login" and not session.get("admin"):
        return jsonify(error="Please sign in."), 401

def faces(data_url):
    raw = np.frombuffer(__import__("base64").b64decode(data_url.split(",",1)[1]), np.uint8)
    img = cv2.imdecode(raw, cv2.IMREAD_COLOR)
    if img is None: raise ValueError("Unreadable image")
    if img.shape[1] > 800: img = cv2.resize(img, None, fx=800/img.shape[1], fy=800/img.shape[1])
    detector.setInputSize((img.shape[1], img.shape[0]))
    found = detector.detect(img)[1]
    return img, [] if found is None else found

def embed(img, face):
    return recog.feature(recog.alignCrop(img, face)).astype(np.float32)

@app.get("/")
def home(): return send_from_directory("static", "index.html")

@app.post("/api/login")
def login():
    now = time.time(); fails[:] = [t for t in fails if now-t < 300]
    if len(fails) >= 5: return jsonify(error="Too many attempts. Wait 5 minutes."), 429
    if not check_password_hash(HASH, request.json.get("password","")):
        fails.append(now); return jsonify(error="Wrong password."), 401
    session["admin"] = True; return jsonify(ok=True)

@app.post("/api/logout")
def logout():
    session.clear(); state.clear(); return jsonify(ok=True)

@app.post("/api/register")
def register():
    d = request.json; pid = d.get("id","").strip().upper()
    if not re.fullmatch(r"[A-Z0-9_-]{2,20}", pid): return jsonify(error="ID: 2-20 letters or numbers."), 400
    if d.get("role") not in TIMES or not d.get("name","").strip(): return jsonify(error="Role and name are required."), 400
    if d.get("consent") is not True: return jsonify(error="Consent is required."), 400
    img, f = faces(d["photo"])
    if len(f) != 1: return jsonify(error="The photo must show exactly one face."), 400
    with db() as c:
        old = c.execute("SELECT role FROM people WHERE id=?", (pid,)).fetchone()
        if old and (not d.get("replace") or old["role"] != d["role"]):
            return jsonify(error="ID exists. Tick Replace and keep the same role."), 409
        c.execute("""INSERT INTO people VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,dept=excluded.dept,grp=excluded.grp,contact=excluded.contact,template=excluded.template""",
          (pid, d["role"], d["name"].strip(), d.get("dept",""), d.get("grp",""), d.get("contact",""),
           embed(img,f[0]).tobytes(), datetime.now(IST).date().isoformat()))
    folder = f"photos/{d['role']}s/{pid}"; os.makedirs(folder, exist_ok=True)
    cv2.imwrite(folder+"/face.jpg", img)
    return jsonify(ok=True)

@app.get("/api/people")
def people():
    with db() as c:
        return jsonify([dict(r) for r in c.execute("SELECT id,role,name,dept,grp,contact,template IS NOT NULL AS has_photo FROM people ORDER BY id")])

@app.get("/api/photo/<pid>")
def photo(pid):
    with db() as c: p = c.execute("SELECT role,id FROM people WHERE id=?", (pid,)).fetchone()
    if not p: return "", 404
    return send_from_directory(f"photos/{p['role']}s/{p['id']}", "face.jpg")

@app.post("/api/delete-photo")
def delete_photo():
    with db() as c:
        p = c.execute("SELECT role,id FROM people WHERE id=?", (request.json.get("id"),)).fetchone()
        if not p: return jsonify(error="Unknown ID."), 404
        c.execute("UPDATE people SET template=NULL WHERE id=?", (p["id"],))
        shutil.rmtree(f"photos/{p['role']}s/{p['id']}", ignore_errors=True)
    state.clear()
    return jsonify(ok=True)

@app.post("/api/delete")
def delete():
    with db() as c:
        p = c.execute("SELECT role,id FROM people WHERE id=?", (request.json["id"],)).fetchone()
        if p:
            c.execute("DELETE FROM people WHERE id=?", (p["id"],))
            shutil.rmtree(f"photos/{p['role']}s/{p['id']}", ignore_errors=True)
    return jsonify(ok=True)

def off_day(d):
    return not working_days(d, d, CFG["holidays"], CFG["working_weekdays"])

def mark(c, pid, day, sess, when, method):
    return c.execute("INSERT OR IGNORE INTO attendance VALUES(?,?,?,?,?)", (pid,day,sess,when,method)).rowcount

@app.post("/api/scan")
def scan():
    img, f = faces(request.json["frame"])
    if len(f) != 1:
        state.clear()
        return jsonify(status="NO FACE DETECTED" if len(f)==0 else "ONE PERSON AT A TIME")
    face = f[0]; box = [float(face[0]/img.shape[1]), float(face[1]/img.shape[0]),
                        float(face[2]/img.shape[1]), float(face[3]/img.shape[0])]
    probe = embed(img, face)
    with db() as c:
        rows = c.execute("SELECT * FROM people WHERE template IS NOT NULL").fetchall()
        scores = sorted(((recog.match(probe, np.frombuffer(r["template"],np.float32).reshape(1,-1),
                  cv2.FaceRecognizerSF_FR_COSINE), r["id"], r) for r in rows), reverse=True)
        if not scores or scores[0][0] < CFG["match_threshold"] or (
                len(scores)>1 and scores[0][0]-scores[1][0] < 0.05):
            state.clear(); return jsonify(status="UNKNOWN PERSON", box=box)
        p = scores[0][2]; now = datetime.now(IST)
        info = dict(box=box, person={k:p[k] for k in ("id","name","role","dept","grp")})
        sess = session_for(p["role"], now, CFG["times"])
        if off_day(now.date()) or not sess: return jsonify(status="OUTSIDE ATTENDANCE WINDOW", **info)
        info["session"] = sess; day = now.date().isoformat()
        if c.execute("SELECT 1 FROM attendance WHERE pid=? AND day=? AND session=?", (p["id"],day,sess)).fetchone():
            return jsonify(status="ALREADY MARKED", **info)
        if time.time() < cooldown.get(p["id"],0): return jsonify(status="IDENTIFYING", **info)
        re_x, le_x, nose = face[4], face[6], face[8]
        yaw = float((nose-(re_x+le_x)/2)/max(le_x-re_x,1))
        if state.get("pid") != p["id"] or time.time()-state.get("t",0) > 8:
            if state.get("t") and state.get("pid") == p["id"]:
                state.clear(); cooldown[p["id"]] = time.time()+5
                return jsonify(status="LIVENESS VERIFICATION FAILED", **info)
            if abs(yaw) < 0.08:
                state.update(pid=p["id"], t=time.time(), turn=random.choice([1,-1]))
            else: return jsonify(status="FACE DETECTED", hint="Look straight at the camera", **info)
        if yaw*state["turn"] < 0.18:
            return jsonify(status="IDENTIFYING", hint="Turn your head to your "+("LEFT" if state["turn"]==1 else "RIGHT"), **info)
        state.clear(); cooldown[p["id"]] = time.time()+10
        mark(c, p["id"], day, sess, now.strftime("%H:%M:%S"), "face")
        return jsonify(status="ATTENDANCE MARKED SUCCESSFULLY", recognized=p["role"].upper()+" RECOGNIZED", **info)

@app.post("/api/manual")
def manual():
    d = request.json; day = date.fromisoformat(d["date"])
    if day > datetime.now(IST).date() or off_day(day) or d["session"] not in ("morning","afternoon"):
        return jsonify(error="Choose a past or current working day."), 400
    with db() as c:
        if not c.execute("SELECT 1 FROM people WHERE id=?", (d["id"],)).fetchone(): return jsonify(error="Unknown ID."), 404
        n = mark(c, d["id"], day.isoformat(), d["session"], datetime.now(IST).strftime("%H:%M:%S"), "manual")
    return jsonify(message="Marked." if n else "Already marked.")

def report_rows(a):
    today = datetime.now(IST).date()
    start = date.fromisoformat(a.get("from") or today.isoformat())
    end = min(date.fromisoformat(a.get("to") or today.isoformat()), today)
    if (end-start).days > 800: raise ValueError("Range too long")
    out = []
    with db() as c:
        marks = {(r["pid"],r["day"],r["session"]):r["at"] for r in c.execute("SELECT * FROM attendance")}
        for p in c.execute("SELECT * FROM people ORDER BY id"):
            if a.get("role") and p["role"] != a["role"]: continue
            if any(a.get(k,"").lower() not in p[k].lower() for k in ("dept","grp")): continue
            q = a.get("q","").lower()
            if q and q not in f"{p['id']} {p['name']} {p['dept']} {p['grp']}".lower(): continue
            for day in working_days(max(start,date.fromisoformat(p["joined"])), end, CFG["holidays"], CFG["working_weekdays"]):
                m, n = marks.get((p["id"],day,"morning")), marks.get((p["id"],day,"afternoon"))
                v = day_value(m,n)
                out.append(dict(id=p["id"],role=p["role"],dept=p["dept"],grp=p["grp"],name=p["name"],date=day,morning=m or "Absent",afternoon=n or "Absent",
                                status={1:"Full Day",.5:"Half Day",0:"Absent"}[v],value=v))
    f = a.get("filter","")
    tests = {"Present":lambda r:r["value"]>0, "Absent":lambda r:r["value"]==0,
             "Half Day":lambda r:r["value"]==.5, "Full Day":lambda r:r["value"]==1}
    for s in ("morning","afternoon"):
        tests[s.title()+" Present"] = lambda r,s=s:r[s]!="Absent"
        tests[s.title()+" Absent"] = lambda r,s=s:r[s]=="Absent"
    summary = {}
    for r in out: summary.setdefault((r["id"],r["name"]),[]).append(r["value"])
    totals = [dict(id=i,name=n,days=len(v),full=v.count(1),half=v.count(.5),absent=v.count(0),percent=percentage(v))
              for (i,n),v in summary.items()]
    return [r for r in out if f not in tests or tests[f](r)], totals

@app.get("/api/report")
def report():
    rows, totals = report_rows(request.args); return jsonify(rows=rows, totals=totals)

@app.get("/api/report.csv")
def report_csv():
    b = io.StringIO(); w = csv.writer(b)
    keys = ["id","name","role","dept","grp","date","morning","afternoon","status"]; w.writerow(keys)
    for r in report_rows(request.args)[0]:
        w.writerow([("'"+r[k]) if r[k][:1] in "=+-@" else r[k] for k in keys])
    return Response(b.getvalue(), mimetype="text/csv", headers={"Content-Disposition":"attachment; filename=attendance.csv"})

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False, threaded=False)
