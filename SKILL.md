---
name: topic-map
description: 维护跨对话续写的研究选题导图。在选题发散、比较、查新、可行性判断、终止和重启方向时使用。用户点名导图时也适用。普通任务不自动建图。
---

# 选题导图

在当前项目目录执行。默认同一项目、同一课题续写同一图。尊重用户指定的只读、不开窗、暂停记录和存储位置。不要扫描其他会话、保存病人资料、整段聊天、私密信息或内部思考。不要把临时导图网址发布到外部。

## 读取

使用本技能目录中的 `scripts/map.py`。Windows PowerShell 示例，每次新命令会话重新设置路径。

```powershell
$map = Join-Path $HOME '.codex/skills/topic-map/scripts/map.py'
python -X utf8 $map list
python -X utf8 $map show topic-key
```

按具体研究问题匹配标题与方向。先获取 revision、节点和 closed_groups。旧图按 group 显示分组，parent 为 # 加组名。中心问题的锚点是 @。原有 via 只表示相关，不能用来决定父子关系。需核对历程时只读本主题的 `选题导图/<key>/记录.json`。

## 组织内容

- 独立探索方向才是节点。一次提出五个方向就一次写入五个同级节点，保留每个方向自己的理由和下一步。追问只解释已有判断时，留在原节点，避免重复建节点。子问题使用 parent 指向具体方向的稳定 id，不把另一个大分支的对话带进来。
- 有实质新判断时及时记录，普通寒暄和重复说明跳过。旧节点沿用 id，只提交有变化的字段及 reason、source。保留原有记录。并发冲突后重新读取，按最新版本合并。
- state 取 优先核查、待探究、暂缓、已查明、已选定、已排除。source 取 用户判断、助手建议、查新证据、数据核对、讨论记录。只有用户明确决定时才能选定。排除具体假设时写明证据边界，不能把未检出、提问、不显著或助手建议当成用户决定。终止方向需要用户明确选择和理由。终止期间不添加子方向，重启时恢复原状态。
- 仅使用已核验的链接。links 为标题与网址对的数组。探索节点应填写 next。无新信息只打开或筛选，不写入。

## 写入

有 topic-map MCP 时可用 list_maps、read_map、read_branch、create_map、expand_node、update_node、decide_branch、open_map。expand_node 以 branches 数组一次发送全部新方向。纯问答可以传空数组和简短的 question、answer。没有 MCP 时，使用内置 CLI，首轮用 --base 0 和 --title，续写用真实版本号并去掉 --title。

```powershell
$map = Join-Path $HOME '.codex/skills/topic-map/scripts/map.py'
$OutputEncoding = [Text.UTF8Encoding]::new($false)
@'
{"anchor":"@","stage":"划分问题","summary":"分开考察两条路径。","changes":[{"id":"route","parent":"@","group":"出行体验","label":"通勤路线","state":"待探究","source":"助手建议","reason":"出行时间可能影响选择。","next":"对照可选路线。"},{"id":"shade","parent":"@","group":"出行体验","label":"遮阴条件","state":"待探究","source":"助手建议","reason":"步行过程的热舒适可能有影响。","next":"核查遮阴资料。"}]}
'@ | python -X utf8 $map update topic-key --title '城市步行体验' --base 0
```

可以使用 --input 指定 UTF-8 JSON。可选 anchor 表示问答所在节点，须是已有节点、分组或中心。新增方向逐一指定 parent。多组更新可不填 anchor。只有新图按历史阶段回溯时可用数组并加 --retro。CLI 终止或重启使用 `decide topic-key --node route --action stop --reason '具体理由' --base 1`，重启用 reopen。仅模板变更使用 render，无需追加事件。

## 显示

除非用户不要求打开或有其他限制，主助手在本对话第一次创建或续接时执行 `python -X utf8 $map live topic-key`。在需要额外权限才能保持服务的沙箱按平台规则启动。取得 url 后调用 mcp__codex_app__open_in_codex，参数为 `{"placement":"right","target":{"type":"browser","url":"返回的本机网址"}}`。其他客户端可用其预览功能或本机浏览器。已有窗口正在同步时不反复打开。

仅监听本机，页面可读写当前图，勿分享临时 URL。空闲约 20 分钟后服务退出，再执行 live 可恢复。`stop topic-key` 只断开本机预览。无法运行服务时可打开离线副本 `导图.html`，其中的改动仅留在浏览器，可以导出备份。画布中用户主动提交的问题单独调用 Codex CLI，无需把这些问答再抄回聊天。
