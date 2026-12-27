"""노트와 음성은 지정한 로컬 폴더에만 보관한다."""
import datetime
import json
import re
import sqlite3
import uuid
import wave
from collections import Counter
from pathlib import Path

RATE = 16000
BPS = RATE * 2
STATUS = {"waiting":"대기 중", "decode":"변환 중", "run":"전사 중",
          "record":"녹음 중", "done":"완료", "stopped":"중단됨", "error":"확인 필요"}


def stamp(seconds, subtitle=False):
    s, ms = divmod(round(max(0, seconds) * 1000), 1000)
    h, rem = divmod(s, 3600)
    m, s = divmod(rem, 60)
    if subtitle:
        return f"{h:02}:{m:02}:{s:02},{ms:03}"
    return (f"{h:02}:" if h else "") + f"{m:02}:{s:02}"


class Library:
    def __init__(self, root):
        self.root = Path(root)
        self.root.mkdir(exist_ok=True, parents=True)
        self.db = sqlite3.connect(self.root / "notes.db")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
        PRAGMA foreign_keys=ON;
        PRAGMA secure_delete=ON;
        CREATE TABLE IF NOT EXISTS notes(
          id TEXT PRIMARY KEY, title TEXT, created TEXT, state TEXT, model TEXT,
          lang TEXT, duration REAL DEFAULT 0, memo TEXT DEFAULT '', error TEXT DEFAULT '',
          peaks BLOB DEFAULT X'', marks TEXT DEFAULT '[]');
        CREATE TABLE IF NOT EXISTS lines(
          note TEXT REFERENCES notes(id) ON DELETE CASCADE, start REAL, end REAL,
          speaker TEXT DEFAULT '', body TEXT, PRIMARY KEY(note,start));
        CREATE TABLE IF NOT EXISTS pins(
          note TEXT PRIMARY KEY REFERENCES notes(id) ON DELETE CASCADE);
        """)
        # 비정상 종료 후에도 녹음된 부분은 다시 전사할 수 있게 둔다.
        for n in self.db.execute("SELECT * FROM notes WHERE state NOT IN ('done','error','stopped')").fetchall():
            path = self.path(n["id"])
            if n["state"] == "decode":
                path.unlink(missing_ok=True)
            length = path.stat().st_size / BPS if path.exists() else 0
            self.update(n["id"], state="stopped", duration=length,
                        error="작업 중 앱이 종료됐습니다. " + ("저장된 음성을 다시 전사하세요." if length else "파일을 다시 불러오세요."))

    def path(self, key):
        return self.root / (uuid.UUID(key).hex + ".pcm")

    def create(self, title, model, lang, state="waiting"):
        key = uuid.uuid4().hex
        with self.db:
            self.db.execute("INSERT INTO notes(id,title,created,state,model,lang) VALUES(?,?,?,?,?,?)",
                            (key, title, datetime.datetime.now().strftime("%Y.%m.%d  %H:%M"), state, model, lang))
        return key

    def update(self, key, **fields):
        with self.db:
            self.db.execute("UPDATE notes SET " + ",".join(f"{k}=?" for k in fields) + " WHERE id=?",
                            [*fields.values(), key])

    def get(self, key):
        return self.db.execute("""
            SELECT notes.*, pins.note IS NOT NULL AS pinned
            FROM notes LEFT JOIN pins ON pins.note=notes.id WHERE notes.id=?""", (key,)).fetchone()

    def pin(self, key, pinned):
        with self.db:
            if pinned:
                self.db.execute("INSERT OR IGNORE INTO pins(note) VALUES(?)", (key,))
            else:
                self.db.execute("DELETE FROM pins WHERE note=?", (key,))

    def browse(self, query):
        """검색할 때만 일치하는 첫 발언과 미리보기에 필요한 부분을 읽는다."""
        query = query.strip()
        rows = self.db.execute("""
            SELECT n.id, n.title, n.created, n.state, n.duration, n.marks,
                   p.note IS NOT NULL AS pinned, l.start,
                   CASE WHEN l.start IS NOT NULL THEN trim(l.speaker || ' ' || l.body)
                        WHEN :q != '' AND instr(lower(n.memo),lower(:q)) THEN n.memo END AS excerpt
            FROM notes n
            LEFT JOIN pins p ON p.note=n.id
            LEFT JOIN lines l ON l.rowid = CASE WHEN :q != '' THEN (
                SELECT rowid FROM lines WHERE note=n.id
                AND instr(lower(speaker || ' ' || body),lower(:q)) ORDER BY start LIMIT 1
            ) END
            WHERE :q='' OR l.start IS NOT NULL
                OR instr(lower(n.title),lower(:q)) OR instr(lower(n.memo),lower(:q))
            ORDER BY pinned DESC, n.rowid DESC""", {"q":query})
        result = []
        for row in rows:
            item = dict(row)
            item["pinned"] = bool(item["pinned"])
            item["markCount"] = len(json.loads(item.pop("marks")))
            start = item.pop("start")
            excerpt = item.pop("excerpt")
            item["match"] = None
            if query:
                field = "line" if start is not None else "memo" if excerpt else "title"
                text = excerpt or item["title"]
                at = max(0, text.lower().find(query.lower()))
                left, right = max(0, at - 12), at + min(len(query), 80) + 32
                snippet = ("…" if left else "") + text[left:right] + ("…" if right < len(text) else "")
                item["match"] = dict(field=field, text=snippet, start=start)
            result.append(item)
        return result

    def search(self, q):
        return self.db.execute("""
        SELECT id,title,created,state,duration FROM notes
        WHERE instr(lower(title||char(10)||memo),lower(?)) OR EXISTS
        (SELECT 1 FROM lines WHERE note=id AND instr(lower(speaker||' '||body),lower(?)))
        ORDER BY rowid DESC""", (q,q)).fetchall()

    def lines(self, key):
        return self.db.execute("SELECT * FROM lines WHERE note=? ORDER BY start",(key,)).fetchall()

    def replace(self, key, lines):
        with self.db:
            self.db.execute("DELETE FROM lines WHERE note=?", (key,))
            self.db.executemany("INSERT OR REPLACE INTO lines(note,start,end,body) VALUES(?,?,?,?)",
                                [(key,*line) for line in lines])

    def edit(self, key, start, speaker, body):
        with self.db:
            self.db.execute("UPDATE lines SET speaker=?,body=? WHERE note=? AND start=?",
                            (speaker,body,key,start))

    def delete(self, key):
        self.path(key).unlink(missing_ok=True)
        with self.db:
            self.db.execute("DELETE FROM notes WHERE id=?", (key,))


def salient(lines, marks):
    """빈도와 중복 정도로 원문 중 최대 다섯 구간을 뽑는다."""
    tokens = [set(re.findall(r"[\w가-힣]{2,}", l["body"].lower())) for l in lines]
    counts = Counter(t for group in tokens for t in group)
    scores = [(sum(min(8, counts[t]) for t in group) / max(1, len(group))**0.65 +
               10 * any(l["start"] <= m < l["end"] for m in marks), i)
              for i, (l,group) in enumerate(zip(lines,tokens)) if group]
    chosen = []
    for _, i in sorted(scores, key=lambda p:-p[0]):
        if all(len(tokens[i] & tokens[j]) < 0.6 * len(tokens[i] | tokens[j]) for j in chosen):
            chosen.append(i)
        if len(chosen) >= min(5, max(1, (len(lines)+2)//3)):
            break
    return [lines[i] for i in sorted(chosen)]


def render(note, lines, kind):
    def body(l):
        return (l["speaker"] + ": " if l["speaker"] else "") + l["body"]
    if kind == "srt":
        return "".join(f"{i}\n{stamp(l['start'],True)} --> {stamp(l['end'],True)}\n{body(l)}\n\n"
                       for i,l in enumerate(lines,1))
    md = kind == "md"
    title = ("# " if md else "") + note["title"]
    heading = "## " if md else ""
    parts = [title, note["created"]+"  ·  "+stamp(note["duration"])]
    if note["memo"].strip():
        parts.extend([heading+"메모", note["memo"]])
    marks = json.loads(note["marks"])
    if marks:
        parts.extend([heading+"책갈피", "  ·  ".join(stamp(m) for m in marks)])
    if md:
        parts.extend([heading+"핵심 구간", "\n".join(f"- [{stamp(l['start'])}] {body(l)}" for l in salient(lines,marks))])
    parts.extend([heading+"전사문", ("  \n" if md else "\n").join(f"[{stamp(l['start'])}] {body(l)}" for l in lines)])
    return "\n\n".join(parts)+"\n"


def export_audio(source, target):
    with wave.open(str(target),"wb") as out, open(source,"rb") as inp:
        out.setparams((1,2,RATE,0,"NONE",""))
        while chunk := inp.read(1024*1024):
            out.writeframesraw(chunk)
