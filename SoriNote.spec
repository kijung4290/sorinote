# -*- mode: python ; coding: utf-8 -*-
from pathlib import Path
import sys
from engine import model_dir
import PyQt5
from PyInstaller.building import build_main
from PyInstaller.utils.hooks import collect_data_files, collect_dynamic_libs, collect_submodules, copy_metadata
from PyInstaller.utils.hooks.qt import pyqt5_library_info

# 한글이 포함된 빌드 경로에서 Qt5의 기본 경로 탐색 오류 보정
qt = pyqt5_library_info.location
prefix = qt["PrefixPath"]
for k,v in qt.items():
    qt[k] = v.replace(prefix, (Path(PyQt5.__file__).parent/"Qt5").as_posix())
pyqt5_library_info.qt_lib_dir = Path(qt["BinariesPath"])

# Qt가 먼저 로드되는 빌드 검사 프로세스에서는 ONNX를 직접 실행하지 않는다.
find_dependencies = build_main.find_binary_dependencies
def dependencies(binaries, packages, patterns):
    return find_dependencies(binaries, [p for p in packages if not p.startswith("onnxruntime")], patterns)
build_main.find_binary_dependencies = dependencies


desktop = "--desktop" in sys.argv
name = "SoriEngine" if desktop else "소리노트"
data = [("sori.ico","."),("blank.hwpx","."),("models/speaker.onnx","models")]
for size in ("small","base"):
    for file in ("model.bin", "config.json", "tokenizer.json", "vocabulary.txt"):
        data.append((str(model_dir(size)/file), "models/"+size))
data += collect_data_files("faster_whisper") + copy_metadata("faster-whisper")
bins = collect_dynamic_libs("ctranslate2") + collect_dynamic_libs("onnxruntime") + collect_dynamic_libs("sherpa_onnx")
a = Analysis(["desktop_engine.py" if desktop else "app.py"],pathex=[],binaries=bins,datas=data,
             hiddenimports=collect_submodules("av")+["onnxruntime","PyQt5.QtSvg"],
             excludes=["tkinter","IPython","matplotlib","scipy","pandas","PIL","pytest","sympy"])
# Qt의 구형 MSVC 복사본을 제외한다. Electron 빌드는 scripts/runtime.py에서 최신 x64 CRT를 따로 넣는다.
a.binaries = [b for b in a.binaries if Path(b[0]).name.lower() not in {
    "msvcp140.dll","msvcp140_1.dll","msvcp140_2.dll","vcruntime140.dll","vcruntime140_1.dll","concrt140.dll"}]
pyz = PYZ(a.pure)
exe = EXE(pyz,a.scripts,[],exclude_binaries=True,name=name,icon="sori.ico",
          console=desktop,upx=False)
coll = COLLECT(exe,a.binaries,a.datas,upx=False,name=name if desktop else "실행")
