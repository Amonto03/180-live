# Put the project on GitHub

The project owner needs a GitHub account. Use https://github.com/signup if needed. Complete sign-in yourself. Do not paste tokens, verification codes, passwords or stream keys into chat.

## Publish from a Mac using GitHub CLI

The downloaded package includes a local repository with its commit history. Extract the ZIP first. Open the 180-live folder in Codex. If you use Terminal, run these commands from that same folder. Use GitHub CLI from https://cli.github.com/ and Git from the Mac developer tools.

1. Check the project before sharing it. Use a private repository. The church plan contains equipment details and team names.
2. Run `gh auth login --web --git-protocol https` if you have not already signed in. Confirm your account with `gh auth status`.
3. Verify that `git status` is clean and `git remote -v` has no unexpected destination.
4. Run `gh repo create 180-live --private --source=. --remote=origin --push` once, if no such repository exists.
5. Check the repository on GitHub, confirm the Private label and verify the files on main. Under Settings, choose Collaborators and invite the correct GitHub usernames.

If the name is taken, stop and check ownership and contents before linking any remote. Do not force push. If you already have an empty private repository, add its HTTPS URL with `git remote add origin URL` and use `git push -u origin main`.

## GitHub Desktop alternative

Sign in to GitHub Desktop. Use File → Add Local Repository and choose the extracted 180-live folder. Choose Publish repository and keep the repository private. If the folder lacks its hidden .git history, restore the bundle using the steps below.

## Restoring the included history

The sibling 180-live.bundle file is an offline Git backup. From its parent directory run `git clone 180-live.bundle 180-live-restored`. Remove the clone's local bundle remote with `git -C 180-live-restored remote remove origin`. Open 180-live-restored and publish as above. Do not commit the bundle.
