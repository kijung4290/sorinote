import os
import sys
import json
import datetime
import bisect
import re
from collections import deque
from pathlib import Path
import engine
import PyQt5
if not getattr(sys,"frozen",False):
    os.environ["QT_PLUGIN_PATH"] = str(Path(PyQt5.__file__).parent/"Qt5"/"plugins")
from PyQt5.QtCore import Qt, QTimer, QLockFile, QSize, QSettings, QUrl
from PyQt5.QtGui import QColor, QDesktopServices, QFont, QIcon
from PyQt5.QtWidgets import (QApplication, QMainWindow, QWidget, QListWidget, QListWidgetItem,
    QLineEdit, QPlainTextEdit, QComboBox, QStackedWidget, QTabWidget, QTableWidget,
    QTableWidgetItem, QAbstractItemView, QHeaderView, QFileDialog, QMenu, QMessageBox,
    QShortcut, QToolButton, QSizePolicy, QInputDialog)
from notes import Library, STATUS, BPS, stamp, render, salient, export_audio
from widgets import (layout, button, label, icon, panel, Wave, Tape, NoteDelegate,
                     TextDelegate, INK, MINT, CORAL, TEAL, STYLE)


FORMATS = "*.wav *.mp3 *.m4a *.aac *.flac *.ogg *.opus *.wma *.mp4 *.mkv *.mov *.webm *.avi *.3gp *.amr *.aiff"
ROOT = Path(os.environ["LOCALAPPDATA"])/"SoriNote"


class Window(QMainWindow):
    def __init__(self, root=ROOT):
        super().__init__()
        self.lib = Library(root)
        self.settings = QSettings(str(root/"options.ini"), QSettings.IniFormat)
        self.audio = engine.pa.PyAudio()
        self.key = self.active = self.capture = self.job = self.player = None
        self.pending = deque()
        self.busy = False
        self.preview = []
        self.progress = ""
        self.current_row = -1
        self.setWindowTitle("소리노트   ·   오프라인 음성 전사")
        self.resize(1140,760)
        self.setMinimumSize(950,660)
        self.setAcceptDrops(True)
        self.setStyleSheet(STYLE)
        main = panel("main")
        self.setCentralWidget(main)
        base = layout(main,gap=0)
        side = panel("side")
        side.setFixedWidth(254)
        base.addWidget(side)
        nav = layout(side,True,(17,26,17,19),15)
        top = layout()
        logo = label("")
        logo.setPixmap(self.windowIcon().pixmap(34,34))
        top.addWidget(logo)
        top.addWidget(label("소리노트","brand"),1)
        nav.addLayout(top)
        self.home_btn = button("  새 기록",self.home,"primary","add")
        self.home_btn.setFixedHeight(44)
        nav.addWidget(self.home_btn)
        self.query = QLineEdit()
        self.query.setPlaceholderText("제목 · 전사문 · 메모 검색")
        self.query.addAction(icon("search"),QLineEdit.LeadingPosition)
        self.query.setClearButtonEnabled(True)
        self.query.textChanged.connect(self.refresh)
        nav.addWidget(self.query)
        self.count = label("","caption")
        nav.addWidget(self.count)
        self.list = QListWidget()
        self.list.setItemDelegate(NoteDelegate(self.list))
        self.list.setMouseTracking(True)
        self.list.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        self.list.currentItemChanged.connect(self.pick)
        nav.addWidget(self.list,1)
        self.no_notes = label("","muted")
        self.no_notes.setAlignment(Qt.AlignCenter)
        nav.insertWidget(4,self.no_notes)
        self.activity = button("",self.reveal,"ghost")
        self.activity.hide()
        nav.addWidget(self.activity)
        safe = layout()
        badge = label("")
        badge.setPixmap(icon("safe",TEAL).pixmap(20,20))
        safe.addWidget(badge)
        safe.addWidget(label("이 PC에만 저장","safe"),1)
        safe.addWidget(button("",lambda: QDesktopServices.openUrl(QUrl.fromLocalFile(str(self.lib.root))),"ghost","folder","저장 폴더 열기"))
        nav.addLayout(safe)
        self.pages = QStackedWidget()
        base.addWidget(self.pages,1)
        self.welcome()
        self.detail()
        self.refresh()
        self.home()
        QShortcut("Ctrl+O",self,self.open_files)
        QShortcut("Ctrl+N",self,self.home)
        QShortcut("Ctrl+F",self,self.focus_find)
        self.sizer = QTimer(self)
        self.sizer.setSingleShot(True)
        self.sizer.timeout.connect(self.table.resizeRowsToContents)
        self.table.horizontalHeader().sectionResized.connect(lambda:self.sizer.start(120))

    def welcome(self):
        page = QWidget()
        self.pages.addWidget(page)
        column = layout(page,True,(44,32,44,32),14)
        row = layout()
        row.addWidget(label("새 기록","title"))
        row.addStretch()
        self.lang = QComboBox()
        for title,code in [("한국어","ko"),("언어 자동 감지",""),("영어","en"),("일본어","ja"),("중국어","zh")]:
            self.lang.addItem(title,code)
        self.model = QComboBox()
        self.model.addItem("정밀  ·  Small","small")
        self.model.addItem("빠르게  ·  Base","base")
        for k,c in [("lang",self.lang),("model",self.model)]:
            c.setCurrentIndex(max(0,c.findData(self.settings.value(k,c.itemData(0)))))
            c.currentIndexChanged.connect(lambda _,key=k,box=c:self.settings.setValue(key,box.currentData()))
            row.addWidget(c)
        column.addLayout(row)
        self.drop = panel("drop")
        column.addWidget(self.drop,1)
        center = layout(self.drop,True,(18,16,18,16),12)
        center.addStretch()
        center.addWidget(Tape(),0,Qt.AlignCenter)
        center.addWidget(label("소리를 글로 기록하세요","hero"),0,Qt.AlignCenter)
        center.addWidget(label("녹음을 시작하거나 음성·영상 파일을 여기에 끌어 놓으세요.","muted"),0,Qt.AlignCenter)
        center.addSpacing(12)
        actions = layout()
        self.record_btn = button("  녹음 시작",self.record,"primary","mic")
        self.file_btn = button("  파일 불러오기",self.open_files,"","folder","여러 파일 선택 가능  (Ctrl+O)")
        for b in (self.record_btn,self.file_btn):
            b.setFixedSize(162,48)
            actions.addWidget(b)
        center.addLayout(actions)
        center.setAlignment(actions,Qt.AlignHCenter)
        center.addWidget(label("MP3, M4A, WAV, MP4 등  ·  여러 파일 동시 선택 가능","muted"),0,Qt.AlignCenter)
        center.addStretch()
        column.addSpacing(4)
        column.addWidget(label("녹음 장치","caption"))
        device_row = layout()
        self.devices = QComboBox()
        self.devices.setSizePolicy(QSizePolicy.Ignored,QSizePolicy.Fixed)
        device_row.addWidget(self.devices,1)
        device_row.addWidget(button("",self.scan,"","refresh","연결한 녹음 장치 다시 찾기"))
        column.addLayout(device_row)
        self.tip = label("","muted")
        self.tip.setWordWrap(True)
        column.addWidget(self.tip)
        self.scan()
        self.devices.currentIndexChanged.connect(self.show_tip)

    def scan(self):
        if self.capture or self.player:
            return
        self.audio.terminate()
        self.audio = engine.pa.PyAudio()
        self.devices.clear()
        default = None
        try:
            default = self.audio.get_default_wasapi_loopback()["index"]
        except (OSError,LookupError,AttributeError):
            pass
        devices = engine.inputs(self.audio)
        for d in devices:
            prefix = "PC 소리" if d["isLoopbackDevice"] else "마이크"
            self.devices.addItem(prefix+"   ·   "+d["name"].replace(" [Loopback]",""),d)
        if devices and devices[0]["isLoopbackDevice"]:
            self.devices.setCurrentIndex(next((i for i,d in enumerate(devices) if d["index"]==default),0))
        self.show_tip()

    def show_tip(self):
        d = self.devices.currentData()
        self.record_btn.setEnabled(bool(d) and not self.active)
        if not d:
            self.tip.setText("녹음 장치를 연결한 뒤 새로고침하세요. 파일 전사는 바로 사용할 수 있습니다.")
        elif d["isLoopbackDevice"]:
            self.tip.setText("선택한 출력 장치에서 재생하는 소리만 녹음합니다. 마이크 음성은 포함되지 않습니다.")
        else:
            self.tip.setText("선택한 마이크로 주변 소리를 녹음합니다. 녹음 전에 참여자의 동의를 확인하세요.")

    def detail(self):
        page = QWidget()
        self.pages.addWidget(page)
        col = layout(page,True,(32,24,32,20),12)
        row = layout()
        self.title = QLineEdit()
        self.title.setObjectName("title")
        self.title.setMaxLength(150)
        self.title.editingFinished.connect(self.save_title)
        self.title.setToolTip("클릭해서 제목 수정")
        row.addWidget(self.title,1)
        self.export_btn = button(" 내보내기",None,"","out")
        menu = QMenu(self)
        for kind,name in [("txt","텍스트 (.txt)"),("md","마크다운 (.md)"),("srt","자막 (.srt)"),("wav","녹음 음성 (.wav)")]:
            menu.addAction(name,lambda checked=False,k=kind:self.export(k))
        self.export_btn.setMenu(menu)
        self.review_btn=button("기록 검토",self.review,"primary")
        row.addWidget(self.review_btn)
        row.addWidget(self.export_btn)
        more = button("",None,"ghost","more","노트 관리")
        menu = QMenu(self)
        self.retry_action = menu.addAction("다시 전사…",self.retry)
        self.remove_action = menu.addAction("노트 삭제…",self.delete)
        more.setMenu(menu)
        row.addWidget(more)
        col.addLayout(row)
        info = layout()
        self.info = label("","muted")
        self.status = label("","status")
        info.addWidget(self.info)
        info.addStretch()
        info.addWidget(self.status)
        self.cancel = button("중단",self.cancel_task,"ghost")
        info.addWidget(self.cancel)
        col.addLayout(info)
        self.alert = label("","alert")
        self.alert.setWordWrap(True)
        self.alert.setMaximumHeight(58)
        col.addWidget(self.alert)
        player = panel("player")
        col.addWidget(player)
        deck = layout(player,True,(18,12,18,14),6)
        self.wave = Wave()
        self.wave.seek.connect(self.seek)
        deck.addWidget(self.wave)
        controls = layout()
        self.play = button("",self.toggle,"play","play","재생 / 일시 정지")
        self.play.setFixedSize(40,40)
        self.clock = label("","clock")
        controls.addWidget(self.play)
        controls.addWidget(self.clock)
        controls.addStretch()
        self.pause = button("일시 정지",self.pause_capture,"inside")
        self.end = button(" 녹음 종료",self.finish_capture,"stop","stop")
        self.mark = button(" 책갈피",self.bookmark,"inside")
        self.mark.setIcon(icon("flag",CORAL))
        for b in (self.mark,self.pause,self.end):
            controls.addWidget(b)
        deck.addLayout(controls)
        self.tabs = QTabWidget()
        col.addWidget(self.tabs,1)
        transcript = QWidget()
        box = layout(transcript,True,(0,12,0,0))
        bar = layout()
        self.find = QLineEdit()
        self.find.setPlaceholderText("전사문에서 찾기")
        self.find.setClearButtonEnabled(True)
        self.find.textChanged.connect(self.filter_rows)
        self.find.addAction(icon("search"),QLineEdit.LeadingPosition)
        bar.addWidget(self.find,1)
        bar.addWidget(button(" 복사",self.copy,"ghost","copy","전사문 전체 복사"))
        box.addLayout(bar)
        self.table = QTableWidget(0,3)
        self.table.setHorizontalHeaderLabels(["재생 위치","화자","전사문"])
        self.table.setItemDelegateForColumn(2,TextDelegate(self.table))
        head = self.table.horizontalHeader()
        head.setSectionResizeMode(2,QHeaderView.Stretch)
        head.setDefaultAlignment(Qt.AlignLeft|Qt.AlignVCenter)
        self.table.setColumnWidth(0,96)
        self.table.setColumnWidth(1,96)
        self.table.verticalHeader().hide()
        self.table.verticalHeader().setMinimumSectionSize(45)
        self.table.setShowGrid(False)
        self.table.setSelectionBehavior(QAbstractItemView.SelectRows)
        self.table.setSelectionMode(QAbstractItemView.SingleSelection)
        self.table.cellClicked.connect(self.cell)
        self.table.itemChanged.connect(self.edit)
        box.addWidget(self.table,1)
        self.hint = label("","muted")
        box.addWidget(self.hint)
        self.tabs.addTab(transcript,"전사문")
        self.memo = QPlainTextEdit()
        self.memo.setPlaceholderText("녹음 중에도 메모할 수 있습니다. 입력한 내용은 자동 저장됩니다.")
        self.memo.textChanged.connect(self.save_memo)
        self.tabs.addTab(self.memo,"메모")
        self.highlights = QListWidget()
        self.highlights.setWordWrap(True)
        self.highlights.itemClicked.connect(self.jump)
        self.tabs.addTab(self.highlights,"핵심 구간")
        self.bookmarks = QListWidget()
        self.bookmarks.itemClicked.connect(self.jump)
        self.tabs.addTab(self.bookmarks,"책갈피")
        self.tabs.currentChanged.connect(self.extras)

    def focus_find(self):
        if self.key:
            self.tabs.setCurrentIndex(0)
            self.find.setFocus()
        else:
            self.query.setFocus()

    def refresh(self):
        rows = self.lib.search(self.query.text().strip())
        self.list.blockSignals(True)
        self.list.clear()
        for n in rows:
            item = QListWidgetItem()
            item.setData(Qt.UserRole,dict(n))
            item.setToolTip(n["title"])
            self.list.addItem(item)
            if n["id"]==self.key:
                self.list.setCurrentItem(item)
        self.count.setText(f"내 기록   {len(rows)}")
        self.no_notes.setVisible(not rows)
        self.no_notes.setText("검색 결과가 없습니다." if self.query.text() else "첫 기록이 여기에 저장됩니다.")
        self.list.blockSignals(False)
        self.activity.setVisible(bool(self.active))
        self.show_tip()

    def home(self):
        if self.capture:
            self.reveal()
            return
        self.halt()
        self.key = None
        self.pages.setCurrentIndex(0)
        self.refresh()

    def pick(self,item,previous):
        if item:
            self.show_note(item.data(Qt.UserRole)["id"])

    def reveal(self):
        if self.active:
            self.show_note(self.active)
            self.refresh()

    def show_note(self,key):
        self.halt()
        self.key = key
        n = self.lib.get(key)
        self.busy = True
        self.title.setText(n["title"])
        self.title.setCursorPosition(0)
        self.memo.setPlainText(n["memo"])
        self.find.clear()
        self.tabs.setCurrentIndex(0)
        self.pages.setCurrentIndex(1)
        self.wave.reset(n["peaks"],n["duration"],json.loads(n["marks"]))
        if key == self.active and self.capture:
            self.wave.reset(self.levels, self.elapsed, self.wave.marks)
            self.wave.pos = self.elapsed
        self.load_table()
        self.busy = False
        self.controls()
        self.time_label()
        self.sizer.start(10)

    def controls(self):
        n = self.lib.get(self.key)
        running = self.key==self.active
        recording = running and self.capture is not None
        waiting = n["state"]=="waiting"
        self.info.setText(f"{n['created']}   ·   {n['model'].capitalize()}   ·   "+(n["lang"] or "자동").upper())
        self.status.setText(self.progress if running else STATUS[n["state"]])
        self.cancel.setVisible(running and not recording)
        self.cancel.setEnabled(True)
        self.alert.setText(n["error"])
        self.alert.setToolTip(n["error"])
        self.alert.setVisible(bool(n["error"]))
        self.play.setVisible(not recording)
        self.play.setEnabled(bool(n["duration"]) and not self.capture)
        self.pause.setVisible(recording)
        self.end.setVisible(recording)
        self.mark.setEnabled(bool(n["duration"]) or recording)
        self.remove_action.setEnabled(not running)
        self.retry_action.setEnabled(bool(n["duration"]) and not self.active)
        self.export_btn.setEnabled(not running and not waiting)
        self.review_btn.setEnabled(not running and not waiting)
        self.table.setEditTriggers(QAbstractItemView.NoEditTriggers if running else
                                   QAbstractItemView.DoubleClicked|QAbstractItemView.EditKeyPressed)
        self.hint.setText("약 10초 단위의 미리보기입니다. 종료 후 전체 음성을 다시 전사합니다." if recording else
                          "작업이 끝나면 화자와 전사문을 수정할 수 있습니다." if running or waiting else
                          "시간을 눌러 재생하세요. 화자와 문장은 더블클릭으로 수정하면 자동 저장됩니다.")

    def save_title(self):
        if self.key and not self.busy:
            text = self.title.text().strip() or "제목 없는 기록"
            self.title.setText(text)
            self.lib.update(self.key,title=text)
            self.refresh()

    def save_memo(self):
        if self.key and not self.busy:
            self.lib.update(self.key,memo=self.memo.toPlainText())

    def load_table(self):
        t = self.table
        t.blockSignals(True)
        t.setRowCount(0)
        self.starts = []
        self.current_row = -1
        if self.key==self.active:
            for a,b,s in self.preview:
                self.add_line(a,s)
        else:
            for l in self.lib.lines(self.key):
                self.add_line(l["start"],l["body"],l["speaker"])
        t.blockSignals(False)
        self.filter_rows()
        self.sizer.start(10)

    def add_line(self,start,text,speaker=""):
        t = self.table
        prev = t.blockSignals(True)
        row = t.rowCount()
        self.starts.append(start)
        t.insertRow(row)
        for i,value in enumerate([stamp(start),speaker,text]):
            item = QTableWidgetItem(value)
            if i==0:
                item.setForeground(QColor(TEAL))
                item.setFont(QFont("Consolas",11))
                item.setFlags(item.flags() & ~Qt.ItemIsEditable)
            t.setItem(row,i,item)
        t.blockSignals(prev)

    def edit(self,item):
        if self.busy or not self.key or self.key==self.active:
            return
        i = item.row()
        self.lib.edit(self.key,self.starts[i],self.table.item(i,1).text(),self.table.item(i,2).text())
        self.table.resizeRowToContents(i)

    def filter_rows(self):
        q = self.find.text().strip().casefold()
        for i in range(self.table.rowCount()):
            self.table.setRowHidden(i,bool(q) and all(q not in self.table.item(i,j).text().casefold() for j in (1,2)))

    def cell(self,i,col):
        if col==0:
            self.seek(self.starts[i],True)

    def copy(self):
        lines = [" ".join(self.table.item(i,j).text() for j in (1,2)).strip() for i in range(self.table.rowCount())]
        if lines:
            QApplication.clipboard().setText("\n".join(lines))
            self.hint.setText("전사문을 클립보드에 복사했습니다.")

    def bookmark(self):
        marks = self.wave.marks
        pos = round(self.wave.pos,2)
        match = next((m for m in marks if abs(m-pos)<.5),None)
        if match is not None:
            marks.remove(match)
        else:
            bisect.insort(marks,pos)
        self.lib.update(self.key,marks=json.dumps(marks))
        self.wave.update()
        self.time_label()
        self.extras()

    def extras(self):
        idx = self.tabs.currentIndex()
        if self.busy or idx<2 or not self.key:
            return
        box = self.highlights if idx==2 else self.bookmarks
        box.clear()
        lines = self.lib.lines(self.key)
        if idx==2:
            box.addItem("자주 나온 단어와 책갈피를 기준으로 원문에서 고른 구간입니다.")
            pairs = [(l["start"],l["body"]) for l in salient(lines,self.wave.marks)]
        else:
            box.addItem("파형에서 책갈피를 추가하세요. 해당 위치에서 같은 버튼을 누르면 삭제됩니다.")
            pairs = [(m,next((l["body"] for l in lines if l["end"]>m),"표시한 위치")) for m in self.wave.marks]
        for start,text in pairs:
            item = QListWidgetItem(f"\n  {stamp(start)}    {text}\n")
            item.setData(Qt.UserRole,start)
            box.addItem(item)

    def jump(self,item):
        pos = item.data(Qt.UserRole)
        if pos is not None:
            self.seek(pos,True)

    def time_label(self):
        w = self.wave
        recording = self.capture and self.key==self.active
        self.clock.setText(stamp(w.pos)+("" if recording else " / "+stamp(w.duration)))
        marked = any(abs(m-w.pos)<.5 for m in w.marks)
        self.mark.setText(" 책갈피 삭제" if marked else f" 책갈피  {len(w.marks)}")
        w.update()

    def position(self,pos):
        self.wave.pos = pos
        self.time_label()
        row = bisect.bisect_right(self.starts,pos)-1
        if row!=self.current_row and self.table.state()!=QAbstractItemView.EditingState:
            self.current_row = row
            if row>=0 and not self.table.isRowHidden(row):
                self.table.selectRow(row)

    def halt(self):
        if self.player:
            p,self.player = self.player,None
            p.stop.set()
            p.wait()
            self.play.setIcon(icon("play"))

    def seek(self,pos,play=False):
        if self.capture or not self.wave.duration:
            return
        play = play or bool(self.player)
        self.halt()
        self.position(max(0,min(self.wave.duration,pos)))
        if play:
            self.toggle()

    def toggle(self):
        if self.player:
            self.halt()
            return
        if self.wave.pos>=self.wave.duration:
            self.position(0)
        p = self.player = engine.Playback(self.audio,self.lib.path(self.key),self.wave.pos)
        p.position.connect(self.play_position)
        p.finished.connect(self.play_done)
        self.play.setIcon(icon("pause"))
        p.start()

    def play_position(self,pos):
        if self.sender() is self.player and self.player:
            self.position(pos)

    def play_done(self):
        if self.player and self.sender() is self.player:
            p = self.player
            self.halt()
            if p.ended:
                self.position(0)
            if p.error:
                self.warn(p.error)

    def warn(self,text):
        QMessageBox.warning(self,"소리노트",text)

    def accepted(self,event):
        self.drop.setProperty("active",event)
        self.drop.style().polish(self.drop)
        self.drop.update()

    def dragEnterEvent(self,event):
        if not self.capture and any(url.isLocalFile() for url in event.mimeData().urls()):
            self.accepted(True)
            event.acceptProposedAction()

    def dragLeaveEvent(self,event):
        self.accepted(False)

    def dropEvent(self,event):
        self.accepted(False)
        paths = [Path(u.toLocalFile()) for u in event.mimeData().urls() if u.isLocalFile()]
        self.enqueue([p for p in paths if p.is_file() and ("*"+p.suffix.lower()) in FORMATS.split()])
        event.acceptProposedAction()

    def open_files(self):
        if not self.capture:
            paths,_ = QFileDialog.getOpenFileNames(self,"음성·영상 파일 선택","",f"미디어 ({FORMATS});;모든 파일 (*)")
            if paths:
                self.enqueue([Path(p) for p in paths])

    def enqueue(self,paths):
        if not paths:
            self.warn("지원하는 음성·영상 파일을 선택하세요.")
            return
        self.query.clear()
        for p in paths:
            key = self.lib.create(p.stem,self.model.currentData(),self.lang.currentData())
            self.pending.append((key,p))
        if self.active:
            self.refresh()
            self.reveal()
        else:
            self.next_job(True)

    def next_job(self,focus):
        if not self.pending:
            return
        key,path = self.pending.popleft()
        self.active = key
        self.preview = []
        self.lib.update(key,state="decode" if path else "run",error="")
        self.progress = "전사 준비 중"
        if focus:
            self.show_note(key)
        self.start_job(path)

    def start_job(self,path=None,live=False):
        n = self.lib.get(self.active)
        r = self.job = engine.Recognizer(self.lib.path(self.active),"base" if live else n["model"],n["lang"],path,live)
        r.converted.connect(self.converted)
        r.progress.connect(self.message)
        r.line.connect(self.new_line)
        r.finished.connect(self.job_done)
        self.message("녹음 중" if live else "전사 준비 중")
        self.refresh()
        if self.key:
            self.controls()
        r.start()

    def message(self,text):
        if self.capture and text!="녹음 중":
            return
        self.progress = text
        if self.key==self.active:
            self.status.setText(text)
        self.activity.setText(text+(f"  ·  대기 {len(self.pending)}" if self.pending else ""))

    def converted(self,duration,peaks):
        self.lib.update(self.active,state="run",duration=duration,peaks=peaks)
        if self.key==self.active:
            self.wave.reset(peaks,duration,self.wave.marks)
            self.time_label()
            self.controls()
        self.refresh()

    def new_line(self,item):
        self.preview.append(item)
        if self.key==self.active:
            self.add_line(item[0],item[2])
            self.table.resizeRowToContents(len(self.starts)-1)
            if self.find.text():
                self.filter_rows()
            elif not self.player:
                self.table.scrollToBottom()

    def cancel_task(self):
        if self.job and not self.capture:
            self.job.stop.set()
            self.cancel.setEnabled(False)
            self.message("중단하는 중")

    def job_done(self):
        r,self.job = self.job,None
        if r.live:
            if r.error and self.capture:
                self.message("녹음 중")
                self.lib.update(self.active,error="미리보기 실패 · 종료 후 다시 시도합니다.")
                if self.key==self.active:
                    self.controls()
            if not self.capture:
                self.after_capture()
            return
        key = self.active
        state,reason = "done",""
        if r.stop.is_set():
            state,reason = "stopped","전사를 중단했습니다." if r.decoded else "변환을 중단했습니다. 파일을 다시 불러오세요."
        elif r.error:
            state,reason = "error",r.error
        elif not r.result:
            state,reason = "error","인식한 말소리가 없습니다. 녹음과 언어 설정을 확인하세요."
        if state=="done" or (r.result and not self.lib.lines(key)):
            self.lib.replace(key,r.result)
        if self.lib.get(key)["error"]:
            reason = (self.lib.get(key)["error"]+" "+reason).strip()
        self.lib.update(key,state=state,error=reason)
        self.done()

    def done(self):
        focused = self.key==self.active
        self.active = None
        self.preview = []
        if focused:
            self.load_table()
            self.extras()
        if self.key:
            self.controls()
        self.refresh()
        self.next_job(focused)

    def record(self):
        if self.active or not self.devices.currentData():
            return
        self.query.clear()
        title = datetime.datetime.now().strftime("녹음  %m월 %d일  %H시 %M분")
        self.active = self.lib.create(title,self.model.currentData(),self.lang.currentData(),"record")
        self.levels = b""
        self.elapsed = 0
        self.preview = []
        self.progress = "녹음 장치 연결 중"
        self.pause.setText("일시 정지")
        self.pause.setEnabled(True)
        self.end.setEnabled(True)
        self.capture = engine.Capture(self.audio,self.devices.currentData(),self.lib.path(self.active))
        self.capture.ready.connect(self.record_ready)
        self.capture.level.connect(self.meter)
        self.capture.finished.connect(self.capture_done)
        self.reveal()
        self.home_btn.setEnabled(False)
        self.capture.start()

    def record_ready(self):
        if not self.capture.stop.is_set():
            self.start_job(live=True)
            self.last_level = 0
            self.watch = QTimer(self.capture)
            self.watch.timeout.connect(self.check_input)
            self.watch.start(3500)

    def check_input(self):
        if self.capture and not self.capture.paused and not self.capture.stop.is_set():
            self.message("녹음 중" if self.last_level>120 else "소리 입력 대기 중")
            self.last_level = 0

    def meter(self,elapsed,peak):
        self.elapsed = elapsed
        self.last_level = max(self.last_level,peak)
        self.levels = self.levels[-159:]+bytes([min(255,int((peak/32768)**.5*255))])
        if self.key==self.active:
            self.wave.pos = self.wave.duration = elapsed
            self.wave.peaks = self.levels
            self.time_label()

    def pause_capture(self):
        self.capture.paused = not self.capture.paused
        paused = self.capture.paused
        self.pause.setText("계속 녹음" if paused else "일시 정지")
        self.progress = "일시 정지" if paused else "녹음 중"
        self.status.setText(self.progress)
        self.activity.setText(self.progress)

    def finish_capture(self):
        self.end.setEnabled(False)
        self.pause.setEnabled(False)
        self.capture.stop.set()

    def capture_done(self):
        if hasattr(self,"watch"):
            self.watch.stop()
            del self.watch
        err = self.capture.error
        self.capture = None
        self.lib.update(self.active,error=err)
        self.message("녹음 저장 중")
        if self.job:
            self.job.stop.set()
        else:
            self.after_capture()

    def after_capture(self):
        self.home_btn.setEnabled(True)
        path = self.lib.path(self.active)
        if not path.exists() or not path.stat().st_size:
            err = self.lib.get(self.active)["error"] or "녹음된 소리가 없습니다. 입력 장치를 확인하세요."
            self.lib.update(self.active,state="error",error=err)
            self.done()
            return
        self.preview = []
        self.lib.update(self.active,state="run",duration=path.stat().st_size/BPS)
        if self.key==self.active:
            self.load_table()
        self.start_job()

    def review(self):
        from review import Review
        self.halt()
        popup=Review(self)
        popup.exec_()
        popup.deleteLater()
        self.load_table()
        self.extras()
        self.refresh()

    def retry(self):
        if self.active:
            return
        answer = QMessageBox.question(self,"다시 전사",
            f"새 기록 화면의 설정({self.model.currentText()}, {self.lang.currentText()})으로 다시 전사할까요?\n완료되면 직접 수정한 문장과 화자가 교체됩니다. 메모와 책갈피는 유지됩니다.",
            QMessageBox.Yes|QMessageBox.No,QMessageBox.No)
        if answer==QMessageBox.Yes:
            self.lib.update(self.key,model=self.model.currentData(),lang=self.lang.currentData())
            self.pending.append((self.key,None))
            self.next_job(True)

    def delete(self):
        key = self.key
        if key==self.active:
            return
        if QMessageBox.question(self,"노트 삭제","노트와 앱에 저장된 음성을 영구 삭제할까요?\n불러온 원본 파일은 유지됩니다.",
                                QMessageBox.Yes|QMessageBox.No,QMessageBox.No)!=QMessageBox.Yes:
            return
        self.halt()
        if key==self.active:
            return
        self.pending = deque((k,p) for k,p in self.pending if k!=key)
        self.lib.delete(key)
        self.home()

    def export(self,kind):
        key = self.key
        n = self.lib.get(key)
        lines = self.lib.lines(key)
        if kind=="wav" and not n["duration"]:
            self.warn("저장된 음성이 없습니다.")
            return
        if kind=="srt" and not lines:
            self.warn("자막으로 저장할 문장이 없습니다.")
            return
        base = re.sub(r'[<>:"/\\|?*]',"_",n["title"])
        file,_ = QFileDialog.getSaveFileName(self,"내보내기",base+"."+kind,f"{kind.upper()} (*.{kind})")
        if not file:
            return
        try:
            target = Path(file)
            if target.resolve().is_relative_to(self.lib.root.resolve()):
                self.warn("앱의 내부 저장 폴더 밖에 저장하세요.")
                return
            if kind=="wav":
                export_audio(self.lib.path(key),target)
            else:
                target.write_text(render(n,lines,kind),encoding="utf-8-sig")
            self.status.setText("저장 완료")
        except Exception as e:
            self.warn(str(e))

    def closeEvent(self,event):
        if self.capture:
            event.ignore()
            self.reveal()
            self.warn("녹음을 종료한 뒤 닫아 주세요.")
            return
        if self.active:
            event.ignore()
            self.warn("진행 중인 전사를 완료하거나 중단한 뒤 닫아 주세요.")
            return
        self.save_title()
        self.halt()
        self.audio.terminate()
        self.lib.db.close()
        event.accept()


def main():
    QApplication.setAttribute(Qt.AA_EnableHighDpiScaling)
    QApplication.setAttribute(Qt.AA_UseHighDpiPixmaps)
    app = QApplication(sys.argv)
    app.setApplicationName("소리노트")
    app.setStyle("Fusion")
    ico = Path(__file__).with_name("sori.ico")
    app.setWindowIcon(QIcon(str(ico)) if ico.exists() else icon("wave",TEAL,64))
    ROOT.mkdir(parents=True,exist_ok=True)
    lock = QLockFile(str(ROOT/"app.lock"))
    if not lock.tryLock(0):
        QMessageBox.information(None,"소리노트","이미 실행 중입니다. 작업 표시줄에서 소리노트를 열어 주세요.")
        return
    window = Window()
    window.show()
    files = [Path(p) for p in sys.argv[1:] if Path(p).is_file() and ("*"+Path(p).suffix.lower()) in FORMATS.split()]
    if files:
        window.enqueue(files)
    app.exec_()


if __name__=="__main__":
    main()
