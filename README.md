# Cemetery Directory

A public, two-tab cemetery site with a cemetery map and searchable plot directory.
The map uses the section positions from the workbook's **Scale Map** sheet; the
directory uses the **Plot Directory** sheet.

## Run locally

From this directory, start a local web server:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`. The data is stored in `data/plots.json`.

## Update from the workbook

Run the standard-library converter with the updated workbook:

```sh
python3 scripts/convert_workbook.py Cemetary_Map_Updated_v4.xlsx
```

It reads the third worksheet for plot records and the first worksheet for map
section positions, then replaces `data/plots.json`. Review the generated data
before publishing updates.

## Publish

GitHub Actions deploys the static site to GitHub Pages when changes are pushed
to `main`. In the repository, set **Settings → Pages → Build and deployment →
Source** to **GitHub Actions**. The resulting site is public.

The site displays the spreadsheet's directory fields, including notes and
reserved plots. Confirm that all published information is intended for public
release before updating the site.
