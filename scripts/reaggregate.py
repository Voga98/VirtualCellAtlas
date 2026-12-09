"""Independently aggregate source-data scores from the archived Ahlmann-Eltze study."""

import argparse
import hashlib
import io
import math
from collections import defaultdict
from importlib.metadata import version
from pathlib import Path
from zipfile import ZipFile

import openpyxl

from build import ROOT
from split import manifest, write_json

ARCHIVE = 'https://doi.org/10.5281/zenodo.16092690'
ARCHIVE_MD5 = 'e352192c22e6577edba3dd788677caf2'
PUBLICATION = 'https://doi.org/10.1038/s41592-025-02772-6'
WORKBOOKS = {
    'perturbation_prediction.xlsx': 'e097df99adf72d983c63c4e9293c1abf8d10bff2a06c752a1a20644e95b9d591',
    'single_perturbation_prediction.xlsx': '09c6c198aff4e8a827064183f9cff13eb6f33e56f1689940527304bf78957efe',
}
DATASETS = {
    'norman_from_scfoundation': ('d-norman', 'x-linear-norman'),
    'adamson': ('d-adamson', 'x-linear-adamson'),
    'replogle_k562_essential': ('d-replogle-k562-essential', 'x-linear-k562'),
    'replogle_rpe1_essential': ('d-replogle-rpe', 'x-linear-rpe'),
}


def read_rows(bundle, filename):
    path, = [name for name in bundle.namelist() if name.endswith('/source_data/' + filename)]
    body = bundle.read(path)
    digest = hashlib.sha256(body).hexdigest()
    if digest != WORKBOOKS[filename]:
        raise ValueError(f'{filename} checksum mismatch')
    workbook = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True)
    rows = workbook['Panel A'].values
    keys = next(rows)
    output = [dict(zip(keys, row, strict=True)) for row in rows]
    workbook.close()
    return output


def process(rows, base, source):
    study = {r['dataset_name'] for r in rows}
    if len(study) != 1:
        raise ValueError('Process one dataset at a time')
    dataset_name = study.pop()
    dataset_id, evaluation_id = DATASETS[dataset_name]
    scores = defaultdict(dict)
    for row in rows:
        key = (int(row['seed']), row['train'], row['perturbation'])
        model = row['method']
        if key in scores[model] or not math.isfinite(row['l2']):
            raise ValueError(f'Invalid repeated/non-finite score {model}: {key}')
        scores[model][key] = row['l2']
    keys = sorted(scores[base])
    if not all(set(values) == set(keys) for values in scores.values()):
        raise ValueError('Model scores do not use identical condition-by-fold rows')
    seed_ids = sorted({seed for seed, _, _ in keys})
    folds = []
    for seed in seed_ids:
        folds.append({
            'id': f'author-seed-{seed}', 'seed': seed, 'train': None,
            'validation': sorted(unit for s, part, unit in keys if s == seed and part == 'val'),
            'test': sorted(unit for s, part, unit in keys if s == seed and part == 'test'),
        })
    split = manifest('source-' + evaluation_id, dataset_id, dataset_name,
                     'Study condition identity', source, folds, 'scored_only')
    results = []
    for model, values in sorted(scores.items()):
        means = [math.fsum(values[key] for key in keys if key[0] == seed) /
                 sum(key[0] == seed for key in keys) for seed in seed_ids]
        paired_mean = math.fsum(values[key] - scores[base][key] for key in keys) / len(keys)
        results.append({'method': model, 'n_scored_rows': len(keys),
                        'mean_l2': math.fsum(values[key] for key in keys) / len(keys),
                        'mean_difference_from_comparator': paired_mean, 'fold_mean_l2': means})
    return split, {'dataset_id': dataset_id, 'evaluation_id': evaluation_id, 'comparator': base,
                   'versions': source, 'distinct_conditions': len({unit for _, _, unit in keys}),
                   'partitions': sorted({part for _, part, _ in keys}), 'results': results}


def replay(archive, check=False):
    with archive.open('rb') as handle:
        if hashlib.file_digest(handle, 'md5').hexdigest() != ARCHIVE_MD5:
            raise ValueError('Archived publication ZIP checksum mismatch')
    summaries = []
    with ZipFile(archive) as bundle:
        for filename, checksum in WORKBOOKS.items():
            rows = read_rows(bundle, filename)
            source = {'publication': PUBLICATION, 'archive': ARCHIVE,
                      'file': filename, 'sha256': checksum, 'table': 'Panel A'}
            for dataset in sorted({r['dataset_name'] for r in rows}):
                group = [r for r in rows if r['dataset_name'] == dataset]
                split, results = process(group, 'additive_model' if dataset.startswith('norman') else 'mean', source)
                write_json(ROOT / 'replay' / f"{split['split_id']}.json", split, check)
                summaries.append(results)
    output = {'kind': 'atlas_independent_score_reaggregation',
              'stages': 'Re-aggregate the authors’ released per-condition L2 scores; model runs remain attributed to the source.',
              'metric': 'L2 distance over the source readout features',
              'aggregation': 'Each observed condition-by-fold score receives equal weight. Fold means are descriptive.',
              'runtime_versions': {'openpyxl': version('openpyxl')}, 'summaries': summaries}
    write_json(ROOT / 'replay/linear-source-reaggregation.json', output, check)
    print('Re-aggregated four evaluation contexts and verified model-matched scored memberships.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    replay(args.archive, args.check)
