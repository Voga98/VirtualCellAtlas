# Virtual Cell Atlas

Virtual Cell Atlas is a bilingual research resource for exploring single-cell methods, original data studies and task-level evaluations. Version 1.6.0 indexes 189 methods, 114 original data studies, 17 tasks and 14 evaluations. Evaluations link to their data, split, metric, results and source.

**Author and maintainer** · zhang jingcheng · 浙江中医药大学基础医学院

## Browse the atlas · 浏览图谱

Use the [online atlas](https://voga98.github.io/VirtualCellAtlas/) or open `docs/index.html` from the extracted release. Select **简体中文** or **English** in the header. The same language selector works online and offline.

- **Database** searches methods, data, tasks and sources.
- **Research map** traces relationships between published records.
- **Analysis & evaluation** links each score to its evaluation context and includes the Dynamics Lab.
- **Resources** provides catalog downloads, split manifests, reproduction guides and version history.

虚拟细胞图谱收录 189 个方法、114 项原始数据研究、17 个任务和 14 项评估。评估页链接到相应的数据、划分、指标、结果与出处。打开网站或离线版后，在页眉切换简体中文和 English。[中文使用指南](design/使用指南.md)

## Download and reproduce · 下载与复算

The canonical catalog is [data/catalog.json](data/catalog.json). The [docs directory](docs/) includes the JSON and CSV exports and [SHA-256 file manifest](docs/manifest.json). [Source audit](data/source-audit.json)

The Kang donor benchmark records its input checksums, complete donor split, software and predictor versions, random seed and fold scores. The linear-baseline replay re-aggregates the original authors' scores across four evaluation contexts. Download the pinned inputs and follow the reproduction guides. [English](design/benchmark-reproduction.en.md) · [简体中文](design/基准复现.md)

## Cite this release · 引用本版本

zhang jingcheng (2026). *Virtual Cell Atlas* (v1.6.0) [Research dataset and software].

Use the citation metadata for the version you used. Cite the original data and studies alongside the atlas when reporting work based on their records. [Citation metadata](CITATION.cff) · [Version history](CHANGELOG.md) · [Releases](https://github.com/Voga98/VirtualCellAtlas/releases)

## Build and validate · 构建与校验

Use Python 3.11 or 3.12 and Node.js 24. Run the checks from the repository root.

```sh
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
python scripts/validate.py
python scripts/replay.py --check
node tests/test_math.js
python scripts/build.py --check
python tests/test_browser.py
```

Run `python scripts/build.py` to regenerate `docs/` after changing a source file. The `main` branch serves that directory on GitHub Pages. [Catalog maintenance](CONTRIBUTING.md) · [GitHub Actions](https://github.com/Voga98/VirtualCellAtlas/actions)

## Licenses · 许可证

MIT covers original project code. CC BY 4.0 covers the atlas’s original curation and explanatory content. The notices document attributes upstream sources and describes the scope of each license. [MIT license](LICENSE) · [Licenses and source credits](LICENSES.md)
