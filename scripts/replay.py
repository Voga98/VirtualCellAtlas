"""Recalculate paired biolord/GEARS differences from the published points."""

import argparse
import json
from decimal import Decimal

from build import ROOT, CATALOG, json_text

OUTPUT = ROOT / 'replay/biolord-score-replay.json'


def replay():
    catalog = json.loads(CATALOG.read_bytes(), parse_float=Decimal)
    contexts = [row for row in catalog['evaluations'] if row['benchmark_id'] == 'b-biolord']
    expected = {'x-biolord-adamson', 'x-biolord-norman-0', 'x-biolord-norman-1', 'x-biolord-norman-2'}
    if {row['id'] for row in contexts} != expected or len(contexts) != 4:
        raise ValueError('Expected the four comparison contexts from the source article')
    results = []
    for row in contexts:
        scores = {score['model_id']: score['value'] for score in row['scores']}
        if set(scores) != {'m-biolord', 'm-gears'}:
            raise ValueError(f"Expected two estimates for {row['id']}")
        difference = scores['m-gears'] - scores['m-biolord']
        results.append({
            'evaluation_id': row['id'], 'dataset_id': row['dataset_id'], 'holdout': row['name'],
            'metric': row['metric']['name'],
            'biolord': float(scores['m-biolord']), 'gears': float(scores['m-gears']),
            'difference_gears_minus_biolord': float(difference),
        })
    return {
        'analysis': 'Re-tabulation of published point estimates',
        'source_url': 'https://doi.org/10.1038/s41587-023-02079-x',
        'source_locator': 'Results on genetic perturbation prediction; Supplementary Note 3',
        'catalog_version': catalog['meta']['version'],
        'calculation': 'GEARS minus biolord separately in each reported stratum',
        'input_resolution': 'Two-decimal point estimates in the article text',
        'paired_strata': results,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    options = parser.parse_args()
    contents = json_text(replay()).encode('utf-8')
    if options.check:
        if OUTPUT.read_bytes() != contents:
            parser.exit(1, 'Re-tabulation output differs\n')
    else:
        OUTPUT.parent.mkdir(exist_ok=True)
        OUTPUT.write_bytes(contents)
    print('biolord figure re-tabulation checked in four contexts.')


if __name__ == '__main__':
    main()
