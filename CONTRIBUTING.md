# Contributing to Hektar

Thanks for taking the time to contribute.

## Getting set up

See [DEVELOPMENT.md](DEVELOPMENT.md) for local setup. The short version:

```bash
cd backend && python -m venv venv && source venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload

cd frontend && npm install && npm run dev
```

## Secret scanning

Enable the repository's hooks once after cloning:

```bash
git config core.hooksPath .githooks
brew install gitleaks    # optional, but the hook is far more useful with it
```

The pre-commit hook refuses any commit containing a `.env` or database file, and
runs `gitleaks` over the staged changes when it is installed. CI runs the same
scan over the full history on every push.

## Before opening a pull request

Run what CI runs:

```bash
cd backend && ruff check . && pytest -q
cd frontend && npm run typecheck && npm run build
```

## Conventions

**Python** — PEP 8 with a 100-character line limit, enforced by `ruff`. Type
hints on function signatures. Business logic belongs in `app/core/`, request
and response shapes in `app/schemas/`, routing in `app/api/`.

**TypeScript** — functional components with hooks. Keep components focused;
shared logic goes in `src/utils/`. The build runs with `strict` enabled, so
unused locals and parameters fail the build.

**Translations** — user-facing strings go through `react-i18next`. Add every new
key to both `src/locales/en.json` and `src/locales/de.json`.

**Commits** — write a short imperative subject line describing the change.

## Tests

New backend behaviour needs a test in `backend/tests/`. Pure calculations belong
in `test_geodesy.py`; anything touching an endpoint belongs in `test_api.py` and
should use the `client` and `auth_headers` fixtures.

## Reporting bugs

Open an issue using the bug report template.

For anything security-related, do **not** open a public issue. Report it through
GitHub's [private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability),
with reproduction steps and the affected commit. `main` is the only supported
version. The known limitations listed under
[Security model](DEVELOPMENT.md#security-model) are deliberate trade-offs rather
than reportable vulnerabilities.
