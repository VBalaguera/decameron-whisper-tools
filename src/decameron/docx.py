import unicodedata
from collections.abc import Sequence
from pathlib import Path

FONT = "Arial"
MAX_PROPERTY_LENGTH = 255


def _set_font(style, size: int, bold: bool = False) -> None:
    from docx.oxml.ns import qn
    from docx.shared import Pt, RGBColor

    style.font.name = FONT
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.color.rgb = RGBColor(0, 0, 0)
    fonts = style.element.rPr.rFonts
    for name in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
        fonts.attrib.pop(qn(f"w:{name}"), None)
    fonts.set(qn("w:cs"), FONT)


def _set_language(document, language: str) -> None:
    from docx.oxml.ns import qn

    for lang in document.styles.element.iter(qn("w:lang")):
        lang.set(qn("w:val"), language)


def _remove_borders(style) -> None:
    from docx.oxml.ns import qn

    for border in style.element.findall(f".//{qn('w:pBdr')}"):
        border.getparent().remove(border)


def _add_details(document, details: Sequence[tuple[str, str]]) -> None:
    from docx.shared import Mm, Pt

    table = document.add_table(rows=0, cols=2)
    table.autofit = False
    widths = (Mm(36), Mm(124))
    for label, value in details:
        cells = table.add_row().cells
        for cell, width, text in zip(cells, widths, (f"{label}:", value)):
            cell.width = width
            paragraph = cell.paragraphs[0]
            paragraph.paragraph_format.space_after = Pt(3)
            paragraph.add_run(unicodedata.normalize("NFC", text)).font.size = Pt(10)
    for column, width in zip(table.columns, widths):
        column.width = width
    for cell in table.rows[-1].cells:
        cell.paragraphs[0].paragraph_format.space_after = Pt(9)
        _add_line_below(cell)
    document.add_paragraph().paragraph_format.space_after = Pt(0)


def _add_line_below(cell) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    borders = OxmlElement("w:tcBorders")
    line = OxmlElement("w:bottom")
    for name, value in (("val", "single"), ("sz", "4"), ("space", "0"), ("color", "000000")):
        line.set(qn(f"w:{name}"), value)
    borders.append(line)
    cell._tc.get_or_add_tcPr().append(borders)


def save_docx(
    paragraphs: Sequence[str],
    path: Path,
    title: str = "",
    details: Sequence[tuple[str, str]] = (),
    language: str | None = None,
) -> None:
    from docx import Document
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Mm, Pt

    document = Document()
    section = document.sections[0]
    section.page_width, section.page_height = Mm(210), Mm(297)
    section.left_margin = section.right_margin = Mm(25)
    section.top_margin = section.bottom_margin = Mm(25)
    document.core_properties.title = title[:MAX_PROPERTY_LENGTH]
    document.core_properties.author = ""
    document.core_properties.comments = ""
    if language:
        _set_language(document, language)
    _set_font(document.styles["Normal"], 12)
    _set_font(document.styles["Title"], 20, bold=True)
    _remove_borders(document.styles["Title"])
    if title:
        heading = document.add_paragraph(unicodedata.normalize("NFC", title), style="Title")
        heading.paragraph_format.space_after = Pt(12)
    if details:
        _add_details(document, details)
    for text in paragraphs:
        paragraph = document.add_paragraph(unicodedata.normalize("NFC", text))
        paragraph.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        paragraph.paragraph_format.line_spacing = 1.4
        paragraph.paragraph_format.space_after = Pt(11)
    document.save(str(path))
