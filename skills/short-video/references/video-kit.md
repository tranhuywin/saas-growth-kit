# The project's video kit

What a project adds once so `video.mjs` can film it. It lives in `.claude/growth/video/` and is committed: it holds sample data only, no secrets.

```
.claude/growth/video/
  setup.sh       builds the demo copy of the app (any name; growth.md says how to run it)
  project.mjs    tells video.mjs about the demo app (required)
  template/      starting point for new videos: stories/, film.json, film/index.html (optional)
```

Without `template/`, `new` copies the plugin's neutral starter. After the first approved video, save that one as the template so later videos keep the look.

## The demo copy

Film a separate copy of the app with its own empty database. What it needs:

- **Committed code only**, for example `git archive HEAD | tar -x -C ~/.cache/<project>-video/app`, so half-finished work never shows up.
- **Its own database and storage**, created from the migrations each time.
- **Fresh random secrets and no provider keys** (email, payments, AI, analytics), so filming cannot send mail, charge anyone or skew the numbers.
- **Its own port**, so it can run beside the dev server. Refuse to rebuild while that port is in use.
- **The touch dot:** append `${CLAUDE_PLUGIN_ROOT}/skills/short-video/assets/touch-dot.css` to the copy's global CSS, or inject it wherever the app builds its CSS. The recorder draws a desktop arrow otherwise, which looks wrong on a phone.

Add the server to `.claude/launch.json` when the session previews from it.

## project.mjs

Only `baseUrl` is required. Add the rest when a video needs it.

```js
export default {
  baseUrl: "http://localhost:5199",          // localhost only
  viewport: { width: 390, height: 600 },     // default; matches the starter film's phone
  scale: 3,                                  // default; sharp enough for 1080 px
  storageState: "/abs/path/auth.json",       // signed-in session for stories with "auth": true
  assets: { "logo.svg": "/abs/path/logo.svg" }, // copied to film/assets by `new`

  // video.mjs seed [args]: create sample data through the app's own API and write storageState.
  async seed(args, { screenshot }) {},

  // Runs before each take: fill in ids and dates, or create what the scene needs.
  async prepareStory(name, story) { return story; },

  // video.mjs shot <slug> <name>
  shots: { receipt: async () => ({ url: "/r/abc", auth: false, fullPage: true }) },
};
```

Tips:

- Seed through the app's HTTP API, not raw SQL: the data then passes the same validation a user's would.
- With email-code sign-in, let `seed` run twice: first request the code, then pass the code printed in the demo server's log.
- Load each filmed route once at the end of `seed` (`await screenshot({ url: "/" }, "/tmp/x.png")`), so a dev server compiles it off camera.
- Dismiss install and notification banners in the saved session's `localStorage`.
- Compute dates in `prepareStory`. A date typed into a story breaks next week.
- Use obviously fake contacts: `@example.com`, 555 numbers, "100 Example St".
- Check that sample photos may be used in marketing.

## growth.md

Fill in the Video section: how to build the demo copy, how to start its server, the seed steps, and any brand rule that applies to motion.
