"""오디오 입출력과 오프라인 전사. UI 스레드에서 추론을 실행하지 않는다."""
import os
import queue
import sys
import threading
import time
from fractions import Fraction
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
# Windows에서 다른 오디오 DLL보다 먼저 로드해야 추론 초기화 충돌을 피할 수 있다.
import ctranslate2
import onnxruntime
onnxruntime.disable_telemetry_events()
import av
import numpy as np
import pyaudiowpatch as pa
from PyQt5.QtCore import QThread, pyqtSignal
from notes import RATE, BPS

SPEEDS = (.75, 1., 1.25, 1.5, 2.)
SIGNAL_THRESHOLD = 120


def model_dir(size):
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).parent))
    cache = Path.home()/".cache"/"huggingface"/"hub"/("models--Systran--faster-whisper-"+size)/"snapshots"
    for path in [base/"models"/size, *cache.glob("*")]:
        if all((path / f).is_file() for f in ("model.bin","tokenizer.json","config.json","vocabulary.txt")):
            return path
    raise FileNotFoundError(f"{size} 음성 모델을 찾을 수 없습니다.")


def inputs(audio):
    result = []
    for i in range(audio.get_device_count()):
        d = audio.get_device_info_by_index(i)
        if d["maxInputChannels"] and (d["isLoopbackDevice"] or audio.get_host_api_info_by_index(d["hostApi"])["type"] == pa.paWASAPI):
            result.append(d)
    if all(d["isLoopbackDevice"] for d in result):
        try:
            result.insert(0, audio.get_default_input_device_info())
        except OSError:
            pass
    # 같은 종류의 장치 안에서는 Windows의 기본 장치를 먼저 제시한다.
    defaults = set()
    try:
        defaults.add(audio.get_host_api_info_by_type(pa.paWASAPI)["defaultInputDevice"])
        defaults.add(audio.get_default_wasapi_loopback()["index"])
    except (AttributeError, OSError, LookupError):
        pass
    return sorted(result, key=lambda d:(d["isLoopbackDevice"], d["index"] not in defaults))


def resampler():
    return av.AudioResampler(format="s16", layout="mono", rate=RATE)


def convert(source, dest, cancel):
    # 파일 객체로 열고 플레이리스트가 외부 리소스를 요청하지 못하게 한다.
    with source.open("rb") as f, av.open(f,options={"protocol_whitelist":"pipe"}) as media:
        if not media.streams.audio:
            raise ValueError("오디오 트랙이 없습니다.")
        converter = resampler()
        with dest.open("wb") as out:
            for frame in media.decode(audio=0):
                if cancel.is_set():
                    return
                frame.pts = None
                for block in converter.resample(frame):
                    out.write(block.to_ndarray().tobytes())
            for block in converter.resample(None):
                out.write(block.to_ndarray().tobytes())
            if not out.tell():
                raise ValueError("비어 있는 오디오입니다.")


def waveform(path):
    # 최대 약 1,200개 막대. 긴 음성도 한 번에 메모리로 읽지 않는다.
    n = path.stat().st_size//2
    step = max(1, (n+1199)//1200)
    result = bytearray()
    with path.open("rb") as f:
        while data := f.read(step*2*32):
            samples = np.abs(np.frombuffer(data,"<i2").astype(np.int32))
            peaks = np.maximum.reduceat(samples,np.arange(0,len(samples),step))
            result.extend((np.sqrt(peaks/32768)*255).astype(np.uint8).tobytes())
    return bytes(result)


def input_stream(audio, device, receive):
    rate = int(device["defaultSampleRate"])
    return audio.open(format=pa.paInt16, channels=int(device["maxInputChannels"]), rate=rate,
                      input=True, input_device_index=device["index"], frames_per_buffer=rate//20,
                      stream_callback=receive)


class InputProbe(QThread):
    """열린 장치에서 신호 크기만 읽는다. 무음인 PC 소리 장치에서도 5초에 끝난다."""
    level = pyqtSignal(int, int)

    def __init__(self, audio, device, seconds=5):
        super().__init__()
        self.audio, self.device = audio, device
        self.seconds = seconds
        self.stop = threading.Event()
        self.peak = self.maximum = 0
        self.error = ""

    def run(self):
        def receive(data, count, clock, flags):
            if data:
                samples = np.frombuffer(data, "<i2").reshape(-1, channels)
                mono = samples.mean(axis=1) if channels > 1 else samples[:, 0].astype(np.int32)
                self.peak = int(np.abs(mono).max())
                self.maximum = max(self.maximum, self.peak)
            return None, pa.paContinue

        stream = None
        try:
            channels = int(self.device["maxInputChannels"])
            stream = input_stream(self.audio, self.device, receive)
            deadline = time.monotonic() + self.seconds
            while not self.stop.wait(.05):
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    break
                if not stream.is_active():
                    raise OSError()
                self.level.emit(self.peak, int(np.ceil(remaining)))
                self.peak = 0
        except Exception:
            self.error = "장치를 열 수 없습니다. 연결 상태와 Windows의 마이크 권한을 확인하세요."
        finally:
            if stream:
                stream.close()


class Capture(QThread):
    level = pyqtSignal(float,int)
    ready = pyqtSignal()
    def __init__(self, audio, device, path):
        super().__init__()
        self.audio, self.device, self.path = audio, device, path
        self.paused = False
        self.stop = threading.Event()
        self.error = ""

    def run(self):
        d = self.device
        channels = int(d["maxInputChannels"])
        rate = int(d["defaultSampleRate"])
        frames = queue.Queue(200)
        overflow = threading.Event()

        def receive(data, count, clock, flags):
            if not self.paused:
                if flags & pa.paInputOverflow:
                    overflow.set()
                try:
                    frames.put_nowait(data)
                except queue.Full:
                    overflow.set()
                    return (None, pa.paAbort)
            return (None,pa.paContinue)

        stream = None
        try:
            conv = resampler()
            with self.path.open("wb",buffering=0) as out:
                stream = input_stream(self.audio, d, receive)
                self.ready.emit()
                while True:
                    if self.stop.is_set() and stream is not None:
                        stream.close()
                        stream = None
                    if stream is None and frames.empty():
                        break
                    if stream and not stream.is_active():
                        raise OSError("녹음 장치 연결이 끊겼습니다.")
                    try:
                        raw = frames.get(timeout=.1)
                    except queue.Empty:
                        continue
                    samples = np.frombuffer(raw,"<i2").reshape(-1,channels)
                    mono = samples.mean(axis=1,dtype=np.float32).astype("<i2")
                    frame = av.AudioFrame.from_ndarray(mono[None,:],format="s16",layout="mono")
                    frame.sample_rate = rate
                    for block in conv.resample(frame):
                        out.write(block.to_ndarray().tobytes())
                    self.level.emit(out.tell()/BPS,int(np.abs(mono.astype(np.int32)).max()))
                for block in conv.resample(None):
                    out.write(block.to_ndarray().tobytes())
                if overflow.is_set():
                    self.error = "입력 지연으로 일부 소리가 누락될 수 있습니다."
        except Exception as e:
            self.error = "녹음 장치와 저장 공간을 확인하세요. "+str(e)
        finally:
            if stream:
                stream.close()


def playback_chunks(source, speed):
    """음높이를 유지해 재생한다. 출력 길이와 관계없이 표시 시각은 원본 기준이다."""
    if speed not in SPEEDS:
        raise ValueError("지원하지 않는 재생 속도입니다.")
    if speed == 1:
        while buf := source.read(1600):
            yield buf
        return
    graph = av.filter.Graph()
    clock = Fraction(1, RATE)
    first = graph.add_abuffer(sample_rate=RATE, format="s16", layout="mono", time_base=clock)
    graph.link_nodes(first, graph.add("atempo", str(speed)), graph.add("abuffersink"))
    graph.configure()
    offset = 0
    while True:
        raw = source.read(1600)
        frame = None
        if raw:
            samples = np.frombuffer(raw, "<i2")
            frame = av.AudioFrame.from_ndarray(samples[None, :], format="s16", layout="mono")
            frame.sample_rate, frame.time_base, frame.pts = RATE, clock, offset
            offset += len(samples)
        graph.push(frame)
        while True:
            try:
                chunk = graph.pull()
            except (av.error.BlockingIOError, av.error.EOFError):
                break
            yield chunk.to_ndarray().tobytes()
        if not raw:
            break


class Playback(QThread):
    position = pyqtSignal(float)
    def __init__(self,audio,path,pos,speed=1.):
        super().__init__()
        self.audio,self.path,self.pos = audio,path,pos
        self.speed = speed
        self.stop = threading.Event()
        self.error = ""
        self.ended = False

    def run(self):
        stream = None
        try:
            with self.path.open("rb") as src:
                src.seek(int(self.pos*RATE)*2)
                stream = self.audio.open(output=True,rate=RATE,format=pa.paInt16,channels=1,frames_per_buffer=800)
                duration = self.path.stat().st_size / BPS
                origin = src.tell() / BPS
                written = 0
                for buf in playback_chunks(src, self.speed):
                    if self.stop.is_set():
                        break
                    stream.write(buf)
                    written += len(buf)
                    self.pos = min(duration, origin + written * self.speed / BPS)
                    self.position.emit(self.pos)
                else:
                    self.ended = True
                stream.stop_stream()
        except Exception as e:
            self.error = "재생 장치를 확인하세요. "+str(e)
        finally:
            if stream:
                stream.close()


def blocks(path,stop,live):
    """녹음 중에는 짧은 미리보기, 최종 전사는 약 2분 단위로 무음 경계를 찾는다."""
    with path.open("rb") as f:
        while not stop.is_set():
            pos = f.tell()
            if live and path.stat().st_size-pos < 9*BPS:
                stop.wait(.2)
                continue
            size = (12 if live else 120)*BPS
            raw = f.read(size)
            if not raw:
                return
            signal = np.frombuffer(raw,"<i2").astype(np.float32)/32768
            if len(raw)==size and path.stat().st_size>f.tell():
                tail = (2 if live else 5)*RATE
                energy = (signal[-tail:]**2).reshape(-1,1600).mean(1)
                cut = len(signal)-tail + int(energy.argmin())*1600 + 800
                f.seek(pos+cut*2)
                signal = signal[:cut]
            yield pos/BPS,signal


class Recognizer(QThread):
    progress = pyqtSignal(str)
    line = pyqtSignal(object)
    converted = pyqtSignal(float,bytes)
    cached = None
    size = None

    def __init__(self,path,size,lang,source=None,live=False):
        super().__init__()
        self.path,self.size_requested,self.lang = path,size,lang
        self.source,self.live = source,live
        self.stop = threading.Event()
        self.error = ""
        self.result = []
        self.decoded = source is None

    def run(self):
        try:
            if self.source:
                self.progress.emit("음성 변환 중")
                convert(self.source,self.path,self.stop)
                if self.stop.is_set():
                    return
                self.decoded = True
            if not self.live:
                duration = self.path.stat().st_size/BPS
                self.converted.emit(duration,waveform(self.path))
            self.progress.emit("음성 모델 준비 중")
            from faster_whisper import WhisperModel
            if Recognizer.size != self.size_requested:
                Recognizer.cached = WhisperModel(str(model_dir(self.size_requested)),
                    device="cpu",compute_type="int8",cpu_threads=min(5,os.cpu_count() or 2),
                    local_files_only=True)
                Recognizer.size = self.size_requested
            lang = self.lang or None
            for offset,samples in blocks(self.path,self.stop,self.live):
                if self.stop.is_set():
                    return
                if not self.live:
                    self.progress.emit(f"전사 중  {int(offset/duration*100)}%")
                if np.max(np.abs(samples)) < .0002:
                    continue
                segments,info = Recognizer.cached.transcribe(samples,language=lang,
                    beam_size=1 if self.live or self.size_requested=="base" else 3,
                    temperature=0.0,condition_on_previous_text=False,
                    vad_filter=True,vad_parameters={"min_silence_duration_ms":550},
                    word_timestamps=not self.live)
                if not lang and info.language_probability > .8:
                    lang = info.language
                for s in segments:
                    if self.stop.is_set():
                        return
                    start = max(offset+s.start,self.result[-1][1] if self.result else 0)
                    end = min(offset+s.end, offset+len(samples)/RATE)
                    if not s.text.strip() or end<=start:
                        continue
                    item = (start,end,s.text.strip())
                    self.result.append(item)
                    self.line.emit(item)
                    if not self.live:
                        self.progress.emit(f"전사 중  {min(99,int(end/duration*100))}%")
        except Exception as e:
            self.error = ("음성 파일을 읽지 못했습니다. " if not self.decoded else "전사 오류 · ")+str(e)
        finally:
            if not self.decoded:
                self.path.unlink(missing_ok=True)
