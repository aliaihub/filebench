# Security

Sheetring runs entirely on your computer and uploads nothing. In the Claude desktop app it can read and write files when you allow *full access*, and on Windows it builds and runs the drag ring (`ring.cs`). That makes bugs in file handling worth taking seriously.

## Reporting a problem

Please report it privately: use **Report a vulnerability** on the repository's [Security tab](https://github.com/aliaihub/filebench/security/advisories/new). Don't open a public issue.

Helpful details:

- what an attacker could do, and what they need (for example, a crafted ZIP or PDF the user opens);
- steps or a sample file to reproduce it;
- the version (commit) and whether you saw it in the desktop app or a browser.

You'll get a reply within a week. Fixes go out as a new version of the app and are noted in the advisory.

## In scope

- Writing outside `Downloads\Sheetring` when saving results.
- Reading files the user didn't drop or pick.
- Anything in `ring.cs` or the `~/.filebench` handoff that another program could abuse.
- Script injection from file names, metadata or document contents.

Problems in the bundled libraries themselves (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)) are best reported to those projects, but tell us too if Sheetring is affected.
