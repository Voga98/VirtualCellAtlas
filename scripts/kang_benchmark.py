"""Leave-one-donor-out RNA endpoint benchmark on the original Kang GEO release."""

import argparse
import csv
import gzip
import hashlib
import json
import platform
import tarfile
from importlib.metadata import version
from pathlib import Path

import numpy as np
from scipy import sparse
from scipy.io import mmread

from build import ROOT
from split import load_for_training, manifest, write_json

GEO_ROOT = 'https://ftp.ncbi.nlm.nih.gov/geo/series/GSE96nnn/GSE96583/suppl/'
FILES = {
    'GSE96583_RAW.tar': 'e5d41a3248a813f99d68fd5c9eb9773de7f46a83680a67f4a02d683b8955fe80',
    'GSE96583_batch2.genes.tsv.gz': '93aa4e9b530ef9d6411ca129b416324c5cc1cc5a01a1fa6ed4f4a845480ed3ca',
    'GSE96583_batch2.total.tsne.df.tsv.gz': '1d57e72e92ca8695250e88cc0f1c3fa8c0be1175d974f8b427c58f1274dc6c09',
}
MATRICES = {'ctrl': ('GSM2560248_2.1.mtx.gz', 'GSM2560248_barcodes.tsv.gz'),
            'stim': ('GSM2560249_2.2.mtx.gz', 'GSM2560249_barcodes.tsv.gz')}
VERSION = 'GSE96583 · GSM2560248 and GSM2560249 · source SHA-256 in manifest'
SEED = 20261209
READOUT_GENES = 2000
MIN_CELLS = 20
BOOTSTRAPS = 10000
METHODS = {'observed_control': '1.0.0', 'pooled_delta': '1.0.0', 'cell_type_delta': '1.0.0'}


def matrix_and_metadata(folder):
    for filename, checksum in FILES.items():
        with (folder / filename).open('rb') as handle:
            if hashlib.file_digest(handle, 'sha256').hexdigest() != checksum:
                raise ValueError(f'{filename}: source SHA-256 differs')
    gene_path = folder / 'GSE96583_batch2.genes.tsv.gz'
    with gzip.open(gene_path, 'rt', encoding='utf-8', newline='') as handle:
        genes = [row[0] for row in csv.reader(handle, delimiter='\t')]
    if len(set(genes)) != len(genes):
        raise ValueError('Expected unique GEO feature identifiers')
    metadata_path = folder / 'GSE96583_batch2.total.tsne.df.tsv.gz'
    with gzip.open(metadata_path, 'rt', encoding='utf-8', newline='') as handle:
        rows = csv.reader(handle, delimiter='\t')
        if next(rows) != ['tsne1', 'tsne2', 'ind', 'stim', 'cluster', 'cell', 'multiplets']:
            raise ValueError('Unexpected GEO cell metadata columns')
        records = {}
        for barcode, _, _, donor, arm, _, cell_type, multiplet in rows:
            key = (arm, barcode.partition('-')[0])
            if key in records:
                raise ValueError('Duplicated GEO arm and barcode')
            records[key] = (donor, arm, cell_type, multiplet)

    matrices, metadata, matched = [], [], set()
    with tarfile.open(folder / 'GSE96583_RAW.tar', 'r') as bundle:
        for arm, (matrix_name, barcode_name) in MATRICES.items():
            with gzip.open(bundle.extractfile(barcode_name), 'rt', encoding='utf-8') as handle:
                keys = [(arm, line.strip().partition('-')[0]) for line in handle]
            if len(set(keys)) != len(keys) or not set(keys) <= records.keys():
                raise ValueError(f'{arm}: matrix barcodes do not match the metadata')
            with gzip.open(bundle.extractfile(matrix_name), 'rb') as handle:
                matrix = mmread(handle).T.tocsr()
            if matrix.shape != (len(keys), len(genes)):
                raise ValueError(f'{arm}: matrix dimension differs from barcode and feature files')
            metadata.extend(records[key] for key in keys)
            matrices.append(matrix)
            matched.update(keys)
    if matched != records.keys():
        raise ValueError('Expected exact metadata and matrix membership')
    return sparse.vstack(matrices, format='csr'), np.asarray(metadata), genes


def pairs(counts, metadata):
    donor, condition, types, multiplets = metadata.T
    if not (np.isfinite(counts.data).all() and np.all(counts.data >= 0)
            and np.array_equal(counts.data, np.floor(counts.data))):
        raise ValueError('Expected nonnegative integer counts')
    library = np.asarray(counts.sum(axis=1)).ravel()
    good = (multiplets == 'singlet') & (library > 0) & (types != 'NA')
    weights = np.divide(1e4, library, out=np.zeros(len(library)), where=library > 0)
    transformed = counts.multiply(weights[:, None]).tocsr()
    transformed.data = np.log1p(transformed.data)

    grouped = {}
    for who in sorted(set(donor)):
        for label in sorted(set(types)):
            masks = [good & (types == label) & (donor == who) & (condition == arm)
                     for arm in ('ctrl', 'stim')]
            coverage = [int(mask.sum()) for mask in masks]
            if coverage[0] >= MIN_CELLS:
                ctrl = np.asarray(transformed[masks[0]].mean(axis=0)).ravel()
                treated = np.asarray(transformed[masks[1]].mean(axis=0)).ravel() if coverage[1] >= MIN_CELLS else None
                grouped[who, label] = (ctrl, treated, coverage)
    return grouped, int(good.sum())


def donor_folds(grouped):
    donors = sorted({d for d, _ in grouped})
    return [{'id': f'donor-{held_out}', 'seed': None, 'train': [d for d in donors if d != held_out],
             'validation': [], 'test': [held_out]} for held_out in donors]


def evaluate(grouped, genes, folds):
    types = sorted({t for _, t in grouped})
    output = []
    for fold in folds:
        held_out, = fold['test']
        chosen = fold['train']
        training = {key: row for key, row in grouped.items() if key[0] in chosen and row[1] is not None}
        reference = np.asarray([row[0] for row in training.values()]).mean(axis=0)
        feature_order = np.argsort(-reference, kind='stable')[:READOUT_GENES]
        feature_set = [genes[i] for i in feature_order]
        readout_hash = hashlib.sha256(json.dumps(feature_set, ensure_ascii=False).encode()).hexdigest()
        donor_means = []
        for who in chosen:
            effects = [(tr - ctrl)[feature_order] for (d, t), (ctrl, tr, _) in training.items() if who == d]
            donor_means.append(np.mean(effects, axis=0))
        pooled = np.mean(donor_means, axis=0)

        groups = []
        predictions = hashlib.sha256()
        for cell_type in types:
            if (held_out, cell_type) not in grouped:
                continue
            train_rows = [training[d, cell_type] for d in chosen if (d, cell_type) in training]
            if len(train_rows) < 2:
                continue
            type_delta = np.mean([(tr - ctrl)[feature_order] for ctrl, tr, _ in train_rows], axis=0)
            ctrl, treated, coverage = grouped[held_out, cell_type]
            deltas = {'observed_control': 0, 'pooled_delta': pooled, 'cell_type_delta': type_delta}
            for delta in deltas.values():
                predictions.update(np.asarray(ctrl[feature_order] + delta, dtype='<f8').tobytes())
            losses = None
            if treated is not None:
                truth_delta = (treated - ctrl)[feature_order]
                losses = {m: float(np.mean((delta - truth_delta) ** 2)) for m, delta in deltas.items()}
            groups.append({'cell_type': cell_type, 'control_cells': coverage[0],
                           'treated_cells': coverage[1], 'training_donors_for_type': len(train_rows),
                           'losses': losses})
        if not groups:
            raise ValueError(f'No eligible cell types for donor {held_out}')
        scored = [group['losses'] for group in groups if group['losses'] is not None]
        output.append({'fold': fold['id'], 'held_out_donor': held_out, 'readout_genes_sha256': readout_hash,
                       'predictions_sha256': predictions.hexdigest(),
                       'groups': groups,
                       'losses': {m: float(np.mean([x[m] for x in scored])) for m in METHODS} if scored else None})
    return output


def run(folder, check=False, split_input=None):
    requested = load_for_training(split_input) if split_input else None
    counts, metadata, genes = matrix_and_metadata(folder)
    source = {'publication': 'https://doi.org/10.1038/nbt.4042', 'accession': 'GSE96583',
              'samples': ['GSM2560248', 'GSM2560249'],
              'sha256': FILES['GSE96583_RAW.tar'],
              'inputs': [{'url': GEO_ROOT + name, 'filename': name, 'sha256': sha}
                         for name, sha in FILES.items()]}
    grouped, singlets = pairs(counts, metadata)
    folds = donor_folds(grouped)
    if len(folds) != 8:
        raise ValueError('Expected all eight study donors')
    split = manifest('kang-donor-lodo-v2', 'd-kang-geo-batch2',
                     VERSION, 'GEO metadata donor code (ind)',
                     source, folds)
    if requested and requested != split:
        raise ValueError('The manifest does not match the pinned data and donor evaluation design.')
    results = evaluate(grouped, genes, (requested or split)['folds'])
    if any(result['losses'] is None for result in results):
        raise ValueError('Each donor must retain at least one scored group.')
    split_path = ROOT / 'replay/kang-donor-split.json'
    write_json(split_path, split, check)
    invariance = []
    for fold, reference in zip(folds, results, strict=True):
        held_out, = fold['test']
        changed = {key: (row[0], row[1] + 17, row[2]) if key[0] == held_out and row[1] is not None else row
                   for key, row in grouped.items()}
        altered, = evaluate(changed, genes, [fold])
        stable = all(altered[key] == reference[key] for key in ('readout_genes_sha256', 'predictions_sha256'))
        changed_error = all(altered['losses'][m] != reference['losses'][m] for m in METHODS)
        hidden = {key: (row[0], None, [row[2][0], 0]) if key[0] == held_out else row
                  for key, row in grouped.items()}
        withheld, = evaluate(hidden, genes, [fold])
        stable_without_treatment = withheld['losses'] is None and all(
            withheld[key] == reference[key] for key in ('readout_genes_sha256', 'predictions_sha256'))
        if not (stable and changed_error and stable_without_treatment):
            raise ValueError(f"{fold['id']}: held-out treatment invariance test failed")
        invariance.append({'fold': fold['id'], 'readout_and_predictions_unchanged': stable,
                           'all_errors_changed': changed_error,
                           'predictions_unchanged_without_test_treatment': stable_without_treatment})
    rng = np.random.default_rng(SEED)
    index = rng.integers(0, len(results), size=(BOOTSTRAPS, len(results)))
    means = {m: float(np.mean([f['losses'][m] for f in results])) for m in METHODS}
    paired_differences = []
    for method, comparator in [('pooled_delta', 'observed_control'), ('cell_type_delta', 'observed_control'),
                               ('cell_type_delta', 'pooled_delta')]:
        diffs = np.array([fold['losses'][method] - fold['losses'][comparator] for fold in results])
        interval = np.quantile(diffs[index].mean(axis=1), [.025, .975])
        paired_differences.append({'method': method, 'comparator': comparator,
                                   'mean_mse_difference': float(diffs.mean()), 'by_donor': diffs.tolist(),
                                   'donor_resampling_percentiles': interval.tolist()})
    final = {
        'kind': 'atlas_original', 'run_id': 'atlas-kang-lodo-v2', 'evaluation_id': 'x-atlas-kang-lodo',
        'source': source, 'manifest': split_path.name,
        'split_sha256': hashlib.sha256(split_path.read_bytes()).hexdigest(),
        'implementation_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'models': METHODS, 'pretrained_weights': False,
        'environment': {'python': platform.python_version(), 'platform': platform.system(),
                        'machine': platform.machine(), **{x: version(x) for x in ('numpy', 'scipy')}},
        'seed': SEED, 'seed_use': 'Donor resampling after deterministic leave-one-donor-out scoring.',
        'bootstrap_draws': BOOTSTRAPS,
        'preprocessing': 'GEO count matrices keyed to source metadata within each arm; annotated singlets with positive libraries; log1p of counts per 10,000.',
        'readout_selection': '2,000 highest mean control expressions across training donor by type groups, per fold.',
        'estimand': 'Mean treated gene expression per donor and cell type, evaluated as squared error of response delta.',
        'coverage_rules': {'training_cells_per_arm': MIN_CELLS, 'prediction_control_cells': MIN_CELLS,
                           'scoring_treated_cells': MIN_CELLS},
        'minimum_training_donors_for_type': 2,
        'aggregation': 'Mean over genes, then eligible cell types within donor, then an equal-weight mean across donors.',
        'nonempty_annotated_singlets': singlets, 'raw_features': len(genes),
        'aligned_cells': len(metadata),
        'mean_mse': means, 'paired_mse_differences': paired_differences, 'folds': results,
        'held_out_treatment_audit': {'operation': 'Shift held-out treated means by 17, then withhold them entirely.',
                                     'checks': invariance},
    }
    write_json(ROOT / 'replay/kang-run.json', final, check)
    print(f"{len(results)} donor folds verified. Mean MSE {means}")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('geo_directory', type=Path, help='Directory containing the three pinned GEO files.')
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--split', type=Path, help='Use this complete, matching donor manifest.')
    args = parser.parse_args()
    try:
        run(args.geo_directory, args.check, args.split)
    except ValueError as error:
        parser.exit(1, f'{error}\n')
