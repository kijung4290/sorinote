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

    def test_mask_variants(self):
        for s in ["공일공 일이삼사 오육칠팔","(033) 123-4567","+82 10-1234-5678"]:
            self.assertEqual(tools.mask(s),"[연락처]")
        self.assertEqual(tools.mask("이름은 이예린이에요."),"이름은 [이름]이에요.")
        self.assertEqual(tools.mask("010-1234-5678","1234"),"[연락처]")
        self.assertEqual(tools.mask("가상   기관","가상 기관"),"[가림]")
        self.assertEqual(tools.mask("가상 기관","가상\n가림"),"[가림] 기관")
        self.assertEqual(tools.mask("주소는 행복로 10, 102동 103호"),"주소는 [주소]")
        self.assertEqual(tools.mask("총 3명으로 10시에 출발"),"총 3명으로 10시에 출발")

    def test_grounding(self):
        rows=list(tools.source_rows("[00:00] 안녕하세요. 오늘 회의를 시작합니다.\n"
                                    "[00:04] 화요일 오전 10시에 복지관에서 만나요.\n"
                                    "[메모] 회의실 예약\n준비물 확인하기"))
        def render(answer,quote):
            return tools.grounded([dict(answer=answer,quote=quote)],rows)
        result=render("화요일 오전 10시 [09:99]", "안녕하세요. 오늘 회의를 시작합니다.")
        self.assertIn("[00:04]",result)
        self.assertNotIn("[00:00]",result)
        self.assertNotIn("[09:99]",result)
        self.assertIn("근거 위치 미확인",render("금요일 11시","화요일 오전 10시에"))
        self.assertIn("[메모]",render("준비물 확인","준비물 확인하기"))
        self.assertIn("근거 위치 미확인",render("내용 불명","없는 문장"))

    def test_duplicate_and_edited_sources(self):
        body="같은 내용입니다."
        rows=[("00:03",body),("00:05",body)]
        self.assertIsNone(tools.evidence(body,body,rows[:1],rows))
        fake=[{"models":[{"name":"local","size":200000000}]},{},
              {"message":{"content":'{"answer":"같은 내용입니다.","quote":"같은 내용입니다."}'}}]
        with patch.object(tools,"api",side_effect=fake):
            answer=tools.generate("local","질문","[22:10] "+body,"무슨 말인가요?","[00:03] "+body)
        self.assertNotIn("22:10",answer)
        self.assertIn("미확인",answer)

    def test_long_records(self):
        text="가"*5800
        parts=list(tools.chunks([("01:02:03",text)]))
        self.assertEqual(len(parts),3)
        self.assertEqual("".join(p[0][1] for p in parts),text)
        self.assertTrue(all(p[0][0]=="01:02:03" for p in parts))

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
            dlg.set_names(["가상인","가상인"])
            dlg.apply_names()
            self.assertEqual(dlg.mask("가상인과 면담"),"[가림]과 면담")
            dlg.put("예시\n  ↳ [00:03] 두 번째 구간")
            self.assertEqual(dlg.citations.currentData(),3)
            with patch.object(window,"seek") as seek:
                dlg.play_source()
                seek.assert_called_once_with(3,True)
            dlg.editor.clear()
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
