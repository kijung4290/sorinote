"""Electron 전용 음성 엔진. 표준 입출력으로만 데스크톱 프로세스와 통신한다."""
import datetime
import json
import math
import os
import sys
import threading
import time
from collections import deque
from pathlib import Path

import engine
import speech_models
import PyQt5
if not getattr(sys, "frozen", False):
    os.environ["QT_PLUGIN_PATH"] = str(Path(PyQt5.__file__).parent / "Qt5" / "plugins")
from PyQt5.QtCore import QLockFile, QSettings, Qt, QTimer, pyqtSignal
from PyQt5.QtGui import QIcon
from PyQt5.QtWidgets import QApplication, QWidget
from notes import BPS, Library, export_audio, render, salient
from review import Review
from widgets import STYLE


def line_data(item):
    start, end, text = item
    return dict(start=start, end=end, body=text, speaker="")


class DesktopEngine(QWidget):
    incoming = pyqtSignal(object)

    def __init__(self, root, send):
        super().__init__()
        self.setStyleSheet(STYLE)
        self.send = send
        self.lib = Library(root)
        self.settings = QSettings(str(root / "options.ini"), QSettings.IniFormat)
        try:
            self.speed = self.settings.value("speed", 1., type=float)
        except (TypeError, ValueError):
            self.speed = 1.
        if self.speed not in engine.SPEEDS:
            self.speed = 1.
        self.store = root / "models"
        self.download = None
        self.audio = None
        self.devices = {}
        self.probe = None
        self.watch = QTimer(self)
        self.watch.timeout.connect(self.check_input)
        self.last_input = 0
        self.pending = deque()
        self.active = self.capture = self.job = self.player = self.key = None
        self.reviewing = False
        self.progress = ""
        self.preview = []
        self.elapsed = 0
        self.incoming.connect(self.receive, Qt.QueuedConnection)

    def emit(self, kind, **data):
        self.send(dict(type=kind, **data))

    def activity(self, message):
        self.progress = message
        self.emit("activity", id=self.active, progress=message, pending=len(self.pending),
                  recording=bool(self.capture), paused=bool(self.capture and self.capture.paused))

    def options(self, data):
        model, lang = data["model"], data["lang"]
        if model not in speech_models.CATALOG or lang not in ("ko", "", "en", "ja", "zh"):
            raise ValueError("전사 옵션을 확인하세요.")
        if speech_models.locate(model, self.store)[0] is None:
            raise ValueError(f"{speech_models.CATALOG[model]['name']} 모델을 먼저 내려받으세요.")
        return model, lang

    def selected(self):
        """저장한 모델이 삭제됐거나 설정이 손상됐으면 내장 모델로 돌아간다."""
        # 손상된 설정 파일에서는 문자열 대신 목록이 나올 수 있다.
        settings = {k: str(self.settings.value(k, default)) for k, default in (("model", "small"), ("lang", "ko"))}
        try:
            self.options(settings)
        except ValueError:
            settings["model"] = "small"
            if settings["lang"] not in ("ko", "", "en", "ja", "zh"):
                settings["lang"] = "ko"
        return settings

    def models(self):
        return speech_models.describe(self.store, self.download.model if self.download else None)

    def models_changed(self):
        self.emit("models", models=self.models(), model=self.selected()["model"])

    def start_download(self, model):
        if model not in speech_models.CATALOG:
            raise ValueError("지원하지 않는 모델입니다.")
        if self.download:
            raise ValueError("다른 모델을 받고 있습니다. 끝난 뒤 다시 시도하세요.")
        if speech_models.locate(model, self.store)[0]:
            raise ValueError("이미 사용할 수 있는 모델입니다.")
        job = self.download = speech_models.Download(model, self.store)
        job.progress.connect(self.download_progress)
        job.finished.connect(self.download_done)
        self.report_download(job, "downloading", speech_models.partial_bytes(model, self.store))
        self.models_changed()
        job.start()

    def report_download(self, job, state, received, message=""):
        self.emit("modelProgress", id=job.model, state=state, received=received, total=job.total, message=message)

    def download_progress(self, received):
        job = self.download
        if job and self.sender() is job and not job.stop.is_set():
            self.report_download(job, "downloading", received)

    def download_done(self):
        if not self.download or self.sender() is not self.download:
            return
        job, self.download = self.download, None
        name = speech_models.CATALOG[job.model]["name"]
        if job.installed:
            self.report_download(job, "done", job.total, f"{name} 모델을 사용할 수 있습니다.")
        elif job.stop.is_set():
            self.report_download(job, "cancelled", 0, "모델 받기를 취소했습니다.")
        else:
            self.report_download(job, "error", speech_models.partial_bytes(job.model, self.store), job.error)
        self.models_changed()

    def stop_download(self):
        """받은 부분을 남기고 멈춘다. 다음 실행에서 이어받을 수 있다."""
        if self.download:
            job, self.download = self.download, None
            job.stop.set()
            job.wait()

    def delete_model(self, model):
        if self.download and self.download.model == model:
            raise ValueError("모델 받기를 먼저 취소하세요.")
        keys = [key for key, _ in self.pending]
        if self.active:
            keys.append(self.active)
        if any(self.lib.get(key)["model"] == model for key in keys):
            raise ValueError("녹음·전사에 사용 중인 모델입니다. 작업이 끝난 뒤 삭제하세요.")
        if engine.Recognizer.size == model:
            engine.Recognizer.unload()
        try:
            speech_models.remove(model, self.store)
        finally:
            self.settings.setValue("model", self.selected()["model"])
            self.models_changed()

    def scan(self):
        self.stop_probe()
        if not self.capture and not self.player:
            if self.audio:
                self.audio.terminate()
            self.audio = None
            self.devices = {}
            try:
                self.audio = engine.pa.PyAudio()
                self.devices = {int(d["index"]): d for d in engine.inputs(self.audio)}
            except (OSError, RuntimeError):
                self.emit("error", message="오디오 장치를 확인하세요. 파일 전사는 사용할 수 있습니다.")
        return [dict(index=i, name=d["name"].replace(" [Loopback]", ""), loopback=d["isLoopbackDevice"])
                for i, d in self.devices.items()]

    def start_probe(self, device):
        if self.capture or self.player or self.probe or device not in self.devices:
            raise ValueError("입력 장치와 진행 중인 작업을 확인하세요.")
        job = self.probe = engine.InputProbe(self.audio, self.devices[device])
        job.level.connect(self.probe_level)
        job.finished.connect(self.probe_finished)
        self.emit("probe", active=True, level=0, remaining=5, message="5초 동안 소리 크기를 확인합니다.")
        job.start()

    def probe_level(self, peak, remaining):
        if self.probe and self.sender() is self.probe:
            self.emit("probe", active=True, remaining=remaining, level=min(255, int(math.sqrt(peak/32768)*255)),
                      message="소리가 들어옵니다." if peak > engine.SIGNAL_THRESHOLD else "입력 신호 확인 중")

    def stop_probe(self):
        if self.probe:
            job, self.probe = self.probe, None
            job.stop.set()
            job.wait()
            self.emit("probe", active=False, level=0, remaining=0, message="입력 테스트를 중지했습니다.")

    def probe_finished(self):
        if not self.probe or self.sender() is not self.probe:
            return
        job, self.probe = self.probe, None
        if job.error:
            message = job.error
        elif job.maximum > engine.SIGNAL_THRESHOLD:
            message = "소리가 정상적으로 들어옵니다."
        elif job.device["isLoopbackDevice"]:
            message = "소리가 감지되지 않았습니다. 선택한 장치에서 소리를 재생하고 다시 확인하세요."
        else:
            message = "소리가 감지되지 않았습니다. 마이크 음소거와 입력 장치를 확인하세요."
        self.emit("probe", active=False, level=0, remaining=0, message=message)

    def dispatch(self, method, data):
        if method == "quit":
            if self.active or self.reviewing:
                raise ValueError("녹음·전사 또는 기록 검토를 마친 뒤 닫아 주세요.")
            self.stop_probe()
            self.halt()
            self.stop_download()
            QTimer.singleShot(0, QApplication.instance().quit)
            return True
        if self.reviewing:
            raise ValueError("열린 기록 검토 창을 먼저 닫아 주세요.")
        if method == "init":
            return dict(**self.selected(), devices=self.scan(), speed=self.speed, models=self.models())
        if method == "settings":
            for k, value in zip(("model", "lang"), self.options(data)):
                self.settings.setValue(k, value)
        elif method == "models":
            return self.models()
        elif method == "modelDownload":
            self.start_download(data["model"])
        elif method == "modelDownloadCancel":
            if self.download:
                self.download.cancel()
        elif method == "modelDelete":
            self.delete_model(data["model"])
        elif method == "devices":
            return self.scan()
        elif method == "probe":
            self.start_probe(data["device"])
        elif method == "probeStop":
            self.stop_probe()
        elif method == "speed":
            speed = data["speed"]
            if isinstance(speed, bool) or speed not in engine.SPEEDS:
                raise ValueError("지원하지 않는 재생 속도입니다.")
            if speed != self.speed:
                self.speed = float(speed)
                self.settings.setValue("speed", self.speed)
                if self.player and not self.player.ended:
                    self.seek(self.player.pos)
            return self.speed
        elif method == "list":
            return self.lib.browse(data.get("query", ""))
        elif method == "enqueue":
            if self.capture:
                raise ValueError("녹음을 먼저 종료하세요.")
            model, lang = self.options(data)
            paths = [Path(p) for p in data["paths"]]
            if not paths or not all(p.is_file() for p in paths):
                raise ValueError("음성 또는 영상 파일을 확인하세요.")
            self.stop_probe()
            keys = [self.lib.create(p.stem, model, lang) for p in paths]
            self.pending.extend(zip(keys, paths))
            if self.active:
                self.activity(self.progress)
                self.emit("changed", id=keys[0])
            else:
                self.next_job()
            return keys[0]
        elif method == "record":
            if self.active or data["device"] not in self.devices:
                raise ValueError("진행 중인 작업과 녹음 장치를 확인하세요.")
            model, lang = self.options(data)
            self.stop_probe()
            self.halt()
            title = datetime.datetime.now().strftime("녹음  %m월 %d일  %H시 %M분")
            self.active = self.lib.create(title, model, lang, "record")
            self.preview = []
            self.elapsed = 0
            self.capture = engine.Capture(self.audio, self.devices[data["device"]], self.lib.path(self.active))
            self.capture.ready.connect(self.record_ready)
            self.capture.level.connect(self.meter)
            self.capture.finished.connect(self.capture_done)
            self.activity("녹음 장치 연결 중")
            self.emit("changed", id=self.active)
            self.capture.start()
            return self.active
        elif method in ("pause", "stop"):
            if not self.capture:
                raise ValueError("녹음이 진행 중이지 않습니다.")
            if method == "pause":
                self.capture.paused = not self.capture.paused
                self.last_input = time.monotonic()
                self.activity("일시 정지" if self.capture.paused else "녹음 중")
                return self.capture.paused
            self.watch.stop()
            self.capture.stop.set()
            self.activity("녹음 저장 중")
        elif method == "cancel":
            if self.job and not self.capture:
                self.job.stop.set()
                self.activity("중단하는 중")
        elif method == "halt":
            self.halt()
        else:
            return self.note_command(method, data)
        return True

    def note_command(self, method, data):
        key = data["id"]
        note = self.lib.get(key)
        if note is None:
            raise ValueError("기록을 찾을 수 없습니다.")
        if method == "get":
            active = key == self.active
            marks = json.loads(note["marks"])
            lines = self.preview if active else [dict(row) for row in self.lib.lines(key)]
            result = dict(note)
            result.update(marks=marks, pinned=bool(note["pinned"]), peaks=list(note["peaks"]), lines=lines,
                          highlights=[] if active else salient(lines, marks))
            if active and self.capture:
                result["duration"] = self.elapsed
            return result
        if method == "pin":
            if not isinstance(data.get("pinned"), bool):
                raise ValueError("고정 여부를 확인하세요.")
            self.lib.pin(key, data["pinned"])
            return data["pinned"]
        if method == "save":
            if "title" in data:
                self.lib.update(key, title=data["title"].strip() or "제목 없는 기록")
            if "memo" in data:
                self.lib.update(key, memo=data["memo"])
            return True
        if method == "mark":
            duration = self.elapsed if self.capture and key == self.active else note["duration"]
            pos = round(max(0, min(float(data["position"]), duration)), 2)
            marks = json.loads(note["marks"])
            found = next((n for n in marks if abs(n-pos) < .5), None)
            if found is None:
                marks = sorted([*marks, pos])
            else:
                marks.remove(found)
            self.lib.update(key, marks=json.dumps(marks))
            return marks
        if method == "play":
            if self.capture or not note["duration"]:
                raise ValueError("재생할 수 있는 음성이 없습니다.")
            self.stop_probe()
            self.key = key
            self.seek(data["position"], True)
            return True
        if key == self.active or (note["state"] == "waiting" and method != "delete"):
            raise ValueError("전사가 끝난 뒤 다시 시도하세요.")
        if method == "edit":
            self.lib.edit(key, data["start"], data["speaker"], data["body"])
        elif method == "delete":
            self.halt()
            self.pending = deque(item for item in self.pending if item[0] != key)
            self.lib.delete(key)
            if self.active:
                self.activity(self.progress)
        elif method == "retry":
            if self.active or not self.lib.path(key).is_file():
                raise ValueError("다른 작업이 진행 중이거나 음성이 없습니다.")
            model, lang = self.options(data)
            self.halt()
            self.lib.update(key, model=model, lang=lang)
            self.pending.append((key, None))
            self.next_job()
        elif method == "review":
            if self.capture:
                raise ValueError("녹음을 먼저 종료하세요.")
            self.stop_probe()
            self.halt()
            self.key = key
            self.reviewing = True
            try:
                dialog = Review(self)
                dialog.setWindowFlag(Qt.WindowStaysOnTopHint, True)
                dialog.exec_()
                dialog.deleteLater()
            finally:
                self.halt()
                self.reviewing = False
        elif method == "copy":
            return "\n".join(f"{r['speaker']} {r['body']}".strip() for r in self.lib.lines(key))
        elif method == "export":
            target = Path(data["target"]).resolve()
            kind = data["kind"]
            if (target.is_relative_to(self.lib.root.resolve()) or kind not in ("txt", "md", "wav", "srt")
                    or target.suffix.lower() != "." + kind):
                raise ValueError("앱 저장 폴더 외부에 올바른 확장자로 저장하세요.")
            lines = self.lib.lines(key)
            if kind == "wav":
                if not note["duration"]:
                    raise ValueError("저장된 음성이 없습니다.")
                export_audio(self.lib.path(key), target)
            elif kind == "srt" and not lines:
                raise ValueError("자막으로 저장할 문장이 없습니다.")
            else:
                target.write_text(render(note, lines, kind), encoding="utf-8-sig")
        else:
            raise ValueError("지원하지 않는 기능입니다.")
        return True

    def next_job(self):
        self.preview = []
        if not self.pending:
            self.active = None
            self.activity("")
            return
        self.active, path = self.pending.popleft()
        self.lib.update(self.active, state="decode" if path else "run", error="")
        self.start_job(path)

    def start_job(self, path=None, live=False):
        n = self.lib.get(self.active)
        r = self.job = engine.Recognizer(self.lib.path(self.active), "base" if live else n["model"],
                                         n["lang"], path, live, self.store)
        r.converted.connect(self.converted)
        if not live:
            r.progress.connect(self.activity)
        r.line.connect(self.new_line)
        r.finished.connect(self.job_done)
        self.activity("녹음 중" if live else "전사 준비 중")
        self.emit("changed", id=self.active)
        r.start()

    def converted(self, duration, peaks):
        self.lib.update(self.active, state="run", duration=duration, peaks=peaks)
        self.emit("changed", id=self.active)

    def new_line(self, item):
        line = line_data(item)
        self.preview.append(line)
        self.emit("line", id=self.active, line=line)

    def job_done(self):
        r, self.job = self.job, None
        if r.live:
            if not self.capture:
                self.after_capture()
            elif r.error:
                self.activity("미리보기 실패 · 녹음 종료 후 다시 전사합니다.")
            return
        key = self.active
        state, reason = "done", ""
        if r.stop.is_set():
            state, reason = "stopped", "전사를 중단했습니다." if r.decoded else "파일을 다시 불러오세요."
        elif r.error or not r.result:
            state, reason = "error", r.error or "인식한 말소리가 없습니다. 음성과 언어를 확인하세요."
        if state == "done" or (r.result and not self.lib.lines(key)):
            self.lib.replace(key, r.result)
        self.lib.update(key, state=state, error=(self.lib.get(key)["error"]+" "+reason).strip())
        self.emit("changed", id=key)
        self.next_job()

    def record_ready(self):
        if not self.capture.stop.is_set():
            self.start_job(live=True)
            self.last_input = time.monotonic()
            self.watch.start(1000)

    def check_input(self):
        if not self.capture or self.capture.paused or self.capture.stop.is_set():
            return
        if time.monotonic() - self.last_input >= 5:
            message = "입력 신호가 약합니다 · 장치를 확인하세요"
        else:
            message = "녹음 중" if self.job else "미리보기 실패 · 녹음 종료 후 다시 전사합니다."
        if self.progress != message:
            self.activity(message)

    def meter(self, elapsed, peak):
        if peak > engine.SIGNAL_THRESHOLD:
            self.last_input = time.monotonic()
        self.elapsed = elapsed
        self.emit("meter", id=self.active, elapsed=elapsed, level=min(255, int(math.sqrt(peak/32768)*255)))

    def capture_done(self):
        self.watch.stop()
        self.lib.update(self.active, error=self.capture.error)
        self.capture = None
        if self.job:
            self.job.stop.set()
        else:
            self.after_capture()

    def after_capture(self):
        path = self.lib.path(self.active)
        if not path.exists() or not path.stat().st_size:
            reason = self.lib.get(self.active)["error"] or "녹음한 소리가 없습니다. 입력 장치를 확인하세요."
            self.lib.update(self.active, state="error", error=reason)
            self.emit("changed", id=self.active)
            self.next_job()
            return
        self.preview = []
        self.lib.update(self.active, state="run", duration=path.stat().st_size/BPS)
        self.start_job()

    def halt(self):
        if self.player:
            player, self.player = self.player, None
            player.stop.set()
            player.wait()
            self.emit("position", id=player.note_id, position=0 if player.ended else player.pos, playing=False)

    def seek(self, pos, play=True):
        self.halt()
        duration = self.lib.get(self.key)["duration"]
        if not play or self.capture or not duration:
            return
        start = max(0, float(pos)) if pos < duration else 0
        p = self.player = engine.Playback(self.audio, self.lib.path(self.key), start, self.speed)
        p.note_id = self.key
        p.position.connect(self.position)
        p.finished.connect(self.play_done)
        p.start()

    def position(self, pos):
        if self.player and self.sender() is self.player:
            self.emit("position", id=self.player.note_id, position=pos, playing=True)

    def play_done(self):
        if self.player and self.sender() is self.player:
            if self.player.error:
                self.emit("error", message=self.player.error)
            self.halt()

    def receive(self, request):
        if request is None:
            QApplication.instance().quit()
            return
        try:
            result = self.dispatch(request["method"], request.get("data", {}))
            self.send(dict(seq=request["seq"], result=result))
        except Exception as exc:
            self.send(dict(seq=request["seq"], error=str(exc)[:350]))

    def shutdown(self):
        self.watch.stop()
        self.stop_probe()
        self.halt()
        self.stop_download()
        for worker in (self.capture, self.job):
            if worker:
                worker.stop.set()
                worker.wait()
        if self.audio:
            self.audio.terminate()
        self.lib.db.close()
        self.settings.sync()


def main():
    output = sys.stdout.buffer
    sys.stdout = sys.stderr

    def send(message):
        try:
            output.write(json.dumps(message, ensure_ascii=False).encode("utf-8") + b"\n")
            output.flush()
        except (BrokenPipeError, OSError):
            app.quit()

    QApplication.setAttribute(Qt.AA_EnableHighDpiScaling)
    app = QApplication([sys.argv[0]])
    app.setQuitOnLastWindowClosed(False)
    app.setStyle("Fusion")
    app.setWindowIcon(QIcon(str(Path(__file__).with_name("sori.ico"))))
    root = Path(os.environ["LOCALAPPDATA"]) / "SoriNote"
    root.mkdir(parents=True, exist_ok=True)
    lock = QLockFile(str(root / "app.lock"))
    if not lock.tryLock(0):
        send(dict(type="fatal", message="기존 소리노트를 먼저 닫고 다시 실행하세요."))
        return
    service = DesktopEngine(root, send)

    def read():
        try:
            for line in sys.stdin.buffer:
                service.incoming.emit(json.loads(line))
        finally:
            service.incoming.emit(None)

    threading.Thread(target=read, daemon=True).start()
    send(dict(type="ready"))
    app.exec_()
    service.shutdown()
    lock.unlock()


if __name__ == "__main__":
    main()
