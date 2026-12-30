# Public rehearsal website

[Open 180 Live and 180 Present](https://present.thedominicmontoya.com/). This dedicated Worker serves the local studio with editable samples at the root URL. Anyone with the link can open it. The site requires no login. The optional profile and PIN exercise in Setup has no effect on website access.

The Worker serves the generated app and the packaged Apple silicon receiver at `/receiver.zip`. The only Worker asset is the separate YouTube helper at `/youtube.zip`. Rebuild it with `python3 receiver/package.py youtube` after editing `receiver/youtube`. Verify with `python3 check_youtube.py` and `python3 check_youtube_audio.py` after building the site. The tests use synthetic inputs and local destinations. Phone setup and media transport are local to the receiver. The repository remains private. The public build substitutes generic administrator names. Do not put personal information, private assets, keys or booth credentials in the browser bundle. The optional YouTube test sends the Program composition, including visible slides and imported content, and the selected audio through the local Mac helper to YouTube. No stream key or media is routed through the Worker. Back up slides before changing browsers.

## Publish tested changes

Use the private repository’s `rehearsal` branch. Run `python3 build.py` and the checks in [CONTRIBUTING.md](../CONTRIBUTING.md). Commit the changes, then run `python3 publish.py`. It rebuilds the page, runs the Worker checks, pushes the commit to GitHub, deploys with Wrangler and verifies the public response against the exact generated HTML. It requires authorized GitHub and Cloudflare sessions. If the push succeeds but deployment fails, rerun the command after resolving the error.

The Worker name is `one80-rehearsal`. Only the custom hostname is enabled. The deployment does not change the main website, start a stream or connect to booth equipment. Reload the site between rehearsals for updates.

## Optional independent GitHub builds

Cloudflare reported that its GitHub integration lacked repository access. A push by itself does not deploy until the repository owner connects the app. To enable this for pushes made outside the publish command, open **Workers & Pages → one80-rehearsal → Settings → Builds → Connect**. Grant Cloudflare access to `Amonto03/180-live`. Keep other repository grants unchanged. Use Cloudflare’s generated build credential. Disable preview builds.

| Setting | Value |
| --- | --- |
| Branch | `rehearsal` |
| Root | `/` |
| Build command | `python3 build.py && node --test cloudflare/check.mjs` |
| Deploy command | `npx wrangler@4.177.0 deploy` |

After confirming the first automatic deployment, use the connected pipeline in place of a second direct deploy. Keep credentials out of Git. See [Workers Builds settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).
