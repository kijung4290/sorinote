"""전사 모델 목록과 보관 위치, 사용자가 요청한 모델만 받는 다운로드.

전사는 항상 오프라인으로 실행한다. 이 모듈만 네트워크를 사용하며 녹음이나 전사문은 다루지 않는다.
"""
import errno
import hashlib
import os
import shutil
import sys
import threading
import time
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from PyQt5.QtCore import QThread, pyqtSignal

HOST = "https://huggingface.co"
CACHE = Path.home()/".cache"/"huggingface"/"hub"
CHUNK = 256*1024
RESERVE = 500*1024*1024
RETRIES = 3
RETRY_WAIT = 2
TIMEOUT = 10

# 여러 모델이 같은 파일을 사용한다.
TOKENIZER = (2203239, "fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab")
VOCABULARY = (459861, "34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913")
VOCABULARY_V3 = (1068114, "c69260f2ab26d659b7c398f9a2b2b48ed0df16c3b47d7326782fd9cba71690c1")
PREPROCESSOR_V3 = (340, "7ccc62c6f2765af1f3b46c00c9b5894426835a05021c8b9c01eecb6dfb542711")

# files는 {이름: (바이트, SHA-256)}. 리비전을 바꾸면 크기와 해시도 함께 바꿔야 한다.
CATALOG = {
    "tiny": dict(
        name="Tiny", repo="Systran/faster-whisper-tiny",
        revision="d90ca5fe260221311c53c58e660288d3deb8d356",
        files={
            "config.json": (2249, "a73a28cdfe1c43ccc7202fa333d1f89c202477271407ae9a7f19afa52039cac8"),
            "tokenizer.json": TOKENIZER,
            "vocabulary.txt": VOCABULARY,
            "model.bin": (75538270, "dcb76c6586fc06cbdac6dd21f14cfd129cc4cdd9dce19bf4ffa62e59cbe6e6d1"),
        }),
    "base": dict(
        name="Base", repo="Systran/faster-whisper-base", builtin=True,
        revision="ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66",
        files={
            "config.json": (2309, "56a6d8110d311f19c8f0471e562832c7527f146b567275bfca59fcf7c184da9a"),
            "tokenizer.json": TOKENIZER,
            "vocabulary.txt": VOCABULARY,
            "model.bin": (145217532, "d01c3014881c9c6f3133c182f3d2887eb6ca1c789a7538c5c007196857a0a6a9"),
        }),
    "small": dict(
        name="Small", repo="Systran/faster-whisper-small", builtin=True,
        revision="536b0662742c02347bc0e980a01041f333bce120",
        files={
            "config.json": (2370, "b55496ac7940a7ae47d2c01eab40edfd8701feec1229d9cce3b40014383fb828"),
            "tokenizer.json": TOKENIZER,
            "vocabulary.txt": VOCABULARY,
            "model.bin": (483546902, "3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671"),
        }),
    "medium": dict(
        name="Medium", repo="Systran/faster-whisper-medium",
        revision="08e178d48790749d25932bbc082711ddcfdfbc4f",
        files={
            "config.json": (2257, "3622a2ddc41ec0e0fd4e68c13c6830f03b90c38d89aaad184de02c8c642cf807"),
            "tokenizer.json": TOKENIZER,
            "vocabulary.txt": VOCABULARY,
            "model.bin": (1527906378, "9b45e1009dcc4ab601eff815b61d80e60ce3fd8c74c1a14f4a282258286b51ae"),
        }),
    "large-v3-turbo": dict(
        # 예전 저장소 이름으로 받은 캐시도 같은 파일이다.
        name="Large v3 Turbo", repo="dropbox-dash/faster-whisper-large-v3-turbo",
        former="mobiuslabsgmbh/faster-whisper-large-v3-turbo",
        revision="0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf",
        files={
            "config.json": (2263, "b0253ea6c0d3bea6b1e19e91a02acfd3b53f4467362efcb5a3e6b16c9b3a9b7e"),
            "tokenizer.json": (2710337, "297b13372ac43916285644fb9687add3cc62ee2a1adb60da3dc25cc94c1871fd"),
            "vocabulary.json": VOCABULARY_V3,
            "preprocessor_config.json": PREPROCESSOR_V3,
            "model.bin": (1617884929, "e76620f83d5f5b69efd3d87e3dc180c1bd21df9fbebacfd4335e5e1efcc018da"),
        }),
    "large-v3": dict(
        name="Large v3", repo="Systran/faster-whisper-large-v3",
        revision="edaa852ec7e145841d8ffdb056a99866b5f0a478",
        files={
            "config.json": (2394, "a9306624f5ec14270a014b647e5c316b6e03a662c369758d1b90697a7b0655b9"),
            "tokenizer.json": (2480617, "6d8cbd7cd0d8d5815e478dac67b85a26bbe77c1f5e0c6d76d1ce2abc0e5f21ca"),
            "vocabulary.json": VOCABULARY_V3,
            "preprocessor_config.json": PREPROCESSOR_V3,
            "model.bin": (3087284237, "69f74147e3334731bc3a76048724833325d2ec74642fb52620eda87352e3d4f1"),
        }),
}


class DownloadError(Exception):
    """사용자에게 그대로 보여 줄 수 있는 다운로드 실패 이유."""


def default_store():
    return Path(os.environ.get("LOCALAPPDATA") or Path.home())/"SoriNote"/"models"


def total_bytes(model):
    return sum(size for size, _ in CATALOG[model]["files"].values())


def part_dir(model, store):
    return Path(store)/(model+".part")


def partial_bytes(model, store):
    part = part_dir(model, store)
    return sum((part/name).stat().st_size for name in CATALOG[model]["files"] if (part/name).is_file())


def stored(model, store):
    """받은 모델은 크기까지 맞아야 사용한다. 삭제가 중간에 끊긴 폴더를 걸러 낸다."""
    path = Path(store)/model
    return all((path/name).is_file() and (path/name).stat().st_size == size
               for name, (size, _) in CATALOG[model]["files"].items())


def locate(model, store=None):
    """(폴더, 출처)를 돌려준다. 앱에 포함된 모델, 받은 모델, Hugging Face 캐시 순으로 찾는다."""
    entry = CATALOG.get(model)
    if entry is None:
        return None, None
    store = Path(store or default_store())

    def complete(path):
        return all((path/name).is_file() for name in entry["files"])

    bundled = Path(getattr(sys, "_MEIPASS", Path(__file__).parent))/"models"/model
    if complete(bundled):
        return bundled, "builtin"
    if stored(model, store):
        return store/model, "downloaded"
    for repo in (entry["repo"], entry.get("former")):
        if repo:
            for path in (CACHE/("models--"+repo.replace("/", "--"))/"snapshots").glob("*"):
                if complete(path):
                    return path, "cache"
    return None, None


def describe(store, downloading=None):
    """화면에 표시할 모델 상태. 경로는 내보내지 않는다."""
    result = []
    for model, entry in CATALOG.items():
        source = locate(model, store)[1]
        builtin = entry.get("builtin", False)
        partial = partial_bytes(model, store)
        result.append(dict(
            id=model, name=entry["name"], bytes=total_bytes(model), builtin=builtin,
            installed=source is not None, source=source, partial=partial,
            downloading=model == downloading,
            deletable=not builtin and model != downloading and (source == "downloaded" or partial > 0)))
    return result


def remove(model, store):
    if model not in CATALOG or CATALOG[model].get("builtin"):
        raise ValueError("앱에 포함된 모델은 삭제할 수 없습니다.")
    found = False
    for path in (Path(store)/model, part_dir(model, store)):
        if path.is_dir():
            found = True
            try:
                shutil.rmtree(path)
            except OSError:
                raise ValueError("모델 파일을 삭제하지 못했습니다. 잠시 후 다시 시도하세요.") from None
    if not found:
        raise ValueError("소리노트에서 받은 모델이 아닙니다.")


class Download(QThread):
    # 3GB가 넘는 값이 있어 32비트 int 신호를 사용할 수 없다.
    progress = pyqtSignal(object)

    def __init__(self, model, store):
        super().__init__()
        self.model, self.store = model, Path(store)
        self.part = part_dir(model, store)
        self.files = CATALOG[model]["files"]
        self.total = total_bytes(model)
        self.received = 0
        self.stop = threading.Event()
        # 사용자가 취소하면 받은 부분을 지운다. 앱을 닫거나 연결이 끊기면 다음에 이어받는다.
        self.discard = False
        self.installed = False
        self.error = ""
        self.reported = 0

    def cancel(self):
        self.discard = True
        self.stop.set()

    def report(self, received):
        self.received = received
        now = time.monotonic()
        if now - self.reported >= .25:
            self.reported = now
            self.progress.emit(received)

    def run(self):
        try:
            self.part.mkdir(parents=True, exist_ok=True)
            needed = self.total - partial_bytes(self.model, self.store) + RESERVE
            if shutil.disk_usage(self.store).free < needed:
                raise DownloadError(f"저장 공간이 부족합니다. {needed/1e9:.1f}GB 이상 비운 뒤 다시 시도하세요.")
            before = 0
            for name, (size, digest) in self.files.items():
                self.fetch(name, size, digest, before)
                before += size
            if not self.stop.is_set():
                self.install()
        except DownloadError as e:
            self.error = str(e)
        except OSError as e:
            self.error = ("저장 공간이 부족합니다. 디스크를 비운 뒤 다시 시도하세요." if e.errno == errno.ENOSPC
                          else "모델을 저장하지 못했습니다. 저장 폴더의 접근 권한을 확인하세요.")
        except Exception:
            self.error = "모델을 받지 못했습니다. 다시 시도하세요."
        finally:
            if self.discard and not self.installed:
                shutil.rmtree(self.part, ignore_errors=True)

    def fetch(self, name, size, digest, before):
        path = self.part/name
        failures = corrupt = 0
        while not self.stop.is_set():
            start = path.stat().st_size if path.is_file() else 0
            try:
                actual = self.stream(name, path, size, before)
                if self.stop.is_set() or actual == digest:
                    return
                path.unlink()
                corrupt += 1
                if corrupt > 1:
                    raise DownloadError("받은 모델 파일이 원본과 다릅니다. 잠시 후 다시 시도하세요.")
                continue
            except HTTPError as e:
                e.close()
                if e.code not in (408, 429) and e.code < 500:
                    raise DownloadError(f"모델 서버가 요청을 거절했습니다. (HTTP {e.code})") from None
            except (URLError, HTTPException, ConnectionError, TimeoutError):
                pass
            # 조금이라도 받았으면 불안정한 연결로 보고 계속 이어받는다.
            if path.is_file() and path.stat().st_size > start:
                failures = 0
            failures += 1
            if failures >= RETRIES:
                raise DownloadError("모델 서버에 연결할 수 없습니다. 인터넷 연결을 확인한 뒤 이어받으세요.")
            self.stop.wait(RETRY_WAIT*failures)

    def stream(self, name, path, size, before):
        """남은 부분을 이어받고 파일 전체의 SHA-256을 돌려준다."""
        digest = hashlib.sha256()
        done = 0
        if path.is_file() and path.stat().st_size > size:
            path.unlink()
        if path.is_file():
            with path.open("rb") as file:
                while data := file.read(CHUNK*4):
                    if self.stop.is_set():
                        return ""
                    digest.update(data)
                    done += len(data)
                    self.report(before+done)
        if done == size:
            return digest.hexdigest()
        entry = CATALOG[self.model]
        request = Request(f"{HOST}/{entry['repo']}/resolve/{entry['revision']}/{name}",
                          headers={"User-Agent": "SoriNote", "Accept-Encoding": "identity"})
        if done:
            request.add_header("Range", f"bytes={done}-")
        with urlopen(request, timeout=TIMEOUT) as response:
            if done and not (response.status == 206
                             and response.headers.get("Content-Range", "").startswith(f"bytes {done}-")):
                # 이어받기를 지원하지 않는 응답은 처음부터 다시 쓴다.
                digest = hashlib.sha256()
                done = 0
            with path.open("ab" if done else "wb") as file:
                # read1은 도착한 만큼 바로 돌려줘 느린 연결에서도 취소가 늦어지지 않는다.
                while data := response.read1(CHUNK):
                    if self.stop.is_set():
                        return ""
                    done += len(data)
                    if done > size:
                        break
                    file.write(data)
                    digest.update(data)
                    self.report(before+done)
        if done > size:
            return ""
        if done < size:
            raise ConnectionError("응답이 중간에 끊겼습니다.")
        return digest.hexdigest()

    def install(self):
        target = self.store/self.model
        if target.exists():
            shutil.rmtree(target)
        # 백신이 새 파일을 검사하는 동안에는 폴더 이름을 바꾸지 못할 수 있다.
        for attempt in range(20):
            try:
                os.replace(self.part, target)
                break
            except PermissionError:
                if attempt == 19:
                    raise
                time.sleep(.5)
        self.installed = True
        self.received = self.total
