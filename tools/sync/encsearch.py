import sys, json, urllib.request
def search(q):
    req = urllib.request.Request('https://api.enchor.us/search', data=json.dumps({"search": q, "page": 1, "instrument": "drums", "difficulty": None, "drumType": None, "drumsReviewed": False, "source": "api"}).encode(), headers={'Content-Type': 'application/json'})
    return json.load(urllib.request.urlopen(req))['data']
if __name__ == '__main__':
    for q in sys.argv[1:]:
        print('==', q)
        for x in search(q)[:8]:
            print('  ', x['md5'], x['encoderVersion'], 'pro' if x['pro_drums'] else '   ', x['diff_drums'], x['song_length']//1000, '|', x['artist'], '-', x['name'], '|', x['charter'][:30])
