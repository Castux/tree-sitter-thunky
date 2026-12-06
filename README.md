# tree-sitter-thunky

A [tree-sitter](https://tree-sitter.github.io/) grammar for
[Thunky](https://github.com/Castux/thunky) — a purely functional, statically
typed, lazily evaluated toy language. Recognises `.th` and `.þ`.

It covers Thunky 2: type and alias declarations, signatures and annotations,
constructors and constructor patterns, `as` patterns and the `_` wildcard,
tuples (`[a, b]`) apart from lists (`[a; b]`), and `!`-marked partial names.
It is for highlighting and navigation, not validation: it accepts a little more
than the compiler (`p as x` anywhere an expression can stand, for instance).

The language reference this grammar tracks is
[`docs/LANGUAGE.md`](https://github.com/Castux/thunky/blob/v2/docs/LANGUAGE.md)
in the main repository: same keywords, same operators, same builtin list.

## Layout

| Path | What |
|------|------|
| `grammar.js` | the grammar definition — the only file you edit by hand |
| `src/` | generated parser (`parser.c`, `grammar.json`, `node-types.json`) plus the tree-sitter runtime headers |
| `queries/highlights.scm` | highlight captures, for consumers that read queries from the grammar repo (nvim, the tree-sitter CLI) |
| `tree-sitter.json` | grammar metadata: name `thunky`, scope `source.th` |
| `thunky.tmLanguage.json` | an unrelated regex TextMate grammar, kept here as a fallback for editors that cannot use tree-sitter |

There is no external scanner — the grammar is pure `grammar.js`, so `src/parser.c`
is the whole parser.

## Working on the grammar

After any change to `grammar.js`, regenerate and commit `src/`:

```sh
tree-sitter generate --abi 14
tree-sitter parse path/to/file.þ      # or: tree-sitter test
```

`src/` is committed on purpose: consumers compile `src/parser.c` directly rather
than running the tree-sitter CLI themselves.

Note that `tree-sitter generate` emits whatever parser ABI your CLI supports
(0.26 emits ABI 15). The committed parser is ABI 14, for older consumers, so
regenerate with `tree-sitter generate --abi 14`.

## Consumers

The Zed extension lives in the main repository at
[`etc/zed/`](https://github.com/Castux/thunky/tree/v2/etc/zed) and pins this
repo by commit in its `extension.toml`:

```toml
[grammars.thunky]
repository = "https://github.com/Castux/tree-sitter-thunky"
commit = "…"
```

Zed clones this repo at that commit and compiles `src/parser.c` to wasm itself,
so **the pin must be bumped after every grammar change** or Zed keeps building
the old parser. The highlight queries Zed uses are the extension's own
`languages/thunky/highlights.scm`, not `queries/highlights.scm` here — keep the
two in sync when you touch captures.
