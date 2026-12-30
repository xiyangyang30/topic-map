import base64
import io
import json
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from unittest.mock import patch

import artifacts
import core as c
import engine


class GraphTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.old = c.ROOT
        c.ROOT = Path(self.tmp.name).resolve() / "workspace"
        c.commit("demo", 0, [], "主题 </script><script>bad()</script>", create_only=True)

    def tearDown(self):
        c.ROOT = self.old
        self.tmp.cleanup()

    def expand(self, rev=0, anchor="@", labels=None):
        return c.commit(
            "demo",
            rev,
            lambda _, nodes: c.branch_event(
                nodes, anchor, labels if labels is not None else list("甲乙丙丁戊"), "问题", "回答"
            ),
        )

    def test_pdf_search_reads_only_embedded_copies(self):
        with patch("artifacts.subprocess.run") as run:
            with self.assertRaises(ValueError):
                artifacts.pdf_pages({"name": "web.pdf", "url": "https://example.org/p.pdf"})
            with self.assertRaises(ValueError):
                artifacts.pdf_pages(artifacts.packed("bad.pdf", b"broken"))
            with patch("artifacts.os.get_exec_path", return_value=[]):
                result = artifacts.pdf_pages(artifacts.packed("file.pdf", b"%PDF-test"))
                self.assertEqual(result, {"pages": [], "partial": True})
            run.assert_not_called()

    def test_five_more_and_close(self):
        d = self.expand()
        ids = list(c.materialize(d))
        self.assertEqual(len(ids), 5)
        d = self.expand(1, ids[1], ["a", "b", "c", "a"])
        self.assertEqual(len(c.materialize(d)), 8)
        leaf = list(c.materialize(d))[-1]
        c.commit("demo", 2, lambda _, ns: c.decision(ns, ids[1], "stop", "样本或事件不足"))
        with self.assertRaises(ValueError):
            self.expand(3, leaf, ["d"])
        d = self.expand(3, ids[2], ["d"])
        self.assertEqual(c.materialize(d)[ids[1]]["state"], "已终止")
        d = c.commit("demo", 4, lambda _, ns: c.decision(ns, ids[1], "reopen", "新增数据"))
        self.assertEqual(c.materialize(d)[ids[1]]["state"], "待探索")
        d = self.expand(5, leaf, [])
        self.assertEqual(len(c.materialize(d)), 9)
        self.assertIn("样本或事件不足", str(d["events"][2]))

    def test_safety(self):
        d = self.expand()
        self.assertNotIn("</script><script>bad()", c.view(d))
        with self.assertRaises(c.Conflict):
            self.expand(0)
        with self.assertRaises(ValueError):
            c.directory("../a")
        ks = list(c.materialize(d))
        with self.assertRaises(ValueError):
            c.decision(c.materialize(d), ks[0], "stop", " ")
        for payload in [
            {"parent": ks[0]},
            {"links": [["bad", "javascript:bad()"]]},
            {"state": "已选定"},
            {"parent": "unknown"},
        ]:
            with self.assertRaises(ValueError):
                c.commit(
                    "demo",
                    1,
                    {
                        "stage": "test",
                        "summary": "test",
                        "changes": [dict(id=ks[0], reason="test", source="助手建议", **payload)],
                    },
                )
        self.assertEqual(c.load(c.directory("demo")), d)

    def test_modes_and_brief(self):
        for mode, m in c.MODES.items():
            name = "case-" + mode
            d = c.commit(
                name, 0, [], m["example"], mode=mode, background=m["background"], create_only=True
            )
            d = c.commit(name, 0, lambda _, ns, ideas=m["ideas"]: c.branch_event(ns, "@", ideas))
            first = next(iter(c.materialize(d)))
            ctx = engine.context(d, first)
            self.assertEqual(ctx["mode"], mode)
            self.assertEqual(ctx["background"], m["background"])
            self.assertEqual(ctx["guidance"], m["guidance"])
            self.assertEqual(ctx["path"][0]["state"], "待探究" if mode == "research" else "待探索")
            before = c.info(d)["nodes"]
            updated = c.configure(name, 1, "general", "新限制")
            self.assertEqual(c.info(updated)["nodes"], before)
            self.assertEqual(engine.context(updated, first)["background"], "新限制")
            with self.assertRaises(c.Conflict):
                c.configure(name, 1, "creative", "不同的限制")
            with self.assertRaises(ValueError):
                c.configure(name, 2, "bad", "")
        self.assertNotIn("新限制", str(engine.context(c.load(c.directory("demo")), "@")))

    def test_legacy_directory(self):
        c.ROOT = Path(self.tmp.name).resolve() / "对话导图"
        old = c.ROOT.with_name("选题导图") / "old"
        old.mkdir(parents=True)
        saved = {"schema": 1, "title": "原有研究", "events": []}
        c.save(old, saved)
        self.assertEqual(c.directory("old"), old)
        self.assertEqual(c.info(c.load(old))["mode"], "research")
        c.commit("new", 0, [], "出游", create_only=True)
        self.assertEqual({item["mode"] for item in c.listing()}, {"research", "general"})
        self.assertEqual(c.read(old / "记录.json"), saved)
        self.assertEqual(c.directory("new").parent, c.ROOT)
        (c.ROOT / "old").mkdir()
        with self.assertRaises(ValueError):
            c.directory("old")

    def test_legacy_and_isolation(self):
        x = {
            "id": "t",
            "label": "旧方向",
            "group": "组",
            "state": "已查明",
            "reason": "证据",
            "source": "数据核对",
        }
        d = c.commit("demo", 0, {"stage": "stage", "summary": "old", "changes": [x]})
        self.assertEqual(c.parent(c.materialize(d)["t"]), "#组")
        d = self.expand(1, "#组", ["新方向"])
        new = list(c.materialize(d))[-1]
        d = c.commit(
            "demo", 2, lambda _, nodes: c.branch_event(nodes, "t", [], "私有", "不应串入其他分支")
        )
        self.assertNotIn("私有", str(engine.context(d, new)))
        self.assertIn("私有", str(engine.context(d, "t")))

    def test_structured_reply(self):
        d = self.expand()

        def mock_run(cmd, **kwargs):
            self.assertIn("read-only", cmd)
            self.assertIn("--ephemeral", cmd)
            self.assertNotIn("test message", cmd)
            self.assertIn("test message", kwargs["input"].decode())
            data = {
                "answer": ", ".join(f"Example {i}" for i in range(5)),
                "branches": [
                    {"label": f"Example {i}", "reason": "reason", "next": "next",
                     "excerpt": f"Example {i}"}
                    for i in range(6)
                ],
            }
            (Path(kwargs["cwd"]) / "reply.json").write_text(json.dumps(data), "utf8")
            return type("Done", (), {"returncode": 0})

        with (
            patch.object(engine, "cli", return_value=["codex"]),
            patch.object(engine.subprocess, "run", side_effect=mock_run),
        ):
            kept = engine.ask(d, "@", "test message", "auto")["branches"]
            self.assertEqual([b["label"] for b in kept], [f"Example {i}" for i in range(5)])
            self.assertEqual(engine.ask(d, "@", "test message", "0")["branches"], [])

    def test_group_closed(self):
        x = {
            "id": "t",
            "label": "方向",
            "group": "测试",
            "state": "已查明",
            "reason": "证据",
            "source": "数据核对",
        }
        c.commit("demo", 0, {"stage": "stage", "summary": "old", "changes": [x]})
        d = c.commit("demo", 1, lambda _, ns: c.decision(ns, "#测试", "stop", "暂不考虑"))
        self.assertIn("#测试", c.info(d)["closed_groups"])
        with self.assertRaises(ValueError):
            self.expand(2, "t", ["x"])
        c.commit("demo", 2, lambda _, ns: c.decision(ns, "#测试", "reopen"))
        self.assertEqual(len(c.materialize(self.expand(3, "t", ["x"]))), 2)

    def test_followup_owner_and_attachments(self):
        d = self.expand()
        parent, other, *_ = list(c.materialize(d))
        outputs = artifacts.generated([{"name": "清单.md", "content": "# 项目清单"}])
        d = c.commit(
            "demo",
            1,
            lambda _, ns: c.followup_event(
                ns, parent, "如何录制第一期？", "拿出话筒。", "", outputs
            ),
        )
        child = d["events"][-1]["thread"]
        self.assertEqual(c.materialize(d)[child]["label"], "录制第一期")
        self.assertEqual(
            engine.context(d, child)["conversation"], [{"q": "如何录制第一期？", "a": "拿出话筒。"}]
        )
        self.assertFalse(engine.context(d, parent)["conversation"])
        self.assertFalse(engine.context(d, other)["artifacts"])
        self.assertEqual(engine.context(d, child)["artifacts"], [{"name": "清单.md"}])
        self.assertNotIn(outputs[0]["data"], str(c.info(d)))
        d = c.commit(
            "demo",
            2,
            lambda _, ns: c.attach_event(
                ns, child, [{"name": "参考", "url": "https://example.org"}]
            ),
        )
        self.assertEqual(len(c.info(d)["artifacts"][child]), 2)
        self.assertEqual(len(c.info(c.step("demo", 3, "undo"))["artifacts"][child]), 1)
        self.assertNotIn(child, c.info(c.step("demo", 4, "undo"))["artifacts"])
        d = c.step("demo", 5, "redo")
        self.assertEqual(engine.context(d, child)["conversation"][0]["a"], "拿出话筒。")
        d = c.commit("demo", 6, lambda _, ns: c.followup_event(ns, parent, "如何录制第一期？"))
        self.assertTrue(c.materialize(d)[d["events"][-1]["thread"]]["label"].endswith(" · 2"))

    def test_portable_files(self):
        for ext, member in [("xlsx", "xl/worksheets/sheet1.xml"), ("docx", "word/document.xml")]:
            out = artifacts.generated(
                [{"name": "样例." + ext, "content": "清单\t标题\nA & B\t=2+2"}]
            )[0]
            with zipfile.ZipFile(io.BytesIO(base64.b64decode(out["data"]))) as z:
                self.assertIsNone(z.testzip())
                for name in z.namelist():
                    ET.fromstring(z.read(name))
                self.assertIn("A &amp; B", z.read(member).decode())
                self.assertNotIn("<f>", z.read(member).decode())
        for invalid in [
            {"name": "x", "url": "javascript:alert(1)"},
            {"name": "../a.py", "data": "YQ=="},
            {"name": "x.py", "data": "!"},
        ]:
            with self.assertRaises(ValueError):
                artifacts.validate([invalid])
        with self.assertRaises(ValueError):
            artifacts.from_workspace(c.ROOT, ["../other.py"])

    def test_followup_with_parallel_ideas(self):
        d = c.commit(
            "demo",
            0,
            lambda _, ns: c.followup_event(
                ns, "@", "接下来有哪些构思？", "一共五种。", branches=list("甲乙丙丁戊")
            ),
        )
        thread = d["events"][0]["thread"]
        self.assertEqual(engine.context(d, thread)["existing"], list("甲乙丙丁戊"))
        self.assertEqual(engine.context(d, "@")["conversation"], [])
        self.assertEqual(engine.context(d, list(c.materialize(d))[-1])["conversation"], [])
        self.assertFalse(c.materialize(c.step("demo", 1, "undo")))
        self.assertEqual(len(c.materialize(c.step("demo", 2, "redo"))), 6)

    def test_undo_redo_one_answer_and_revision(self):
        original = self.expand()
        d = c.step("demo", 1, "undo")
        self.assertFalse(c.materialize(d))
        self.assertEqual(c.info(d)["revision"], 2)
        self.assertEqual(engine.context(d, "@")["conversation"], [])
        self.assertFalse(c.info(d)["undo"])
        with self.assertRaises(c.Conflict):
            self.expand(1)
        with self.assertRaises(ValueError):
            c.step("demo", 2, "undo")
        d = c.step("demo", 2, "redo")
        self.assertEqual(c.materialize(d), c.materialize(original))
        self.assertEqual(engine.context(d, "@"), engine.context(original, "@"))
        c.step("demo", 3, "undo")
        self.expand(4, labels=["一个新主意"])
        with self.assertRaises(ValueError):
            c.step("demo", 5, "redo")

    def test_delete_out_of_order_and_keep_children(self):
        first, second, *_ = c.materialize(self.expand())
        d = self.expand(1, first, ["小路", "公园"])
        a, b = list(c.materialize(d))[-2:]
        d = self.expand(2, a, ["河畔"])
        leaf = list(c.materialize(d))[-1]
        before = c.commit(
            "demo",
            3,
            {
                "stage": "更新",
                "summary": "保留进展",
                "changes": [
                    {
                        "id": second,
                        "via": [first, a, leaf],
                        "source": "用户判断",
                        "reason": "稍后再讨论",
                    }
                ],
            },
        )
        d = c.commit("demo", 4, lambda _, n: c.removal(n, first, True))
        ns = c.materialize(d)
        self.assertNotIn(first, ns)
        self.assertEqual([c.parent(ns[i]) for i in (a, b, leaf)], ["@", "@", a])
        self.assertEqual(ns[second]["via"], [a, leaf])
        self.assertEqual(c.materialize(c.step("demo", 5, "undo")), c.materialize(before))
        d = c.commit("demo", 6, lambda _, n: c.removal(n, first))
        ns = c.materialize(d)
        self.assertFalse({first, a, b, leaf} & ns.keys())
        self.assertFalse(ns[second]["via"])
        self.assertEqual(ns[second]["reason"], "稍后再讨论")
        self.assertEqual(c.materialize(c.step("demo", 7, "undo")), c.materialize(before))
        self.assertEqual(c.materialize(c.step("demo", 8, "redo")), ns)
        with self.assertRaises(ValueError):
            c.commit("demo", 9, lambda _, n: c.removal(n, "@"))

    def test_history_settings_and_freeze(self):
        c.configure("demo", 0, "creative", "一段设定")
        first = next(iter(c.materialize(self.expand(1))))
        c.commit("demo", 2, lambda _, n: c.decision(n, first, "stop", "条件不允许"))
        self.assertEqual(c.materialize(c.step("demo", 3, "undo"))[first]["state"], "待探索")
        c.step("demo", 4, "undo")
        self.assertEqual(
            c.settings(c.step("demo", 5, "undo")), {"mode": "general", "background": ""}
        )
        self.assertEqual(
            c.settings(c.step("demo", 6, "redo")), {"mode": "creative", "background": "一段设定"}
        )
        c.step("demo", 7, "redo")
        self.assertEqual(c.materialize(c.step("demo", 8, "redo"))[first]["state"], "已终止")

    def test_legacy_preserved_and_conflicts(self):
        d = self.expand()
        old = {"schema": 1, "title": "旧图", "events": d["events"]}
        c.save(c.directory("demo"), old)
        first = next(iter(c.materialize(old)))
        with self.assertRaises(ValueError):
            c.step("demo", 1, "undo")
        self.expand(1, first, ["乙"])
        with self.assertRaisesRegex(ValueError, "同名"):
            c.commit("demo", 2, lambda _, n: c.removal(n, first, True))
        self.assertEqual(c.materialize(c.step("demo", 2, "undo")), c.materialize(old))
        self.assertFalse(c.info(c.load(c.directory("demo")))["undo"])


if __name__ == "__main__":
    unittest.main()
