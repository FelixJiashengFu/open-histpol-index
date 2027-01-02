# OpenHistPolIndex MCP server and CLI

Search the atlas from an AI assistant or a terminal. No dependencies, Node 18 or later, read-only.

[中文](#中文)

## MCP server

```bash
git clone --depth 1 https://github.com/FelixJiashengFu/open-histpol-index.git
claude mcp add openhistpolindex -- node "$PWD/open-histpol-index/mcp/server.mjs"
```

Other MCP clients take the same command in their configuration file:

```json
{ "mcpServers": { "openhistpolindex": { "command": "node", "args": ["/path/to/open-histpol-index/mcp/server.mjs"] } } }
```

| Tool | What it does |
|---|---|
| `search_atlas` | Search with filters for domain, subfield, period, region, platform, language and stars |
| `get_entry` | Everything the atlas knows about one entry |
| `atlas_overview` | All ids that the filters accept, with counts |
| `research_guide` | Step-by-step research guides, in English or Chinese |
| `whats_new` | Newly indexed active tools and rising entries of the last weekly sync (with `created_date` and `pushed_days`) |

## Command line

```bash
node mcp/cli.mjs search "roll call votes" --language R --limit 5
node mcp/cli.mjs search 族谱 --lang zh
node mcp/cli.mjs show mittagessen/kraken
node mcp/cli.mjs ids
node mcp/cli.mjs guide old-maps
```

Add `--json` for machine-readable output.

## Where the data comes from

In a checkout, the files in `public/data` are used. Elsewhere the published files are downloaded from the website and kept for a day in `~/.cache/open-histpol-index`. `OHP_DATA_DIR` points to another folder.

## 中文

在 AI 助手或终端里查询图谱。无依赖，需要 Node 18 以上，只读。

- **接入 MCP**：克隆仓库后运行上面的 `claude mcp add` 命令，或把 JSON 配置写进其他 MCP 客户端。
- **命令行**：`node mcp/cli.mjs search 族谱 --lang zh` 搜索，`ids` 列出全部可用的领域、时期、地区编号，`guide old-maps --lang zh` 显示研究路线。加 `--json` 输出 JSON。
- **数据来源**：在仓库内直接读 `public/data`；在别处则从网站下载并缓存一天。
