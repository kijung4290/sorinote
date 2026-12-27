"""사용자 보관함과 실제 마이크를 사용하지 않는 소리노트 편의 기능 시험."""
import io
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import MagicMock, patch

import numpy as np
from desktop_engine import QApplication, DesktopEngine
from notes import Library, BPS, RATE
import engine


class ExperienceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir="tmp")
        self.root = Path(self.temp.name)
        self.events = []
        self.service = DesktopEngine(self.root, self.events.append)
        self.service.audio = MagicMock()
        self.service.devices = {3: dict(index=3, defaultSampleRate=16000, maxInputChannels=1, isLoopbackDevice=False)}
        self.lib = self.service.lib
        self.old = self.lib.create("실습 일지", "base", "ko", "done")
        self.new = self.lib.create("실습 회의", "small", "ko", "done")
        self.lib.replace(self.old, [(0, 1, "인사"), (5, 7, "내일 일정을 확인합니다"), (9, 10, "내일")])
        self.lib.edit(self.old, 0, "진행자", "인사")
        self.lib.update(self.old, duration=12, memo="예시 " * 100 + "CHECK" + " 예시" * 100)

    def tearDown(self):
        self.service.shutdown()
        self.service.deleteLater()
        self.temp.cleanup()

    def call(self, method, **args):
        return self.service.dispatch(method, args)

    def wait(self, condition):
        until = time.monotonic() + 8
        while not condition():
            self.app.processEvents()
            time.sleep(.005)
            self.assertLess(time.monotonic(), until)

    def test_pin_and_counts(self):
        self.assertEqual(self.call("list")[0]["id"], self.new)
        self.assertTrue(self.call("pin", id=self.old, pinned=True))
        self.call("mark", id=self.old, position=5)
        self.assertTrue(self.call("get", id=self.old)["pinned"])
        with self.assertRaises(ValueError):
            self.call("pin", id=self.old, pinned="아니오")
        other = Library(self.root)
        try:
            first = other.browse("실습")[0]
            self.assertEqual((first["id"], first["markCount"], first["pinned"]), (self.old, 1, True))
        finally:
            other.db.close()
        self.assertFalse(self.call("pin", id=self.old, pinned=False))
        self.assertEqual(self.call("list")[0]["id"], self.new)
        self.call("pin", id=self.old, pinned=True)
        self.call("delete", id=self.old)
        self.assertEqual(self.lib.db.execute("SELECT count(*) FROM pins").fetchone()[0], 0)

    def test_first_match_and_privacy(self):
        for item in self.call("list"):
            self.assertIsNone(item["match"])
            self.assertNotIn("memo", item)
            self.assertNotIn("body", item)
        def match(query):
            return self.call("list", query=query)[0]["match"]
        self.assertEqual(match("인사")["start"], 0)
        self.assertEqual(match("진행자")["field"], "line")
        self.assertEqual(match("내일")["start"], 5)
        self.assertEqual(match("회의")["field"], "title")
        memo = match("check")
        self.assertEqual(memo["field"], "memo")
        self.assertIn("CHECK", memo["text"])
        self.assertLess(len(memo["text"]), 60)
        self.assertEqual(self.call("list", query="' OR 1=1 --"), [])

    def test_open_old_library_with_no_pins(self):
        with tempfile.TemporaryDirectory(dir="tmp") as tmp:
            old = Library(tmp)
            try:
                key = old.create("지난 회의", "small", "ko", "done")
                old.update(key, memo="회의 준비", duration=5, marks="[2]")
                old.replace(key, [(2, 4, "기존 내용")])
                old.path(key).write_bytes(bytes(BPS * 5))
                with old.db:
                    old.db.execute("DROP TABLE pins")
            finally:
                old.db.close()
            upgraded = Library(tmp)
            try:
                self.assertFalse(upgraded.get(key)["pinned"])
                upgraded.pin(key, True)
                self.assertEqual(upgraded.browse("기존")[0]["match"]["start"], 2)
                self.assertEqual(upgraded.browse("회의")[0]["markCount"], 1)
                self.assertEqual(upgraded.get(key)["memo"], "회의 준비")
                self.assertEqual(upgraded.path(key).read_bytes(), bytes(BPS * 5))
            finally:
                upgraded.db.close()

    def test_default_inputs_and_no_device(self):
        audio = MagicMock()
        audio.get_device_count.return_value = 4
        audio.get_device_info_by_index.side_effect = lambda i: dict(
            index=i, hostApi=0, isLoopbackDevice=i >= 2, maxInputChannels=2)
        audio.get_host_api_info_by_index.return_value = {"type": engine.pa.paWASAPI}
        audio.get_host_api_info_by_type.return_value = {"defaultInputDevice": 1}
        audio.get_default_wasapi_loopback.return_value = {"index": 3}
        self.assertEqual([d["index"] for d in engine.inputs(audio)], [1, 0, 3, 2])
        audio.get_device_count.return_value = 0
        audio.get_default_input_device_info.side_effect = OSError()
        audio.get_default_wasapi_loopback.side_effect = LookupError()
        with patch.object(engine.pa, "PyAudio", return_value=audio):
            self.assertEqual(self.call("init")["devices"], [])
            self.assertEqual(len(self.call("list")), 2)

    def test_probe_does_not_store_sound(self):
        audio = self.service.audio
        original = engine.InputProbe
        def open_stream(**options):
            options["stream_callback"](np.array([-32768, 1200], "<i2").tobytes(), 2, None, 0)
            return MagicMock()
        audio.open.side_effect = open_stream
        with patch.object(engine, "InputProbe", side_effect=lambda *a: original(*a, seconds=.2)):
            self.call("probe", device=3)
            self.wait(lambda: self.service.probe is None)
        self.assertGreater(max(e["level"] for e in self.events), 0)
        self.assertIn("정상", self.events[-1]["message"])
        self.assertFalse(self.events[-1]["active"])
        self.assertEqual(len(self.call("list")), 2)
        self.assertEqual(list(self.root.glob("*.pcm")), [])

    def test_probe_silent_cancel_and_error(self):
        original = engine.InputProbe
        with patch.object(engine, "InputProbe", side_effect=lambda *a: original(*a, seconds=.15)):
            self.call("probe", device=3)
            self.wait(lambda: not self.service.probe)
        self.assertIn("감지되지", self.events[-1]["message"])
        self.call("probe", device=3)
        self.call("probeStop")
        self.assertIsNone(self.service.probe)
        self.assertFalse(self.events[-1]["active"])
        self.service.audio.open.side_effect = OSError("테스트 장치 오류")
        self.call("probe", device=3)
        self.wait(lambda: not self.service.probe)
        self.assertIn("권한", self.events[-1]["message"])
        with self.assertRaises(ValueError):
            self.call("probe", device=90)

    def test_weak_signal_recovers(self):
        self.service.capture = MagicMock(paused=False)
        self.service.capture.stop.is_set.return_value = False
        self.service.job = MagicMock()
        self.service.last_input = time.monotonic() - 6
        self.service.check_input()
        self.assertIn("신호", self.events[-1]["progress"])
        self.service.meter(6.2, 1000)
        self.service.check_input()
        self.assertEqual(self.events[-1]["progress"], "녹음 중")
        self.service.capture = self.service.job = None

    def test_speed_and_seeking(self):
        for invalid in (True, 10, 0, "1.25", None):
            with self.assertRaises(ValueError):
                self.call("speed", speed=invalid)
        self.lib.path(self.old).write_bytes(bytes(12 * BPS))
        self.service.audio.open.return_value.write.side_effect = lambda _: time.sleep(.003)
        self.call("play", id=self.old, position=4)
        self.wait(lambda: self.service.player.pos > 4.1)
        self.assertEqual(self.call("speed", speed=1.5), 1.5)
        self.assertEqual(self.service.player.speed, 1.5)
        self.assertGreater(self.service.player.pos, 4)
        self.call("halt")
        self.assertFalse(self.events[-1]["playing"])
        self.assertEqual(self.service.settings.value("speed", type=float), 1.5)

    def test_invalid_saved_speed_falls_back_on_startup(self):
        with tempfile.TemporaryDirectory(dir="tmp") as tmp:
            root = Path(tmp)
            (root / "options.ini").write_text("[General]\nspeed=invalid\n")
            service = DesktopEngine(root, self.events.append)
            try:
                self.assertEqual(service.speed, 1)
            finally:
                service.shutdown()
                service.deleteLater()

    def test_tempo_keeps_pitch(self):
        pcm = (12000 * np.sin(2 * np.pi * 440 * np.arange(4 * RATE) / RATE)).astype("<i2").tobytes()
        for speed in engine.SPEEDS:
            with self.subTest(speed=speed):
                out = b"".join(engine.playback_chunks(io.BytesIO(pcm), speed))
                self.assertAlmostEqual(len(out) * speed / BPS, 4, delta=.05)
                values = np.frombuffer(out, "<i2")
                frequency = (np.diff(np.signbit(values))).sum() * RATE / (2 * len(values))
                self.assertAlmostEqual(frequency, 440, delta=3)
                if speed == 1:
                    self.assertEqual(out, pcm)
