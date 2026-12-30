"""Optional local stdio MCP server. Scope is fixed by the operator at startup."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
from mcp.server.fastmcp import FastMCP

server = FastMCP("Myco limited briefing")
cli = Path(__file__).resolve().parents[1] / "myco-hub" / "cli.mjs"

@server.tool()
def briefing() -> dict:
    """Return tool states and counts for the configured local briefing."""
    try:
        process = subprocess.run(
            [node, str(cli), "summary", str(project), record],
            cwd=cli.parent, capture_output=True, timeout=20, check=True
        )
        return json.loads(process.stdout)
    except (ValueError, OSError, subprocess.SubprocessError):
        return {"state": "unavailable"}

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Use bridge.py PROJECT CONTEXT_ID")
    node = shutil.which("node")
    project = Path(sys.argv[1]).resolve(strict=True)
    record = sys.argv[2]
    if not node or not project.is_dir():
        raise SystemExit("Node and a project folder are required")
    server.run(transport="stdio")
