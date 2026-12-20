"""Small App Store Connect API helper for the GitHub workflow.
Runs in .github/workflows/ios.yml. Needs env ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8. Usage:
  python asc.py setup   -> registers the bundle ID if missing, prints has_app=true/false to $GITHUB_OUTPUT
"""
import json, os, sys, time, urllib.request, urllib.error
import jwt  # PyJWT

BUNDLE = os.environ.get('BUNDLE_ID', 'com.apphub12.sledradar')
NAME = os.environ.get('APP_NAME', '12 SledRadar')
API = 'https://api.appstoreconnect.apple.com/v1'

def token():
    now = int(time.time())
    return jwt.encode({'iss': os.environ['ASC_ISSUER_ID'], 'iat': now, 'exp': now + 1100, 'aud': 'appstoreconnect-v1'},
                      os.environ['ASC_KEY_P8'], algorithm='ES256', headers={'kid': os.environ['ASC_KEY_ID'], 'typ': 'JWT'})

def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body else None,
                                 headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        try:
            LAST_ERR.clear(); LAST_ERR.update(json.loads(body))
        except Exception:
            pass
        print('API error', e.code, body[:800]); raise
LAST_ERR = {}

def out(k, v):
    print(f'{k}={v}')
    if os.environ.get('GITHUB_OUTPUT'):
        open(os.environ['GITHUB_OUTPUT'], 'a').write(f'{k}={v}\n')

def setup():
    b = call('GET', f'/bundleIds?filter[identifier]={BUNDLE}&limit=5')
    if not [x for x in b.get('data', []) if x['attributes']['identifier'] == BUNDLE]:
        call('POST', '/bundleIds', {'data': {'type': 'bundleIds', 'attributes': {'identifier': BUNDLE, 'name': NAME.replace(' ', ''), 'platform': 'IOS'}}})
        print('Registered bundle ID', BUNDLE)
    else:
        print('Bundle ID exists', BUNDLE)
    wid = BUNDLE + '.SledWidget'  # home-screen widget extension (1.3)
    if not [x for x in call('GET', f'/bundleIds?filter[identifier]={wid}&limit=5').get('data', []) if x['attributes']['identifier'] == wid]:
        call('POST', '/bundleIds', {'data': {'type': 'bundleIds', 'attributes': {'identifier': wid, 'name': 'SledRadarWidget', 'platform': 'IOS'}}})
        print('Registered bundle ID', wid)
    # App Groups capability on the app and the widget (they share the app's language and last spot).
    for ident in (BUNDLE, wid):
        try:
            bid = [x for x in call('GET', f'/bundleIds?filter[identifier]={ident}&limit=5').get('data', []) if x['attributes']['identifier'] == ident][0]['id']
            caps = [c['attributes'].get('capabilityType') for c in call('GET', f'/bundleIds/{bid}/bundleIdCapabilities').get('data', [])]
            if 'APP_GROUPS' not in caps:
                call('POST', '/bundleIdCapabilities', {'data': {'type': 'bundleIdCapabilities', 'attributes': {'capabilityType': 'APP_GROUPS'},
                     'relationships': {'bundleId': {'data': {'type': 'bundleIds', 'id': bid}}}}})
                print('Enabled App Groups on', ident)
            else:
                print('App Groups already on', ident)
        except Exception as e:
            print('::warning::App Groups capability:', e, LAST_ERR)
    a = call('GET', f'/apps?filter[bundleId]={BUNDLE}')
    has = bool(a.get('data'))
    out('has_app', 'true' if has else 'false')
    if has:
        out('app_id', a['data'][0]['id'])
    else:
        print(f'::warning::No App Store Connect app record for {BUNDLE} yet. Create it: Apps -> + -> New App.')


import hashlib, glob

def step(name, fn):
    try:
        fn(); print('OK  ', name)
    except Exception as e:
        print('FAIL', name, '-', e); FAILS.append(name)
FAILS = []

def listing(ver=None):
    here = os.path.dirname(os.path.abspath(__file__))
    L = json.load(open(os.path.join(here, '..', 'store', 'listing.json'), encoding='utf-8'))
    app = call('GET', f'/apps?filter[bundleId]={BUNDLE}')['data'][0]; app_id = app['id']
    infos = call('GET', f'/apps/{app_id}/appInfos')['data']; info = ([i for i in infos if (i['attributes'].get('state') or i['attributes'].get('appStoreState')) not in ('READY_FOR_DISTRIBUTION', 'READY_FOR_SALE')] or infos)[0]; info_id = info['id']; print('  appInfos', [(i['id'][:8], i['attributes'].get('state') or i['attributes'].get('appStoreState')) for i in infos])
    ver = ver or call('GET', f'/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=5')['data'][0]; ver_id = ver['id']
    print('app', app_id, 'info', info_id, 'version', ver_id, ver['attributes'].get('versionString'), ver['attributes'].get('appStoreState'))

    def info_loc():
        locs = call('GET', f'/appInfos/{info_id}/appInfoLocalizations')['data']
        loc = [x for x in locs if x['attributes']['locale'] == L['locale']][0]
        call('PATCH', f'/appInfoLocalizations/{loc["id"]}', {'data': {'type': 'appInfoLocalizations', 'id': loc['id'], 'attributes': {
            'name': L['name'], 'subtitle': L['subtitle'], 'privacyPolicyUrl': L['privacyPolicyUrl']}}})
    step('name/subtitle/privacy URL', info_loc)

    step('categories', lambda: call('PATCH', f'/appInfos/{info_id}', {'data': {'type': 'appInfos', 'id': info_id, 'relationships': {
        'primaryCategory': {'data': {'type': 'appCategories', 'id': L['primaryCategory']}},
        'secondaryCategory': {'data': {'type': 'appCategories', 'id': L['secondaryCategory']}}}}}))

    step('content rights', lambda: call('PATCH', f'/apps/{app_id}', {'data': {'type': 'apps', 'id': app_id, 'attributes': {
        'contentRightsDeclaration': 'USES_THIRD_PARTY_CONTENT'}}}))

    step('copyright + manual release', lambda: call('PATCH', f'/appStoreVersions/{ver_id}', {'data': {'type': 'appStoreVersions', 'id': ver_id, 'attributes': {
        'copyright': L['copyright'], 'releaseType': 'MANUAL'}}}))

    vloc = {}
    def ver_loc():
        locs = call('GET', f'/appStoreVersions/{ver_id}/appStoreVersionLocalizations')['data']
        loc = [x for x in locs if x['attributes']['locale'] == L['locale']][0]; vloc['id'] = loc['id']
        call('PATCH', f'/appStoreVersionLocalizations/{loc["id"]}', {'data': {'type': 'appStoreVersionLocalizations', 'id': loc['id'], 'attributes': {
            'description': L['description'], 'keywords': L['keywords'], 'promotionalText': L['promotionalText'],
            'supportUrl': L['supportUrl'], 'marketingUrl': L['marketingUrl']}}})
    step('description/keywords/URLs', ver_loc)

    def shots():
        sets = call('GET', f'/appStoreVersionLocalizations/{vloc["id"]}/appScreenshotSets')['data']
        st = [x for x in sets if x['attributes']['screenshotDisplayType'] == 'APP_IPHONE_67']
        if st:
            sid = st[0]['id']
            for old in call('GET', f'/appScreenshotSets/{sid}/appScreenshots')['data']:
                call('DELETE', f'/appScreenshots/{old["id"]}')
        else:
            sid = call('POST', '/appScreenshotSets', {'data': {'type': 'appScreenshotSets', 'attributes': {'screenshotDisplayType': 'APP_IPHONE_67'},
                'relationships': {'appStoreVersionLocalization': {'data': {'type': 'appStoreVersionLocalizations', 'id': vloc['id']}}}}})['data']['id']
        for f in sorted(glob.glob(os.path.join(here, '..', 'store', 'upload', '*.png'))):
            b = open(f, 'rb').read()
            r = call('POST', '/appScreenshots', {'data': {'type': 'appScreenshots', 'attributes': {'fileName': os.path.basename(f), 'fileSize': len(b)},
                'relationships': {'appScreenshotSet': {'data': {'type': 'appScreenshotSets', 'id': sid}}}}})['data']
            for op in r['attributes']['uploadOperations']:
                part = b[op['offset']:op['offset'] + op['length']]
                req = urllib.request.Request(op['url'], data=part, method=op['method'], headers={h['name']: h['value'] for h in op['requestHeaders']})
                urllib.request.urlopen(req).read()
            call('PATCH', f'/appScreenshots/{r["id"]}', {'data': {'type': 'appScreenshots', 'id': r['id'], 'attributes': {
                'uploaded': True, 'sourceFileChecksum': hashlib.md5(b).hexdigest()}}})
            print('  uploaded', os.path.basename(f))
    step('screenshots', shots)

    def age():
        d = call('GET', f'/appInfos/{info_id}/ageRatingDeclaration')['data']
        attrs = {}
        for k, v in d['attributes'].items():
            if isinstance(v, bool): attrs[k] = False
            elif isinstance(v, str) and k not in ('kidsAgeBand', 'ageRatingOverride', 'ageRatingOverrideV2', 'koreaAgeRatingOverride', 'developerAgeRatingInfoUrl'): attrs[k] = 'NONE'
            elif v is None and k not in ('kidsAgeBand', 'ageRatingOverride', 'ageRatingOverrideV2', 'koreaAgeRatingOverride', 'developerAgeRatingInfoUrl'):
                attrs[k] = None
        print('  age fields:', sorted(d['attributes'].keys()))
        # fill unknown (None) fields: booleans false, frequency fields NONE
        for k, v in list(attrs.items()):
            if v is None:
                attrs[k] = False if k.startswith(('is', 'has', 'unrestricted', 'gambling', 'lootBox', 'advertising', 'ageAssurance', 'messaging', 'parental', 'userGenerated', 'healthOrWellness')) else 'NONE'
        for k0 in ('gracRatingClassificationNumber',): attrs.pop(k0, None)
        for _ in range(6):
            try:
                call('PATCH', f'/ageRatingDeclarations/{d["id"]}', {'data': {'type': 'ageRatingDeclarations', 'id': d['id'], 'attributes': attrs}}); return
            except urllib.error.HTTPError as e:
                errs = LAST_ERR.get('errors', [])
                if not errs: raise
                for er in errs:
                    k = er.get('source', {}).get('pointer', '').split('/')[-1]
                    det = er.get('detail', '')
                    import re as _re
                    m = _re.search(r"attribute '([A-Za-z]+)'", det)
                    if not k and m: k = m.group(1)
                    if 'cannot be set' in det: attrs.pop(k, None); continue
                    if 'Expected one of' in det: attrs[k] = 'NONE'; continue
                    if 'Expected a BOOLEAN' in det: attrs[k] = False
                    elif 'Expected a STRING' in det or 'Expected a string' in det: attrs[k] = 'NONE'
                    elif k in attrs and 'not allowed' in det.lower(): attrs.pop(k)
                    else: print('  unhandled', k, det)
        raise Exception('age rating still failing')
    step('age rating', age)

    def price():
        pts = call('GET', f'/apps/{app_id}/appPricePoints?filter[territory]=USA&limit=200')['data']
        free = [p for p in pts if float(p['attributes']['customerPrice']) == 0][0]
        call('POST', '/appPriceSchedules', {'data': {'type': 'appPriceSchedules', 'relationships': {
            'app': {'data': {'type': 'apps', 'id': app_id}},
            'baseTerritory': {'data': {'type': 'territories', 'id': 'USA'}},
            'manualPrices': {'data': [{'type': 'appPrices', 'id': '${p1}'}]}}},
            'included': [{'type': 'appPrices', 'id': '${p1}', 'attributes': {'startDate': None},
                          'relationships': {'appPricePoint': {'data': {'type': 'appPricePoints', 'id': free['id']}}}}]})
    step('price: free', price)

    def availability():
        terr = []; url = '/territories?limit=200'
        terr = [t['id'] for t in call('GET', url)['data']]
        terr = [t for t in terr if t != 'CHN']
        inc = [{'type': 'territoryAvailabilities', 'id': f'${{t{i}}}', 'attributes': {'available': True}, 'relationships': {'territory': {'data': {'type': 'territories', 'id': t}}}} for i, t in enumerate(terr)]
        req = urllib.request.Request('https://api.appstoreconnect.apple.com/v2/appAvailabilities', method='POST', data=json.dumps({'data': {'type': 'appAvailabilities',
            'attributes': {'availableInNewTerritories': True}, 'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}},
            'territoryAvailabilities': {'data': [{'type': 'territoryAvailabilities', 'id': x['id']} for x in inc]}}}, 'included': inc}).encode(),
            headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'})
        try:
            urllib.request.urlopen(req).read()
        except urllib.error.HTTPError as e:
            body = e.read().decode()[:600]
            if e.code == 409 and 'already' in body.lower():
                drop_china(app_id); return
            raise Exception(f'{e.code} {body}')
        print('  territories:', len(terr))
    step('availability: all countries', availability)

    def review():
        ex = call('GET', f'/appStoreVersions/{ver_id}/appStoreReviewDetail') if True else None
        attrs = {'contactFirstName': L['contactFirstName'], 'contactLastName': L['contactLastName'], 'demoAccountRequired': False, 'notes': L['reviewNotes']}
        if ex.get('data'):
            call('PATCH', f'/appStoreReviewDetails/{ex["data"]["id"]}', {'data': {'type': 'appStoreReviewDetails', 'id': ex['data']['id'], 'attributes': attrs}})
        else:
            call('POST', '/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': attrs,
                'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': ver_id}}}}})
    step('review notes', review)

    def builds():
        b = call('GET', f'/builds?filter[app]={app_id}&sort=-uploadedDate&limit=3')['data']
        for x in b: print('  build', x['attributes'].get('version'), x['attributes'].get('processingState'))
        ok = [x for x in b if x['attributes'].get('processingState') == 'VALID']
        if ok:
            call('PATCH', f'/appStoreVersions/{ver_id}/relationships/build', {'data': {'type': 'builds', 'id': ok[0]['id']}})
            print('  attached build', ok[0]['attributes'].get('version'), 'to version 1.0')
    step('builds', builds)
    print('FAILED STEPS:', FAILS or 'none')

def testflight():
    """Internal TestFlight group with the account holder, so the owner can install the build on his iPhone."""
    app_id = call('GET', f'/apps?filter[bundleId]={BUNDLE}')['data'][0]['id']
    users = call('GET', '/users?limit=50')['data']
    for u in users: print('  user roles', u['attributes'].get('roles'))
    holder = [u for u in users if 'ACCOUNT_HOLDER' in (u['attributes'].get('roles') or [])] or users
    u = holder[0]['attributes']
    groups = call('GET', f'/apps/{app_id}/betaGroups')['data']
    g = [x for x in groups if x['attributes'].get('isInternalGroup')]
    if g:
        gid = g[0]['id']
    else:
        gid = call('POST', '/betaGroups', {'data': {'type': 'betaGroups', 'attributes': {'name': 'Owner', 'isInternalGroup': True, 'hasAccessToAllBuilds': True},
              'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']['id']
        print('  created internal group')
    have = call('GET', f'/betaGroups/{gid}/betaTesters')['data']
    if have:
        print('  testers already in group:', len(have)); return
    call('POST', '/betaTesters', {'data': {'type': 'betaTesters', 'attributes': {'email': u['username'], 'firstName': u.get('firstName') or '', 'lastName': u.get('lastName') or ''},
          'relationships': {'betaGroups': {'data': [{'type': 'betaGroups', 'id': gid}]}}}})
    print('  added owner as internal tester; TestFlight invite e-mail is on its way')

def attach_video():
    """Uploads ios-app/store/review/*.mp4|mov as App Review attachments (replacing old ones)."""
    here = os.path.dirname(os.path.abspath(__file__))
    app_id = call('GET', f'/apps?filter[bundleId]={BUNDLE}')['data'][0]['id']
    ver_id = call('GET', f'/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=5')['data'][0]['id']
    det = call('GET', f'/appStoreVersions/{ver_id}/appStoreReviewDetail')['data']['id']
    for old in call('GET', f'/appStoreReviewDetails/{det}/appStoreReviewAttachments')['data']:
        call('DELETE', f'/appStoreReviewAttachments/{old["id"]}'); print('  removed old', old['attributes'].get('fileName'))
    files = sorted(glob.glob(os.path.join(here, '..', 'store', 'review-video', '*.mp4')) + glob.glob(os.path.join(here, '..', 'store', 'review-video', '*.mov')))
    for f in files:
        b = open(f, 'rb').read()
        r = call('POST', '/appStoreReviewAttachments', {'data': {'type': 'appStoreReviewAttachments', 'attributes': {'fileName': os.path.basename(f), 'fileSize': len(b)},
            'relationships': {'appStoreReviewDetail': {'data': {'type': 'appStoreReviewDetails', 'id': det}}}}})['data']
        for op in r['attributes']['uploadOperations']:
            req = urllib.request.Request(op['url'], data=b[op['offset']:op['offset'] + op['length']], method=op['method'], headers={h['name']: h['value'] for h in op['requestHeaders']})
            urllib.request.urlopen(req).read()
        call('PATCH', f'/appStoreReviewAttachments/{r["id"]}', {'data': {'type': 'appStoreReviewAttachments', 'id': r['id'], 'attributes': {
            'uploaded': True, 'sourceFileChecksum': hashlib.md5(b).hexdigest()}}})
        print('  attached', os.path.basename(f), len(b), 'bytes')
    if not files: print('  no video file found')

def drop_china(app_id):
    """China mainland needs an ICP filing and extra Apple declarations; this app is not offered there."""
    av = call('GET', f'/apps/{app_id}/appAvailabilityV2')['data']['id']
    url = f'https://api.appstoreconnect.apple.com/v2/appAvailabilities/{av}/territoryAvailabilities?limit=200&include=territory'
    while url:
        req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + token()})
        d = json.loads(urllib.request.urlopen(req).read())
        for t in d['data']:
            terr = (t.get('relationships', {}).get('territory', {}).get('data') or {}).get('id')
            if terr == 'CHN':
                print('  CHN available:', t['attributes'].get('available'))
                if t['attributes'].get('available'):
                    call('PATCH', f'/territoryAvailabilities/{t["id"]}', {'data': {'type': 'territoryAvailabilities', 'id': t['id'], 'attributes': {'available': False}}})
                    print('  CHN turned off')
                return
        url = d.get('links', {}).get('next')
    print('  CHN not found in availability list')

def submit(ver=None):
    """Sends the prepared version for App Review (only after the owner's explicit yes)."""
    app_id = call('GET', f'/apps?filter[bundleId]={BUNDLE}')['data'][0]['id']
    ver = ver or call('GET', f'/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=5')['data'][0]; ver_id = ver['id']
    print('version', ver['attributes'].get('versionString'), ver['attributes'].get('appStoreState'))
    drop_china(app_id)
    b = call('GET', f'/appStoreVersions/{ver_id}/build')
    print('attached build:', (b.get('data') or {}).get('attributes', {}).get('version'))
    if not b.get('data'):
        raise SystemExit('No build attached')
    subs = call('GET', f'/reviewSubmissions?filter[app]={app_id}&filter[platform]=IOS&limit=10')['data']
    for x in subs: print('  existing submission', x['id'], x['attributes'].get('state'))
    open_s = [x for x in subs if x['attributes'].get('state') in ('READY_FOR_REVIEW', 'UNRESOLVED_ISSUES')]
    if open_s:
        sid = open_s[0]['id']
    else:
        sid = call('POST', '/reviewSubmissions', {'data': {'type': 'reviewSubmissions', 'attributes': {'platform': 'IOS'},
              'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']['id']
    items = call('GET', f'/reviewSubmissions/{sid}/items')['data']
    for it in items:
        print('  item', it['id'], it['attributes'].get('state'))
        if it['attributes'].get('state') == 'REJECTED':
            try:
                call('PATCH', f'/reviewSubmissionItems/{it["id"]}', {'data': {'type': 'reviewSubmissionItems', 'id': it['id'], 'attributes': {'resolved': True}}})
                print('  item marked resolved')
            except Exception:
                print('  resolve failed; cancelling old submission and starting a new one')
                call('PATCH', f'/reviewSubmissions/{sid}', {'data': {'type': 'reviewSubmissions', 'id': sid, 'attributes': {'canceled': True}}})
                time.sleep(20)
                sid = call('POST', '/reviewSubmissions', {'data': {'type': 'reviewSubmissions', 'attributes': {'platform': 'IOS'},
                      'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']['id']
                items = []
                break
    if not items:
        call('POST', '/reviewSubmissionItems', {'data': {'type': 'reviewSubmissionItems',
              'relationships': {'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': sid}},
                                'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': ver_id}}}}})
    r = call('PATCH', f'/reviewSubmissions/{sid}', {'data': {'type': 'reviewSubmissions', 'id': sid, 'attributes': {'submitted': True}}})
    print('SUBMITTED state:', r['data']['attributes'].get('state'))


def sync_locales(app_id, ver_id, L):
    """Localized App Store listings (listing.json "localizations"): creates or updates each language on the
    editable appInfo (name/subtitle/privacy URL) and on the version (description/keywords/promo/whatsNew/URLs)."""
    locs_cfg = L.get('localizations') or {}
    if not locs_cfg: return
    infos = call('GET', f'/apps/{app_id}/appInfos')['data']
    info = ([i for i in infos if (i['attributes'].get('state') or i['attributes'].get('appStoreState')) not in ('READY_FOR_DISTRIBUTION', 'READY_FOR_SALE')] or infos)[0]
    have_i = {x['attributes']['locale']: x['id'] for x in call('GET', f'/appInfos/{info["id"]}/appInfoLocalizations?limit=200')['data']}
    print('  appInfo', info['id'], info['attributes'].get('state') or info['attributes'].get('appStoreState'), 'locales', sorted(have_i))
    have_v = {x['attributes']['locale']: x['id'] for x in call('GET', f'/appStoreVersions/{ver_id}/appStoreVersionLocalizations?limit=200')['data']}
    print('  version locales', sorted(have_v))
    for loc, c in locs_cfg.items():
        ia = {'name': L['name'], 'subtitle': c['subtitle'], 'privacyPolicyUrl': L['privacyPolicyUrl']}
        va = {'description': c['description'], 'keywords': c['keywords'], 'promotionalText': c['promotionalText'],
              'supportUrl': L['supportUrl'], 'marketingUrl': L['marketingUrl']}
        def one():
            iid = have_i.get(loc)
            if not iid:
                try:
                    iid = call('POST', '/appInfoLocalizations', {'data': {'type': 'appInfoLocalizations', 'attributes': dict(ia, locale=loc),
                         'relationships': {'appInfo': {'data': {'type': 'appInfos', 'id': info['id']}}}}})['data']['id']
                except Exception:
                    for i2 in infos:
                        for x in call('GET', f'/appInfos/{i2["id"]}/appInfoLocalizations?limit=200')['data']:
                            if x['attributes']['locale'] == loc and i2['id'] == info['id']: iid = x['id']
                    print('  appInfo', loc, 'existed ->', iid)
            if iid:
                call('PATCH', f'/appInfoLocalizations/{iid}', {'data': {'type': 'appInfoLocalizations', 'id': iid, 'attributes': ia}})
            vid = have_v.get(loc)
            if not vid:
                try:
                    vid = call('POST', '/appStoreVersionLocalizations', {'data': {'type': 'appStoreVersionLocalizations', 'attributes': dict(va, locale=loc),
                         'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': ver_id}}}}})['data']['id']
                except Exception:
                    vid = {x['attributes']['locale']: x['id'] for x in call('GET', f'/appStoreVersions/{ver_id}/appStoreVersionLocalizations?limit=200')['data']}.get(loc)
                    print('  version loc', loc, 'existed ->', vid)
            call('PATCH', f'/appStoreVersionLocalizations/{vid}', {'data': {'type': 'appStoreVersionLocalizations', 'id': vid, 'attributes': va}})
            if c.get('whatsNew'):
                try:
                    call('PATCH', f'/appStoreVersionLocalizations/{vid}', {'data': {'type': 'appStoreVersionLocalizations', 'id': vid, 'attributes': {'whatsNew': c['whatsNew']}}})
                except Exception as e:
                    print('  (whatsNew not allowed for', loc, '-', e, ')')
        step('listing ' + loc, one)

def update(do_submit=True):
    """App update (owner said yes): version UPDATE_VERSION with What's New, waits for its build, attaches it and submits.
    Releases automatically after approval."""
    vs = os.environ.get('UPDATE_VERSION') or '1.0.1'
    L = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'store', 'listing.json'), encoding='utf-8'))
    whats = os.environ.get('WHATS_NEW') or L.get('whatsNew') or 'Bug fixes and improvements.'
    app_id = call('GET', f'/apps?filter[bundleId]={BUNDLE}')['data'][0]['id']
    found = [v for v in call('GET', f'/apps/{app_id}/appStoreVersions?filter[platform]=IOS&filter[versionString]={vs}')['data']]
    if found:
        ver = found[0]
    else:
        ver = call('POST', '/appStoreVersions', {'data': {'type': 'appStoreVersions', 'attributes': {'platform': 'IOS', 'versionString': vs,
              'copyright': L['copyright'], 'releaseType': 'AFTER_APPROVAL'}, 'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']
    ver_id = ver['id']
    print('version', vs, ver['attributes'].get('appStoreState'))
    call('PATCH', f'/appStoreVersions/{ver_id}', {'data': {'type': 'appStoreVersions', 'id': ver_id, 'attributes': {'releaseType': 'AFTER_APPROVAL'}}})
    locs = call('GET', f'/appStoreVersions/{ver_id}/appStoreVersionLocalizations')['data']
    for loc in locs:
        call('PATCH', f'/appStoreVersionLocalizations/{loc["id"]}', {'data': {'type': 'appStoreVersionLocalizations', 'id': loc['id'], 'attributes': {'whatsNew': whats}}})
        print('  whatsNew set', loc['attributes']['locale'])
    sync_locales(app_id, ver_id, L)
    ex = call('GET', f'/appStoreVersions/{ver_id}/appStoreReviewDetail')
    attrs = {'contactFirstName': L['contactFirstName'], 'contactLastName': L['contactLastName'], 'demoAccountRequired': False, 'notes': L['reviewNotes']}
    if ex.get('data'):
        call('PATCH', f'/appStoreReviewDetails/{ex["data"]["id"]}', {'data': {'type': 'appStoreReviewDetails', 'id': ex['data']['id'], 'attributes': attrs}})
    else:
        call('POST', '/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': attrs,
            'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': ver_id}}}}})
    print('  review notes set')
    for i in range(80):
        b = call('GET', f'/builds?filter[app]={app_id}&filter[preReleaseVersion.version]={vs}&sort=-uploadedDate&limit=3')['data']
        st = [(x['attributes'].get('version'), x['attributes'].get('processingState')) for x in b]
        print('  builds', st)
        ok = [x for x in b[:1] if x['attributes'].get('processingState') == 'VALID']  # only the newest build
        if ok: break
        time.sleep(30)
    else:
        raise SystemExit('No processed build for ' + vs)
    call('PATCH', f'/appStoreVersions/{ver_id}/relationships/build', {'data': {'type': 'builds', 'id': ok[0]['id']}})
    print('  attached build', ok[0]['attributes'].get('version'))
    if os.environ.get('WITH_LISTING') == '1':
        listing(ver)
    if not do_submit:
        print('PREPARED (not submitted)'); return
    time.sleep(10)
    submit(ver)

def status():
    app_id = call('GET', f'/apps?filter[bundleId]={BUNDLE}')['data'][0]['id']
    for v in call('GET', f'/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=5')['data']:
        print('STATUS', v['attributes'].get('versionString'), v['attributes'].get('appStoreState'), v['attributes'].get('appVersionState'), v['attributes'].get('releaseType'))
    for x in call('GET', f'/reviewSubmissions?filter[app]={app_id}&limit=5')['data']:
        print('STATUS submission', x['attributes'].get('state'), x['attributes'].get('submittedDate'))

def release():
    """Releases an approved version (state PENDING_DEVELOPER_RELEASE). Only after the owner's yes."""
    app_id = call('GET', f'/apps?filter[bundleId]={BUNDLE}')['data'][0]['id']
    v = call('GET', f'/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=5')['data'][0]
    print('STATUS before', v['attributes'].get('appStoreState'))
    print('STATUS appVersionState', v['attributes'].get('appVersionState'))
    if 'PENDING_DEVELOPER_RELEASE' not in (v['attributes'].get('appStoreState'), v['attributes'].get('appVersionState')):
        raise SystemExit('Not waiting for release')
    call('POST', '/appStoreVersionReleaseRequests', {'data': {'type': 'appStoreVersionReleaseRequests',
          'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': v['id']}}}}})
    print('RELEASED')

def cancel():
    """Take the waiting submission out of Apple review (back to editable)."""
    app_id = call('GET', f'/apps?filter[bundleId]={BUNDLE}')['data'][0]['id']
    for x in call('GET', f'/reviewSubmissions?filter[app]={app_id}&filter[platform]=IOS&limit=10')['data']:
        st = x['attributes'].get('state')
        print('  submission', x['id'], st)
        if st in ('WAITING_FOR_REVIEW', 'IN_REVIEW', 'UNRESOLVED_ISSUES'):
            call('PATCH', f"/reviewSubmissions/{x['id']}", {'data': {'type': 'reviewSubmissions', 'id': x['id'], 'attributes': {'canceled': True}}})
            print('  CANCELED', x['id'])

def sales():
    """Downloads per day from Sales and Trends (needs VENDOR env), plus an ongoing Analytics report request."""
    import gzip, datetime
    app_id = call('GET', f'/apps?filter[bundleId]={BUNDLE}')['data'][0]['id']
    print('APP', app_id)
    vendor = os.environ.get('VENDOR', '').strip()
    total = {}
    days = int(os.environ.get('DAYS', '10'))
    for d in range(1, days + 1):
        day = (datetime.date.today() - datetime.timedelta(days=d)).isoformat()
        q = (f'/salesReports?filter[frequency]=DAILY&filter[reportType]=SALES&filter[reportSubType]=SUMMARY'
             f'&filter[version]=1_1&filter[reportDate]={day}' + (f'&filter[vendorNumber]={vendor}' if vendor else ''))
        req = urllib.request.Request(API + q, headers={'Authorization': 'Bearer ' + token(), 'Accept': 'application/a-gzip'})
        try:
            with urllib.request.urlopen(req) as r:
                rows = gzip.decompress(r.read()).decode().splitlines()
        except urllib.error.HTTPError as e:
            print('SALES', day, 'HTTP', e.code, e.read().decode()[:400]); continue
        hdr = rows[0].split('\t'); per = {}
        for line in rows[1:]:
            c = dict(zip(hdr, line.split('\t')))
            if c.get('SKU') and BUNDLE not in c.get('SKU', '') and c.get('Apple Identifier') != app_id: continue
            k = c.get('Product Type Identifier', '?'); u = int(float(c.get('Units', '0') or 0))
            per[k] = per.get(k, 0) + u; total[k] = total.get(k, 0) + u
            cc = 'country_' + c.get('Country Code', '?'); total[cc] = total.get(cc, 0) + (u if k.startswith('1') else 0)
        print('SALES', day, per)
    print('TOTAL', total)
    try:
        r = call('GET', f'/apps/{app_id}/analyticsReportRequests')
        print('ANALYTICS requests', [(x['id'], x['attributes']) for x in r.get('data', [])])
        if not r.get('data'):
            call('POST', '/analyticsReportRequests', {'data': {'type': 'analyticsReportRequests', 'attributes': {'accessType': 'ONGOING'},
                 'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})
            print('ANALYTICS request created')
    except Exception as e:
        print('ANALYTICS err', e)


if __name__ == '__main__':
    {'setup': setup, 'listing': listing, 'submit': submit, 'testflight': testflight, 'video': attach_video, 'status': status, 'release': release, 'update': update, 'prepare': lambda: update(False), 'cancel': cancel, 'sales': sales}[sys.argv[1]]()
