"""Topic Map local companion and backwards-compatible command line."""

from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, build_opener

import artifacts
import bridge
import core as c
import engine
import thread_client
import voice
from core import directory, encode, load, locked, put, read, require, view

VERSION = 10


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def running(loc):
    try:
        obj = read(loc / ".live.json")
        page = obj["url"]
        if not re.fullmatch(r"http://127\.0\.0\.1:[0-9]{1,5}/[a-f0-9]{40}/", page):
            return None
        with build_opener(ProxyHandler({}), NoRedirect()).open(page + "ping", timeout=0.8) as resp:
            if obj.get("version") == VERSION and resp.read(10) == b"topic-map":
                return obj
    except (OSError, ValueError, KeyError, TypeError):
        pass


def serve(loc, thread=None):
    load(loc)
    prefix = "/" + secrets.token_hex(20) + "/"
    ai_slot = threading.BoundedSemaphore(1)
    key = loc.name
    link = bridge.Bridge(loc, thread) if thread else None

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def reply(self, code, body, typ="application/json", tag=None):
            raw = (encode(body) if typ == "application/json" else body).encode("utf8")
            self.send_response(code)
            for k, v in [
                ("Content-Type", typ + "; charset=utf-8"),
                ("Cache-Control", "no-store"),
                ("Referrer-Policy", "no-referrer"),
                ("X-Content-Type-Options", "nosniff"),
                ("Cross-Origin-Resource-Policy", "same-origin"),
                (
                    "Content-Security-Policy",
                    (
                        "default-src 'none'; script-src 'self' 'unsafe-inline'; "
                        "style-src 'unsafe-inline'; worker-src 'self'; "
                        "img-src blob:; frame-src blob:; connect-src 'self'; base-uri 'none'; "
                        "form-action 'none'; frame-ancestors 'none'"
                    ),
                ),
                ("Content-Length", str(len(raw))),
            ]:
                self.send_header(k, v)
            if tag:
                self.send_header("ETag", tag)
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self):
            if self.headers.get("Host") != addr or self.path not in (
                prefix,
                prefix + "data",
                prefix + "ping",
                prefix + "connection",
                prefix + "capture.js",
            ):
                return self.send_error(404)
            server.active = time.monotonic()
            try:
                if self.path.endswith("/ping"):
                    return self.reply(200, "topic-map", "text/plain")
                if self.path.endswith("/connection"):
                    return self.reply(200, link.info() if link else {})
                if self.path == prefix + "capture.js":
                    script = (c.HOME / "assets" / "capture.js").read_text("utf8")
                    return self.reply(200, script, "text/javascript")
                if self.path == prefix:
                    page = view(load(loc), "live")
                    if voice.available():
                        page = page.replace(
                            '<body data-mode="live"',
                            '<body data-mode="live" data-dictation="local"',
                            1,
                        )
                    if link:
                        page = page.replace(
                            '<body data-mode="live"',
                            '<body data-connected="yes" data-mode="live"',
                            1,
                        )
                    return self.reply(200, page, "text/html")
                meta = (loc / "记录.json").stat()
                tag = f'"{meta.st_mtime_ns}-{meta.st_size}"'
                if tag == self.headers.get("If-None-Match"):
                    self.send_response(304)
                    self.end_headers()
                    return
                self.reply(200, load(loc), tag=tag)
            except (OSError, ValueError, KeyError, TypeError):
                self.send_error(503)

        def do_POST(self):
            audio = self.path == prefix + "transcribe"
            expected = "application/octet-stream" if audio else "application/json"
            if (
                self.headers.get("Host") != addr
                or (not audio and self.path != prefix + "write")
                or self.headers.get("Origin") != "http://" + addr
                or self.headers.get("X-Topic-Map") != str(VERSION)
                or self.headers.get_content_type() != expected
            ):
                return self.reply(403, {"error": "不接受跨站请求"})
            server.active = time.monotonic()
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if audio:
                    require(voice.available(), "请先安装本机语音识别模型")
                    require(0 < size <= voice.MAX_BYTES and not size % 2, "录音长度不正确")
                    self.connection.settimeout(15)
                    pcm = self.rfile.read(size)
                    require(len(pcm) == size, "录音不完整")
                    try:
                        text = voice.transcribe(pcm)
                    except ValueError:
                        raise
                    except (ImportError, OSError, RuntimeError, AttributeError):
                        return self.reply(503, {"error": "本地识别失败，请检查语音模型"})
                    return self.reply(200, {"text": text})
                require(0 < size <= 6500000, "数据过大或为空")
                obj = json.loads(self.rfile.read(size))
                base = obj["base"]
                action = obj["action"]
                i = obj.get("anchor", "@")
                if action in ("queue", "capture", "cancel", "detach"):
                    require(link, "未连接当前对话")
                    if action == "queue":
                        return self.reply(200, link.send(base, i, obj["question"], obj["count"]))
                    if action == "capture":
                        return self.reply(200, link.capture(obj["target"]))
                    return self.reply(200, link.release(obj["request"], action == "cancel"))
                if action == "pdf-text":
                    d = load(loc)
                    c.check_rev(d, base)
                    ei, ai = obj["ei"], obj["ai"]
                    require(type(ei) is int and 0 <= ei < len(d["events"]), "记录不存在")
                    event = d["events"][ei]
                    files = event.get("artifacts", [])
                    require(type(ai) is int and 0 <= ai < len(files), "附件不存在")
                    require(
                        i in c.anchors(c.materialize(d))
                        and c.owner(event) == i
                        and any(e is event for e in c.timeline(d)[0]),
                        "附件已移除",
                    )
                    return self.reply(200, artifacts.pdf_pages(files[ai]))
                if action == "ask":
                    d = load(loc)
                    c.check_rev(d, base)
                    require(ai_slot.acquire(False), "已有问题正在回答，请稍候")
                    try:
                        r = engine.ask(d, i, obj["question"], obj["count"])
                    finally:
                        ai_slot.release()
                    return self.reply(200, r)
                if action == "new":
                    new_id = "map-" + secrets.token_hex(6)
                    mode = obj.get("mode", "general")

                    def initial(d, nodes):
                        if not obj.get("example"):
                            return []
                        return c.branch_event(nodes, "@", c.MODES[mode]["ideas"], source="讨论记录")

                    c.commit(
                        new_id,
                        0,
                        initial,
                        obj["title"],
                        create_only=True,
                        mode=mode,
                        background=obj.get("background", ""),
                    )
                    return self.reply(200, panel(directory(new_id), new_id))
                if action == "configure":
                    return self.reply(200, c.configure(key, base, obj["mode"], obj["background"]))
                if action in ("undo", "redo"):
                    return self.reply(200, c.step(key, base, action))

                def build(d, nodes):
                    if action == "attach":
                        return c.attach_event(nodes, i, obj["artifacts"])
                    if action == "followup":
                        return c.followup_event(
                            nodes,
                            i,
                            obj["question"],
                            obj.get("answer", ""),
                            obj.get("title", ""),
                            obj.get("artifacts"),
                            obj.get("branches"),
                        )
                    if action == "remove":
                        return c.removal(nodes, i, obj["keepChildren"])
                    if action == "expand":
                        return c.branch_event(
                            nodes,
                            i,
                            obj["branches"],
                            obj.get("question", ""),
                            obj.get("answer", ""),
                            "助手建议" if obj.get("answer") else "用户判断",
                            obj.get("artifacts"),
                        )
                    if action in ("stop", "reopen"):
                        return c.decision(
                            nodes,
                            i,
                            action,
                            obj.get("reason", ""),
                            obj.get("detail", ""),
                        )
                    if action == "edit":
                        c.require_open(nodes, i)
                        require(i in nodes and obj["state"] in c.STATES[:-1], "请选择有效状态")
                        return {
                            "stage": "修改判断",
                            "summary": obj["label"],
                            "changes": [
                                {
                                    "id": i,
                                    "label": obj["label"],
                                    "source": "用户判断",
                                    "state": obj["state"],
                                    "reason": obj["reason"],
                                    "next": obj["next"],
                                }
                            ],
                        }
                    raise ValueError("未知操作")

                self.reply(200, c.commit(key, base, build))
            except c.Conflict as e:
                self.reply(409, {"error": str(e)})
            except ValueError as e:
                self.reply(400, {"error": str(e)[:190]})
            except (KeyError, AttributeError, TypeError, IndexError):
                self.reply(400, {"error": "提交内容不完整"})
            except OSError:
                self.reply(503, {"error": "本地操作失败，请检查服务或文件权限。"})

    ready = loc / ".live.json"
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        addr = "127.0.0.1:" + str(server.server_port)
        url = "http://" + addr + prefix
        server.active = time.monotonic()
        server.timeout = 3
        info = {"url": url, "pid": os.getpid(), "version": VERSION}
        if link:
            info["binding"] = bridge.short_hash(thread)
            link.start()
        put(ready, encode(info))
        try:
            while (
                time.monotonic() - server.active < 1200 and ready.exists() and read(ready) == info
            ):
                server.handle_request()
        finally:
            if link:
                link.close()
            if ready.exists() and read(ready) == info:
                ready.unlink(missing_ok=True)


def panel(loc, key, thread=None):
    load(loc)
    with locked(loc):
        info = running(loc)
        if info and info.get("binding") == (bridge.short_hash(thread) if thread else None):
            return dict(info, new=False)
        opts = (
            {"creationflags": subprocess.CREATE_NO_WINDOW}
            if os.name == "nt"
            else {"start_new_session": True}
        )
        proc = subprocess.Popen(
            [sys.executable, "-X", "utf8", str(Path(__file__).resolve()), "_serve", key]
            + (["--connect"] if thread else []),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            close_fds=True,
            **opts,
        )
        for _ in range(100):
            time.sleep(0.08)
            info = running(loc)
            if info and info.get("pid") == proc.pid:
                return dict(info, new=True)
            if proc.poll() is not None:
                break
        raise ValueError("本地预览未启动。离线导图仍可打开，恢复后使用 live 重新连接。")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "action",
        choices=[
            "list",
            "show",
            "init",
            "update",
            "render",
            "live",
            "context",
            "respond",
            "stop",
            "_serve",
            "demo",
            "import",
            "decide",
            "configure",
            "attach",
            "followup",
            "remove",
            "undo",
            "redo",
        ],
    )
    ap.add_argument("--action", dest="decision", choices=["stop", "reopen"])
    ap.add_argument("--node")
    ap.add_argument("--connect", action="store_true", help="绑定发起此命令的 Codex 对话")
    ap.add_argument("--request")
    ap.add_argument("--file", action="append")
    ap.add_argument("--url", action="append")
    ap.add_argument("--keep-children", action="store_true")
    ap.add_argument("--reason", default="")
    ap.add_argument("key", nargs="?")
    ap.add_argument("--base", type=int)
    ap.add_argument("--input", default="-")
    ap.add_argument("--title")
    ap.add_argument("--mode", choices=list(c.MODES))
    ap.add_argument("--background")
    ap.add_argument("--retro", action="store_true")
    a = ap.parse_args()
    if a.action == "list":
        return c.listing()
    if a.action == "demo":
        a.key = a.key or "demo"
        if not (directory(a.key) / "记录.json").exists():
            d = read(c.HOME / "assets" / "example.json")
            c.commit(
                a.key,
                0,
                d["events"],
                d["title"],
                retro=True,
                create_only=True,
                **c.settings(d),
            )
    require(a.key, "缺少主题代号")
    loc = directory(a.key)
    if a.action == "context":
        d = load(loc)
        anchor = a.node or "@"
        c.require_open(c.materialize(d), anchor)
        return {"context": bridge.packet(loc, d, anchor, secrets.token_hex(12), "auto")}
    if a.action == "respond":
        payload = json.loads(
            (sys.stdin.buffer.read() if a.input == "-" else Path(a.input).read_bytes()).decode(
                "utf-8-sig"
            )
        )
        return bridge.respond(a.key, a.request, payload, a.file)
    if a.action in ("attach", "followup"):
        require(a.node, "请指定 --node")
        outputs = artifacts.from_workspace(
            Path.cwd(),
            a.file,
            [(urlsplit(u).hostname or "链接", u) for u in (a.url or [])],
        )
        if a.action == "attach":
            return c.info(
                c.commit(a.key, a.base, lambda _, ns: c.attach_event(ns, a.node, outputs))
            )
        raw = json.loads(
            (sys.stdin.buffer.read() if a.input == "-" else Path(a.input).read_bytes()).decode(
                "utf-8-sig"
            )
        )
        return c.info(
            c.commit(
                a.key,
                a.base,
                lambda _, ns: c.followup_event(
                    ns,
                    a.node,
                    raw["question"],
                    raw.get("answer", ""),
                    raw.get("title", ""),
                    outputs,
                    raw.get("branches"),
                ),
            )
        )
    if a.action in ("undo", "redo"):
        return c.info(c.step(a.key, a.base, a.action))
    if a.action == "remove":
        require(a.node, "请指定 --node")
        return c.info(c.commit(a.key, a.base, lambda _, ns: c.removal(ns, a.node, a.keep_children)))
    if a.action == "configure":
        require(a.mode is not None or a.background is not None, "请指定对话方式或背景")
        current = c.settings(load(loc))
        d = c.configure(
            a.key,
            a.base,
            a.mode or current["mode"],
            current["background"] if a.background is None else a.background,
        )
        return dict(revision=len(d["events"]), **c.settings(d))
    if a.action == "decide":
        require(a.decision and a.node, "请指定 --node 和 --action")
        d = c.commit(
            a.key,
            a.base,
            lambda _, nodes: c.decision(nodes, a.node, a.decision, a.reason),
        )
        return {"revision": len(d["events"]), "summary": d["events"][-1]["summary"]}
    if a.action == "show":
        return c.info(load(loc))
    if a.action in ("update", "init", "import"):
        if a.action == "init":
            d = c.commit(
                a.key,
                0,
                [],
                a.title,
                create_only=True,
                mode=a.mode or "general",
                background=a.background or "",
            )
        else:
            raw = json.loads(
                (sys.stdin.buffer.read() if a.input == "-" else Path(a.input).read_bytes()).decode(
                    "utf-8-sig"
                )
            )
            if a.action == "import":
                c.materialize(raw)
                with locked(loc):
                    require(
                        not (loc / "记录.json").exists() and not (loc / "导图.html").exists(),
                        "只能导入新图",
                    )
                    d = c.save(loc, raw)
            else:
                if (a.mode or a.background is not None) and (loc / "记录.json").exists():
                    raise ValueError("已有导图请使用 configure 调整对话方式和背景")
                d = c.commit(
                    a.key,
                    a.base,
                    raw,
                    a.title,
                    a.retro,
                    mode=a.mode or "general",
                    background=a.background or "",
                )
        return {
            "title": d["title"],
            "revision": len(d["events"]),
            "nodes": len(c.materialize(d)),
            "path": str(loc / "导图.html"),
        }
    if a.action == "render":
        with locked(loc):
            put(loc / "导图.html", view(load(loc)))
        return str(loc / "导图.html")
    if a.action == "_serve":
        return serve(loc, thread_client.current() if a.connect else None)
    if a.action == "stop":
        (loc / ".live.json").unlink(missing_ok=True)
        return "已断开，记录保留"
    return panel(loc, a.key, thread_client.current() if a.connect else None)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8")
    sys.stderr.reconfigure(encoding="utf8")
    try:
        print(encode(main()))
    except (OSError, KeyError, ValueError, IndexError, TypeError, AttributeError) as e:
        print("操作未完成 · " + str(e), file=sys.stderr)
        sys.exit(2)
