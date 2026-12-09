# Licenses and source credits · 许可证与出处

**Virtual Cell Atlas v1.6.1** · © 2026 zhang jingcheng

## Atlas materials · 图谱原创内容

| Material | License |
| --- | --- |
| Original site, build and validation code, tests, benchmark scripts and schemas | MIT. The full text is in the repository’s LICENSE file. [Source](https://github.com/Voga98/VirtualCellAtlas/blob/v1.6.1/LICENSE) |
| Original catalog selection and organization, summaries, translations, explanatory guides, Atlas-created split and benchmark outputs | Creative Commons Attribution 4.0 International. Attribute Virtual Cell Atlas v1.6.1 to zhang jingcheng and cite the release. [CC BY 4.0 legal code](https://creativecommons.org/licenses/by/4.0/legalcode) |

第三方来源字段保留出处与各自适用条款。目录同时提供原始研究的引用、DOI 或数据库登录号。

## Upstream materials · 第三方来源

| Source | Material used and attribution |
| --- | --- |
| scRNA-tools | Method discovery and selected identifiers, names and repository links. Atlas matches the records against primary paper metadata and assigns Atlas topics. Cite Luke Zappia, Belinda Phipson and Alicia Oshlack. MIT notice below. [Source](https://github.com/scRNA-tools/scRNA-tools) · [Paper](https://doi.org/10.1371/journal.pcbi.1006245) |
| CZ CELLxGENE Discover | Selected study and dataset metadata, version IDs and sample counts. Atlas deduplicates by original study and condenses design descriptions. The catalog ties each record to the source study and versioned dataset. Attribute the original contributors identified there. [Data submission policy and CC BY 4.0 terms](https://cellxgene.cziscience.com/docs/032__Contribute%20and%20Publish%20Data) · [Terms of use](https://cellxgene.cziscience.com/tos) |
| Europe PMC and primary studies | Bibliographic identifiers, titles and citation metadata support source lookup. Atlas summaries link to the relevant publications and their results. [Europe PMC API](https://europepmc.org/RestfulWebService) |
| NCBI GEO and dataset repositories | Accession metadata and download links. The Kang reproduction guide points to the original files, and the Atlas split uses the donor codes from those files. Refer to the linked repositories and study for their respective terms. [Kang study](https://doi.org/10.1038/nbt.4042) · [GEO GSE96583](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE96583) |
| Ahlmann-Eltze, Huber and Anders | The score replay summarizes the archived per-condition L2 scores. Its four scored-condition manifests use condition labels and fold membership from the authors' published workbooks. The Zenodo version records the MIT license. The archive copyright is retained below. [Article](https://doi.org/10.1038/s41592-025-02772-6) · [Archived inputs](https://doi.org/10.5281/zenodo.16092690) |
| Linked methods and studies | Code and checkpoint links resolve to upstream distributions under their own licenses. Catalog entries cite their primary sources. |

## Dependency licenses · 依赖许可证

The development and replay requirements install jsonschema and openpyxl under MIT, Playwright under Apache-2.0, and NumPy and SciPy under BSD-3-Clause. GitHub Actions installs the browser separately. These distributions are obtained from their respective providers. [jsonschema](https://pypi.org/project/jsonschema/) · [openpyxl](https://pypi.org/project/openpyxl/) · [Playwright](https://pypi.org/project/playwright/) · [NumPy](https://pypi.org/project/numpy/) · [SciPy](https://pypi.org/project/scipy/)

## MIT notices

Copyright (c) 2026 zhang jingcheng · Virtual Cell Atlas

Copyright (c) 2016 Luke Zappia · scRNA-tools

Copyright (c) 2024 Constantin Ahlmann-Eltze · linear perturbation benchmark archive

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
