# 180 Live on GitHub

The private project lives at https://github.com/Amonto03/180-live. Anthony owns the repository. Repository access and the operator profiles demonstrated in 180 Live are independent.

## Open a working copy

1. Sign in to GitHub with your own account. If you are a contributor, accept the owner's invitation.
2. In GitHub Desktop, choose File → Clone Repository and select Amonto03/180-live. Alternatively use the authenticated GitHub CLI command below.
3. Open the cloned 180-live folder in Codex. Start with AGENTS.md and docs/STATUS.md. Open 180-Live.html locally to rehearse.

```sh
gh repo clone Amonto03/180-live
cd 180-live
git status
```

Work on a branch, run the tests and open a pull request as described in CONTRIBUTING.md. The private repository includes the team's project plan. Keep credentials, personal chat exports and raw concert footage outside it.

## Invite a teammate

The repository owner can open repository Settings → Collaborators and select the intended GitHub account. Confirm the username and access before inviting. Avoid sharing passwords or login codes. Only authorized project contributors should have access.

## Keep context current

When a change lands, update docs/STATUS.md with what works, what has been tested and the next task. The long-term proposal in docs is separate from the runnable offline build. The initial local draft was also distributed with its original Git history in a separate backup bundle. Start new work from the GitHub clone.
