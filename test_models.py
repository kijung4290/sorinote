"""모델 다운로드와 삭제 시험. 임시 보관함과 로컬 서버만 사용하며 외부에 연결하지 않는다."""
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import shutil
import tempfile
import threading
import time
import unittest
from unittest.mock import MagicMock, patch

from desktop_engine import QApplication, DesktopEngine
import engine
import speech_models
from scripts import models as build_models

BODY = bytes(range(256)) * 4096
FILES = {"config.json": b"{}", "model.bin": BODY}


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self):
        super().__init__(("127.0.0.1", 0), Handler)
        self.requests = []
        self.cut = 0            # 이 횟수만큼 중간에 연결을 끊는다.
        self.status = 0         # 지정하면 항상 이 오류로 응답한다.
        self.ranges = True
        self.corrupt = 0        # 이 횟수만큼 손상된 내용을 보낸다.
        self.gate = None        # 절반을 보낸 뒤 기다린다.


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        server = self.server
        name = self.path.rsplit("/", 1)[1]
        asked = self.headers.get("Range")
        server.requests.append((self.path, asked))
        if server.status:
            self.send_error(server.status)
            return
        body = FILES[name]
        start = int(re.search(r"\d+", asked)[0]) if asked and server.ranges else 0
        data = body[start:]
        if name == "model.bin" and server.corrupt:
            server.corrupt -= 1
            data = bytes(len(data))
        self.send_response(206 if start else 200)
        if start:
            self.send_header("Content-Range", f"bytes {start}-{len(body)-1}/{len(body)}")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            if name == "model.bin" and (server.cut or server.gate):
                self.wfile.write(data[:len(data)//2])
                self.wfile.flush()
                if server.gate:
                    server.gate.wait(20)
                if server.cut:
                    server.cut -= 1
                    return
                data = data[len(data)//2:]
            self.wfile.write(data)
        except OSError:
            pass


class ModelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir="tmp")
        self.root = Path(self.temp.name)
        self.server = Server()
        threading.Thread(target=self.server.serve_forever, kwargs=dict(poll_interval=.02), daemon=True).start()
        entry = dict(name="시험", repo="demo/model", former="old/model", revision="abc",
                     files={name: (len(data), hashlib.sha256(data).hexdigest()) for name, data in FILES.items()})
        self.patches = [
            patch.dict(speech_models.CATALOG, {"demo": entry}),
            patch.object(speech_models, "HOST", f"http://127.0.0.1:{self.server.server_port}"),
            patch.object(speech_models, "CACHE", self.root/"cache"),
            patch.object(speech_models, "RETRY_WAIT", .01),
            patch.object(speech_models, "RESERVE", 0),
        ]
        for p in self.patches:
            p.start()
        self.events = []
        self.open_service()

    def open_service(self):
        self.service = DesktopEngine(self.root, self.events.append)
        self.service.audio = MagicMock()
        self.store = self.service.store

    def close_service(self):
        self.service.shutdown()
        self.service.deleteLater()

    def tearDown(self):
        if self.server.gate:
            self.server.gate.set()
        self.close_service()
        self.server.shutdown()
        self.server.server_close()
        for p in reversed(self.patches):
            p.stop()
        self.temp.cleanup()

    def call(self, method, **data):
        return self.service.dispatch(method, data)

    def wait(self, check):
        until = time.monotonic() + 15
        while not check():
            self.app.processEvents()
            time.sleep(.005)
            self.assertLess(time.monotonic(), until)

    def download(self):
        self.call("modelDownload", model="demo")
        self.wait(lambda: self.service.download is None)
        return [e for e in self.events if e["type"] == "modelProgress"][-1]

    def state(self, model="demo"):
        return next(m for m in self.call("models") if m["id"] == model)

    def put(self, folder):
        folder.mkdir(parents=True)
        for name, data in FILES.items():
            (folder/name).write_bytes(data)

    def test_download_select_and_delete(self):
        self.assertFalse(self.state()["installed"])
        with self.assertRaisesRegex(ValueError, "내려받으세요"):
            self.call("settings", model="demo", lang="ko")
        last = self.download()
        self.assertEqual((last["state"], last["received"]), ("done", last["total"]))
        self.assertEqual(self.server.requests[0][0], "/demo/model/resolve/abc/config.json")
        self.assertEqual((self.store/"demo"/"model.bin").read_bytes(), BODY)
        self.assertFalse(speech_models.part_dir("demo", self.store).exists())
        state = self.state()
        self.assertEqual((state["installed"], state["source"], state["deletable"]), (True, "downloaded", True))
        self.assertNotIn(str(self.root), str(state))
        with self.assertRaisesRegex(ValueError, "이미"):
            self.call("modelDownload", model="demo")
        self.call("settings", model="demo", lang="en")
        self.assertEqual(engine.model_dir("demo", self.store), self.store/"demo")
        self.call("modelDelete", model="demo")
        self.assertFalse((self.store/"demo").exists())
        # 선택한 모델을 지우면 언어는 유지하고 내장 모델로 돌아간다.
        self.assertEqual(self.service.selected(), dict(model="small", lang="en"))
        self.assertEqual((self.events[-1]["type"], self.events[-1]["model"]), ("models", "small"))
        with self.assertRaises(ValueError):
            self.call("modelDelete", model="demo")

    def test_broken_connection_resumes(self):
        self.server.cut = 4
        self.assertEqual(self.download()["state"], "done")
        ranges = [r for path, r in self.server.requests if path.endswith("model.bin")]
        self.assertEqual(len(ranges), 5)
        self.assertEqual(ranges[:2], [None, f"bytes={len(BODY)//2}-"])
        self.assertEqual((self.store/"demo"/"model.bin").read_bytes(), BODY)

    def test_server_without_ranges(self):
        part = speech_models.part_dir("demo", self.store)
        part.mkdir(parents=True)
        (part/"model.bin").write_bytes(BODY[:5000])
        self.server.ranges = False
        self.assertEqual(self.download()["state"], "done")
        self.assertEqual((self.store/"demo"/"model.bin").read_bytes(), BODY)

    def test_corrupt_file(self):
        self.server.corrupt = 1
        self.assertEqual(self.download()["state"], "done")
        self.call("modelDelete", model="demo")
        self.server.corrupt = 9
        last = self.download()
        self.assertEqual(last["state"], "error")
        self.assertIn("원본과 다릅니다", last["message"])
        self.assertFalse(self.state()["installed"])

    def test_corrupt_partial_is_replaced(self):
        part = speech_models.part_dir("demo", self.store)
        part.mkdir(parents=True)
        (part/"model.bin").write_bytes(bytes(5000))
        (part/"config.json").write_bytes(b"too long")
        self.assertEqual(self.download()["state"], "done")
        self.assertEqual((self.store/"demo"/"model.bin").read_bytes(), BODY)

    def test_server_errors(self):
        self.server.status = 404
        self.assertIn("404", self.download()["message"])
        self.assertEqual(len(self.server.requests), 1)
        self.server.status = 503
        self.assertIn("연결", self.download()["message"])
        self.assertEqual(len(self.server.requests), 1 + speech_models.RETRIES)

    def test_no_space(self):
        with patch.object(speech_models.shutil, "disk_usage", return_value=MagicMock(free=10)):
            self.assertIn("저장 공간", self.download()["message"])
        self.assertEqual(self.server.requests, [])

    def begin(self):
        self.server.gate = threading.Event()
        self.call("modelDownload", model="demo")
        self.wait(lambda: speech_models.partial_bytes("demo", self.store) > len(BODY)//4)

    def test_cancel_removes_partial(self):
        self.begin()
        self.assertTrue(self.state()["downloading"])
        with self.assertRaisesRegex(ValueError, "다른 모델"):
            self.call("modelDownload", model="demo")
        with self.assertRaisesRegex(ValueError, "취소"):
            self.call("modelDelete", model="demo")
        self.call("modelDownloadCancel")
        self.server.gate.set()
        self.wait(lambda: self.service.download is None)
        self.assertIn("cancelled", [e.get("state") for e in self.events])
        self.assertEqual((self.state()["partial"], self.state()["installed"]), (0, False))

    def test_closing_app_keeps_partial_and_resumes(self):
        self.begin()
        self.service.download.stop.set()
        self.server.gate.set()
        self.server.gate = None
        self.close_service()
        saved = speech_models.partial_bytes("demo", self.store)
        self.assertGreater(saved, 0)
        self.open_service()
        self.assertEqual(self.state()["partial"], saved)
        self.assertTrue(self.state()["deletable"])
        self.assertEqual(self.download()["state"], "done")

    def test_model_in_use_is_kept(self):
        self.put(self.store/"demo")
        key = self.service.lib.create("대기", "demo", "ko")
        self.service.pending.append((key, None))
        with self.assertRaisesRegex(ValueError, "사용 중"):
            self.call("modelDelete", model="demo")
        self.service.pending.clear()
        self.service.active = key
        with self.assertRaisesRegex(ValueError, "사용 중"):
            self.call("modelDelete", model="demo")
        self.service.active = None
        with patch.object(engine.Recognizer, "size", "demo"), patch.object(engine.Recognizer, "cached", object()):
            self.call("modelDelete", model="demo")
            self.assertIsNone(engine.Recognizer.cached)
            self.assertIsNone(engine.Recognizer.size)

    def test_locate_cache_and_incomplete_folder(self):
        self.put(self.store/"demo")
        (self.store/"demo"/"model.bin").write_bytes(b"short")
        self.assertFalse(self.state()["installed"])
        self.put(self.root/"cache"/"models--old--model"/"snapshots"/"abc")
        state = self.state()
        self.assertEqual((state["source"], state["deletable"]), ("cache", False))
        shutil.rmtree(self.store/"demo")
        with self.assertRaises(ValueError):
            self.call("modelDelete", model="demo")
        self.assertTrue(self.state()["installed"])

    def test_rejects_unknown_and_builtin(self):
        for model in ("../", "..", "", "demo.part"):
            for method in ("modelDownload", "modelDelete"):
                with self.subTest(model=model, method=method), self.assertRaises(ValueError):
                    self.call(method, model=model)
        for model in ("base", "small"):
            self.assertEqual((self.state(model)["source"], self.state(model)["deletable"]), ("builtin", False))
            with self.assertRaises(ValueError):
                self.call("modelDelete", model=model)

    def test_init_with_missing_or_broken_setting(self):
        self.service.settings.setValue("model", "demo")
        self.service.settings.setValue("lang", "ja")
        with patch.object(self.service, "scan", return_value=[]):
            data = self.call("init")
        self.assertEqual((data["model"], data["lang"]), ("small", "ja"))
        self.assertEqual({m["id"] for m in data["models"]}, set(speech_models.CATALOG))
        self.service.settings.setValue("model", ["a", "b"])
        self.service.settings.setValue("lang", ["a", "b"])
        self.assertEqual(self.service.selected(), dict(model="small", lang="ko"))

    def test_catalog(self):
        for model, entry in speech_models.CATALOG.items():
            if model == "demo":
                continue
            names = set(entry["files"])
            self.assertTrue({"config.json", "tokenizer.json", "model.bin"} < names, model)
            self.assertEqual(len({"vocabulary.txt", "vocabulary.json"} & names), 1, model)
            self.assertRegex(entry["revision"], r"^[0-9a-f]{40}$")
            for size, digest in entry["files"].values():
                self.assertGreater(size, 0)
                self.assertRegex(digest, r"^[0-9a-f]{64}$")

    def test_builtin_hashes_match_build_script(self):
        for model, revision in build_models.REVISIONS.items():
            entry = speech_models.CATALOG[model]
            self.assertEqual(entry["revision"], revision)
            for name, (_, digest) in entry["files"].items():
                self.assertEqual(digest, build_models.HASHES[f"{model}/{name}"].lower())


if __name__ == "__main__":
    unittest.main()
