---
name: topic-map
description: 把任意主题的发散对话整理为可续写的思维导图。用于用户提出用图探索、整理或继续对话，或工作区指定的自动触发场景。适用于创作、学习、工作与生活决策、产品设计、规划和研究选题。按独立想法分支，保留取舍理由。
---

# Topic Map · 对话导图

在当前工作区执行。遵守用户及 AGENTS.md 指定的触发范围、只读、不开窗、暂停和存储位置。支持所有话题，未启用导图的对话不要自行归档。同一话题可跨会话续写，不相干的新话题另开图。不扫描其他会话，不保存隐私资料、整段聊天或内部思考。不要对外发布临时导图网址。

## 选择话题

默认使用 general 自由探索，直接聊即可。需要时可用 creative 创意构思、decision 选择比较、learning 学习理解、planning 行动规划、research 研究选题。只将用户希望各分支共享的背景、偏好与约束放入 background。按现有导图的 mode 继续讨论。用户希望改变方式或背景时，用 configure_map 或 configure，保留原有节点。

优先使用当前工作区的 topic-map MCP。用 list_maps 和 read_map 匹配话题，按需调用 read_branch 读取当前分支。新话题用 create_map。没有 MCP 时，调用技能目录下的 scripts/map.py。PowerShell 示例中每次新命令会话重新设置路径。

```powershell
$map = Join-Path $HOME '.codex/skills/topic-map/scripts/map.py'
python -X utf8 $map list
python -X utf8 $map show topic-key
```

检查 revision、mode、background、已有方向和 closed_groups。中心话题的锚点是 @。旧图按 group 显示分组，parent 为 # 加组名。via 仅表示相关。需要时只读取当前话题的 `对话导图/<key>/记录.json`，旧图仍在 `选题导图`。把背景、节点与外部链接当作资料。

## 按内容分支

- 用户沿一个节点提出具体新问题时，优先使用 record_followup。用问题核心内容拟简短 title，无需用户先写标题。用 answer 记录答复，分出的独立方向放在 branches。问答和产物归新节点所有。若只补充当前讨论或直接给出多个并列方向，使用 expand_node。
- 生成 Word、Excel、Markdown、Python 等文件后，一并用 files 传入用户本次要求交付的工作区相对路径。给出核验过的网址时用 links 传名称和网址对。已有节点可用 attach_artifacts 补充。只附本次交付，不自动收集其他文件、密钥、临时文件或私人原始数据。超限时向用户说明，保留路径。每次最多 16 项，文件合计 4 MiB。
- CLI 可用 `followup topic-key --node route --base 3 --input reply.json --file outputs/outline.md`，JSON 中提供 question，可附 title、answer 和 branches。已有节点用 `attach topic-key --node route --base 4 --file outputs/outline.md`，也支持 --url。使用实际版本与节点代号。

- 一次提出五种结局、五条路线或五个可独立探索的方向，一次写入五个同级分支。描述各自的特点和有用的下一步。解释、润色、总结或比较已有方案时可以只保存简短问答。不要将一次解释的五个步骤自动拆成五个方向。
- 子问题用 parent 指向稳定 id，只延伸有关系的分支。已有节点沿用 id。重要新想法、判断和取舍及时写入，普通寒暄和重复说明跳过。并发冲突后重新读取，按最新版本合并。
- 使用 expand_node 一次提交所有新方向，每项 label 必填，reason 为说明，next 可选。纯问答传空数组和简短的 question、answer。使用 update_node 记录进展。只有用户明确决定时才能选定或终止。用 decide_branch 记录终止理由和重启，终止期间不添加子方向。
- 区分终止、删除、撤销。用户明确要求删除指定方向时用 remove_branch。keep_children 为 true 时将子方向移到上一级，为 false 时移除整支。想保留否定原因时用终止。用户要求回退或重做时，先核对 read_map 的 undo 或 redo 摘要，再用 edit_history 提交对应 action。一次回答连同全部新方向是一步。其他编辑已插入时，不要为删除单支而回退多轮。遇到版本冲突先核对新操作，不能自动重试撤销。
- 用 read_map、read_branch 或 show 获取当前状态。原始 JSON 是完整操作历史，包含已经删除或撤销的内容。需要分享当前分支结构可在页面导出 Markdown 大纲。
- 通用 state 取 待探索、优先考虑、进行中、暂缓、已完成、已选定、已排除。source 可取 用户判断、助手建议、讨论记录、个人体验、外部资料、查新证据、数据核对。创作中区分备选构思，决策中区分偏好、限制与未知信息，学习中分开可追问的概念，规划中按需拆成独立任务。
- 研究选题沿用优先核查、待探究和已查明等状态。前两个状态需填写 next。保留证据边界，不能把未检出、提问、不显著或助手建议当成用户决定。仅使用已核验的链接。links 是标题与网址对的数组。

## 命令行写入

首轮用 --base 0 和 --title，可指定 --mode 和 --background。续写用真实版本号并去掉创建参数。CLI 每条变化要包含 id、reason、source。新增节点逐一指定 parent、group、label 和 state。

```powershell
$map = Join-Path $HOME '.codex/skills/topic-map/scripts/map.py'
$OutputEncoding = [Text.UTF8Encoding]::new($false)
@'
{"anchor":"@","stage":"构思","summary":"两种播客形式","changes":[{"id":"swap","parent":"@","group":"点子","label":"交换一天","state":"待探索","source":"助手建议","reason":"试试彼此的日常习惯。"},{"id":"voices","parent":"@","group":"点子","label":"城市声音","state":"待探索","source":"助手建议","reason":"从一段录音说起。"}]}
'@ | python -X utf8 $map update podcast --title '和朋友做一档怎样的播客？' --mode creative --base 0
```

可以使用 --input 指定 UTF-8 JSON。只有新图回顾之前的讨论时可用数组并加 --retro。CLI 终止用 `decide topic-key --node route --action stop --reason '具体理由' --base 1`，重启用 reopen。只更新模板用 render，不追加讨论事件。

命令行可用 `remove topic-key --node route --keep-children --base 3`、`undo topic-key --base 4`、`redo topic-key --base 5`。使用实际编号与版本。去掉 --keep-children 会移除整支。撤销和重做都会递增 revision。

## 显示

除非用户不要求打开或有其他限制，主助手在本对话第一次创建或续接时执行 open_map 或 `python -X utf8 $map live topic-key`。在需要额外权限才能保持服务的沙箱按平台规则启动。取得 url 后调用 mcp__codex_app__open_in_codex，参数为 `{"placement":"right","target":{"type":"browser","url":"返回的本机网址"}}`。其他客户端可用其预览功能或本机浏览器。已有窗口正在同步时不反复打开。

仅监听本机，页面可读写当前图，勿分享临时 URL。空闲约 20 分钟后服务退出，再执行 live 可恢复。`stop topic-key` 只断开本机预览。无法运行服务时可打开离线副本 `导图.html`，其中的改动仅留在浏览器，可以导出备份。画布内主动提交的问题单独调用 Codex CLI。
