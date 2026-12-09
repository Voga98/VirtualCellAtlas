# 基准复现

## Atlas 原创基准

Kang 基准采用 GSE96583 的原始批次 2 计数矩阵、条形码和细胞元数据。合并时以实验臂和条形码共同匹配 29,065 个细胞，保留有原始类型标注且文库非空的 24,673 个 singlet。使用按细胞计算的 log1p(CP10K)。每折用七名训练供者，按其未处理表达选 2,000 个基因，把留出供者的同类型对照表达作为预测输入。出处及下载见 [GEO GSE96583](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE96583)。

下载以下三个原始文件至同一目录。运行记录和划分清单都保存了文件 SHA-256。[计数矩阵与条形码](https://ftp.ncbi.nlm.nih.gov/geo/series/GSE96nnn/GSE96583/suppl/GSE96583_RAW.tar) [基因清单](https://ftp.ncbi.nlm.nih.gov/geo/series/GSE96nnn/GSE96583/suppl/GSE96583_batch2.genes.tsv.gz) [细胞元数据](https://ftp.ncbi.nlm.nih.gov/geo/series/GSE96nnn/GSE96583/suppl/GSE96583_batch2.total.tsne.df.tsv.gz)

解压图谱发行包后，从包含 `scripts`、`replay` 和 `requirements-benchmark.txt` 的项目目录运行以下命令。源码为 `scripts/kang_benchmark.py`，完整划分为 `replay/kang-donor-split.json`。把 `path/to/geo-files` 换成三个 GEO 文件所在的目录。

```powershell
python -m pip install -r requirements-benchmark.txt
python scripts/kang_benchmark.py path/to/geo-files --split replay/kang-donor-split.json --check
```

| 预测器 | 平均 MSE |
|---|---:|
| 匹配对照 | 0.107135 |
| 训练供者池化响应 | 0.036960 |
| 训练供者同细胞类型响应 | 0.019896 |

八折共有 52 个供者×类型组符合预测条件，其中 51 组达到处理臂评分所需细胞数。MSE 依次按基因、类型、供者等权汇总。同类型方案减池化方案的平均差值为 −0.017064。对已计算的八个折外供者配对差值做 10,000 次重采样，得到 2.5% 和 97.5% 分位数 −0.019331 和 −0.014890。评估页列出逐供者差值。

每折分别改写和移除留出供者的处理表达，比较基因选择、预测值和误差。两种改动下的基因选择和预测哈希均与原运行一致。改写使三种预测器的误差改变，移除使该折仅生成预测。完整运行文件保存预测器版本、代码 SHA-256、原始文件 SHA-256、环境和重采样种子。

## 公开评分表的独立复算

作者在 Zenodo 16092690 的 publication ZIP 附有两份工作簿。脚本校验 ZIP MD5 及每份 XLSX 的 SHA-256，按数据、折、分区和条件对齐作者发布的逐条件评分，再独立计算均值及相对比较方法的配对差值。[论文](https://doi.org/10.1038/s41592-025-02772-6) [作者档案](https://doi.org/10.5281/zenodo.16092690)

```powershell
python scripts/reaggregate.py path/to/publication.zip --check
```

- Norman 档案覆盖 122 个不同组合、每方法 310 个条件×折评分，每折 62 个组合的归档行标为验证或测试。档案重汇总的 L2 均值为加性法 2.7658、GEARS 4.0956、匹配对照 5.6165。
- 图 2a 的三个单靶点档案对 Adamson、Replogle K562 和 RPE1 分别给每方法 48、262、413 行，对应 40、216、353 个不同条件。
- `linear-source-reaggregation.json` 保存上述结果，`source-x-linear-*.json` 保存作者归档中的逐单位成员。可复现训练字段在完全划分中为 `true`，在仅有评分成员的清单中为 `false`。

`docs/manifest.json` 记录发布文件校验值。下载区提供完整训练划分、仅含评分成员的划分记录、原文点估计整理和实际运行结果。
