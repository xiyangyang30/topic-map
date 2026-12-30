"""Real MCP initialize, list, write, read and clean shutdown on isolated data."""

import asyncio
import json
import sys
import tempfile
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def test():
    with tempfile.TemporaryDirectory() as tmp:
        script = Path(__file__).resolve().parents[1] / "scripts" / "server_mcp.py"
        proc = StdioServerParameters(
            command=sys.executable, args=["-X", "utf8", str(script), "--workspace", tmp]
        )
        async with stdio_client(proc) as (r, w), ClientSession(r, w) as ses:
            await ses.initialize()
            tools = (await ses.list_tools()).tools
            print([t.name for t in tools])

            async def call(name, **args):
                result = await ses.call_tool(name, dict(key="demo", **args))
                assert not result.isError, result
                return result.structuredContent or json.loads(result.content[0].text)

            await call("create_map", title="一起写一个故事", background="主角经营书店。")
            branches = [
                {"label": x} for x in ("雨中的书店", "沉默的书信", "小镇", "消失的伞", "会说话的钟")
            ]
            result = await call(
                "expand_node",
                base=0,
                anchor="@",
                question="五个方向",
                answer="、".join(b["label"] for b in branches),
                branches=[*branches, {"label": "注意事项"}, {"label": "无关内容", "excerpt": "并未提及"}],
            )
            assert len(result["created"]) == 5
            assert result["created"][0]["state"] == "待探索"
            nid = result["created"][1]["id"]
            await call("expand_node", base=1, anchor=nid, branches=branches[:2])
            await call("decide_branch", base=2, node_id=nid, action="stop", reason="资源不足")
            info = await call("read_map")
            assert len(info["nodes"]) == 7 and info["nodes"][1]["state"] == "已终止"
            await call("decide_branch", base=3, node_id=nid, action="reopen", reason="资源充足")
            info = await call("read_branch", anchor=nid)
            assert len(info["existing"]) == 2 and info["revision"] == 4
            assert info["mode"] == "general" and info["background"] == "主角经营书店。"
            await call("configure_map", base=4, mode="creative")
            await call("update_node", base=5, node_id=nid, state="进行中", reason="正在写开场")
            await call(
                "expand_node",
                base=6,
                anchor=nid,
                branches=[],
                question="开头呢？",
                answer="有一封信。",
            )
            info = await call("read_branch", anchor=nid)
            assert info["background"] == "主角经营书店。" and info["mode"] == "creative"
            assert len(info["existing"]) == 2 and info["conversation"][0]["a"] == "有一封信。"
            other = await call("read_branch", anchor=result["created"][2]["id"])
            assert other["conversation"] == []
            await call("configure_map", base=7, background="")
            assert (await call("read_map"))["background"] == ""
            cut = await call("remove_branch", base=8, node_id=nid, keep_children=False)
            assert len(cut["nodes"]) == 4 and cut["undo"] and not cut["redo"]
            restored = await call("edit_history", base=9, action="undo")
            assert len(restored["nodes"]) == 7 and restored["revision"] == 10
            assert (await call("read_branch", anchor=nid))["conversation"][0]["a"] == "有一封信。"
            assert len((await call("edit_history", base=10, action="redo"))["nodes"]) == 4
            print("OK: subtree deletion, undo and redo with preserved conversation.")
            (Path(tmp) / "example.md").write_text("# 清单", encoding="utf8")
            child = (
                await call(
                    "record_followup",
                    base=11,
                    anchor="@",
                    question="如何开篇？",
                    answer="下雨了。",
                    files=["example.md"],
                )
            )["created"]
            await call(
                "attach_artifacts",
                base=12,
                anchor=child["id"],
                links=[["网址", "https://example.org/"]],
            )
            context = await call("read_branch", anchor=child["id"])
            assert context["conversation"] == [{"q": "如何开篇？", "a": "下雨了。"}]
            assert context["artifacts"] == [
                {"name": "example.md"},
                {"name": "网址", "url": "https://example.org/"},
            ]
            assert not (await call("read_branch", anchor="@"))["artifacts"]
            info = await call("prepare_branch_files", anchor=child["id"])
            assert len(info["inputs"]) == 1
            assert info["inputs"][0]["name"] == "example.md"
            assert (Path(tmp) / info["inputs"][0]["path"]).is_file()
            print("OK: independent follow-up, files and URL ownership.")
            print("OK: 5 + 2 branches, reopen, mode, brief, scoped reply with zero branches.")


if __name__ == "__main__":
    asyncio.run(test())
