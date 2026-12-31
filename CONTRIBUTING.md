# Contributing

## Git Workflow

Branch from `main` and open a pull request against `main`, including for small
changes. For stacked work, target the preceding branch until it merges.

### Branch Naming Convention

Use `username/brief-description` with a lowercase GitHub handle and a kebab-case
description. Agents use their harness name as the prefix.

- `nuzzles/add-spanish`
- `codex/refactor-classifier`
- `claude/update-playground`

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/) for commits and
PR titles. Use a lowercase description and an optional scope.

```text
feat(languages): add Spanish training data
fix(playground): handle empty messages
docs: update the roadmap
```

Use [Semantic Versioning](https://semver.org/) when choosing a release version.

| Change | Commit | Version |
| --- | --- | --- |
| Backward-compatible bug fix | `fix` | Patch |
| Backward-compatible feature | `feat` | Minor |
| Breaking change | `feat!` or `fix(scope)!` | Major |

Explain breaking changes in the commit body. Other types include `docs`, `style`,
`refactor`, `perf`, `test`, `build`, `ci`, `chore` and `revert`.

## Pull Requests

Keep each PR focused. Describe the behavior, checks run and known limitations.
For classifier changes, report evaluation results and explain any regressions.
For training data, include the source and license. Use public or synthetic examples.

## Checks

```sh
cargo fmt --all --check
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo test --workspace --locked
cargo build --workspace --locked
```

Unless explicitly stated otherwise, contributions are dual licensed under
MIT OR Apache-2.0, without additional terms or conditions.
