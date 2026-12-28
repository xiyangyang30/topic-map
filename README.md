# Topic Map · 选题导图

[在线试用](https://xiyangyang30.github.io/topic-map/) · [下载源码包](https://github.com/xiyangyang30/topic-map/archive/refs/heads/main.zip) · [接入 MCP](#接入-mcp)

在一张可缩放的画布上保留研究问题、证据与取舍。一次回答给出五个独立方向，就在同一节点下生成五条分支。只解释概念的问答可以留在原节点。

![五条探索方向的演示图](docs/preview.png)

## 先试一下

打开[在线演示](https://xiyangyang30.github.io/topic-map/)，或下载本仓库，直接双击 [docs/index.html](docs/index.html)。这是一个有关城市步行的虚构示例。点选任意方向，试用「加分支」「终止」「重启」。选择「导入回答」可从编号列表提取方向，检查后再保存。浏览器副本会保留在本机，请在换浏览器、换设备或清除缓存前导出 JSON。

画布和离线页面优先使用系统已有的 Noto Serif SC 和 Noto Sans SC，并提供宋体、苹方、微软雅黑等替代字体。页面不向外部字体服务请求数据。

| 功能 | 静态演示 | 本机应用 |
|---|---|---|
| 无限平移、缩放、聚焦分支、展开全图 | 支持 | 支持 |
| 新增、整批提取、终止、重启、历史与 JSON 导出 | 支持 | 支持 |
| 直接提问 | 粘贴已有答案 | 通过已登录的 Codex CLI |
| 多个助手共同维护 | 导出后转入本地 | 通过 MCP 或 CLI 写入项目记录 |
| 存储 | 当前浏览器的单图副本 | 每个工作区多张图，按文件保存 |

## 本地启动

安装 Python 3.10 以上版本。核心画布只使用标准库。以下命令在仓库根目录运行。Windows 上若只有 `py`，用 `py -3` 替代 `python`。

```sh
python -X utf8 scripts/map.py demo
```

打开命令返回的 `url`，试用本地示例。创建自己的课题可从画布菜单新建，或执行以下命令。

```sh
python -X utf8 scripts/map.py init walk --title "如何改善短距离出行？"
python -X utf8 scripts/map.py live walk
python -X utf8 scripts/map.py list
python -X utf8 scripts/map.py show walk
```

建议从自己的项目目录运行脚本绝对路径。主数据在当前工作目录的 `选题导图/<key>/记录.json`。全局技能、MCP 和命令行使用同一个工作目录时会看到同一份数据。`导图.html` 为离线快照，在快照中操作只改变浏览器副本。导入备份到新图用 `python -X utf8 scripts/map.py import walk-copy --input 文件名.json`。用 `stop walk` 关闭服务，`render walk` 重新生成离线页面。

## 操作

- 按住空白区域拖动画布，用滚轮或双指缩放，按 F 适应窗口。卡片可以单独拖动，位置仅在本次打开期间保留。用右上角「全图」和菜单切换双侧或自上向下布局。
- 点分组聚焦，下方输入框会随当前节点切换。点叶节点查看资料和历史，点「追问」回到输入框。选择「智能分支」「只回答」或指定 1、3、5 个方向。用 Shift + Enter 换行。
- 「加分支」支持一次输入多行。同一上级下重名会跳过。相邻分支的问答独立。用户终止一个节点后会暂停它和下属方向，重启恢复之前的判断。暂缓和证据排除单独保留。
- 本机直接提问使用 [Codex CLI](https://developers.openai.com/codex/noninteractive/)。先用 `codex login` 登录并确保 `codex` 在 PATH 中。第一次发送前会提示，调用使用现有额度。应用用临时、只读的 `codex exec` 请求结构化回答，模型可能漏拆或重复，结果仍需检查。仅带中心问题、当前路径、直属分支标题与本节点最近五次问答，不读取其他聊天。此调用独立于原来的聊天会话。
- 其他 AI 可通过下方 MCP 直接写回答和分支，无需安装 Codex。MCP 本身不保证宿主提供常驻侧边栏。使用宿主的网页预览或本机浏览器打开 `open_map` 返回的地址。画布会自动读入后续修改。

## 接入 MCP

安装 [uv](https://docs.astral.sh/uv/)，为支持本地 stdio 的 MCP 客户端添加服务器。把下面的两个仓库路径和工作区替换为真实绝对路径，Windows 可用正斜杠。首次运行需下载 [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk)。仓库 `pyproject.toml` 定义可用版本。

```json
{
  "mcpServers": {
    "topic-map": {
      "command": "uv",
      "args": [
        "run", "--project", "/path/to/topic-map", "python", "-X", "utf8",
        "/path/to/topic-map/scripts/server_mcp.py",
        "--workspace", "/path/to/your/research"
      ]
    }
  }
}
```

也可在独立 Python 环境执行 `python -m pip install "mcp>=1.14,<2"`。把 command 改成该环境内的 Python 绝对路径，args 从 `-X` 开始保留。对于 [Codex MCP](https://developers.openai.com/codex/mcp/) 可直接注册。

```sh
codex mcp add topic-map -- uv run --project /path/to/topic-map python -X utf8 /path/to/topic-map/scripts/server_mcp.py --workspace /path/to/your/research
```

可以交给助手这样一个任务：

> 用 topic-map 创建一个关于城市步行体验的课题，打开导图。提出五个可分别验证的方向，用一次 expand_node 写成同级分支。随后只在第二个方向下增加两个子问题。未经我明确决定不要终止方向。

| MCP 工具 | 用法 |
|---|---|
| list_maps / create_map | 列出当前工作区的图，或按 key 和标题新建 |
| read_map / read_branch | 读取当前版本、稳定节点编号、状态，或当前分支的上下文 |
| expand_node | 传 key、base、anchor、branches。每项含 label、reason、next。可另带 question 和 answer。只保存问答时传空数组 |
| update_node | 记录判断、下一步和来源，可附链接 |
| decide_branch | 明确决定后，stop 或 reopen，并填写理由 |
| open_map | 获取仅本机可访问的画布地址 |

中心问题的 anchor 是 `@`，已有组用 `#组名`，其他分支用 read_map 返回的 id。base 是最近读取的 revision，冲突后先重新读取。工具只处理配置的工作区，不自动监听全部对话。多个项目可分别指定不同的 MCP 服务器名和工作区。

## Codex 技能

将本仓库的 `SKILL.md`、`agents`、`scripts`、`assets`、`pyproject.toml` 放在 `~/.codex/skills/topic-map/` 下，不要覆盖自定义版本。新会话可输入 `$topic-map`，例如“用 $topic-map 打开本课题的思维导图，把刚才三个方案分别记录”。希望讨论选题时自动使用，可在项目 `AGENTS.md` 中注明触发范围。技能可以独立工作，MCP 为可选接口。

## 发布自己的演示

运行 `python -X utf8 scripts/build_pages.py`。它只读取 `assets/example.json` 和界面文件。保持示例无私人数据，推送后在 GitHub 仓库 Settings → Pages 选择 Deploy from a branch，选择 main 与 /docs。见 [GitHub Pages 文档](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。静态页面不托管模型服务，也不应嵌入密钥。

## 隐私与检查

本机预览只绑定 127.0.0.1，20 分钟无请求自动停止。随机地址具有读写当前图和触发本机模型请求的能力，请勿公开。数据未经加密，项目记录、导出文件和截图可能包含私密信息。只向受信任的客户端提供工作区访问，不要把研究记录放到公共仓库中。

```sh
python -X utf8 tests/test_map.py
uv run python -X utf8 tests/check_mcp.py
```

浏览器回归使用 Node.js 与 Playwright。在测试环境安装 playwright 及 Chromium 后运行 `node tests/browser.cjs`。可用 `BROWSER_PATH` 指向本机浏览器，用 `SNAP_DIR` 指定本地截图输出目录。

界面思路受到 [ThoughtDAG](https://github.com/chenxiachan/thoughtdag) 启发。画布、分支记录器和 MCP 接口独立实现。
