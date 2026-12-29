# Topic Map · 对话导图

[在线试用](https://xiyangyang30.github.io/topic-map/) · [下载源码包](https://github.com/xiyangyang30/topic-map/archive/refs/heads/main.zip) · [接入 MCP](#接入-mcp)

把发散对话里的想法展开成可以继续聊的分支。一次回答提出五种播客形式，就分出五条路。点进「城市声音地图」可以继续构思录音地点，想润色开场白时也可以只保留问答。

[![操作演示。选中城市声音地图，导入回答并拆成三个分支，删除其中一个，再撤销并回到全图](docs/demo.gif)](https://xiyangyang30.github.io/topic-map/)

**20 秒看完一次探索**　点节点气泡 → 直接追问 → 自动生成标题 → 导入回答并拆成三个分支 → 删除与撤销 → 回看全图。也可以[查看静态截图](docs/preview.png)。

## 先试一下

打开[在线演示](https://xiyangyang30.github.io/topic-map/)，或下载本仓库，直接双击 [docs/index.html](docs/index.html)。在示例中选择「城市声音地图」，再点「清晨的菜场」查看想法和下一步。

1. 点「新建」，写下自己的话题。使用默认的「自由探索」即可开始，也可直接点一种方式下的示例，得到一张独立的新图。
2. 点节点右上角的气泡，直接问「周末去哪里录音？再给我三个点子。」按 Enter，子节点就有了标题。桌面端在卡片旁输入，窄屏使用底部输入框。
3. 点击顶部文件夹切换已保存的图。新建和导入都会打开新的副本。浏览器副本只在当前设备、浏览器和页面路径中保存，换设备或清除浏览数据前请导出 JSON。

### 在节点里接着聊

**本机版**使用已登录的 Codex 生成短标题和回答。点击气泡使用「追问建分支」，新节点保存这次问答和文件。如果回答中出现多个独立的想法，会在这个新节点下继续分叉。想让几个方向直接成为当前节点的下级，可以在普通输入框选择「智能分支」。只想补充已有讨论时，选「只回答」。

**网页版和离线副本**用本地规则提取标题。点「复制提问」检查分支背景，粘贴到你的 AI，再通过「导入回答」补到新节点。「从列表提取方向」可从编号、项目符号或 Markdown 标题提取新方向，核对后保存。只保存问答时，方向列表留空。

「讨论与变更」只展示本节点的问答、操作与修改。点「上级」回看来源，点顶部历史图标浏览整张图的讨论历程。

### 文件与链接

- 节点详情自动收集本节点回答中的网页链接、MCP 附件和本机生成的文件。点「添加」可手动附上文件或网址。文件名相同但内容不同的版本会分别保留。
- 在本机试着问「帮我做一份三行的 Excel 录音准备表，再写一份 Word 清单」。支持生成基础 .xlsx 表格、.docx 文档以及 Markdown、Python 等文本文件。表格为单张工作表，内容按文本保存。代码仅供下载，不自动执行。
- 既有路径引用只提供复制路径，应用不会擅自读取电脑里的文件。需要可下载的副本时，请附上原文件。每次最多 16 项，合计 4 MiB。浏览器存储空间有限，大文件请保留原件。
- 附件随导图、离线页面和 JSON 备份保存，撤销或删除后仍可能存在于历史记录里。本机追问只携带当前节点的附件名称和链接，不会把附件正文传给模型。公开分享建议先检查 Markdown 大纲。

## 改变主意时

| 你想做什么 | 怎么操作 |
|---|---|
| 刚才新增的一批方向都不想要 | 点左下角的撤销。一次问答及其全部新分支算一步 |
| 聊了几轮以后，只想删掉其中一支 | 点进该方向，选择「删除」。也可以右键节点，在详情里点「删除分支」。确认前会显示影响范围 |
| 想删掉中间的一层，留下后面的想法 | 选「仅删除当前节点」，下级会自动接回上一级。遇到同名方向会先提示改名 |
| 想保留被否定的路线和理由 | 选「终止」，填写理由。节点仍留在画布上，可以随时重启 |
| 误删了，或者又想把刚才的结果拿回来 | 点提示里的「撤销」，或用左下角的撤销、重做按钮。重做使用已保存的回答，不再调用模型 |

画布快捷键为 **Ctrl / ⌘ + Z** 撤销，**Ctrl / ⌘ + Shift + Z** 或 **Ctrl + Y** 重做，**Delete** 打开删除确认，**Esc** 取消。编辑文字时沿用输入框自己的快捷键。

每张图独立记录编辑历史。刷新页面、关掉再打开或导入完整备份后仍可撤销和重做。撤销后提交新的内容会清空重做列表。缩放、拖动画布和切换视图不占用撤销步骤。多人或多个助手共用一张图时，撤销针对这张图的最近一次编辑，可先在「讨论历程」查看摘要。

**分享和备份**　从右上角菜单导出 Markdown 大纲，只含当前的标题、层级和状态。JSON 备份保留完整历史，包括撤销和删除过的内容。删除分支不会擦除原始问答。请先检查再分享。

升级前的记录和示例是历史起点。可以单独删除原有分支，撤销和重做从 v0.4 的新编辑开始。请用新版打开含这些操作的备份。

## 选择适合这次对话的方式

每张图都可以单独设置「共同背景」，例如人物设定、学习基础、预算或时间。左上角可随时调整方式和背景。调整会影响后续提示、提问和终止理由，保留已有分支、状态与历史。

| 对话方式 | mode | 可以试试 |
|---|---|---|
| 自由探索 | `general` | 随意聊一个想法，从不同角度展开 |
| 创意构思 | `creative` | 给只在雨天营业的书店写五种结尾 |
| 选择比较 | `decision` | 比较几种通勤方式，按偏好取舍 |
| 学习理解 | `learning` | 从零开始听懂爵士乐 |
| 行动规划 | `planning` | 把一次朋友聚会拆成不同任务 |
| 研究选题 | `research` | 区分假设、证据和可行性 |

以上方式是可选提示。产品设计、职业路径、旅行、生活琐事等话题都可以直接使用自由探索。

画布和离线页面优先使用系统已有的 Noto Serif SC 和 Noto Sans SC，并提供宋体、苹方、微软雅黑等替代字体。页面不向外部字体服务请求数据。

| 功能 | 静态演示 | 本机应用 |
|---|---|---|
| 无限平移、缩放、聚焦分支、展开全图 | 支持 | 支持 |
| 新增、整批提取、终止、重启、历史与 JSON 导出 | 支持 | 支持 |
| 撤销、重做、单节点或整支删除、Markdown 大纲 | 支持 | 支持 |
| 直接追问和标题 | 从问题提取标题，手动接入回答 | Codex 自动命名并回答 |
| 节点产物 | 上传、下载、提取链接 | 另支持模型生成文件和 MCP 归档 |
| 直接提问 | 复制提问，粘贴回答 | 通过已登录的 Codex CLI |
| 多个助手共同维护 | 导出后转入本地 | 通过 MCP 或 CLI 写入项目记录 |
| 存储 | 当前浏览器按图独立保存 | 每个工作区多张图，按文件保存 |

## 本地启动

安装 Python 3.10 以上版本。核心画布只使用标准库。以下命令在仓库根目录运行。Windows 上若只有 `py`，用 `py -3` 替代 `python`。

```sh
python -X utf8 scripts/map.py demo
```

打开命令返回的 `url`，试用本地示例。创建自己的话题可点顶部「新建」，或执行以下命令。

```sh
python -X utf8 scripts/map.py init story --title "一间只在雨天营业的书店" --mode creative --background "写一篇温暖的小故事，主角修伞。"
python -X utf8 scripts/map.py live story
python -X utf8 scripts/map.py list
python -X utf8 scripts/map.py show story
```

建议从自己的项目目录运行脚本绝对路径。新图存放在当前工作目录的 `对话导图/<key>/记录.json`。v0.2 的图保留在 `选题导图`，缺少 mode 时按原有研究方式打开。可在图上切换。两个目录出现相同 key 时，应用会提示先区分名称。使用 `list` 找到已有图的 key，再用 `live` 重新打开。全局技能、MCP 和命令行使用同一个工作目录时会看到同一份数据。`导图.html` 为离线快照，在快照中操作只改变浏览器副本。导入备份到新图用 `python -X utf8 scripts/map.py import story-copy --input 文件名.json`。用 `stop story` 关闭服务，`render story` 重新生成离线页面。

使用 `python -X utf8 scripts/map.py configure story --base 0 --mode general` 调整方式，也可用 `--background` 修改共同背景。把 0 替换为 `show` 返回的当前 revision。请保留自定义背景中的隐私边界。

## 操作

- 按住空白区域拖动画布，用滚轮或双指缩放，按 F 适应窗口。卡片可以单独拖动，位置仅在本次打开期间保留。用右上角「全图」和菜单切换双侧或自上向下布局。
- 左上角菜单按文件、编辑、视图、导出分组。悬停展开子菜单，窄屏点击后在原位切换。键盘支持方向键、Enter 和 Esc。右上角「…」保留常用操作。
- 点击分组聚焦，右键节点看详情。点气泡或「追问」输入问题，按 Shift + Enter 换行。标题可以在详情里修改。
- 在「编辑 → 手动添加分支」可一次输入多行。同一上级下重名会跳过。新追问遇到同名标题会自动编号。终止会暂停节点和下属方向，重启恢复之前的判断。
- 本机直接提问使用 [Codex CLI](https://developers.openai.com/codex/noninteractive/)。先用 `codex login` 登录并确保 `codex` 在 PATH 中。第一次发送前会提示，调用使用现有额度。应用用临时、只读的 `codex exec` 请求结构化回答，模型可能漏拆或重复，结果仍需检查。只带中心话题、对话方式、共同背景、当前路径、直属分支标题与本节点最近五次问答，不读取其他聊天。此调用独立于原来的聊天会话。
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
        "--workspace", "/path/to/your/workspace"
      ]
    }
  }
}
```

也可在独立 Python 环境执行 `python -m pip install "mcp>=1.14,<2"`。把 command 改成该环境内的 Python 绝对路径，args 从 `-X` 开始保留。对于 [Codex MCP](https://developers.openai.com/codex/mcp/) 可直接注册。

```sh
codex mcp add topic-map -- uv run --project /path/to/topic-map python -X utf8 /path/to/topic-map/scripts/server_mcp.py --workspace /path/to/your/workspace
```

可以这样请助手接着聊。

> 用 topic-map 和我构思一档播客。打开导图，给出五种不同的节目形式，作为同级分支写入。再只给第二种形式设计两期节目。先不要替我选定或终止方向。

| MCP 工具 | 用法 |
|---|---|
| list_maps / create_map | 列出当前工作区的图，或按 key 和标题新建，mode 和 background 可选 |
| configure_map | 传 key、base 和需要修改的 mode 或 background。传空字符串清除背景 |
| read_map / read_branch | 读取当前版本、稳定节点编号、状态，或当前分支的上下文 |
| record_followup | 传 key、base、anchor、question，可附 answer、精炼的 title、branches、files 和 links。追问新建子节点，多个方向在其下展开 |
| expand_node | 给当前节点附加问答与同级方向。每项 label 必填，reason、next 可选。只保存问答时传空数组。可附 files 和 links |
| attach_artifacts | 给已有节点附上工作区相对路径 files 和 [名称, 网址] 对组成的 links 数组。导图保存文件副本 |
| update_node | 记录判断、下一步和来源，可附链接 |
| decide_branch | 明确决定后，stop 或 reopen，并填写理由 |
| remove_branch | 传 key、base、node_id 和 keep_children。true 保留下级，false 移除整支 |
| edit_history | 传 key、base 和 action（undo 或 redo）。先核对 read_map 里的 undo 和 redo 摘要 |
| open_map | 获取仅本机可访问的画布地址 |

中心话题的 anchor 是 `@`，已有组用 `#组名`，其他分支用 read_map 返回的 id。base 是最近读取的 revision，冲突后先重新读取。工具只处理配置的工作区，不自动监听全部对话。多个项目可分别指定不同的 MCP 服务器名和工作区。

命令行对应 `python -X utf8 scripts/map.py remove story --node route --keep-children --base 3`、`python -X utf8 scripts/map.py undo story --base 4` 和 `python -X utf8 scripts/map.py redo story --base 5`。将 story、route 和版本号替换为实际值。去掉 `--keep-children` 会移除整条分支。撤销后版本号仍递增，旧版本写入会被拒绝。

用命令行将已有产物附到指定节点时，可运行 `python -X utf8 scripts/map.py attach story --node route --base 6 --file notes/outline.md --url https://example.org`。替换示例路径、网址、节点与版本号。也可用 `followup story --node route --base 6 --input reply.json` 整体写入追问，JSON 中提供 question，其他字段 title、answer、branches 可选，附件通过 --file 和 --url 指定。

## Codex 技能

将本仓库的 `SKILL.md`、`agents`、`scripts`、`assets`、`pyproject.toml` 放在 `~/.codex/skills/topic-map/` 下，不要覆盖自定义版本。新会话可输入 `$topic-map`，例如“用 $topic-map 把刚才聊的三种旅行方案分别画出来，只深入其中的海岛路线”。希望特定对话自动使用，可在项目 `AGENTS.md` 中注明触发范围。技能可以独立工作，MCP 为可选接口。

## 发布自己的演示

运行 `python -X utf8 scripts/build_pages.py`。它只使用 `assets/example.json`、`assets/modes.json` 和界面文件。保持示例无私人数据，推送后在 GitHub 仓库 Settings → Pages 选择 Deploy from a branch，选择 main 与 /docs。见 [GitHub Pages 文档](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。静态页面不托管模型服务，也不应嵌入密钥。

## 隐私与检查

本机预览只绑定 127.0.0.1，20 分钟无请求自动停止。随机地址具有读写当前图和触发本机模型请求的能力，请勿公开。数据未经加密，项目记录、导出文件和截图可能包含私密信息。只向受信任的客户端提供工作区访问，不要把私人对话放到公共仓库中。

```sh
python -X utf8 tests/test_map.py
uv run python -X utf8 tests/check_mcp.py
```

浏览器回归使用 Node.js 与 Playwright。在测试环境安装 playwright 及 Chromium 后运行 `node tests/browser.cjs`。可用 `BROWSER_PATH` 指向本机浏览器，用 `SNAP_DIR` 指定本地截图输出目录。

重新录制演示时，先构建页面，开发环境另装 Playwright、Chromium 和 sharp 0.35 或更高版本，再运行 `node scripts/record_demo.cjs`。脚本在空白浏览器环境使用公开例子和预设回答，录制网页操作，生成 `docs/demo.gif` 和静态预览。无需账号，不读取本地导图。

## 设计参考

节点产物参考了 Xmind 的[附件](https://xmind.com/user-guide/attachment-new)和[链接](https://xmind.com/user-guide/link-new)操作，级联菜单的键盘交互参考了 [W3C 菜单模式](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/)。

从 [ThoughtDAG](https://github.com/chenxiachan/thoughtdag) 借鉴分支对话的思路。[tldraw](https://tldraw.dev/sdk-features/history) 展示了怎样把多个变化合并为一步撤销。[SimpleMindMap](https://wanglin2.github.io/mind-map-docs/course/course3.html) 和 [React Flow](https://reactflow.dev/examples/nodes/delete-middle-node) 展示了单独移除中间节点并接回下级的操作。画布、分支记录器和 MCP 接口独立实现。
