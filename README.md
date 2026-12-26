# Paper Refrain

**Why does the first note disappear on the second lap?** A paper music strip can pass every spacing check on the workbench and still lose a note when its ends meet. This offline workshop lets you hear the failure, repair it and ask which rules justified the change.

[Download the workshop](https://github.com/shucipan/paper-refrain/archive/refs/heads/main.zip) and open `index.html` after extracting it. The English and Chinese editor runs without a server, account or installation. The two reader models and the score are original, fictional examples.

### A ten-second experiment

1. Press **Listen**. On the second pass the opening chord loses its low C. On Cedar, the distance from slot 29 back to slot 0 is only three slots. The reader needs five.
2. Select **Repair** and listen again. Bringing the final chord back two slots forces two earlier chords to move with it. Blue rings mark the old positions.
3. Switch back to **Original** and lock column 19. The repair becomes impossible. Try **Willow** with the very same strip.

| Reader and feed | Outcome | Evidence from [the manual](manual.md) |
| --- | --- | --- |
| Cedar, one pass | No change | Joint omits the final comparison |
| Cedar, loop | Move 19 → 17, 24 → 22 and 29 → 27 | Cedar needs five slots across the join |
| Cedar, loop with 19 locked | Infeasible | F4 forces 24 or later, G4 forces 29 or later, C4 forces 2 or later on the next lap, yet 0 is locked |
| Willow, loop | No change | Three slots meet Willow's limit |

### Replay the agent's decision

Use Node.js 22 or newer. The initial npm install needs registry access or a populated cache. Every subsequent check runs locally.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

The editor uses presets tested against the manual. [The replay](replay.mjs) instead reads the instrument gap from the evidence returned by Knolo. It builds a files-only image from a clean temporary folder containing just `manual.md`, exports it under Apache-2.0, and compares the bytes with [refrain.v5](refrain.v5). It mounts that copy over stdio, calls all four MCP tools, fetches six rule cards at the pinned root, and compares a fresh query result to the [redacted receipt](receipt.json). The replay refuses unknown models, missing required cards and duplicate cards. It tests a no-hit query and checks that a changed image fails verification. Temporary files are removed on exit.

To try a custom score with the retrieved rules, pass a reader, feed, length, shift limit and score. The exclamation mark locks a column. Slots are zero-based. Chord pitches move together.

```sh
node replay.mjs Cedar loop 16 2 "0! C4, 5 E4, 9 G4, 13 C4"
node replay.mjs Willow loop 16 2 "0! C4, 5 E4, 9 G4, 13 C4"
```

Shells with history expansion may require single quotes around the score. Both commands run the baseline checks before printing the custom result. The receipt covers the rule query. It contains no custom score and certifies neither the solver nor a physical music box. The SVG is a diagram in slot units.

### Why this is the smallest repair

[The solver](strip.js) expresses order and pitch clearance as lower bounds between columns. An edge crossing the join subtracts one strip length. It tries increasing displacement limits, propagating bounds until stable or until a column exceeds its latest position. In the latter case the predecessor chain explains why. At the first feasible limit, a minimum cut chooses the least total movement. Each threshold represents moving a column one more slot to the right. Hard implications enforce order and clearance, and unit preferences pull the displacement toward zero. The smallest source side breaks ties toward the earliest solution.

[The tests](test.mjs) compare the complete destination vector to exhaustive enumeration on 5,000 deterministic small strips. The oracle checks pairs directly, including both directions around the join. It shares no constraint construction with the solver.

### Portable receipt

Run these commands from the extracted directory after installation. The first output includes the image SHA-256 and state root. The citation binds the exact receipt file bytes. The recorded Knolo query was `Refrain`.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify receipt.json --pack refrain.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite receipt.json --pack refrain.v5
```

**Verify**

```json
{
  "ok": true,
  "version": "knolo-receipt-bundle-v1",
  "type": "openclaw-knolo-query-v1",
  "receiptId": "qr_69bc01121f71412293656490",
  "byteSha256": "56e81f62a51611dd363a606d720f54cf5008eb5c07eaf2f5e7e8d52978f4e861",
  "stateRoot": "sha256-57bedd86beeacb151f329868a78ca715c10a61f9a0bd60e979d71d0470b98b76",
  "principal": "box:reader",
  "redactedCaller": true,
  "integrity": "record-and-replay",
  "decision": "allow"
}
```

**Cite**

```json
{
  "version": "knolo-verified-answer-v1",
  "bundleSha256": "sha256-d4f2baa5877020c73c2423849b28950ed7908d9c7f737fae384af01faa57829e",
  "pack": {
    "byteSha256": "56e81f62a51611dd363a606d720f54cf5008eb5c07eaf2f5e7e8d52978f4e861",
    "stateRoot": "sha256-57bedd86beeacb151f329868a78ca715c10a61f9a0bd60e979d71d0470b98b76"
  }
}
```

### Credits

An original Lane 3 entry for [Knolo #294](https://github.com/HiveForensics-AI/knolo-core/issues/294) from @shucipan. An AI assistant designed, implemented and tested this contribution with the entrant's authorization. The score, reader rules, editor and pack are released under [Apache-2.0](LICENSE). The npm dependencies retain their own licenses.
