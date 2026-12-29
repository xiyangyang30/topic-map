"""Versioned topic graphs. All writers use the same replay and commit rules."""

from __future__ import annotations

import contextlib
import datetime
import html
import json
import os
import re
import secrets
import tempfile
import time
from pathlib import Path
from urllib.parse import urlsplit

HOME = Path(__file__).resolve().parents[1]
ROOT = Path.cwd().resolve() / "对话导图"
MODES = json.loads((HOME / "assets" / "modes.json").read_text("utf8"))
EXPLORING = ("优先核查", "待探究", "优先考虑", "待探索", "进行中")
STATES = (*EXPLORING, "暂缓", "已排除", "已查明", "已完成", "已选定", "已终止")
SOURCES = ("用户判断", "助手建议", "讨论记录", "个人体验", "外部资料", "查新证据", "数据核对")
ID = r"[a-z][a-z0-9-]{0,59}"
FIELDS = {
    "id",
    "label",
    "group",
    "state",
    "reason",
    "source",
    "links",
    "next",
    "via",
    "parent",
    "prior",
    "endReason",
}


def require(test, msg):
    if not test:
        raise ValueError(msg)


def locations():
    yield ROOT
    if ROOT.name == "对话导图":
        yield ROOT.with_name("选题导图")


def directory(key):
    require(
        re.fullmatch(ID, key) and not re.fullmatch(r"(con|aux|prn|nul|com[0-9]|lpt[0-9])", key),
        "主题代号用小写英文，可带数字或短横线",
    )
    matches = [root / key for root in locations() if (root / key).exists()]
    require(len(matches) <= 1, "新旧目录中有同名导图，请先区分目录名")
    loc = matches[0] if matches else ROOT / key
    require(loc.resolve() == loc, "请使用项目内的真实目录")
    for n in ("记录.json", "导图.html", ".live.json", ".lock"):
        require((loc / n).resolve() == loc / n, "拒绝写入链接文件")
    return loc


def put(p, s):
    fd, stage = tempfile.mkstemp(dir=p.parent, prefix=".map-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(s)
            f.flush()
            os.fsync(f.fileno())
        for i in range(20):
            try:
                os.replace(stage, p)
                break
            except PermissionError:
                if i == 19:
                    raise
                time.sleep(0.04)
    finally:
        Path(stage).unlink(missing_ok=True)


@contextlib.contextmanager
def locked(folder):
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / ".lock").open("a+b") as f:
        if not f.tell():
            f.write(b"1")
            f.flush()
        f.seek(0)
        if os.name == "nt":
            import msvcrt

            msvcrt.locking(f.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl

            fcntl.flock(f, fcntl.LOCK_EX)
        yield


def encode(d):
    return json.dumps(d, ensure_ascii=False, separators=(",", ":"))


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def nonempty(t):
    return isinstance(t, str) and bool(t.strip())


class Conflict(ValueError):
    pass


def settings(d):
    # v0.2 exports predate modes. Preserve their research workflow without migrating files.
    mode = d.get("mode", "research")
    background = d.get("background", "")
    require(isinstance(mode, str) and mode in MODES, "请选择有效的对话方式")
    require(isinstance(background, str) and len(background) <= 2000, "对话背景最长 2000 个字")
    return {"mode": mode, "background": background}


def configure(key, base, mode, background):
    def build(d, nodes):
        new = settings({"mode": mode, "background": background})
        require(new != settings(d), "没有需要保存的变化")
        return {
            "stage": "调整对话",
            "summary": MODES[mode]["label"] + " · 更新对话设置",
            "changes": [],
            "settings": new,
        }

    return commit(key, base, build)


class Nodes(dict):
    def __init__(self, mode="general"):
        super().__init__()
        self.closed_groups = {}
        self.mode = mode


def parent(node):
    return node.get("parent", "#" + node["group"])


def anchors(nodes):
    return {"@", *nodes, *(parent(n) for n in nodes.values() if parent(n).startswith("#"))}


def require_open(nodes, anchor):
    require(anchor in anchors(nodes), "节点不存在，请刷新画布")
    while anchor in nodes:
        n = nodes[anchor]
        require(n["state"] != "已终止", "请先重新打开已终止的方向：" + n["label"])
        anchor = parent(n)
    require(anchor not in nodes.closed_groups, "上级分组已终止，请先重启")


def validate_graph(nodes):
    for i, n in nodes.items():
        p = parent(n)
        require(
            isinstance(p, str) and (p in nodes or p == "@" or p == "#" + n["group"]),
            "上级节点不存在 " + i,
        )
        seen = {i}
        while p in nodes:
            require(p not in seen and len(seen) <= 80, "分支不能成环或超过 80 层")
            seen.add(p)
            p = parent(nodes[p])
        require(all(x in nodes and x != i for x in n["via"]), "关联方向不存在 " + i)


def materialize(d):
    require(
        d.get("schema") == 1
        and nonempty(d.get("title"))
        and len(d["title"]) <= 160
        and isinstance(d.get("events"), list),
        "请核查主题名称和记录格式",
    )
    current = Nodes(settings(d)["mode"])
    for event in d["events"]:
        require(
            set(event)
            <= {
                "stage",
                "summary",
                "changes",
                "recorded",
                "retrospective",
                "anchor",
                "question",
                "answer",
                "groupDecision",
                "settings",
            }
            and all(nonempty(event.get(k)) for k in ("stage", "summary", "recorded")),
            "记录缺少标题或摘要",
        )
        if "settings" in event:
            require(
                event["changes"] == []
                and set(event)
                <= {"stage", "summary", "changes", "recorded", "retrospective", "settings"}
                and isinstance(event["settings"], dict)
                and settings(event["settings"]) == event["settings"],
                "对话设置格式无效",
            )
            continue
        if "groupDecision" in event:
            g = event["anchor"]
            decision = event["groupDecision"]
            require(
                g.startswith("#")
                and g in anchors(current)
                and event["changes"] == []
                and not event.get("question"),
                "分组不存在",
            )
            require(nonempty(decision.get("reason")), "请选择理由")
            if decision.get("action") == "stop":
                require_open(current, g)
                current.closed_groups[g] = decision["reason"]
            else:
                require(
                    decision.get("action") == "reopen" and g in current.closed_groups, "分组未终止"
                )
                del current.closed_groups[g]
            continue
        if "anchor" in event:
            require_open(current, event["anchor"])
        qa = "question" in event or "answer" in event
        if qa:
            require(
                "anchor" in event and all(nonempty(event.get(k)) for k in ("question", "answer")),
                "问答需包含节点、问题与回答",
            )
        require(
            isinstance(event.get("changes"), list) and (event["changes"] or qa), "不能提交空记录"
        )
        seen = set()
        for x in event["changes"]:
            i = x.get("id", "")
            require(
                set(x) <= FIELDS and re.fullmatch(ID, i) and i not in seen,
                "节点代号重复或出现未知字段 " + i,
            )
            seen.add(i)
            old = current.get(i)
            node = {"links": [], "next": "", "via": [], **(old or {}), **x}
            require(
                all(nonempty(node.get(k)) for k in ("label", "group", "state", "reason", "source")),
                "节点缺少必要信息 " + i,
            )
            require(
                len(node["label"]) <= 160 and len(node["group"]) <= 100,
                "请用简短标题，长文字放入理由",
            )
            require(
                nonempty(x.get("reason"))
                and x.get("source") in SOURCES
                and node["state"] in STATES,
                "请注明来源、理由及状态 " + i,
            )
            require(
                node["state"] != "已选定" or node["source"] == "用户判断", "已选定需要用户明确选择"
            )
            require(
                isinstance(node["next"], str)
                and (node["state"] not in ("优先核查", "待探究") or nonempty(node["next"])),
                "探索中的节点需要下一步 " + i,
            )
            require(
                isinstance(node["links"], list) and isinstance(node["via"], list),
                "links 与 via 必须为列表",
            )
            for name, url in node["links"]:
                u = urlsplit(url)
                require(
                    nonempty(name)
                    and u.scheme in ("http", "https")
                    and u.hostname
                    and not u.username
                    and not any(c in url for c in "\r\n\t"),
                    "来源需要有效的资料网址",
                )
            if node["state"] == "已终止":
                require(
                    old
                    and old["state"] != "已终止"
                    and node.get("prior") == old["state"]
                    and nonempty(x.get("endReason"))
                    and x["source"] == "用户判断",
                    "终止需要理由和上次状态",
                )
            elif old and old["state"] == "已终止":
                require(
                    x.get("state") == old["prior"]
                    and x["source"] == "用户判断"
                    and x.get("endReason", "") == "",
                    "请先恢复原状态",
                )
            require(node != old, "本次没有实际变化 " + i)
            current[i] = node
        validate_graph(current)
        for i in seen:
            require_open(current, parent(current[i]))
    return current


def load(loc):
    doc = read(loc / "记录.json")
    materialize(doc)
    return doc


def view(d, mode="offline"):
    body = (HOME / "assets" / "panel.html").read_text("utf8")
    for name in ("style.css", "app.js"):
        body = body.replace("@@" + name + "@@", (HOME / "assets" / name).read_text("utf8"))
    data = encode(d).replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026")
    return (
        body.replace("@@MODE@@", mode)
        .replace("@@MODES@@", encode(MODES).replace("<", r"\u003c"))
        .replace("@@TITLE@@", html.escape(d["title"]))
        .replace("@@DATA@@", data)
    )


def info(d):
    nodes = materialize(d)
    return {
        "title": d["title"],
        **settings(d),
        "revision": len(d["events"]),
        "latest": d["events"][-1]["summary"] if d["events"] else "",
        "closed_groups": nodes.closed_groups,
        "nodes": [dict(n, parent=parent(n)) for n in nodes.values()],
    }


def listing():
    results = []
    for root in locations():
        if not root.exists() or root != root.resolve():
            continue
        for p in sorted(root.glob("*/记录.json")):
            try:
                d = load(directory(p.parent.name))
                results.append(
                    {
                        "key": p.parent.name,
                        "title": d["title"],
                        "mode": settings(d)["mode"],
                        "revision": len(d["events"]),
                        "last": d["events"][-1]["summary"] if d["events"] else "",
                    }
                )
            except (OSError, ValueError, TypeError, KeyError, IndexError):
                results.append({"key": p.parent.name, "error": "记录需核对"})
    return results


def check_rev(d, base):
    if base != len(d["events"]):
        raise Conflict("导图已有更新，请核对后重试")


def save(loc, d):
    materialize(d)
    page = view(d)
    put(loc / "记录.json", json.dumps(d, ensure_ascii=False, indent=2) + "\n")
    put(loc / "导图.html", page)
    return d


def commit(
    key,
    base,
    payload=None,
    title=None,
    retro=False,
    create_only=False,
    *,
    mode="general",
    background="",
):
    loc = directory(key)
    with locked(loc):
        if (loc / "记录.json").exists():
            require(not create_only, "主题代号已使用")
            d = load(loc)
        else:
            require(
                nonempty(title) and not (loc / "导图.html").exists(),
                "新建时需要标题。如记录缺失请先找回记录",
            )
            d = {
                "schema": 1,
                "title": title,
                "events": [],
                **settings({"mode": mode, "background": background}),
            }
        require(not title or title == d["title"], "主题已存在，请更换代号")
        check_rev(d, base)
        if callable(payload):
            payload = payload(d, materialize(d))
        history = payload if isinstance(payload, list) else [payload]
        require(
            (history or create_only) and (len(history) <= 1 or not d["events"]),
            "只允许在新建时批量回溯",
        )
        for e in history:
            if "settings" in e:
                d.update(settings(e["settings"]))
            e["recorded"] = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
            if retro:
                e["retrospective"] = True
            d["events"].append(e)
        return save(loc, d)


def branch_event(nodes, anchor, branches, question="", answer="", source="助手建议"):
    require_open(nodes, anchor)
    require(isinstance(branches, list) and len(branches) <= 40, "一次最多添加 40 个分支")
    name = nodes[anchor]["label"] if anchor in nodes else anchor[1:] or "中心话题"
    group = nodes[anchor]["group"] if anchor in nodes else anchor[1:] or "探索方向"
    labels = {n["label"].strip().casefold() for n in nodes.values() if parent(n) == anchor}
    changes = []
    for b in branches:
        if isinstance(b, str):
            b = {"label": b}
        require(nonempty(b.get("label")), "请提供分支标题")
        label = b["label"].strip()
        if label.casefold() in labels:
            continue
        labels.add(label.casefold())
        changes.append(
            {
                "id": "n-" + secrets.token_hex(6),
                "label": label,
                "parent": anchor,
                "group": group,
                "state": "待探究" if nodes.mode == "research" else "待探索",
                "source": source,
                "reason": b.get("reason") or "从「" + name + "」延伸出的独立方向。",
                "next": b.get("next")
                or ("核查「" + label + "」的依据与可行性。" if nodes.mode == "research" else ""),
                "links": b.get("links", []),
            }
        )
    event = {
        "anchor": anchor,
        "stage": "节点问答" if question else "延伸方向",
        "summary": "从「" + name + "」新增 " + str(len(changes)) + " 个方向",
        "changes": changes,
    }
    if question or answer:
        event.update(question=question, answer=answer, summary=question[:130])
    else:
        require(changes, "这些分支已经存在")
    return event


def decision(nodes, i, action, reason="", detail=""):
    if i.startswith("#"):
        require(action in ("stop", "reopen"), "未知动作")
        if action == "stop":
            require(nonempty(reason), "请选择终止理由")
        why = (reason or "重新评估这一分组。") + (" · " + detail.strip() if detail.strip() else "")
        return {
            "anchor": i,
            "stage": "终止分组" if action == "stop" else "重启分组",
            "summary": i[1:] + " · " + why,
            "changes": [],
            "groupDecision": {"action": action, "reason": why},
        }
    require(i in nodes, "请选择具体分支")
    n = nodes[i]
    item = {"id": i, "source": "用户判断"}
    if action == "stop":
        require_open(nodes, i)
        require(nonempty(reason), "请选择终止理由")
        item.update(
            prior=n["state"],
            state="已终止",
            endReason=reason,
            reason=reason + (" · " + detail.strip() if detail.strip() else ""),
        )
        title = "终止方向"
    elif action == "reopen":
        require(n["state"] == "已终止", "此分支尚未终止")
        item.update(state=n["prior"], prior="", endReason="", reason=reason or "重新评估这一方向。")
        title = "重启方向"
    else:
        raise ValueError("未知动作")
    return {"stage": title, "summary": n["label"] + " · " + item["reason"], "changes": [item]}
