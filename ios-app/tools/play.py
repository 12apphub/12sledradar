#!/usr/bin/env python3
"""Google Play upload for 12 SledRadar (used by .github/workflows/android.yml).

Needs the secret PLAY_SERVICE_ACCOUNT_JSON (a Google Cloud service account that was invited in Play Console
with release permissions). Uploads the signed bundle to a test track and fills the store texts.

  python3 tools/play.py upload <bundle.aab> <track>     # track: internal or alpha (closed testing)
  python3 tools/play.py listing                         # store texts only
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

import jwt  # pyjwt

PKG = 'com.apphub12.sledradar'
API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' + PKG
UPLOAD = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/' + PKG
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def token():
    sa = json.loads(os.environ['PLAY_SERVICE_ACCOUNT_JSON'])
    now = int(time.time())
    a = jwt.encode({'iss': sa['client_email'], 'scope': 'https://www.googleapis.com/auth/androidpublisher',
                    'aud': 'https://oauth2.googleapis.com/token', 'iat': now, 'exp': now + 3000},
                   sa['private_key'], algorithm='RS256')
    body = urllib.parse.urlencode({'grant_type': 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion': a}).encode()
    with urllib.request.urlopen('https://oauth2.googleapis.com/token', body) as r:
        return json.load(r)['access_token']


TOKEN = None


def call(method, url, data=None, raw=None, ctype='application/json'):
    global TOKEN
    TOKEN = TOKEN or token()
    body = raw if raw is not None else (json.dumps(data).encode() if data is not None else None)
    req = urllib.request.Request(url, body, method=method, headers={'Authorization': 'Bearer ' + TOKEN, 'Content-Type': ctype})
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            t = r.read()
            return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        print('::error::Google Play API', method, url.split(PKG)[-1], e.code, e.read().decode()[:1500])
        raise SystemExit(1)


def listings(edit):
    play = json.load(open(os.path.join(HERE, 'store/android/play-listing.json')))
    ios = json.load(open(os.path.join(HERE, 'store/listing.json')))
    for loc, v in play['locales'].items():
        src = ios if not v['from'] else ios['localizations'].get(v['from'], {})
        desc = src.get('description') or ios['description']
        extra = play.get('widgetLine', {}).get(loc)
        if extra and '•' in desc:
            # put the widget line after the last bullet
            parts = desc.rsplit('\n•', 1)
            tail = parts[1].split('\n', 1)
            desc = parts[0] + '\n•' + tail[0] + '\n' + extra + ('\n' + tail[1] if len(tail) > 1 else '')
        call('PUT', f'{API}/edits/{edit}/listings/{loc}', {
            'language': loc, 'title': play['title'], 'shortDescription': v['short'], 'fullDescription': desc[:4000]})
        print('listing', loc, 'ok')
    call('PUT', f'{API}/edits/{edit}/details', {
        'defaultLanguage': play['defaultLanguage'], 'contactEmail': play['contactEmail'], 'contactWebsite': play['contactWebsite']})


def main():
    mode = sys.argv[1]
    edit = call('POST', f'{API}/edits', {})['id']
    if mode == 'upload':
        aab, track = sys.argv[2], sys.argv[3]
        with open(aab, 'rb') as f:
            b = call('POST', f'{UPLOAD}/edits/{edit}/bundles?uploadType=media', raw=f.read(), ctype='application/octet-stream')
        vc = b['versionCode']
        print('uploaded bundle, version code', vc)
        # A new app that was never published only accepts draft releases; it is then sent to review in Play Console.
        status = os.environ.get('PLAY_RELEASE_STATUS', 'draft')
        call('PUT', f'{API}/edits/{edit}/tracks/{track}', {
            'track': track, 'releases': [{'versionCodes': [str(vc)], 'status': status, 'name': os.environ.get('RELEASE_NAME', str(vc))}]})
        print('track', track, 'release', status)
    listings(edit)
    call('POST', f'{API}/edits/{edit}:commit')
    print('Google Play edit committed')


if __name__ == '__main__':
    main()
