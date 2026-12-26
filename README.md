# 소리노트

Windows 64비트 PC에서 음성·영상을 한국어 전사문으로 바꾸는 개인용 앱입니다. Alt의 녹음, 오프라인 받아쓰기, 노트 검색 흐름을 참고했습니다. 서버를 시작하거나 계정에 로그인할 필요가 없습니다.

## 바로 실행

이 저장소는 소스 코드만 제공합니다. 아래 개발 및 검증 절차로 빌드한 뒤 `실행\소리노트.exe`를 더블클릭합니다. 같은 폴더의 `_internal`에 음성 모델과 라이브러리가 들어 있어 폴더를 통째로 유지해야 합니다. 최신 Microsoft Visual C++ x64 런타임이 필요할 수 있습니다.

1. **기존 파일**은 첫 화면으로 끌어 놓거나 **파일 불러오기**로 선택합니다. 여러 파일을 선택하면 차례로 전사합니다. MP3, M4A, WAV, MP4, MOV, WebM 등 오디오 트랙이 있는 파일을 사용할 수 있습니다.
2. **직접 녹음**은 하단에서 장치를 확인하고 **녹음 시작**을 누릅니다. 마이크는 주변 대화, PC 소리는 선택한 출력 장치에서 재생되는 소리만 기록합니다. 둘을 동시에 섞지 않습니다. 마이크가 보이지 않으면 연결하고 새로고침을 누릅니다. 실제 대화는 참여자의 동의를 받은 뒤 녹음하세요.
3. 녹음 중에는 **Base**로 약 10초 분량씩 미리 전사합니다. 처리 속도에 따라 표시가 늦어질 수 있습니다. **녹음 종료** 후 선택한 모델로 전체 음성을 다시 처리합니다. PC 소리를 선택했을 때 출력이 없으면 장치에 따라 녹음 시간이 멈출 수 있습니다.
4. 기본값은 **한국어 · 정밀(Small)**입니다. 속도가 더 중요하면 **빠르게(Base)**를 선택하세요. 언어 자동 감지와 영어, 일본어, 중국어도 지원합니다. 자동 감지는 다른 언어로 잘못 인식할 수 있습니다.
5. 기록에서 **재생 위치**를 누르면 해당 구간부터 듣습니다. 파형을 눌러 이동하고 책갈피로 중요한 시점을 표시하세요. 제목을 클릭하거나 화자와 문장을 더블클릭해서 수정한 뒤 다른 곳을 누르면 저장됩니다.
6. **메모**는 자동 저장됩니다. **핵심 구간**은 단어 빈도와 책갈피를 기준으로 원문에서 최대 5개를 고릅니다. 날짜, 금액, 이름 등은 원음과 대조하세요.
7. **내보내기**에서 TXT, Markdown, 자막 SRT, WAV를 고릅니다. Markdown에는 핵심 구간도 포함됩니다. WAV는 앱이 보관하는 16 kHz 모노 변환본입니다. 원본은 별도로 보관하세요.
8. 언어나 모델을 바꿔 다시 처리할 때는 **새 기록**에서 설정을 바꾸고 이전 노트의 **··· → 다시 전사**를 선택하세요. 성공하면 문장과 직접 입력한 화자가 교체됩니다. 메모와 책갈피는 유지됩니다.

단축키는 Ctrl+O 파일 불러오기, Ctrl+N 새 기록, Ctrl+F 현재 전사문 찾기입니다. 왼쪽 검색창은 전체 기록의 제목, 전사문, 화자, 메모를 검색합니다.

## 기록 검토

노트 상단 **기록 검토**에서 다음 기능을 사용합니다.

1. **화자 구분**에서 자동 추정 또는 인원 수를 고르고 화자 자동 구분을 누릅니다. 3D-Speaker 음성 특징을 비교해 기존 전사 구간마다 한 명을 추정합니다. 짧은 구간은 비워 둘 수 있으며 한 문장에서 겹쳐 말하거나 잡음이 있으면 틀릴 수 있습니다. 이전 이름이 바뀔 수 있으므로 표에서 수정하거나 역할을 일괄 변경한 뒤 **화자 적용**을 누르세요.
2. **개인정보 검토**에는 전사문과 메모의 사본이 나타납니다. 이름·연락처·주민번호·도로명 주소·이메일을 일부 패턴으로 가립니다. 누락이나 오탐이 있으므로 직접 읽고 수정하세요. 추가할 단어를 한 줄에 하나씩 입력하고 다시 가리기를 누르면 원문에서 다시 만듭니다.
3. **문서·질문**에서는 검토본을 복사해 편집하거나 로컬 AI로 요약·할 일·질문 답변·상담일지·초기상담기록지·회의록·사례회의록을 작성합니다. 검토본은 길이에 따라 나누어 처리합니다. 추측이나 잘못된 시간 표시가 있을 수 있어 원문 대조가 필요합니다. 기관 공식 서식이 아닌 편집용 초안입니다.
4. 창을 닫기 전에 TXT·HWPX·HWP 중 하나로 저장하세요. HWP는 Windows 한컴 한글 자동화가 필요합니다. HWPX는 한글 설치 없이 작성됩니다. **기존 내보내기와 복사는 가리지 않은 원문을 사용합니다.** 원본 녹음 자체도 가려지지 않습니다.

AI는 선택 기능입니다. Ollama를 설치해 실행하고 PowerShell에서 `ollama pull qwen2.5:1.5b`로 모델을 받은 뒤 모델 찾기를 누르세요. 모델 다운로드에는 인터넷이 필요합니다. 추론은 127.0.0.1:11434의 Ollama에서 수행합니다. 추론 과정이 긴 모델은 응답 제한에 걸릴 수 있습니다.

## 데이터 관리

- 음성은 `%LOCALAPPDATA%\SoriNote\`의 PCM 파일에, 전사문과 메모는 같은 위치의 `notes.db`에 저장됩니다. 녹음 1시간당 약 115 MB가 필요합니다. 노트 목록 아래 폴더 아이콘으로 위치를 열 수 있습니다.
- 이 앱은 음성을 외부 API로 전송하지 않습니다. 저장 파일은 별도로 암호화하지 않습니다. 공용 계정, 클라우드 동기화 폴더로의 내보내기, Windows 클립보드 기록 및 동기화에 주의하세요.
- **··· → 노트 삭제**로 앱의 복사본과 노트를 삭제합니다. 직접 불러온 원본과 내보낸 파일은 남습니다. 백업할 때는 앱을 닫고 저장 폴더 전체를 복사하세요.
- 비정상 종료 시 다음 실행에서 중단된 녹음의 남은 PCM을 다시 전사할 수 있습니다. 파일 변환 도중 중단된 경우에는 원본을 다시 불러오세요.

## 개발 및 검증

Python 3.13과 PyQt5, PyAudioWPatch, PyAV, faster-whisper, CTranslate2, ONNX Runtime을 사용합니다. CPU int8으로 실행합니다. 소스 실행 시 앱 소스 옆의 `models/base`, `models/small` 또는 현재 사용자의 Hugging Face 캐시에 Systran faster-whisper-base와 faster-whisper-small 모델이 필요합니다. 이 PC에서는 기존 캐시를 사용했습니다. 앱은 모델을 내려받지 않습니다.

소리노트 폴더에서 PowerShell로 실행합니다.

```powershell
py -3.13 -m venv tmp/venv
tmp/venv/Scripts/python.exe -m pip install -r requirements.txt pyinstaller==6.22.3
tmp/venv/Scripts/python.exe -c "from huggingface_hub import snapshot_download; [snapshot_download('Systran/faster-whisper-'+s,local_dir='models/'+s,allow_patterns=['model.bin','tokenizer.json','config.json','vocabulary.txt']) for s in ('base','small')]"
Invoke-WebRequest 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx' -OutFile models/speaker.onnx
if ((Get-FileHash models/speaker.onnx).Hash -ne '53CAB20BA8F2EB2F6E2D89ECC18E88EF3222169B61B4419CBC13666744A4574B') { throw '화자 모델 해시 불일치' }
tmp/venv/Scripts/python.exe app.py
tmp/venv/Scripts/python.exe -m unittest -v test_review test_sori
tmp/venv/Scripts/python.exe -m PyInstaller --workpath tmp/build --distpath . SoriNote.spec
```

빌드 시 기존 `실행` 폴더가 교체될 수 있으므로 사용자 파일을 그곳에 넣지 마세요. 테스트 중 두 가지 통합 시험은 `tmp/sample.wav`와 `tmp/회의.m4a`의 한국어 합성 음성을 사용합니다. 예제는 Windows Heami 음성으로 “안녕하세요. 오늘 회의를 시작하겠습니다. 다음 주 화요일 오전 열 시에 복지관에서 만나요. 감사합니다.”를 읽은 약 10초의 동일한 음성입니다. 녹음과 재생 시험은 모의 장치를 사용합니다.
