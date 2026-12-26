# Copyright (c) 2026 Math2Word contributors
# SPDX-License-Identifier: AGPL-3.0-only
# Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"""Validate mixed prose and math, then adjust native Word equations and page layout."""

from __future__ import annotations

import copy
import io
import json
import re
import subprocess
import tempfile
import unicodedata
import zipfile
from dataclasses import dataclass
from pathlib import Path
from xml.etree import ElementTree as etree

import pypandoc

MAX_LATEX_PER_FORMULA = 12000
MAX_TOTAL_LATEX = 60000
MAX_RECORDS = 512
MAX_BLOCKS = 512
MAX_RICH_RUNS = 6000
MAX_PROSE_PER_BLOCK = 30000
MAX_TOTAL_PROSE = 240000
MAX_DOCX_BYTES = 16 * 1024 * 1024
PANDOC_TIMEOUT_SECONDS = 12
W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
CP_NS = "http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
DC_NS = "http://purl.org/dc/elements/1.1/"
NS = {"w": W_NS, "m": M_NS, "cp": CP_NS, "dc": DC_NS}

_FORBIDDEN = re.compile(
    r"\\(?:"
    r"(?:immediate\s*)?write|openout|closeout|read|input|include|includeonly|"
    r"usepackage|documentclass|begin\s*\{document\}|end\s*\{document\}|"
    r"catcode|csname|endcsname|newcommand|renewcommand|providecommand|"
    r"def|edef|gdef|xdef|special|includegraphics|href|url|htmlClass|htmlId|"
    r"htmlStyle|htmlData|pdfliteral|pdfobj|pdfxform|pdfrefxform|"
    r"directlua|write18|shellescape"
    r")\b",
    re.IGNORECASE,
)
_LABEL_SAFE = re.compile(r"[^0-9A-Za-z一-龥（）()·._\- ]+")


class FormulaWordExportError(RuntimeError):
    """A safe, user-correctable Word export failure."""


@dataclass(frozen=True)
class WordFormula:
    latex: str
    label: str = ""


def _strip_math_delimiters(value: str) -> str:
    text = str(value or "").strip()
    pairs = (("\\[", "\\]"), ("$$", "$$"), ("\\(", "\\)"))
    for left, right in pairs:
        if text.startswith(left) and text.endswith(right):
            text = text[len(left) : -len(right)].strip()
            break
    return text


def _balanced_latex(value: str) -> bool:
    """Only TeX grouping braces must pair; visible [0,1) intervals are valid."""
    depth = 0
    escaped = False
    for char in value:
        if escaped:
            escaped = False
            continue
        if char == "\\":
            escaped = True
            continue
        if char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth < 0:
                return False
    return depth == 0 and not escaped


def _normalize_formula(item, index: int) -> WordFormula:
    if not isinstance(item, dict):
        raise FormulaWordExportError(f"第 {index} 条公式格式不正确")
    latex = _strip_math_delimiters(item.get("latex"))
    if not latex:
        raise FormulaWordExportError(f"第 {index} 条公式为空")
    if len(latex) > MAX_LATEX_PER_FORMULA:
        raise FormulaWordExportError(f"第 {index} 条公式过长")
    if any(ord(char) == 0 or 0xE000 <= ord(char) <= 0xF8FF for char in latex):
        raise FormulaWordExportError(f"第 {index} 条公式包含无效字符")
    # Explicit math blocks may contain Chinese labels and conditions.
    if _FORBIDDEN.search(latex):
        raise FormulaWordExportError(f"第 {index} 条公式包含不允许的命令")
    if not _balanced_latex(latex):
        raise FormulaWordExportError(f"第 {index} 条公式括号不完整，请先校正")
    label = _LABEL_SAFE.sub("", str(item.get("label") or "").strip())[:40]
    tag = re.search(
        r"\\tag\*?\s*\{\s*([0-9]{1,3}(?:\.[0-9]{1,3}){0,3}[A-Za-z]?)\s*\}", latex
    )
    if tag:
        if not label:
            label = tag.group(1)
        latex = latex[: tag.start()] + latex[tag.end() :]
    return WordFormula(latex=latex, label=label)


def _clean_prose(value, label: str) -> str:
    text = str(value or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        raise FormulaWordExportError(f"{label}内容为空")
    if len(text) > MAX_PROSE_PER_BLOCK:
        raise FormulaWordExportError(f"{label}内容过长，请分批导出")
    if any(ord(char) == 0 or 0xE000 <= ord(char) <= 0xF8FF for char in text):
        raise FormulaWordExportError(f"{label}包含无效字符")
    return text


def _clean_inline_text(value, label: str) -> str:
    text = str(value or "").replace("\r\n", "\n").replace("\r", "\n")
    if len(text) > MAX_PROSE_PER_BLOCK:
        raise FormulaWordExportError(f"{label}内容过长，请分批导出")
    if any(ord(char) == 0 or 0xE000 <= ord(char) <= 0xF8FF for char in text):
        raise FormulaWordExportError(f"{label}包含无效字符")
    return text


def normalize_records(items):
    if not isinstance(items, list) or not 1 <= len(items) <= MAX_RECORDS:
        raise FormulaWordExportError(f"请选择 1—{MAX_RECORDS} 张记录")
    records = []
    formula_count = 0
    display_formula_count = 0
    inline_formula_count = 0
    prose_count = 0
    total_latex = 0
    total_prose = 0
    total_blocks = 0
    for record_index, raw_record in enumerate(items, 1):
        if not isinstance(raw_record, dict):
            raise FormulaWordExportError(f"第 {record_index} 张记录格式不正确")
        blocks = raw_record.get("blocks")
        if not isinstance(blocks, list) or not blocks:
            raise FormulaWordExportError(f"第 {record_index} 张记录没有可导出内容")
        normalized_blocks = []
        for block_index, raw_block in enumerate(blocks, 1):
            if not isinstance(raw_block, dict):
                raise FormulaWordExportError(
                    f"第 {record_index} 张记录第 {block_index} 块格式不正确"
                )
            kind = str(raw_block.get("type") or "").strip().lower()
            if kind == "formula":
                formula = _normalize_formula(raw_block, formula_count + 1)
                total_latex += len(formula.latex)
                if total_latex > MAX_TOTAL_LATEX:
                    raise FormulaWordExportError("本次所选公式总长度过长，请分批导出")
                normalized_blocks.append(
                    {
                        "type": "formula",
                        "latex": formula.latex,
                        "label": formula.label,
                    }
                )
                formula_count += 1
                display_formula_count += 1
            elif kind == "rich_prose":
                runs = raw_block.get("runs")
                if not isinstance(runs, list) or not runs:
                    raise FormulaWordExportError(
                        f"第 {record_index} 张记录第 {block_index} 块没有可导出内容"
                    )
                normalized_runs = []
                for run_index, raw_run in enumerate(runs, 1):
                    if not isinstance(raw_run, dict):
                        raise FormulaWordExportError(
                            f"第 {record_index} 张记录第 {block_index} 块第 {run_index} 项格式不正确"
                        )
                    run_kind = str(raw_run.get("type") or "").strip().lower()
                    if run_kind == "text":
                        text = _clean_inline_text(
                            raw_run.get("text"),
                            f"第 {record_index} 张记录第 {block_index} 块第 {run_index} 项",
                        )
                        if text:
                            normalized_runs.append({"type": "text", "text": text})
                            total_prose += len(text)
                    elif run_kind == "inline_formula":
                        formula = _normalize_formula(raw_run, formula_count + 1)
                        normalized_runs.append(
                            {
                                "type": "inline_formula",
                                "latex": formula.latex,
                            }
                        )
                        total_latex += len(formula.latex)
                        formula_count += 1
                        inline_formula_count += 1
                    else:
                        raise FormulaWordExportError(
                            f"第 {record_index} 张记录第 {block_index} 块包含不支持的行内内容"
                        )
                    if len(normalized_runs) > MAX_RICH_RUNS:
                        raise FormulaWordExportError("本次所选行内内容过多，请分批导出")
                    if total_latex > MAX_TOTAL_LATEX:
                        raise FormulaWordExportError(
                            "本次所选公式总长度过长，请分批导出"
                        )
                    if total_prose > MAX_TOTAL_PROSE:
                        raise FormulaWordExportError(
                            "本次所选正文总长度过长，请分批导出"
                        )
                if not normalized_runs:
                    raise FormulaWordExportError(
                        f"第 {record_index} 张记录第 {block_index} 块没有可导出内容"
                    )
                normalized_blocks.append(
                    {
                        "type": "rich_prose",
                        "runs": normalized_runs,
                        "first_line_indent": raw_block.get("first_line_indent") is True,
                    }
                )
                prose_count += 1
            elif kind == "prose":
                text = _clean_prose(
                    raw_block.get("text"),
                    f"第 {record_index} 张记录第 {block_index} 块",
                )
                total_prose += len(text)
                if total_prose > MAX_TOTAL_PROSE:
                    raise FormulaWordExportError("本次所选正文总长度过长，请分批导出")
                normalized_blocks.append(
                    {
                        "type": kind,
                        "text": text,
                        "first_line_indent": raw_block.get("first_line_indent") is True,
                    }
                )
                prose_count += 1
            else:
                raise FormulaWordExportError(
                    f"第 {record_index} 张记录包含不支持的内容类型"
                )
            total_blocks += 1
            if total_blocks > MAX_BLOCKS:
                raise FormulaWordExportError("本次所选内容块过多，请分批导出")
        records.append(normalized_blocks)
    return records, {
        "records": len(records),
        "native_formulas": formula_count,
        "display_formulas": display_formula_count,
        "inline_formulas": inline_formula_count,
        "prose_blocks": prose_count,
        "blocks": total_blocks,
    }


def _coverage_key(value: str) -> str:
    """Normalize prose for coverage checks without depending on punctuation.

    Pandoc and Word may normalize quotation marks, ligatures, dashes and other
    typography while preserving the actual words.  Coverage validation should
    detect missing content, not reject a correct DOCX for those harmless
    representation differences.
    """
    text = unicodedata.normalize("NFKC", str(value or "")).casefold()
    return "".join(char for char in text if char.isalnum())


def _w(tag: str) -> str:
    return f"{{{W_NS}}}{tag}"


def _m(tag: str) -> str:
    return f"{{{M_NS}}}{tag}"


def _cell(width: int, *, number: str = "", math_children=None):
    tc = etree.Element(_w("tc"))
    tc_pr = etree.SubElement(tc, _w("tcPr"))
    tc_w = etree.SubElement(tc_pr, _w("tcW"))
    tc_w.set(_w("w"), str(width))
    tc_w.set(_w("type"), "dxa")
    vertical = etree.SubElement(tc_pr, _w("vAlign"))
    vertical.set(_w("val"), "center")
    paragraph = etree.SubElement(tc, _w("p"))
    p_pr = etree.SubElement(paragraph, _w("pPr"))
    jc = etree.SubElement(p_pr, _w("jc"))
    jc.set(_w("val"), "center")
    spacing = etree.SubElement(p_pr, _w("spacing"))
    spacing.set(_w("before"), "80")
    spacing.set(_w("after"), "80")
    if math_children:
        for child in math_children:
            paragraph.append(copy.deepcopy(child))
    elif number:
        etree.SubElement(tc_pr, _w("noWrap"))
        run = etree.SubElement(paragraph, _w("r"))
        text = etree.SubElement(run, _w("t"))
        text.text = number
    return tc


def _equation_table(math_children, number: str):
    table = etree.Element(_w("tbl"))
    pr = etree.SubElement(table, _w("tblPr"))
    width = etree.SubElement(pr, _w("tblW"))
    width.set(_w("w"), "9360")
    width.set(_w("type"), "dxa")
    layout = etree.SubElement(pr, _w("tblLayout"))
    layout.set(_w("type"), "fixed")
    borders = etree.SubElement(pr, _w("tblBorders"))
    for name in ("top", "left", "bottom", "right", "insideH", "insideV"):
        border = etree.SubElement(borders, _w(name))
        border.set(_w("val"), "none")
        border.set(_w("sz"), "0")
        border.set(_w("space"), "0")
        border.set(_w("color"), "auto")
    grid = etree.SubElement(table, _w("tblGrid"))
    number_width = max(900, min(1800, len(number) * 220)) if "." in number else 900
    math_width = 9360 - 300 - number_width
    for value in (300, math_width, number_width):
        col = etree.SubElement(grid, _w("gridCol"))
        col.set(_w("w"), str(value))
    row = etree.SubElement(table, _w("tr"))
    row.extend(
        [
            _cell(300),
            _cell(math_width, math_children=math_children),
            _cell(number_width, number=number),
        ]
    )
    return table


def _equation_paragraph(math_children):
    paragraph = etree.Element(_w("p"))
    p_pr = etree.SubElement(paragraph, _w("pPr"))
    etree.SubElement(p_pr, _w("keepLines"))
    jc = etree.SubElement(p_pr, _w("jc"))
    jc.set(_w("val"), "center")
    spacing = etree.SubElement(p_pr, _w("spacing"))
    spacing.set(_w("before"), "80")
    spacing.set(_w("after"), "80")
    for child in math_children:
        paragraph.append(copy.deepcopy(child))
    return paragraph


def _formula_number(label: str) -> str:
    clean = str(label or "").strip()
    if not clean:
        return ""
    match = re.fullmatch(
        r"(?:公式|模型|方程)?\s*[（(]?\s*([0-9]{1,3}(?:\.[0-9]{1,3}){0,3}[A-Za-z]?)\s*[)）]?",
        clean,
    )
    return f"({match.group(1)})" if match else clean[:18]


def _patch_styles_fonts(data: bytes) -> bytes:
    styles = etree.fromstring(data)
    doc_defaults = styles.find("w:docDefaults", NS)
    if doc_defaults is None:
        doc_defaults = etree.Element(_w("docDefaults"))
        styles.insert(0, doc_defaults)
    rpr_default = doc_defaults.find("w:rPrDefault", NS)
    if rpr_default is None:
        rpr_default = etree.SubElement(doc_defaults, _w("rPrDefault"))
    rpr = rpr_default.find("w:rPr", NS)
    if rpr is None:
        rpr = etree.SubElement(rpr_default, _w("rPr"))
    default_fonts = rpr.find("w:rFonts", NS)
    if default_fonts is None:
        default_fonts = etree.SubElement(rpr, _w("rFonts"))
    fonts = [default_fonts, *styles.findall(".//w:rFonts", NS)]
    for item in fonts:
        item.set(_w("ascii"), "Times New Roman")
        item.set(_w("hAnsi"), "Times New Roman")
        item.set(_w("eastAsia"), "Arial Unicode MS")
        item.set(_w("cs"), "Times New Roman")
        item.set(_w("hint"), "eastAsia")
    return etree.tostring(styles, xml_declaration=True, encoding="UTF-8")


def _set_run_fonts(fonts) -> None:
    fonts.set(_w("ascii"), "Times New Roman")
    fonts.set(_w("hAnsi"), "Times New Roman")
    fonts.set(_w("eastAsia"), "Arial Unicode MS")
    fonts.set(_w("cs"), "Times New Roman")
    fonts.set(_w("hint"), "eastAsia")


def _patch_document_fonts(document) -> None:
    for fonts in document.findall(".//w:rFonts", NS):
        _set_run_fonts(fonts)
    for run in document.findall(".//w:r", NS):
        text = "".join(run.itertext())
        if not re.search(r"[\u3400-\u9fff]", text):
            continue
        rpr = run.find("w:rPr", NS)
        if rpr is None:
            rpr = etree.Element(_w("rPr"))
            run.insert(0, rpr)
        fonts = rpr.find("w:rFonts", NS)
        if fonts is None:
            fonts = etree.SubElement(rpr, _w("rFonts"))
        _set_run_fonts(fonts)

    # CJK text inside native OMML runs needs an explicit East Asian font too.
    for run in document.findall(".//m:r", NS):
        text = "".join(node.text or "" for node in run.findall("m:t", NS))
        if not re.search(r"[\u3400-\u9fff]", text):
            continue
        rpr = run.find("w:rPr", NS)
        if rpr is None:
            rpr = etree.Element(_w("rPr"))
            run.insert(1 if run.find("m:rPr", NS) is not None else 0, rpr)
        fonts = rpr.find("w:rFonts", NS)
        if fonts is None:
            fonts = etree.SubElement(rpr, _w("rFonts"))
        _set_run_fonts(fonts)


def _patch_native_group_characters(document):
    """Represent TeX under/overbraces with native stretchable OMML groupChr."""
    for parent in list(document.iter()):
        for index, node in enumerate(list(parent)):
            if node.tag not in {_m("limLow"), _m("limUpp")}:
                continue
            base, limit = node.find("m:e", NS), node.find("m:lim", NS)
            if base is None or limit is None or len(limit) != 1:
                continue
            run = limit[0]
            token = run.find("m:t", NS)
            if run.tag != _m("r") or token is None:
                continue
            symbol = token.text or ""
            if (node.tag, symbol) not in {(_m("limLow"), "⏟"), (_m("limUpp"), "⏞")}:
                continue
            group = etree.Element(_m("groupChr"))
            props = etree.SubElement(group, _m("groupChrPr"))
            for tag, value in [
                ("chr", symbol),
                ("pos", "bot" if symbol == "⏟" else "top"),
                ("vertJc", "top" if symbol == "⏟" else "bot"),
            ]:
                etree.SubElement(props, _m(tag)).set(_m("val"), value)
            group.append(base)
            parent.remove(node)
            parent.insert(index, group)


def _patch_docx(
    raw: bytes,
    formulas: list[WordFormula],
    *,
    title_text="公式导出",
    justify_prose=False,
    paragraph_exclusions=None,
    paragraph_indent_anchors=None,
) -> bytes:
    source = io.BytesIO(raw)
    target = io.BytesIO()
    with (
        zipfile.ZipFile(source, "r") as zin,
        zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED) as zout,
    ):
        names = set(zin.namelist())
        if "word/document.xml" not in names:
            raise FormulaWordExportError("Word 文件结构不完整")
        document = etree.fromstring(zin.read("word/document.xml"))
        # Some Office readers drop self-closing empty matrix cells. A space run
        # retains the original blank position without inventing a coefficient.
        for cell in document.findall(".//m:m/m:mr/m:e", NS):
            if len(cell) == 0:
                run = etree.SubElement(cell, _m("r"))
                text = etree.SubElement(run, _m("t"))
                text.text = " "
                text.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
        _patch_native_group_characters(document)
        body = document.find("w:body", NS)
        paragraphs = [
            node
            for node in body.findall("w:p", NS)
            if node.find(".//m:oMathPara", NS) is not None
        ]
        if len(paragraphs) != len(formulas):
            raise FormulaWordExportError("部分公式无法转换为 Word 原生格式")
        for paragraph, formula in zip(paragraphs, formulas):
            children = [child for child in paragraph if child.tag != _w("pPr")]
            position = list(body).index(paragraph)
            body.remove(paragraph)
            number = _formula_number(formula.label)
            body.insert(
                position,
                _equation_table(children, number)
                if number
                else _equation_paragraph(children),
            )
        for child in list(body):
            if (
                child.tag == _w("p")
                and child.find(".//m:oMath", NS) is None
                and child.find(".//w:drawing", NS) is None
            ):
                text = "".join(child.itertext()).strip()
                if not text:
                    body.remove(child)
        if justify_prose:
            exclusions = {
                re.sub(r"\s+", "", str(value or ""))
                for value in (paragraph_exclusions or [])
                if str(value or "").strip()
            }
            for paragraph in body.findall("w:p", NS):
                text = "".join(paragraph.itertext()).strip()
                if not text or re.sub(r"\s+", "", text) in exclusions:
                    continue
                p_pr = paragraph.find("w:pPr", NS)
                if p_pr is None:
                    p_pr = etree.Element(_w("pPr"))
                    paragraph.insert(0, p_pr)
                jc = p_pr.find("w:jc", NS)
                if jc is None:
                    jc = etree.SubElement(p_pr, _w("jc"))
                jc.set(_w("val"), "both")
        indent_anchors = [
            _coverage_key(value)
            for value in (paragraph_indent_anchors or [])
            if len(_coverage_key(value)) >= 2
        ]
        if indent_anchors:
            for paragraph in body.findall("w:p", NS):
                text_key = _coverage_key(
                    "".join(node.text or "" for node in paragraph.findall(".//w:t", NS))
                )
                if not text_key or not any(
                    text_key.startswith(anchor) for anchor in indent_anchors
                ):
                    continue
                p_pr = paragraph.find("w:pPr", NS)
                if p_pr is None:
                    p_pr = etree.Element(_w("pPr"))
                    paragraph.insert(0, p_pr)
                indent = p_pr.find("w:ind", NS)
                if indent is None:
                    indent = etree.SubElement(p_pr, _w("ind"))
                indent.attrib.pop(_w("hanging"), None)
                indent.attrib.pop(_w("hangingChars"), None)
                indent.set(_w("firstLineChars"), "200")
        sect_pr = body.find("w:sectPr", NS)
        if sect_pr is not None:
            pg_sz = sect_pr.find("w:pgSz", NS)
            if pg_sz is None:
                pg_sz = etree.SubElement(sect_pr, _w("pgSz"))
            pg_sz.set(_w("w"), "11906")
            pg_sz.set(_w("h"), "16838")
            pg_mar = sect_pr.find("w:pgMar", NS)
            if pg_mar is None:
                pg_mar = etree.SubElement(sect_pr, _w("pgMar"))
            for side in ("top", "right", "bottom", "left"):
                pg_mar.set(_w(side), "1440")
        # Pandoc uses a zero-width base for standalone superscripts. Some
        # Office renderers display that base as an empty formula placeholder.
        # A nonbreaking space preserves the superscript without a visible box.
        for base in document.findall(".//m:sSup/m:e", NS):
            if "".join(base.itertext()) == "\u200b":
                for text in base.findall(".//m:t", NS):
                    if text.text == "\u200b":
                        text.text = "\u00a0"
        _patch_document_fonts(document)
        patched_document = etree.tostring(
            document,
            xml_declaration=True,
            encoding="UTF-8",
        )
        for name in zin.namelist():
            data = zin.read(name)
            if name == "word/document.xml":
                data = patched_document
            elif name == "word/styles.xml":
                data = _patch_styles_fonts(data)
            elif name == "docProps/core.xml":
                etree.register_namespace("dcterms", "http://purl.org/dc/terms/")
                core = etree.fromstring(data)
                title = core.find("dc:title", NS)
                creator = core.find("dc:creator", NS)
                if title is not None:
                    title.text = title_text
                if creator is not None:
                    creator.text = "Math2Word"
                data = etree.tostring(
                    core,
                    xml_declaration=True,
                    encoding="UTF-8",
                )
            zout.writestr(name, data)
    value = target.getvalue()
    if not value.startswith(b"PK") or len(value) > MAX_DOCX_BYTES:
        raise FormulaWordExportError("生成的 Word 文件异常")
    return value


def _docx_visible_text(data: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(data), "r") as archive:
        document = etree.fromstring(archive.read("word/document.xml"))
    return "".join(node.text or "" for node in document.findall(".//w:t", NS))


def inspect_docx_equations(data: bytes) -> dict:
    """Structural acceptance helper used by offline and deployment tests."""
    with zipfile.ZipFile(io.BytesIO(data), "r") as archive:
        document = etree.fromstring(archive.read("word/document.xml"))
    return {
        "equations": len(document.findall(".//m:oMath", NS)),
        "equation_paragraphs": len(document.findall(".//m:oMathPara", NS)),
        "equation_tables": len(
            [
                table
                for table in document.findall(".//w:tbl", NS)
                if table.find(".//m:oMath", NS) is not None
            ]
        ),
        "pictures": len(document.findall(".//w:drawing", NS)),
    }


def inspect_docx_records(data: bytes) -> dict:
    structure = inspect_docx_equations(data)
    structure["visible_text"] = _docx_visible_text(data)
    return structure


def _math_node(latex, display):
    # Keep inner matrix and cases environments intact.
    outer = re.fullmatch(
        r"\\begin\{(equation|align|gather)\*?\}(.*?)\\end\{\1\*?\}", latex, re.DOTALL
    )
    if outer:
        env, latex = outer.groups()
        if env != "equation":
            name = {"align": "aligned", "gather": "gathered"}[env]
            latex = rf"\begin{{{name}}}{latex}\end{{{name}}}"
    return {
        "t": "Math",
        "c": [{"t": "DisplayMath" if display else "InlineMath"}, latex.strip()],
    }


def export_records_docx(items) -> bytes:
    """Construct typed Pandoc nodes. Neither prose nor OCR output is Markdown code."""
    records, stats = normalize_records(items)
    paragraphs, displays, indents, anchors = [], [], [], []
    for record in records:
        for block in record:
            if block["type"] == "formula":
                displays.append(WordFormula(block["latex"], block["label"]))
                paragraphs.append(
                    {"t": "Para", "c": [_math_node(block["latex"], True)]}
                )
                continue
            lines = [[]]
            for run in block.get("runs", [block]):
                if run["type"] == "inline_formula":
                    lines[-1].append(_math_node(run["latex"], False))
                    continue
                for i, part in enumerate(run["text"].split("\n")):
                    if i:
                        lines.append([])
                    if part:
                        lines[-1].append({"t": "Str", "c": part})
                        anchors.append(part)
            for line in lines:
                if line:
                    paragraphs.append({"t": "Para", "c": line})
                    if block["first_line_indent"]:
                        indents.append(
                            "".join(n["c"] for n in line if n["t"] == "Str")[:24]
                        )
    doc = {"pandoc-api-version": [1, 23, 1, 1], "meta": {}, "blocks": paragraphs}
    with tempfile.TemporaryDirectory(prefix="math2word-") as temp:
        path = Path(temp) / "output.docx"
        try:
            result = subprocess.run(
                [
                    pypandoc.get_pandoc_path(),
                    "--sandbox",
                    "--from=json",
                    "--to=docx",
                    "--output",
                    str(path),
                ],
                input=json.dumps(doc, ensure_ascii=False).encode(),
                capture_output=True,
                cwd=temp,
                timeout=PANDOC_TIMEOUT_SECONDS,
                check=True,
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise FormulaWordExportError(
                "转换失败，请检查 Pandoc 安装或拆分内容。"
            ) from exc
        if b"Could not convert TeX math" in result.stderr:
            raise FormulaWordExportError(
                "部分公式无法转为 Word 原生格式，请检查 LaTeX 命令。"
            )
        content = _patch_docx(
            path.read_bytes(),
            displays,
            title_text="Math2Word",
            justify_prose=True,
            paragraph_indent_anchors=indents,
        )
    info = inspect_docx_records(content)
    if info["equations"] != stats["native_formulas"] or info["pictures"]:
        raise FormulaWordExportError("Word 公式数量与预览不一致，请检查公式。")
    visible = _coverage_key(info["visible_text"])
    for anchor in anchors:
        if _coverage_key(anchor) not in visible:
            raise FormulaWordExportError("未能完整导出正文，请拆分内容。")
    return content
