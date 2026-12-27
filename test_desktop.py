"""Electron에서 사용하는 명령과 기존 노트 호환성을 임시 보관함에서 검증한다."""
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from desktop_engine import QApplication, DesktopEngine
from notes import Library
from test_sori import FakeStream
import engine


class DesktopTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])

    def setUp(self):
        self.folder = tempfile.TemporaryDirectory(dir="tmp")
        root = Path(self.folder.name)
        old = Library(root)
        self.key = old.create("기존 노트", "small", "ko", "done")
        old.replace(self.key, [(0, 1, "가상의 전사문")])
        old.db.close()
        self.events = []
        self.service = DesktopEngine(root, self.events.append)

    def tearDown(self):
        self.service.shutdown()
        self.service.deleteLater()
        self.folder.cleanup()

    def request(self, method, **data):
        return self.service.dispatch(method, data)

    def wait(self, check):
        deadline = time.monotonic() + 60
        while not check():
            self.app.processEvents()
            time.sleep(.01)
            self.assertLess(time.monotonic(), deadline)

    def test_existing_note(self):
        self.assertEqual(self.request("get", id=self.key)["lines"][0]["body"], "가상의 전사문")
        self.request("save", id=self.key, title="시험 기록", memo="검토 중")
        self.request("edit", id=self.key, start=0, speaker="진행", body="새 문장")
        self.assertEqual(self.request("copy", id=self.key), "진행 새 문장")
        for query in ("시험", "검토", "진행", "새 문장"):
            self.assertEqual(self.request("list", query=query)[0]["id"], self.key)
        with self.assertRaises(ValueError):
            self.request("settings", model="../", lang="ko")
        with self.assertRaises(ValueError):
            self.request("export", id=self.key, kind="txt", target=self.service.lib.root/"notes.db")

    def test_queue(self):
        bad = self.service.lib.root/"깨진 파일.wav"
        bad.write_bytes(b"invalid")
        key = self.request("enqueue", paths=[str(bad)]*2, model="small", lang="ko")
        with self.assertRaises(ValueError):
            self.request("quit")
        with self.assertRaises(ValueError):
            self.request("delete", id=key)
        self.wait(lambda: self.service.active is None)
        self.assertEqual([n["state"] for n in self.request("list")], ["error", "error", "done"])

    @unittest.skipUnless(Path("tmp/sample.wav").exists(), "한국어 합성 음성 예제 필요")
    def test_capture_and_play(self):
        svc = self.service
        self.request("init")
        svc.devices = {1: dict(index=1, maxInputChannels=1, defaultSampleRate=16000, isLoopbackDevice=False)}
        source = svc.lib.root/"가상.pcm"
        engine.convert(Path("tmp/sample.wav"), source, engine.threading.Event())
        pcm = source.read_bytes()
        callbacks = []

        def start(**params):
            if "stream_callback" in params:
                callbacks.append(params["stream_callback"])
            return FakeStream()

        with patch.object(svc.audio, "open", side_effect=start):
            key = self.request("record", device=1, model="base", lang="ko")
            self.wait(lambda: svc.job is not None)
            self.assertTrue(self.request("pause"))
            callbacks[0](pcm, 0, None, 0)
            self.assertFalse(self.request("pause"))
            for begin in range(0, len(pcm), 3200):
                callbacks[0](pcm[begin:begin+3200], 0, None, 0)
            self.wait(lambda: bool(svc.preview))
            self.request("stop")
            self.wait(lambda: not svc.active)
            note = self.request("get", id=key)
            self.assertEqual(note["state"], "done", note["error"])
            self.assertAlmostEqual(note["duration"], len(pcm)/32000, places=2)
            self.request("play", id=key, position=.5)
            self.wait(lambda: svc.player is None)
            self.assertTrue(any(e["type"] == "position" and e["playing"] for e in self.events))
            self.assertEqual(self.request("mark", id=key, position=1), [1.0])
            self.assertEqual(self.request("mark", id=key, position=1.1), [])
