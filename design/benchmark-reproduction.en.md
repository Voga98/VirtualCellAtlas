# Benchmark reproduction

## Kang donor holdout

The benchmark uses the original GSE96583 batch 2 counts, barcodes and cell annotations. In each fold, the predictor uses the held-out donor's matched control cells. Gene selection uses control profiles from training donors in that fold. [GEO GSE96583](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE96583)

Download the three GEO files to one directory. The split manifest and run record list their SHA-256 hashes. [Counts and barcodes](https://ftp.ncbi.nlm.nih.gov/geo/series/GSE96nnn/GSE96583/suppl/GSE96583_RAW.tar) · [Gene list](https://ftp.ncbi.nlm.nih.gov/geo/series/GSE96nnn/GSE96583/suppl/GSE96583_batch2.genes.tsv.gz) · [Cell annotations](https://ftp.ncbi.nlm.nih.gov/geo/series/GSE96nnn/GSE96583/suppl/GSE96583_batch2.total.tsne.df.tsv.gz)

Extract the atlas release ZIP and run the following commands from the project directory. The source is `scripts/kang_benchmark.py`. The complete donor manifest is `replay/kang-donor-split.json`. Replace `path/to/geo-files` with the directory that holds the three GEO files.

```sh
python -m pip install -r requirements-benchmark.txt
python scripts/kang_benchmark.py path/to/geo-files --split replay/kang-donor-split.json --check
```

The run record, `replay/kang-run.json`, stores the input hashes, software and predictor versions, seed, fold results and paired donor errors. Resampling draws from the eight fixed, already-scored paired donor differences.

## Re-aggregate published L2 scores

Download the authors' `publication.zip` from the Zenodo record. The script checks the archive and workbook hashes, aligns each method's scores by dataset, split, partition and condition, and recalculates the means and paired differences. [Paper](https://doi.org/10.1038/s41592-025-02772-6) · [Author archive](https://doi.org/10.5281/zenodo.16092690)

```sh
python scripts/reaggregate.py path/to/publication.zip --check
```

The outputs are `replay/linear-source-reaggregation.json` and four `replay/source-x-linear-*.json` manifests listing the published validation and test scoring rows.
