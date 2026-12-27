"""UI 시험 전용 보관함에 가상 회의록과 녹음 없는 파형을 만든다."""
import json
import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from notes import BPS, Library


def seed(directory):
    root = Path(directory).resolve()
    if root.parent != Path("tmp").resolve() or not root.name.startswith("ux-check-"):
        raise ValueError("시험용 폴더에서만 실행하세요.")
    if (root / "SoriNote").exists():
        raise ValueError("기존 보관함에 시험 자료를 만들 수 없습니다.")
    lib = Library(root / "SoriNote")
    try:
        for title in ("겨울 프로그램 준비 회의", "자원봉사 교육 피드백", "주간 실무 회의", "마을축제 현장 녹음", "새해 행사 기획 회의"):
            key = lib.create(title, "small", "ko", "error" if "현장" in title else "done")
            if "현장" in title:
                lib.update(key, error="예시 오류")
                continue
            is_main = "새해" in title
            lines = [
                "새해 첫 행사 준비 상황을 공유하겠습니다.",
                "먼저 전체 일정과 진행 순서부터 확인해 볼까요?",
                "행사 장소는 2층 강당으로 정했습니다.",
                "시작 시간은 오전 10시로 안내해 주세요.",
                "당일 안내 데스크는 입구 오른쪽에 설치하겠습니다.",
                "참여 신청은 다음 주 금요일까지 받을 예정입니다.",
                "준비물 목록도 공유해 주시겠어요?",
                "네, 오늘 오후에 정리해서 보내겠습니다.",
            ]
            if is_main:
                lines += [f"준비 사항 {i+1}번을 검토합니다." for i in range(34)]
                lines += ["정리 후 사진을 공유 폴더에 넣어 주세요.", "마지막으로 예산안을 확인하겠습니다."]
            lib.replace(key, [(i*5, i*5+4, line) for i, line in enumerate(lines)])
            with lib.db:
                lib.db.executemany("UPDATE lines SET speaker=? WHERE note=? AND start=?", [
                    ("진행자" if i % 2 == 0 else "담당자", key, i*5) for i in range(len(lines))
                ])
            seconds = len(lines)*5
            marks = [10, 30] if is_main else []
            lib.update(key, duration=seconds, memo="준비물 최종 점검" if is_main else "",
                       peaks=bytes(int(40+170 * abs(math.sin(i*.12)*math.cos(i*.019))) for i in range(750)),
                       marks=json.dumps(marks))
            with lib.path(key).open("wb") as audio:
                audio.truncate(seconds * BPS)
    finally:
        lib.db.close()


if __name__ == "__main__":
    seed(sys.argv[1])
