"""임시 폴더와 합성 음성만 사용하는 회귀 테스트."""
import tempfile
import time
import unittest
from unittest.mock import patch
from pathlib import Path
from app import QApplication, Window, engine
from notes import Library, BPS, render, stamp, export_audio, salient


class TestData(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory(dir="tmp")
        self.lib = Library(self.folder.name)
        self.key = self.lib.create("회의","small","ko")

    def tearDown(self):
        self.lib.db.close()
        self.folder.cleanup()

    def test_export(self):
        self.lib.replace(self.key,[(.12,2.83,"안녕하세요"),(3.2,6.32,"내일 회의합니다.")])
        self.lib.edit(self.key,.12,"사회자","반갑습니다.")
        self.lib.update(self.key,memo="첫 모임",marks="[1.0]")
        n = self.lib.get(self.key)
        lines = self.lib.lines(self.key)
        srt = render(n,lines,"srt")
        self.assertIn("00:00:00,120 --> 00:00:02,830\n사회자: 반갑습니다.",srt)
        self.assertIn("첫 모임",render(n,lines,"md"))
        self.assertEqual(salient(lines,[1.0])[0]["start"],.12)
        self.assertEqual(stamp(3662.009,True),"01:01:02,009")
        for q in ["사회자","반갑","모임"]:
            self.assertEqual(len(self.lib.search(q)),1)
        self.lib.delete(self.key)
        self.assertFalse(self.lib.lines(self.key))

    def test_recovery(self):
        self.lib.path(self.key).write_bytes(bytes(BPS))
        self.lib.update(self.key,state="record")
        self.lib.db.close()
        self.lib = Library(self.folder.name)
        n = self.lib.get(self.key)
        self.assertEqual((n["state"],n["duration"]),("stopped",1))
        self.assertEqual(max(engine.waveform(self.lib.path(self.key))),0)
        out = Path(self.folder.name)/"out.wav"
        export_audio(self.lib.path(self.key),out)
        self.assertEqual(out.stat().st_size,BPS+44)

    def test_chunks(self):
        path = self.lib.path(self.key)
        path.write_bytes(bytes(BPS*245))
        pos = 0
        for start,signal in engine.blocks(path,engine.threading.Event(),False):
            self.assertAlmostEqual(pos,start)
            pos += len(signal)/16000
        self.assertAlmostEqual(pos,245)

    def test_invalid_media(self):
        src = Path(self.folder.name)/"bad.m4a"
        src.write_bytes(b"123")
        worker = engine.Recognizer(self.lib.path(self.key),"base","ko",src)
        worker.run()
        self.assertTrue(worker.error)
        self.assertFalse(self.lib.path(self.key).exists())


class FakeStream:
    def close(self):
        pass

    def is_active(self):
        return True

    def write(self,data):
        pass

    def stop_stream(self):
        pass


@unittest.skipUnless(Path("tmp/sample.wav").exists(),"한국어 합성 음성 예제 필요")
class TestWindow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])

    def setUp(self):
        self.folder = tempfile.TemporaryDirectory(dir="tmp")
        self.w = Window(Path(self.folder.name))
        self.w.show()
        self.app.processEvents()

    def wait_for(self,fn,timeout=70):
        end = time.monotonic()+timeout
        while not fn():
            self.app.processEvents()
            time.sleep(.015)
            self.assertLess(time.monotonic(),end)

    def tearDown(self):
        self.w.close()
        self.folder.cleanup()

    def test_queue_edit_playback(self):
        w = self.w
        w.model.setCurrentIndex(0)
        w.enqueue([Path("tmp/sample.wav"),Path("tmp/회의.m4a")])
        self.wait_for(lambda:not w.active)
        self.assertEqual(len(w.lib.search("회의")),2)
        self.assertEqual(w.status.text(),"완료",w.alert.text())
        w.table.item(0,1).setText("진행")
        self.assertEqual(w.lib.lines(w.key)[0]["speaker"],"진행")
        w.seek(1.5)
        w.bookmark()
        w.memo.setPlainText("테스트 메모")
        w.tabs.setCurrentIndex(3)
        self.assertEqual(w.bookmarks.count(),2)
        self.assertTrue(w.lib.search("테스트 메모"))
        with patch.object(w.audio,"open",return_value=FakeStream()):
            w.toggle()
            self.wait_for(lambda:not w.player)
        self.assertEqual(w.wave.pos,0)

    def test_record_preview_final(self):
        w = self.w
        w.devices.clear()
        w.devices.addItem("테스트",dict(index=0,defaultSampleRate=16000,maxInputChannels=1,isLoopbackDevice=False))
        src = w.lib.root/"test.pcm"
        engine.convert(Path("tmp/sample.wav"),src,engine.threading.Event())
        pcm = src.read_bytes()
        callbacks = []
        def start(**opts):
            callbacks.append(opts["stream_callback"])
            return FakeStream()
        with patch.object(w.audio,"open",side_effect=start):
            w.record()
            self.wait_for(lambda:w.job is not None)
            w.pause_capture()
            callbacks[0](pcm,0,None,0)
            w.pause_capture()
            for i in range(0,len(pcm),3200):
                callbacks[0](pcm[i:i+3200],0,None,0)
            self.wait_for(lambda:w.preview or not w.job)
            self.assertTrue(w.preview,w.alert.text())
            w.finish_capture()
            self.wait_for(lambda:not w.active)
        self.assertEqual(w.status.text(),"완료",w.alert.text())
        self.assertAlmostEqual(w.lib.get(w.key)["duration"],len(pcm)/BPS,places=2)
        self.assertIn("회의",w.lib.lines(w.key)[0]["body"])


if __name__=="__main__":
    unittest.main(verbosity=2)
