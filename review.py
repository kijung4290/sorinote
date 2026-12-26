"""본인 검토 후에만 적용하는 화자·개인정보·문서 편집창."""
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from PyQt5.QtCore import QThread, Qt
from PyQt5.QtWidgets import (QDialog, QPlainTextEdit, QComboBox, QTabWidget, QWidget,
    QLineEdit, QFileDialog, QMessageBox, QTableWidget, QTableWidgetItem, QHeaderView)
from widgets import layout,button,label
from notes import stamp
import local_tools as tools

ROLES={"상담자","이용자","진행자","담당자","보호자","대상자","내담자","사회복지사","참여자"}


class Job(QThread):
    def __init__(self,fn):
        super().__init__()
        self.fn=fn
        self.error=None

    def run(self):
        try:
            self.result=self.fn()
        except Exception as e:
            self.error=str(e) or "실행 오류"


class Review(QDialog):
    def __init__(self,window):
        super().__init__(window)
        self.lib,self.key=window.lib,window.key
        self.lines=self.lib.lines(self.key)
        self.job=None
        self.player_window=window
        self.setWindowTitle("소리노트 · 기록 검토")
        self.resize(860,680)
        self.setMinimumSize(750,510)
        box=layout(self,True,(20,18,20,18))
        self.tabs=QTabWidget()
        box.addWidget(self.tabs)
        self.status=label("원문은 유지됩니다. 화자를 변경하려면 ‘화자 적용’을 누르세요.","muted")
        self.status.setWordWrap(True)
        box.addWidget(self.status)
        speakers=self.page("1   화자 구분")
        speakers.addWidget(label("문장별 목소리를 비교합니다. 짧은 문장이나 말이 겹치는 부분은 직접 확인하세요.","muted"))
        row=layout()
        self.count=QComboBox()
        self.count.addItem("인원 자동 추정",0)
        for i in range(1,9):
            self.count.addItem(str(i)+"명",i)
        row.addWidget(self.count)
        row.addWidget(button("화자 자동 구분",self.analyze,"primary"))
        self.old=QComboBox()
        self.new=QLineEdit()
        self.new.setPlaceholderText("예) 상담자")
        row.addWidget(self.old)
        row.addWidget(self.new)
        row.addWidget(button("일괄 변경",self.rename))
        speakers.addLayout(row)
        self.grid=QTableWidget(len(self.lines),3)
        self.grid.setHorizontalHeaderLabels(["시각","화자 · 수정 가능","문장"])
        self.grid.setColumnWidth(1,150)
        self.grid.verticalHeader().hide()
        self.grid.horizontalHeader().setSectionResizeMode(2,QHeaderView.Stretch)
        for i,line in enumerate(self.lines):
            for j,value in enumerate([stamp(line["start"]),line["speaker"],line["body"]]):
                item=QTableWidgetItem(value)
                if j!=1:
                    item.setFlags(item.flags() & ~Qt.ItemIsEditable)
                self.grid.setItem(i,j,item)
        self.grid.itemChanged.connect(self.names)
        self.names()
        speakers.addWidget(self.grid)
        speakers.addWidget(button("화자 적용",self.apply_names,"primary"))
        protect=self.page("2   개인정보 검토")
        protect.addWidget(label("자동으로 가리지 못한 정보는 아래에 한 줄씩 추가하거나 미리보기에서 직접 고치세요.","muted"))
        self.extra=QPlainTextEdit()
        self.extra.setPlaceholderText("가릴 이름, 주소, 기관명 등을 입력하세요. 예) 홍길동")
        self.extra.setMaximumHeight(75)
        protect.addWidget(self.extra)
        protect.addWidget(button("저장된 전사문과 메모에서 다시 가리기",self.reset_mask))
        self.source=QPlainTextEdit()
        protect.addWidget(self.source)
        protect.addWidget(button("검토한 내용을 문서 편집기에 복사",self.copy_review,"primary"))
        doc=self.page("3   문서·질문")
        doc.addWidget(label("AI는 ‘개인정보 검토’ 탭의 내용만 읽습니다. 생성한 초안은 원문과 반드시 대조하세요.","muted"))
        row=layout()
        self.model=QComboBox()
        self.model.setMinimumWidth(176)
        self.kind=QComboBox()
        self.kind.addItems(list(tools.FORMS))
        row.addWidget(self.model,1)
        row.addWidget(button("모델 찾기",self.models))
        row.addWidget(self.kind)
        row.addWidget(button("로컬 AI 실행",self.generate,"primary"))
        doc.addLayout(row)
        self.question=QLineEdit()
        self.question.setMaxLength(300)
        self.question.setPlaceholderText("이 기록에 관해 질문하세요. 예) 다음 회의는 언제인가요?")
        self.question.hide()
        self.kind.currentTextChanged.connect(lambda s:self.question.setVisible(s=="질문"))
        doc.addWidget(self.question)
        self.editor=QPlainTextEdit()
        self.editor.setPlaceholderText("검토한 전사문을 복사하거나 AI 초안을 생성하세요. 여기서 직접 작성해도 됩니다.")
        doc.addWidget(self.editor)
        playback=layout()
        self.citations=QComboBox()
        self.citations.setMinimumContentsLength(16)
        self.citations.setSizeAdjustPolicy(QComboBox.AdjustToMinimumContentsLengthWithIcon)
        playback.addWidget(self.citations,1)
        self.listen=button("근거 듣기",self.play_source)
        playback.addWidget(self.listen)
        playback.addWidget(button("정지",window.halt))
        doc.addLayout(playback)
        self.editor.textChanged.connect(self.update_citations)
        row=layout()
        row.addWidget(label("편집한 내용은 이 창을 닫기 전에 저장하세요.","muted"),1)
        for ext in ["txt","hwpx","hwp"]:
            row.addWidget(button(ext.upper()+" 저장",lambda _,e=ext:self.export(e)))
        doc.addLayout(row)
        self.reset_mask()
        self.tabs.currentChanged.connect(self.switch)

    def page(self,title):
        w=QWidget()
        self.tabs.addTab(w,title)
        return layout(w,True,(4,14,4,4))

    def switch(self,i):
        if i==2 and not self.model.count():
            self.models()

    def models(self):
        self.model.clear()
        try:
            self.model.addItems(tools.local_models())
        except Exception:
            pass
        if not self.model.count():
            self.status.setText("Ollama를 실행하고 로컬 모델을 설치하세요. 예) ollama pull qwen2.5:1.5b")
        else:
            self.model.setCurrentText("qwen2.5:1.5b")
            self.status.setText("설치된 로컬 모델을 찾았습니다. 자료 길이에 따라 몇 분 걸릴 수 있습니다.")

    def start(self,fn,callback):
        self.player_window.halt()
        self.job=Job(fn)
        self.action=callback
        self.tabs.setEnabled(False)
        self.status.setText("이 PC에서 처리하고 있습니다. 완료될 때까지 기다려 주세요.")
        self.job.finished.connect(self.finish)
        self.job.start()

    def finish(self):
        job,self.job=self.job,None
        self.tabs.setEnabled(True)
        if job.error:
            self.status.setText(job.error[:280])
        else:
            self.action(job.result)

    def names(self):
        self.old.clear()
        self.old.addItems(sorted({self.grid.item(i,1).text() for i in range(len(self.lines)) if self.grid.item(i,1).text()}))

    def values(self):
        return [self.grid.item(i,1).text().strip() for i in range(len(self.lines))]

    def set_names(self,values):
        self.grid.blockSignals(True)
        for i,s in enumerate(values):
            self.grid.item(i,1).setText(s)
        self.grid.blockSignals(False)
        self.names()
        self.status.setText("화자를 검토한 다음 ‘화자 적용’을 누르세요.")

    def analyze(self):
        count=self.count.currentData()
        path=self.lib.path(self.key)
        self.start(lambda:tools.identify(path,self.lines,count),self.set_names)

    def rename(self):
        old,new=self.old.currentText(),self.new.text().strip()
        if old and new:
            self.set_names([new if value==old else value for value in self.values()])
            self.new.clear()

    def apply_names(self):
        if self.source.document().isModified() and not self.confirm("개인정보 검토 내용을 새 화자로 다시 만들까요?"):
            return
        with self.lib.db:
            self.lib.db.executemany("UPDATE lines SET speaker=? WHERE note=? AND start=?",
                                    [(name,self.key,l["start"]) for name,l in zip(self.values(),self.lines)])
        self.lines=self.lib.lines(self.key)
        self.source.document().setModified(False)
        self.reset_mask()
        self.status.setText("화자를 저장했습니다. 이전에 생성한 초안은 자동 변경되지 않습니다.")

    def mask(self,s):
        names={line["speaker"].strip() for line in self.lines}
        names={name for name in names if name not in ROLES and len(name)>1
               and not re.fullmatch(r"(?:화자|발언자|참여자|speaker)\s*[A-Z0-9]+",name,re.I)}
        return tools.mask(s,"\n".join([self.extra.toPlainText(),*sorted(names)]))

    def masked_original(self):
        names={}
        rows=[]
        for l in self.lines:
            who=l["speaker"]
            if who and who not in ROLES:
                who=names.setdefault(who,f"화자 {len(names)+1}")
            rows.append(f'[{stamp(l["start"])}] {who} {l["body"]}')
        memo=self.lib.get(self.key)["memo"]
        if memo:
            rows.append("[메모] "+memo)
        return self.mask("\n".join(rows))

    def reset_mask(self):
        if self.source.document().isModified() and not self.confirm("수정한 미리보기를 원문에서 다시 만들까요?"):
            return
        self.source.setPlainText(self.masked_original())
        self.update_citations()

    def update_citations(self):
        self.citations.clear()
        self.listen.setEnabled(False)
        indices={}
        for line in self.lines:
            indices.setdefault(stamp(line["start"]),[]).append(line["start"])
        for row in self.editor.toPlainText().splitlines():
            if not row.strip().startswith("↳ "):
                continue
            match=tools.LABEL.match(row.strip()[2:])
            if not match:
                continue
            tag,quote=match.groups()
            times=indices.get(tag,[])
            if len(times)==1 and quote:
                self.citations.addItem(f"{tag}   {quote[:45]}",times[0])
        if not self.citations.count():
            self.citations.addItem("재생할 근거 구간이 없습니다.")
        elif self.lib.get(self.key)["duration"]:
            self.listen.setEnabled(True)

    def play_source(self):
        pos=self.citations.currentData()
        if pos is not None and self.player_window.key==self.key:
            self.player_window.seek(pos,True)

    def confirm(self,text):
        return QMessageBox.question(self,"소리노트",text,QMessageBox.Yes|QMessageBox.No,QMessageBox.No)==QMessageBox.Yes

    def replace_ok(self):
        return not self.editor.toPlainText().strip() or self.confirm("문서 편집기의 기존 내용을 교체할까요?")

    def copy_review(self):
        if self.replace_ok():
            self.tabs.setCurrentIndex(2)
            self.put(self.source.toPlainText())

    def put(self,s):
        self.editor.setPlainText(self.mask(s))
        self.editor.document().setModified(True)
        self.status.setText("근거 듣기로 해당 위치부터 재생합니다. 인용이 맞아도 요약 내용은 직접 확인하세요.")

    def generate(self):
        model=self.model.currentText()
        if not model:
            self.models()
            return
        kind=self.kind.currentText()
        src=self.mask(self.source.toPlainText()).strip()
        q=self.mask(self.question.text())
        if not src:
            self.status.setText("검토할 자료가 없습니다.")
            return
        if self.replace_ok():
            original=self.masked_original()
            self.start(lambda:tools.generate(model,kind,src,q,original),lambda s:self.put(kind+" · 검토용 초안\n\n"+s))

    def export(self,ext):
        body=self.editor.toPlainText().strip()
        if not body:
            return
        checked=self.mask(body)
        if checked!=body:
            self.put(checked)
            self.status.setText("가림 처리를 추가했습니다. 확인 후 다시 저장하세요.")
            return
        name,_=QFileDialog.getSaveFileName(self,"검토한 문서 저장","검토문서."+ext,f"{ext.upper()} (*.{ext})")
        if not name:
            return
        path=Path(name)
        if path.resolve().is_relative_to(self.lib.root.resolve()) or path.suffix.lower()!="."+ext:
            self.status.setText("앱 저장 폴더 외부에 올바른 확장자로 저장하세요.")
            return
        try:
            with TemporaryDirectory(dir=path.parent) as d:
                tmp=Path(d)/("document."+ext)
                if ext=="txt":
                    tmp.write_text(body,encoding="utf-8-sig")
                else:
                    getattr(tools,ext)(tmp,body)
                tmp.replace(path)
            self.editor.document().setModified(False)
            self.status.setText("검토 문서를 저장했습니다.")
        except Exception as e:
            self.status.setText(("한글 설치 및 저장 권한을 확인하거나 HWPX를 사용하세요. " if ext=="hwp" else "")+str(e)[:125])

    def can_close(self):
        return self.job is None and (not self.editor.document().isModified() or self.confirm("저장하지 않은 문서를 닫을까요?"))

    def reject(self):
        if self.can_close():
            self.player_window.halt()
            super().reject()
