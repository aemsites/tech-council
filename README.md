# Adobe Tech Council
A platform for technical collaboration and knowledge sharing within Adobe, built on AEM Edge Delivery Services.

## Environments
- Preview: https://main--tech-council--aemsites.aem.page/
- Live: https://main--tech-council--aemsites.aem.live/

## Documentation

Before using the aem-boilerplate, we recommand you to go through the documentation on https://www.aem.live/docs/ and more specifically:
1. [Developer Tutorial](https://www.aem.live/developer/tutorial)
2. [The Anatomy of a Project](https://www.aem.live/developer/anatomy-of-a-project)
3. [Web Performance](https://www.aem.live/developer/keeping-it-100)
4. [Markup, Sections, Blocks, and Auto Blocking](https://www.aem.live/developer/markup-sections-blocks)

## Installation

```sh
npm i
```

## Linting

```sh
npm run lint
```

## Recording summary blocks and skill

Structured recording summaries use the `talk-overview`, `talk-takeaways`,
`talk-topic`, and `talk-question` EDS blocks. Sections start expanded and collapse
by clicking their heading rows, without arrows or plus/minus controls.
They provide direct section links, hidden timestamp metadata, and
automatic topic/Q&A grouping. Legacy Follow-ups and Source Note blocks remain
supported, but new summaries must not generate them or unanswered, unresolved,
deferred, or partially answered questions. New blocks have no Timing confidence
field; missing timestamps and audience details stay blank.

The shareable agent skill lives in
[`skills/recording-ai-summary/`](skills/recording-ai-summary/SKILL.md), including
the schema, synthetic Word/JSON sample, generator, and tests. Share the whole
folder. A small `.github/skills/recording-ai-summary/SKILL.md` entry lets Copilot
discover the canonical package without duplicating it. New summaries must have
at most ten substantial topics; never invent timing boundaries.

### Use the skill with Copilot CLI

1. Open this repository in your terminal and start `copilot`. Document generation
   requires Python 3.10+ and the packages in the skill's `requirements.txt`.
   Reuse an existing Python environment when available.
2. In Copilot, refresh the skills catalog and confirm `recording-ai-summary`
   appears:

   ```text
   /skills reload
   /skills list
   ```

3. Invoke the skill:

   ```text
   /recording-ai-summary
   ```

   Before **every run**, the skill asks for the local transcript file path, then
   the local folder where the summary should be generated. If you attach a
   transcript using `@` or provide paths in your prompt, it still asks you to
   confirm them. It does not assume a previous run's locations.
4. Review the preflight plan: confirmed paths, proposed JSON/DOCX filenames,
   optional HTML, existing-file conflicts, dependency needs, and content/timing
   rules. Request changes or approve the plan before the agent reads the full
   transcript and writes output. Folder creation and replacement of named
   existing files require explicit approval.
5. The agent explains its progress, authors the structured JSON, validates it,
   and creates the Word document in your chosen folder. It then provides
   deliverable links, topic/Q&A counts, source limitations, and check results,
   and **asks you to review the generated draft**. Approve it, request changes,
   or choose to review later; generation alone is not approval.

Review the JSON and Word document against the transcript. Expect one Overview,
one Takeaways block, up to ten detailed Topics, and actual audience Questions
with a substantive recorded answer and Status set to Answered. Omit unanswered
questions instead of showing Unresolved or "No answer recorded." Missing
timestamps and audience details stay blank, and missing tags stay empty.
Do not add Timing confidence or missing-data labels. Only checked topic/question
boundaries may be used; broad multi-topic segments are not precise topic ranges.
User-requested revisions repeat path confirmation, preflight approval, and
post-generation review. Verbose guidance stays in the conversation, not extra
sections in the Word summary.

The JSON is the editable source. The DOCX contains upload-ready EDS tables, not
the rendered website layout. The site supplies collapsible sections, group
headings, navigation, and Copy link actions; do not author these into Word.

### Validate or regenerate a document manually

The generator does not call an AI model or summarize a transcript itself. It
validates already-authored JSON and converts it to DOCX and optional plain HTML.
These manual commands do not prompt for paths or review; an agent running the
skill must still complete its interactive intake and approvals first.
From the repository root, on macOS/Linux:

```sh
python3 -m venv .venv-summary
.venv-summary/bin/python -m pip install -r skills/recording-ai-summary/requirements.txt
.venv-summary/bin/python skills/recording-ai-summary/scripts/create_summary.py /path/to/output/talk-ai-summary.json --validate-only
.venv-summary/bin/python skills/recording-ai-summary/scripts/create_summary.py /path/to/output/talk-ai-summary.json /path/to/output/talk-ai-summary.docx --html /path/to/output/talk-ai-summary.plain.html
```

Replace the example paths with your confirmed output paths.
Reuse an existing environment instead of creating another when possible. On
Windows, use the environment's `Scripts/python.exe` instead of `bin/python`.
Existing output files are protected; use `--force` only when replacing them is
intentional and authorized. Keep virtual environments and private transcripts
or generated summaries out of commits.

For a format-only trial, replace the input JSON with
`skills/recording-ai-summary/assets/sample-summary.json` and choose new output
filenames. This bundled example is **synthetic**, not a real recording summary.

### Preview and share

Upload the DOCX to an authorized EDS drafts folder, then refresh its EDS preview
through the approved workflow. Uploading alone does not refresh preview.
Approval of the local draft does not grant upload or publication permission;
authorize those actions separately.
Inspect the actual Word conversion: bullets, detailed topics, grouped Q&A,
expanded/collapsible sections, bracketed times, and direct section links.
The optional generated HTML is not a substitute for this conversion check.

Only after approval, publish the summary fragment and set the recording's
existing Summary field to its path. The skill must not publish content, replace
an existing summary, or edit the recording sheet without authorization.

To use the skill in another repository, copy the **entire**
`skills/recording-ai-summary/` folder into that repository's
`.github/skills/recording-ai-summary/`, then reload Copilot skills. Do not copy
only this repository's small discovery entry: it depends on the canonical
package. Other agents should receive the whole package in their supported
Agent Skills directory.

## Local development

### Curated talk collections

Talk collections are not currently shown on the homepage.
The recordings library links to `/recordings?view=collections`;
an individual collection uses `/recordings?collection=mcp-in-practice`. Talk links
retain their collection context and link back to the collection. Talks can be
browsed in any order, without completion controls or progress tracking.
Existing `view=paths` and `path` links remain supported.

Edit the topic groupings and related resource names in `utils/learning-paths.js`.
Each talk resolves to an exact recording title after case/whitespace normalization;
missing talks stay visible as unavailable rather than being replaced by guesses.
Keep collection IDs stable to preserve existing links. Resource names link
to the existing resource search, and speaker names link to the recordings filter.


### Event participation and calendars

Date-only events are supported in the existing `DateTime` column. They show the
authored date and normal upcoming/past badges, without time-zone warnings or
timed calendar actions. The events form can use the `date` field type to collect
only a meeting date; keep its field name `dateTime` for sheet compatibility.

Event cards display confirmed schedules in the viewer's time zone, with the
original event time where an IANA zone is available. Register opens the authored
registration service; the site does not create registrations or claim an RSVP
has been confirmed. Meeting access remains available during a known event or
on its displayed day if no end time was authored.

The events sheet supports these optional columns in addition to its existing
`Title`, `DateTime`, `MeetingRoom`, `MeetingLink`, `Speaker`, and `Tag` fields:

| Column | Purpose |
| --- | --- |
| `TimeZone` | IANA zone, such as `Asia/Kolkata` or `America/Los_Angeles`, for a local `DateTime`. |
| `EndDateTime` | Explicit end in the event zone, or an ISO timestamp with an offset. |
| `DurationMinutes` | Positive duration when no `EndDateTime` is provided. |
| `RegistrationLink` | HTTP(S) registration/RSVP URL. |
| `RecordingTitle` | Exact recording title when it differs from the event title. |
| `RecordingLink`, `PresentationLink` | Direct catch-up resources when needed. |
| `EventId` | Stable identity for calendar exports. |
| `EventUrl`, `Description` | Optional event page and calendar description. |

Use an ISO `DateTime` with an explicit offset (for example
`2027-01-21T11:30:00+05:30`) or provide a valid `TimeZone` for a local value.
Legacy values without a zone retain their authored wall time and are labeled
accordingly. Nonexistent or ambiguous DST wall times require an explicit offset.
Calendar actions stay unavailable until the schedule is unambiguous; invalid
authored ends also require correction. No duration or time zone is invented.

Add to calendar offers Outlook compose and a downloadable `.ics` file. Viewers
must save/import the event themselves. The file includes a 15-minute reminder;
Outlook uses the viewer's own calendar defaults. Unknown end times are omitted
and the UI asks viewers to confirm the duration. Past events link to matching
recordings and slides using `RecordingTitle`, or an exact event-title match,
with safe authored URLs as fallbacks. No fuzzy recording associations are made.

### Page metadata and indexing

Individual recording pages publish `speakers`, `tags`, `keywords`, `recording-date`,
and `content-type` metadata alongside their title, description, Open Graph/Twitter
fields and canonical URL. The canonical retains the talk identity but removes
timestamps, listing filters and tracking parameters. JSON-LD describes the page
and its `VideoObject`, including known speakers as contributors, topics, recording
date, a supported embed URL and the timestamp deep-link pattern (`SeekToAction`).
The recording date is **not** claimed as an upload/publication date. Unknown
thumbnails, durations and upload dates are omitted; protected videos are not
guaranteed public-search video rich results.

All pages receive missing social metadata, a canonical URL and `WebSite`/`WebPage`
structured data after their content loads. Authored titles, descriptions, images,
keywords, canonical URLs, robots directives and JSON-LD are preserved on general
pages. Author `speakers`, `tags`, `keywords`, `content-type` and `publication-date`
in the EDS Metadata table where relevant; speaker names are not treated as authors.
Community detail pages use the selected community's name and description without
collapsing their `name` URL identity. The events page describes only the displayed
events and their known speakers/topics/locations. Confirmed event instants include
their UTC time; events without a confirmed time zone expose only their date.
Submitter identities, email addresses,
comments and other incidental sheet fields are not added to metadata.

These enhancements are browser-generated: a JavaScript-rendering indexer must
crawl each distinct recording/community URL and wait for blocks to load. They do
not update an existing Content AI index by themselves. `helix-query.yaml` also
extracts canonical, speakers, tags, keywords, content type and recording date from
**authored/server HTML** into both query indices; EDS does not execute these scripts
or create separate documents for each `talk` query. Non-rendering ingestion needs
authored metadata or the recording-sheet facts joined to each source before
reindexing. Fragment publication and Content AI ingestion remain separate steps.

### Content AI search

The `content-ai-search` EDS block provides a compact homepage search and a dedicated
results page. Typing shows an actionable query dropdown; Enter, the search icon,
or the dropdown opens `/search?q=<query>`. Typing alone makes no API requests.
The results page requests semantic results and an AI answer concurrently, with
the answer, a collapsed Sources accordion, and Copy answer action above the results.
The Sources control shows the source count and reveals the list on activation. Clearing the
query hides both sections. API keys stay in the server-side proxy, never in the
block or authored page.
The All Results panel supports type, speaker, tag, and date filters for the
Tech Council contract. These filters operate on the returned batch, not the
entire index or AI answer; the UI states this explicitly. Filter state is kept
in the search URL, and Clear filters restores the full returned batch.
The results list scrolls within a viewport-bounded area and supports native keyboard scrolling.

Results, AI sources, and links inside AI answers exclude non-page files and
`/fragments` or `/admin` paths, including raw URL citations and card descriptions.
Missing or unavailable result thumbnails use the block's standard SVG image.
For the Tech Council contract, talk-summary fragments are first resolved to real
`/recordings?talk=...` pages using each recording's authored `summary` field.
This restores matching talks and AI citations without exposing fragment URLs or
guessing talk titles from slugs. Unmapped technical sources remain excluded.
Individual `/recordings?talk=...` sources also use the recordings sheet's title
and, when available, description instead of generic indexed "Recordings" metadata.
The same mapping applies to both AI Sources and search results. Opening a talk
updates its browser title, description, and Open Graph/Twitter title and description.
These browser-side changes do not update metadata already stored in the AI index.
The sheet's optional `Transcript` fragment is loaded into each recording page
inside a **Full transcript** disclosure, collapsed by default. The complete text
is present in the DOM before the disclosure is opened; it is not fetched on click.
Transcript fragments also resolve to their owning recording in AI Sources and
search results. Publish the fragments and recrawl the recording pages to make the
new content available to a JavaScript-rendering indexer; non-rendering indexers
must index the published fragments directly.
The transcript disclosure includes phrase search, match navigation, and copyable
moment links. Search spans inline formatting and preserves timestamp links.
Highlighting uses CSS Custom Highlights with a `<mark>` fallback, and blocked
clipboard access reveals a selectable link. Failed summary/transcript loads
offer a retry action; retrying does not publish unpublished content.
Recording deep links accept `t` in seconds, `MM:SS`, or `HH:MM:SS`, for example
`/recordings?talk=Example&t=152`. Valid times set the SharePoint embed's
`nav.playbackOptions.startTimeInSeconds` without forcing autoplay. Transcript
timestamps link to the same recording at that time; clicking one with an embedded
player seeks by reloading only the player and updates the shareable page URL.
AI source mapping preserves explicit `t` query parameters or `#t=...` fragments
from indexed citations. Source hits may alternatively provide `startSeconds`
on their data object or metadata, as a nonnegative integer or supported time string.
URL timestamps take precedence. Missing, malformed, negative, and overflowing
times do not override normal playback. The Watch recording link remains available
alongside the embed and carries valid start times for supported SharePoint links.
Every embedded player includes sign-in help and a **Sign in to SharePoint** link
that opens outside the iframe, plus **Reload player** to retry after signing in.
Both preserve the selected timestamp. SharePoint authentication is separate from
Tech Council sign-in; private windows need their own Microsoft 365 session.
The page cannot reliably inspect cross-origin login failures, so these controls
remain available even when the player works. They do not bypass file permissions.
**Hide player** removes the embedded frame, including any active playback.
**Show player**, reloading, or choosing a transcript timestamp restores it at the
selected link time. Hiding is user-controlled, not inferred from iframe events.
The AI service must supply a timestamp in its citation URL or source hit to link
to a particular snippet; the frontend does not infer it from prose.
AI Sources and result cards display supplied timestamps alongside the talk title.
When a recording lacks an authored description and the index supplies generic
Recordings metadata, results prefer an excerpt near the query terms.

The recordings listing keeps its search, sort, date period, and tags in the URL.
Talk links retain that state, and returning to the listing restores its scroll
position when session storage is available. Advanced filters collapse on mobile;
search and the result count stay visible.

Recording detail pages automatically include a **Related talks** block below the
summary/transcript, reusing the loaded recordings sheet. Recommendations prefer
shared `tags` (case-insensitive), then `category`, then title-topic matches, with
newer talks first when relevance ties. The current talk and duplicate titles are
excluded. If nothing is related, the block is labelled **More recordings** and
shows recent talks instead.

Set a recording's optional `thumbnailUrl` column to a published image URL to use
its thumbnail. Missing, invalid, or unavailable images use a branded Tech Council
poster; these are not claimed to be screenshots from the recording. The block
also supports an authored **Related Talks** table with a same-origin recordings
JSON link, using the current page's `talk` query parameter to select the talk.
Cards preserve listing filters but do not inherit another talk's playback time.
Speaker names on recording cards, detail pages, and related talks link to
`/recordings?speaker=Name`. This exact, case-insensitive filter includes co-presented
talks and ignores parenthesized affiliations when matching a speaker. Names are
separated by commas, semicolons, ampersands, or newlines outside parentheses.
The visible speaker filter can be removed independently or with **Clear filters**.

Event fragments link to their owning `/events` page. Indexed sign-in captures
are excluded rather than being presented as event or recording content.
If matches exist but none have usable page links, the results explain that rather
than incorrectly reporting that no matching content exists.

The Tech Council proxy base URL is
`https://4060142-techcouncilai.adobeioruntime.net/api/v1/web/content-ai/`.
Set **API Contract** to `tech-council` to use its `semantic-search` and
`content-ai-search` actions with a text query and the `tech-council` /
`ACQUISITION` source. This replaces the Fréscopa sample service.
The semantic action currently returns a server-sized batch and does not honor
cursor or limit parameters, so this contract does not show Load more or apply
Results Size. Without this contract setting, the block preserves the original
`search` / `gensearch` API, hybrid query payload, and cursor pagination.

For a **Tech Council–only frontend mode (no backend owned by this site)**,
set `AI Provider` to `fj` and leave `FJ Proxy URL` empty.
Search results still come from the configured Content AI base URL, while the
AI panel becomes a contextual handoff button that opens FluffyJaws in a new tab
with the current query. Optional `FluffyPack Slug`/`FluffyPack UUID` values are
added to the handoff URL for pack scoping.

For a **server-mediated mode** (optional), provide `FJ Proxy URL` and implement
that endpoint with server-side credentials. In this mode the AI answer panel is
rendered inline from FluffyJaws responses.

For a **local preview using the Tech Council index**, start the AEM preview on
port 3002, then run `node tools/content-ai-preview.mjs` and open
`http://localhost:3003/` or `http://localhost:3003/search`.
The helper injects the search metadata into the local homepage and maps
`/search` to `drafts/content-ai-search.html`. Search requests go directly from
the browser to the Tech Council proxy, exercising its CORS configuration.
The helper listens only on loopback and does not relay search requests or use
API credentials. **Do not enter personal or sensitive information.**

### FluffyJaws search

The **FluffyJaws Search** block uses the backend chat endpoint for the initial
AI search and follow-up conversation. It does not call Content AI. The block
reuses the existing search presentation and shows resource links supplied by
FluffyJaws; those links may be incomplete or unavailable.

Author a two-column **FluffyJaws Search** block:

| Key | Value |
| --- | --- |
| FJ Proxy URL | Backend chat endpoint; defaults to `/api/chat` |
| Placeholder | Optional search input hint |
| Results Layout | `list` (default) or `card` |
| Disclaimer Text | Approved AI disclaimer |

The backend chooses its pack using `FJ_PACK_UUID` and keeps credentials on the
server. Configure authentication and authorization on the backend before
exposing private pack knowledge. See the backend README for configuration and
the `/api/chat` contract.

For a **local FluffyJaws preview**, start the AEM preview on port 3002, then run:

```sh
node tools/fj-content-ai-preview.mjs
```

Then open `http://localhost:3004/fj`.
The local helper uses the `fj` CLI session or `FJ_API_TOKEN`, listens only on
loopback, and sends requests to FluffyJaws. The draft's FluffyPack Slug selects
the pack for this preview; the production backend uses its server-side UUID.

### Authoring Content AI search

To enable the dedicated page on EDS, author a `/search` page with a
**Content AI Search** two-column block table:

| Key | Value |
| --- | --- |
| Base URL | Proxy base URL above, without an action name |
| Content Source | `tech-council` |
| Content Source Type | `ACQUISITION` |
| API Contract | `tech-council` |
| Placeholder | Search Tech Council... |
| Results Size | `10` (1–50; original API contract only) |
| Results Layout | `list` (default) or `card` |
| AI Search Mode Enabled | `true` |
| AI Provider | `content-ai` (default) or `fj` |
| FJ Proxy URL | Optional; enables inline FluffyJaws answers when set |
| FluffyPack Slug | Optional FluffyPack scope |
| FluffyPack UUID | Optional FluffyPack scope |
| Gen Search Error Retry Visible | `true` |
| Disclaimer Text | Approved AI disclaimer |
| Notice Text | Optional visible source/privacy notice |

The existing homepage `doc-search (homepage)` block can render the compact
search launcher instead of inline results. Enable it with homepage metadata:

| Metadata | Value |
| --- | --- |
| content-ai-search-base-url | Proxy base URL above |
| content-ai-search-source | `tech-council` |
| content-ai-search-source-type | `ACQUISITION` |
| content-ai-search-api-contract | `tech-council` |
| content-ai-search-placeholder | Optional input hint |

Both base URL and source must be present. Without them, the existing index search
is unchanged. Missing Content AI assets also fall back to the original search.
The local helper supplies the Tech Council metadata to the homepage automatically:
open `http://localhost:3003/` and submit a query to open the dedicated results page.
It does not change the authored homepage or the normal port-3002 preview.
For other entry points, configure a Content AI Search block with **Display Mode**
set to `launcher`. **Results Page** defaults to `/search`.

Before enabling on live, confirm the required access controls for the author-tier
index and configure approved EDS origins, source restrictions, rate limits, and
server-side credentials on the proxy. A successful CORS response is not an
authorization check. Publish the authored `/search` page before enabling the
homepage launcher; deploying block code alone does not create that page.

### Dashboard block

The existing `/admin/dashboard` route now opens an admin console with Recordings,
Events, Communities, and Resources/tools navigation. Module links use
`?dashboard=recordings|events|communities|resources`; no additional authored pages
are required. The header shows **Admin** only when the backend's `/api/me`
returns the boolean `isAdmin: true`. Local preview accounts never grant admin access.

The block verifies `/api/admin/dashboards` before loading any content and rechecks
before refresh, preview, or publish. Signed-out, forbidden, unavailable, and invalid
backend responses fail closed with no dataset loaded. The backend must enforce
the allowlist and nginx must protect `/admin` and its EDS representations; hiding
the button alone is not authorization. Configure `ADMIN_EMAILS` on the backend
server, not here. Its README documents deployment and optional source-editor URLs.

Communities use the actual authored `/fragments/communities-fragment.plain.html`
directory, including its leads and channels. Their preview/publish controls target
that fragment, not the page index. Other modules use their existing JSON feeds.
Source edits stay in SharePoint, and AEM Sidekick retains separate publishing
authorization. This console does not create a second content database or grant
SharePoint/AEM permissions.

The existing `/admin/dashboard` page uses a one-column `Dashboard (Recordings)`
table with its JSON URL in the first content row, as text or a hyperlink.
An optional second row contains the workbook hyperlink. Its **Edit Excel**
button opens the original workbook URL in a new tab.
The variant supplies the visible heading: `Dashboard (Events)` shows **Events**;
plain `Dashboard` shows **Dashboard**. Change the variant and URL to reuse the
block for another dataset. No field names are hard-coded.

Sources are requested on the current origin, following the other sheet blocks,
so a corporate-site URL also works on an authenticated EDS preview or local proxy.
The source must be available there. The block supports JSON arrays, EDS
`{ "data": [...] }` feeds (including paginated sheets), multi-sheet responses,
and ordinary JSON objects. All columns, including fields appearing only in later
rows, are shown. Nested objects and arrays expand inline; zero, false, null, and
empty values remain distinguishable. Search covers every field. Fetch errors
are displayed with a Retry button.

**Preview** refreshes the authored JSON feed from its workbook through the EDS
Admin API. **Publish** copies the current preview feed to the published
environment; it does not implicitly preview unsaved workbook changes. The
adjacent icon links open the preview and published feeds in new tabs. These
actions manage the JSON source, not the `/admin/dashboard` document or code.
Sign in through AEM Sidekick with the necessary preview/publish permissions.
Failed requests are displayed explicitly, and both actions are disabled while
a request is in progress. Successful actions reload the dashboard data.

JSON fetches and View JSON use only the authored URL's path and query string,
including pagination. Workbook links and EDS Admin API URLs keep their external
domains. The Admin API and environment links use the current Tech Council EDS
branch, or `main` on localhost and custom domains.

Run the focused linters with `npx eslint blocks/dashboard/dashboard.js` and
`npx stylelint blocks/dashboard/dashboard.css`.
The isolated browser regression is
`await (await import('/tests/admin.browser.js')).default()`; it intercepts all
admin calls and mutations.

1. Create a new repository based on the `aem-boilerplate` template and add a mountpoint in the `fstab.yaml`
1. Add the [AEM Code Sync GitHub App](https://github.com/apps/aem-code-sync) to the repository
1. Install the [AEM CLI](https://github.com/adobe/helix-cli): `npm install -g @adobe/aem-cli`
1. Start AEM Proxy: `aem up` (opens your browser at `http://localhost:3000`)
1. Open the `tech-council` directory in your favorite IDE and start coding :)