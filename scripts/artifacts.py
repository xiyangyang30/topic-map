"""Portable attachments. Only explicit CLI/MCP file arguments may read workspace files."""

from __future__ import annotations

import base64
import csv
import io
import os
import re
import subprocess
import zipfile
from pathlib import Path
from urllib.parse import urlsplit
from xml.sax.saxutils import escape

LIMIT = 4 * 1024 * 1024
TYPES = {
    "xlsx",
    "xls",
    "docx",
    "doc",
    "pdf",
    "ppt",
    "pptx",
    "csv",
    "tsv",
    "txt",
    "md",
    "py",
    "r",
    "json",
    "ipynb",
    "jpg",
    "jpeg",
    "webp",
    "png",
    "gif",
    "zip",
    "html",
    "js",
    "sql",
    "tex",
    "yaml",
    "yml",
    "sav",
    "dta",
    "rds",
}


def check(ok, message="附件格式无效"):
    if not ok:
        raise ValueError(message)


def validate(items):
    check(isinstance(items, list) and 1 <= len(items) <= 16, "一次可附加 1 到 16 项文件或链接")
    size = 0
    for item in items:
        check(isinstance(item, dict))
        name = item.get("name")
        check(isinstance(name, str) and 0 < len(name.strip()) <= 180)
        if set(item) == {"name", "url"}:
            url = item["url"]
            check(
                isinstance(url, str) and len(url) <= 4096 and not re.search(r"[\x00-\x20\\]", url)
            )
            u = urlsplit(url)
            check(
                u.scheme in ("http", "https")
                and u.hostname
                and u.username is None
                and u.password is None,
                "请使用完整的 http 或 https 网址",
            )
        else:
            check(set(item) == {"name", "data"} and isinstance(item["data"], str))
            check(
                not re.search(r'[\\/:*?"<>|\x00-\x1f]', name)
                and Path(name).suffix[1:].lower() in TYPES,
                "附件名称或文件类型不支持",
            )
            size += len(base64.b64decode(item["data"], validate=True))
            check(size <= LIMIT, "每次附件合计最多 4 MB")
    return items


def packed(name, data):
    return {"name": name, "data": base64.b64encode(data).decode("ascii")}


def pdf_pages(item):
    """Optional local PDF text layer. Accept embedded bytes only, never a path or URL."""
    validate([item])
    check("data" in item and item["name"].lower().endswith(".pdf"), "需要已附加的 PDF")
    raw = base64.b64decode(item["data"], validate=True)
    check(raw.startswith(b"%PDF-"), "PDF 文件格式无效")
    # Only look in absolute PATH entries. Do not resolve an executable from the map directory.
    program = None
    for folder in os.get_exec_path():
        if not Path(folder).is_absolute() or Path(folder).resolve() == Path.cwd().resolve():
            continue
        candidate = Path(folder) / ("pdftotext.exe" if os.name == "nt" else "pdftotext")
        if candidate.is_file() and os.access(candidate, os.X_OK):
            program = candidate
            break
    if not program:
        return {"pages": [], "partial": True}
    try:
        result = subprocess.run(
            [program, "-q", "-enc", "UTF-8", "-l", "501", "-", "-"],
            input=raw,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=8,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            check=True,
        )
    except (OSError, subprocess.SubprocessError):
        return {"pages": [], "partial": True}
    data = result.stdout[:2_000_000].decode("utf8", "replace")
    pages = data.removesuffix("\f").split("\f")
    return {
        "pages": pages[:500],
        "partial": len(result.stdout) > 2_000_000 or len(pages) > 500 or any(not p.strip() for p in pages),
    }


def from_workspace(workspace, files=None, links=None):
    result = [{"name": label, "url": url} for label, url in links or []]
    size = 0
    root = Path(workspace).resolve()
    for file in files or []:
        relative = Path(file)
        check(
            not relative.anchor and not any(p.startswith(".") or ":" in p for p in relative.parts),
            "请使用工作区内的相对文件名",
        )
        path = (root / relative).resolve(strict=True)
        check(
            path.is_relative_to(root) and path == root / relative and path.is_file(),
            "附件须为工作区内的实际文件",
        )
        check(path.suffix[1:].lower() in TYPES, "不支持这个文件类型")
        with path.open("rb") as stream:
            raw = stream.read(LIMIT - size + 1)
        size += len(raw)
        check(size <= LIMIT, "每次附件合计最多 4 MB")
        result.append(packed(path.name, raw))
    return validate(result) if result else []


def office(ext, text):
    """Minimal editable OOXML. Spreadsheet cells are text, never formulas or macros."""
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    main = "http://schemas.openxmlformats.org/"
    prefix = "application/vnd.openxmlformats-officedocument."

    def relationship(kind, target):
        return f'<Relationships xmlns="{main}package/2006/relationships"><Relationship Id="rId1" Type="{rel}/{kind}" Target="{target}"/></Relationships>'

    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text)
    if ext == "docx":
        target = "word/document.xml"
        kind = "wordprocessingml.document.main+xml"
        paragraphs = []
        for i, line in enumerate(text.splitlines()):
            heading = i == 0 or line.startswith("# ")
            style = '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>' if heading else ""
            paragraphs.append(
                "<w:p><w:r>"
                + style
                + '<w:t xml:space="preserve">'
                + escape(line.removeprefix("# "))
                + "</w:t></w:r></w:p>"
            )
        parts = {
            target: f'<w:document xmlns:w="{main}wordprocessingml/2006/main"><w:body>{"".join(paragraphs)}</w:body></w:document>'
        }
    else:
        target = "xl/workbook.xml"
        kind = "spreadsheetml.sheet.main+xml"
        ns = main + "spreadsheetml/2006/main"
        rows = []
        data = csv.reader(io.StringIO(text), delimiter="\t" if "\t" in text else ",")
        for i, row in enumerate(data, 1):
            check(
                len(row) <= 256 and i <= 10000 and all(len(v) <= 32767 for v in row),
                "表格太大，请分批生成",
            )
            cells = "".join(
                '<c t="inlineStr"><is><t xml:space="preserve">' + escape(v) + "</t></is></c>"
                for v in row
            )
            rows.append(f'<row r="{i}">{cells}</row>')
        parts = {
            target: f'<workbook xmlns="{ns}" xmlns:r="{rel}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
            "xl/_rels/workbook.xml.rels": relationship("worksheet", "worksheets/sheet1.xml"),
            "xl/worksheets/sheet1.xml": f'<worksheet xmlns="{ns}"><sheetFormatPr defaultRowHeight="18" defaultColWidth="24"/><sheetData>{"".join(rows)}</sheetData></worksheet>',
        }
    sheet = (
        f'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="{prefix}spreadsheetml.worksheet+xml"/>'
        if ext == "xlsx"
        else ""
    )
    parts["[Content_Types].xml"] = (
        f'<Types xmlns="{main}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/{target}" ContentType="{prefix}{kind}"/>{sheet}</Types>'
    )
    parts["_rels/.rels"] = relationship("officeDocument", target)
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, xml in parts.items():
            z.writestr(name, xml.encode("utf8"))
    return out.getvalue()


def generated(files):
    check(isinstance(files, list) and len(files) <= 8)
    result = []
    for item in files:
        name, text = item["name"], item["content"]
        check(isinstance(name, str) and isinstance(text, str) and 0 < len(text) <= 300000)
        ext = Path(name).suffix[1:].lower()
        check(
            ext in {"xlsx", "docx", "csv", "tsv", "md", "py", "r", "txt", "json", "sql"},
            "模型给出了不支持的文件类型",
        )
        data = office(ext, text) if ext in ("xlsx", "docx") else text.encode("utf8")
        result.append(packed(name, data))
    return validate(result) if result else []
