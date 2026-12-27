#!/usr/bin/env python3
"""Edit the catalog (library.json on the `data` branch) by hand or with Claude.

    python3 edit.py changes.py "Say what changed"

changes.py is run with these helpers, on the newest copy of the catalog:
    L                         the whole catalog: L['rooms'], L['cases'], L['shelves']
    find('words')             [(shelf id, book), ...] whose title or author has the words
    book(id)                  one book, to change in place:  book('b1419')['y1'] = '1975'
    move(ids, shelf, after)   after = a book id, 'start' or None for the right-hand end
    add(shelf, after, {...})  a new book; id and number are filled in
    remove(ids)               the family site keeps removed books under Menu > Removed books
    join(a, b)                put everything on shelf a at the end of shelf b, and drop shelf a
library.json is public. Never put a child's name or a private note in it.
Family devices take the changes in the next time they load or save.
"""
import json, os, subprocess, sys, tempfile, uuid

def run(L, code):
    S = L['shelves']
    where = lambda i: next((s for s, d in S.items() if any(x['id'] == i for x in d['items'])), None)
    def book(i): return next(x for x in S[where(i)]['items'] if x['id'] == i)
    def find(w): return [(s, x) for s, d in S.items() for x in d['items'] if w.lower() in (x.get('t', '') + ' ' + x.get('a', '')).lower()]
    def put(shelf, after, xs):
        l = S[shelf]['items']; at = 0 if after == 'start' else len(l) if after is None else [x['id'] for x in l].index(after) + 1; l[at:at] = xs
    def take(ids):
        out = [book(i) for i in ids]
        for d in S.values(): d['items'] = [x for x in d['items'] if x['id'] not in ids]
        return out
    def move(ids, shelf, after=None): S[shelf]; put(shelf, after, take(ids))
    def add(shelf, after, x): put(shelf, after, [{'id': 'c' + uuid.uuid4().hex[:9], 'num': max(b.get('num', 0) for d in S.values() for b in d['items']) + 1, **x}])
    def join(a, b): S[b]['items'] += S[a]['items']; del S[a]
    exec(code, dict(L=L, find=find, book=book, move=move, add=add, remove=take, join=join))
    ids = [x['id'] for d in S.values() for x in d['items']]
    assert len(ids) == len(set(ids)), 'a book is on two shelves'
    assert all(d['case'] in L['cases'] or i == 'arrivals' for i, d in S.items()), 'a shelf has no bookcase'
    assert all(x.get('t') or x.get('k') for d in S.values() for x in d['items']), 'a book has no title'

def main():
    code, msg = open(sys.argv[1]).read(), sys.argv[2]; git = lambda *a, **k: subprocess.run(['git', *a], check=True, text=True, capture_output=True, **k).stdout
    for attempt in range(4):
        git('fetch', '-q', 'origin', '+refs/heads/data:refs/remotes/origin/data'); L = json.loads(git('show', 'origin/data:library.json')); before = {x['id']: s for s, d in L['shelves'].items() for x in d['items']}
        run(L, code); after = {x['id']: s for s, d in L['shelves'].items() for x in d['items']}
        print(f"{len(before)} -> {len(after)} items; {sum(before[i] != after[i] for i in before if i in after)} changed shelf; added {[i for i in after if i not in before]}; removed {[i for i in before if i not in after]}")
        if '--dry' in sys.argv: return
        with tempfile.TemporaryDirectory() as t:
            w = t + '/w'; git('worktree', 'add', '-q', '--detach', w, 'origin/data')
            try:
                open(w + '/library.json', 'w').write(json.dumps(L, ensure_ascii=False, separators=(',', ':'))); git('commit', '-qam', msg, cwd=w)
                p = subprocess.run(['git', 'push', 'origin', 'HEAD:data'], cwd=w, text=True, capture_output=True)
            finally: git('worktree', 'remove', '--force', w)
        if p.returncode == 0: print('Saved.'); return
        print('Someone saved at the same moment. Trying again.' if attempt < 3 else p.stderr)
    sys.exit(1)

if __name__ == '__main__': main()
