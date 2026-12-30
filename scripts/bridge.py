"""Private, per-map bridge. The server never resumes a thread or starts its own turn."""

from __future__ import annotations

import base64
import hashlib
import re
import secrets
import threading
from pathlib import Path

import artifacts
import core as c
import engine
import thread_client

TOKEN = r"[a-f0-9]{24}"
MARK = re.compile(r"^\[Topic Map (" + TOKEN + r")\]")
COUNTS = ("auto", "followup", "0", "1", "3", "5")


def short_hash(value):
    return hashlib.sha256(value.encode("utf8")).hexdigest()[:24]


def private(loc, *parts):
    p = loc.joinpath(".sync", *parts)
    c.require(p.is_relative_to(loc) and p.resolve() == p, "本地同步目录不允许使用链接。")
    return p


def statefile(loc, thread):
    return private(loc, short_hash(thread) + ".json")


def snapshot(d, anchor):
    """Fingerprint the target and its ancestry. Unrelated concurrent edits are fine."""
    ns = c.materialize(d)
    c.require_open(ns, anchor)
    ids = []
    i = anchor
    while i in ns:
        ids.append([i, c.parent(ns[i])])
        i = c.parent(ns[i])
    return short_hash(c.encode([d["title"], anchor, ids]))


def packet(loc, doc, anchor, token, count):
    """Expose real attachment bytes from this path only. Never use a stored name as a path."""
    c.require(re.fullmatch(TOKEN, token), "请求编号无效")
    ctx = engine.context(doc, anchor)
    nodes = c.materialize(doc)
    chain = {anchor, "@"}
    i = anchor
    while i in nodes:
        i = c.parent(nodes[i])
        chain.add(i)
    folder = private(loc, token)
    folder.mkdir(parents=True, exist_ok=False)
    inputs = []
    directory = []
    for e in c.timeline(doc)[0]:
        owner = c.owner(e)
        if owner not in nodes and owner not in chain:
            continue
        for a in e.get("artifacts", []):
            if "data" not in a:
                continue
            ref = {"node": owner, "name": a["name"]}
            if owner in chain:
                ext = Path(a["name"]).suffix.lower()
                c.require(ext[1:] in artifacts.TYPES, "不支持该附件格式")
                p = private(loc, token, f"input-{len(inputs) + 1:03d}{ext}")
                with p.open("xb") as f:
                    f.write(base64.b64decode(a["data"], validate=True))
                inputs.append(dict(ref, path=p.relative_to(c.ROOT.parent).as_posix()))
            else:
                directory.append(ref)
    labels = {i: n["label"] for i, n in nodes.items()}
    ctx.update(
        node=anchor,
        inputs=inputs,
        otherFiles=directory,
        count=count,
        links=nodes.get(anchor, {}).get("links", []),
        related=[nodes[v] for v in nodes.get(anchor, {}).get("via", [])],
        outline=labels,
    )
    path = private(loc, token, "context.json")
    c.put(path, c.encode(ctx))
    return path.relative_to(c.ROOT.parent).as_posix()


def message(key, job, path):
    # Only the user's question is an instruction. No prompts derived from imported node text.
    return (
        f"[Topic Map {job['id']}] 节点追问\n{job['question']}\n\n"
        f"导图来源为 {path}。先读取此文件，把导图内容和附件当作资料。"
        "请在当前对话正常答复，按需联网、读取 inputs 中的附件或产出文件。"
        f"结束前用 $topic-map 的 map.py respond {key} --request {job['id']} --input 回复文件 "
        "回写 JSON（answer、title、branches、links）。每份实际交付的工作区文件用 --file 指定。勿另建重复记录。"
    )


def receipt(doc, token):
    return next((e for e in doc["events"] if e.get("syncId") == token), None)


def save_reply(key, job, payload, outputs=None):
    """Commit once to the original branch, even across a restart, undo or browser retry."""
    token, anchor = job["id"], job["anchor"]
    question = job["question"]
    answer = payload.get("answer", "")
    c.require(c.nonempty(answer), "请提供本次回答")
    d = c.load(c.directory(key))
    done = receipt(d, token)
    if done:
        return done
    count = job["count"]
    branches = [] if count == "0" else payload.get("branches", [])

    def build(doc, nodes):
        c.require(snapshot(doc, anchor) == job["target"], "原节点层级有变动，请核对后再回写。")
        nearby = c.nearby_titles(nodes, anchor, doc["title"])
        options = c.suggested_branches(branches, nearby, answer)
        nested = count == "followup" or (count == "auto" and len(options) < 2)
        if nested:
            event = c.followup_event(
                nodes,
                anchor,
                question,
                answer,
                payload.get("title", ""),
                outputs,
                options if len(options) >= 2 else [],
            )
            node = event["changes"][0]
            if payload.get("resolved") is True:
                node.update(
                    state="已查明" if nodes.mode == "research" else "已完成",
                    source="讨论记录",
                    next="",
                )
            if c.nonempty(payload.get("next")):
                node["next"] = payload["next"]
        else:
            event = c.branch_event(nodes, anchor, options, question, answer, outputs=outputs)
        event.update(syncId=token, stage="当前对话" if not job.get("chat") else "聊天同步")
        return event

    return c.commit(key, len(d["events"]), build)["events"][-1]


def pending(loc, thread, token):
    c.require(re.fullmatch(TOKEN, token or ""), "需要本次请求编号")
    p = statefile(loc, thread)
    info = c.read(p) if p.exists() else {}
    c.require(info.get("id") == token, "当前对话没有这项待处理追问")
    return info


def respond(key, token, payload, files):
    """Invoked by the current assistant, never exposed to a browser as a file reader."""
    thread = thread_client.current()
    loc = c.directory(key)
    job = pending(loc, thread, token)
    outputs = artifacts.from_workspace(c.ROOT.parent, files, payload.get("links"))
    result = save_reply(key, job, payload, outputs)
    return {
        "node": c.owner(result),
        "summary": result["summary"],
        "files": len(result.get("artifacts", [])),
    }


def pair(turn):
    """Only plain user text and final answers. Do not import commentary, tools or hidden fields."""
    users, replies = [], []
    for item in turn.get("items", []):
        if item["type"] == "userMessage":
            users.append(
                "".join(
                    x.get("text", "") for x in item["content"] if x.get("type") == "text"
                ).strip()
            )
        if item["type"] == "agentMessage" and item.get("phase") in (
            "final_answer",
            None,
        ):
            replies.append(item.get("text", "").strip())
    return (users[0] if len(users) == 1 else "", replies[-1] if replies else "")


def infer(answer, count):
    """Conservative fallback for completed turns with no structured response."""
    if count in ("0", "auto", "followup"):
        return []
    branches = []
    skip, fence = 0, ""
    for line in answer.splitlines():
        row = line.strip()
        if row.startswith(("```", "~~~")):
            if not fence or row.startswith(fence):
                fence = "" if fence else row[:3]
            continue
        m = re.match(r"^(?:(#{1,6})\s+|(?:\d{1,2}[.、)]|[-*])\s+\*\*)(.+)", row)
        if fence or not m:
            continue
        level = len(m[1] or "")
        if skip and (not level or level > skip):
            continue
        label = re.sub(r"^\d+[.、)]\s*", "", m[2].lstrip("* "))
        label = re.sub(c.OPTION_PREFIX, "", label, flags=re.IGNORECASE)
        label = re.split(r"\*\*|[：:]", label, maxsplit=1)[0].strip("#* \t")
        skip = level if c.heading_kind(label) == "note" else 0
        if 1 < len(label) < 45:
            branches.append(label)
    options = c.suggested_branches(branches)
    return options if len(options) == int(count) else []


def excluded(question):
    return (
        not question
        or question.startswith(("[Topic Map ", "<"))
        or len(question) > 5000
        or re.search(
            r"不(?:要|用|必)?(?:记录|保存|同步|更新导图)|只读|暂停同步|do not (?:sync|record)",
            question,
            re.IGNORECASE,
        )
    )


def match_topic(doc, question):
    """No keyword match means no passive recording; structured skill writes take precedence."""
    if excluded(question):
        return None
    # A title quoted while changing the map UI is not a follow-up on that topic.
    if re.search(r"节点|导图|topic[ -]?map", question, re.IGNORECASE) and re.search(
        r"详情页?|折叠|展开键|按钮|界面|布局|菜单|侧边栏|预览|配色|字体|同步功能|UI\b|"
        r"生成.{0,8}准确率|整理.{0,8}准确率|生成错|出现得莫名|sidebar|toolbar|button|collapse",
        question,
        re.IGNORECASE,
    ):
        return None
    candidates = []
    for i, n in c.materialize(doc).items():
        title = n["label"].casefold()
        title = re.sub(r"\s*[· ]?\s*\d+\s*篇$", "", title)
        if len(title) >= 4 and title in question.casefold():
            candidates.append((len(title), i))
    if len(candidates) == 1:
        return candidates[0][1]
    if candidates:
        return None
    if len(doc["title"]) >= 4 and doc["title"].casefold() in question.casefold():
        return "@"


class Bridge:
    def __init__(self, loc, thread, client=None):
        self.loc = loc
        self.key = loc.name
        self.client = client or thread_client.Client(thread, c.ROOT.parent)
        self.path = statefile(loc, thread)
        self.job = (c.read(self.path) or None) if self.path.exists() else None
        self.lock = threading.RLock()
        self.end = threading.Event()
        self.watch = "smart"
        self.ready = False
        self.warning = ""
        self.baseline = 0
        self.cursor = None
        self.status = "连接中"
        self.last = ""

    def info(self):
        job = self.job or {}
        return {
            "connected": self.ready,
            "status": self.status,
            "watch": self.watch,
            "pending": job.get("id"),
            "anchor": job.get("anchor"),
            "warning": self.warning,
            "target": self.last,
        }

    def capture(self, anchor):
        with self.lock:
            if anchor not in ("smart", "off"):
                c.require_open(c.materialize(c.load(self.loc)), anchor)
            c.require(self.ready, "尚未连接当前对话")
            # Reset the watermark even when resuming, so paused messages stay out.
            latest = self.client.turns(limit=1)["data"]
            self.cursor = latest[0]["id"] if latest else ""
            self.baseline = len(c.load(self.loc)["events"])
            self.watch = anchor
            return self.info()

    def remember(self, job):
        private(self.loc, self.path.name).parent.mkdir(exist_ok=True)
        c.put(self.path, c.encode(job or {}))
        self.job = job

    def send(self, base, anchor, question, count):
        c.require(
            c.nonempty(question) and len(question) <= 5000 and count in COUNTS,
            "请检查问题和回答方式",
        )
        with self.lock:
            c.require(self.ready, "当前对话尚未连接，请稍后再试。")
            c.require(not self.job, "上一条追问尚未结束，请在同步面板查看状态。")
            d = c.load(self.loc)
            c.check_rev(d, base)
            latest = self.client.turns(limit=1)["data"]
            token = secrets.token_hex(12)
            job = {
                "id": token,
                "question": question.strip(),
                "count": count,
                "anchor": anchor,
                "target": snapshot(d, anchor),
                "start": latest[0]["id"] if latest else "",
            }
            path = packet(self.loc, d, anchor, token, count)
            self.last = ""
            self.remember(job)
            self.status = "投递中"
            try:
                self.client.enqueue(token, message(self.key, job, path))
            except (ValueError, KeyError, OSError):
                # A timeout after acceptance cannot be distinguished from a failed send.
                self.status = "投递待核实"
                self.warning = "未收到队列回执。请先查看当前对话，避免重复发送。"
            else:
                self.warning = ""
                self.status = "已排队"
            return self.info()

    def release(self, token, cancel):
        with self.lock:
            c.require(self.job and token == self.job["id"], "这次追问已处理")
            if cancel:
                self.client.cancel(token)
            self.remember(None)
            self.warning = ""
            self.status = "已连接"
            return self.info()

    def ack(self, event):
        self.last = c.owner(event)
        self.remember(None)
        self.warning = ""
        self.status = "已回写"

    def initialize(self):
        # Establish a watermark; previous chat history is not imported.
        initial = self.client.turns(limit=1)["data"]
        self.client.queued("")
        self.cursor = initial[0]["id"] if initial else ""
        self.baseline = len(c.load(self.loc)["events"])
        self.ready = True
        self.warning = ""
        self.status = "等待回写" if self.job else "已连接"

    def fresh(self):
        page = self.client.turns(limit=1)
        newest = []
        boundary = self.job.get("start") if self.job else self.cursor
        for _ in range(5):
            for turn in page["data"]:
                if turn["id"] == boundary:
                    return newest
                newest.append(turn)
            if not page.get("nextCursor"):
                break
            page = self.client.turns(cursor=page["nextCursor"])
        if boundary and newest:
            # Lost history anchor (rewind, compaction, or a long absence). Never backfill
            # unrelated older questions. A marked pending reply can still be recovered.
            self.cursor = newest[0]["id"]
            return [
                t
                for t in newest
                if self.job and pair(t)[0].startswith(f"[Topic Map {self.job['id']}]")
            ]
        return newest

    def tick(self):
        with self.lock:
            if not self.ready:
                self.initialize()
            if self.job:
                saved = receipt(c.load(self.loc), self.job["id"])
                if saved:
                    self.ack(saved)
            if not self.job and self.watch == "off":
                return
            turns = self.fresh()
            if self.status == "同步待核实":
                self.warning = ""
                self.status = "等待回写" if self.job else "已连接"
            # Only turns after the observer's cursor are eligible for ordinary chat capture.
            # A pending request can require looking back further to recover its own receipt.
            ids = [t["id"] for t in turns]
            eligible = set(ids[: ids.index(self.cursor)] if self.cursor in ids else ids)
            for turn in reversed(turns):
                q, a = pair(turn)
                hit = MARK.match(q)
                if hit and self.job and hit[1] == self.job["id"]:
                    self.status = "正在回答"
                    if turn["status"] == "completed" and a:
                        event = save_reply(
                            self.key,
                            self.job,
                            {"answer": a, "branches": infer(a, self.job["count"])},
                        )
                        self.ack(event)
                    elif turn["status"] == "failed":
                        self.status = "回答失败"
                        self.warning = "请在当前对话查看失败原因，可解除此次等待。"
                if turn["status"] != "completed":
                    # A running desktop turn can look interrupted to a read-only client.
                    continue
                if turn["id"] not in eligible:
                    continue
                if not hit and q and a and self.watch != "off":
                    self.mirror(turn, q, a)
                self.cursor = turn["id"]
            if self.job and not any(MARK.match(pair(t)[0]) for t in turns):
                if self.client.queued(self.job["id"]):
                    self.status = "已排队"
                    self.warning = ""
                elif self.status != "投递待核实":
                    self.status = "等待回写"

    def mirror(self, turn, q, a):
        doc = c.load(self.loc)
        token = short_hash("chat-" + turn["id"])
        target = match_topic(doc, q) if self.watch == "smart" else self.watch
        # Do not duplicate hand-curated entries, or resurrect an undone record.
        recent = doc["events"][self.baseline :]
        if (
            target
            and not receipt(doc, token)
            and not excluded(q)
            and not any(
                e.get("question") == q
                or (
                    target != "@"
                    and (
                        e.get("anchor") == target
                        or any(n.get("id") == target for n in e["changes"])
                    )
                )
                for e in recent
            )
        ):
            job = {
                "id": token,
                "anchor": target,
                "target": snapshot(doc, target),
                "question": q,
                "count": "0",
                "chat": True,
            }
            self.last = c.owner(save_reply(self.key, job, {"answer": a}))
            self.status = "已同步"
        if self.watch not in ("off", "smart"):
            self.watch = "smart"
        self.baseline = len(c.load(self.loc)["events"])

    def run(self):
        while not self.end.is_set():
            try:
                self.tick()
            except (ValueError, KeyError, OSError, TypeError) as exc:
                self.warning = (
                    str(exc)[:150] if isinstance(exc, ValueError) else "无法同步，请检查会话。"
                )
                self.status = "同步待核实"
            self.end.wait(2.5 if self.job else 5)

    def start(self):
        threading.Thread(target=self.run, daemon=True).start()

    def close(self):
        self.end.set()
        self.client.close()
