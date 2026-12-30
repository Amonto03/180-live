# Private rehearsal website

Cloudflare Workers Builds connects the private repository to `https://present.thedominicmontoya.com`. Push tested changes to `rehearsal` to update it. The local HTML still runs offline. Neither deployment starts a broadcast or sends cues to the booth.

## One-time setup

1. In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), create a Worker named `one80-rehearsal` with the harmless Hello World starter. Skip this step if the dedicated Worker has already been created. Use a new Worker so existing sites stay untouched.
2. Enable [Cloudflare Zero Trust](https://developers.cloudflare.com/cloudflare-one/setup/) if necessary. Open the Worker’s **Access** tab, choose **Protect this Worker behind Access**, select **All traffic** and allow only your email. Apply Access. Check that a signed-out private window gets the login prompt and that you can sign in. Disable Version URLs in **Settings → Domains & Routes**. Keep all production and preview routes protected.
3. Under **Settings → Build**, connect GitHub. Grant the Cloudflare GitHub app access only to `Amonto03/180-live`. Set the production branch to `rehearsal` and disable builds for other branches. Here “production branch” means the test website only.
4. Keep the repository root as the build directory. Use the commands below. Cloudflare manages its build credentials. No token belongs in the project or in chat.

| Setting | Value |
| --- | --- |
| Build command | `python3 build.py && node --test cloudflare/check.mjs` |
| Deploy command | `npx wrangler@4.177.0 deploy` |
| Worker name | `one80-rehearsal` |

5. Run a build on `rehearsal`. After it succeeds, confirm **Settings → Domains & Routes** shows the custom domain and open `https://present.thedominicmontoya.com`. The configuration disables workers.dev and version URLs. Allow time for certificate issuance on the first deployment. Check the off-air banner, edit sample slides, then refresh and verify the save. Check again in a private signed-out window. It must require Access and never return the app before login. Bookmark the Worker URL.

## How updates work

Save edits under `src/`, rebuild, run the [checks](../CONTRIBUTING.md), and commit the source and generated HTML on `rehearsal`. Verify the target repository and branch before pushing. A successful build updates the same site. Refresh between rehearsals to pick up code changes. Leave `main` for a reviewed merge. If a release regresses, restore the last working deployment in Cloudflare and revert the offending change on the branch before the next build.

## Privacy and troubleshooting

- Use one editing tab. Each browser profile and origin has separate storage. Back up the rundown before changing URLs. The site has no slide-sync service. Use sample data only.
- The Worker embeds just the generated HTML. It denies requests unless the Cloudflare runtime sets `ctx.access`. It has no static file server or upload API. An unexpected 403 after login calls for checking the Worker’s Access policy. Keep the guard in place and avoid Static Assets routing, which hides the authenticated context.
- The build service can read the selected repository. Keep backups, real event files, credentials and logs out of Git. Demo PINs have no role in website access.
- [Workers Builds settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [Worker Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) · [Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)
