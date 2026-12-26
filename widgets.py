from PyQt5.QtCore import Qt, QRectF, QSize, pyqtSignal
from PyQt5.QtGui import QColor, QPainter, QPen, QIcon, QPixmap, QFont, QPolygonF
from PyQt5.QtSvg import QSvgRenderer
from PyQt5.QtWidgets import (QFrame, QHBoxLayout, QVBoxLayout, QLabel, QPushButton,
                             QWidget, QStyledItemDelegate, QPlainTextEdit)
from notes import STATUS,stamp


INK = "#162F35"
TEAL = "#00796B"
MINT = "#70E4C2"
MUTED = "#586F76"
CORAL = "#FF836B"
PATHS = {
    "add":"M5 12h14M12 5v14",
    "search":"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
    "mic":"M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3",
    "folder":"M2 19V5q0-1 1-1h6l3 3h9q1 0 1 1v11q0 1-1 1H3q-1 0-1-1ZM3 10h18",
    "safe":"M12 2l8 3v6q0 7-8 11-8-4-8-11V5ZM8 11l3 3 5-5",
    "out":"M4 15v5h16v-5M12 3v13M7 11l5 5 5-5",
    "flag":"M6 21V4h13l-3 5 3 5H6",
    "more":"M5 12h.5M12 12h.5M19 12h.5",
    "play":"M7 4l12 8-12 8Z",
    "pause":"M8 5v14M16 5v14",
    "stop":"M6 6h12v12H6Z",
    "copy":"M9 9h12v12H9ZM5 15H3V3h12v2",
    "refresh":"M20 10a8 8 0 1 0 0 5M20 4v6h-6",
    "wave":"M3 10v4M7 6v12M12 3v18M17 8v8M21 10v4",
    "trash":"M4 6h16M10 3h4M6 6l1 15h10l1-15M10 10v7m4-7v7",
}


def icon(name,color=INK,size=20):
    fill = color if name in ("play","stop") else "none"
    width = 3 if name in ("more","pause") else 1.8
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="{PATHS[name]}" stroke="{color}" fill="{fill}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    pix = QPixmap(size*2,size*2)
    pix.fill(Qt.transparent)
    p = QPainter(pix)
    QSvgRenderer(svg.encode()).render(p)
    p.end()
    pix.setDevicePixelRatio(2)
    return QIcon(pix)


def layout(parent=None,vertical=False,pad=(0,0,0,0),gap=10):
    box = (QVBoxLayout if vertical else QHBoxLayout)(parent)
    box.setContentsMargins(*pad)
    box.setSpacing(gap)
    return box


def label(text,name=""):
    w = QLabel(text)
    w.setTextFormat(Qt.PlainText)
    w.setObjectName(name)
    return w


def button(text,fn,name="",symbol="",tip=""):
    b = QPushButton(text)
    b.setObjectName(name)
    b.setCursor(Qt.PointingHandCursor)
    if symbol:
        b.setIcon(icon(symbol,"white" if name in ("primary","stop") else INK))
        b.setIconSize(QSize(18,18))
    if fn:
        b.clicked.connect(fn)
    if tip:
        b.setToolTip(tip)
        b.setAccessibleName(tip)
    return b


def panel(name):
    w = QFrame()
    w.setObjectName(name)
    return w


class Tape(QWidget):
    """빈 테이프 모양의 파일 드롭 안내."""
    def __init__(self):
        super().__init__()
        self.setFixedSize(260,132)

    def paintEvent(self,event):
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        p.translate(130,68)
        p.rotate(-6)
        def rect(x,y,w,h,r,c):
            p.setPen(Qt.NoPen)
            p.setBrush(QColor(c))
            p.drawRoundedRect(QRectF(x,y,w,h),r,r)
        rect(-80,-47,160,101,12,"#C2E9DC")
        rect(-80,-53,160,101,12,INK)
        rect(-72,-45,144,71,7,"#B2F4D9")
        rect(-72,-6,144,17,0,"#40BB9B")
        rect(-49,-18,98,37,19,INK)
        rect(-17,-5,34,11,3,"#48696A")
        for x in [-30,30]:
            rect(x-12,-12,24,24,12,"white")
            rect(x-6,-6,12,12,6,TEAL)
        rect(-48,33,96,11,4,"#35565B")
        rect(-60,-36,36,6,3,CORAL)
        rect(-16,-35,75,3,1,TEAL)
        for i,h in enumerate([6,17,10,27,12,7]):
            rect(91+6*i,-h/2,3,h,1.5,TEAL)
            rect(-95-6*i,-h/2,3,h,1.5,TEAL)


class Wave(QWidget):
    seek = pyqtSignal(float)
    def __init__(self):
        super().__init__()
        self.setMinimumHeight(62)
        self.setCursor(Qt.PointingHandCursor)
        self.reset()

    def reset(self,peaks=b"",duration=0,marks=None):
        self.peaks,self.duration,self.marks = peaks,duration,marks or []
        self.pos = 0
        self.update()

    def paintEvent(self,event):
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        w,h = self.width(),self.height()
        x = self.pos/max(.001,self.duration)*w
        count = max(1,w//5)
        n = len(self.peaks)
        for i in range(count):
            a,b = i*n//count,(i+1)*n//count
            v = max(self.peaks[a:max(a+1,b)],default=0)
            length = max(3,(h-8)*v/255)
            p.setBrush(QColor(MINT if i*5<=x else "#628287"))
            p.setPen(Qt.NoPen)
            p.drawRoundedRect(QRectF(i*5,(h-length)/2,3,length),1.5,1.5)
        p.setPen(QPen(QColor("white"),2))
        p.drawLine(int(x),0,int(x),h)
        for m in self.marks:
            t = int(m/max(.001,self.duration)*(w-2))
            p.setPen(QPen(QColor(CORAL),2))
            p.drawLine(t,0,t,h)

    def mousePressEvent(self,e):
        self.seek.emit(self.duration*e.x()/self.width())


class NoteDelegate(QStyledItemDelegate):
    def sizeHint(self,option,index):
        return QSize(160,70)

    def paint(self,p,opt,index):
        p.save()
        n = index.data(Qt.UserRole)
        r = opt.rect.adjusted(0,2,0,-2)
        p.setRenderHint(QPainter.Antialiasing)
        selected = opt.state & opt.widget.style().State_Selected
        hover = opt.state & opt.widget.style().State_MouseOver
        if selected or hover:
            p.setPen(Qt.NoPen)
            p.setBrush(QColor("#D4EFE7" if selected else "#E4EFEC"))
            p.drawRoundedRect(r,9,9)
        p.setPen(QColor(TEAL if selected else INK))
        font = QFont("맑은 고딕")
        font.setBold(True)
        font.setPixelSize(14)
        p.setFont(font)
        title = p.fontMetrics().elidedText(n["title"],Qt.ElideRight,r.width()-28)
        p.drawText(r.adjusted(13,7,-12,-30),Qt.AlignVCenter,title)
        font.setBold(False)
        font.setPixelSize(12)
        p.setFont(font)
        p.setPen(QColor(MUTED))
        info = stamp(n["duration"]) if n["state"]=="done" else STATUS[n["state"]]
        p.drawText(r.adjusted(13,31,-12,-6),Qt.AlignVCenter,n["created"]+"   ·   "+info)
        p.restore()


class TextDelegate(QStyledItemDelegate):
    def createEditor(self,parent,option,index):
        edit = QPlainTextEdit(parent)
        edit.setTabChangesFocus(True)
        return edit

    def setEditorData(self,editor,index):
        editor.setPlainText(index.data())

    def setModelData(self,editor,model,index):
        model.setData(index," ".join(editor.toPlainText().splitlines()).strip())


STYLE = """
QWidget {font-family:"Malgun Gothic";font-size:14px;color:#162F35}
QMainWindow, #main {background:white}
#side {background:#F2F7F6;border-right:1px solid #DDE9E5}
#brand {font-size:21px;font-weight:bold;letter-spacing:-1px}
#caption {font-size:12px;color:#586F76;font-weight:bold}
#title {font-size:26px;font-weight:bold;border:0;padding:4px 0}
#hero {font-size:28px;font-weight:bold;letter-spacing:-1px}
#muted {font-size:13px;color:#586F76}
#safe {font-size:13px;color:#00796B;font-weight:bold}
#drop {background:#F7FCFA;border:2px dashed #B7DBD0;border-radius:18px}
#drop[active="true"] {background:#DCF7EB;border-color:#00796B}
#player {background:#162F35;border-radius:14px}
#clock {color:white;font:16px Consolas}
#status {color:#00796B;font-weight:bold}
#alert {color:#AC3D27;font-size:13px}
QPushButton {padding:8px 12px;border-radius:8px;background:white;border:1px solid #D5E2E0;font-weight:bold}
QPushButton:hover,QPushButton:checked {background:#E7F5F1}
QPushButton:pressed {background:#D2EDE5}
QPushButton#primary {background:#00796B;color:white;border:1px solid #00796B}
QPushButton#primary:hover {background:#00695C}
QPushButton#stop {background:#B33B30;color:white;border:none}
QPushButton#stop:hover {background:#942A22}
QPushButton#ghost {border:none;background:transparent;padding:7px}
QPushButton#ghost:hover {background:#DDEFEA}
QPushButton#inside {background:#2D4A50;color:white;border:none;padding:7px}
QPushButton#inside:hover {background:#436168}
QPushButton#play {background:#70E4C2;border:none;border-radius:20px;padding:0}
QPushButton#play:hover {background:#A3F7DE}
QPushButton:disabled,QPushButton#primary:disabled {background:#E6EEEC;color:#83938F;border:none}
QPushButton::menu-indicator {width:0}
QLineEdit,QPlainTextEdit,QComboBox {border:1px solid #D7E4DF;background:white;border-radius:8px;padding:8px;selection-background-color:#00796B}
QLineEdit:focus,QPlainTextEdit:focus,QComboBox:focus {border-color:#008F77}
QComboBox {font-size:13px;padding:7px 10px}
QComboBox QAbstractItemView {background:white;selection-background-color:#DBF3EB;selection-color:#162F35}
QListWidget,QTableWidget {border:none;background:transparent;outline:none}
QTableWidget {font-size:15px;selection-background-color:#E7F7F1;selection-color:#162F35}
QTableWidget::item {padding:6px 4px;border-bottom:1px solid #E7EFEC}
QTableWidget::item:hover {background:#F1F9F6}
QHeaderView::section {background:#F4F8F7;text-align:left;border:none;font-weight:bold;color:#586F76;font-size:12px;padding:8px}
QTabWidget::pane {border:none;border-top:1px solid #DDE9E5;top:-1px}
QTabBar::tab {padding:10px 15px;font-weight:bold;color:#586F76;border-bottom:3px solid transparent}
QTabBar::tab:selected {color:#00796B;border-bottom-color:#00796B}
QMenu {background:white;padding:5px;border:1px solid #D7E4DF}
QMenu::item {padding:8px 16px}
QMenu::item:selected {background:#E7F5F1}
QScrollBar:vertical {background:transparent;width:10px}
QScrollBar::handle:vertical {background:#C5D8D3;border-radius:5px;min-height:24px}
QScrollBar::add-line:vertical,QScrollBar::sub-line:vertical {height:0}
"""
