# Virtual Cell Atlas

Browse single-cell methods by research question and trace reported results to the studies, datasets and evaluation designs behind them. The atlas covers perturbation response, cell-state representation, trajectories, regulatory inference and mechanistic modeling.

[Open the atlas](https://voga98.github.io/VirtualCellAtlas/) · [Browse downloads](https://voga98.github.io/VirtualCellAtlas/#release) · [Version 1.6.1 release](https://github.com/Voga98/VirtualCellAtlas/releases/tag/v1.6.1)

| Methods | Original data studies | Research tasks | Task-level evaluations |
| ---: | ---: | ---: | ---: |
| 189 | 114 | 17 | 14 |

## Explore

- **Find a method or dataset.** Search by name, research task, DOI or accession. Detailed method records describe the inputs needed for training and inference. [Database](https://voga98.github.io/VirtualCellAtlas/#database)
- **Follow the connections.** Trace paths between methods, tasks, data, evaluations and the papers that support them. [Research map](https://voga98.github.io/VirtualCellAtlas/#map)
- **Read an evaluation.** See what was held out, how performance was measured and where each result came from. [Analysis and evaluation](https://voga98.github.io/VirtualCellAtlas/#analysis)
- **Explore prediction over time.** Use interactive examples to see how the same snapshots can lead to different forecasts. [Dynamics Lab](https://voga98.github.io/VirtualCellAtlas/#lab)

The website opens in English by default. Select Simplified Chinese in the header to switch languages.

## Download and reproduce

The catalog is available in JSON and CSV with stable record IDs and source links. Download the versioned release and open `docs/index.html` to browse offline. [Catalog](data/catalog.json) · [Source audit](data/source-audit.json) · [File checksums](docs/manifest.json)

The atlas includes a donor-holdout benchmark on the Kang PBMC study and an independent re-aggregation of published linear-baseline scores. The reproduction guide links the pinned inputs and explains how to rerun each analysis. The archive includes the donor split, run record and published-score manifests. [Reproduction guide](design/benchmark-reproduction.en.md) · [Benchmark artifacts](replay/)

Use the bilingual Predictive Evidence Assessment Protocol to record candidates, predictions and decision rules before an independent test, then report error, resolution, answer rate and measurement cost. [Download the protocol (Markdown)](https://voga98.github.io/VirtualCellAtlas/Predictive-Evidence-Assessment-Protocol.md)

<details>
<summary>Build and validate locally</summary>

Use Python 3.11 or 3.12 and Node.js 24. Run these commands from the repository root.

```sh
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
python scripts/validate.py
python scripts/replay.py --check
node tests/test_math.js
python scripts/build.py --check
python tests/test_browser.py
```

Run `python scripts/build.py` to regenerate the files in `docs/` after editing a source file. [Catalog maintenance](CONTRIBUTING.md) · [Automated checks](https://github.com/Voga98/VirtualCellAtlas/actions)

</details>

## Citation and reuse

zhang jingcheng (2026). *Virtual Cell Atlas* (v1.6.1) [Research dataset and software]. GitHub. [Versioned release](https://github.com/Voga98/VirtualCellAtlas/releases/tag/v1.6.1) · [Citation metadata](CITATION.cff) · [Version history](CHANGELOG.md)

Cite the primary studies and datasets you use alongside the atlas. MIT covers the original code, and CC BY 4.0 covers the atlas’s original curation and explanatory content. [Licenses and source credits](LICENSES.md)

<sub>Author and maintainer · zhang jingcheng · School of Basic Medical Sciences, Zhejiang Chinese Medical University</sub>
