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

import artifacts

HOME = Path(__file__).resolve().parents[1]
ROOT = Path.cwd().resolve() / "对话导图"
MODES = json.loads((HOME / "assets" / "modes.json").read_text("utf8"))
EXPLORING = ("优先核查", "待探究", "优先考虑", "待探索", "进行中")
STATES = (*EXPLORING, "暂缓", "已排除", "已查明", "已完成", "已选定", "已终止")
SOURCES = (
    "用户判断",
    "助手建议",
    "讨论记录",
    "个人体验",
    "外部资料",
    "查新证据",
    "数据核对",
)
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
    require(
        isinstance(background, str) and len(background) <= 2000,
        "对话背景最长 2000 个字",
    )
    return {"mode": mode, "background": background}


def baseline(d):
    # v0.2/v0.3 didn't record the initial settings. Keep their existing history intact.
    return {"start": len(d["events"]), **settings(d)}


def timeline(d):
    """Replay the two edit stacks. The physical log length remains the conflict token."""
    base = d.get("historyBase") or baseline(d)
    start = base.get("start")
    require(type(start) is int and 0 <= start <= len(d["events"]), "历史起点无效")
    done, pending = [], []
    for pos, event in enumerate(d["events"]):
        require(isinstance(event, dict), "记录格式错误")
        if "history" not in event:
            done.append(event)
            pending.clear()
            continue
        action = event["history"]
        require(
            pos >= start
            and action in ("undo", "redo")
            and set(event) == {"history", "stage", "summary", "recorded", "changes"}
            and event["changes"] == []
            and all(nonempty(event[k]) for k in ("stage", "summary", "recorded")),
            "撤销记录无效",
        )
        if action == "undo":
            require(len(done) > start, "没有可撤销的操作")
            pending.append(done.pop())
        else:
            require(pending, "没有可重做的操作")
            done.append(pending.pop())
    current = next((e["settings"] for e in reversed(done[start:]) if "settings" in e), base)
    return done, pending, start, settings(current)


def step(key, base, action):
    def build(d, nodes):
        require(action in ("undo", "redo"), "请选择撤销或重做")
        done, pending, start, _ = timeline(d)
        if action == "undo":
            require(len(done) > start, "没有可撤销的操作")
            target, stage = done[-1], "撤销"
        else:
            require(pending, "没有可重做的操作")
            target, stage = pending[-1], "重做"
        return {
            "history": action,
            "stage": stage,
            "summary": stage + " · " + target["summary"],
            "changes": [],
        }

    return commit(key, base, build)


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
    return {
        "@",
        *nodes,
        *(parent(n) for n in nodes.values() if parent(n).startswith("#")),
    }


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


def removed_ids(nodes, node_id, keep_children):
    require(node_id in nodes, "只能删除具体分支")
    require(type(keep_children) is bool, "请指定是否保留下级")
    p = parent(nodes[node_id])
    require_open(nodes, p)
    kids = {}
    for i, n in nodes.items():
        kids.setdefault(parent(n), []).append(i)
    if keep_children:
        siblings = [i for i in kids[p] if i != node_id]
        labels = {nodes[i]["label"].strip().casefold() for i in siblings}
        for i in kids.get(node_id, []):
            name = nodes[i]["label"].strip().casefold()
            require(name not in labels, "移到上一级后有同名方向，请先改名")
            labels.add(name)
        return {node_id}
    stack, removed = [node_id], set()
    while stack:
        i = stack.pop()
        removed.add(i)
        stack.extend(kids.get(i, []))
    return removed


def removal(nodes, node_id, keep_children=False):
    removed = removed_ids(nodes, node_id, keep_children)
    return {
        "stage": "删除节点" if keep_children else "删除分支",
        "summary": f"删除「{nodes[node_id]['label']}」"
        + (
            "，下级移到上一级"
            if keep_children
            else f"等 {len(removed)} 个方向"
            if len(removed) > 1
            else ""
        ),
        "remove": {"id": node_id, "keepChildren": keep_children},
        "changes": [],
    }


def apply_removal(nodes, event):
    op = event["remove"]
    require(
        set(event) == {"stage", "summary", "changes", "recorded", "remove"}
        and event["changes"] == []
        and isinstance(op, dict)
        and set(op) == {"id", "keepChildren"},
        "删除记录无效",
    )
    i = op["id"]
    removed = removed_ids(nodes, i, op["keepChildren"])
    p = parent(nodes[i])
    for k in removed:
        del nodes[k]
    for n in nodes.values():
        if parent(n) == i:
            n["parent"] = p
            if p.startswith("#"):
                n["group"] = p[1:]
        n["via"] = [ref for ref in n["via"] if ref not in removed]
    validate_graph(nodes)
    return removed


def owner(event):
    return event.get("thread", event.get("anchor"))


def output_index(doc):
    """Metadata only. Never send attachment bytes to a model as graph context."""
    result = {}
    for e in timeline(doc)[0]:
        for a in e.get("artifacts", []):
            result.setdefault(owner(e), []).append({k: v for k, v in a.items() if k != "data"})
    return result


def materialize(d):
    require(
        d.get("schema") == 1
        and nonempty(d.get("title"))
        and len(d["title"]) <= 160
        and isinstance(d.get("events"), list),
        "请核查主题名称和记录格式",
    )
    done, _, _, active_settings = timeline(d)
    require(settings(d) == active_settings, "历史和当前设置不一致")
    current = Nodes(active_settings["mode"])
    removed = set()
    for event in done:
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
                "thread",
                "artifacts",
                "syncId",
                "settings",
                "remove",
            }
            and all(nonempty(event.get(k)) for k in ("stage", "summary", "recorded")),
            "记录缺少标题或摘要",
        )
        if "syncId" in event:
            require(
                isinstance(event["syncId"], str)
                and re.fullmatch(r"[a-f0-9]{24}", event["syncId"])
                and event.get("answer"),
                "无效的同步记录",
            )
        if "artifacts" in event:
            require("anchor" in event and "groupDecision" not in event, "附件需要归属节点")
            artifacts.validate(event["artifacts"])
        if "thread" in event:
            require(
                nonempty(event.get("question"))
                and event.get("anchor")
                and event["changes"]
                and all(
                    x.get("parent") == event["thread"] and x["id"] not in current
                    for x in event["changes"][1:]
                )
                and event["thread"] not in current
                and event["changes"][0].get("id") == event["thread"]
                and event["changes"][0].get("parent") == event["anchor"]
                and "groupDecision" not in event,
                "追问必须新建独立的下级方向",
            )
        if "remove" in event:
            removed.update(apply_removal(current, event))
            continue
        if "settings" in event:
            require(
                event["changes"] == []
                and set(event)
                <= {
                    "stage",
                    "summary",
                    "changes",
                    "recorded",
                    "retrospective",
                    "settings",
                }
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
                    decision.get("action") == "reopen" and g in current.closed_groups,
                    "分组未终止",
                )
                del current.closed_groups[g]
            continue
        if "anchor" in event:
            require_open(current, event["anchor"])
        qa = "question" in event or "answer" in event
        if qa:
            require(
                "anchor" in event
                and nonempty(event.get("question"))
                and (
                    nonempty(event.get("answer")) or ("thread" in event and "answer" not in event)
                ),
                "问答需包含节点、问题与回答",
            )
        require(
            isinstance(event.get("changes"), list)
            and (event["changes"] or qa or event.get("artifacts")),
            "不能提交空记录",
        )
        seen = set()
        for x in event["changes"]:
            i = x.get("id", "")
            require(
                set(x) <= FIELDS and re.fullmatch(ID, i) and i not in seen,
                "节点代号重复或出现未知字段 " + i,
            )
            require(i not in removed, "不能重复使用已删除的节点代号")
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
                node["state"] != "已选定" or node["source"] == "用户判断",
                "已选定需要用户明确选择",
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
    for name in ("style.css", "preview.js", "search.js", "voice.js", "app.js"):
        body = body.replace("@@" + name + "@@", (HOME / "assets" / name).read_text("utf8"))
    data = encode(d).replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026")
    return (
        body.replace("@@MODE@@", mode)
        .replace("@@MODES@@", encode(MODES).replace("<", r"\u003c"))
        .replace("@@HEADINGS@@", encode(dict(HEADINGS, prefix=OPTION_PREFIX)).replace("<", r"\u003c"))
        .replace("@@TITLE@@", html.escape(d["title"]))
        .replace("@@DATA@@", data)
    )


def info(d):
    nodes = materialize(d)
    done, pending, start, _ = timeline(d)
    available = anchors(nodes)
    return {
        "title": d["title"],
        **settings(d),
        "revision": len(d["events"]),
        "undo": done[-1]["summary"] if len(done) > start else None,
        "redo": pending[-1]["summary"] if pending else None,
        "latest": d["events"][-1]["summary"] if d["events"] else "",
        "closed_groups": nodes.closed_groups,
        "artifacts": {i: ls for i, ls in output_index(d).items() if i in available},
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
        if history and not retro and not create_only and "historyBase" not in d:
            d["historyBase"] = baseline(d)
        for e in history:
            e["recorded"] = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
            if retro:
                e["retrospective"] = True
            d["events"].append(e)
        if history:
            d.update(timeline(d)[3])
        return save(loc, d)


def attach_event(nodes, anchor, outputs):
    require_open(nodes, anchor)
    artifacts.validate(outputs)
    return {
        "stage": "添加产物",
        "summary": "、".join(a["name"] for a in outputs)[:140],
        "anchor": anchor,
        "artifacts": outputs,
        "changes": [],
    }


# Shared with the offline importer. Match entire section names, never words inside a topic.
OPTION_PREFIX = (
    r"^(?:(?:方向|选题|方案|选项|路线|思路|点子|创意|option|idea|plan)\s*"
    r"(?:[一二三四五六七八九十0-9]{1,3}|[A-Za-z]))\s*(?:[：:、.．]|[—–-]\s*)\s*"
)
HEADINGS = {
    "note": (
        r"^(?:摘要|引言|背景(?:介绍|说明)?|说明|补充说明|小结|总结|结论(?:与建议)?|主要结论|"
        r"(?:检索|查新|研究|证据|适用|搜索|方法)(?:的)?(?:范围|边界|说明|限制|局限性?|策略)|"
        r"注意事项|风险提示|局限性?|免责声明|参考(?:文献|资料|来源|链接)?|来源|资料来源|"
        r"附件(?:与链接)?|文件与链接|下一步(?:建议|计划)?|操作步骤|使用说明|整理笔记|"
        r"summary|conclusions?|limitations?|references?|sources?|notes?|caveats?|"
        r"next steps?|instructions?|background|appendix|disclaimer)$"
    ),
    "list": (
        r"^(?:(?:以下|推荐的?)?(?:[一二三四五六七八九十0-9]+\s*[个种条项]?\s*)?"
        r"(?:候选|可选|可行|备选|探索|建议|推荐|研究|选题|不同|新的?)?"
        r"(?:方向|选题|路线|选项|方案|思路|点子|创意|候选结局)(?:列表|清单|汇总)?|"
        r"(?:\d+ )?(?:(?:possible|new|alternative) )?(?:options|ideas|directions|alternatives))$"
    ),
}


def heading_kind(label):
    text = re.sub(r"\s+", " ", label.strip(" #*：:。.!?？\t")).casefold()
    return next((k for k, pattern in HEADINGS.items() if re.fullmatch(pattern, text)), "")


def suggested_branches(branches, existing=(), answer="", *, require_excerpt=False):
    """Clean proposed options before counting them. Manual titles bypass this filter."""
    require(isinstance(branches, list), "请检查分支格式")

    def key(text):
        return re.sub(r"\s+", "", text.strip(" *#：:。.!?？")).casefold()

    seen = {key(label) for label in existing}
    body = key(answer)
    result = []
    for b in branches:
        label = b if isinstance(b, str) else b.get("label") if isinstance(b, dict) else None
        require(nonempty(label), "请提供分支标题")
        # Older hosts may only supply titles. New structured replies can be checked
        # against the answer itself, without storing a second copy of its text.
        excerpt = b.get("excerpt") if isinstance(b, dict) else None
        if (require_excerpt or excerpt is not None) and (
            not nonempty(excerpt) or not key(excerpt) or key(excerpt) not in body
        ):
            continue
        title = re.sub(OPTION_PREFIX, "", label.strip(), flags=re.IGNORECASE)
        name = key(title)
        if not name or name in seen or heading_kind(title) or re.match(r"https?://", name):
            continue
        result.append(title if isinstance(b, str) else {**b, "label": title})
        seen.add(name)
    return result


def nearby_titles(nodes, anchor, root):
    return [nodes.get(anchor, {}).get("label", anchor[1:] or root)] + [
        n["label"] for n in nodes.values() if parent(n) == anchor
    ]


def short_title(question, title=""):
    value = re.sub(r"\s+", " ", title or question).strip()
    value = re.sub(
        r"^(?:请问|请你|请|能不能|如何|可以|帮我|给我|想知道|能否|说说|介绍一下|再|一下)+",
        "",
        value,
    )
    value = re.split(r"[？?！!。；;\n]", value, maxsplit=1)[0].strip(' ，,：:「」《》“”"')
    value = value or question.strip()
    return value[:22].rstrip() + ("…" if len(value) > 22 else "")


def followup_event(nodes, anchor, question, answer="", title="", outputs=None, branches=None):
    require_open(nodes, anchor)
    require(nonempty(question) and len(question) <= 5000, "请先输入追问")
    stem = short_title(question, title)
    label = stem
    existing = {n["label"].strip().casefold() for n in nodes.values() if parent(n) == anchor}
    index = 2
    while label.casefold() in existing:
        label = f"{stem} · {index}"
        index += 1
    event = branch_event(
        nodes, anchor, [{"label": label, "reason": question.strip()}], source="讨论记录"
    )
    event.update(
        thread=event["changes"][0]["id"],
        stage="分支追问",
        question=question.strip(),
        summary=label,
    )
    if answer:
        event["answer"] = answer
    if branches:
        scope = Nodes(nodes.mode)
        scope[event["thread"]] = event["changes"][0]
        nested = branch_event(scope, event["thread"], branches)
        event["changes"].extend(nested["changes"])
    if outputs:
        event["artifacts"] = outputs
    return event


def branch_event(nodes, anchor, branches, question="", answer="", source="助手建议", outputs=None):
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
    if outputs:
        event["artifacts"] = outputs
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
        item.update(
            state=n["prior"],
            prior="",
            endReason="",
            reason=reason or "重新评估这一方向。",
        )
        title = "重启方向"
    else:
        raise ValueError("未知动作")
    return {
        "stage": title,
        "summary": n["label"] + " · " + item["reason"],
        "changes": [item],
    }
