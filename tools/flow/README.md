# How the workflow is built

`npm run flow` runs steps. A step is one file, `tools/flow/<step>.mjs`, that answers one question about how close Earth is to reality.
What each step says and how to use it: `docs/cloud/auto-workflow.md`. The last results: `docs/flow/README.md`.

## A step

```js
export const step = {
  name: 'facts',
  what: 'one line in plain words: the question this step answers',
  inputs: ['data/**/*.yaml', 'docs/features/*.yaml'],   // files the answer depends on; the step's own file and lib.mjs are added by the runner
  needs: ['cover'],                                     // steps whose results it reads; they run first
  options: { sample: 60 },                              // its settings with their usual values; `--sample 200` on the command line changes one
  async run(ctx) { ...; return result; },
};
if (isMain(import.meta.url)) await alone(step);         // node tools/flow/facts.mjs also works
```

`ctx`: `{ opt, results: { cover: {...} }, old, log(line), pool(list, fn) }`. `opt`: the options. `results`: results of the steps it needs. `old`: its own result of the last run, or null.
`pool(list, fn)`: runs `await fn(item, index)` for a list, as many at a time as `--jobs` allows, and returns the answers in order.
For heavy work in processes of their own use `ctx.workers(file, list)` (see lib.mjs): each item is sent to a worker thread that runs `export default async function (item, shared)` of that file.

The runner remembers a result with a hash of the inputs, the options and the code; when nothing changed, the step is not run again.
A step never writes outside `docs/flow/` and `build/flow/`, never uses the network, prints few lines, and gives the same answer for the same inputs (seeded chance, no clock in the result).

## A result

Kept as `docs/flow/<step>.json`, so keep it small (under 100 KB): totals, and the worst cases, not every case. Long lists go to `build/flow/<step>.json` (not in git).

```js
{
  score: 0.83,                       // 0..1, 1 = as it should be; null when the step cannot judge
  headline: 'One sentence in plain words with the main number.',
  numbers: { values: 21034, without_source: 3120 },   // a few numbers that go into the history, so that one can see them move
  tables: { any: 'small tables for the page, as { head: [...], rows: [[...]] }' },
  worst: [{ what: 'plain words', where: 'file:line, place or region', error: 0.7 }],     // worst first, at most 25
  jobs: [ ...see below ],            // what somebody could do now to make this better, at most 20
}
```

## A job

`next` collects the jobs of all steps, ranks them by `error * reach / effort`, and writes each as a brief.

```js
{
  id: 'world-tree_cover-western_africa',   // stable from run to run: no numbers that change, no dates
  title: 'Trees in West African towns',    // plain words
  why: 'The generator has 4 % tree cover where the satellites see 18 %, in 7 of 9 places.',
  error: 0.62,             // 0..1: how wrong it is now
  reach: 0.11,             // 0..1: share of the people of Earth, or of the views, that it touches (the larger of the two)
  effort: 3,               // 1 an hour, 2 half a day, 3 a day, 5 several days, 8 more
  region: 'Western Africa',
  files: ['web/src/city.js', 'data/anthroposphere/settlement.yaml'],
  rule: 'What rule to write, in general causes (climate, soil, income, history), never one place.',
  check: 'What must be true afterwards, as a command or a number of this step.',
  facts: ['where the numbers are: file or url'],
}
```
