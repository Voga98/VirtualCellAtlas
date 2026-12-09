"""Exercise the generated site through Chromium, including file:// mode."""

import hashlib
import json
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

DOCS = Path(__file__).resolve().parents[1] / 'docs'
HOME = (DOCS / 'index.html').as_uri()
PROTOCOL = 'Predictive-Evidence-Assessment-Protocol.md'


def run(browser):
    page = browser.new_page(locale='en-US', viewport={'width': 1330, 'height': 960}, accept_downloads=True)
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', lambda route: route.abort() if urlparse(route.request.url).scheme in (
        'http', 'https') else route.continue_())
    page.goto(HOME)
    expect(page.get_by_role('heading', level=1)).to_have_text('Explore the virtual cell landscape')
    page.keyboard.press('Tab')
    expect(page.get_by_role('link', name='Skip to content')).to_be_focused()
    page.keyboard.press('Enter')
    expect(page.locator('main')).to_be_focused()
    expect(page.locator('#nav a')).to_have_text(['Home', 'Database', 'Research map', 'Analysis & evaluation', 'Resources'])
    home_search = page.get_by_role('searchbox', name='Search the atlas')
    home_search.fill('GSE133344')
    home_search.press('Enter')
    expect(page.get_by_role('heading', level=1)).to_have_text('Database')
    expect(page.locator('#results a[href="#datasets/d-norman"]')).to_be_visible()
    page.locator('#catalog-nav a[data-catalog-key="datasets"]').click()
    expect(page.get_by_role('searchbox')).to_have_value('GSE133344')
    expect(page.locator('#results a[href^="#papers/"]')).to_have_count(0)
    page.goto(HOME + '#database?q=10.1038%2Fs41592-023-01969-x')
    expect(page.locator('#results a[href="#papers/p-cellot"]')).to_be_visible()
    expect(page.locator('#results a[href="#models/m-cellot"]')).to_be_visible()
    page.goto(HOME + '#database')
    expect(page.locator('#results .record')).to_have_count(18)
    page.get_by_role('button', name='Next page').click()
    expect(page.locator('#catalog-page')).to_contain_text('Page 2')
    page.reload()
    expect(page.locator('#catalog-page')).to_contain_text('Page 2')
    page.goto(HOME + '#models?depth=workflow')
    catalog = json.loads((DOCS / 'catalog.json').read_bytes())
    workflow_count = sum(m['depth'] == 'workflow' for m in catalog['models'])
    expect(page.get_by_role('status')).to_have_text(f'{workflow_count} results')
    page.goto(HOME + '#models?depth=source_index')
    expect(page.get_by_role('status')).to_have_text(f'{len(catalog["models"]) - workflow_count} results')
    page.get_by_role('link', name='Clear filters').click()
    expect(page.get_by_role('status')).to_have_text(f'{len(catalog["models"])} results')
    search = page.get_by_role('searchbox')
    search.fill('Bunne')
    expect(page.get_by_role('status')).to_have_text('1 result')
    expect(search).to_be_focused()
    page.get_by_role('checkbox', name='Select for comparison CellOT').check()
    search.fill('gears')
    page.get_by_role('checkbox', name='Select for comparison GEARS').check()
    page.get_by_role('link', name='Compare', exact=True).click()
    expect(page.get_by_role('heading', name='CellOT')).to_be_visible()
    expect(page.get_by_role('heading', name='GEARS')).to_be_visible()
    page.reload()
    expect(page.get_by_role('heading', name='GEARS')).to_be_visible()
    page.go_back()
    expect(search).to_have_value('gears')

    page.goto(HOME + '#models/m-cellot')
    page.get_by_role('link', name='CellOT uses control cells from the held-out donor.').click()
    expect(page.get_by_role('heading', level=1)).to_contain_text('held-out donor')
    page.get_by_role('link', name='Learning single-cell perturbation responses using neural optimal transport').click()
    expect(page.get_by_role('link', name='10.1038/s41592-023-01969-x')).to_be_visible()
    page.goto(HOME + '#evaluations/x-biolord-norman-0')
    expect(page.get_by_role('cell', name='0.53')).to_be_visible()
    page.goto(HOME + '#models/m-perturbnet')
    expect(page.get_by_role('link', name='Visit project')).to_have_attribute('href', 'https://github.com/welch-lab/PerturbNet')
    page.get_by_role('link', name='Predict response to a held-out compound').click()
    expect(page.get_by_role('status')).to_contain_text('1 match ·')
    page.get_by_role('link', name='PerturbNet reports mean-profile R² under compound holdouts.').click()
    page.get_by_role('link', name='Held-out compounds in sci-Plex 3').click()
    expect(page.get_by_role('cell', name='0.968')).to_be_visible()
    page.goto(HOME + '#finder/t-new-target')
    expect(page.locator('#finder-results').get_by_role('link', name='scLDM', exact=True)).to_have_count(0)
    page.goto(HOME + '#finder/t-known-pair')
    expect(page.locator('#finder-results').get_by_role('link', name='scLDM', exact=True)).to_be_visible()
    page.goto(HOME + '#evaluations/x-scpram-pbmc')
    expect(page.get_by_text('100 random draws', exact=False)).to_be_visible()
    page.goto(HOME + '#benchmarks/coverage')
    expect(page.get_by_role('region', name='Evaluations by task')).to_be_visible()
    expect(page.get_by_role('link', name='Held-out donor expression under stimulation')).to_be_visible()
    page.get_by_role('link', name='Held-out donor expression under stimulation').click()
    expect(page.get_by_role('region', name='Per-donor paired errors').locator('tbody tr')).to_have_count(8)
    expect(page.get_by_role('cell', name='0.019896')).to_be_visible()
    expect(page.locator('main')).to_contain_text('One donor per fold, using GEO donor codes (8 folds).')
    expect(page.locator('main')).to_contain_text('2,000 genes ranked by mean control expression from training donors in each fold')
    expect(page.locator('main')).to_contain_text('Scoring requires at least 20 treated cells from the held-out donor.')
    expect(page.locator('main')).to_contain_text('Resampling the fixed paired differences across donors')
    with page.expect_download() as split_download:
        page.get_by_role('link', name='Download complete donor split manifest').click()
    split = json.loads(split_download.value.path().read_bytes())
    assert split['training_replayable'] and len(split['folds']) == 8
    with page.expect_download() as guide_download:
        page.get_by_role('link', name='Reproduction guide', exact=True).click()
    guide = guide_download.value.path().read_text(encoding='utf-8')
    assert 'GSE96583_RAW.tar' in guide and 'scripts/kang_benchmark.py' in guide
    assert '--split replay/kang-donor-split.json --check' in guide
    page.goto(HOME + '#map/d-scperturb')
    expect(page.locator('#map-center')).to_contain_text('scPerturb')
    expect(page.locator('#map-nodes [data-map-node="p-scperturb"]')).to_be_visible()

    page.goto(HOME + '#finder/t-fate')
    page.get_by_text('Available inputs', exact=True).click()
    for group in ['Training or reference data', 'Inputs for use']:
        panel = page.get_by_role('group', name=group)
        panel.get_by_role('checkbox', name='Gene expression matrix', exact=True).check()
        panel.get_by_role('checkbox', name='Multiple measured sampling times', exact=True).check()
    expect(page.get_by_role('status')).to_contain_text('3 with inputs and evidence')
    with page.expect_download() as plan:
        page.get_by_role('button', name='Download task plan').click()
    payload = json.loads(plan.value.path().read_bytes())
    assert payload['task']['id'] == 't-fate'
    assert {c['id'] for c in payload['candidates'] if not (c['missing_fit'] or c['missing_use'])} == {
        'm-cellrank', 'm-wot', 'm-moscot'}
    page.reload()
    expect(page.get_by_role('status')).to_contain_text('3 with inputs and evidence')
    page.goto(HOME + '#finder/t-dose?fit=control-rna,perturbed-rna,intervention,covariates&use=intervention,covariates')
    expect(page.get_by_role('status')).to_contain_text('0 with inputs and evidence')
    expect(page.locator('#finder-results')).to_contain_text('Dose or treatment-time labels')

    page.goto(HOME + '#lab')
    expect(page.get_by_role('heading', level=1)).to_have_text('How can identical snapshots lead to opposite forecasts?')
    expect(page.locator('#story-play')).to_have_text('Pause')
    page.wait_for_function("document.getElementById('story-progress').valueAsNumber > 200")
    page.get_by_role('button', name='Pause', exact=True).click()
    expect(page.locator('#story-play')).to_have_text('Play')
    page.get_by_role('slider', name='Animation progress').press('End')
    expect(page.locator('#story-play')).to_have_text('Replay')
    expect(page.locator('#story-values')).to_contain_text('+12')
    expect(page.locator('#lab-story canvas')).to_have_attribute(
        'aria-label', 'The forecast changes from +0.50 to −0.50. Expected cells in range go from 83 to 95 per 100.')
    page.get_by_role('button', name='Replay', exact=True).click()
    expect(page.locator('#story-title')).to_have_text('Same snapshot, opposite flows')

    for slug in ['snapshot', 'selective', 'composition', 'dimension', 'calibration', 'feedback']:
        page.goto(HOME + '#lab/' + slug)
        expect(page.locator('#lab-output')).not_to_be_empty()
    page.goto(HOME + '#lab/selective')
    expect(page.locator('#lab-output')).to_contain_text('Direction unresolved')
    page.get_by_role('checkbox', name='Use lagged cross-covariance').check()
    expect(page.locator('#lab-output')).to_contain_text('Model lagged cross-covariance')
    expect(page.locator('#lab-output')).to_contain_text('Increase')
    page.get_by_role('slider', name='True drift ω').focus()
    page.keyboard.press('ArrowLeft')
    expect(page.get_by_role('slider', name='True drift ω')).to_be_focused()
    page.get_by_role('button', name='Reset controls').click()
    expect(page.locator('#lab-output')).to_contain_text('Direction unresolved')

    page.locator('#nav').get_by_role('link', name='Analysis & evaluation').click()
    expect(page.locator('.analysis-bars li')).to_have_count(3)
    expect(page.locator('.analysis-bars')).to_contain_text('0.019896')
    page.get_by_role('link', name='View evaluation and split manifest').click()
    expect(page.get_by_role('heading', level=1)).to_have_text('Held-out donor expression under stimulation')
    page.locator('#nav').get_by_role('link', name='Resources').click()
    with page.expect_download() as history:
        page.get_by_role('link', name='Download version history').click()
    assert history.value.path().read_bytes() == (DOCS / 'changelog.md').read_bytes()
    for name, file in (('Download citation', 'CITATION.cff'),
                       ('Licenses and source credits', 'licenses.md'),
                       ('Predictive Evidence Assessment Protocol (Markdown)', PROTOCOL)):
        with page.expect_download() as release_file:
            page.get_by_role('link', name=name, exact=True).click()
        assert release_file.value.suggested_filename == file
        assert release_file.value.path().read_bytes() == (DOCS / file).read_bytes()
    with page.expect_download() as download:
        page.get_by_role('link', name='Complete catalog (JSON)', exact=True).click()
    catalog = download.value.path().read_bytes()
    manifest = json.loads((DOCS / 'manifest.json').read_bytes())
    assert hashlib.sha256(catalog).hexdigest() == manifest['sha256']['catalog.json']
    for name, checksum in manifest['sha256'].items():
        assert hashlib.sha256((DOCS / name).read_bytes()).hexdigest() == checksum, name

    capture = os.environ.get('ATLAS_SCREENSHOTS')
    if capture:
        page.goto(HOME)
        page.screenshot(path=Path(capture) / 'atlas-desktop.png')
    page.set_viewport_size({'width': 360, 'height': 800})
    for anchor in ['', '#database', '#analysis', '#release', '#finder', '#map', '#lab/calibration', '#evaluations/x-biolord-norman-2']:
        page.goto(HOME + anchor)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), anchor
    if capture:
        page.goto(HOME)
        page.screenshot(path=Path(capture) / 'atlas-mobile.png')
    page.goto(HOME + '#evidence/missing')
    expect(page.get_by_role('heading', level=1)).to_have_text('Record unavailable')
    assert not errors, errors
    page.close()


def run_bilingual(browser):
    page = browser.new_page(locale='zh-CN', viewport={'width': 1330, 'height': 960}, accept_downloads=True)
    page.set_default_timeout(5000)
    page.route('**/*', lambda route: route.abort() if urlparse(route.request.url).scheme in (
        'http', 'https') else route.continue_())
    language = page.locator('header select')
    page.goto(HOME)
    expect(language).to_have_count(1)
    expect(language).to_have_value('en')
    expect(page.locator('html')).to_have_attribute('lang', 'en')
    expect(page.get_by_role('heading', level=1)).to_have_text('Explore the virtual cell landscape')
    language.select_option('zh-CN')
    page.reload()
    expect(language).to_have_value('zh-CN')
    expect(page.get_by_role('heading', level=1)).to_have_text('探索虚拟细胞研究')
    expect(page.locator('#nav a')).to_have_text(['首页', '数据库', '研究图谱', '分析与评估', '资源与说明'])
    page.get_by_role('searchbox', name='全库搜索').fill('神经最优传输')
    language.select_option('en')
    expect(page.get_by_role('searchbox', name='Search the atlas')).to_have_value('神经最优传输')
    page.get_by_role('searchbox', name='Search the atlas').press('Enter')
    expect(page.locator('#results a[href="#models/m-cellot"]')).to_be_visible()
    page.goto(HOME)
    language.select_option('zh-CN')
    expect(page.locator('html')).to_have_attribute('lang', 'zh-CN')
    capture = os.environ.get('ATLAS_SCREENSHOTS')
    if capture:
        page.screenshot(path=Path(capture) / 'atlas-zh-desktop.png')
    page.goto(HOME + '#models?depth=workflow')
    page.get_by_role('searchbox').fill('神经最优传输')
    page.locator('#filter').select_option('Neural optimal transport')
    expect(page.get_by_role('status')).to_have_text('1 条结果')
    expect(page.get_by_role('link', name='CellOT', exact=True)).to_be_visible()
    page.locator('[data-compare="m-cellot"]').check()
    language.focus()
    language.select_option('en')
    expect(language).to_be_focused()
    expect(page.get_by_role('heading', level=1)).to_have_text('Methods')
    expect(page.get_by_role('searchbox')).to_have_value('神经最优传输')
    expect(page.locator('#filter')).to_have_value('Neural optimal transport')
    expect(page.locator('#depth')).to_be_checked()
    expect(page.locator('[data-compare="m-cellot"]')).to_be_checked()
    expect(page.get_by_role('status')).to_have_text('1 result · 1 selected')
    page.get_by_role('searchbox').fill('CellOT')
    page.get_by_role('link', name='CellOT', exact=True).click()
    page.go_back()
    expect(page.get_by_role('searchbox')).to_have_value('CellOT')
    page.go_forward()
    expect(page.get_by_role('heading', name='CellOT')).to_be_visible()
    page.reload()
    expect(language).to_have_value('en')
    expect(page.locator('html')).to_have_attribute('lang', 'en')

    page.goto(HOME + '#finder/t-fate?fit=rna,timecourse&use=rna,timecourse')
    page.get_by_text('Available inputs', exact=True).click()
    language.select_option('zh-CN')
    expect(page.locator('#finder-inputs')).to_have_js_property('open', True)
    expect(page.locator('#task')).to_have_value('t-fate')
    expect(page.locator('input[data-stage]:checked')).to_have_count(4)
    expect(page.get_by_role('status')).to_contain_text('3 项具备所需输入和证据')
    page.goto(HOME + '#lab/selective?useLag=1&t=0.75')
    page.get_by_text('公式与条件', exact=True).click()
    expect(page.locator('.formula')).to_contain_text('Σ = I 时')
    expect(page.locator('#lab-output')).to_contain_text('增大')
    language.select_option('en')
    expect(page.locator('main details')).to_have_js_property('open', True)
    expect(page.locator('#knob-t')).to_have_value('0.75')
    expect(page.get_by_role('checkbox', name='Use lagged cross-covariance')).to_be_checked()
    language.select_option('zh-CN')
    expect(page.locator('#lab-output')).to_contain_text('模型的滞后互协方差')

    page.goto(HOME + '#evaluations/x-atlas-kang-lodo')
    expect(page.get_by_role('heading', name='图谱原创基准')).to_be_visible()
    expect(page.get_by_role('cell', name='0.019896')).to_be_visible()
    expect(page.locator('main')).to_contain_text('共 8 折，每折留出一位供者')
    expect(page.locator('main')).to_contain_text('留出供者有至少 20 个处理细胞时评分')
    expect(page.locator('main')).to_contain_text('对已计算的逐供者配对差值重抽样')
    with page.expect_download() as guide_download:
        page.get_by_role('link', name='基准复现指南', exact=True).click()
    guide = guide_download.value.path().read_text(encoding='utf-8')
    assert '解压图谱发行包' in guide and 'GSE96583_RAW.tar' in guide
    page.goto(HOME + '#evaluations/x-perturbnet-sciplex')
    expect(page.get_by_role('heading', name='原文报告')).to_be_visible()
    expect(page.get_by_role('cell', name='0.968')).to_be_visible()
    if capture:
        page.screenshot(path=Path(capture) / 'atlas-zh-evaluation.png', full_page=True)
    page.goto(HOME + '#release')
    with page.expect_download() as download:
        page.get_by_role('link', name='划分清单规范（JSON）').click()
    assert download.value.path().read_bytes() == (DOCS / 'split.schema.json').read_bytes()
    with page.expect_download() as protocol:
        page.get_by_role('link', name='预测证据评价表（Markdown）', exact=True).click()
    assert protocol.value.suggested_filename == PROTOCOL
    assert protocol.value.path().read_bytes() == (DOCS / PROTOCOL).read_bytes()

    page.set_viewport_size({'width': 360, 'height': 800})
    for anchor in ['', '#database', '#analysis', '#models', '#datasets', '#finder', '#map', '#lab/calibration', '#evaluations/x-atlas-kang-lodo', '#release']:
        page.goto(HOME + anchor)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), anchor
    if capture:
        page.goto(HOME)
        page.screenshot(path=Path(capture) / 'atlas-zh-mobile.png')
    page.close()


def run_story(browser):
    page = browser.new_page(locale='zh-CN', reduced_motion='reduce', viewport={'width': 360, 'height': 800})
    page.set_default_timeout(5000)
    page.route('**/*', lambda route: route.abort() if urlparse(route.request.url).scheme in (
        'http', 'https') else route.continue_())
    page.goto(HOME + '#lab')
    page.locator('#language').select_option('zh-CN')
    expect(page.locator('#story-play')).to_have_text('播放')
    expect(page.locator('#story-progress')).to_have_value('0')
    for name, values in [
        ('扰动与预测', ['−0.50', '+0.50', '+1.00']),
        ('细胞组成', ['−0.50', '+0.70', '+0.20']),
        ('补充测量', ['0.80', '−0.32 / +0.32']),
        ('预测区间', ['−0.50', '3.92', '+12']),
    ]:
        page.get_by_role('button', name=name, exact=True).click()
        for value in values:
            expect(page.locator('#story-values')).to_contain_text(value)
        assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    position = page.locator('#story-progress').input_value()
    page.get_by_label('界面语言').select_option('en')
    expect(page.locator('#story-progress')).to_have_value(position)
    expect(page.locator('#story-title')).to_have_text('The forecast changes from an increase to a decrease')
    page.get_by_text('Model and parameters', exact=True).click()
    page.get_by_role('link', name='Explore formulas and adjust parameters').click()
    expect(page.locator('#lab-output')).not_to_be_empty()
    page.get_by_role('link', name='Back to the animation').click()
    expect(page.locator('#story-play')).to_have_text('Play')
    page.close()


def run_map(browser):
    page = browser.new_page(locale='zh-CN', viewport={'width': 1330, 'height': 960})
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('https://**/*', lambda route: route.abort())
    page.goto(HOME + '#map')
    page.locator('#language').select_option('zh-CN')
    center = page.locator('#map-center')
    search = page.get_by_role('searchbox', name='查找条目')
    board = page.locator('#map-nodes')
    expect(center).to_have_attribute('data-map-node', 'm-cellot')
    expect(board.locator('[data-map-target]')).to_have_count(5)
    assert page.locator('.map-plane canvas').evaluate('canvas => canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 3 && value > 0)')
    page.locator('.map-chip[data-map-kind="tasks"]').click()
    expect(board.locator('[data-map-target]')).to_have_count(2)
    expect(board.locator('[data-map-target="p-cellot"]')).to_have_count(0)
    page.locator('#language').select_option('en')
    expect(page.locator('.map-chip[data-map-kind="tasks"]')).to_have_attribute('aria-pressed', 'true')
    expect(board.locator('[data-map-target]')).to_have_count(2)
    page.locator('#language').select_option('zh-CN')
    board.locator('[data-map-target="t-transfer"]').click()
    expect(center).to_have_attribute('data-map-node', 't-transfer')
    expect(center).to_be_focused()
    expect(board.locator('[data-map-target]')).to_have_count(8)
    page.get_by_role('button', name='下一页关联').click()
    expect(page.locator('#map-page-count')).to_contain_text('9–16')
    page.reload()
    expect(page.locator('#map-page-count')).to_contain_text('9–16')
    page.get_by_text('查看全部 18 条关联', exact=True).click()
    expect(page.locator('.map-related [data-map-target="e-scpram-evaluation"]')).to_be_visible()
    page.get_by_role('button', name='放大', exact=True).click()
    assert page.locator('.map-viewport').evaluate('node => node.scrollWidth > node.clientWidth')
    page.get_by_role('button', name='适应窗口', exact=True).click()
    page.go_back()
    expect(center).to_have_attribute('data-map-node', 'm-cellot')

    search.fill('神经最优传输')
    expect(page.locator('#map-choices [data-map-target="m-cellot"]')).to_be_visible()
    page.get_by_label('条目类型').select_option('datasets')
    search.fill('GSE133344')
    expect(page.locator('#map-choices [data-map-target="d-norman"]')).to_be_visible()
    search.press('Enter')
    expect(center).to_have_attribute('data-map-node', 'd-norman')
    expect(center).to_have_attribute('href', '#datasets/d-norman')
    page.locator('#language').select_option('en')
    expect(page.get_by_role('searchbox', name='Find a record')).to_have_value('GSE133344')
    expect(page.get_by_label('Record type')).to_have_value('datasets')
    page.set_viewport_size({'width': 360, 'height': 800})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.get_by_label('Record type').select_option('papers')
    page.get_by_role('searchbox', name='Find a record').fill('10.1038/s41592-023-01969-x')
    page.get_by_role('searchbox', name='Find a record').press('ArrowDown')
    paper = page.locator('#map-choices [data-map-target="p-cellot"]')
    expect(paper).to_be_focused()
    paper.press('Enter')
    expect(center).to_have_attribute('href', '#papers/p-cellot')
    center.click()
    expect(page.get_by_role('heading', name='Learning single-cell perturbation responses using neural optimal transport')).to_be_visible()
    assert not errors, errors
    page.close()


def run_networks(browser):
    page = browser.new_page(locale='zh-CN', viewport={'width': 1330, 'height': 960})
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('https://**/*', lambda route: route.abort())
    page.goto(HOME + '#map/m-cellot')
    page.locator('#language').select_option('zh-CN')
    page.get_by_role('link', name='分类网络', exact=True).click()
    expect(page.locator('.map-network-context')).to_contain_text('当前关联组 15 条')
    expect(page.locator('#map-page-count')).to_contain_text('1–6')
    page.get_by_role('button', name='下一页关联').click()
    expect(page.locator('#map-page-count')).to_contain_text('7–12')
    page.get_by_role('button', name='上一页关联').click()
    page.locator('#map-nodes [data-map-path="m-scpram"]').click()
    expect(page.locator('#map-path-title')).to_have_text('关联路径')
    nodes = page.locator('#map-nodes [data-map-node]')
    assert nodes.evaluate_all('nodes => nodes.map(node => node.dataset.mapNode)') == [
        'm-cellot', 't-transfer', 'm-scpram',
    ]
    expect(page.locator('.map-path')).to_contain_text('关联任务')
    page.locator('#language').select_option('en')
    expect(page.locator('#map-path-title')).to_have_text('Connection path')
    expect(page.locator('.map-path')).to_contain_text('scPRAM')
    page.get_by_role('link', name='Back to network').click()
    search = page.get_by_role('searchbox', name='Find a record')
    search.fill('GSE96583')
    page.locator('#map-choices [data-map-path="d-kang"]').click()
    expect(page.locator('.map-path')).to_contain_text('Kang PBMC')
    expect(page.locator('#map-nodes [data-map-node="d-kang"]')).to_be_visible()
    page.get_by_role('link', name='Start from this result').click()
    expect(page.locator('.map-network-kinds [data-map-network="datasets"]')).to_have_attribute('aria-current', 'true')

    for kind, start in [
        ('models', 'm-cellot'), ('tasks', 't-transfer'), ('datasets', 'd-kang'),
        ('benchmarks', 'b-atlas-kang'), ('evaluations', 'x-atlas-kang-lodo'),
        ('evidence', 'e-cellot-patient'), ('papers', 'p-cellot'),
    ]:
        button = page.locator('.map-network-kinds').locator(f'[data-map-network="{kind}"]')
        button.click()
        expect(button).to_have_attribute('aria-current', 'true')
        expect(page.locator('#map-center')).to_have_attribute('data-map-node', start)
        assert nodes.count() > 2, kind

    page.set_viewport_size({'width': 360, 'height': 810})
    page.goto(HOME + '#map/m-cellot?network=models&to=m-cellrank')
    expect(page.locator('.map-path')).to_contain_text('No recorded path connects CellOT and CellRank 2.')
    expect(page.locator('#map-nodes [data-map-node="m-cellrank"]')).to_have_count(0)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.get_by_role('link', name='Start from this result').click()
    expect(page.locator('#map-center')).to_have_attribute('data-map-node', 'm-cellrank')
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch()
        run(chromium)
        run_bilingual(chromium)
        run_story(chromium)
        run_map(chromium)
        run_networks(chromium)
        chromium.close()
    print('Chromium passed both offline locales, animation, downloads, seven networks, connection paths and 360 px layout.')
