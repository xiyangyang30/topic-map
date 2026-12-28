import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from unittest.mock import patch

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
        self.assertEqual(c.materialize(d)[ids[1]]["state"], "待探究")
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
            dict(parent=ks[0]),
            dict(links=[["bad", "javascript:bad()"]]),
            dict(state="已选定"),
            dict(parent="unknown"),
        ]:
            with self.assertRaises(ValueError):
                c.commit(
                    "demo",
                    1,
                    dict(
                        stage="test",
                        summary="test",
                        changes=[dict(id=ks[0], reason="test", source="助手建议", **payload)],
                    ),
                )
        self.assertEqual(c.load(c.directory("demo")), d)

    def test_legacy_and_isolation(self):
        x = {
            "id": "t",
            "label": "旧方向",
            "group": "组",
            "state": "已查明",
            "reason": "证据",
            "source": "数据核对",
        }
        d = c.commit("demo", 0, dict(stage="stage", summary="old", changes=[x]))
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
                "answer": "example",
                "branches": [
                    dict(label=f"Example {i}", reason="reason", next="next") for i in range(5)
                ],
            }
            (Path(kwargs["cwd"]) / "reply.json").write_text(json.dumps(data), "utf8")
            return type("Done", (), {"returncode": 0})

        with (
            patch.object(engine, "cli", return_value=["codex"]),
            patch.object(engine.subprocess, "run", side_effect=mock_run),
        ):
            self.assertEqual(len(engine.ask(d, "@", "test message", "auto")["branches"]), 5)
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
        c.commit("demo", 0, dict(stage="stage", summary="old", changes=[x]))
        d = c.commit("demo", 1, lambda _, ns: c.decision(ns, "#测试", "stop", "暂不考虑"))
        self.assertIn("#测试", c.info(d)["closed_groups"])
        with self.assertRaises(ValueError):
            self.expand(2, "t", ["x"])
        c.commit("demo", 2, lambda _, ns: c.decision(ns, "#测试", "reopen"))
        self.assertEqual(len(c.materialize(self.expand(3, "t", ["x"]))), 2)


if __name__ == "__main__":
    unittest.main()
