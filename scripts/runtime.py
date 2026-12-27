"""Visual Studio의 x64 재배포용 CRT를 PyInstaller 엔진의 Python DLL 옆에 넣는다."""
import os
from pathlib import Path
import shutil

import pefile

REQUIRED = ("vcruntime140.dll", "vcruntime140_1.dll", "msvcp140.dll", "msvcp140_1.dll")


def version(file):
    with pefile.PE(str(file), fast_load=True) as pe:
        if pe.FILE_HEADER.Machine != pefile.MACHINE_TYPE["IMAGE_FILE_MACHINE_AMD64"]:
            raise ValueError(f"x64 파일이 아닙니다. {file}")
        pe.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY["IMAGE_DIRECTORY_ENTRY_RESOURCE"]])
        info = pe.VS_FIXEDFILEINFO[0]
        return info.FileVersionMS >> 16, info.FileVersionMS & 65535, info.FileVersionLS >> 16


def find_runtime():
    candidates = []
    if os.getenv("VCToolsRedistDir"):
        candidates.extend(Path(os.environ["VCToolsRedistDir"]).glob("x64/Microsoft.VC*.CRT"))
    for key in ("ProgramFiles", "ProgramFiles(x86)"):
        if os.getenv(key):
            root = Path(os.environ[key]) / "Microsoft Visual Studio"
            candidates.extend(root.glob("*/*/VC/Redist/MSVC/*/x64/Microsoft.VC*.CRT"))
    valid = [folder for folder in candidates if all((folder / name).is_file() for name in REQUIRED)]
    if not valid:
        raise RuntimeError("Visual Studio의 MSVC x64 재배포 폴더를 찾을 수 없습니다. VCToolsRedistDir을 확인하세요.")
    return max(valid, key=lambda folder: version(folder / "msvcp140.dll"))


def bundle(source, destination):
    if not (destination / "SoriEngine.exe").is_file():
        raise FileNotFoundError("음성 엔진 실행 파일을 먼저 빌드하세요.")
    # PyInstaller는 Python DLL을 불러올 때 _internal부터 검색한다.
    target = destination / "_internal"
    if not (target / "python313.dll").is_file():
        raise FileNotFoundError("엔진의 Python DLL이 없습니다.")
    for name in REQUIRED:
        if version(source / name) < (14, 40, 0):
            raise RuntimeError(f"{name}이 너무 오래되었습니다. Visual Studio의 MSVC 도구를 업데이트하세요.")
    for file in source.glob("*.dll"):
        if file.name.lower().startswith(("msvcp140", "vcruntime140", "concrt140")):
            shutil.copyfile(file, target / file.name)
            print(file.name, version(file))


if __name__ == "__main__":
    bundle(find_runtime(), Path("tmp/engine-dist/SoriEngine"))
