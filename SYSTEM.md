# Career Mentor system guide

Career Mentor helps first-year computer science students explore how their interests and strengths might translate into career directions. Students control their profile, what they explore, and which roadmap changes they keep.

## Run the MVP

Install Node.js 20 or later. From this directory, run `npm start` and open [Career Mentor locally](http://127.0.0.1:4173). On first use, enter the API URL, API key, and model name in Settings. All three are required to continue with the mentor. The settings are stored in that browser's `localStorage`.

The endpoint must be an OpenAI-compatible Chat Completions URL that accepts JSON object responses and allows browser requests from the site (CORS). The app sends the configured key and student data directly to that endpoint. Check the provider's data handling terms before use. A failed request leaves student work intact and allows a retry.

GitHub Pages serves the static `public` directory through `.github/workflows/deploy-pages.yml`. Deployment needs no backend, secrets, or environment variables; each visitor enters their own endpoint, key, and model in Settings.

The frontend uses the clickable prototype’s stylesheet and layout patterns. Interview, Experiences and Roadmaps are the only destinations in the sidebar. Career options and session change history are part of Roadmaps.

## Interaction and data flow

| Component | Input and output | What the student controls |
|---|---|---|
| **Interview** | `POST /api/interview` receives the active topic, next topic, current question, and latest answer. It returns a verbatim excerpt when the answer contains a relevant detail, one follow-up question when needed, and up to three reply starters. The server checks that the excerpt occurs in the answer. | Answer in their own words, use a starter, or skip a topic. The app counts interests, passions, current skills, aspirations and skills to develop as answered or skipped. The practical-constraints question is optional. |
| **Experiences and Stored information** | Validated excerpts become profile entries with category, ID, and source message ID. The app stores student-written edits as new text and detaches the attribution to the original answer. The server builds a Markdown handoff and matching structured entries from the current profile when an AI workflow needs it. | Navigate to the original answer. Add, edit, remove, and confirm profile details. Confirmation requires all five interview topics to be addressed and at least one detail. A later profile change prompts a fresh review and marks previous mentor options as older suggestions. |
| **Career options** | `POST /api/options` receives the reviewed profile. It returns three different directions with supporting profile entries when there is usable career evidence. Otherwise it returns an empty list and the interview asks one follow-up before the next profile review. The server checks the IDs and detects duplicate titles and role lists. The UI displays quotes from the profile. | Compare, edit, reject, restore, propose, or select an option. Generated information is general guidance to verify with the university careers service. |
| **Roadmaps** | `POST /api/roadmap` receives the selected option and reviewed profile. It returns a summary and cost-labelled near- and longer-term steps. `POST /api/revision` also receives the current summary and steps plus the student’s request, and returns a complete draft. The server checks the horizons, existing step IDs and recognised free-only constraints. | Edit the title, summary and steps, add or delete steps, mark progress, delete a plan, or preview and accept a revision. Applying a draft carries completion forward only for unchanged steps. Session history records profile, choice and roadmap actions. |

The browser owns state and approval. `public/mentor.js` sends the four workflows directly to the configured endpoint. `server/workflows.js` and `server/model.js` also contain the server-side workflow implementation used by the optional local Node server. The static GitHub Pages deployment does not require that server.

The browser sends the latest interview answer or the reviewed profile and relevant roadmap information to the configured model endpoint. Check the endpoint provider's retention terms before collecting participant data. Removing a profile detail excludes that entry from future model requests, and its original answer remains visible in the session transcript. The static app does not send transcripts to a Career Mentor backend. The model receives instructions to avoid stereotyping, unsupported assumptions, precise application instructions and external links. The client validates responses before applying them; relevance and nuanced access constraints also require qualitative evaluation.

## Session and future work

`sessionStorage` keeps work available during navigation and ordinary reloads in the same tab. It is scoped to the browser session and typically clears with tab closure. Browser session restoration can bring state back. **End session** explicitly clears the interview, profile, options, progress, previews, and history. A separate freshly opened tab starts with an empty session.

Future work includes consent-aware durable storage, accounts and cross-device return, and a marker deployment using the team’s authorised hosting and model credentials. Add authentication or controlled study access, usage limits, and operational monitoring before exposing the live endpoint outside a local study. Specific resource links and application walkthroughs are outside this scope.

## Verification and study

Run `npm test` for the workflow and HTTP checks. These use the fixture and a mocked adapter, so results are independent of provider availability. For the browser walkthrough, make Playwright available on the local module path or set `PLAYWRIGHT_MODULE` to its module directory. Start the app in fixture mode, then run `node test/browser.cjs`. Set `CHROME_PATH` if using a separately installed Chrome and `MENTOR_URL` if the app is on another port. Set `PROTOTYPE_URL` to a separately served copy of the supplied prototype to capture comparison screenshots. Screenshots are written to `test-results/` by default.

1. **Interview and profile review.** Play Baljeet, who built interactive art for an A-level project. Work through the interview, then open Experiences at 100%. Identify what the mentor remembered. Correct a detail, follow a source link, and add a practical constraint before confirming the profile.
2. **Compare career directions.** Open Roadmaps and request suggestions. Explain why one option appeared, reject one, and propose a research direction. Choose an option and check how its role, qualifications and progression are presented.
3. **Adapt a roadmap and return.** Mark a step complete, ask for a small research exercise, inspect the preview, and apply it. Revisit the roadmap after navigating away and reloading the same tab. Verify progress and history. End the session and check that a new interview starts empty.

With consent, ask participants to think aloud and capture their actions and comments. Ask what they think the mentor remembered, whether the suggestions make sense, how achievable a step feels, and what they would change. After three minutes of being stuck, give a navigation hint and let the participant decide what to do. Also try missing evidence, misleading career claims, discriminatory steering, and unaffordable or inaccessible recommendations before using live mode in a study.
