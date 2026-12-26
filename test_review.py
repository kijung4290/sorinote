"""개인정보를 쓰지 않는 기록 검토 회귀 시험."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile
from xml.etree import ElementTree
from app import QApplication,Window
from review import Review
import local_tools as tools


class TestReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app=QApplication.instance() or QApplication([])

    def test_mask(self):
        text="김가람 어르신 010 1234 5678 원주시 예시로 13 123456-1234567 user@example.com 가상센터"
        result=tools.mask(text,"가상센터")
        for word in ["김가람","1234","예시로","@","가상센터"]:
            self.assertNotIn(word,result)
        self.assertEqual(result,tools.mask(result))
        self.assertIn("00:04",tools.mask("[00:04] 오전 10시"))

    def test_no_remote(self):
        with patch.object(tools,"api",return_value={"models":[{"name":"test-cloud","size":900000000}]}):
            with self.assertRaises(RuntimeError):
                tools.generate("test-cloud","요약","예시")

    def test_dialog(self):
        with tempfile.TemporaryDirectory(dir="tmp") as tmp:
            window=Window(Path(tmp))
            key=window.lib.create("예시","small","ko","done")
            window.lib.replace(key,[(0,2,"테스트입니다."),(3,6,"010-1111-2222")])
            window.lib.update(key,memo="메모")
            window.show_note(key)
            dlg=Review(window)
            dlg.set_names(["화자 1","화자 1"])
            dlg.new.setText("상담자")
            dlg.rename()
            dlg.apply_names()
            self.assertEqual([l["speaker"] for l in window.lib.lines(key)],["상담자"]*2)
            self.assertNotIn("1111",dlg.source.toPlainText())
            self.assertIn("1111",window.lib.lines(key)[1]["body"])
            with patch.object(tools,"local_models",return_value=[]):
                dlg.copy_review()
            self.assertIn("[연락처]",dlg.editor.toPlainText())
            path=Path(tmp)/"doc.hwpx"
            tools.hwpx(path,dlg.editor.toPlainText()+"\n<예시> & 확인")
            with ZipFile(path) as z:
                xml=ElementTree.fromstring(z.read("Contents/section0.xml"))
                self.assertIn("<예시> & 확인","".join(xml.itertext()))
            dlg.editor.document().setModified(False)
            dlg.close()
            window.close()


if __name__=="__main__":
    unittest.main()
