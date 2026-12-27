"""CI와 로컬 빌드에서 동일한 오프라인 모델 파일만 준비한다."""
import hashlib
import shutil
import time
from pathlib import Path
from urllib.request import urlopen


REVISIONS = {
    "base": "ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66",
    "small": "536b0662742c02347bc0e980a01041f333bce120",
}
HASHES = {
    "speaker.onnx": "53CAB20BA8F2EB2F6E2D89ECC18E88EF3222169B61B4419CBC13666744A4574B",
    "base/model.bin": "D01C3014881C9C6F3133C182F3D2887EB6CA1C789A7538C5C007196857A0A6A9",
    "base/config.json": "56A6D8110D311F19C8F0471E562832C7527F146B567275BFCA59FCF7C184DA9A",
    "small/model.bin": "3E305921506D8872816023E4C273E75D2419FB89B24DA97B4FE7BCE14170D671",
    "small/config.json": "B55496AC7940A7AE47D2C01EAB40EDFD8701FEEC1229D9CCE3B40014383FB828",
}
for size in REVISIONS:
    HASHES[size + "/tokenizer.json"] = "FB7B63191E9BB045082C79FD742A3106A12C99513AB30DF4A0D47FA6CB6FD0AB"
    HASHES[size + "/vocabulary.txt"] = "34CE3FE1C5041027B3F8D42912270993F986DBC4BB34CF27F951E34A1E453913"


def matches(path, digest):
    if not path.is_file():
        return False
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest().upper() == digest


def fetch(name, digest):
    dest = Path("models") / name
    if matches(dest, digest):
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    if name == "speaker.onnx":
        url = ("https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/"
               "3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx")
    else:
        size, file = name.split("/")
        repo = "Systran/faster-whisper-" + size
        rev = REVISIONS[size]
        cache = Path.home()/".cache/huggingface/hub"/("models--"+repo.replace("/", "--"))/"snapshots"/rev/file
        if matches(cache, digest):
            shutil.copyfile(cache, dest)
            return
        url = f"https://huggingface.co/{repo}/resolve/{rev}/{file}?download=true"
    temporary = Path("tmp") / (name.replace("/", "-") + ".part")
    for attempt in range(3):
        try:
            with urlopen(url, timeout=180) as response, temporary.open("wb") as output:
                shutil.copyfileobj(response, output, length=1024*1024)
            if not matches(temporary, digest):
                raise OSError(f"{name} 해시 불일치")
            temporary.replace(dest)
            break
        except OSError:
            temporary.unlink(missing_ok=True)
            if attempt == 2:
                raise
            time.sleep(5 * (attempt + 1))


if __name__ == "__main__":
    Path("tmp").mkdir(exist_ok=True)
    for name, digest in HASHES.items():
        fetch(name, digest)
        print(name, "확인 완료", flush=True)
