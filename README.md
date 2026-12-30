# Cemetery Directory

A public, two-tab cemetery site with a to-scale cemetery map and searchable plot
directory. Map geometry comes from the workbook's **Scale Map** and **Grave
Detail** sheets; people records come from **Plot Directory**.

## Run locally

From this directory, start a local web server:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`. The data is stored in `data/plots.json`.

## Automatic workbook updates

The source workbook is the most recently updated `.xlsx` file in `source/`.
To update the public directory, add or replace the workbook there and push the
change to `main`. GitHub Actions selects the workbook with the newest source
commit, converts its first, second, and third sheets, updates `data/plots.json`,
and deploys the refreshed site. The repository is public, so the source workbook
is public too.

To regenerate the JSON locally:

```sh
python3 scripts/convert_workbook.py 'source/Cemetary Map Updated_v4.xlsx'
```

## Publish

GitHub Actions deploys the static site to GitHub Pages when changes are pushed
to `main`. In the repository, set **Settings → Pages → Build and deployment →
Source** to **GitHub Actions**. The resulting site is public.

The source workbook is public in this repository. The map groups reserved and
military-affiliation plots into the standard occupied category; the directory
lists named occupied plots only. Review the workbook before replacing it,
because its notes and reserved records are publicly accessible in the source
file.

When a section is selected, its plot layout distinguishes fully occupied plots
in red, veterans in blue, reserved plots in purple, and Gold Star Mothers in
gold. Split grave records are shown as two half-height plots within the shared
grave space. When a plot has a marker image link in the workbook, the section
details show a thumbnail that opens the full image. Reserved plots do not show
marker images in the map.

For multiple marker photos, enter one photo path or URL per line in the
**Tombstone Photo / Link** cell. In Excel, use Alt+Enter to start a new line
within the cell. Existing single-photo cells continue to work.
