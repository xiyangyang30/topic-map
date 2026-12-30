"""Narrow JSON-RPC client for a single, already existing Codex conversation.

No model is started here. In particular, never resume the thread from a second
owner or use a 'most recent thread' heuristic. Only the desktop consumes queued input.
"""

from __future__ import annotations

import json
import os
import queue
import re
import shutil
import subprocess
import threading
from pathlib import Path

import engine
from core import require


def current():
    thread = os.environ.get("CODEX_THREAD_ID", "")
    require(
        re.fullmatch(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", thread),
        "请在要连接的 Codex 对话内运行 live --connect。",
    )
    return thread


def executable():
    # Prefer the desktop bundle over an older npm shim on Windows.
    paths = os.pathsep.join(
        p for p in os.get_exec_path() if os.path.isabs(p) and Path(p).resolve() != Path.cwd()
    )
    if os.name == "nt":
        exe = shutil.which("codex.exe", path=paths)
        if exe and Path(exe).resolve().parent != Path.cwd():
            return [exe]
    return engine.cli()


class Client:
    def __init__(self, thread, workspace):
        self.thread = thread
        self.workspace = workspace.resolve()
        self.proc = None
        self.serial = 0
        self.lock = threading.RLock()

    def close(self):
        with self.lock:
            p, self.proc = self.proc, None
            if p:
                try:
                    p.stdin.close()
                    p.wait(timeout=1)
                except (OSError, subprocess.TimeoutExpired):
                    p.kill()
                    p.wait()
                p.stdout.close()

    @staticmethod
    def _receive(stream, replies):
        try:
            for line in stream:
                message = json.loads(line)
                if "id" in message and "method" not in message:
                    replies.put(message)
        except (ValueError, OSError):
            pass
        finally:
            replies.put(None)

    def _call(self, method, params):
        self.serial += 1
        data = {"method": method, "params": params}
        if method != "initialized":
            data["id"] = self.serial
        self.proc.stdin.write((json.dumps(data, ensure_ascii=False) + "\n").encode())
        self.proc.stdin.flush()
        if "id" not in data:
            return
        msg = self.replies.get(timeout=12)
        require(msg and msg.get("id") == self.serial, "Codex 会话服务连接中断")
        require(
            "result" in msg,
            "本机 Codex 未能处理 " + method + "，请检查版本和会话权限。",
        )
        return msg["result"]

    def _start(self):
        self.replies = queue.Queue()
        self.proc = subprocess.Popen(
            executable() + ["app-server", "--listen", "stdio://"],
            cwd=self.workspace,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        threading.Thread(
            target=self._receive, args=(self.proc.stdout, self.replies), daemon=True
        ).start()
        self._call(
            "initialize",
            {
                "clientInfo": {"name": "topic-map-local", "version": "0.10.0"},
                "capabilities": {"experimentalApi": True},
            },
        )
        self._call("initialized", {})
        info = self._call("thread/read", {"threadId": self.thread, "includeTurns": False})["thread"]
        require(
            info.get("id") == self.thread
            and info.get("cwd")
            and Path(info["cwd"]).resolve() == self.workspace,
            "对话与当前项目不一致，未连接。请从对应的项目对话中打开。",
        )

    def call(self, method, **params):
        with self.lock:
            try:
                if not self.proc or self.proc.poll() is not None:
                    self.close()
                    self._start()
                return self._call(method, dict(params, threadId=self.thread))
            except (OSError, ValueError, KeyError, TypeError, queue.Empty) as exc:
                self.close()
                if isinstance(exc, ValueError):
                    raise
                raise ValueError("Codex 会话服务暂不可用，请检查本机客户端。") from exc

    def turns(self, limit=8, cursor=None):
        return self.call(
            "thread/turns/list",
            limit=limit,
            itemsView="summary",
            sortDirection="desc",
            deferImages=True,
            cursor=cursor,
        )

    def enqueue(self, token, message):
        result = self.call(
            "thread/queue/add",
            clientUserMessageId=token,
            input=[{"type": "text", "text": message}],
        )
        return result["queuedSubmission"]["id"]

    def queued(self, token):
        rows = self.call("thread/queue/list", limit=100)["data"]
        return next((r["id"] for r in rows if r.get("clientUserMessageId") == token), None)

    def cancel(self, token):
        item = self.queued(token)
        require(item, "问题已离开队列，无法撤回。可以在 Codex 对话中查看进度。")
        self.call("thread/queue/delete", queuedSubmissionId=item)
