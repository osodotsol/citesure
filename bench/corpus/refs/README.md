# Reference resolution corpus

Originally labelled before any resolver code. Revised after seeing M2b results:
the old ±1-year altered cases moved to **tolerated by design**, and 10 new altered
cases were added (year off by ≥2 ×4, wrong first author ×3, changed title words ×3).

## Categories and splits

| Category | Dev | Test | Source |
| --- | --- | --- | --- |
| Genuine | 10 | 10 | References [7]-[26] from *The Primacy of Magnitude in Low-Rank Adaptation* (NeurIPS 2025) |
| Fabricated | 10 | 10 | Entries [1]-[20] from GPTZero's NeurIPS 2025 hallucinated-citation table |
| Altered | 7 | 6 | Existing title-word cases plus 10 new altered cases added after M2b |
| Tolerated by design | 3 | 4 | Old ±1-year cases: expected `matches`/`minor_differences`, must NOT be flagged |
| Ambiguous | 2 | 3 | Works with a preprint and a published version sharing a title |
| Post hoc | 1 | 0 | AlphaFold 3 reference that came back ambiguous in a real sample run, then used to design a matching rule |

The post hoc case is covered by a unit test only. `bench:resolve` does not run or count it,
because a case that shaped a rule cannot measure it.

The manifest is `manifest.json`. Each case records the raw reference as it should be
given to the resolver and the expected identity/accuracy result. The benchmark script
reports dev and test splits separately and never tunes on the test split.
