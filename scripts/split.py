"""Write and validate unit-level split manifests for an evaluation source."""

import json

from build import json_text


def manifest(split_id, dataset_id, dataset_version, unit, source, folds, completeness='complete'):
    result = {
        'schema_version': '1.0.0', 'split_id': split_id,
        'dataset_id': dataset_id, 'dataset_version': dataset_version,
        'unit': unit, 'source': source, 'completeness': completeness, 'folds': folds,
        'training_replayable': completeness == 'complete',
    }
    check_manifest(result)
    return result


def check_manifest(value, require_training=False):
    if value['schema_version'] != '1.0.0':
        raise ValueError('Unsupported split manifest version')
    if value['training_replayable'] != (value['completeness'] == 'complete'):
        raise ValueError('Split completeness and training replayability differ')
    if require_training and not value['training_replayable']:
        raise ValueError('This manifest contains scored members only. Training requires complete partitions.')
    fold_ids = set()
    for fold in value['folds']:
        if fold['id'] in fold_ids:
            raise ValueError(f"Duplicate fold {fold['id']}")
        fold_ids.add(fold['id'])
        partitions = [fold[k] for k in ('train', 'validation', 'test')]
        seen = set()
        for group in (x for x in partitions if x is not None):
            if len(set(group)) != len(group) or seen.intersection(group):
                raise ValueError(f"Repeated or overlapping units in fold {fold['id']}")
            seen.update(group)
        if not fold['test'] or (value['completeness'] == 'complete' and not fold['train']):
            raise ValueError(f"Missing partition in fold {fold['id']}")
        if value['completeness'] == 'complete' and any(x is None for x in partitions):
            raise ValueError(f"Unknown partition in fold {fold['id']}")
    if not fold_ids:
        raise ValueError('Manifest has no folds')


def load_for_training(path):
    split = json.loads(path.read_bytes())
    check_manifest(split, require_training=True)
    return split


def write_json(path, value, check=False):
    payload = json_text(value).encode('utf-8')
    if check:
        if path.read_bytes() != payload:
            raise ValueError(f'Replay differs: {path}')
    else:
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(payload)
