"""Exercise delivery receipts, reply routing and attachment scope without a Codex account."""

import base64
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import artifacts
import bridge
import core as c
import thread_client


def turn(uid, question, answer, state="completed"):
    return {
        "id": uid,
        "status": state,
        "items": [
            {"type": "userMessage", "content": [{"type": "text", "text": question}]},
            {"type": "agentMessage", "phase": "commentary", "text": "progress"},
            {"type": "commandExecution", "output": "not for the map"},
            {"type": "agentMessage", "phase": "final_answer", "text": answer},
        ],
    }


class Desktop:
    def __init__(self):
        self.feed = [turn("0", "春季旅行安排", "old unrelated turn")]
        self.messages = {}

    def turns(self, limit=8, cursor=None):
        start = int(cursor or 0)
        end = start + limit
        return {
            "data": self.feed[start:end],
            "nextCursor": str(end) if len(self.feed) > end else None,
        }

    def enqueue(self, key, text):
        self.messages[key] = text

    def queued(self, key):
        return key if key in self.messages else None

    def cancel(self, key):
        self.messages.pop(key)


class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.old = c.ROOT
        self.root = Path(self.tmp.name).resolve()
        c.ROOT = self.root / "maps"
        self.addCleanup(setattr, c, "ROOT", self.old)
        self.loc = c.directory("demo")
        self.desktop = Desktop()
        self.session = "12345678-1234-1234-abcd-123456789123"
        c.commit(
            "demo",
            0,
            [
                {
                    "stage": "plan",
                    "summary": "start",
                    "changes": [
                        {
                            "id": i,
                            "label": name,
                            "parent": "@",
                            "group": "base",
                            "state": "待探索",
                            "reason": "initial",
                            "source": "讨论记录",
                        }
                        for i, name in (
                            ("route", "春季旅行安排"),
                            ("cost", "住宿费用预算"),
                        )
                    ],
                }
            ],
            "trip",
            retro=True,
        )
        for number, key in enumerate(["route", "cost"], 1):
            c.commit(
                "demo",
                number,
                lambda _, ns, key=key: c.attach_event(
                    ns, key, [artifacts.packed("same.md", key.encode())]
                ),
            )
        self.b = bridge.Bridge(self.loc, self.session, self.desktop)
        self.b.tick()

    def send(self, count="followup"):
        return self.b.send(3, "route", "给我几个方向", count)["pending"]

    def doc(self):
        return c.load(self.loc)

    def test_context_only_scoped_files_and_unique_job(self):
        token = self.send()
        folder = self.loc / ".sync" / token
        packet = json.loads((folder / "context.json").read_text("utf8"))
        self.assertEqual(len(packet["inputs"]), 1)
        self.assertEqual((self.root / packet["inputs"][0]["path"]).read_bytes(), b"route")
        self.assertEqual(packet["otherFiles"][0]["node"], "cost")
        self.assertNotIn("same.md", self.desktop.messages[token])
        self.assertNotIn(self.session, c.view(self.doc()))
        with self.assertRaises(ValueError):
            self.send()
        with self.assertRaises(ValueError):
            self.b.release("another", True)
        self.b.release(token, True)
        self.assertFalse(self.desktop.messages)
        self.assertEqual(len(self.doc()["events"]), 3)

    def test_tagged_final_only_restart_no_duplicate(self):
        token = self.send()
        q = self.desktop.messages[token]
        self.desktop.feed.insert(0, turn("1", q, "", state="interrupted"))
        self.b.tick()
        self.assertEqual(len(self.doc()["events"]), 3)
        self.desktop.feed[0] = turn("1", q, "answer")
        self.b = bridge.Bridge(self.loc, self.session, self.desktop)
        self.b.tick()
        self.b.tick()
        self.assertIsNone(self.b.job)
        doc = self.doc()
        self.assertEqual(len(doc["events"]), 4)
        record = doc["events"][-1]
        self.assertEqual(record["answer"], "answer")
        self.assertEqual(record["anchor"], "route")
        self.assertIn(record["thread"], c.materialize(doc))
        self.assertNotIn("progress", str(record))

    def test_response_is_atomic_scoped_and_undoable(self):
        token = self.send()
        data = {
            "answer": "答复",
            "title": "短标题",
            "branches": [f"备选 {i}" for i in range(5)],
            "links": [["source", "https://example.org/a"]],
        }
        (self.root / "card.md").write_bytes(b"deliverable")
        with (
            patch.dict("os.environ", CODEX_THREAD_ID="12345678-1234-1234-abcd-123456789124"),
            self.assertRaises(ValueError),
        ):
            bridge.respond("demo", token, data, [])
        with patch.dict("os.environ", CODEX_THREAD_ID=self.session):
            with self.assertRaises(ValueError):
                bridge.respond("demo", token, data, ["../card.md"])
            r = bridge.respond("demo", token, data, ["card.md"])
            self.assertEqual(r, bridge.respond("demo", token, data, ["card.md"]))
        self.b.tick()
        d = self.doc()
        self.assertFalse(self.b.job)
        event = d["events"][-1]
        self.assertEqual(len(event["changes"]), 6)
        self.assertEqual(c.owner(event), r["node"])
        self.assertEqual(base64.b64decode(event["artifacts"][1]["data"]), b"deliverable")
        self.assertTrue(all(n["parent"] == r["node"] for n in event["changes"][1:]))
        self.assertEqual(len(c.materialize(c.step("demo", 4, "undo"))), 2)
        self.desktop.feed.insert(0, turn("1", self.desktop.messages[token], "duplicate"))
        self.b.tick()
        self.assertEqual(len(self.doc()["events"]), 5)
        self.assertEqual(len(c.materialize(c.step("demo", 5, "redo"))), 8)

    def test_reject_deleted_anchor_preserve_unrelated_edits(self):
        self.send()
        c.commit("demo", 3, lambda _, ns: c.branch_event(ns, "cost", ["餐费"]))
        c.commit("demo", 4, lambda _, ns: c.removal(ns, "route", False))
        with self.assertRaises(ValueError):
            bridge.save_reply("demo", self.b.job, {"answer": "stop"})
        c.step("demo", 5, "undo")
        e = bridge.save_reply("demo", self.b.job, {"answer": "reply"})
        self.assertEqual(e["anchor"], "route")
        self.assertIn("餐费", [n["label"] for n in c.materialize(self.doc()).values()])

    def test_passive_capture_pause_rearm_and_no_history_import(self):
        self.b.tick()
        self.assertEqual(len(self.doc()["events"]), 3)
        self.desktop.feed.insert(0, turn("1", "春季旅行安排有哪些选择？", "春游"))
        self.b.tick()
        self.assertEqual(self.doc()["events"][-1]["anchor"], "route")
        self.b.capture("off")
        self.desktop.feed.insert(0, turn("2", "住宿费用预算", "should not sync"))
        self.b.tick()
        self.b.capture("cost")
        self.desktop.feed.insert(0, turn("3", "继续", "one shot"))
        self.b.tick()
        self.desktop.feed.insert(0, turn("4", "继续", "unrelated"))
        self.b.tick()
        self.desktop.feed.insert(0, turn("5", "住宿费用预算，不要记录", "private"))
        self.b.tick()
        d = self.doc()
        self.assertEqual(len(d["events"]), 5)
        self.assertEqual(d["events"][-1]["answer"], "one shot")
        self.assertEqual(d["events"][-1]["anchor"], "cost")
        self.assertEqual(self.b.watch, "smart")

    def test_concurrent_skill_write_skips_passive_duplicate(self):
        c.commit(
            "demo",
            3,
            lambda _, ns: c.branch_event(ns, "route", [], "计划", "由技能写入"),
        )
        self.desktop.feed.insert(0, turn("1", "春季旅行安排如何做？", "related"))
        self.b.tick()
        self.assertEqual(len(self.doc()["events"]), 4)

    def test_failed_delivery_never_requeues(self):
        with patch.object(self.desktop, "enqueue", side_effect=ValueError):
            token = self.send()
        self.b.tick()
        self.assertTrue(self.b.warning)
        self.assertEqual(token, self.b.job["id"])
        with self.assertRaises(ValueError):
            self.send()
        self.b.release(token, False)
        self.assertIsNone(self.b.job)

    def test_chat_during_queue_keeps_own_target(self):
        token = self.send()
        self.desktop.feed.insert(0, turn("1", "住宿费用预算怎样定？", "单独讨论住宿"))
        self.b.tick()
        self.b.tick()
        self.assertEqual(self.doc()["events"][-1]["anchor"], "cost")
        self.assertEqual(self.b.job["id"], token)
        self.desktop.feed.insert(0, turn("2", self.desktop.messages[token], "排队的回答"))
        self.b.tick()
        self.assertEqual(len(self.doc()["events"]), 5)
        self.assertEqual(self.doc()["events"][-1]["anchor"], "route")

    def test_quoted_map_label_is_not_a_topic_question(self):
        self.assertIsNone(bridge.match_topic(self.doc(), "春季旅行安排这个节点详情里的按钮太多"))
        self.assertEqual(bridge.match_topic(self.doc(), "春季旅行安排怎样调整？"), "route")

    def test_headings_are_not_options(self):
        answer = (
            "## 可选方向\n1. **沿海骑行**\n2. **山间徒步**\n3. **河边露营**\n"
            "## 查新边界\n### 还有遗漏\n## 参考资料\n- **文献清单**"
        )
        self.assertEqual(bridge.infer(answer, "3"), ["沿海骑行", "山间徒步", "河边露营"])
        self.assertEqual(bridge.infer(answer, "5"), [])
        self.assertEqual(bridge.infer("~~~\n## 代码标题\n~~~\n## 总结", "1"), [])
        self.assertEqual(
            c.suggested_branches(
                ["注意事项", "怎么设置边界", "参考文献", "Next steps", "山间徒步"]
            ),
            ["怎么设置边界", "山间徒步"],
        )
        # Manual choices can deliberately be section names.
        manual = c.branch_event(c.materialize(self.doc()), "route", ["参考文献"])
        self.assertEqual(manual["changes"][0]["label"], "参考文献")

    def test_sync_counts_actual_options_and_keeps_the_reply(self):
        choices = ["山间徒步", "城郊骑行", "海边露营", "森林散步", "市集摄影"]
        reply = "、".join(choices) + "。注意事项：大雨改期。"
        token = self.send("auto")
        data = {
            "answer": reply,
            "branches": ["春季旅行安排", *choices, "山间徒步。", {"label": "注意事项"}, "参考资料"],
        }
        with patch.dict("os.environ", CODEX_THREAD_ID=self.session):
            bridge.respond("demo", token, data, [])
        e = self.doc()["events"][-1]
        self.assertEqual(e["answer"], reply)
        self.assertEqual([x["label"] for x in e["changes"]], choices)
        self.assertEqual({x["parent"] for x in e["changes"]}, {"route"})

    def test_retrospective_notes_are_not_user_turns(self):
        doc = self.doc()
        doc["events"][0].update(anchor="@", question="假设的问题", answer="回顾说明")
        ctx = bridge.engine.context(doc, "@")
        self.assertEqual(ctx["conversation"], [])
        self.assertEqual(ctx["retrospective_notes"], ["回顾说明"])

    def test_ambiguous_topics_and_silence(self):
        self.desktop.feed.insert(0, turn("1", "春季旅行安排和住宿费用预算哪个好？", "不要猜"))
        self.b.tick()
        self.b.capture("cost")
        self.desktop.feed.insert(0, turn("2", "请不要保存这个问题", "不能记录"))
        self.b.tick()
        self.assertEqual(len(self.doc()["events"]), 3)

    def test_only_the_bound_workspace(self):
        client = thread_client.Client(self.session, self.root)
        with (
            patch.object(thread_client, "executable", return_value=["codex"]),
            patch("thread_client.subprocess.Popen"),
            patch("thread_client.threading.Thread"),
            patch.object(
                client,
                "_call",
                side_effect=[
                    {},
                    None,
                    {"thread": {"id": self.session, "cwd": str(self.root.parent)}},
                ],
            ),
            self.assertRaisesRegex(ValueError, "项目不一致"),
        ):
            client.turns()
