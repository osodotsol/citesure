# Reference resolution corpus

Labelled before any resolver code.

## Categories and splits

| Category | Dev | Test | Source |
| --- | --- | --- | --- |
| Genuine | 10 | 10 | References [7]-[26] from *The Primacy of Magnitude in Low-Rank Adaptation* (NeurIPS 2025) |
| Fabricated | 10 | 10 | Entries [1]-[20] from GPTZero's NeurIPS 2025 hallucinated-citation table |
| Altered | 5 | 5 | The genuine references above, with one field deliberately wrong (year or title) |
| Ambiguous | 2 | 3 | Works with a preprint and a published version sharing a title |

The manifest is `manifest.json`. Each case records the raw reference as it should be
given to the resolver and the expected identity/accuracy result. The benchmark script
reports dev and test splits separately and never tunes on the test split.
