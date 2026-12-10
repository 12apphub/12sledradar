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
        print('API error', e.code, e.read().decode()[:800]); raise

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
    a = call('GET', f'/apps?filter[bundleId]={BUNDLE}')
    has = bool(a.get('data'))
    out('has_app', 'true' if has else 'false')
    if has:
        out('app_id', a['data'][0]['id'])
    else:
        print(f'::warning::No App Store Connect app record for {BUNDLE} yet. Create it: Apps -> + -> New App.')

if __name__ == '__main__':
    {'setup': setup}[sys.argv[1]]()
