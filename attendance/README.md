# Attendance register (core version)
1. Python 3.11 or 3.12. In this folder: `python -m venv .venv`, then `.venv\Scripts\activate`
2. `pip install -r requirements.txt`
3. From github.com/opencv/opencv_zoo download (use "Download raw file") into `models/`:
   `face_detection_yunet_2023mar.onnx` and `face_recognition_sface_2021dec.onnx`
4. PowerShell: `$env:ADMIN_PASSWORD="a-long-password"` then `python app.py`
5. Open http://127.0.0.1:5000

Holidays, timings, working days (0 = Monday) and match threshold: edit `config.json`, then restart.

Limits: the head-turn check is basic and a video replay can pass it, so keep a supervisor present.
Face templates and photos are not encrypted: turn on disk encryption. Delete people when retention ends.
