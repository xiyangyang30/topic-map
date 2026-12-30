# Topic Map · 对话导图

[在线试用](https://xiyangyang30.github.io/topic-map/) · [下载源码包](https://github.com/xiyangyang30/topic-map/archive/refs/heads/main.zip) · [接入 MCP](#接入-mcp)

把发散对话里的想法展开成可以继续聊的分支。一次回答提出五种播客形式，就分出五条路。点进「城市声音地图」可以继续构思录音地点，想润色开场白时也可以只保留问答。

[![Topic Map 网页版操作演示。展开和收起分支，在节点追问，导入回答并拆出三个地点，查看详情，撤销误删，搜索并预览附件，最后回到全图。](docs/demo.gif)](https://xiyangyang30.github.io/topic-map/)

**28 秒看完一次探索**　展开「城市声音地图」，追问周末去哪儿录音。导入回答后，三个地点各成一支，录音提醒留在原回答里。撤销误删后，搜「农贸市场」还能直接跳到试录清单里写着「菜场」的那一行。[查看静态截图](docs/preview.png)

## 先试一下

打开[在线演示](https://xiyangyang30.github.io/topic-map/)，或下载本仓库，直接双击 [docs/index.html](docs/index.html)。在示例中选择「城市声音地图」，再点「清晨的菜场」查看想法和下一步。

1. 点「新建」，写下自己的话题。使用默认的「自由探索」即可开始，也可直接点一种方式下的示例，得到一张独立的新图。
2. 点节点右上角的气泡，直接问「周末去哪里录音？再给我三个点子。」按 Enter，子节点就有了标题。桌面端在卡片旁输入，窄屏使用底部输入框。
3. 点击顶部文件夹切换已保存的图。新建和导入都会打开新的副本。浏览器副本只在当前设备、浏览器和页面路径中保存，换设备或清除浏览数据前请导出 JSON。

### 在节点里接着聊

**连接当前 Codex 对话**　从同一项目的 Codex 对话运行 `python -X utf8 /path/to/topic-map/scripts/map.py live my-map --connect`，将 my-map 换成现有导图的代号。也可以安装下方技能后说“用 $topic-map 把这张导图连接到当前对话”。确认右下角显示「当前对话」后，点击节点气泡输入问题。

- **导图 → 聊天**　通过本地 [Codex App Server](https://developers.openai.com/codex/app-server/) 的消息队列提交给当前会话，使用该会话已有的模型、工具、上下文、额度和权限。对话忙时等本轮结束，保持桌面端打开。发出前可用回形针附文件。输入框旁的「当前对话」可查看状态、撤回尚未处理的排队消息或解除等待。
- **聊天 → 导图**　技能按讨论内容更新方向并附上交付物。节点追问按编号回写，连接期间还会检查这条会话的新增问答摘要。普通消息唯一匹配至少四个字符的完整节点名时自动收录。想把“继续”“展开说说”明确放到某处，选节点，点「当前对话 → 下一轮收进…」。也可暂停自动收录。过往聊天不批量导入。
- **文件和分支**　请使用配套技能，以便助手调用 `respond` 回写文件、链接和内容分支。即使没有结构化回写，只要该客户端能从同一会话读到已完成的答复，服务也会按编号回收正文。不会凭聊天里出现的路径自动读取本机文件。
- **适用范围**　需要从 Codex 对话内启动且有 CODEX_THREAD_ID，客户端需支持实验性的 thread/queue/add、thread/queue/list 和 thread/turns/list。当前目录须和会话的工作目录一致。不支持时会显示连接提示，不会偷偷改用独立模型。没有打开原会话时，排队成功也可能仍在等待。

**独立本机模式**　省略 `--connect` 时使用临时 CLI。该模式没有当前会话的上下文，适合独立构思。点气泡使用「追问建分支」。选择「智能分支」按内容拆分，选择「只回答」补充现有节点。

**网页版和离线副本**用本地规则提取标题。点「复制提问」检查分支背景，粘贴到你的 AI，再通过「导入回答」补到新节点。「从列表提取方向」可从编号、项目符号或 Markdown 标题提取新方向，核对后保存。只保存问答时，方向列表留空。

有下级的节点左上角会显示 **＋ / −**。点它只展开或收起该分支，其他分支继续留在画布上。点击节点正文可聚焦，右键可看详情。折叠只改变当前视图，不会更改内容或占用撤销步骤。

节点详情保留说明、下一步、文件和当前问答。较早的记录与回顾笔记默认收起，搜索命中后会自动展开。下级方向在画布上查看，关联信息仍保存在导图里。点「上级」回看来源，点顶部历史图标浏览整张图的讨论历程。

**怎样判断是否分支**　例如回答里有五种节目形式、一段设备提醒和参考链接，导图应生成五个方向。提醒与来源留在回答里。独立本机模式会核对每个选项对应的原文片段。通过 MCP 和当前对话回写时，提供 `excerpt` 也会做这项检查。网页导入按列表结构和标题筛选，保存前仍可手动修改。规则无法保证理解所有语境。

### 说出追问，听取回答

点追问框右侧的麦克风，说完点 **转成文字**，可以先修改再发送。也可以点 **↑** 直接提交。每次最多 90 秒，到时只填入文字。**取消** 或 Esc 会恢复原草稿，切换节点或离开页面会停止录音。节点详情里的 **朗读** 使用[设备本地语音](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService)播放本节点的最新回答，没有回答时读节点说明。可随时点停止。

**本机离线识别**　可选。用启动导图的同一个 Python 环境在仓库目录执行一次下列命令，然后刷新本地实时页。首次升级旧版本时重新运行 `live` 并打开新地址。

```sh
python -X utf8 scripts/voice.py install
python -X utf8 scripts/voice.py check
```

安装需要联网、pip 和兼容的 [sherpa-onnx](https://k2-fsa.github.io/sherpa/onnx/sense-voice/pretrained.html) 二进制包。[SenseVoice 量化模型](https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17)约 239 MB，安装时核对校验值。语音组件单独放在 `~/.topic-map/voice`。首次识别时需要加载模型。录音经当前导图的本机地址交给 CPU 识别，Topic Map 不保存音频，识别失败时不会切换到在线服务。提交后，文字和键入的问题走同一条路径，包括所选节点、分支方式及原有的首次发送确认。

**网页演示、离线 HTML 或未安装模型的实时页**　支持时提供[浏览器中文听写](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)。浏览器可能将音频发给在线服务，首次使用前会提示。涉及隐私的内容建议使用上面的本机离线识别。静态页的 ↑ 只保存追问，不会联系 Codex。

录音需要[麦克风权限](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)。若内嵌窗口无法录音，可在支持录音的浏览器中打开同一个本机网址，或在输入框使用系统听写（Windows 为 Win + H）。

### 文件与链接

- 节点详情自动收集本节点回答中的网页链接、MCP 附件和本机生成的文件。点「添加」可手动附上文件或网址。文件名相同但内容不同的版本会分别保留。
- **点文件名预览，点右侧下载箭头保存原件。** 关闭窗口或按 Esc 回到刚才的节点。试试播客示例中心话题下的「五种节目的试录清单.csv」。预览直接读取导图内的副本，无需上传到在线转换服务。
- Excel（.xlsx）打开后直接显示工作簿内容，按原列顺序显示文本、可识别的格式和网页链接。多张工作表可在底部切换。CSV 和 TSV 也按原行列显示。窄屏可左右滚动。公式只读缓存结果或公式文本，不重新计算。图表、合并单元格和特殊数字格式可能与原件不同。
- Word（.docx）和 PowerPoint（.pptx）提取文字，Markdown 和 HTML 显示简化的阅读版。代码以纯文本显示，图片可切换原始大小。PDF 依赖浏览器内置阅读器。旧版 Office 二进制文件、压缩包和部分专用格式仅提供下载。大型或加密文档可能无法完整预览。
- 已连接时，可以请当前助手读附件、查阅资料、生成文件，再把实际交付物放回节点。独立模式内置的基础生成器可生成单表 Excel、简单 Word 文档和文本文件。下载代码不会执行它。
- 既有路径引用只提供复制路径，应用不会擅自读取电脑里的文件。需要预览或下载时，请附上原文件。每次最多 16 项，合计 4 MiB。浏览器存储空间有限，大文件请保留原件。
- 附件随导图、离线页面和 JSON 备份保存，撤销或删除后仍可能存在于历史记录里。已连接时，当前路径的附件会在项目导图目录的 `.sync` 下准备工作副本。其他分支默认仅提供文件名和节点编号。独立模式仅传文件名和链接。备份、日志、私有工作副本和本机预览地址请勿对外分享。

### 搜索整张导图

点顶部放大镜，或按 **Ctrl / ⌘ K**。用空格分隔关键词，顺序不限。可以限定为节点、讨论、链接或附件，再筛选节点状态。即使当前画布只展开了一个分支，也会查整张图的有效内容。已终止的分支仍可查到，已删除或已撤销的内容不参与搜索。

- 试搜「农贸市场」，可以找到示例中的「菜场」。搜索忽略大小写、全半角和常见标点，支持一组常用近义表达。没有直接或近义命中时，较长的词会尝试一处拼写差异。带数字的编号不做拼写纠正。
- 有项目专用叫法时，在「调整背景」的共同背景里单独写一行 `近义词：样片=试播片=先导片`，每组一行。这些词只随当前图生效。近义匹配用于查找，原文保持不变。
- 点结果上方的路径进入节点，点链接直接打开原网页。网址只检索已保存的标题和地址，搜索不会访问网页。点附件正文结果可以定位至工作表的行、文档段落或代码行，关闭预览回到原搜索。
- 所有附件均可按文件名检索。Excel、CSV、TSV 按行检索，Word、PPT、Markdown、网页报告与代码等检索可提取的文字。本机服务如能找到系统的 `pdftotext`，还可以搜索 PDF 文本层并按页定位，最多读取前 500 页和 2 MB 文字。离线 HTML 和 GitHub Pages 的 PDF 只检索文件名。图片与扫描件不做文字识别。
- 搜索在本机运行，不调用模型。只有路径时可以查文件名和路径，搜索不会沿路径读取本地文件。超大、加密或不支持的文件可能只索引部分正文或文件名。

## 改变主意时

| 你想做什么 | 怎么操作 |
|---|---|
| 只想临时收起一个方向 | 点节点左上角的减号，再点加号可恢复 |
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
| 节点产物 | 上传、预览、下载、提取链接 | 另支持模型生成文件和 MCP 归档 |
| 直接提问 | 复制提问，粘贴回答 | 连接当前 Codex 对话，或单独调用 CLI |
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
- 独立本机模式使用 [Codex CLI](https://developers.openai.com/codex/noninteractive/)。先用 `codex login` 登录并确保 `codex` 在 PATH 中。应用用临时、只读的 `codex exec` 请求结构化回答。首次发送前会提示。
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
| prepare_branch_files | 为有本地文件权限的宿主准备指定路径上的附件副本，并返回项目相对路径 |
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

节点回写命令为 `python -X utf8 scripts/map.py respond my-map --request <请求编号> --input reply.json --file outputs/report.md`。reply.json 提供 title、answer、branches、links，可选 resolved 和 next。每份文件用单独的 --file 指定。请求编号由服务产生，仅绑定的会话能写回。旧节点被删除、终止或改变上级时暂停回写，避免将回答移到其他分支。用 `python -X utf8 scripts/map.py context my-map --node route` 可为节点取出本地资料包。

## 发布自己的演示

运行 `python -X utf8 scripts/build_pages.py`。它只使用 `assets/example.json`、`assets/modes.json` 和界面文件。保持示例无私人数据，推送后在 GitHub 仓库 Settings → Pages 选择 Deploy from a branch，选择 main 与 /docs。见 [GitHub Pages 文档](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。静态页面不托管模型服务，也不应嵌入密钥。

## 隐私与检查

本机预览只绑定 127.0.0.1，20 分钟无请求自动停止。随机地址具有读写当前图和触发本机模型请求的能力，请勿公开。数据未经加密，项目记录、导出文件和截图可能包含私密信息。只向受信任的客户端提供工作区访问，不要把私人对话放到公共仓库中。

```sh
python -X utf8 -m unittest discover -s tests
uv run python -X utf8 tests/check_mcp.py
```

浏览器回归使用 Node.js 与 Playwright。在测试环境安装 playwright 及 Chromium 后运行 `node tests/browser.cjs`。可用 `BROWSER_PATH` 指向本机浏览器，用 `SNAP_DIR` 指定本地截图输出目录。

重新录制演示时，先构建页面，开发环境另装 Playwright、Chromium 和 sharp 0.35 或更高版本，再运行 `node scripts/record_demo.cjs`。脚本在空白浏览器环境使用公开例子和预设回答，录制网页操作，生成 `docs/demo.gif` 和静态预览。无需账号，不读取本地导图。

## 设计参考

节点产物参考了 Xmind 的[附件](https://xmind.com/user-guide/attachment-new)和[链接](https://xmind.com/user-guide/link-new)操作，级联菜单的键盘交互参考了 [W3C 菜单模式](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/)。

从 [ThoughtDAG](https://github.com/chenxiachan/thoughtdag) 借鉴分支对话的思路。[tldraw](https://tldraw.dev/sdk-features/history) 展示了怎样把多个变化合并为一步撤销。[SimpleMindMap](https://wanglin2.github.io/mind-map-docs/course/course3.html) 和 [React Flow](https://reactflow.dev/examples/nodes/delete-middle-node) 展示了单独移除中间节点并接回下级的操作。画布、分支记录器和 MCP 接口独立实现。
