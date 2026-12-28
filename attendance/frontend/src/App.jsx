import { useEffect, useRef, useState } from "react";
import "./App.css";

const PAGES = ["Dashboard", "Live scan", "Register student", "Register teacher", "Students", "Teachers", "Records and reports"];
const FILTERS = ["All", "Present", "Absent", "Half Day", "Full Day", "Morning Present", "Afternoon Present", "Morning Absent", "Afternoon Absent"];
const DAY_COLS = [["photo", "Photo"], ["id", "ID"], ["name", "Name"], ["role", "Category"], ["dept", "Department"], ["grp", "Class or designation"], ["date", "Date"], ["morning", "Morning (scan time)"], ["afternoon", "Afternoon (scan time)"], ["status", "Status"]];
const TOTAL_COLS = [["id", "ID"], ["name", "Name"], ["days", "Working days"], ["full", "Full"], ["half", "Half"], ["absent", "Absent"], ["percent", "Attendance %"]];
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

async function api(path, body) {
  let res, data;
  try {
    res = await fetch("/api/" + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
    data = await res.json();
  } catch {
    throw new Error("Cannot reach the Flask server. Check that it is running and the Vite proxy is set.");
  }
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function useCamera() {
  const video = useRef(null), stream = useRef(null), wanted = useRef(false);
  const [on, setOn] = useState(false);
  const stop = () => {
    wanted.current = false;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setOn(false);
  };
  const start = async () => {
    if (wanted.current) return false;
    wanted.current = true;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: 640 } });
      if (!wanted.current || !video.current) { s.getTracks().forEach((t) => t.stop()); return false; }
      stream.current = s;
      video.current.srcObject = s;
      await video.current.play();
      setOn(true);
      return true;
    } catch {
      stop();
      alert("Camera unavailable. Allow camera access in your browser.");
      return false;
    }
  };
  useEffect(() => stop, []);
  return { video, on, start, stop };
}

function snapshot(source, w, h) {
  const scale = Math.min(1, 800 / w);
  const c = document.createElement("canvas");
  c.width = w * scale;
  c.height = h * scale;
  c.getContext("2d").drawImage(source, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

function Photo({ id, size = 48, version = 0 }) {
  const [failed, setFailed] = useState("");
  const src = `/api/photo/${id}?v=${version}`;
  if (failed === src) return <span className="muted">No photo</span>;
  return <img src={src} alt={"Photo of " + id} width={size} onError={() => setFailed(src)} />;
}

function Table({ cols, rows, action }) {
  if (!rows.length) return <p className="panel muted">No records to show.</p>;
  return (
    <div className="panel scroll">
      <table>
        <thead><tr>{cols.map(([k, label]) => <th key={k}>{label}</th>)}{action && <th>Action</th>}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id + (r.date || "")}>
              {cols.map(([k]) => <td key={k}>{k === "photo" ? <Photo id={r.id} /> : r[k]}</td>)}
              {action && <td>{action(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Bars({ title, items }) {
  const max = Math.max(1, ...items.map((i) => i[1]));
  return (
    <div className="panel">
      <h3>{title}</h3>
      {items.map(([label, value]) => (
        <div className="bar" key={label}>
          <span>{label}</span>
          <div><i style={{ width: (value / max) * 100 + "%" }} /></div>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}

function Dashboard({ live }) {
  const [d, setD] = useState({ people: [], rows: [] });
  const [error, setError] = useState("");
  useEffect(() => {
    if (!live) return;
    const load = () => Promise.all([api("people"), api(`report?from=${today()}&to=${today()}`)])
      .then(([people, report]) => { setD({ people, rows: report.rows }); setError(""); })
      .catch((e) => setError(e.message));
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [live]);
  return (
    <>
      {error && <p className="notice" role="alert">{error}</p>}
      {[["Students", "student"], ["Teachers", "teacher"], ["Combined", ""]].map(([title, role]) => {
        const rows = d.rows.filter((r) => !role || r.role === role);
        const count = (test) => rows.filter(test).length;
        const percent = rows.length ? ((rows.reduce((s, r) => s + r.value, 0) / rows.length) * 100).toFixed(1) : "0.0";
        const stats = [["Registered", d.people.filter((p) => !role || p.role === role).length], ["Present", count((r) => r.value > 0)], ["Absent", count((r) => r.value === 0)], ["Attendance today", percent + "%"]];
        return (
          <section key={title}>
            <h2>{title}</h2>
            <div className="stats">{stats.map(([label, v]) => <div className="panel" key={label}><strong>{v}</strong>{label}</div>)}</div>
            <div className="two">
              <Bars title="Sessions today" items={[["Morning", count((r) => r.morning !== "Absent")], ["Afternoon", count((r) => r.afternoon !== "Absent")]]} />
              <Bars title="Daily result" items={[["Full day", count((r) => r.value === 1)], ["Half day", count((r) => r.value === 0.5)], ["Absent", count((r) => r.value === 0)]]} />
            </div>
          </section>
        );
      })}
      <p className="muted">Today’s results stay provisional until the afternoon window closes. Sundays and holidays have no records.</p>
      <h3>Today’s records</h3>
      <Table cols={DAY_COLS} rows={d.rows} />
    </>
  );
}

function Scanner({ live }) {
  const cam = useCamera();
  const [result, setResult] = useState(null);
  const run = useRef(0);
  useEffect(() => () => { run.current++; }, []);
  const stop = () => { run.current++; cam.stop(); setResult(null); };
  const start = async () => {
    if (!(await cam.start())) return;
    const me = ++run.current;
    if (!live) return setResult({ status: "Preview only: no recognition and no attendance." });
    setResult({ status: "IDENTIFYING" });
    while (me === run.current) {
      const v = cam.video.current;
      if (v?.videoWidth) {
        try {
          const data = await api("scan", { frame: snapshot(v, v.videoWidth, v.videoHeight) });
          if (me !== run.current) return;
          setResult(data);
        } catch (e) {
          if (me !== run.current) return;
          cam.stop();
          return setResult({ status: e.message });
        }
      }
      await new Promise((r) => setTimeout(r, 700));
    }
  };
  const p = result?.person, box = result?.box;
  return (
    <div className="scan">
      <div className="panel">
        <div className="camera">
          <video ref={cam.video} muted playsInline />
          {cam.on && box && <div className="box" style={{ left: box[0] * 100 + "%", top: box[1] * 100 + "%", width: box[2] * 100 + "%", height: box[3] * 100 + "%" }} />}
        </div>
        <div className="row">
          <button className="primary" onClick={start} disabled={cam.on}>Start scanner</button>
          <button onClick={stop} disabled={!cam.on}>Stop scanner</button>
        </div>
      </div>
      <div className="panel" aria-live="polite">
        <h2>{result?.status || "Scanner off"}</h2>
        {result?.hint && <h3>{result.hint}</h3>}
        {p && (
          <>
            <Photo id={p.id} size={140} />
            <h3>{p.name}</h3>
            <p>{p.id}, {p.role}<br />{p.dept} {p.grp}<br />{result.session && "Session: " + result.session}</p>
            <p>{result.recognized}</p>
          </>
        )}
      </div>
    </div>
  );
}

function Register({ role, live, person, onSaved }) {
  const empty = { id: "", name: "", dept: "", grp: "", contact: "", consent: false, replace: false };
  const initial = person ? { ...empty, id: person.id, name: person.name, dept: person.dept, grp: person.grp, contact: person.contact, replace: true } : empty;
  const [form, setForm] = useState(initial);
  const [photo, setPhoto] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const cam = useCamera();
  const fields = [["id", role === "student" ? "Student ID" : "Teacher ID"], ["name", "Full name"], ["dept", "Department"],
    ["grp", role === "student" ? "Course, year, section, class" : "Designation"], ["contact", "Contact information"]];
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const upload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { setPhoto(snapshot(img, img.width, img.height)); URL.revokeObjectURL(url); };
    img.onerror = () => { setMessage("That file is not a readable image."); URL.revokeObjectURL(url); };
    img.src = url;
  };
  const capture = () => {
    const v = cam.video.current;
    if (!v.videoWidth) return;
    setPhoto(snapshot(v, v.videoWidth, v.videoHeight));
    cam.stop();
  };
  const save = async (e) => {
    e.preventDefault();
    const element = e.currentTarget;
    if (!photo) return setMessage("Add a photo first.");
    setBusy(true);
    try {
      await api("register", { ...form, role, photo });
      setMessage("Saved " + form.name + ".");
      if (!person) { setForm(empty); element.reset(); }
      setPhoto("");
      onSaved?.();
    } catch (err) {
      setMessage(err.message);
    }
    setBusy(false);
  };
  return (
    <form className="panel form" onSubmit={save}>
      {fields.map(([k, label]) => (
        <label key={k}>{label}<input value={form[k]} readOnly={k === "id" && !!person} required={k === "id" || k === "name"} onChange={(e) => set(k, e.target.value)} /></label>
      ))}
      <label>Upload photo<input type="file" accept="image/jpeg,image/png" onChange={upload} /></label>
      <div className="camera wide" style={{ display: cam.on ? "block" : "none" }}><video ref={cam.video} muted playsInline /></div>
      <div className="row wide">
        <button type="button" onClick={cam.start} disabled={cam.on}>Open camera</button>
        <button type="button" onClick={capture} disabled={!cam.on}>Take photo</button>
        <button type="button" onClick={cam.stop} disabled={!cam.on}>Close camera</button>
      </div>
      {photo && <img className="wide" src={photo} alt="Selected face" width="200" />}
      <label className="check wide"><input type="checkbox" required checked={form.consent} onChange={(e) => set("consent", e.target.checked)} />Consent to store this face has been given</label>
      {!person && <label className="check wide"><input type="checkbox" checked={form.replace} onChange={(e) => set("replace", e.target.checked)} />Replace an existing record</label>}
      <button className="primary wide" disabled={!live || busy}>{person ? "Replace photo and save" : "Save " + role}</button>
      {!live && <p className="wide muted">Saving needs the Flask server.</p>}
      <p className="wide" role="status">{message}</p>
    </form>
  );
}

function Profile({ person, onBack }) {
  const [report, setReport] = useState({ rows: [], totals: [] });
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const from = Number(today().slice(0, 4)) - 2 + "-12-31";
    api("report?" + new URLSearchParams({ from, to: today(), q: person.id, role: person.role }))
      .then(setReport).catch((e) => setMessage(e.message));
  }, [person.id]);
  const act = async (path, question, done) => {
    if (!window.confirm(question)) return;
    try { await api(path, { id: person.id }); done(); } catch (e) { setMessage(e.message); }
  };
  const mine = (r) => r.id === person.id;
  return (
    <>
      <div className="row">
        <button onClick={onBack}>Back to list</button>
        <button onClick={() => act("delete-photo", "Delete this photo and face template? Scanning will stop recognising this person.", () => { setVersion(version + 1); setMessage("Photo deleted."); })}>Delete photo</button>
        <button onClick={() => act("delete", "Delete this person, their photo and all attendance?", onBack)}>Delete person</button>
      </div>
      <p role="status">{message}</p>
      <div className="panel"><Photo id={person.id} size={160} version={version} /><h2>{person.name}</h2><p>{person.id}, {person.role}<br />{person.dept} {person.grp}<br />{person.contact}</p></div>
      <Table cols={TOTAL_COLS} rows={report.totals.filter(mine)} />
      <h3>Attendance history</h3>
      <Table cols={DAY_COLS} rows={report.rows.filter(mine)} />
      <h3>Replace photo</h3>
      <Register role={person.role} person={person} live onSaved={() => setVersion((v) => v + 1)} />
    </>
  );
}

function People({ role, live }) {
  const [people, setPeople] = useState([]);
  const [selected, setSelected] = useState(null);
  const [q, setQ] = useState("");
  const [mark, setMark] = useState({ id: "", date: today(), session: "morning" });
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (live && !selected) api("people").then(setPeople).catch((e) => setMessage(e.message));
  }, [live, selected]);
  const manual = async () => {
    const id = mark.id.trim().toUpperCase();
    if (!people.some((p) => p.id === id && p.role === role)) return setMessage(`No ${role} has that ID.`);
    try { setMessage((await api("manual", { ...mark, id })).message); }
    catch (e) { setMessage(e.message); }
  };
  if (selected) return <Profile person={selected} onBack={() => setSelected(null)} />;
  const shown = people.filter((p) => p.role === role && [p.id, p.name, p.dept, p.grp].join(" ").toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="row"><input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Table cols={[["photo", "Photo"], ["id", "ID"], ["name", "Name"], ["dept", "Department"], ["grp", "Class or designation"]]}
        rows={shown} action={(p) => <button onClick={() => setSelected(p)}>Open profile</button>} />
      <h3>Supervised manual attendance</h3>
      <div className="row">
        <input placeholder="ID" value={mark.id} onChange={(e) => setMark({ ...mark, id: e.target.value })} />
        <input type="date" value={mark.date} max={today()} onChange={(e) => setMark({ ...mark, date: e.target.value })} />
        <select value={mark.session} onChange={(e) => setMark({ ...mark, session: e.target.value })}><option>morning</option><option>afternoon</option></select>
        <button className="primary" disabled={!live} onClick={manual}>Mark present</button>
      </div>
      <p role="status">{message}</p>
    </>
  );
}

function exportExcel(data) {
  const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const sheet = (name, cols, rows) => `<Worksheet ss:Name="${name}"><Table>${[cols.map((c) => c[1]), ...rows.map((r) => cols.map((c) => r[c[0]]))]
    .map((row) => `<Row>${row.map((v) => `<Cell><Data ss:Type="${typeof v === "number" ? "Number" : "String"}">${esc(v)}</Data></Cell>`).join("")}</Row>`).join("")}</Table></Worksheet>`;
  const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${sheet("Records", DAY_COLS.slice(1), data.rows)}${sheet("Totals", TOTAL_COLS, data.totals)}</Workbook>`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([xml], { type: "application/vnd.ms-excel" }));
  a.download = "attendance.xls";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Reports({ live }) {
  const [query, setQuery] = useState({ from: today(), to: today(), role: "", filter: "All", dept: "", grp: "", q: "" });
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const set = (k, v) => { setQuery({ ...query, [k]: v }); setData(null); };
  const load = async () => {
    setError("");
    try { setData(await api("report?" + new URLSearchParams(query))); }
    catch (e) { setError(e.message); }
  };
  return (
    <>
      <div className="panel row noprint">
        <label>From <input type="date" value={query.from} onChange={(e) => set("from", e.target.value)} /></label>
        <label>To <input type="date" value={query.to} onChange={(e) => set("to", e.target.value)} /></label>
        <select aria-label="Category" value={query.role} onChange={(e) => set("role", e.target.value)}><option value="">Combined</option><option value="student">Students</option><option value="teacher">Teachers</option></select>
        <select aria-label="Status" value={query.filter} onChange={(e) => set("filter", e.target.value)}>{FILTERS.map((f) => <option key={f}>{f}</option>)}</select>
        {[["dept", "Department"], ["grp", "Class or designation"], ["q", "ID or name"]].map(([k, label]) => <input key={k} placeholder={label} value={query[k]} onChange={(e) => set(k, e.target.value)} />)}
        <button className="primary" disabled={!live} onClick={load}>Show report</button>
        <button disabled={!data} onClick={() => window.print()}>Save as PDF</button>
        <button disabled={!data} onClick={() => exportExcel(data)}>Export Excel</button>
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      {data && (
        <>
          <p>Attendance from {query.from} to {query.to}. Status filter: {query.filter}.</p>
          <h3>Totals for the date range</h3>
          <Table cols={TOTAL_COLS} rows={data.totals} />
          <h3>Daily records</h3>
          <Table cols={DAY_COLS} rows={data.rows} />
        </>
      )}
    </>
  );
}

export default function App() {
  const [page, setPage] = useState("Dashboard");
  const [dark, setDark] = useState(false);
  const [mode, setMode] = useState("out");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const live = mode === "live";
  const login = async (e) => {
    e.preventDefault();
    try { await api("login", { password }); setPassword(""); setError(""); setMode("live"); }
    catch (err) { setError(err.message); }
  };
  const logout = async () => {
    if (live) {
      try { await api("logout", {}); } catch (e) { return alert(e.message); }
    }
    setMode("out");
    setPage("Dashboard");
  };
  const screens = {
    Dashboard: <Dashboard live={live} />,
    "Live scan": <Scanner live={live} />,
    "Register student": <Register key="student" role="student" live={live} />,
    "Register teacher": <Register key="teacher" role="teacher" live={live} />,
    Students: <People key="students" role="student" live={live} />,
    Teachers: <People key="teachers" role="teacher" live={live} />,
    "Records and reports": <Reports live={live} />,
  };
  if (mode === "out") {
    return (
      <div className={dark ? "app dark login" : "app login"}>
        <form className="panel" onSubmit={login}>
          <h1>Smart Attendance</h1>
          <label>Admin password<input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <button className="primary">Sign in</button>
          <button type="button" onClick={() => setMode("preview")}>Preview without server</button>
          {error && <p role="alert">{error}</p>}
        </form>
      </div>
    );
  }
  return (
    <div className={dark ? "app dark" : "app"}>
      <aside>
        <h2>Smart Attendance</h2>
        <nav aria-label="Main">
          {PAGES.map((p) => <button key={p} className={p === page ? "active" : ""} onClick={() => setPage(p)}>{p}</button>)}
          <button onClick={logout}>{live ? "Sign out" : "Leave preview"}</button>
        </nav>
      </aside>
      <main>
        <header>
          <div>
            <h1>{page}</h1>
            <p className="muted">Students 8:00 and 1:00, teachers 8:00 and 3:00. Each window lasts 30 minutes (IST).</p>
          </div>
          <button onClick={() => setDark(!dark)}>{dark ? "Light mode" : "Dark mode"}</button>
        </header>
        {!live && <p className="notice"><b>Preview mode.</b> No server is connected, so there are no registered people, photos, recognition or attendance.</p>}
        {screens[page]}
      </main>
    </div>
  );
}
