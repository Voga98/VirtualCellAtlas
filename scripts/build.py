"""Build or verify the offline website and its versioned downloads."""

import argparse
import csv
import hashlib
import io
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / 'data/catalog.json'
TABLES = ('papers', 'models', 'datasets', 'tasks', 'benchmarks', 'evaluations', 'evidence')


def json_text(value):
    return json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + '\n'


def csv_bytes(rows):
    buffer = io.StringIO(newline='')
    fields = sorted(set().union(*(row.keys() for row in rows)))
    writer = csv.DictWriter(buffer, fields, lineterminator='\n')
    writer.writeheader()
    for row in rows:
        cells = {}
        for key, value in row.items():
            if isinstance(value, (list, dict)):
                value = json.dumps(value, ensure_ascii=False)
            if isinstance(value, str) and value.lstrip().startswith(('=', '+', '-', '@')):
                value = "'" + value
            cells[key] = value
        writer.writerow(cells)
    return buffer.getvalue().encode('utf-8-sig')


def build_outputs():
    catalog = CATALOG.read_bytes()
    data = json.loads(catalog)
    design = ROOT / 'design'
    outputs = {'catalog.json': catalog, '.nojekyll': b'', 'changelog.md': (ROOT / 'CHANGELOG.md').read_bytes()}
    outputs['CITATION.cff'] = (ROOT / 'CITATION.cff').read_bytes()
    outputs['licenses.md'] = (ROOT / 'LICENSES.md').read_bytes()
    outputs['source-audit.json'] = (ROOT / 'data/source-audit.json').read_bytes()
    protocol = 'Predictive-Evidence-Assessment-Protocol.md'
    outputs[protocol] = (design / protocol).read_bytes()
    for table in TABLES:
        outputs[f'{table}.csv'] = csv_bytes(data[table])
    outputs['split-contexts.json'] = json_text([
        {'evaluation_id': row['id'], 'study_id': row['benchmark_id'],
         'dataset_id': row['dataset_id'], **row['split']}
        for row in data['evaluations']
    ]).encode('utf-8')
    outputs['split.schema.json'] = (ROOT / 'schemas/split.schema.json').read_bytes()
    for path in sorted((ROOT / 'replay').glob('*.json')):
        outputs['replay/' + path.name] = path.read_bytes()
    outputs['replay/benchmark-guide.zh-CN.md'] = (design / '基准复现.md').read_bytes()
    outputs['replay/benchmark-guide.en.md'] = (design / 'benchmark-reproduction.en.md').read_bytes()
    exports = {name: contents.decode('utf-8') for name, contents in outputs.items() if not name.startswith('.')}
    site = (design / 'site.html').read_text(encoding='utf-8')
    replacements = {
        '/*__STYLE__*/': (design / 'site.css').read_text(encoding='utf-8'),
        '/*__DATA__*/': json.dumps(exports, ensure_ascii=False).replace('<', '\\u003c'),
        '/*__ZH__*/': json.dumps(json.loads((design / 'zh-CN.json').read_bytes()), ensure_ascii=False).replace('<', '\\u003c'),
        '/*__LOCALE__*/': (design / 'locale.js').read_text(encoding='utf-8'),
        '/*__LAB__*/': (design / 'lab.js').read_text(encoding='utf-8'),
        '/*__LAB_STORY__*/': (design / 'lab-story.js').read_text(encoding='utf-8'),
        '/*__KNOWLEDGE_MAP__*/': (design / 'knowledge-map.js').read_text(encoding='utf-8'),
        '/*__ATLAS__*/': (design / 'atlas.js').read_text(encoding='utf-8'),
    }
    for marker, content in replacements.items():
        if site.count(marker) != 1:
            raise ValueError(f'Expected one template marker {marker}')
        site = site.replace(marker, content)
    outputs['index.html'] = site.encode('utf-8')
    outputs['manifest.json'] = json_text({
        'version': data['meta']['version'],
        'date': data['meta']['date'],
        'sha256': {name: hashlib.sha256(body).hexdigest() for name, body in sorted(outputs.items())},
    }).encode('utf-8')
    return outputs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    options = parser.parse_args()
    docs = ROOT / 'docs'
    outputs = build_outputs()
    if options.check:
        stale = [name for name, content in outputs.items()
                 if not (docs / name).is_file() or (docs / name).read_bytes() != content]
        if stale:
            parser.exit(1, 'Build differs: ' + ', '.join(stale) + '\n')
    else:
        for name, content in outputs.items():
            destination = docs / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(content)
    print(f'{"Verified" if options.check else "Built"} {len(outputs)} offline files.')


if __name__ == '__main__':
    main()
