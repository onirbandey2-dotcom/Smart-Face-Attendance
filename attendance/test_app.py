# Face engine is STUBBED: this tests server logic, not real recognition.
import os, shutil, sys, tempfile, unittest
from datetime import datetime
import cv2, numpy as np
src=os.path.dirname(os.path.abspath(__file__)); tmp=tempfile.mkdtemp()
for f in ("app.py","rules.py","schema.sql","config.json"): shutil.copy(os.path.join(src,f),tmp)
os.chdir(tmp); sys.path.insert(0,tmp); os.environ["ADMIN_PASSWORD"]="test-password-123"
cv2.FaceDetectorYN.create=cv2.FaceRecognizerSF.create=lambda *a:None
import app

VEC={k:np.eye(3,dtype=np.float32)[i:i+1] for i,k in enumerate(("student","teacher","stranger"))}
now=[None]; who=["student"]; nose=[50]
class Clock(datetime):
    @classmethod
    def now(cls,tz=None): return now[0]
class Recog:
    def match(self,a,b,kind): return float(a.flatten()@b.flatten())
def faces(_):
    return np.zeros((100,100,3),np.uint8), np.array([[10,10,50,50,40,40,60,40,nose[0],50,0,0,0,0,1]],np.float32)
app.datetime=Clock; app.recog=Recog(); app.faces=faces; app.embed=lambda i,f:VEC[who[0]]
H="http://127.0.0.1"
def at(h,m): now[0]=Clock(2026,12,28,h,m,tzinfo=app.IST)

class T(unittest.TestCase):
    def post(self,u,**j): return self.c.post("/api/"+u,json=j,base_url=H)
    def report(self,q=""): return self.c.get("/api/report?"+q,base_url=H).get_json()
    def setUp(self):
        with app.db() as c: c.execute("DELETE FROM people")
        app.state.clear(); app.cooldown.clear(); at(8,5)
        self.c=app.app.test_client(); self.post("login",password="test-password-123")
        for role,pid in (("student","S001"),("teacher","T001")):
            who[0]=role
            r=self.post("register",id=pid,role=role,name=role,dept="CS",grp=role+"-group",consent=True,photo="x")
            self.assertEqual(r.status_code,200)
    def scan(self,person):
        who[0]=person; app.state.clear(); app.cooldown.clear(); nose[0]=50
        first=self.post("scan",frame="x").get_json()
        if first["status"]!="IDENTIFYING": return first
        nose[0]=50+6*app.state["turn"]
        return self.post("scan",frame="x").get_json()
    def check_role(self,role,pid,hour):
        self.assertTrue(os.path.isfile(f"photos/{role}s/{pid}/face.jpg"))
        d=self.scan(role)
        self.assertEqual((d["person"]["id"],d["person"]["role"],d["session"]),(pid,role,"morning"))
        self.assertEqual(self.report("role="+role)["rows"][0]["status"],"Half Day")
        self.assertEqual(self.scan(role)["status"],"ALREADY MARKED")
        at(hour,10); self.assertEqual(self.scan(role)["session"],"afternoon")
        rows=self.report("role="+role)["rows"]
        self.assertEqual((len(rows),rows[0]["status"]),(1,"Full Day"))
    def test_student(self): self.check_role("student","S001",13)
    def test_teacher(self): self.check_role("teacher","T001",15)
    def test_wrong_window(self):
        at(15,10); self.assertEqual(self.scan("student")["status"],"OUTSIDE ATTENDANCE WINDOW")
        self.assertEqual(self.report()["rows"][0]["status"],"Absent")
    def test_unknown(self): self.assertEqual(self.scan("stranger")["status"],"UNKNOWN PERSON")
    def test_filters(self):
        self.assertEqual([r["id"] for r in self.report("grp=teacher&dept=cs")["rows"]],["T001"])
        self.assertEqual(len(self.report("filter=Absent")["rows"]),2)
    def test_delete_and_replace_photo(self):
        for role,pid in (("student","S001"),("teacher","T001")):
            self.post("delete-photo",id=pid)
            self.assertFalse(os.path.exists(f"photos/{role}s/{pid}"))
            self.assertEqual(self.scan(role)["status"],"UNKNOWN PERSON")
            who[0]=role
            self.post("register",id=pid,role=role,name=role,consent=True,replace=True,photo="x")
            self.assertEqual(self.scan(role)["person"]["id"],pid)
unittest.main()
