#!/usr/bin/env python3
"""Convert the workbook's plot directory and scaled map geometry to JSON."""

import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

NS = {
    "main": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "rel": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "pkgrel": "http://schemas.openxmlformats.org/package/2006/relationships",
}


def column_number(cell_ref):
    column = re.match(r"[A-Z]+", cell_ref).group()
    result = 0
    for char in column:
        result = result * 26 + ord(char) - ord("A") + 1
    return result


def worksheet_paths(book):
    workbook = ET.fromstring(book.read("xl/workbook.xml"))
    relationships = ET.fromstring(book.read("xl/_rels/workbook.xml.rels"))
    targets = {
        rel.attrib["Id"]: rel.attrib["Target"]
        for rel in relationships.findall("pkgrel:Relationship", NS)
    }
    paths = []
    for sheet in workbook.find("main:sheets", NS):
        target = targets[sheet.attrib[f"{{{NS['rel']}}}id"]]
        if target.startswith("/"):
            target = target.lstrip("/")
        elif not target.startswith("xl/"):
            target = f"xl/{target}"
        paths.append((sheet.attrib["name"], target))
    return paths


def shared_strings(book):
    if "xl/sharedStrings.xml" not in book.namelist():
        return []
    root = ET.fromstring(book.read("xl/sharedStrings.xml"))
    return [
        "".join(text.text or "" for text in item.findall(".//main:t", NS))
        for item in root.findall("main:si", NS)
    ]


def cell_value(cell, strings):
    cell_type = cell.attrib.get("t")
    if cell_type == "inlineStr":
        return "".join(text.text or "" for text in cell.findall(".//main:t", NS))
    value = cell.find("main:v", NS)
    if value is None:
        return ""
    if cell_type == "s":
        return strings[int(value.text)]
    return value.text or ""


def sheet_rows(book, path, strings):
    root = ET.fromstring(book.read(path))
    result = []
    for row in root.findall(".//main:sheetData/main:row", NS):
        cells = {}
        for cell in row.findall("main:c", NS):
            value = cell_value(cell, strings)
            if value != "":
                cells[column_number(cell.attrib["r"])] = value
        result.append((int(row.attrib["r"]), cells))
    return result


def normalize_section(value):
    if not value:
        return ""
    try:
        number = float(value)
    except ValueError:
        return value.strip()
    return str(int(number)) if number.is_integer() else str(number)


def normalize_status(value):
    status = str(value or "").strip()
    return "Occupied" if status.casefold() == "occuped" else status


def convert(workbook_path, output_path):
    with zipfile.ZipFile(workbook_path) as book:
        sheets = worksheet_paths(book)
        if len(sheets) < 3:
            raise ValueError("The workbook must contain at least three worksheets.")
        strings = shared_strings(book)

        directory_rows = sheet_rows(book, sheets[2][1], strings)
        headers = {}
        plots = []
        current_section = ""
        fields = [
            "section",
            "subSection",
            "status",
            "name",
            "birthDate",
            "deathDate",
            "notes",
            "key",
            "tombstone",
            "obituary",
        ]
        for row_number, cells in directory_rows:
            if row_number == 1:
                headers = {
                    str(value).strip(): column
                    for column, value in cells.items()
                }
                continue
            raw_section = cells.get(headers.get("Section", -1), "")
            if raw_section:
                current_section = normalize_section(raw_section)
            record = {
                "section": current_section,
                "subSection": str(
                    cells.get(headers.get("Sub-Section", -1), "")
                ).strip(),
                "status": normalize_status(
                    cells.get(headers.get("Status", -1), "")
                ),
                "name": str(cells.get(headers.get("Name", -1), "")).strip(),
                "birthDate": str(
                    cells.get(headers.get("Birth Date", -1), "")
                ).strip(),
                "deathDate": str(
                    cells.get(headers.get("Death Date", -1), "")
                ).strip(),
                "notes": str(cells.get(headers.get("Notes", -1), "")).strip(),
                "key": str(cells.get(headers.get("Key", -1), "")).strip(),
                "tombstone": str(
                    cells.get(headers.get("Tombstone Photo / Link", -1), "")
                ).strip(),
                "obituary": str(
                    cells.get(headers.get("Obituary Link", -1), "")
                ).strip(),
            }
            if any(record[field] for field in fields[1:]):
                plots.append(record)

        scale_rows = sheet_rows(book, sheets[0][1], strings)
        section_positions = {}
        alleyways = {}
        for row_number, cells in scale_rows:
            if row_number <= 3:
                continue
            for column, value in cells.items():
                section = normalize_section(str(value))
                if section.isdigit() and 1 <= int(section) <= 120:
                    section_positions.setdefault(
                        section,
                        {"x": column - 2, "y": row_number - 1},
                    )
                    continue
                alley = re.search(
                    r"(\d+)\s*ft\s+(?:(Center)\s+)?Alley",
                    str(value),
                    re.IGNORECASE,
                )
                if not alley:
                    continue
                width = int(alley.group(1))
                if alley.group(2):
                    alleyways["center"] = {
                        "x": column - 2,
                        "y": 0,
                        "width": width,
                        "height": 217,
                        "label": f"{width} ft Center Alley",
                        "vertical": True,
                    }
                else:
                    side = "left" if column < 80 else "right"
                    y = row_number - 1
                    alleyways[f"{side}-{y}"] = {
                        "x": 0 if side == "left" else 89,
                        "y": y,
                        "width": 80,
                        "height": width,
                        "label": f"{width} ft Alley",
                        "vertical": False,
                    }

        grave_rows = sheet_rows(book, sheets[1][1], strings)
        plot_positions = {}
        plot_label = re.compile(
            r"^\s*(\d+)-(\d+(?:-?[a-z])?)\b",
            re.IGNORECASE,
        )
        for row_number, cells in grave_rows:
            for column, value in cells.items():
                match = plot_label.match(str(value))
                if match:
                    section = normalize_section(match.group(1))
                    subsection = match.group(2).lower()
                    plot_positions[f"{section}-{subsection}"] = {
                        "x": column - 2,
                        "y": row_number - 1,
                        "width": 4,
                        "height": 8,
                    }

    split_groups = {}
    for key, position in plot_positions.items():
        match = re.fullmatch(r"(\d+)-(\d+)-?([ab])", key)
        if match:
            split_groups.setdefault(
                (match.group(1), match.group(2)),
                {},
            )[match.group(3)] = (key, position)
    for pair in split_groups.values():
        if set(pair) == {"a", "b"}:
            x = min(pair["a"][1]["x"], pair["b"][1]["x"])
            y = min(pair["a"][1]["y"], pair["b"][1]["y"])
            for index, suffix in enumerate(("a", "b")):
                key, _ = pair[suffix]
                plot_positions[key] = {
                    "x": x,
                    "y": y + index * 4,
                    "width": 4,
                    "height": 4,
                }

    directory_split_groups = {}
    for plot in plots:
        match = re.fullmatch(r"(\d+)-?([ab])", plot["subSection"].lower())
        if match and plot["section"]:
            key = f"{plot['section']}-{plot['subSection'].lower()}"
            directory_split_groups.setdefault(
                (plot["section"], match.group(1)),
                {},
            )[match.group(2)] = key
    for (section, base_plot), pair in directory_split_groups.items():
        if set(pair) != {"a", "b"}:
            continue
        shared_position = plot_positions.get(f"{section}-{base_plot}")
        if not shared_position:
            continue
        for index, suffix in enumerate(("a", "b")):
            plot_positions.setdefault(
                pair[suffix],
                {
                    "x": shared_position["x"],
                    "y": shared_position["y"] + index * shared_position["height"] / 2,
                    "width": shared_position["width"],
                    "height": shared_position["height"] / 2,
                },
            )

    missing_positions = sorted(
        {plot["section"] for plot in plots if plot["section"]}
        - section_positions.keys(),
        key=int,
    )
    if missing_positions:
        raise ValueError(
            "Missing map positions for sections: " + ", ".join(missing_positions)
        )

    missing_plot_positions = sorted(
        {
            f"{plot['section']}-{plot['subSection'].lower()}"
            for plot in plots
            if plot["section"] and plot["subSection"]
        }
        - plot_positions.keys(),
        key=lambda key: (int(key.split("-", 1)[0]), key),
    )
    if missing_plot_positions:
        raise ValueError(
            "Missing grave map positions for plots: "
            + ", ".join(missing_plot_positions)
        )

    section_bounds = {}
    for plot in plots:
        key = f"{plot['section']}-{plot['subSection'].lower()}"
        position = plot_positions[key]
        bounds = section_bounds.setdefault(
            plot["section"],
            {
                "x": position["x"],
                "y": position["y"],
                "right": position["x"] + position["width"],
                "bottom": position["y"] + position["height"],
            },
        )
        bounds["x"] = min(bounds["x"], position["x"])
        bounds["y"] = min(bounds["y"], position["y"])
        bounds["right"] = max(bounds["right"], position["x"] + position["width"])
        bounds["bottom"] = max(bounds["bottom"], position["y"] + position["height"])

    for bounds in section_bounds.values():
        bounds["width"] = bounds.pop("right") - bounds["x"]
        bounds["height"] = bounds.pop("bottom") - bounds["y"]

    output = {
        "title": "Cemetery Directory",
        "map": {"width": 169, "height": 217},
        "sectionPositions": section_positions,
        "sectionBounds": section_bounds,
        "plotPositions": plot_positions,
        "alleyways": list(alleyways.values()),
        "plots": plots,
    }
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(output, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"Wrote {len(plots)} plot records across "
        f"{len(section_positions)} mapped sections to {output_path}"
    )


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(
            "Usage: python3 scripts/convert_workbook.py <workbook.xlsx>"
        )
    convert(sys.argv[1], "data/plots.json")
