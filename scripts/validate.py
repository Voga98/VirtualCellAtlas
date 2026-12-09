from pathlib import Path
import hashlib
import json
import math
from urllib.parse import urlparse

from jsonschema import Draft202012Validator, FormatChecker

from build import CATALOG, ROOT, TABLES
from split import check_manifest


def validate(data):
    schema = json.loads((ROOT / 'schemas/catalog.schema.json').read_text(encoding='utf-8'))
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    split_schema = json.loads((ROOT / 'schemas/split.schema.json').read_bytes())
    Draft202012Validator.check_schema(split_schema)
    split_validator = Draft202012Validator(split_schema)
    errors = [f'{error.json_path}: {error.message}' for error in validator.iter_errors(data)]
    if errors:
        raise ValueError('\n'.join(errors))

    index = {}
    def need(condition, message):
        if not condition:
            errors.append(message)

    for table in TABLES:
        for row in data[table]:
            key = row['id']
            need(key not in index, f'Duplicate identifier: {key}')
            index[key] = (table, row)

    def ref(key, tables, owner):
        entry = index.get(key)
        need(entry is not None and entry[0] in tables, f'{owner}: invalid reference {key}')
        return entry[1] if entry and entry[0] in tables else None

    dois = set()
    for p in data['papers']:
        need(p['doi'].lower() not in dois, f"Duplicate DOI: {p['doi']}")
        dois.add(p['doi'].lower())
        need(p['url'] == 'https://doi.org/' + p['doi'], f"{p['id']}: DOI link mismatch")

    input_ids = set(data['meta']['inputs'])
    for task in data['tasks']:
        for input_id in [item for group in task['fit_extras'] + task['use_extras'] for item in group]:
            need(input_id in input_ids, f"{task['id']}: unknown input {input_id}")
    for m in data['models']:
        ref(m['paper_id'], ('papers',), m['id'])
        for task_id in m['task_ids']:
            ref(task_id, ('tasks',), m['id'])
        need((m['depth'] == 'workflow') == (m['fit'] is not None and m['use'] is not None),
             f"{m['id']}: workflow status and inputs disagree")
        need(m['depth'] == 'workflow' or not m['task_ids'], f"{m['id']}: indexed methods cannot be task matches")
        for input_id in [i for group in (m['fit'] or []) + (m['use'] or []) for i in group] + m['optional']:
            need(input_id in input_ids, f"{m['id']}: unknown input {input_id}")

    for d in data['datasets']:
        ref(d['paper_id'], ('papers',), d['id'])
        if d['parent_id']:
            parent = ref(d['parent_id'], ('datasets',), d['id'])
            need(parent is not None and parent['id'] != d['id'] and parent['kind'] in ('Collection', 'Original series')
                 and not parent['parent_id'], f"{d['id']}: invalid data hierarchy")
        need((d['kind'] == 'Study component') == bool(d['parent_id']), f"{d['id']}: component requires a parent")
        need((d['depth'] == 'repository_index') == (d['source'] is not None), f"{d['id']}: repository identity mismatch")
    accessions = [r['accession'] for r in data['datasets']]
    need(len(accessions) == len(set(accessions)), 'Duplicate dataset accession label')

    for b in data['benchmarks']:
        ref(b['paper_id'], ('papers',), b['id'])
        for dataset_id in b['dataset_ids']:
            ref(dataset_id, ('datasets',), b['id'])

    for ev in data['evaluations']:
        b = ref(ev['benchmark_id'], ('benchmarks',), ev['id'])
        ref(ev['dataset_id'], ('datasets',), ev['id'])
        ref(ev['task_id'], ('tasks',), ev['id'])
        if b:
            need(ev['dataset_id'] in b['dataset_ids'], f"{ev['id']}: dataset absent from study")
            need((ev['origin'] == 'atlas_original') == (b['origin'] == 'atlas_original'),
                 f"{ev['id']}: conflicting run origin")
        seen = set()
        artifact_root = ROOT / 'replay'
        artifacts = []
        for item in ev['artifacts']:
            path = artifact_root / item['file']
            need(path.is_file(), f"{ev['id']}: missing artifact {item['file']}")
            if path.is_file():
                artifact = json.loads(path.read_bytes())
                if 'completeness' in artifact:
                    split_validator.validate(artifact)
                    check_manifest(artifact)
                artifacts.append(artifact)
        for score in ev['scores']:
            if score['model_id']:
                ref(score['model_id'], ('models',), ev['id'])
            else:
                need(ev['origin'] == 'atlas_original' and score['model_label'] and score['model_version'],
                     f"{ev['id']}: score requires a model identity and version")
            identity = score['model_id'] or score['model_label']
            need(identity not in seen and math.isfinite(score['value']), f"{ev['id']}: duplicate or invalid estimate")
            seen.add(identity)
        if ev['origin'] == 'atlas_original':
            runs = [a for a in artifacts if a.get('evaluation_id') == ev['id'] and a.get('kind') == 'atlas_original']
            need(len(runs) == 1, f"{ev['id']}: expected one original run artifact")
            if len(runs) == 1:
                run = runs[0]
                digests = {item['file']: hashlib.sha256((artifact_root / item['file']).read_bytes()).hexdigest()
                           for item in ev['artifacts'] if (artifact_root / item['file']).is_file()}
                need(run['split_sha256'] == digests.get(run['manifest']), f"{ev['id']}: split checksum differs")
                need(run['environment'] and isinstance(run['seed'], int) and run['models'] and run['folds'],
                     f"{ev['id']}: incomplete run provenance")
                source_hash = hashlib.sha256((ROOT / 'scripts/kang_benchmark.py').read_bytes()).hexdigest()
                need(source_hash == run['implementation_sha256'], f"{ev['id']}: run implementation checksum differs")
                need(sorted(round(score['value'], 6) for score in ev['scores']) ==
                     sorted(round(value, 6) for value in run['mean_mse'].values()), f"{ev['id']}: cached scores differ")

    for e in data['evidence']:
        paper = ref(e['paper_id'], ('papers',), e['id'])
        subject = ref(e['subject_id'], ('models', 'datasets', 'benchmarks', 'papers', 'evaluations'), e['id'])
        for task_id in e['task_ids']:
            ref(task_id, ('tasks',), e['id'])
        for edge in e['related_ids']:
            ref(edge, ('evidence',), e['id'])
            need(edge != e['id'], f"{e['id']}: self-link")
        if paper:
            need(e['checked'] != 'section' or paper['access'] != 'abstract', f"{e['id']}: section check requires article access")
        if subject and 'task_ids' in subject:
            need(set(e['task_ids']) <= set(subject['task_ids']), f"{e['id']}: task absent from model workflow")

    for table in TABLES:
        for row in data[table]:
            url_fields = [row.get('url'), row.get('code'), row.get('split', {}).get('resource')]
            for url in filter(None, url_fields):
                parts = urlparse(url)
                need(parts.scheme == 'https' and parts.hostname and not parts.username and not parts.password,
                     f"{row['id']}: invalid external source URL")
    audit = json.loads((ROOT / 'data/source-audit.json').read_bytes())
    counts = data['meta']['source_counts']
    indexed_models = {m['id'] for m in data['models'] if m['depth'] == 'source_index'}
    indexed_data = {d['id'] for d in data['datasets'] if d['source'] is not None}
    for key, entry_ids, expected in [('methods', indexed_models, counts['indexed_methods']),
                                     ('data_resources', indexed_data, counts['indexed_distinct_data_resources'])]:
        audit_rows = audit[key]
        need(len(audit_rows) == expected == len(entry_ids), f'{key}: source audit count differs')
        need({row['id'] for row in audit_rows} == entry_ids, f'{key}: source audit identities differ')
        for row in audit_rows:
            if row['id'] in index:
                record = index[row['id']][1]
                paper = index[record['paper_id']][1]
                need(row['doi'] == paper['doi'] and row['pmid'] == paper['pmid'], f"{row['id']}: citation mismatch")
                if key == 'data_resources':
                    need(row['dataset_version_id'] == record['source']['dataset_version_id'],
                         f"{row['id']}: dataset version differs")
    data_sources = {row['paper_id'] for row in data['datasets'] if row['paper_id'] != 'p-scperturb'}
    need(len(data_sources) == counts['distinct_data_resources'] and len(data_sources) >= 101,
         'Expected more than 100 distinct data publications')
    need(len(data['models']) >= 151, 'Expected more than 150 model identities')
    if errors:
        raise ValueError('\n'.join(errors))


if __name__ == '__main__':
    catalog = json.loads(CATALOG.read_text(encoding='utf-8'))
    try:
        validate(catalog)
    except ValueError as error:
        raise SystemExit(str(error)) from None
    print('Catalog validated: ' + ', '.join(f'{len(catalog[key])} {key}' for key in TABLES))

